# ContextWeave Forge

**Atlassian Forge & Rovo Sprint Context Concierge, Burnout Gini Balancer, and WCAG 2.2 AA Spec Auditor**

## For Judges: Start Here

- **Live Judge Sandbox (Zero Login)**: https://inception-engine-systems.github.io/contextweave-forge/
- **Demo Video**: https://youtu.be/07WvU3EO4Ao (`demo/contextweave_demo.mp4`, 1080p60 H.264 walkthrough)
- **Local Verification**: `npm test` (runs deterministic `node --test` suite with zero external keys)

## Inspiration

Engineering teams inside Jira and Confluence rarely miss deadlines because of typing speed. They stall on invisible transitive blocker chains, pull requests waiting days for a second approval, silent Confluence spec edits, uneven review loads that burn out senior engineers, and missing accessibility criteria caught too late in QA.

## What It Does

ContextWeave Forge is a native Atlassian Forge app (`rovo:agent`, `jira:issuePanel`, and `confluence:contentBylineItem`) paired with a zero-login static judge sandbox:

1. **Cross-Linked Sprint Context Engine (`src/context_engine.mjs`)**: Performs cycle-safe DFS across Jira `blockedBy` graphs, flags aged or CI-failing PR bottlenecks, and detects Confluence specification version drift against synced tickets.
2. **Cognitive Load Gini Balancer (`src/burnout_balancer.mjs`)**: Computes a Gini inequality index and normalized context-switch entropy across assignees, generating concrete review and ticket reassignment suggestions to prevent engineer burnout.
3. **WCAG 2.2 AA Acceptance Auditor (`src/wcag_spec_auditor.mjs`)**: Scans Jira acceptance criteria for keyboard operation, focus-visible contrast, color contrast ratios, screen-reader ARIA semantics, and 44x44px touch targets.
4. **Rovo Agent Actions (`manifest.yml`, `src/index.mjs`)**: Exposes `link-sprint-context`, `balance-cognitive-load`, and `audit-wcag-specs` directly inside Atlassian Rovo, with Chrome Built-in AI (`window.LanguageModel`) and Gemini-compatible prompting plus deterministic offline fallback.

## How We Built It

- **Forge Runtime**: `nodejs20.x` serverless resolvers via `@forge/resolver` and `@forge/api`, declared in `manifest.yml`.
- **Standalone Judge UI**: Botanical Ledger interface (`#FAF8F3` cotton paper, `#14261C` forest ink, `#2E6F4E` moss, `#B85D19` ochre) with Fraunces, Plus Jakarta Sans, and JetBrains Mono typography, `100dvh` zero-scroll layout, and a clean first-time slate (`activePreset = 'none'`) where judges click **Load Sample Sprint** to run live analysis or export a JSON report.

## Quick Start

```bash
node --test tests/contextweave.test.mjs
```

To preview the zero-login web sandbox locally:

```bash
python3 -m http.server 8080 --directory web
```
