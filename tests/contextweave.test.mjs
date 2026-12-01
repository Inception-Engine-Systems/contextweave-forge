import test from "node:test";
import assert from "node:assert/strict";
import {
  traceBlockerChains,
  analyzePrBottlenecks,
  detectSpecDrift,
  buildSprintContextGraph
} from "../src/context_engine.mjs";
import {
  computeGiniCoefficient,
  balanceCognitiveLoad
} from "../src/burnout_balancer.mjs";
import {
  auditWcagAcceptanceCriteria,
  auditSprintAccessibility
} from "../src/wcag_spec_auditor.mjs";
import {
  linkContextAction,
  balanceLoadAction,
  auditWcagAction,
  fetchConfluencePageSnapshot
} from "../src/index.js";

const SAMPLE_PAYLOAD = {
  sprintId: "SPRINT-42",
  issues: [
    {
      key: "CW-101",
      summary: "OAuth token refresh deadlock in mobile gateway",
      priority: "critical",
      status: "In Progress",
      assignee: "Maya",
      blockedBy: ["CW-102"],
      updatedAt: "2026-11-20T09:00:00Z",
      syncedSpecVersion: 2,
      acceptanceCriteria: "Support keyboard tab order and focus-visible ring with 4.5:1 contrast and aria-live status."
    },
    {
      key: "CW-102",
      summary: "Rotate signing key cache across edge regions",
      priority: "high",
      status: "Blocked",
      assignee: "Maya",
      blockedBy: ["CW-103"],
      updatedAt: "2026-11-21T10:00:00Z",
      syncedSpecVersion: 3,
      acceptanceCriteria: "Document key rollover error states."
    },
    {
      key: "CW-103",
      summary: "Provision KMS audit stream",
      priority: "medium",
      status: "Done",
      assignee: "Devon",
      blockedBy: [],
      updatedAt: "2026-11-22T12:00:00Z",
      syncedSpecVersion: 3,
      acceptanceCriteria: "Include 44x44px touch target, keyboard shortcut, focus state, aria label, and 4.5:1 contrast."
    }
  ],
  pullRequests: [
    {
      id: "PR-481",
      title: "Fix token refresh mutex",
      issueKey: "CW-101",
      author: "Maya",
      reviewers: ["Devon", "Priya"],
      ageHours: 54,
      approvals: 0,
      requiredApprovals: 2,
      ciFailing: true
    }
  ],
  specs: [
    {
      pageId: "CONF-88",
      title: "Mobile Session Security & Auth Spec",
      version: 4,
      updatedAt: "2026-11-26T16:00:00Z",
      linkedIssues: ["CW-101", "CW-102"]
    }
  ],
  team: [
    { name: "Maya", role: "Staff Backend", openIssues: 5, pendingReviews: 4, contextSwitches: 6, afterHoursCommits: 3 },
    { name: "Devon", role: "Platform Eng", openIssues: 1, pendingReviews: 1, contextSwitches: 1, afterHoursCommits: 0 },
    { name: "Priya", role: "Frontend Eng", openIssues: 2, pendingReviews: 1, contextSwitches: 2, afterHoursCommits: 0 }
  ]
};

test("traceBlockerChains resolves transitive upstream blockers and skips done items in active count", () => {
  const chains = traceBlockerChains(SAMPLE_PAYLOAD.issues);
  const cw101 = chains.find((c) => c.key === "CW-101");
  assert.equal(cw101.upstreamBlockers.length, 2);
  assert.equal(cw101.activeBlockerCount, 1);
  assert.equal(cw101.hasCycle, false);
});

test("traceBlockerChains detects circular dependencies safely", () => {
  const cyclic = [
    { key: "A-1", status: "Open", blockedBy: ["A-2"] },
    { key: "A-2", status: "Open", blockedBy: ["A-1"] }
  ];
  const chains = traceBlockerChains(cyclic);
  assert.equal(chains[0].hasCycle, true);
  assert.ok(chains[0].riskScore >= 40);
});

test("analyzePrBottlenecks flags aged and CI-failing pull requests", () => {
  const bottlenecks = analyzePrBottlenecks(SAMPLE_PAYLOAD.pullRequests, SAMPLE_PAYLOAD.issues);
  assert.equal(bottlenecks.length, 1);
  assert.equal(bottlenecks[0].isBottleneck, true);
  assert.ok(bottlenecks[0].bottleneckScore >= 70);
});

test("detectSpecDrift identifies Confluence pages newer than synced Jira issues", () => {
  const drift = detectSpecDrift(SAMPLE_PAYLOAD.specs, SAMPLE_PAYLOAD.issues);
  assert.equal(drift[0].hasDrift, true);
  assert.equal(drift[0].staleIssues.length, 2);
});

test("computeGiniCoefficient returns 0 for equal loads and > 0.3 for skewed loads", () => {
  assert.equal(computeGiniCoefficient([10, 10, 10]), 0);
  const skewed = computeGiniCoefficient([40, 5, 5]);
  assert.ok(skewed > 0.35);
});

test("balanceCognitiveLoad produces equitable reassignment recommendations", () => {
  const report = balanceCognitiveLoad(SAMPLE_PAYLOAD.team, 18);
  assert.equal(report.status, "imbalanced");
  assert.ok(report.recommendations.length >= 1);
  assert.equal(report.recommendations[0].from, "Maya");
  assert.ok(report.projectedGiniCoefficient < report.giniCoefficient);
});

test("auditWcagAcceptanceCriteria detects missing accessibility pillars and generates patch", () => {
  const weak = auditWcagAcceptanceCriteria(SAMPLE_PAYLOAD.issues[1]);
  assert.equal(weak.compliant, false);
  assert.equal(weak.wcagReadinessScore, 0);
  assert.ok(weak.missingRules.length === 5);

  const full = auditSprintAccessibility(SAMPLE_PAYLOAD.issues);
  assert.equal(full.totalAudited, 3);
  assert.equal(full.compliantCount, 2);
});

test("Rovo action handlers return deterministic structured payloads", async () => {
  const ctx = await linkContextAction({ issueKey: "CW-101", payload: SAMPLE_PAYLOAD });
  assert.equal(ctx.action, "link-sprint-context");
  assert.ok(typeof ctx.healthIndex === "number");

  const bal = await balanceLoadAction({ sprintId: "SPRINT-42", team: SAMPLE_PAYLOAD.team });
  assert.equal(bal.action, "balance-cognitive-load");
  assert.ok(bal.recommendations.length >= 1);

  const wcag = await auditWcagAction({ issue: SAMPLE_PAYLOAD.issues[2] });
  assert.equal(wcag.action, "audit-wcag-specs");
  assert.equal(wcag.compliant, true);
});

test("buildSprintContextGraph rejects non-object payloads cleanly", () => {
  assert.throws(() => buildSprintContextGraph(null), /Invalid sprint payload/);
});

test("fetchConfluencePageSnapshot degrades gracefully outside Forge runtime", async () => {
  const snap = await fetchConfluencePageSnapshot("CONF-88");
  assert.equal(snap, null);
});
