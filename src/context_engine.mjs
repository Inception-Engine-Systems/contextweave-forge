/**
 * ContextWeave Context Engine
 * Cross-links Jira blocker chains, pull-request review bottlenecks,
 * and Confluence specification drift into deterministic sprint diagnostics.
 */

const SEVERITY_WEIGHTS = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1
};

export function validateSprintPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid sprint payload: expected an object.");
  }
  const issues = Array.isArray(payload.issues) ? payload.issues : [];
  const pullRequests = Array.isArray(payload.pullRequests) ? payload.pullRequests : [];
  const specs = Array.isArray(payload.specs) ? payload.specs : [];
  return { issues, pullRequests, specs };
}

/**
 * Computes transitive blocker chains via DFS with cycle detection.
 */
export function traceBlockerChains(issues) {
  const byKey = new Map();
  for (const issue of issues) {
    if (issue && issue.key) {
      byKey.set(issue.key, issue);
    }
  }

  const chains = [];
  for (const issue of issues) {
    if (!issue || !issue.key) continue;
    const visited = new Set([issue.key]);
    const queue = [...(Array.isArray(issue.blockedBy) ? issue.blockedBy : [])];
    const upstream = [];
    let hasCycle = false;

    while (queue.length > 0) {
      const depKey = queue.shift();
      if (depKey === issue.key) {
        hasCycle = true;
        continue;
      }
      if (visited.has(depKey)) continue;
      visited.add(depKey);
      const depIssue = byKey.get(depKey);
      upstream.push({
        key: depKey,
        status: depIssue ? depIssue.status : "external",
        summary: depIssue ? depIssue.summary : "External dependency",
        priority: depIssue ? (depIssue.priority || "medium") : "medium"
      });
      if (depIssue && Array.isArray(depIssue.blockedBy)) {
        for (const nextKey of depIssue.blockedBy) {
          if (nextKey === issue.key) {
            hasCycle = true;
          } else if (!visited.has(nextKey)) {
            queue.push(nextKey);
          }
        }
      }
    }

    const activeUpstream = upstream.filter(
      (item) => String(item.status).toLowerCase() !== "done"
    );
    const weight = SEVERITY_WEIGHTS[String(issue.priority || "medium").toLowerCase()] || 2;
    const riskScore = Math.min(100, activeUpstream.length * 22 + weight * 8 + (hasCycle ? 25 : 0));

    chains.push({
      key: issue.key,
      summary: issue.summary || "",
      status: issue.status || "To Do",
      priority: issue.priority || "medium",
      assignee: issue.assignee || "Unassigned",
      upstreamBlockers: upstream,
      activeBlockerCount: activeUpstream.length,
      hasCycle,
      riskScore
    });
  }

  return chains.sort((a, b) => b.riskScore - a.riskScore);
}

/**
 * Detects pull requests stalling linked Jira issues and computes review latency pressure.
 */
export function analyzePrBottlenecks(pullRequests, issues) {
  const issueMap = new Map(issues.map((i) => [i.key, i]));
  const bottlenecks = [];

  for (const pr of pullRequests) {
    if (!pr || !pr.id) continue;
    const ageHours = Number(pr.ageHours || 0);
    const approvals = Number(pr.approvals || 0);
    const requiredApprovals = Number(pr.requiredApprovals || 2);
    const missingApprovals = Math.max(0, requiredApprovals - approvals);
    const linkedIssue = issueMap.get(pr.issueKey);
    const isBlockedLane = ageHours >= 24 && missingApprovals > 0;

    const bottleneckScore = Math.min(
      100,
      Math.round(ageHours * 1.15 + missingApprovals * 18 + (pr.ciFailing ? 22 : 0))
    );

    bottlenecks.push({
      id: pr.id,
      title: pr.title || pr.id,
      issueKey: pr.issueKey || "UNLINKED",
      issueSummary: linkedIssue ? linkedIssue.summary : "Unlinked PR",
      author: pr.author || "unknown",
      reviewers: Array.isArray(pr.reviewers) ? pr.reviewers : [],
      ageHours,
      missingApprovals,
      ciFailing: Boolean(pr.ciFailing),
      isBottleneck: isBlockedLane || Boolean(pr.ciFailing),
      bottleneckScore
    });
  }

  return bottlenecks.sort((a, b) => b.bottleneckScore - a.bottleneckScore);
}

/**
 * Detects Confluence specification drift relative to Jira ticket versions & AC hashes.
 */
export function detectSpecDrift(specs, issues) {
  const issueMap = new Map(issues.map((i) => [i.key, i]));
  const driftReports = [];

  for (const spec of specs) {
    if (!spec || !spec.pageId) continue;
    const linkedKeys = Array.isArray(spec.linkedIssues) ? spec.linkedIssues : [];
    const specUpdatedAt = Date.parse(spec.updatedAt || "") || 0;
    const staleIssues = [];

    for (const key of linkedKeys) {
      const issue = issueMap.get(key);
      if (!issue) continue;
      const issueUpdatedAt = Date.parse(issue.updatedAt || "") || 0;
      const driftHours = Math.round((specUpdatedAt - issueUpdatedAt) / 3600000);
      if (driftHours > 6 || (spec.version || 1) > (issue.syncedSpecVersion || 1)) {
        staleIssues.push({
          issueKey: key,
          issueSummary: issue.summary,
          versionDelta: Math.max(0, (spec.version || 1) - (issue.syncedSpecVersion || 1)),
          driftHours: Math.max(0, driftHours)
        });
      }
    }

    driftReports.push({
      pageId: spec.pageId,
      title: spec.title || "Untitled Confluence Spec",
      version: spec.version || 1,
      staleIssues,
      hasDrift: staleIssues.length > 0
    });
  }

  return driftReports;
}

export function buildSprintContextGraph(payload) {
  const { issues, pullRequests, specs } = validateSprintPayload(payload);
  const blockerChains = traceBlockerChains(issues);
  const prBottlenecks = analyzePrBottlenecks(pullRequests, issues);
  const specDrift = detectSpecDrift(specs, issues);

  const highRiskIssues = blockerChains.filter((c) => c.riskScore >= 40).length;
  const stalledPrs = prBottlenecks.filter((p) => p.isBottleneck).length;
  const driftedSpecs = specDrift.filter((s) => s.hasDrift).length;

  const healthIndex = Math.max(
    0,
    100 - highRiskIssues * 14 - stalledPrs * 12 - driftedSpecs * 15
  );

  return {
    sprintId: payload.sprintId || "SPRINT-ACTIVE",
    healthIndex,
    summary: {
      totalIssues: issues.length,
      highRiskIssues,
      stalledPrs,
      driftedSpecs
    },
    blockerChains,
    prBottlenecks,
    specDrift
  };
}
