/**
 * ContextWeave Burnout & Cognitive Load Balancer
 * Quantifies team cognitive load inequality via Gini coefficient and
 * context-switch entropy, producing actionable sprint reassignment plans.
 */

export function computeMemberLoad(member) {
  const openIssues = Math.max(0, Number(member.openIssues || 0));
  const pendingReviews = Math.max(0, Number(member.pendingReviews || 0));
  const contextSwitches = Math.max(0, Number(member.contextSwitches || 0));
  const afterHoursCommits = Math.max(0, Number(member.afterHoursCommits || 0));

  const rawScore =
    openIssues * 2.5 +
    pendingReviews * 1.8 +
    contextSwitches * 2.2 +
    afterHoursCommits * 3.0;

  return Math.round(rawScore * 100) / 100;
}

export function computeGiniCoefficient(values) {
  const clean = values.map((v) => Math.max(0, Number(v || 0))).sort((a, b) => a - b);
  const n = clean.length;
  if (n <= 1) return 0;
  const sum = clean.reduce((acc, v) => acc + v, 0);
  if (sum === 0) return 0;

  let weightedSum = 0;
  for (let i = 0; i < n; i++) {
    weightedSum += (i + 1) * clean[i];
  }
  const gini = (2 * weightedSum) / (n * sum) - (n + 1) / n;
  return Math.max(0, Math.min(1, Math.round(gini * 1000) / 1000));
}

export function computeContextSwitchEntropy(members) {
  const switches = members.map((m) => Math.max(0, Number(m.contextSwitches || 0)));
  const total = switches.reduce((acc, v) => acc + v, 0);
  if (total === 0) return 0;
  let entropy = 0;
  for (const s of switches) {
    if (s === 0) continue;
    const p = s / total;
    entropy -= p * Math.log2(p);
  }
  const maxEntropy = members.length > 1 ? Math.log2(members.length) : 1;
  return Math.round((entropy / maxEntropy) * 1000) / 1000;
}

export function balanceCognitiveLoad(members, thresholdLoad = 18) {
  if (!Array.isArray(members) || members.length === 0) {
    return {
      giniCoefficient: 0,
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

  const sortedAsc = [...scored].sort((a, b) => a.loadScore - b.loadScore);
  const sortedDesc = [...scored].sort((a, b) => b.loadScore - a.loadScore);

  const recommendations = [];
  for (const overloaded of sortedDesc) {
    if (overloaded.loadScore < thresholdLoad) continue;
    const recipient = sortedAsc.find(
      (candidate) =>
        candidate.name !== overloaded.name &&
        candidate.loadScore < overloaded.loadScore - 4
    );
    if (!recipient) continue;

    const shiftReviews = Math.min(2, overloaded.pendingReviews);
    const shiftIssues = overloaded.openIssues > 2 ? 1 : 0;
    if (shiftReviews === 0 && shiftIssues === 0) continue;

    const deltaLoad = Math.round((shiftReviews * 1.8 + shiftIssues * 2.5) * 100) / 100;
    recommendations.push({
      from: overloaded.name,
      to: recipient.name,
      transferPendingReviews: shiftReviews,
      transferOpenIssues: shiftIssues,
      expectedLoadReduction: deltaLoad,
      rationale: `${overloaded.name} load (${overloaded.loadScore}) exceeds healthy cap (${thresholdLoad}); ${recipient.name} has headroom (${recipient.loadScore}).`
    });
    recipient.loadScore = Math.round((recipient.loadScore + deltaLoad) * 100) / 100;
    overloaded.loadScore = Math.round((overloaded.loadScore - deltaLoad) * 100) / 100;
  }

  const projectedGini = computeGiniCoefficient(scored.map((m) => m.loadScore));

  return {
    giniCoefficient: gini,
    projectedGiniCoefficient: projectedGini,
    normalizedEntropy,
    status: gini >= 0.32 ? "imbalanced" : gini >= 0.20 ? "watch" : "balanced",
    members: scored.sort((a, b) => b.loadScore - a.loadScore),
    recommendations
  };
}
