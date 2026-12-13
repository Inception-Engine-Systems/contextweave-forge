/**
 * ContextWeave Forge v2.0 Primary Entrypoint
 * Exposes Atlassian Forge Custom UI Resolvers, Jira/Confluence REST v3/v2 API clients,
 * Forge App Storage persistence, and all 7 Rovo Agent action handlers.
 */

import { buildSprintContextGraph } from "./context_engine.js";
import { balanceCognitiveLoad } from "./burnout_balancer.js";
import { auditSprintAccessibility, auditWcagAcceptanceCriteria } from "./wcag_spec_auditor.js";
import { solveJiraDependencyDag } from "./jira_dag_solver.js";
import { diffConfluenceAdfTrees, reconcileSpecAndJiraAc } from "./confluence_adf_diff.js";
import { optimizeSprintReassignments, runSprintMonteCarlo } from "./sprint_monte_carlo.js";
import {
  AuditReceiptStore,
  rollbackActionReceipt,
  routeRovoAction,
  sealAuditContext,
  verifyAuditContextReceipt
} from "./rovo_action_router.js";

class LocalResolverFallback {
  constructor() {
    this.handlers = new Map();
  }
  define(name, fn) {
    this.handlers.set(name, fn);
  }
  getDefinitions() {
    return Object.fromEntries(this.handlers.entries());
  }
}

let ResolverImpl = LocalResolverFallback;
let forgeApi = null;
let forgeRoute = null;
let forgeStorage = null;

try {
  const resolverMod = await import("@forge/resolver");
  const candidate =
    (typeof resolverMod?.default === "function" && resolverMod.default) ||
    (typeof resolverMod?.default?.default === "function" && resolverMod.default.default) ||
    (typeof resolverMod?.Resolver === "function" && resolverMod.Resolver) ||
    null;
  if (candidate) {
    ResolverImpl = candidate;
  }
  const apiMod = await import("@forge/api");
  forgeApi = apiMod?.default?.default || apiMod?.default || null;
  forgeRoute = apiMod?.route || apiMod?.default?.route || null;
  forgeStorage = apiMod?.storage || apiMod?.default?.storage || null;
} catch (_) {
  // Zero-dependency local test and sandbox fallback when Forge runtime globals are absent
}

const resolver = new ResolverImpl();
export const forgeAuditStore = new AuditReceiptStore();

export async function fetchJiraSprintSnapshot(issueKey) {
  try {
    if (forgeApi && forgeRoute) {
      const res = await forgeApi.asUser().requestJira(forgeRoute`/rest/api/3/issue/${issueKey}`);
      if (res && res.ok) {
        return await res.json();
      }
    }
  } catch (_) {
    // Offline or sandbox fallback handled cleanly by caller
  }
  return null;
}

export async function fetchJiraIssueLinks(jqlQuery) {
  try {
    if (forgeApi && forgeRoute) {
      const res = await forgeApi
        .asUser()
        .requestJira(forgeRoute`/rest/api/3/search/jql?jql=${jqlQuery}&maxResults=50`);
      if (res && res.ok) {
        return await res.json();
      }
    }
  } catch (_) {
    // Offline or sandbox fallback handled cleanly by caller
  }
  return null;
}

export async function fetchConfluencePageSnapshot(pageId) {
  try {
    if (forgeApi && forgeRoute) {
      const res = await forgeApi
        .asUser()
        .requestConfluence(forgeRoute`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`);
      if (res && res.ok) {
        return await res.json();
      }
    }
  } catch (_) {
    // Offline or sandbox fallback handled cleanly by caller
  }
  return null;
}

export async function computeSprintBriefing(payload) {
  const contextGraph = buildSprintContextGraph(payload);
  const burnout = balanceCognitiveLoad(payload.team || []);
  const accessibility = auditSprintAccessibility(payload.issues || []);
  const monteCarlo = runSprintMonteCarlo(payload, {
    trials: Number(payload.trials || 2000),
    seed: Number(payload.seed || 20261222)
  });
  const rebalance = optimizeSprintReassignments(payload, {
    trials: Number(payload.trials || 2000),
    seed: Number(payload.seed || 20261222)
  });

  const auditSeal = sealAuditContext(
    {
      sprintId: contextGraph.sprintId,
      actionName: "compute-sprint-briefing",
      artifacts: [
        contextGraph.summary,
        contextGraph.cycleBreaks,
        rebalance.reassignments,
        accessibility
      ],
      preImageState: {
        issues: (payload.issues || []).map((i) => ({ key: i.key, assignee: i.assignee })),
        team: (payload.team || []).map((m) => ({ ...m }))
      },
      rollbackOperations: rebalance.reassignments.map((r) => ({
        target: r.issueKey,
        compensation: r.transferType || "restore_assignee",
        previousValue: { from: r.from, to: r.to }
      }))
    },
    forgeAuditStore
  );

  const briefing = {
    generatedAt: new Date().toISOString(),
    sprintId: contextGraph.sprintId,
    contextGraph,
    burnout,
    accessibility,
    monteCarlo,
    rebalance,
    auditSeal
  };

  try {
    if (forgeStorage && typeof forgeStorage.set === "function") {
      await forgeStorage.set(`briefing:${contextGraph.sprintId}`, briefing);
    }
  } catch (_) {
    // Non-Forge test runtime skips Forge app storage
  }

  return briefing;
}

resolver.define("getSprintBriefing", async ({ payload }) => {
  return computeSprintBriefing(payload || {});
});

resolver.define("solveDependencyDag", async ({ payload }) => {
  return solveJiraDependencyDag(payload || { issues: [] });
});

resolver.define("diffConfluenceAdf", async ({ payload }) => {
  if (payload?.baseAdf && payload?.targetAdf) {
    return diffConfluenceAdfTrees(payload.baseAdf, payload.targetAdf);
  }
  return reconcileSpecAndJiraAc(payload?.spec || { pageId: "CONF-1", version: 1 }, payload?.issues || []);
});

resolver.define("runMonteCarlo", async ({ payload }) => {
  return optimizeSprintReassignments(payload || {}, {
    trials: Number(payload?.trials || 2000),
    seed: Number(payload?.seed || 20261222)
  });
});

resolver.define("routeRovoAction", async ({ payload }) => {
  return routeRovoAction(payload?.actionKey, payload?.input || payload || {}, { store: forgeAuditStore });
});

resolver.define("verifyAuditSeal", async ({ payload }) => {
  return verifyAuditContextReceipt(payload?.receipt || payload);
});

resolver.define("rollbackAuditReceipt", async ({ payload }) => {
  return rollbackActionReceipt(payload?.receipt || payload?.receiptId, forgeAuditStore);
});

resolver.define("auditSingleIssue", async ({ payload }) => {
  const issue = payload && payload.issue ? payload.issue : {};
  return auditWcagAcceptanceCriteria(issue);
});

resolver.define("getJiraIssueContext", async ({ payload }) => {
  const key = payload && payload.issueKey ? String(payload.issueKey) : "";
  if (!key) {
    return { error: "issueKey is required" };
  }
  const liveIssue = await fetchJiraSprintSnapshot(key);
  return { issueKey: key, liveIssue };
});

resolver.define("getConfluenceSpecContext", async ({ payload }) => {
  const pageId = payload && payload.pageId ? String(payload.pageId) : "";
  if (!pageId) {
    return { error: "pageId is required" };
  }
  const livePage = await fetchConfluencePageSnapshot(pageId);
  return { pageId, livePage };
});

export const handler = resolver.getDefinitions();

export async function linkContextAction(event) {
  const issueKey = event?.issueKey || "CW-101";
  const liveIssue = await fetchJiraSprintSnapshot(issueKey);
  const basePayload = event?.payload || {
    issues: [
      {
        key: issueKey,
        summary: liveIssue?.fields?.summary || "Target issue",
        priority: liveIssue?.fields?.priority?.name?.toLowerCase() || "high",
        status: liveIssue?.fields?.status?.name || "In Progress"
      }
    ]
  };
  const graph = buildSprintContextGraph(basePayload);
  return {
    action: "link-sprint-context",
    issueKey,
    liveJiraConnected: Boolean(liveIssue),
    healthIndex: graph.healthIndex,
    topBlocker: graph.blockerChains[0] || null,
    cycleCount: graph.summary.cycleCount
  };
}

export async function balanceLoadAction(event) {
  const result = balanceCognitiveLoad(event?.team || []);
  return {
    action: "balance-cognitive-load",
    sprintId: event?.sprintId || "SPRINT-ACTIVE",
    ...result
  };
}

export async function auditWcagAction(event) {
  const report = auditWcagAcceptanceCriteria(
    event?.issue || { key: event?.issueKey || "CW-101", summary: "", acceptanceCriteria: "" }
  );
  return {
    action: "audit-wcag-specs",
    ...report
  };
}

export async function analyzeBlastRadiusAction(event) {
  const dispatched = await routeRovoAction(
    "analyze-blocker-blast-radius",
    {
      issueKey: event?.issueKey || "CW-101",
      sprintId: event?.sprintId || "SPRINT-ACTIVE",
      issues: event?.issues || event?.payload?.issues || [
        { key: event?.issueKey || "CW-101", summary: "Target issue", priority: "high", status: "In Progress", blockedBy: [] }
      ]
    },
    { store: forgeAuditStore }
  );
  return dispatched.ok ? dispatched.result : dispatched;
}

export async function reconcileSpecDriftAction(event) {
  const pageId = event?.pageId || event?.specs?.[0]?.pageId || "CONF-88";
  const livePage = await fetchConfluencePageSnapshot(pageId);
  const specs = event?.specs || [
    {
      pageId,
      title: livePage?.title || "Confluence Architecture Spec",
      version: livePage?.version?.number || 2,
      adf: livePage?.body?.atlas_doc_format?.value ? JSON.parse(livePage.body.atlas_doc_format.value) : undefined,
      linkedIssues: event?.linkedIssues || ["CW-101"]
    }
  ];
  const dispatched = await routeRovoAction(
    "reconcile-spec-drift",
    { sprintId: event?.sprintId || "SPRINT-ACTIVE", specs, issues: event?.issues || [] },
    { store: forgeAuditStore }
  );
  return dispatched.ok ? dispatched.result : dispatched;
}

export async function simulateRebalanceAction(event) {
  const dispatched = await routeRovoAction(
    "simulate-sprint-rebalance",
    {
      sprintId: event?.sprintId || "SPRINT-ACTIVE",
      issues: event?.issues || [],
      team: event?.team || [],
      pullRequests: event?.pullRequests || [],
      specs: event?.specs || [],
      trials: event?.trials || 2000,
      seed: event?.seed || 20261222
    },
    { store: forgeAuditStore }
  );
  return dispatched.ok ? dispatched.result : dispatched;
}

export async function sealAuditContextAction(event) {
  const dispatched = await routeRovoAction(
    "seal-audit-context",
    {
      sprintId: event?.sprintId || "SPRINT-ACTIVE",
      actionName: event?.actionName || "seal-audit-context",
      artifacts: event?.artifacts || [],
      preImageState: event?.preImageState || null,
      rollbackOperations: event?.rollbackOperations || []
    },
    { store: forgeAuditStore }
  );
  return dispatched.ok ? dispatched.result : dispatched;
}
