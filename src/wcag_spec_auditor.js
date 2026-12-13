/**
 * ContextWeave WCAG 2.2 AA Specification Auditor
 * Evaluates Jira issue acceptance criteria (plain text or Atlassian Document Format)
 * and Confluence design specs for missing keyboard, focus, contrast, ARIA, and target-size guarantees.
 */

import { extractInlineText } from "./confluence_adf_diff.js";

export const WCAG_RULES = Object.freeze([
  {
    id: "WCAG-2.1.1",
    level: "A",
    pillar: "Keyboard Access",
    weight: 25,
    keywords: ["keyboard", "tab order", "enter", "escape", "arrow key", "shortcut", "roving tabindex"],
    remediation: "Specify full keyboard operation (Tab, Enter, Escape, and arrow focus flow)."
  },
  {
    id: "WCAG-2.4.7",
    level: "AA",
    pillar: "Focus Visibility",
    weight: 20,
    keywords: ["focus ring", "focus-visible", "focus indicator", "focus state", "focus management", "outline"],
    remediation: "Define visible focus-visible ring contrast (>= 3:1) and modal focus restoration."
  },
  {
    id: "WCAG-1.4.3",
    level: "AA",
    pillar: "Color & Contrast",
    weight: 20,
    keywords: ["contrast", "4.5:1", "3:1", "wcag aa", "color-blind", "non-color", "luminance"],
    remediation: "Mandate >= 4.5:1 body contrast and non-color state indicators."
  },
  {
    id: "WCAG-4.1.2",
    level: "A",
    pillar: "Screen Reader Semantics",
    weight: 20,
    keywords: ["aria-", "aria ", "screen reader", "live region", "role=", "semantic", "alt text", "label", "tablist"],
    remediation: "Require semantic landmarks, explicit labels, and polite aria-live status announcements."
  },
  {
    id: "WCAG-2.5.8",
    level: "AA",
    pillar: "Target Size & Motion",
    weight: 15,
    keywords: ["44x44", "24x24", "touch target", "hit target", "reduced-motion", "prefers-reduced-motion"],
    remediation: "Enforce >= 44x44px touch targets and prefers-reduced-motion fallback."
  }
]);

function flattenAcceptanceText(issue) {
  const acVal = issue?.acceptanceCriteriaAdf
    ? extractInlineText(issue.acceptanceCriteriaAdf)
    : issue?.acceptanceCriteria || "";
  const descVal =
    issue?.description && typeof issue.description === "object"
      ? extractInlineText(issue.description)
      : issue?.description || "";
  return [issue?.summary || "", descVal, acVal].join("\n").toLowerCase();
}

export function auditWcagAcceptanceCriteria(issue) {
  if (!issue || typeof issue !== "object") {
    throw new Error("Expected issue object with key and acceptanceCriteria.");
  }
  const text = flattenAcceptanceText(issue);

  const passedRules = [];
  const missingRules = [];
  let earned = 0;

  for (const rule of WCAG_RULES) {
    const matched = rule.keywords.some((kw) => text.includes(kw));
    if (matched) {
      earned += rule.weight;
      passedRules.push({ id: rule.id, level: rule.level, pillar: rule.pillar });
    } else {
      missingRules.push({
        id: rule.id,
        level: rule.level,
        pillar: rule.pillar,
        remediation: rule.remediation
      });
    }
  }

  return {
    issueKey: issue.key || "UNKNOWN",
    summary: issue.summary || "",
    wcagReadinessScore: earned,
    compliant: earned >= 80,
    passedRules,
    missingRules,
    suggestedAcceptancePatch:
      missingRules.length === 0
        ? "All core WCAG 2.2 AA requirements are covered."
        : missingRules.map((r) => `- [${r.id}] ${r.remediation}`).join("\n")
  };
}

export function auditSprintAccessibility(issues) {
  const reports = (Array.isArray(issues) ? issues : []).map(auditWcagAcceptanceCriteria);
  const averageScore =
    reports.length > 0
      ? Math.round(reports.reduce((acc, r) => acc + r.wcagReadinessScore, 0) / reports.length)
      : 100;

  return {
    averageScore,
    compliantCount: reports.filter((r) => r.compliant).length,
    totalAudited: reports.length,
    reports
  };
}
