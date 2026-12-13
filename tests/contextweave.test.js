import test from "node:test";
import assert from "node:assert/strict";

import {
  breakDependencyCycles,
  computeCriticalPathAndSlack,
  computeTopologicalWaves,
  detectStronglyConnectedComponents,
  estimateIssueDurationHours,
  inferProjectKey,
  scoreCrossProjectCascade,
  solveJiraDependencyDag,
  validateJiraGraphInput
} from "../src/jira_dag_solver.js";
import {
  diffConfluenceAdfTrees,
  extractAcceptanceRequirements,
  extractInlineText,
  extractThresholds,
  parseAdfDocument,
  reconcileSpecAndJiraAc
} from "../src/confluence_adf_diff.js";
import {
  balanceCognitiveLoad,
  computeContextSwitchEntropy,
  computeGiniCoefficient,
  computeMemberLoad,
  createMulberry32,
  optimizeSprintReassignments,
  runSprintMonteCarlo
} from "../src/sprint_monte_carlo.js";
import {
  AuditReceiptStore,
  buildMerkleSeal,
  canonicalJsonStringify,
  rollbackActionReceipt,
  routeRovoAction,
  sealAuditContext,
  validateActionPayload,
  verifyAuditContextReceipt
} from "../src/rovo_action_router.js";
import {
  analyzePrBottlenecks,
  buildSprintContextGraph,
  detectSpecDrift,
  traceBlockerChains
} from "../src/context_engine.js";
import {
  auditSprintAccessibility,
  auditWcagAcceptanceCriteria
} from "../src/wcag_spec_auditor.js";
import {
  analyzeBlastRadiusAction,
  auditWcagAction,
  balanceLoadAction,
  computeSprintBriefing,
  fetchConfluencePageSnapshot,
  fetchJiraSprintSnapshot,
  handler,
  linkContextAction,
  reconcileSpecDriftAction,
  sealAuditContextAction,
  simulateRebalanceAction
} from "../src/index.js";
import { ENTERPRISE_SCENARIOS, startSandboxServer } from "../src/sandbox_server.js";

const BASE_SCENARIO = ENTERPRISE_SCENARIOS.authMobileGateway;

// --- Jira DAG Solver Tests (Tarjan SCC, Cycle Breaking, CPM Slack, Cross-Project Cascade) ---

test("validateJiraGraphInput normalizes keys, projects, and external placeholders", () => {
  const parsed = validateJiraGraphInput([
    { key: "auth-10", summary: "Token check", blockedBy: ["ext-99"], storyPoints: 3 }
  ]);
  assert.equal(parsed.nodes.length, 2);
  assert.equal(parsed.edges[0].from, "EXT-99");
  assert.equal(parsed.edges[0].to, "AUTH-10");
  assert.equal(parsed.edges[0].crossProject, true);
  assert.equal(inferProjectKey("mob-22"), "MOB");
});

test("estimateIssueDurationHours derives hours from explicit estimate, storyPoints, or priority", () => {
  assert.equal(estimateIssueDurationHours({ estimateHours: 14 }), 14);
  assert.equal(estimateIssueDurationHours({ storyPoints: 5 }), 30);
  assert.equal(estimateIssueDurationHours({ priority: "critical" }), 18);
});

test("detectStronglyConnectedComponents identifies 2-node and 3-node cycles via Tarjan", () => {
  const { nodes, edges } = validateJiraGraphInput([
    { key: "A-1", priority: "critical", blockedBy: ["B-2"] },
    { key: "B-2", priority: "high", blockedBy: ["C-3"] },
    { key: "C-3", priority: "low", blockedBy: ["A-1"] },
    { key: "D-4", priority: "medium", blockedBy: ["C-3"] }
  ]);
  const scc = detectStronglyConnectedComponents(nodes, edges);
  assert.equal(scc.cyclicComponents.length, 1);
  assert.deepEqual(scc.cyclicComponents[0].members, ["A-1", "B-2", "C-3"]);
});

test("detectStronglyConnectedComponents detects self-loop dependency cycles", () => {
  const { nodes, edges } = validateJiraGraphInput([
    { key: "SELF-1", priority: "high", blockedBy: ["SELF-1"] }
  ]);
  const scc = detectStronglyConnectedComponents(nodes, edges);
  assert.equal(scc.cyclicComponents.length, 1);
  assert.equal(scc.cyclicComponents[0].hasSelfLoop, true);
});

test("breakDependencyCycles breaks multi-SCC cycles cleanly leaving an acyclic graph", () => {
  const { nodes, edges } = validateJiraGraphInput([
    { key: "X-1", priority: "critical", blockedBy: ["X-2"] },
    { key: "X-2", priority: "low", blockedBy: ["X-1"] },
    { key: "Y-1", priority: "high", blockedBy: ["Y-2"] },
    { key: "Y-2", priority: "medium", blockedBy: ["Y-1"] }
  ]);
  const scc = detectStronglyConnectedComponents(nodes, edges);
  const broken = breakDependencyCycles(nodes, edges, scc);
  assert.equal(broken.cycleBreaks.length, 2);
  const afterScc = detectStronglyConnectedComponents(nodes, broken.acyclicEdges);
  assert.equal(afterScc.cyclicComponents.length, 0);
});

test("computeTopologicalWaves assigns deterministic waves and detects zero cycles after break", () => {
  const { nodes, edges } = validateJiraGraphInput([
    { key: "N-1", blockedBy: [] },
    { key: "N-2", blockedBy: ["N-1"] },
    { key: "N-3", blockedBy: ["N-1"] },
    { key: "N-4", blockedBy: ["N-2", "N-3"] }
  ]);
  const topo = computeTopologicalWaves(nodes, edges);
  assert.equal(topo.isAcyclic, true);
  assert.equal(topo.waves.length, 3);
  assert.deepEqual(topo.waves[0].keys, ["N-1"]);
  assert.deepEqual(topo.waves[1].keys, ["N-2", "N-3"]);
  assert.deepEqual(topo.waves[2].keys, ["N-4"]);
});

test("computeCriticalPathAndSlack computes exact earliest/latest bounds and zero slack on critical chain", () => {
  const { nodes, edges } = validateJiraGraphInput([
    { key: "CP-1", estimateHours: 10, status: "In Progress", blockedBy: [] },
    { key: "CP-2", estimateHours: 20, status: "In Progress", blockedBy: ["CP-1"] },
    { key: "SIDE-1", estimateHours: 4, status: "In Progress", blockedBy: ["CP-1"] },
    { key: "CP-3", estimateHours: 8, status: "To Do", blockedBy: ["CP-2", "SIDE-1"] }
  ]);
  const topo = computeTopologicalWaves(nodes, edges);
  const cpm = computeCriticalPathAndSlack(nodes, edges, topo.topologicalOrder);
  assert.equal(cpm.projectDurationHours, 38);
  assert.deepEqual(cpm.criticalPathKeys, ["CP-1", "CP-2", "CP-3"]);
  assert.equal(cpm.slackMap.get("SIDE-1").totalSlackHours, 16);
  assert.equal(cpm.slackMap.get("CP-2").totalSlackHours, 0);
});

test("scoreCrossProjectCascade ranks upstream blockers impacting multiple downstream projects highest", () => {
  const dag = solveJiraDependencyDag(BASE_SCENARIO);
  assert.equal(dag.summary.cycleCount, 1);
  assert.ok(dag.summary.crossProjectEdges >= 2);
  assert.ok(dag.cascadeRanking[0].blastRadiusScore >= 60);
  assert.ok(dag.cascadeRanking[0].impactedProjects.length >= 2);
});

test("solveJiraDependencyDag rejects non-array issues cleanly", () => {
  assert.throws(() => validateJiraGraphInput("not-an-array"), /Invalid Jira issue list/);
});

// --- Confluence ADF AST Differ Tests ---

test("parseAdfDocument parses headings, tables, panels, lists, and status badges", () => {
  const adf = {
    type: "doc",
    version: 1,
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Auth Contract" }] },
      {
        type: "panel",
        attrs: { panelType: "warning" },
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Latency MUST stay below 15ms p95 " },
              { type: "status", attrs: { text: "BREAKING", color: "red" } }
            ]
          }
        ]
      },
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Metric" }] }] },
              { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Target" }] }] }
            ]
          },
          {
            type: "tableRow",
            content: [
              { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Contrast" }] }] },
              { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "4.5:1" }] }] }
            ]
          }
        ]
      }
    ]
  };
  const ast = parseAdfDocument(adf);
  assert.deepEqual(ast.sections, ["Auth Contract"]);
  assert.equal(ast.statusBadges.length, 1);
  assert.equal(ast.statusBadges[0].text, "BREAKING");
  assert.equal(ast.tableRows.length, 2);
  assert.ok(extractInlineText(adf).includes("15ms"));
});

test("diffConfluenceAdfTrees detects modified thresholds, added requirements, and status badge flips", () => {
  const spec = BASE_SCENARIO.specs[0];
  const diff = diffConfluenceAdfTrees(spec.previousAdf, spec.adf);
  assert.equal(diff.hasBreakingChanges, true);
  assert.ok(diff.modifiedBlocks.length >= 1);
  assert.ok(diff.addedBlocks.length >= 1);
  assert.ok(diff.statusChanges.length >= 1);
  assert.ok(diff.normativeImpactScore >= 25);
});

test("extractThresholds and extractAcceptanceRequirements parse quantitative constraints", () => {
  const thresholds = extractThresholds("Respond within 15ms p95, enforce 44x44px buttons, 4.5:1 contrast, 90s TTL.");
  assert.deepEqual(thresholds, ["15ms", "4.5:1", "44x44px", "90s"]);
  const reqs = extractAcceptanceRequirements("Gateway MUST rotate keys every 90s.");
  assert.equal(reqs.length, 1);
  assert.equal(reqs[0].normativeVerb, "MUST");
});

test("reconcileSpecAndJiraAc detects both linked threshold drift and unlinked Jira spec mismatches", () => {
  const spec = {
    pageId: "CONF-99",
    title: "Gateway Refresh Security",
    version: 5,
    updatedAt: "2026-12-10T10:00:00Z",
    linkedIssues: ["GW-1"],
    adf: {
      type: "doc",
      version: 1,
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "OAuth refresh gateway MUST complete within 15ms p95 and rotate keys every 90s." }]
        }
      ]
    }
  };
  const issues = [
    {
      key: "GW-1",
      summary: "Gateway refresh route",
      updatedAt: "2026-12-01T10:00:00Z",
      syncedSpecVersion: 3,
      acceptanceCriteria: "OAuth refresh gateway completes within 40ms p95."
    },
    {
      key: "GW-2",
      summary: "OAuth refresh gateway edge retry",
      updatedAt: "2026-12-09T10:00:00Z",
      syncedSpecVersion: 5,
      acceptanceCriteria: "OAuth refresh gateway rotates keys every 300s under retry."
    }
  ];
  const rec = reconcileSpecAndJiraAc(spec, issues);
  assert.equal(rec.hasDrift, true);
  assert.ok(rec.staleIssues.some((s) => s.issueKey === "GW-1"));
  assert.ok(rec.unlinkedMismatches.some((u) => u.issueKey === "GW-2"));
  assert.equal(rec.staleIssues[0].suggestedAdfPatch.type, "panel");
});

// --- Deterministic PRNG, Monte Carlo & Burnout Gini Tests ---

test("createMulberry32 produces identical deterministic streams for equal seeds", () => {
  const rngA = createMulberry32(98765);
  const rngB = createMulberry32(98765);
  const seqA = [rngA(), rngA(), rngA(), rngA()];
  const seqB = [rngB(), rngB(), rngB(), rngB()];
  assert.deepEqual(seqA, seqB);
});

test("runSprintMonteCarlo runs 2,000 trials and outputs monotonic p50 <= p85 <= p95 delivery forecasts", () => {
  const mcA = runSprintMonteCarlo(BASE_SCENARIO, { trials: 2000, seed: 20261222 });
  const mcB = runSprintMonteCarlo(BASE_SCENARIO, { trials: 2000, seed: 20261222 });
  assert.equal(mcA.trials, 2000);
  assert.deepEqual(mcA, mcB);
  assert.ok(mcA.p50Hours <= mcA.p85Hours && mcA.p85Hours <= mcA.p95Hours);
  assert.ok(mcA.p50Days <= mcA.p85Days && mcA.p85Days <= mcA.p95Days);
  assert.equal(mcA.histogram.length, 8);
  assert.match(mcA.p85DeliveryDate, /^\d{4}-\d{2}-\d{2}$/);
});

test("computeGiniCoefficient and computeContextSwitchEntropy capture load skew accurately", () => {
  assert.equal(computeGiniCoefficient([10, 10, 10]), 0);
  assert.ok(computeGiniCoefficient([42, 4, 4]) > 0.45);
  assert.equal(computeMemberLoad({ openIssues: 2, pendingReviews: 2, contextSwitches: 1, afterHoursCommits: 1 }), 13.8);
  assert.equal(computeContextSwitchEntropy([{ contextSwitches: 4 }, { contextSwitches: 4 }]), 1);
});

test("balanceCognitiveLoad and optimizeSprintReassignments reduce Gini and improve p85 delivery odds", () => {
  const bal = balanceCognitiveLoad(BASE_SCENARIO.team, 18);
  assert.equal(bal.status, "imbalanced");
  assert.ok(bal.projectedGiniCoefficient < bal.giniCoefficient);
  const opt = optimizeSprintReassignments(BASE_SCENARIO, { trials: 2000, seed: 20261222 });
  assert.ok(opt.deltas.giniReduction > 0);
  assert.ok(opt.optimized.p85Days <= opt.baseline.p85Days);
  assert.ok(opt.reassignments.length >= 1);
});

// --- Rovo Action Router, Canonical Merkle Sealing & Rollback Tests ---

test("validateActionPayload enforces schemas and rejects invalid action keys or missing fields", () => {
  const unknown = validateActionPayload("not-a-rovo-action", {});
  assert.equal(unknown.valid, false);
  assert.equal(unknown.errorCode, "UNKNOWN_ROVO_ACTION");

  const missing = validateActionPayload("analyze-blocker-blast-radius", {});
  assert.equal(missing.valid, false);
  assert.deepEqual(missing.missingFields, ["issueKey"]);

  const ok = validateActionPayload("simulate-sprint-rebalance", { issues: [], team: [] });
  assert.equal(ok.valid, true);
});

test("canonicalJsonStringify and buildMerkleSeal are invariant to object key order", () => {
  const a = { z: 1, a: { d: 4, c: [3, { y: 2, x: 1 }] } };
  const b = { a: { c: [3, { x: 1, y: 2 }], d: 4 }, z: 1 };
  assert.equal(canonicalJsonStringify(a), canonicalJsonStringify(b));
  const m1 = buildMerkleSeal([a]);
  const m2 = buildMerkleSeal([b]);
  assert.equal(m1.merkleRoot, m2.merkleRoot);
});

test("sealAuditContext and verifyAuditContextReceipt detect 1-field tampering immediately", () => {
  const store = new AuditReceiptStore();
  const receipt = sealAuditContext(
    {
      sprintId: "SPRINT-TEST",
      actionName: "simulate-sprint-rebalance",
      artifacts: [{ ticket: "AUTH-101", assignee: "Devon" }, { ticket: "AUTH-102", assignee: "Priya" }],
      rollbackOperations: [{ target: "AUTH-101", compensation: "restore_assignee", previousValue: "Maya" }]
    },
    store
  );
  assert.equal(verifyAuditContextReceipt(receipt).valid, true);

  const tampered = structuredClone(receipt);
  tampered.artifacts[1].assignee = "Mallory";
  const check = verifyAuditContextReceipt(tampered);
  assert.equal(check.valid, false);
  assert.deepEqual(check.corruptedLeaves, [1]);
});

test("rollbackActionReceipt compensates operations in reverse order and preserves pre-image", () => {
  const store = new AuditReceiptStore();
  const receipt = sealAuditContext(
    {
      sprintId: "SPRINT-RB",
      actionName: "reconcile-spec-drift",
      artifacts: [{ issueKey: "AUTH-101", syncedSpecVersion: 4 }],
      preImageState: { issues: [{ key: "AUTH-101", syncedSpecVersion: 2 }] },
      rollbackOperations: [
        { target: "AUTH-101", compensation: "restore_spec_version", previousValue: 2 },
        { target: "AUTH-102", compensation: "restore_spec_version", previousValue: 3 }
      ]
    },
    store
  );
  const rb = rollbackActionReceipt(receipt.receiptId, store);
  assert.equal(rb.status, "ROLLED_BACK");
  assert.equal(rb.appliedCompensations[0].target, "AUTH-102");
  assert.equal(rb.appliedCompensations[1].target, "AUTH-101");
  assert.equal(rb.restoredState.issues[0].syncedSpecVersion, 2);
});

test("rollbackActionReceipt refuses to roll back a tampered audit receipt", () => {
  const receipt = sealAuditContext({ sprintId: "SPRINT-X", artifacts: [{ ok: true }] });
  receipt.artifacts[0].ok = false;
  assert.throws(() => rollbackActionReceipt(receipt), /Refusing rollback on tampered receipt/);
});

test("routeRovoAction dispatches all 4 v2.0 Rovo actions deterministically", async () => {
  const store = new AuditReceiptStore();
  const r1 = await routeRovoAction(
    "analyze-blocker-blast-radius",
    { issueKey: "AUTH-101", issues: BASE_SCENARIO.issues },
    { store }
  );
  assert.equal(r1.ok, true);
  assert.equal(r1.result.cycleBreaks.length, 1);

  const r2 = await routeRovoAction(
    "reconcile-spec-drift",
    { specs: BASE_SCENARIO.specs, issues: BASE_SCENARIO.issues },
    { store }
  );
  assert.equal(r2.ok, true);
  assert.equal(r2.result.hasDrift, true);

  const r3 = await routeRovoAction("simulate-sprint-rebalance", BASE_SCENARIO, { store });
  assert.equal(r3.ok, true);
  assert.ok(r3.result.deltas.giniReduction > 0);

  const r4 = await routeRovoAction(
    "seal-audit-context",
    { sprintId: "SPRINT-42", artifacts: [{ gate: "passed" }] },
    { store }
  );
  assert.equal(r4.ok, true);
  assert.equal(verifyAuditContextReceipt(r4.result.receipt).valid, true);
});

// --- Legacy Compatibility, WCAG 2.2 AA & Forge Entrypoint Tests ---

test("traceBlockerChains and analyzePrBottlenecks bridge cleanly with v2.0 context engine", () => {
  const chains = traceBlockerChains(BASE_SCENARIO.issues);
  assert.ok(chains.some((c) => c.hasCycle));
  const bottlenecks = analyzePrBottlenecks(BASE_SCENARIO.pullRequests, BASE_SCENARIO.issues);
  assert.equal(bottlenecks[0].isBottleneck, true);
  assert.ok(bottlenecks[0].bottleneckScore >= 70);
  const drift = detectSpecDrift(BASE_SCENARIO.specs, BASE_SCENARIO.issues);
  assert.equal(drift[0].hasDrift, true);
});

test("auditWcagAcceptanceCriteria evaluates ADF and plain text acceptance criteria accurately", () => {
  const weak = auditWcagAcceptanceCriteria(BASE_SCENARIO.issues[1]);
  assert.equal(weak.compliant, false);
  const strong = auditWcagAcceptanceCriteria(BASE_SCENARIO.issues[3]);
  assert.equal(strong.compliant, true);
  assert.equal(strong.wcagReadinessScore, 100);
  const sprintA11y = auditSprintAccessibility(BASE_SCENARIO.issues);
  assert.equal(sprintA11y.totalAudited, 6);
});

test("Forge src/index.js resolvers and action handlers work cleanly outside Forge cloud sandbox", async () => {
  assert.equal(typeof handler, "function");
  const resolvedBriefing = await handler({
    call: { functionKey: "getSprintBriefing", payload: BASE_SCENARIO },
    context: {}
  });
  assert.equal(resolvedBriefing.sprintId, BASE_SCENARIO.sprintId);
  const resolvedDag = await handler({
    call: { functionKey: "solveDependencyDag", payload: { issues: BASE_SCENARIO.issues } },
    context: {}
  });
  assert.equal(resolvedDag.cycleBreaks.length, 1);
  assert.equal(await fetchJiraSprintSnapshot("AUTH-101"), null);
  assert.equal(await fetchConfluencePageSnapshot("CONF-88"), null);

  const briefing = await computeSprintBriefing(BASE_SCENARIO);
  assert.ok(briefing.auditSeal.merkleRoot.length === 64);

  const a1 = await linkContextAction({ issueKey: "AUTH-101", payload: BASE_SCENARIO });
  assert.equal(a1.action, "link-sprint-context");
  const a2 = await balanceLoadAction({ sprintId: "SPRINT-42", team: BASE_SCENARIO.team });
  assert.equal(a2.action, "balance-cognitive-load");
  const a3 = await auditWcagAction({ issue: BASE_SCENARIO.issues[3] });
  assert.equal(a3.compliant, true);
  const a4 = await analyzeBlastRadiusAction({ issueKey: "AUTH-101", issues: BASE_SCENARIO.issues });
  assert.equal(a4.action, "analyze-blocker-blast-radius");
  const a5 = await reconcileSpecDriftAction({ specs: BASE_SCENARIO.specs, issues: BASE_SCENARIO.issues });
  assert.equal(a5.action, "reconcile-spec-drift");
  const a6 = await simulateRebalanceAction(BASE_SCENARIO);
  assert.equal(a6.action, "simulate-sprint-rebalance");
  const a7 = await sealAuditContextAction({ sprintId: "SPRINT-42", artifacts: [{ ready: true }] });
  assert.equal(a7.action, "seal-audit-context");
});

test("solveJiraDependencyDag preserves external blocker nodes and computes freeSlackHours", () => {
  const dag = solveJiraDependencyDag({
    sprintId: "EXT-SLACK",
    issues: [
      { key: "API-1", estimateHours: 8, status: "In Progress", blockedBy: ["EXT-10"] },
      { key: "API-2", estimateHours: 16, status: "In Progress", blockedBy: [] }
    ]
  });
  assert.equal(dag.summary.externalDependencies, 1);
  assert.equal(dag.criticalPathHours, 16);
  const api1 = dag.slackTable.find((r) => r.key === "API-1");
  assert.equal(api1.totalSlackHours, 0);
});

test("parseAdfDocument handles plain text markdown fallback cleanly", () => {
  const ast = parseAdfDocument("Line 1 MUST pass 4.5:1 contrast.\nLine 2 SHALL complete within 20ms.");
  assert.equal(ast.blocks.length, 2);
  assert.equal(ast.blocks[0].category, "accessibility");
  assert.equal(ast.blocks[1].category, "latency");
});

test("runSprintMonteCarlo models higher scope creep when specs have drifted versions", () => {
  const cleanSprint = {
    ...BASE_SCENARIO,
    specs: [{ pageId: "CONF-1", version: 1, linkedIssues: [] }]
  };
  const cleanMc = runSprintMonteCarlo(cleanSprint, { trials: 2000, seed: 101 });
  const driftedMc = runSprintMonteCarlo(BASE_SCENARIO, { trials: 2000, seed: 101 });
  assert.ok(driftedMc.scopeCreepRiskPct > cleanMc.scopeCreepRiskPct);
  assert.ok(driftedMc.avgScopeCreepHours >= cleanMc.avgScopeCreepHours);
});

test("routeRovoAction rejects malformed payloads with structured error codes", async () => {
  const badAction = await routeRovoAction("unknown-verb", {});
  assert.equal(badAction.ok, false);
  assert.equal(badAction.errorCode, "UNKNOWN_ROVO_ACTION");
  const missingSpec = await routeRovoAction("reconcile-spec-drift", { issues: [] });
  assert.equal(missingSpec.ok, false);
  assert.equal(missingSpec.errorCode, "SCHEMA_VALIDATION_FAILED");
});

test("Forge resolver handler dispatches diffConfluenceAdf, runMonteCarlo, verifyAuditSeal, and rollbackAuditReceipt", async () => {
  const diff = await handler({
    call: {
      functionKey: "diffConfluenceAdf",
      payload: {
        baseAdf: BASE_SCENARIO.specs[0].previousAdf,
        targetAdf: BASE_SCENARIO.specs[0].adf
      }
    },
    context: {}
  });
  assert.equal(diff.hasBreakingChanges, true);

  const mc = await handler({
    call: { functionKey: "runMonteCarlo", payload: BASE_SCENARIO },
    context: {}
  });
  assert.ok(mc.reassignments.length >= 1);

  const sealed = await handler({
    call: {
      functionKey: "routeRovoAction",
      payload: {
        actionKey: "seal-audit-context",
        input: {
          sprintId: "SPRINT-FORGE",
          artifacts: [{ ok: true }],
          rollbackOperations: [{ target: "AUTH-101", compensation: "restore", previousValue: "Maya" }]
        }
      }
    },
    context: {}
  });
  assert.equal(sealed.ok, true);
  const receipt = sealed.result.receipt;
  const verified = await handler({
    call: { functionKey: "verifyAuditSeal", payload: { receipt } },
    context: {}
  });
  assert.equal(verified.valid, true);
  const rolledBack = await handler({
    call: { functionKey: "rollbackAuditReceipt", payload: { receiptId: receipt.receiptId } },
    context: {}
  });
  assert.equal(rolledBack.status, "ROLLED_BACK");
});

test("sandbox_server.js handles 404 routes and unknown JSON-RPC methods gracefully", async () => {
  const srv = await startSandboxServer({ host: "127.0.0.1", port: 0 });
  const base = `http://127.0.0.1:${srv.port}`;
  try {
    const missing = await fetch(`${base}/nonexistent-path`);
    assert.equal(missing.status, 404);
    const badRpc = await fetch(`${base}/rpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "unknown/method", params: {} })
    }).then((r) => r.json());
    assert.equal(badRpc.error.code, -32601);
  } finally {
    await new Promise((resolve) => srv.server.close(resolve));
  }
});

test("buildSprintContextGraph rejects invalid payloads deterministically", () => {
  assert.throws(() => buildSprintContextGraph(null), /Invalid sprint payload/);
});

// --- Standalone HTTP & JSON-RPC 2.0 Judge Server Integration Tests ---

test("sandbox_server.js serves healthz, presets, DAG/ADF/MonteCarlo REST APIs, and JSON-RPC 2.0", async () => {
  const srv = await startSandboxServer({ host: "127.0.0.1", port: 0 });
  const base = `http://127.0.0.1:${srv.port}`;
  try {
    const hz = await fetch(`${base}/healthz`).then((r) => r.json());
    assert.equal(hz.ok, true);
    assert.equal(hz.actions.length, 7);

    const presets = await fetch(`${base}/api/presets`).then((r) => r.json());
    assert.equal(presets.ok, true);
    assert.ok(presets.presets.length >= 3);

    const dagRes = await fetch(`${base}/api/dag/solve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ issues: BASE_SCENARIO.issues })
    }).then((r) => r.json());
    assert.equal(dagRes.summary.cycleCount, 1);

    const adfRes = await fetch(`${base}/api/adf/diff`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseAdf: BASE_SCENARIO.specs[0].previousAdf,
        targetAdf: BASE_SCENARIO.specs[0].adf
      })
    }).then((r) => r.json());
    assert.equal(adfRes.hasBreakingChanges, true);

    const mcRes = await fetch(`${base}/api/montecarlo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(BASE_SCENARIO)
    }).then((r) => r.json());
    assert.equal(mcRes.simulation.trials, 2000);

    const rpcInit = await fetch(`${base}/rpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })
    }).then((r) => r.json());
    assert.equal(rpcInit.result.serverInfo.name, "contextweave-forge");

    const rpcCall = await fetch(`${base}/rpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "rovo/call",
        params: { action: "analyze-blocker-blast-radius", input: { issueKey: "AUTH-101", issues: BASE_SCENARIO.issues } }
      })
    }).then((r) => r.json());
    assert.equal(rpcCall.result.ok, true);
    const receipt = rpcCall.result.result.auditReceipt;

    const verifyRes = await fetch(`${base}/api/audit/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ receipt })
    }).then((r) => r.json());
    assert.equal(verifyRes.valid, true);

    const rbRes = await fetch(`${base}/api/audit/rollback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ receiptId: receipt.receiptId })
    }).then((r) => r.json());
    assert.equal(rbRes.status, "ROLLED_BACK");

    const rootHtml = await fetch(`${base}/`).then((r) => r.text());
    assert.ok(rootHtml.includes("ContextWeave"));
  } finally {
    await new Promise((resolve) => srv.server.close(resolve));
  }
});
