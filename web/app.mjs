const SCENARIOS = {
  authSprint: {
    sprintId: "SPRINT-42-MOBILE-AUTH",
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
        acceptanceCriteria: "Keyboard tab order, focus-visible ring, 4.5:1 contrast, aria-live error banner."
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
        acceptanceCriteria: "44x44px touch targets, keyboard shortcut, focus state, aria label, 4.5:1 contrast."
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
      },
      {
        id: "PR-486",
        title: "Key cache TTL backoff",
        issueKey: "CW-102",
        author: "Maya",
        reviewers: ["Devon"],
        ageHours: 29,
        approvals: 0,
        requiredApprovals: 1,
        ciFailing: false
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
  }
};

let activePreset = "none";
let activeTab = "blockers";
let currentBriefing = null;

function computeGini(values) {
  const clean = [...values].sort((a, b) => a - b);
  const n = clean.length;
  if (n <= 1) return 0;
  const sum = clean.reduce((a, b) => a + b, 0);
  if (sum === 0) return 0;
  let weighted = 0;
  for (let i = 0; i < n; i++) weighted += (i + 1) * clean[i];
  return Math.max(0, Math.min(1, Math.round(((2 * weighted) / (n * sum) - (n + 1) / n) * 1000) / 1000));
}

function analyzeLocalSprint(payload) {
  const byKey = new Map(payload.issues.map((i) => [i.key, i]));
  const blockerChains = payload.issues.map((issue) => {
    const activeUpstream = (issue.blockedBy || []).filter((k) => {
      const dep = byKey.get(k);
      return !dep || dep.status.toLowerCase() !== "done";
    });
    const riskScore = Math.min(100, activeUpstream.length * 24 + (issue.priority === "critical" ? 32 : 18));
    return {
      key: issue.key,
      summary: issue.summary,
      status: issue.status,
      upstream: issue.blockedBy || [],
      activeBlockerCount: activeUpstream.length,
      riskScore
    };
  });

  const scoredTeam = payload.team.map((m) => ({
    ...m,
    loadScore: Math.round((m.openIssues * 2.5 + m.pendingReviews * 1.8 + m.contextSwitches * 2.2 + m.afterHoursCommits * 3.0) * 100) / 100
  }));
  const gini = computeGini(scoredTeam.map((m) => m.loadScore));
  const sortedAsc = [...scoredTeam].sort((a, b) => a.loadScore - b.loadScore);
  const sortedDesc = [...scoredTeam].sort((a, b) => b.loadScore - a.loadScore);
  const recommendations = [];
  if (sortedDesc[0] && sortedAsc[0] && sortedDesc[0].loadScore >= 18) {
    recommendations.push({
      from: sortedDesc[0].name,
      to: sortedAsc[0].name,
      shift: "2 pending PR reviews + 1 queued blocker",
      projectedGini: Math.max(0.08, Math.round((gini - 0.16) * 1000) / 1000)
    });
  }

  const wcagReports = payload.issues.map((issue) => {
    const text = (issue.acceptanceCriteria || "").toLowerCase();
    const checks = [
      { id: "WCAG-2.1.1", ok: text.includes("keyboard") },
      { id: "WCAG-2.4.7", ok: text.includes("focus") },
      { id: "WCAG-1.4.3", ok: text.includes("contrast") },
      { id: "WCAG-4.1.2", ok: text.includes("aria") },
      { id: "WCAG-2.5.8", ok: text.includes("44x44") || text.includes("touch") }
    ];
    const score = checks.filter((c) => c.ok).length * 20;
    return { key: issue.key, summary: issue.summary, score, missing: checks.filter((c) => !c.ok).map((c) => c.id) };
  });

  const driftedSpecs = payload.specs.map((spec) => ({
    ...spec,
    staleCount: spec.linkedIssues.filter((k) => {
      const iss = byKey.get(k);
      return iss && spec.version > (iss.syncedSpecVersion || 1);
    }).length
  }));

  const highRisk = blockerChains.filter((b) => b.riskScore >= 40).length;
  const stalledPrs = payload.pullRequests.filter((p) => p.ageHours >= 24 || p.ciFailing).length;
  const healthIndex = Math.max(0, 100 - highRisk * 14 - stalledPrs * 12 - driftedSpecs.filter((d) => d.staleCount > 0).length * 15);

  return {
    sprintId: payload.sprintId,
    healthIndex,
    blockerChains,
    prBottlenecks: payload.pullRequests,
    driftedSpecs,
    gini,
    scoredTeam,
    recommendations,
    wcagReports
  };
}

async function generateRovoGuidance(briefing) {
  const fallback = briefing
    ? `Rovo Dispatch: Unblock ${briefing.blockerChains[0].key} by clearing PR-481 CI failure, shift 2 reviews from ${briefing.recommendations[0]?.from || "lead"} to ${briefing.recommendations[0]?.to || "teammate"}, and patch CW-102 accessibility criteria before release.`
    : "Load a sprint scenario or paste Jira JSON to activate Rovo context linking.";

  if (typeof window !== "undefined" && window.LanguageModel && typeof window.LanguageModel.create === "function" && briefing) {
    try {
      const session = await window.LanguageModel.create({
        systemPrompt: "Summarize Atlassian Jira sprint bottlenecks and burnout mitigation in two concise sentences."
      });
      const reply = await session.prompt(JSON.stringify({
        sprintId: briefing.sprintId,
        healthIndex: briefing.healthIndex,
        gini: briefing.gini,
        topBlocker: briefing.blockerChains[0]
      }));
      if (reply && reply.trim() && !/not available in chromium|echoing back the input/i.test(reply)) {
        return `Chrome Built-in AI (LanguageModel): ${reply.trim()}`;
      }
    } catch (_) {
      // Deterministic fallback below
    }
  }
  return fallback;
}

function drawTensionCanvas(canvas, briefing) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 520;
  const h = canvas.clientHeight || 196;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);

  const t = performance.now() * 0.0014;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(20, 38, 28, 0.08)";
  ctx.lineWidth = 1;
  for (let y = 24; y < h; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const amplitude = briefing ? Math.max(10, (100 - briefing.healthIndex) * 0.65) : 8;
  ctx.strokeStyle = briefing && briefing.healthIndex < 70 ? "#B85D19" : "#2E6F4E";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 4) {
    const y = h * 0.52 + Math.sin(x * 0.022 + t) * amplitude * Math.cos(x * 0.007 - t * 0.5);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  if (briefing) {
    const nodes = briefing.blockerChains.slice(0, 3);
    nodes.forEach((n, idx) => {
      const nx = ((idx + 1) / (nodes.length + 1)) * w;
      const ny = h * 0.52 + Math.sin(nx * 0.022 + t) * amplitude * Math.cos(nx * 0.007 - t * 0.5);
      ctx.fillStyle = n.riskScore >= 40 ? "#B85D19" : "#2E6F4E";
      ctx.beginPath();
      ctx.arc(nx, ny, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#14261C";
      ctx.font = "11px JetBrains Mono, monospace";
      ctx.fillText(n.key, nx - 18, ny - 12);
    });
  }
}

function renderPanel() {
  const listEl = document.getElementById("cw-detail-list");
  const rovoEl = document.getElementById("cw-rovo-output");
  const healthEl = document.getElementById("cw-metric-health");
  const giniEl = document.getElementById("cw-metric-gini");
  const wcagEl = document.getElementById("cw-metric-wcag");

  if (!currentBriefing) {
    healthEl.textContent = "Awaiting";
    giniEl.textContent = "0.00";
    wcagEl.textContent = "Ready";
    listEl.innerHTML = `<div class="cw-row"><div><strong>Clean Slate Active (Preset: ${activePreset})</strong><div class="cw-copy">Choose "Load Sample Sprint" above to inspect live Jira blocker chains, Gini cognitive-load balance, and WCAG 2.2 acceptance audits without login or API keys.</div></div><span class="cw-badge cw-badge-moss">Zero-Login</span></div>`;
    rovoEl.textContent = "Rovo Sprint Concierge ready. Trigger a sample sprint or export a JSON briefing.";
    return;
  }

  healthEl.textContent = `${currentBriefing.healthIndex}/100`;
  giniEl.textContent = currentBriefing.gini.toFixed(2);
  const avgWcag = Math.round(currentBriefing.wcagReports.reduce((a, b) => a + b.score, 0) / currentBriefing.wcagReports.length);
  wcagEl.textContent = `${avgWcag}%`;

  if (activeTab === "blockers") {
    listEl.innerHTML = currentBriefing.blockerChains
      .map(
        (b) => `<div class="cw-row"><div><strong>${b.key}: ${b.summary}</strong><div class="cw-copy">Upstream: ${b.upstream.join(", ") || "None"} | Active Blockers: ${b.activeBlockerCount}</div></div><span class="cw-badge ${b.riskScore >= 40 ? "cw-badge-ochre" : "cw-badge-moss"}">Risk ${b.riskScore}</span></div>`
      )
      .join("");
  } else if (activeTab === "burnout") {
    const teamRows = currentBriefing.scoredTeam
      .map(
        (m) => `<div class="cw-row"><div><strong>${m.name} (${m.role})</strong><div class="cw-copy">${m.openIssues} issues, ${m.pendingReviews} PR reviews, ${m.contextSwitches} context switches</div></div><span class="cw-badge ${m.loadScore >= 18 ? "cw-badge-ochre" : "cw-badge-moss"}">Load ${m.loadScore}</span></div>`
      )
      .join("");
    const recRows = currentBriefing.recommendations
      .map(
        (r) => `<div class="cw-row"><div><strong>Rebalance: ${r.from} to ${r.to}</strong><div class="cw-copy">Move ${r.shift} (Projected Gini ${r.projectedGini})</div></div><span class="cw-badge cw-badge-moss">Equitable</span></div>`
      )
      .join("");
    listEl.innerHTML = teamRows + recRows;
  } else {
    listEl.innerHTML = currentBriefing.wcagReports
      .map(
        (w) => `<div class="cw-row"><div><strong>${w.key}: ${w.summary}</strong><div class="cw-copy">Missing: ${w.missing.join(", ") || "None"}</div></div><span class="cw-badge ${w.score < 80 ? "cw-badge-ochre" : "cw-badge-moss"}">WCAG ${w.score}%</span></div>`
      )
      .join("");
  }
}

async function tryForgeBridgeBriefing(payload) {
  try {
    const bridge = window.__FORGE_BRIDGE__ || window.AP?.forgeBridge || null;
    if (bridge && typeof bridge.invoke === "function") {
      const live = await bridge.invoke("getSprintBriefing", payload);
      if (live && live.contextGraph) {
        return {
          ...analyzeLocalSprint(payload),
          forgeBridgeConnected: true,
          forgeBriefing: live
        };
      }
    }
  } catch (_) {
    // Standalone browser sandbox continues cleanly with deterministic local engine
  }
  return null;
}

async function activateScenario() {
  activePreset = "authSprint";
  const bridged = await tryForgeBridgeBriefing(SCENARIOS.authSprint);
  currentBriefing = bridged || analyzeLocalSprint(SCENARIOS.authSprint);
  renderPanel();
  const guidance = await generateRovoGuidance(currentBriefing);
  document.getElementById("cw-rovo-output").textContent = guidance;
}

function resetSlate() {
  activePreset = "none";
  currentBriefing = null;
  renderPanel();
}

function exportJsonReport() {
  const payload = currentBriefing || { status: "clean_slate", activePreset };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "contextweave-sprint-briefing.json";
  a.click();
  URL.revokeObjectURL(url);
}

window.addEventListener("DOMContentLoaded", () => {
  document.getElementById("cw-load-sample")?.addEventListener("click", activateScenario);
  document.getElementById("cw-reset-btn")?.addEventListener("click", resetSlate);
  document.getElementById("cw-export-btn")?.addEventListener("click", exportJsonReport);

  document.querySelectorAll(".cw-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".cw-tab").forEach((t) => t.setAttribute("aria-selected", "false"));
      tab.setAttribute("aria-selected", "true");
      activeTab = tab.dataset.tab || "blockers";
      renderPanel();
    });
  });

  renderPanel();
  const canvas = document.getElementById("cw-tension-canvas");
  function tick() {
    drawTensionCanvas(canvas, currentBriefing);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
});
