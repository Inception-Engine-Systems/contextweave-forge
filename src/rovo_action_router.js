/**
 * ContextWeave Rovo Action Router & Tamper-Evident Audit Context Sealer
 * Validates schemas for all 7 Rovo agent actions, dispatches deterministic solvers,
 * seals receipts with RFC-8785-style canonical SHA-256 Merkle roots, and supports
 * compensating rollback receipts.
 */

import { createHash } from "node:crypto";
import { solveJiraDependencyDag } from "./jira_dag_solver.js";
import { reconcileSpecAndJiraAc } from "./confluence_adf_diff.js";
import {
  balanceCognitiveLoad,
  optimizeSprintReassignments,
  runSprintMonteCarlo
} from "./sprint_monte_carlo.js";
import { analyzePrBottlenecks, buildSprintContextGraph } from "./context_engine.js";
import { auditSprintAccessibility, auditWcagAcceptanceCriteria } from "./wcag_spec_auditor.js";

export const ROVO_ACTION_SCHEMAS = Object.freeze({
  "analyze-blocker-blast-radius": {
    actionKey: "analyze-blocker-blast-radius",
    actionVerb: "GET",
    requiredFields: ["issueKey"],
    description: "Runs Tarjan SCC cycle breaking, critical-path slack, and cross-project blast radius."
  },
  "reconcile-spec-drift": {
    actionKey: "reconcile-spec-drift",
    actionVerb: "UPDATE",
    requiredFields: ["specs", "issues"],
    description: "Diffs Confluence ADF AST documents against Jira epic/story acceptance criteria."
  },
  "simulate-sprint-rebalance": {
    actionKey: "simulate-sprint-rebalance",
    actionVerb: "UPDATE",
    requiredFields: ["issues", "team"],
    description: "Runs 2,000-trial Monte Carlo simulation and Gini load rebalancing."
  },
  "seal-audit-context": {
    actionKey: "seal-audit-context",
    actionVerb: "CREATE",
    requiredFields: ["sprintId", "artifacts"],
    description: "Generates SHA-256 Merkle audit seal and compensating rollback receipt."
  },
  "link-sprint-context": {
    actionKey: "link-sprint-context",
    actionVerb: "GET",
    requiredFields: ["issueKey"],
    description: "Cross-links Jira blockers, PR bottlenecks, and Confluence spec drift."
  },
  "balance-cognitive-load": {
    actionKey: "balance-cognitive-load",
    actionVerb: "UPDATE",
    requiredFields: ["team"],
    description: "Computes Gini cognitive-load distribution and reassignment proposals."
  },
  "audit-wcag-specs": {
    actionKey: "audit-wcag-specs",
    actionVerb: "GET",
    requiredFields: [],
    description: "Audits Jira and Confluence acceptance criteria for WCAG 2.2 AA compliance."
  }
});

/**
 * Deterministic canonical JSON serialization (sorted object keys recursively).
 */
export function canonicalJsonStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  const entries = [];
  for (const key of keys) {
    const val = value[key];
    if (val === undefined) continue;
    entries.push(`${JSON.stringify(key)}:${canonicalJsonStringify(val)}`);
  }
  return `{${entries.join(",")}}`;
}

export function sha256Buffer(data) {
  return createHash("sha256").update(data).digest();
}

export function sha256HexCanonical(value) {
  return createHash("sha256").update(canonicalJsonStringify(value), "utf8").digest("hex");
}

/**
 * Computes domain-separated SHA-256 binary Merkle tree (0x00 leaf prefix, 0x01 branch prefix).
 */
export function buildMerkleSeal(leavesData) {
  const items = Array.isArray(leavesData) && leavesData.length > 0 ? leavesData : [{ empty: true }];
  const leafHashes = items.map((item) => {
    const canonical = Buffer.from(canonicalJsonStringify(item), "utf8");
    return sha256Buffer(Buffer.concat([Buffer.from([0x00]), canonical]));
  });

  let layer = [...leafHashes];
  while (layer.length > 1) {
    const nextLayer = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = i + 1 < layer.length ? layer[i + 1] : layer[i];
      nextLayer.push(sha256Buffer(Buffer.concat([Buffer.from([0x01]), left, right])));
    }
    layer = nextLayer;
  }

  return {
    leafCount: items.length,
    leafDigests: leafHashes.map((b) => b.toString("hex")),
    merkleRoot: layer[0].toString("hex")
  };
}

export function validateActionPayload(actionKey, payload) {
  const schema = ROVO_ACTION_SCHEMAS[actionKey];
  if (!schema) {
    return {
      valid: false,
      errorCode: "UNKNOWN_ROVO_ACTION",
      message: `Unsupported Rovo action '${actionKey}'. Supported actions: ${Object.keys(ROVO_ACTION_SCHEMAS).join(", ")}`
    };
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      valid: false,
      errorCode: "INVALID_PAYLOAD_OBJECT",
      message: `Payload for '${actionKey}' must be a JSON object.`
    };
  }

  const missing = [];
  for (const field of schema.requiredFields) {
    const val = payload[field];
    if (val === undefined || val === null || val === "") {
      missing.push(field);
    }
  }

  if (actionKey === "reconcile-spec-drift" && !Array.isArray(payload.specs) && !payload.spec) {
    if (!missing.includes("specs")) missing.push("specs");
  }

  if (missing.length > 0) {
    return {
      valid: false,
      errorCode: "SCHEMA_VALIDATION_FAILED",
      message: `Missing required fields for '${actionKey}': ${missing.join(", ")}`,
      missingFields: missing
    };
  }
  return { valid: true, schema };
}

export class AuditReceiptStore {
  constructor() {
    this.receipts = new Map();
    this.lastSealDigest = "0".repeat(64);
  }

  record(receipt) {
    this.receipts.set(receipt.receiptId, structuredClone(receipt));
    this.lastSealDigest = receipt.sealDigest;
    return receipt;
  }

  get(receiptId) {
    const item = this.receipts.get(receiptId);
    return item ? structuredClone(item) : null;
  }

  list() {
    return [...this.receipts.values()].map((r) => structuredClone(r));
  }
}

export function sealAuditContext(input, store = null) {
  const sprintId = String(input?.sprintId || "SPRINT-ACTIVE");
  const actionName = String(input?.actionName || "seal-audit-context");
  const artifacts = Array.isArray(input?.artifacts) ? input.artifacts : [input?.artifacts || {}];
  const preImageState = input?.preImageState ? structuredClone(input.preImageState) : null;
  const rollbackOperations = Array.isArray(input?.rollbackOperations) ? input.rollbackOperations : [];
  const prevSealDigest = String(input?.prevSealDigest || store?.lastSealDigest || "0".repeat(64));

  const merkle = buildMerkleSeal(artifacts);
  const receiptId = `CW-SEAL-${merkle.merkleRoot.slice(0, 12).toUpperCase()}`;
  const sealedAtUtc = input?.timestamp || new Date().toISOString();

  const envelope = {
    receiptId,
    sprintId,
    actionName,
    status: "SEALED_COMMITTED",
    prevSealDigest,
    merkleRoot: merkle.merkleRoot,
    leafCount: merkle.leafCount,
    sealedAtUtc,
    rollbackAvailable: rollbackOperations.length > 0 || preImageState !== null
  };

  const sealDigest = sha256HexCanonical({
    ...envelope,
    leafDigests: merkle.leafDigests
  });

  const receipt = {
    ...envelope,
    sealDigest,
    leafDigests: merkle.leafDigests,
    artifacts: structuredClone(artifacts),
    rollbackPlan: {
      preImageState,
      operations: structuredClone(rollbackOperations)
    }
  };

  if (store instanceof AuditReceiptStore) {
    store.record(receipt);
  }
  return receipt;
}

export function verifyAuditContextReceipt(receipt) {
  if (!receipt || typeof receipt !== "object") {
    return { valid: false, reason: "missing_receipt_object", corruptedLeaves: [] };
  }

  const merkle = buildMerkleSeal(receipt.artifacts || []);
  const corruptedLeaves = [];
  const recordedDigests = Array.isArray(receipt.leafDigests) ? receipt.leafDigests : [];

  for (let i = 0; i < merkle.leafDigests.length; i += 1) {
    if (recordedDigests[i] !== merkle.leafDigests[i]) {
      corruptedLeaves.push(i);
    }
  }

  const envelope = {
    receiptId: receipt.receiptId,
    sprintId: receipt.sprintId,
    actionName: receipt.actionName,
    status: receipt.status === "ROLLED_BACK" ? "SEALED_COMMITTED" : receipt.status,
    prevSealDigest: receipt.prevSealDigest,
    merkleRoot: merkle.merkleRoot,
    leafCount: merkle.leafCount,
    sealedAtUtc: receipt.sealedAtUtc,
    rollbackAvailable: receipt.rollbackAvailable
  };

  const expectedSeal = sha256HexCanonical({
    ...envelope,
    leafDigests: merkle.leafDigests
  });

  const merkleMatch = merkle.merkleRoot === receipt.merkleRoot;
  const sealMatch = expectedSeal === receipt.sealDigest;
  const valid = merkleMatch && sealMatch && corruptedLeaves.length === 0;

  return {
    valid,
    receiptId: receipt.receiptId,
    merkleMatch,
    sealMatch,
    corruptedLeaves,
    computedMerkleRoot: merkle.merkleRoot,
    recordedMerkleRoot: receipt.merkleRoot,
    reason: valid
      ? "verified_intact"
      : corruptedLeaves.length > 0
      ? `leaf_digest_mismatch:indices[${corruptedLeaves.join(",")}]`
      : !merkleMatch
      ? "merkle_root_mismatch"
      : "seal_envelope_mismatch"
  };
}

export function rollbackActionReceipt(receiptInput, store = null) {
  const existing =
    typeof receiptInput === "string" && store instanceof AuditReceiptStore
      ? store.get(receiptInput)
      : receiptInput;

  if (!existing || typeof existing !== "object") {
    throw new Error("Cannot rollback: audit receipt not found.");
  }

  const verifyBefore = verifyAuditContextReceipt(existing);
  if (!verifyBefore.valid) {
    throw new Error(`Refusing rollback on tampered receipt (${verifyBefore.reason}).`);
  }

  const ops = [...(existing.rollbackPlan?.operations || [])].reverse();
  const appliedCompensations = ops.map((op, idx) => ({
    step: idx + 1,
    target: op.target || existing.sprintId,
    compensation: op.compensation || "restore_preimage",
    restoredValue: op.previousValue ?? null,
    status: "COMPENSATED"
  }));

  const rollbackReceipt = {
    rollbackId: `CW-RB-${existing.receiptId.replace(/^CW-SEAL-/, "")}`,
    originalReceiptId: existing.receiptId,
    sprintId: existing.sprintId,
    status: "ROLLED_BACK",
    rolledBackAtUtc: new Date().toISOString(),
    appliedCompensations,
    restoredState: existing.rollbackPlan?.preImageState
      ? structuredClone(existing.rollbackPlan.preImageState)
      : null
  };

  if (store instanceof AuditReceiptStore && store.receipts.has(existing.receiptId)) {
    const stored = store.receipts.get(existing.receiptId);
    stored.status = "ROLLED_BACK";
    stored.rollbackReceipt = rollbackReceipt;
  }

  return rollbackReceipt;
}

export function handleAnalyzeBlockerBlastRadius(payload, store = null) {
  const issueKey = String(payload.issueKey || "").toUpperCase();
  const issues = Array.isArray(payload.issues)
    ? payload.issues
    : Array.isArray(payload.payload?.issues)
    ? payload.payload.issues
    : [{ key: issueKey, summary: "Target issue", status: "In Progress", priority: "high", blockedBy: [] }];

  const dag = solveJiraDependencyDag({ sprintId: payload.sprintId || "SPRINT-ACTIVE", issues });
  const targetCascade = dag.cascadeRanking.find((r) => r.key === issueKey) || dag.cascadeRanking[0] || null;
  const targetChain = dag.blockerChains.find((c) => c.key === issueKey) || dag.blockerChains[0] || null;

  const seal = sealAuditContext(
    {
      sprintId: dag.sprintId,
      actionName: "analyze-blocker-blast-radius",
      artifacts: [{ issueKey, summary: dag.summary, cycleBreaks: dag.cycleBreaks, criticalPathKeys: dag.criticalPathKeys }],
      rollbackOperations: dag.cycleBreaks.map((cb) => ({
        target: cb.edgeId,
        compensation: "restore_dependency_edge",
        previousValue: { from: cb.from, to: cb.to }
      }))
    },
    store
  );

  return {
    action: "analyze-blocker-blast-radius",
    issueKey,
    summary: dag.summary,
    targetCascade,
    targetChain,
    cycleBreaks: dag.cycleBreaks,
    criticalPathKeys: dag.criticalPathKeys,
    topologicalWaves: dag.topologicalWaves,
    cascadeRanking: dag.cascadeRanking,
    auditReceipt: seal
  };
}

export function handleReconcileSpecDrift(payload, store = null) {
  const specs = Array.isArray(payload.specs) ? payload.specs : payload.spec ? [payload.spec] : [];
  const issues = Array.isArray(payload.issues) ? payload.issues : [];

  const reports = specs.map((spec) => reconcileSpecAndJiraAc(spec, issues));
  const totalStale = reports.reduce((acc, r) => acc + r.staleIssues.length, 0);
  const totalUnlinked = reports.reduce((acc, r) => acc + r.unlinkedMismatches.length, 0);

  const preImageState = {
    issues: issues.map((i) => ({
      key: i.key,
      syncedSpecVersion: i.syncedSpecVersion || 1,
      acceptanceCriteria: i.acceptanceCriteria || ""
    }))
  };

  const rollbackOperations = reports.flatMap((r) =>
    r.staleIssues.map((s) => ({
      target: s.issueKey,
      compensation: "restore_acceptance_criteria_and_spec_version",
      previousValue: {
        issueKey: s.issueKey,
        syncedSpecVersion: (r.version || 1) - (s.versionDelta || 0)
      }
    }))
  );

  const seal = sealAuditContext(
    {
      sprintId: payload.sprintId || "SPRINT-ACTIVE",
      actionName: "reconcile-spec-drift",
      artifacts: reports,
      preImageState,
      rollbackOperations
    },
    store
  );

  return {
    action: "reconcile-spec-drift",
    specsAnalyzed: reports.length,
    totalStaleIssues: totalStale,
    totalUnlinkedMismatches: totalUnlinked,
    hasDrift: reports.some((r) => r.hasDrift),
    reports,
    auditReceipt: seal
  };
}

export function handleSimulateSprintRebalance(payload, store = null) {
  const trials = Number(payload.trials || 2000);
  const seed = Number(payload.seed || 20261222);
  const optimization = optimizeSprintReassignments(payload, {
    trials,
    seed,
    thresholdLoad: Number(payload.thresholdLoad || 18),
    sprintDays: Number(payload.sprintDays || 10)
  });

  const preImageState = {
    issues: (payload.issues || []).map((i) => ({ key: i.key, assignee: i.assignee })),
    team: (payload.team || []).map((m) => ({ ...m }))
  };

  const rollbackOperations = optimization.reassignments.map((r) => ({
    target: r.issueKey,
    compensation: r.transferType === "pr_reviewer_rebalance" ? "restore_pr_reviewer" : "restore_ticket_assignee",
    previousValue: { from: r.from, to: r.to }
  }));

  const seal = sealAuditContext(
    {
      sprintId: optimization.sprintId,
      actionName: "simulate-sprint-rebalance",
      artifacts: [optimization.baseline, optimization.optimized, optimization.reassignments],
      preImageState,
      rollbackOperations
    },
    store
  );

  return {
    action: "simulate-sprint-rebalance",
    ...optimization,
    auditReceipt: seal
  };
}

/**
 * Central validated Rovo Action Router.
 */
export async function routeRovoAction(actionKey, rawPayload = {}, options = {}) {
  const t0 = performance.now();
  const validation = validateActionPayload(actionKey, rawPayload);
  if (!validation.valid) {
    return {
      ok: false,
      action: actionKey,
      errorCode: validation.errorCode,
      error: validation.message,
      missingFields: validation.missingFields || [],
      latencyMs: Math.round((performance.now() - t0) * 1000) / 1000
    };
  }

  const store = options.store instanceof AuditReceiptStore ? options.store : null;
  let result = null;

  switch (actionKey) {
    case "analyze-blocker-blast-radius":
      result = handleAnalyzeBlockerBlastRadius(rawPayload, store);
      break;
    case "reconcile-spec-drift":
      result = handleReconcileSpecDrift(rawPayload, store);
      break;
    case "simulate-sprint-rebalance":
      result = handleSimulateSprintRebalance(rawPayload, store);
      break;
    case "seal-audit-context":
      result = {
        action: "seal-audit-context",
        receipt: sealAuditContext(rawPayload, store)
      };
      break;
    case "link-sprint-context": {
      const payload = rawPayload.payload || rawPayload;
      const graph = buildSprintContextGraph(payload);
      const prBottlenecks = analyzePrBottlenecks(payload.pullRequests || [], payload.issues || []);
      result = {
        action: "link-sprint-context",
        issueKey: rawPayload.issueKey,
        healthIndex: graph.healthIndex,
        topBlocker: graph.blockerChains[0] || null,
        stalledPrs: prBottlenecks.filter((p) => p.isBottleneck),
        graph
      };
      break;
    }
    case "balance-cognitive-load": {
      const report = balanceCognitiveLoad(rawPayload.team || [], Number(rawPayload.thresholdLoad || 18));
      result = {
        action: "balance-cognitive-load",
        sprintId: rawPayload.sprintId || "SPRINT-ACTIVE",
        ...report
      };
      break;
    }
    case "audit-wcag-specs": {
      if (Array.isArray(rawPayload.issues)) {
        result = {
          action: "audit-wcag-specs",
          ...auditSprintAccessibility(rawPayload.issues)
        };
      } else {
        result = {
          action: "audit-wcag-specs",
          ...auditWcagAcceptanceCriteria(
            rawPayload.issue || { key: rawPayload.issueKey || "CW-101", summary: "", acceptanceCriteria: "" }
          )
        };
      }
      break;
    }
    default:
      break;
  }

  return {
    ok: true,
    action: actionKey,
    latencyMs: Math.round((performance.now() - t0) * 1000) / 1000,
    result
  };
}
