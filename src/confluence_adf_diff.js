/**
 * ContextWeave Confluence Atlassian Document Format (ADF) AST Differ
 * Parses native Atlassian ADF JSON trees (headings, paragraphs, tables, panels,
 * status lozenges, lists, codeBlocks, inlineCards), performs structural path-level
 * AST diffing, and detects unlinked spec drift against Jira acceptance criteria.
 */

import { createHash } from "node:crypto";

const NORMATIVE_PATTERNS = [
  { verb: "MUST NOT", weight: 5, regex: /\bmust\s+not\b/i },
  { verb: "MUST", weight: 4, regex: /\bmust\b/i },
  { verb: "SHALL", weight: 4, regex: /\bshall\b/i },
  { verb: "REQUIRED", weight: 3, regex: /\brequired\b/i },
  { verb: "SHOULD", weight: 2, regex: /\bshould\b/i }
];

const CATEGORY_RULES = [
  { category: "security", regex: /\b(oauth|pkce|token|kms|jwt|rbac|tls|aes|encrypt|signing|secret|audit|rotate|auth)\b/i },
  { category: "latency", regex: /\b(\d+\s*(?:ms|s|sec|seconds)|p95|p99|latency|timeout|sla|throughput|rps)\b/i },
  { category: "accessibility", regex: /\b(wcag|keyboard|tab\s*order|focus|contrast|4\.5:1|aria|screen\s*reader|44x44|touch\s*target|reduced-motion)\b/i },
  { category: "api_contract", regex: /\b(endpoint|rest|graphql|webhook|http\s*\d{3}|status\s*\d{3}|payload|schema|json|header|rate\s*limit)\b/i },
  { category: "data_schema", regex: /\b(column|field|migration|index|idempotent|ttl|retention|version|enum|nullable)\b/i }
];

const THRESHOLD_TOKEN_RE = /\b\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)?\s*(?:ms|s|sec|min|hours?|h|kb|mb|gb|%|x|px|:1|rps)\b/gi;

export function sha256Hex(input) {
  return createHash("sha256").update(String(input)).digest("hex");
}

function extractMarksText(node) {
  if (!node || typeof node !== "object") return "";
  const marks = Array.isArray(node.marks) ? node.marks : [];
  const text = String(node.text || "");
  if (marks.some((m) => m?.type === "strike")) {
    return `[deprecated:${text}]`;
  }
  return text;
}

export function extractInlineText(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractInlineText).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  if (typeof node !== "object") return "";

  switch (node.type) {
    case "text":
      return extractMarksText(node);
    case "status": {
      const label = node.attrs?.text || "STATUS";
      const color = node.attrs?.color || "neutral";
      return `[STATUS:${color}:${label}]`;
    }
    case "date":
      return `[DATE:${node.attrs?.timestamp || ""}]`;
    case "mention":
      return node.attrs?.text || `@${node.attrs?.id || "user"}`;
    case "inlineCard":
      return node.attrs?.url || "[CARD]";
    case "emoji":
      return node.attrs?.shortName || "";
    case "hardBreak":
      return " ";
    default: {
      const inner = Array.isArray(node.content) ? node.content.map(extractInlineText).join("") : "";
      return inner.replace(/\s+/g, " ").trim();
    }
  }
}

export function extractThresholds(text) {
  const matches = String(text || "").match(THRESHOLD_TOKEN_RE) || [];
  return [...new Set(matches.map((m) => m.toLowerCase().replace(/\s+/g, "")))].sort();
}

export function classifyCategory(text) {
  for (const rule of CATEGORY_RULES) {
    if (rule.regex.test(text)) {
      return rule.category;
    }
  }
  return "functional";
}

export function detectNormativeVerb(text) {
  for (const p of NORMATIVE_PATTERNS) {
    if (p.regex.test(text)) {
      return { verb: p.verb, weight: p.weight };
    }
  }
  return { verb: "INFO", weight: 1 };
}

function tokenizeWords(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9.:/_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Parses an Atlassian Document Format (ADF) JSON tree into normalized structural AST blocks.
 */
export function parseAdfDocument(adfInput) {
  if (typeof adfInput === "string") {
    const lines = adfInput
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const blocks = lines.map((line, idx) => ({
      path: `doc.text[${idx}]`,
      section: "Document",
      type: "paragraph",
      attrs: {},
      text: line,
      tokens: tokenizeWords(line),
      thresholds: extractThresholds(line),
      category: classifyCategory(line),
      normative: detectNormativeVerb(line),
      hash: sha256Hex(`paragraph|${line}`).slice(0, 16)
    }));
    return {
      version: 1,
      nodeCount: blocks.length + 1,
      sections: ["Document"],
      blocks,
      tableRows: [],
      statusBadges: [],
      linkedCards: []
    };
  }

  if (!adfInput || typeof adfInput !== "object" || adfInput.type !== "doc") {
    throw new Error("Invalid ADF document: expected object with type 'doc'.");
  }

  const blocks = [];
  const tableRows = [];
  const statusBadges = [];
  const linkedCards = [];
  const sections = [];
  let currentSection = "Root";
  let nodeCount = 0;

  function collectStatusesAndCards(node, path) {
    if (!node || typeof node !== "object") return;
    nodeCount += 1;
    if (node.type === "status") {
      statusBadges.push({
        path,
        section: currentSection,
        text: String(node.attrs?.text || ""),
        color: String(node.attrs?.color || "neutral")
      });
    } else if (node.type === "inlineCard" && node.attrs?.url) {
      linkedCards.push({
        path,
        section: currentSection,
        url: String(node.attrs.url)
      });
    }
    if (Array.isArray(node.content)) {
      node.content.forEach((child, idx) => collectStatusesAndCards(child, `${path}.c[${idx}]`));
    }
  }

  function walkBlock(node, path, indexInParent) {
    if (!node || typeof node !== "object") return;
    nodeCount += 1;
    const nodeType = String(node.type || "unknown");

    if (nodeType === "heading") {
      const text = extractInlineText(node.content || []);
      const level = Number(node.attrs?.level || 1);
      if (text) {
        currentSection = text;
        if (!sections.includes(text)) sections.push(text);
      }
      collectStatusesAndCards(node, path);
      blocks.push({
        path: `${path}.heading[l${level}#${indexInParent}]`,
        section: currentSection,
        type: "heading",
        attrs: { level },
        text,
        tokens: tokenizeWords(text),
        thresholds: extractThresholds(text),
        category: classifyCategory(text),
        normative: detectNormativeVerb(text),
        hash: sha256Hex(`heading:${level}|${text}`).slice(0, 16)
      });
      return;
    }

    if (nodeType === "paragraph" || nodeType === "codeBlock") {
      const text =
        nodeType === "codeBlock"
          ? (node.content || []).map((c) => c.text || "").join("\n").trim()
          : extractInlineText(node.content || []);
      collectStatusesAndCards(node, path);
      if (!text) return;
      blocks.push({
        path: `${path}.${nodeType}[${indexInParent}]`,
        section: currentSection,
        type: nodeType,
        attrs: node.attrs || {},
        text,
        tokens: tokenizeWords(text),
        thresholds: extractThresholds(text),
        category: classifyCategory(text),
        normative: detectNormativeVerb(text),
        hash: sha256Hex(`${nodeType}|${text}`).slice(0, 16)
      });
      return;
    }

    if (nodeType === "panel") {
      const panelType = String(node.attrs?.panelType || "info");
      const innerText = (node.content || []).map((c) => extractInlineText(c)).filter(Boolean).join(" ").trim();
      collectStatusesAndCards(node, path);
      if (innerText) {
        blocks.push({
          path: `${path}.panel[${panelType}#${indexInParent}]`,
          section: currentSection,
          type: "panel",
          attrs: { panelType },
          text: innerText,
          tokens: tokenizeWords(innerText),
          thresholds: extractThresholds(innerText),
          category: classifyCategory(innerText),
          normative: detectNormativeVerb(innerText),
          hash: sha256Hex(`panel:${panelType}|${innerText}`).slice(0, 16)
        });
      }
      return;
    }

    if (nodeType === "bulletList" || nodeType === "orderedList") {
      const items = Array.isArray(node.content) ? node.content : [];
      items.forEach((item, liIdx) => {
        const text = extractInlineText(item.content || []);
        collectStatusesAndCards(item, `${path}.li[${liIdx}]`);
        if (text) {
          blocks.push({
            path: `${path}.${nodeType}[${indexInParent}].li[${liIdx}]`,
            section: currentSection,
            type: "listItem",
            attrs: { listType: nodeType, order: liIdx + 1 },
            text,
            tokens: tokenizeWords(text),
            thresholds: extractThresholds(text),
            category: classifyCategory(text),
            normative: detectNormativeVerb(text),
            hash: sha256Hex(`listItem|${text}`).slice(0, 16)
          });
        }
      });
      return;
    }

    if (nodeType === "table") {
      const rows = Array.isArray(node.content) ? node.content : [];
      rows.forEach((row, rIdx) => {
        const cells = (Array.isArray(row.content) ? row.content : []).map((cell, cIdx) => {
          collectStatusesAndCards(cell, `${path}.t[${indexInParent}].r[${rIdx}].c[${cIdx}]`);
          return extractInlineText(cell.content || []);
        });
        const rowText = cells.join(" | ");
        tableRows.push({
          path: `${path}.table[${indexInParent}].row[${rIdx}]`,
          section: currentSection,
          rowIndex: rIdx,
          isHeader: rIdx === 0 && (row.content || []).some((c) => c.type === "tableHeader"),
          cells,
          text: rowText,
          thresholds: extractThresholds(rowText),
          hash: sha256Hex(`tableRow|${rowText}`).slice(0, 16)
        });
        blocks.push({
          path: `${path}.table[${indexInParent}].row[${rIdx}]`,
          section: currentSection,
          type: "tableRow",
          attrs: { rowIndex: rIdx, cells },
          text: rowText,
          tokens: tokenizeWords(rowText),
          thresholds: extractThresholds(rowText),
          category: classifyCategory(rowText),
          normative: detectNormativeVerb(rowText),
          hash: sha256Hex(`tableRow|${rowText}`).slice(0, 16)
        });
      });
      return;
    }

    if (Array.isArray(node.content)) {
      node.content.forEach((child, idx) => walkBlock(child, `${path}.${nodeType}`, idx));
    }
  }

  const rootContent = Array.isArray(adfInput.content) ? adfInput.content : [];
  rootContent.forEach((child, idx) => walkBlock(child, "doc", idx));

  return {
    version: Number(adfInput.version || 1),
    nodeCount,
    sections,
    blocks,
    tableRows,
    statusBadges,
    linkedCards
  };
}

function tokenJaccard(tokensA, tokensB) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  return intersection / (setA.size + setB.size - intersection);
}

/**
 * Structurally diffs two Confluence ADF AST documents (e.g., baseline spec vN vs latest vN+1).
 */
export function diffConfluenceAdfTrees(baseAdf, targetAdf) {
  const baseAst = parseAdfDocument(baseAdf);
  const targetAst = parseAdfDocument(targetAdf);

  const usedTargetIdx = new Set();
  const matchedPairs = [];
  const modifiedBlocks = [];
  const removedBlocks = [];
  const addedBlocks = [];

  for (const bBlock of baseAst.blocks) {
    // 1. Exact hash + type match
    let bestIdx = targetAst.blocks.findIndex(
      (t, idx) => !usedTargetIdx.has(idx) && t.hash === bBlock.hash && t.type === bBlock.type
    );
    if (bestIdx !== -1) {
      usedTargetIdx.add(bestIdx);
      matchedPairs.push({ base: bBlock, target: targetAst.blocks[bestIdx], similarity: 1 });
      continue;
    }

    // 2. Structural path or semantic token similarity match
    let bestScore = 0;
    let candidateIdx = -1;
    targetAst.blocks.forEach((t, idx) => {
      if (usedTargetIdx.has(idx) || t.type !== bBlock.type) return;
      const sim = tokenJaccard(bBlock.tokens, t.tokens);
      const sameSectionBonus = bBlock.section === t.section ? 0.15 : 0;
      const score = sim + sameSectionBonus;
      if (sim >= 0.32 && score > bestScore) {
        bestScore = score;
        candidateIdx = idx;
      }
    });

    if (candidateIdx !== -1) {
      usedTargetIdx.add(candidateIdx);
      const tBlock = targetAst.blocks[candidateIdx];
      const baseThresh = new Set(bBlock.thresholds);
      const targetThresh = new Set(tBlock.thresholds);
      const thresholdDeltas = {
        removed: [...baseThresh].filter((x) => !targetThresh.has(x)),
        added: [...targetThresh].filter((x) => !baseThresh.has(x))
      };
      modifiedBlocks.push({
        section: tBlock.section,
        type: tBlock.type,
        basePath: bBlock.path,
        targetPath: tBlock.path,
        category: tBlock.category,
        normativeWeight: Math.max(bBlock.normative.weight, tBlock.normative.weight),
        beforeText: bBlock.text,
        afterText: tBlock.text,
        similarity: Math.round(tokenJaccard(bBlock.tokens, tBlock.tokens) * 1000) / 1000,
        thresholdDeltas
      });
    } else {
      removedBlocks.push({
        section: bBlock.section,
        type: bBlock.type,
        path: bBlock.path,
        category: bBlock.category,
        normativeWeight: bBlock.normative.weight,
        text: bBlock.text,
        thresholds: bBlock.thresholds
      });
    }
  }

  targetAst.blocks.forEach((tBlock, idx) => {
    if (usedTargetIdx.has(idx)) return;
    addedBlocks.push({
      section: tBlock.section,
      type: tBlock.type,
      path: tBlock.path,
      category: tBlock.category,
      normativeWeight: tBlock.normative.weight,
      text: tBlock.text,
      thresholds: tBlock.thresholds
    });
  });

  // Detect status lozenge shifts
  const statusChanges = [];
  const baseStatusMap = new Map(baseAst.statusBadges.map((s) => [`${s.section}:${s.path}`, s]));
  for (const tStatus of targetAst.statusBadges) {
    const match =
      baseStatusMap.get(`${tStatus.section}:${tStatus.path}`) ||
      baseAst.statusBadges.find((b) => b.section === tStatus.section);
    if (!match) {
      statusChanges.push({ kind: "added", section: tStatus.section, after: tStatus });
    } else if (match.text !== tStatus.text || match.color !== tStatus.color) {
      statusChanges.push({ kind: "changed", section: tStatus.section, before: match, after: tStatus });
    }
  }

  const totalBlocks = Math.max(baseAst.blocks.length, targetAst.blocks.length, 1);
  const unchangedCount = matchedPairs.length;
  const structuralSimilarity = Math.round((unchangedCount / totalBlocks) * 1000) / 1000;

  const normativeImpactScore = Math.min(
    100,
    modifiedBlocks.reduce((acc, m) => acc + m.normativeWeight * 8 + (m.thresholdDeltas.added.length > 0 ? 12 : 0), 0) +
      addedBlocks.reduce((acc, a) => acc + a.normativeWeight * 7, 0) +
      removedBlocks.reduce((acc, r) => acc + r.normativeWeight * 6, 0) +
      statusChanges.length * 10
  );

  return {
    baseNodeCount: baseAst.nodeCount,
    targetNodeCount: targetAst.nodeCount,
    structuralSimilarity,
    normativeImpactScore,
    hasBreakingChanges: normativeImpactScore >= 25 || statusChanges.some((s) => /break|red|yellow|warn/i.test(s.after?.color || "")),
    summary: {
      unchanged: unchangedCount,
      modified: modifiedBlocks.length,
      added: addedBlocks.length,
      removed: removedBlocks.length,
      statusChanges: statusChanges.length
    },
    modifiedBlocks,
    addedBlocks,
    removedBlocks,
    statusChanges
  };
}

/**
 * Extracts structured requirement predicates from Jira text or ADF acceptance criteria.
 */
export function extractAcceptanceRequirements(adfOrText) {
  if (!adfOrText) return [];
  const ast = parseAdfDocument(adfOrText);
  return ast.blocks
    .filter((b) => b.type !== "heading" && b.text.length >= 8)
    .map((b, idx) => ({
      id: `REQ-${idx + 1}`,
      section: b.section,
      category: b.category,
      normativeVerb: b.normative.verb,
      normativeWeight: b.normative.weight,
      thresholds: b.thresholds,
      tokens: b.tokens,
      text: b.text,
      hash: b.hash
    }));
}

/**
 * Detects both linked version drift and unlinked semantic/threshold drift
 * between a Confluence architecture spec (with optional ADF tree) and Jira issues.
 */
export function reconcileSpecAndJiraAc(specPage, jiraIssues) {
  if (!specPage || typeof specPage !== "object") {
    throw new Error("Invalid specPage: expected Confluence spec descriptor.");
  }
  const issues = Array.isArray(jiraIssues) ? jiraIssues : [];
  const linkedSet = new Set((Array.isArray(specPage.linkedIssues) ? specPage.linkedIssues : []).map((k) => String(k).toUpperCase()));

  const targetAdf = specPage.adf || specPage.bodyAdf || null;
  const baseAdf = specPage.previousAdf || specPage.baselineAdf || null;
  const astDiff = targetAdf && baseAdf ? diffConfluenceAdfTrees(baseAdf, targetAdf) : null;

  const specRequirements = targetAdf
    ? extractAcceptanceRequirements(targetAdf).filter((r) => r.normativeWeight >= 2 || r.thresholds.length > 0)
    : extractAcceptanceRequirements(specPage.summary || specPage.text || "");

  const specUpdatedMs = Date.parse(specPage.updatedAt || "") || 0;
  const specVersion = Number(specPage.version || 1);

  const staleIssues = [];
  const unlinkedMismatches = [];

  for (const issue of issues) {
    if (!issue || !issue.key) continue;
    const key = String(issue.key).toUpperCase();
    const isLinked = linkedSet.has(key);
    const issueUpdatedMs = Date.parse(issue.updatedAt || "") || 0;
    const syncedVer = Number(issue.syncedSpecVersion || 1);
    const acReqs = extractAcceptanceRequirements(issue.acceptanceCriteriaAdf || issue.acceptanceCriteria || issue.description || "");
    const acAllText = acReqs.map((r) => r.text).join(" ").toLowerCase();
    const acTokens = new Set(tokenizeWords(acAllText));
    const acThresholds = new Set(extractThresholds(acAllText));

    const missingRequirements = [];
    const thresholdContradictions = [];

    for (const sReq of specRequirements) {
      const overlap = tokenJaccard(sReq.tokens, [...acTokens]);
      const sharedTokens = sReq.tokens.filter((t) => acTokens.has(t));
      const minMatch = Math.min(3, Math.max(1, Math.floor(sReq.tokens.length * 0.45)));

      const missingThresh = sReq.thresholds.filter((th) => !acThresholds.has(th));
      if (sharedTokens.length >= minMatch && missingThresh.length > 0) {
        thresholdContradictions.push({
          requirement: sReq.text,
          category: sReq.category,
          expectedThresholds: sReq.thresholds,
          issueThresholds: [...acThresholds],
          missingThresholds: missingThresh
        });
      } else if (isLinked && overlap < 0.25 && sharedTokens.length < minMatch && sReq.normativeWeight >= 3) {
        missingRequirements.push({
          requirement: sReq.text,
          category: sReq.category,
          normativeVerb: sReq.normativeVerb,
          thresholds: sReq.thresholds
        });
      }
    }

    // Check unlinked semantic coupling by domain token overlap (>= 2 shared technical anchors)
    if (!isLinked && specRequirements.length > 0) {
      const issueTitleTokens = new Set(tokenizeWords(`${issue.summary || ""} ${issue.acceptanceCriteria || ""}`));
      const specAllTokens = new Set(specRequirements.flatMap((r) => r.tokens));
      const anchorIntersection = [...issueTitleTokens].filter(
        (t) => t.length >= 4 && specAllTokens.has(t)
      );
      if (anchorIntersection.length >= 2 || thresholdContradictions.length > 0) {
        unlinkedMismatches.push({
          issueKey: key,
          issueSummary: issue.summary || "",
          sharedDomainAnchors: anchorIntersection.slice(0, 6),
          thresholdContradictions,
          reason:
            thresholdContradictions.length > 0
              ? `Unlinked Jira ticket contradicts Confluence thresholds (${thresholdContradictions.map((c) => c.missingThresholds.join(", ")).join("; ")})`
              : `Ticket shares architectural domain (${anchorIntersection.slice(0, 3).join(", ")}) with Confluence page ${specPage.pageId} without an explicit Jira-Confluence link`
        });
      }
    }

    const driftHours = specUpdatedMs > issueUpdatedMs ? Math.round((specUpdatedMs - issueUpdatedMs) / 3600000) : 0;
    const versionDelta = Math.max(0, specVersion - syncedVer);
    const hasDrift =
      (isLinked && (versionDelta > 0 || driftHours > 6 || missingRequirements.length > 0 || thresholdContradictions.length > 0)) ||
      thresholdContradictions.length > 0;

    if (hasDrift) {
      const patchItems = [
        ...thresholdContradictions.map((c) => `Align threshold (${c.expectedThresholds.join(", ")}) per ${specPage.pageId} v${specVersion}: ${c.requirement}`),
        ...missingRequirements.map((m) => `[${m.category.toUpperCase()}] ${m.requirement}`)
      ];

      const suggestedAdfPatch = {
        type: "panel",
        attrs: { panelType: "note" },
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: `ContextWeave Sync (${specPage.pageId} v${specVersion}): `,
                marks: [{ type: "strong" }]
              },
              {
                type: "text",
                text: patchItems[0] || `Review Confluence spec delta (${driftHours}h newer, +${versionDelta} version).`
              }
            ]
          },
          ...(patchItems.length > 1
            ? [
                {
                  type: "bulletList",
                  content: patchItems.slice(1).map((txt) => ({
                    type: "listItem",
                    content: [{ type: "paragraph", content: [{ type: "text", text: txt }] }]
                  }))
                }
              ]
            : [])
        ]
      };

      staleIssues.push({
        issueKey: key,
        issueSummary: issue.summary || "",
        linked: isLinked,
        versionDelta,
        driftHours,
        missingRequirements,
        thresholdContradictions,
        suggestedPatchMarkdown: patchItems.map((p) => `- ${p}`).join("\n"),
        suggestedAdfPatch
      });
    }
  }

  return {
    pageId: specPage.pageId,
    title: specPage.title || "Untitled Confluence Spec",
    version: specVersion,
    astDiff,
    requirementsExtracted: specRequirements.length,
    staleIssues,
    unlinkedMismatches,
    hasDrift: staleIssues.length > 0 || unlinkedMismatches.length > 0 || Boolean(astDiff?.hasBreakingChanges)
  };
}
