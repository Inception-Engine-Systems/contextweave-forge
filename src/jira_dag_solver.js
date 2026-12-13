/**
 * ContextWeave Jira Dependency DAG Solver
 * Implements Tarjan strongly-connected-components (SCC) cycle detection,
 * minimum-disruption feedback-edge cycle breaking, Kahn topological wave ranking,
 * CPM forward/backward critical-path slack calculation, and cross-project blast scoring.
 */

const PRIORITY_WEIGHTS = Object.freeze({
  blocker: 5,
  highest: 5,
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  lowest: 0.5
});

const DONE_STATUS_SET = new Set(["done", "closed", "resolved", "released", "cancelled"]);
const ACTIVE_RISK_STATUS_SET = new Set(["blocked", "impeded", "waiting", "at risk"]);

export function normalizeStatus(status) {
  return String(status || "To Do").trim();
}

export function isIssueDone(issue) {
  return DONE_STATUS_SET.has(normalizeStatus(issue?.status).toLowerCase());
}

export function inferProjectKey(issueKey, explicitProject) {
  if (explicitProject && String(explicitProject).trim()) {
    return String(explicitProject).trim().toUpperCase();
  }
  const key = String(issueKey || "");
  const dash = key.indexOf("-");
  return dash > 0 ? key.slice(0, dash).toUpperCase() : "CORE";
}

export function estimateIssueDurationHours(issue) {
  const explicitHours = Number(issue?.estimateHours);
  if (Number.isFinite(explicitHours) && explicitHours > 0) {
    return Math.round(explicitHours * 100) / 100;
  }
  const sp = Number(issue?.storyPoints);
  if (Number.isFinite(sp) && sp > 0) {
    return Math.round(sp * 6 * 100) / 100;
  }
  const priority = String(issue?.priority || "medium").toLowerCase();
  if (priority === "critical" || priority === "highest" || priority === "blocker") return 18;
  if (priority === "high") return 12;
  if (priority === "low" || priority === "lowest") return 4;
  return 8;
}

export function validateJiraGraphInput(issuesInput) {
  if (!Array.isArray(issuesInput)) {
    throw new Error("Invalid Jira issue list: expected an array of issue objects.");
  }

  const nodeMap = new Map();
  for (const raw of issuesInput) {
    if (!raw || typeof raw !== "object" || !raw.key) {
      continue;
    }
    const key = String(raw.key).trim().toUpperCase();
    if (!key) continue;
    const blockedByRaw = Array.isArray(raw.blockedBy) ? raw.blockedBy : [];
    const normalizedBlockedBy = [];
    const seenDeps = new Set();
    for (const dep of blockedByRaw) {
      const depKey = String(dep || "").trim().toUpperCase();
      if (depKey && !seenDeps.has(depKey)) {
        seenDeps.add(depKey);
        normalizedBlockedBy.push(depKey);
      }
    }

    nodeMap.set(key, {
      key,
      project: inferProjectKey(key, raw.project),
      epicKey: raw.epicKey ? String(raw.epicKey).trim().toUpperCase() : null,
      summary: String(raw.summary || `Ticket ${key}`),
      description: String(raw.description || ""),
      acceptanceCriteria: String(raw.acceptanceCriteria || ""),
      status: normalizeStatus(raw.status),
      done: isIssueDone(raw),
      priority: String(raw.priority || "medium").toLowerCase(),
      priorityWeight: PRIORITY_WEIGHTS[String(raw.priority || "medium").toLowerCase()] ?? 2,
      storyPoints: Number.isFinite(Number(raw.storyPoints)) ? Math.max(0, Number(raw.storyPoints)) : 3,
      estimateHours: estimateIssueDurationHours(raw),
      remainingHours: isIssueDone(raw) ? 0 : estimateIssueDurationHours(raw),
      assignee: String(raw.assignee || "Unassigned"),
      updatedAt: raw.updatedAt || null,
      syncedSpecVersion: Number.isFinite(Number(raw.syncedSpecVersion)) ? Number(raw.syncedSpecVersion) : 1,
      blockedBy: normalizedBlockedBy,
      blocks: []
    });
  }

  for (const raw of issuesInput) {
    if (!raw || typeof raw !== "object" || !raw.key) continue;
    const sourceKey = String(raw.key).trim().toUpperCase();
    if (!nodeMap.has(sourceKey)) continue;
    const blocksList = Array.isArray(raw.blocks) ? raw.blocks : [];
    for (const targetRaw of blocksList) {
      const targetKey = String(targetRaw || "").trim().toUpperCase();
      if (!targetKey || !nodeMap.has(targetKey)) continue;
      const targetNode = nodeMap.get(targetKey);
      if (!targetNode.blockedBy.includes(sourceKey)) {
        targetNode.blockedBy.push(sourceKey);
      }
    }
  }

  const externalNodes = [];
  for (const node of nodeMap.values()) {
    for (const depKey of node.blockedBy) {
      if (!nodeMap.has(depKey)) {
        externalNodes.push({
          key: depKey,
          project: inferProjectKey(depKey, null),
          epicKey: null,
          summary: `External dependency ${depKey}`,
          description: "",
          acceptanceCriteria: "",
          status: "Open",
          done: false,
          priority: "medium",
          priorityWeight: 2,
          storyPoints: 2,
          estimateHours: 8,
          remainingHours: 8,
          assignee: "External",
          updatedAt: null,
          syncedSpecVersion: 1,
          blockedBy: [],
          blocks: [],
          isExternal: true
        });
      }
    }
  }

  for (const ext of externalNodes) {
    if (!nodeMap.has(ext.key)) {
      nodeMap.set(ext.key, ext);
    }
  }

  const edges = [];
  const edgeKeys = new Set();
  for (const node of nodeMap.values()) {
    for (const depKey of node.blockedBy) {
      const id = `${depKey}->${node.key}`;
      if (edgeKeys.has(id)) continue;
      edgeKeys.add(id);
      const depNode = nodeMap.get(depKey);
      depNode.blocks.push(node.key);
      edges.push({
        id,
        from: depKey,
        to: node.key,
        crossProject: depNode.project !== node.project,
        active: !depNode.done,
        selfLoop: depKey === node.key
      });
    }
  }

  return {
    nodes: [...nodeMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
    nodeMap,
    edges: edges.sort((a, b) => a.id.localeCompare(b.id))
  };
}

/**
 * Tarjan Strongly Connected Components detector over directed dependency edges (blocker -> blocked).
 */
export function detectStronglyConnectedComponents(nodes, edges) {
  const adj = new Map();
  const nodeKeys = nodes.map((n) => n.key);
  for (const key of nodeKeys) {
    adj.set(key, []);
  }
  const selfLoops = new Set();
  for (const edge of edges) {
    if (!adj.has(edge.from)) adj.set(edge.from, []);
    adj.get(edge.from).push(edge.to);
    if (edge.from === edge.to) {
      selfLoops.add(edge.from);
    }
  }
  for (const [k, list] of adj.entries()) {
    list.sort();
    adj.set(k, list);
  }

  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component = [];
      let w = null;
      do {
        w = stack.pop();
        onStack.delete(w);
        component.push(w);
      } while (w !== v);
      component.sort();
      const isCyclic = component.length > 1 || (component.length === 1 && selfLoops.has(component[0]));
      sccs.push({
        id: `SCC-${sccs.length + 1}`,
        members: component,
        size: component.length,
        isCyclic,
        hasSelfLoop: component.length === 1 && selfLoops.has(component[0])
      });
    }
  }

  for (const key of [...nodeKeys].sort()) {
    if (!indices.has(key)) {
      strongConnect(key);
    }
  }

  const nodeToScc = new Map();
  for (const scc of sccs) {
    for (const member of scc.members) {
      nodeToScc.set(member, scc.id);
    }
  }

  return {
    sccs,
    cyclicComponents: sccs.filter((s) => s.isCyclic),
    nodeToScc
  };
}

/**
 * Selects minimal-disruption edges to break every cycle within Tarjan SCCs.
 * Prefers breaking edges into lower-priority or lower-estimate tickets, or self-loops first.
 */
export function breakDependencyCycles(nodes, edges, sccResult) {
  const nodeMap = new Map(nodes.map((n) => [n.key, n]));
  const brokenEdgeIds = new Set();
  const cycleBreaks = [];

  for (const scc of sccResult.cyclicComponents) {
    const memberSet = new Set(scc.members);
    let internalEdges = edges.filter(
      (e) => memberSet.has(e.from) && memberSet.has(e.to) && !brokenEdgeIds.has(e.id)
    );

    if (scc.hasSelfLoop) {
      for (const e of internalEdges) {
        if (e.from === e.to) {
          brokenEdgeIds.add(e.id);
          cycleBreaks.push({
            sccId: scc.id,
            edgeId: e.id,
            from: e.from,
            to: e.to,
            reason: "Self-blocking reference removed to restore acyclic topology",
            disruptionCost: 0
          });
        }
      }
    }

    const activeMembers = scc.members;
    let guard = 0;
    while (guard < internalEdges.length + 2) {
      guard += 1;
      const remainingEdges = edges.filter(
        (e) => memberSet.has(e.from) && memberSet.has(e.to) && !brokenEdgeIds.has(e.id)
      );
      const localSubNodes = activeMembers.map((k) => nodeMap.get(k)).filter(Boolean);
      const localScc = detectStronglyConnectedComponents(localSubNodes, remainingEdges);
      if (localScc.cyclicComponents.length === 0) {
        break;
      }

      const targetSccSet = new Set(localScc.cyclicComponents[0].members);
      const candidateEdges = remainingEdges.filter(
        (e) => targetSccSet.has(e.from) && targetSccSet.has(e.to)
      );
      if (candidateEdges.length === 0) break;

      candidateEdges.sort((a, b) => {
        const edgesWithoutA = remainingEdges.filter((e) => e.id !== a.id);
        const edgesWithoutB = remainingEdges.filter((e) => e.id !== b.id);
        const sccWithoutA = detectStronglyConnectedComponents(localSubNodes, edgesWithoutA);
        const sccWithoutB = detectStronglyConnectedComponents(localSubNodes, edgesWithoutB);
        const remSizeA = sccWithoutA.cyclicComponents.reduce((acc, s) => acc + s.size, 0);
        const remSizeB = sccWithoutB.cyclicComponents.reduce((acc, s) => acc + s.size, 0);
        if (remSizeA !== remSizeB) return remSizeA - remSizeB;

        const na = nodeMap.get(a.from);
        const nb = nodeMap.get(b.from);
        const ta = nodeMap.get(a.to);
        const tb = nodeMap.get(b.to);
        const costA = (na?.done ? 0 : (na?.priorityWeight ?? 2) * 10 + (ta?.estimateHours ?? 8)) + (a.crossProject ? 5 : 0);
        const costB = (nb?.done ? 0 : (nb?.priorityWeight ?? 2) * 10 + (tb?.estimateHours ?? 8)) + (b.crossProject ? 5 : 0);
        if (costA !== costB) return costA - costB;
        return a.id.localeCompare(b.id);
      });

      const chosen = candidateEdges[0];
      const fromNode = nodeMap.get(chosen.from);
      const toNode = nodeMap.get(chosen.to);
      const cost = Math.round(((fromNode?.priorityWeight ?? 2) * 10 + (toNode?.estimateHours ?? 8)) * 100) / 100;
      brokenEdgeIds.add(chosen.id);
      cycleBreaks.push({
        sccId: scc.id,
        edgeId: chosen.id,
        from: chosen.from,
        to: chosen.to,
        reason: `Defer edge ${chosen.from} -> ${chosen.to} (${fromNode?.priority || "medium"} priority) to split ${scc.members.join(" <-> ")} cycle`,
        disruptionCost: cost
      });
    }
  }

  const acyclicEdges = edges.filter((e) => !brokenEdgeIds.has(e.id));
  return {
    acyclicEdges,
    brokenEdgeIds,
    cycleBreaks
  };
}

/**
 * Deterministic Kahn topological sort producing ordered execution waves.
 */
export function computeTopologicalWaves(nodes, acyclicEdges) {
  const inDegree = new Map();
  const adj = new Map();
  for (const node of nodes) {
    inDegree.set(node.key, 0);
    adj.set(node.key, []);
  }
  for (const edge of acyclicEdges) {
    if (!adj.has(edge.from) || !inDegree.has(edge.to)) continue;
    adj.get(edge.from).push(edge.to);
    inDegree.set(edge.to, inDegree.get(edge.to) + 1);
  }
  for (const list of adj.values()) {
    list.sort();
  }

  let frontier = [];
  for (const [key, deg] of inDegree.entries()) {
    if (deg === 0) frontier.push(key);
  }
  frontier.sort();

  const topologicalOrder = [];
  const waves = [];
  const waveOf = new Map();

  while (frontier.length > 0) {
    const waveIndex = waves.length;
    waves.push({ waveIndex, keys: [...frontier] });
    const nextFrontier = [];
    for (const u of frontier) {
      topologicalOrder.push(u);
      waveOf.set(u, waveIndex);
      for (const v of adj.get(u) || []) {
        const nextDeg = inDegree.get(v) - 1;
        inDegree.set(v, nextDeg);
        if (nextDeg === 0) {
          nextFrontier.push(v);
        }
      }
    }
    frontier = nextFrontier.sort();
  }

  return {
    topologicalOrder,
    waves,
    waveOf,
    isAcyclic: topologicalOrder.length === nodes.length
  };
}

/**
 * Critical Path Method (CPM) forward/backward pass over the acyclic dependency graph.
 * Computes earliest/latest start & finish times, total slack, free slack, and critical path chain.
 */
export function computeCriticalPathAndSlack(nodes, acyclicEdges, topologicalOrder) {
  const nodeMap = new Map(nodes.map((n) => [n.key, n]));
  const preds = new Map();
  const succs = new Map();
  for (const n of nodes) {
    preds.set(n.key, []);
    succs.set(n.key, []);
  }
  for (const e of acyclicEdges) {
    if (preds.has(e.to) && succs.has(e.from)) {
      preds.get(e.to).push(e.from);
      succs.get(e.from).push(e.to);
    }
  }

  const es = new Map();
  const ef = new Map();
  for (const key of topologicalOrder) {
    const node = nodeMap.get(key);
    const dur = node ? node.remainingHours : 0;
    let earliestStart = 0;
    for (const p of preds.get(key) || []) {
      earliestStart = Math.max(earliestStart, ef.get(p) ?? 0);
    }
    es.set(key, Math.round(earliestStart * 100) / 100);
    ef.set(key, Math.round((earliestStart + dur) * 100) / 100);
  }

  const projectDurationHours = Math.max(0, ...[...ef.values(), 0]);
  const ls = new Map();
  const lf = new Map();
  for (let i = topologicalOrder.length - 1; i >= 0; i -= 1) {
    const key = topologicalOrder[i];
    const node = nodeMap.get(key);
    const dur = node ? node.remainingHours : 0;
    const outgoing = succs.get(key) || [];
    let latestFinish = projectDurationHours;
    if (outgoing.length > 0) {
      latestFinish = Math.min(...outgoing.map((s) => ls.get(s) ?? projectDurationHours));
    }
    lf.set(key, Math.round(latestFinish * 100) / 100);
    ls.set(key, Math.round((latestFinish - dur) * 100) / 100);
  }

  const slackTable = [];
  const slackMap = new Map();
  for (const key of topologicalOrder) {
    const node = nodeMap.get(key);
    const dur = node ? node.remainingHours : 0;
    const earliestStart = es.get(key) ?? 0;
    const earliestFinish = ef.get(key) ?? 0;
    const latestStart = ls.get(key) ?? 0;
    const latestFinish = lf.get(key) ?? 0;
    const totalSlackHours = Math.max(0, Math.round((latestStart - earliestStart) * 100) / 100);

    const outgoing = succs.get(key) || [];
    const freeSlackHours =
      outgoing.length === 0
        ? Math.max(0, Math.round((projectDurationHours - earliestFinish) * 100) / 100)
        : Math.max(
            0,
            Math.round((Math.min(...outgoing.map((s) => es.get(s) ?? earliestFinish)) - earliestFinish) * 100) / 100
          );

    const isCritical = dur > 0 && totalSlackHours <= 0.01;
    const row = {
      key,
      project: node?.project || "CORE",
      durationHours: dur,
      earliestStart,
      earliestFinish,
      latestStart,
      latestFinish,
      totalSlackHours,
      freeSlackHours,
      isCritical
    };
    slackTable.push(row);
    slackMap.set(key, row);
  }

  const criticalNodes = slackTable.filter((r) => r.isCritical);
  const criticalPathKeys = [];
  if (criticalNodes.length > 0) {
    let candidates = criticalNodes.filter((r) => {
      const incomingCrit = (preds.get(r.key) || []).filter((p) => slackMap.get(p)?.isCritical);
      return incomingCrit.length === 0;
    });
    candidates.sort((a, b) => a.earliestStart - b.earliestStart || a.key.localeCompare(b.key));
    let curr = candidates[0] || criticalNodes[0];
    const visited = new Set();
    while (curr && !visited.has(curr.key)) {
      visited.add(curr.key);
      criticalPathKeys.push(curr.key);
      const nextCrit = (succs.get(curr.key) || [])
        .map((k) => slackMap.get(k))
        .filter((r) => r && r.isCritical && Math.abs(r.earliestStart - curr.earliestFinish) <= 0.05)
        .sort((a, b) => b.durationHours - a.durationHours || a.key.localeCompare(b.key));
      curr = nextCrit[0] || null;
    }
  }

  return {
    projectDurationHours: Math.round(projectDurationHours * 100) / 100,
    criticalPathKeys,
    criticalTicketCount: criticalNodes.length,
    slackTable,
    slackMap
  };
}

/**
 * Scores cross-project downstream blocker cascade blast radius for every ticket.
 */
export function scoreCrossProjectCascade(nodes, edges, sccResult, slackMap) {
  const nodeMap = new Map(nodes.map((n) => [n.key, n]));
  const succs = new Map();
  const preds = new Map();
  for (const n of nodes) {
    succs.set(n.key, []);
    preds.set(n.key, []);
  }
  for (const e of edges) {
    if (succs.has(e.from)) succs.get(e.from).push(e.to);
    if (preds.has(e.to)) preds.get(e.to).push(e.from);
  }

  const cyclicMemberSet = new Set();
  for (const scc of sccResult.cyclicComponents) {
    for (const member of scc.members) cyclicMemberSet.add(member);
  }

  const cascadeRanking = [];
  const blockerChains = [];

  for (const node of nodes) {
    if (node.isExternal) continue;

    // Downstream BFS: what this ticket blocks directly or transitively
    const downstreamVisited = new Set([node.key]);
    const dQueue = [...(succs.get(node.key) || [])];
    const downstreamTickets = [];
    const impactedProjects = new Set([node.project]);
    let weightedCascade = 0;

    while (dQueue.length > 0) {
      const targetKey = dQueue.shift();
      if (downstreamVisited.has(targetKey)) continue;
      downstreamVisited.add(targetKey);
      const targetNode = nodeMap.get(targetKey);
      if (targetNode) {
        downstreamTickets.push({
          key: targetKey,
          project: targetNode.project,
          priority: targetNode.priority,
          status: targetNode.status,
          crossProject: targetNode.project !== node.project
        });
        impactedProjects.add(targetNode.project);
        weightedCascade += targetNode.done ? 0.5 : targetNode.priorityWeight * 4;
      }
      for (const nextKey of succs.get(targetKey) || []) {
        if (!downstreamVisited.has(nextKey)) dQueue.push(nextKey);
      }
    }

    // Upstream BFS: what blocks this ticket
    const upstreamVisited = new Set([node.key]);
    const uQueue = [...(preds.get(node.key) || [])];
    const upstreamBlockers = [];
    while (uQueue.length > 0) {
      const depKey = uQueue.shift();
      if (upstreamVisited.has(depKey)) continue;
      upstreamVisited.add(depKey);
      const depNode = nodeMap.get(depKey);
      upstreamBlockers.push({
        key: depKey,
        project: depNode ? depNode.project : inferProjectKey(depKey, null),
        status: depNode ? depNode.status : "external",
        summary: depNode ? depNode.summary : "External dependency",
        priority: depNode ? depNode.priority : "medium"
      });
      for (const prevKey of preds.get(depKey) || []) {
        if (!upstreamVisited.has(prevKey)) uQueue.push(prevKey);
      }
    }

    const activeUpstream = upstreamBlockers.filter((u) => !DONE_STATUS_SET.has(u.status.toLowerCase()));
    const crossProjectHops = downstreamTickets.filter((d) => d.crossProject).length;
    const slackInfo = slackMap.get(node.key);
    const hasCycle = cyclicMemberSet.has(node.key);
    const isBlockedStatus = ACTIVE_RISK_STATUS_SET.has(node.status.toLowerCase());

    const blastScore = Math.min(
      100,
      Math.round(
        (node.done ? 4 : node.priorityWeight * 7) +
          downstreamTickets.length * 11 +
          crossProjectHops * 9 +
          (slackInfo?.isCritical ? 18 : 0) +
          (hasCycle ? 22 : 0) +
          (isBlockedStatus ? 10 : 0)
      )
    );

    const blockerRiskScore = Math.min(
      100,
      Math.round(
        activeUpstream.length * 22 +
          node.priorityWeight * 8 +
          (hasCycle ? 25 : 0) +
          (slackInfo?.isCritical ? 12 : 0)
      )
    );

    cascadeRanking.push({
      key: node.key,
      project: node.project,
      summary: node.summary,
      status: node.status,
      priority: node.priority,
      assignee: node.assignee,
      downstreamBlockedCount: downstreamTickets.length,
      crossProjectHops,
      impactedProjects: [...impactedProjects].sort(),
      weightedCascade: Math.round(weightedCascade * 100) / 100,
      totalSlackHours: slackInfo ? slackInfo.totalSlackHours : 0,
      isCriticalPath: Boolean(slackInfo?.isCritical),
      inCycle: hasCycle,
      blastRadiusScore: blastScore,
      downstreamTickets
    });

    blockerChains.push({
      key: node.key,
      project: node.project,
      summary: node.summary,
      status: node.status,
      priority: node.priority,
      assignee: node.assignee,
      estimateHours: node.estimateHours,
      totalSlackHours: slackInfo ? slackInfo.totalSlackHours : 0,
      isCriticalPath: Boolean(slackInfo?.isCritical),
      upstreamBlockers,
      activeBlockerCount: activeUpstream.length,
      downstreamBlockedCount: downstreamTickets.length,
      hasCycle,
      riskScore: blockerRiskScore
    });
  }

  cascadeRanking.sort((a, b) => b.blastRadiusScore - a.blastRadiusScore || a.key.localeCompare(b.key));
  blockerChains.sort((a, b) => b.riskScore - a.riskScore || a.key.localeCompare(b.key));

  return { cascadeRanking, blockerChains };
}

/**
 * Full Jira Dependency DAG Solver entrypoint.
 */
export function solveJiraDependencyDag(payload) {
  const issues = Array.isArray(payload) ? payload : payload?.issues;
  const { nodes, edges } = validateJiraGraphInput(issues || []);
  const sccResult = detectStronglyConnectedComponents(nodes, edges);
  const { acyclicEdges, cycleBreaks } = breakDependencyCycles(nodes, edges, sccResult);
  const topo = computeTopologicalWaves(nodes, acyclicEdges);
  const cpm = computeCriticalPathAndSlack(nodes, acyclicEdges, topo.topologicalOrder);
  const { cascadeRanking, blockerChains } = scoreCrossProjectCascade(nodes, edges, sccResult, cpm.slackMap);

  const nonExternalNodes = nodes.filter((n) => !n.isExternal);
  const projects = [...new Set(nonExternalNodes.map((n) => n.project))].sort();
  const crossProjectEdges = edges.filter((e) => e.crossProject).length;
  const highRiskIssues = blockerChains.filter((c) => c.riskScore >= 40).length;

  return {
    sprintId: (!Array.isArray(payload) && payload?.sprintId) || "SPRINT-ACTIVE",
    summary: {
      totalTickets: nonExternalNodes.length,
      externalDependencies: nodes.length - nonExternalNodes.length,
      totalEdges: edges.length,
      crossProjectEdges,
      projectsImpacted: projects,
      cycleCount: sccResult.cyclicComponents.length,
      cycleBreaksApplied: cycleBreaks.length,
      criticalPathHours: cpm.projectDurationHours,
      criticalTicketCount: cpm.criticalTicketCount,
      highRiskIssues,
      topologicalWaveCount: topo.waves.length
    },
    sccs: sccResult.sccs,
    cyclicComponents: sccResult.cyclicComponents,
    cycleBreaks,
    topologicalOrder: topo.topologicalOrder,
    topologicalWaves: topo.waves,
    criticalPathKeys: cpm.criticalPathKeys,
    criticalPathHours: cpm.projectDurationHours,
    slackTable: cpm.slackTable,
    cascadeRanking,
    blockerChains,
    edges,
    nodes: nonExternalNodes
  };
}
