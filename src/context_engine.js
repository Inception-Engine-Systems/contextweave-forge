/**
 * ContextWeave Context Engine (v2.0)
 * Bridges Jira dependency DAG solving, PR review bottleneck analysis,
 * and Confluence ADF specification drift detection into one sprint graph.
 */

import { solveJiraDependencyDag } from "./jira_dag_solver.js";
import { reconcileSpecAndJiraAc } from "./confluence_adf_diff.js";

export function validateSprintPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid sprint payload: expected an object.");
  }
  const issues = Array.isArray(payload.issues) ? payload.issues : [];
  const pullRequests = Array.isArray(payload.pullRequests) ? payload.pullRequests : [];
  const specs = Array.isArray(payload.specs) ? payload.specs : [];
  return { issues, pullRequests, specs };
}

export function traceBlockerChains(issues) {
  const dag = solveJiraDependencyDag({ issues: Array.isArray(issues) ? issues : [] });
  return dag.blockerChains;
}

export function analyzePrBottlenecks(pullRequests, issues) {
  const issueMap = new Map((Array.isArray(issues) ? issues : []).map((i) => [String(i.key).toUpperCase(), i]));
  const bottlenecks = [];

  for (const pr of Array.isArray(pullRequests) ? pullRequests : []) {
    if (!pr || !pr.id) continue;
    const ageHours = Number(pr.ageHours || 0);
    const approvals = Number(pr.approvals || 0);
    const requiredApprovals = Number(pr.requiredApprovals || 2);
    const missingApprovals = Math.max(0, requiredApprovals - approvals);
    const issueKey = String(pr.issueKey || "UNLINKED").toUpperCase();
    const linkedIssue = issueMap.get(issueKey);
    const isBlockedLane = ageHours >= 24 && missingApprovals > 0;

    const bottleneckScore = Math.min(
      100,
      Math.round(ageHours * 1.15 + missingApprovals * 18 + (pr.ciFailing ? 22 : 0))
    );

    bottlenecks.push({
      id: pr.id,
      title: pr.title || pr.id,
      issueKey,
      issueSummary: linkedIssue ? linkedIssue.summary : "Unlinked PR",
      author: pr.author || "unknown",
      reviewers: Array.isArray(pr.reviewers) ? pr.reviewers : [],
      ageHours,
      approvals,
      requiredApprovals,
      missingApprovals,
      ciFailing: Boolean(pr.ciFailing),
      isBottleneck: isBlockedLane || Boolean(pr.ciFailing),
      bottleneckScore
    });
  }

  return bottlenecks.sort((a, b) => b.bottleneckScore - a.bottleneckScore);
}

export function detectSpecDrift(specs, issues) {
  const safeSpecs = Array.isArray(specs) ? specs : [];
  const safeIssues = Array.isArray(issues) ? issues : [];
  const driftReports = [];

  for (const spec of safeSpecs) {
    if (!spec || !spec.pageId) continue;
    const reconciled = reconcileSpecAndJiraAc(spec, safeIssues);
    driftReports.push({
      pageId: reconciled.pageId,
      title: reconciled.title,
      version: reconciled.version,
      astDiff: reconciled.astDiff,
      staleIssues: reconciled.staleIssues,
      unlinkedMismatches: reconciled.unlinkedMismatches,
      hasDrift: reconciled.hasDrift
    });
  }

  return driftReports;
}

export function buildSprintContextGraph(payload) {
  const { issues, pullRequests, specs } = validateSprintPayload(payload);
  const dag = solveJiraDependencyDag({ sprintId: payload.sprintId || "SPRINT-ACTIVE", issues });
  const prBottlenecks = analyzePrBottlenecks(pullRequests, issues);
  const specDrift = detectSpecDrift(specs, issues);

  const highRiskIssues = dag.blockerChains.filter((c) => c.riskScore >= 40).length;
  const stalledPrs = prBottlenecks.filter((p) => p.isBottleneck).length;
  const driftedSpecs = specDrift.filter((s) => s.hasDrift).length;
  const cyclePenalty = dag.summary.cycleCount * 10;

  const healthIndex = Math.max(
    0,
    100 - highRiskIssues * 11 - stalledPrs * 11 - driftedSpecs * 14 - cyclePenalty
  );

  return {
    sprintId: dag.sprintId,
    healthIndex,
    summary: {
      totalIssues: issues.length,
      highRiskIssues,
      stalledPrs,
      driftedSpecs,
      cycleCount: dag.summary.cycleCount,
      criticalPathHours: dag.criticalPathHours,
      crossProjectEdges: dag.summary.crossProjectEdges
    },
    dag,
    blockerChains: dag.blockerChains,
    cascadeRanking: dag.cascadeRanking,
    cycleBreaks: dag.cycleBreaks,
    topologicalWaves: dag.topologicalWaves,
    criticalPathKeys: dag.criticalPathKeys,
    slackTable: dag.slackTable,
    prBottlenecks,
    specDrift
  };
}
