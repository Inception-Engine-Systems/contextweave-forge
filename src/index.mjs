import { buildSprintContextGraph } from "./context_engine.mjs";
import { balanceCognitiveLoad } from "./burnout_balancer.mjs";
import { auditSprintAccessibility, auditWcagAcceptanceCriteria } from "./wcag_spec_auditor.mjs";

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
  if (resolverMod && (resolverMod.default || resolverMod.Resolver)) {
    ResolverImpl = resolverMod.default || resolverMod.Resolver;
  }
  const apiMod = await import("@forge/api");
  forgeApi = apiMod.default || null;
  forgeRoute = apiMod.route || null;
  forgeStorage = apiMod.storage || null;
} catch (_) {
  // Zero-dependency local test and sandbox fallback when @forge/* packages are not installed
}

const resolver = new ResolverImpl();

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

export async function computeSprintBriefing(payload) {
  const contextGraph = buildSprintContextGraph(payload);
  const burnout = balanceCognitiveLoad(payload.team || []);
  const accessibility = auditSprintAccessibility(payload.issues || []);

  const briefing = {
    generatedAt: new Date().toISOString(),
    sprintId: contextGraph.sprintId,
    contextGraph,
    burnout,
    accessibility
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

export const handler = resolver.getDefinitions();

export async function linkContextAction(event) {
  const issueKey = event?.issueKey || "CW-101";
  const graph = buildSprintContextGraph(event?.payload || { issues: [{ key: issueKey, summary: "Target issue" }] });
  return {
    action: "link-sprint-context",
    issueKey,
    healthIndex: graph.healthIndex,
    topBlocker: graph.blockerChains[0] || null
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
