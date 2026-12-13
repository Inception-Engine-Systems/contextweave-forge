/**
 * ContextWeave Sprint Monte Carlo Simulator & Cognitive Load Optimizer
 * Deterministic Mulberry32 PRNG running 2,000-trial delivery simulations
 * conditioned on critical-path slack, PR queue latency, scope creep, and Gini overload.
 */

import { solveJiraDependencyDag } from "./jira_dag_solver.js";

const DEFAULT_HOURS_PER_SPRINT_DAY = 18;

export function createMulberry32(seed = 20261222) {
  let state = (Number(seed) >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleTriangular(rng, minVal, modeVal, maxVal) {
  const min = Number(minVal);
  const max = Math.max(min + 1e-6, Number(maxVal));
  const mode = Math.min(max, Math.max(min, Number(modeVal)));
  const u = rng();
  const fc = (mode - min) / (max - min);
  if (u < fc) {
    return min + Math.sqrt(u * (max - min) * (mode - min));
  }
  return max - Math.sqrt((1 - u) * (max - min) * (max - mode));
}

export function computeMemberLoad(member) {
  const openIssues = Math.max(0, Number(member?.openIssues || 0));
  const pendingReviews = Math.max(0, Number(member?.pendingReviews || 0));
  const contextSwitches = Math.max(0, Number(member?.contextSwitches || 0));
  const afterHoursCommits = Math.max(0, Number(member?.afterHoursCommits || 0));

  const rawScore =
    openIssues * 2.5 +
    pendingReviews * 1.8 +
    contextSwitches * 2.2 +
    afterHoursCommits * 3.0;

  return Math.round(rawScore * 100) / 100;
}

export function computeGiniCoefficient(values) {
  const clean = (Array.isArray(values) ? values : [])
    .map((v) => Math.max(0, Number(v || 0)))
    .sort((a, b) => a - b);
  const n = clean.length;
  if (n <= 1) return 0;
  const sum = clean.reduce((acc, v) => acc + v, 0);
  if (sum === 0) return 0;

  let weightedSum = 0;
  for (let i = 0; i < n; i += 1) {
    weightedSum += (i + 1) * clean[i];
  }
  const gini = (2 * weightedSum) / (n * sum) - (n + 1) / n;
  return Math.max(0, Math.min(1, Math.round(gini * 1000) / 1000));
}

export function computeContextSwitchEntropy(members) {
  const list = Array.isArray(members) ? members : [];
  const switches = list.map((m) => Math.max(0, Number(m?.contextSwitches || 0)));
  const total = switches.reduce((acc, v) => acc + v, 0);
  if (total === 0) return 0;
  let entropy = 0;
  for (const s of switches) {
    if (s === 0) continue;
    const p = s / total;
    entropy -= p * Math.log2(p);
  }
  const maxEntropy = list.length > 1 ? Math.log2(list.length) : 1;
  return Math.round((entropy / maxEntropy) * 1000) / 1000;
}

export function balanceCognitiveLoad(members, thresholdLoad = 18) {
  if (!Array.isArray(members) || members.length === 0) {
    return {
      giniCoefficient: 0,
      projectedGiniCoefficient: 0,
      normalizedEntropy: 0,
      status: "balanced",
      members: [],
      recommendations: []
    };
  }

  const scored = members.map((m) => {
    const loadScore = computeMemberLoad(m);
    const burnoutRisk =
      loadScore >= thresholdLoad * 1.25
        ? "critical"
        : loadScore >= thresholdLoad
        ? "elevated"
        : "nominal";
    return {
      name: m.name || "Unknown",
      role: m.role || "Engineer",
      openIssues: Number(m.openIssues || 0),
      pendingReviews: Number(m.pendingReviews || 0),
      contextSwitches: Number(m.contextSwitches || 0),
      afterHoursCommits: Number(m.afterHoursCommits || 0),
      loadScore,
      burnoutRisk
    };
  });

  const gini = computeGiniCoefficient(scored.map((m) => m.loadScore));
  const normalizedEntropy = computeContextSwitchEntropy(scored);

  const working = scored.map((m) => ({ ...m }));
  const recommendations = [];

  for (let pass = 0; pass < working.length * 2; pass += 1) {
    const sortedDesc = [...working].sort((a, b) => b.loadScore - a.loadScore || a.name.localeCompare(b.name));
    const sortedAsc = [...working].sort((a, b) => a.loadScore - b.loadScore || a.name.localeCompare(b.name));
    const overloaded = sortedDesc[0];
    const recipient = sortedAsc.find(
      (candidate) =>
        candidate.name !== overloaded.name &&
        candidate.loadScore < overloaded.loadScore - 4
    );
    if (!overloaded || overloaded.loadScore < thresholdLoad || !recipient) {
      break;
    }

    const shiftReviews = Math.min(2, overloaded.pendingReviews);
    const shiftIssues = overloaded.openIssues > 2 ? 1 : 0;
    if (shiftReviews === 0 && shiftIssues === 0) {
      break;
    }

    const deltaLoad = Math.round((shiftReviews * 1.8 + shiftIssues * 2.5) * 100) / 100;
    recommendations.push({
      from: overloaded.name,
      to: recipient.name,
      transferPendingReviews: shiftReviews,
      transferOpenIssues: shiftIssues,
      expectedLoadReduction: deltaLoad,
      rationale: `${overloaded.name} load (${overloaded.loadScore}) exceeds healthy cap (${thresholdLoad}); ${recipient.name} has headroom (${recipient.loadScore}).`
    });

    overloaded.pendingReviews = Math.max(0, overloaded.pendingReviews - shiftReviews);
    overloaded.openIssues = Math.max(0, overloaded.openIssues - shiftIssues);
    overloaded.loadScore = Math.max(0, Math.round((overloaded.loadScore - deltaLoad) * 100) / 100);

    recipient.pendingReviews += shiftReviews;
    recipient.openIssues += shiftIssues;
    recipient.loadScore = Math.round((recipient.loadScore + deltaLoad) * 100) / 100;
  }

  const projectedGini = computeGiniCoefficient(working.map((m) => m.loadScore));

  return {
    giniCoefficient: gini,
    projectedGiniCoefficient: projectedGini,
    normalizedEntropy,
    status: gini >= 0.32 ? "imbalanced" : gini >= 0.2 ? "watch" : "balanced",
    members: scored.sort((a, b) => b.loadScore - a.loadScore),
    projectedMembers: working.sort((a, b) => b.loadScore - a.loadScore),
    recommendations
  };
}

function addBusinessDaysIso(startIso, businessDays) {
  const baseMs = Date.parse(startIso || "2026-12-14T09:00:00Z") || Date.parse("2026-12-14T09:00:00Z");
  const date = new Date(baseMs);
  let remaining = Math.max(0, Math.ceil(businessDays));
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return date.toISOString().slice(0, 10);
}

function computePercentile(sortedValues, p) {
  if (!sortedValues.length) return 0;
  const idx = Math.min(sortedValues.length - 1, Math.max(0, Math.floor((sortedValues.length - 1) * p)));
  return Math.round(sortedValues[idx] * 100) / 100;
}

/**
 * Runs deterministic 2,000-trial Monte Carlo simulation over Jira DAG waves,
 * PR review queues, assignee cognitive overload, and Confluence spec-drift scope creep.
 */
export function runSprintMonteCarlo(sprintInput, options = {}) {
  if (!sprintInput || typeof sprintInput !== "object") {
    throw new Error("Invalid sprintInput: expected sprint payload object.");
  }

  const trials = Math.max(100, Math.min(20000, Number(options.trials || 2000)));
  const seed = Number(options.seed || 20261222);
  const startDateIso = options.startDate || sprintInput.startDate || "2026-12-14T09:00:00Z";
  const sprintBudgetDays = Math.max(1, Number(options.sprintDays || sprintInput.sprintDays || 10));
  const dailyCapacityHours = Math.max(4, Number(options.dailyCapacityHours || DEFAULT_HOURS_PER_SPRINT_DAY));

  const dag = solveJiraDependencyDag(sprintInput);
  const team = Array.isArray(sprintInput.team) ? sprintInput.team : [];
  const pullRequests = Array.isArray(sprintInput.pullRequests) ? sprintInput.pullRequests : [];
  const specs = Array.isArray(sprintInput.specs) ? sprintInput.specs : [];

  const loadMap = new Map();
  for (const m of team) {
    if (m && m.name) {
      loadMap.set(m.name, computeMemberLoad(m));
    }
  }

  const prPenaltyByIssue = new Map();
  for (const pr of pullRequests) {
    if (!pr || !pr.issueKey) continue;
    const key = String(pr.issueKey).toUpperCase();
    const ageHours = Math.max(0, Number(pr.ageHours || 0));
    const missingApprovals = Math.max(0, Number(pr.requiredApprovals || 2) - Number(pr.approvals || 0));
    const penalty = (ageHours >= 24 ? ageHours * 0.18 : 0) + missingApprovals * 3.5 + (pr.ciFailing ? 8 : 0);
    prPenaltyByIssue.set(key, (prPenaltyByIssue.get(key) || 0) + penalty);
  }

  const driftedSpecCount = specs.filter((s) => Number(s?.version || 1) > 1).length;
  const scopeCreepProb = Math.min(0.65, 0.12 + driftedSpecCount * 0.14 + dag.summary.cycleCount * 0.1);

  const nodeMap = new Map(dag.nodes.map((n) => [n.key, n]));
  const edges = dag.edges.filter(
    (e) => !dag.cycleBreaks.some((cb) => cb.edgeId === e.id) && nodeMap.has(e.from) && nodeMap.has(e.to)
  );
  const preds = new Map();
  for (const n of dag.nodes) preds.set(n.key, []);
  for (const e of edges) {
    if (preds.has(e.to)) preds.get(e.to).push(e.from);
  }

  const rng = createMulberry32(seed);
  const completionHoursList = new Array(trials);
  const scopeExtraHoursList = new Array(trials);
  let onTimeCount = 0;

  const activeOrder = dag.topologicalOrder.filter((k) => nodeMap.has(k));

  for (let t = 0; t < trials; t += 1) {
    const finishByTicket = new Map();
    let maxCompletionHours = 0;

    for (const key of activeOrder) {
      const node = nodeMap.get(key);
      let startH = 0;
      for (const p of preds.get(key) || []) {
        startH = Math.max(startH, finishByTicket.get(p) ?? 0);
      }

      if (node.done) {
        finishByTicket.set(key, startH);
        continue;
      }

      const baseHours = Math.max(1, node.remainingHours);
      const assigneeLoad = loadMap.get(node.assignee) ?? 12;
      const overloadMultiplier = 1 + Math.max(0, assigneeLoad - 18) * 0.035;
      const prPenalty = prPenaltyByIssue.get(key) || 0;

      const minDur = baseHours * 0.78 * overloadMultiplier;
      const modeDur = baseHours * 1.05 * overloadMultiplier + prPenalty * 0.55;
      const maxDur = baseHours * 1.65 * overloadMultiplier + prPenalty * 1.25;
      const sampled = sampleTriangular(rng, minDur, modeDur, maxDur);

      const finishH = startH + sampled;
      finishByTicket.set(key, finishH);
      if (finishH > maxCompletionHours) {
        maxCompletionHours = finishH;
      }
    }

    let scopeHours = 0;
    if (rng() < scopeCreepProb) {
      scopeHours = sampleTriangular(rng, 4, 10 + driftedSpecCount * 4, 24 + driftedSpecCount * 8);
    }
    scopeExtraHoursList[t] = scopeHours;

    const totalCriticalWithScope = maxCompletionHours + scopeHours;
    completionHoursList[t] = totalCriticalWithScope;
    const totalDays = totalCriticalWithScope / (dailyCapacityHours * 0.45);
    if (totalDays <= sprintBudgetDays) {
      onTimeCount += 1;
    }
  }

  const sortedHours = [...completionHoursList].sort((a, b) => a - b);
  const p50Hours = computePercentile(sortedHours, 0.5);
  const p85Hours = computePercentile(sortedHours, 0.85);
  const p95Hours = computePercentile(sortedHours, 0.95);

  const effectiveCriticalDaily = Math.max(6, dailyCapacityHours * 0.45);
  const p50Days = Math.round((p50Hours / effectiveCriticalDaily) * 10) / 10;
  const p85Days = Math.round((p85Hours / effectiveCriticalDaily) * 10) / 10;
  const p95Days = Math.round((p95Hours / effectiveCriticalDaily) * 10) / 10;

  const minH = sortedHours[0] || 0;
  const maxH = sortedHours[sortedHours.length - 1] || minH + 1;
  const bucketCount = 8;
  const span = Math.max(1, maxH - minH);
  const histogram = Array.from({ length: bucketCount }, (_, i) => ({
    rangeHours: `${Math.round(minH + (span * i) / bucketCount)}-${Math.round(minH + (span * (i + 1)) / bucketCount)}h`,
    count: 0
  }));
  for (const val of sortedHours) {
    const idx = Math.min(bucketCount - 1, Math.floor(((val - minH) / span) * bucketCount));
    histogram[idx].count += 1;
  }

  const avgScopeCreepHours =
    Math.round((scopeExtraHoursList.reduce((a, b) => a + b, 0) / trials) * 100) / 100;

  return {
    sprintId: dag.sprintId,
    trials,
    seed,
    sprintBudgetDays,
    p50Hours,
    p85Hours,
    p95Hours,
    p50Days,
    p85Days,
    p95Days,
    p50DeliveryDate: addBusinessDaysIso(startDateIso, p50Days),
    p85DeliveryDate: addBusinessDaysIso(startDateIso, p85Days),
    p95DeliveryDate: addBusinessDaysIso(startDateIso, p95Days),
    onTimeProbabilityPct: Math.round((onTimeCount / trials) * 1000) / 10,
    scopeCreepRiskPct: Math.round(scopeCreepProb * 1000) / 10,
    avgScopeCreepHours,
    histogram,
    varianceDrivers: {
      criticalPathHours: dag.criticalPathHours,
      cycleCount: dag.summary.cycleCount,
      driftedSpecs: driftedSpecCount,
      stalledPrCount: [...prPenaltyByIssue.values()].filter((v) => v > 5).length
    }
  };
}

/**
 * Optimizes ticket & PR review reassignments to minimize both team Gini inequality
 * and Monte Carlo p85 delivery tail latency.
 */
export function optimizeSprintReassignments(sprintInput, options = {}) {
  const baselineBalance = balanceCognitiveLoad(sprintInput?.team || [], Number(options.thresholdLoad || 18));
  const baselineMc = runSprintMonteCarlo(sprintInput, options);

  const rebalancedIssues = (Array.isArray(sprintInput?.issues) ? sprintInput.issues : []).map((i) => ({ ...i }));
  const rebalancedTeam = (Array.isArray(sprintInput?.team) ? sprintInput.team : []).map((m) => ({ ...m }));
  const rebalancedPrs = (Array.isArray(sprintInput?.pullRequests) ? sprintInput.pullRequests : []).map((p) => ({ ...p }));

  const ticketReassignments = [];
  const teamByName = new Map(rebalancedTeam.map((m) => [m.name, m]));

  for (const rec of baselineBalance.recommendations) {
    const candidateTickets = rebalancedIssues
      .filter((i) => i.assignee === rec.from && !["done", "closed", "resolved"].includes(String(i.status || "").toLowerCase()))
      .sort((a, b) => Number(a.storyPoints || 3) - Number(b.storyPoints || 3));

    const movedTicket = candidateTickets[0] || null;
    if (movedTicket && rec.transferOpenIssues > 0) {
      movedTicket.assignee = rec.to;
      ticketReassignments.push({
        issueKey: movedTicket.key,
        summary: movedTicket.summary,
        from: rec.from,
        to: rec.to,
        transferType: "ticket_ownership",
        rationale: rec.rationale
      });
    }

    const fromMember = teamByName.get(rec.from);
    const toMember = teamByName.get(rec.to);
    if (fromMember && toMember) {
      fromMember.openIssues = Math.max(0, Number(fromMember.openIssues || 0) - rec.transferOpenIssues);
      fromMember.pendingReviews = Math.max(0, Number(fromMember.pendingReviews || 0) - rec.transferPendingReviews);
      fromMember.contextSwitches = Math.max(0, Number(fromMember.contextSwitches || 0) - 1);
      toMember.openIssues = Number(toMember.openIssues || 0) + rec.transferOpenIssues;
      toMember.pendingReviews = Number(toMember.pendingReviews || 0) + rec.transferPendingReviews;
    }

    let remainingPrShifts = rec.transferPendingReviews;
    for (const pr of rebalancedPrs) {
      if (remainingPrShifts <= 0) break;
      if (Array.isArray(pr.reviewers) && pr.reviewers.includes(rec.from) && !pr.reviewers.includes(rec.to)) {
        pr.reviewers = pr.reviewers.map((r) => (r === rec.from ? rec.to : r));
        pr.ageHours = Math.max(6, Math.round(Number(pr.ageHours || 0) * 0.55));
        remainingPrShifts -= 1;
        ticketReassignments.push({
          issueKey: pr.issueKey || pr.id,
          prId: pr.id,
          from: rec.from,
          to: rec.to,
          transferType: "pr_reviewer_rebalance",
          rationale: `Relieve ${rec.from} review bottleneck on ${pr.id}`
        });
      }
    }
  }

  const optimizedPayload = {
    ...sprintInput,
    issues: rebalancedIssues,
    team: rebalancedTeam,
    pullRequests: rebalancedPrs
  };

  const optimizedBalance = balanceCognitiveLoad(rebalancedTeam, Number(options.thresholdLoad || 18));
  const optimizedMc = runSprintMonteCarlo(optimizedPayload, options);

  return {
    sprintId: baselineMc.sprintId,
    baseline: {
      giniCoefficient: baselineBalance.giniCoefficient,
      normalizedEntropy: baselineBalance.normalizedEntropy,
      p50Days: baselineMc.p50Days,
      p85Days: baselineMc.p85Days,
      p95Days: baselineMc.p95Days,
      p85DeliveryDate: baselineMc.p85DeliveryDate,
      onTimeProbabilityPct: baselineMc.onTimeProbabilityPct,
      histogram: baselineMc.histogram
    },
    optimized: {
      giniCoefficient: optimizedBalance.giniCoefficient,
      normalizedEntropy: optimizedBalance.normalizedEntropy,
      p50Days: optimizedMc.p50Days,
      p85Days: optimizedMc.p85Days,
      p95Days: optimizedMc.p95Days,
      p85DeliveryDate: optimizedMc.p85DeliveryDate,
      onTimeProbabilityPct: optimizedMc.onTimeProbabilityPct,
      histogram: optimizedMc.histogram
    },
    deltas: {
      giniReduction: Math.round((baselineBalance.giniCoefficient - optimizedBalance.giniCoefficient) * 1000) / 1000,
      p85DaysSaved: Math.round((baselineMc.p85Days - optimizedMc.p85Days) * 10) / 10,
      onTimeGainPct: Math.round((optimizedMc.onTimeProbabilityPct - baselineMc.onTimeProbabilityPct) * 10) / 10
    },
    reassignments: ticketReassignments,
    balanceRecommendations: baselineBalance.recommendations
  };
}
