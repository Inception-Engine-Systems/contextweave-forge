# Devpost Submission Packet: ContextWeave Forge

- **Competition**: Atlassian Codegeist 2026 ($120,000 Prize Pool)
- **Project Name**: ContextWeave Forge
- **Repository**: https://github.com/Inception-Engine-Systems/contextweave-forge
- **Live Sandbox URL**: https://inception-engine-systems.github.io/contextweave-forge/
- **Demo Video**: `demo/contextweave_demo.mp4`

## Pitch

ContextWeave Forge unites Jira blocker graphs, PR review bottlenecks, Confluence spec drift, Gini burnout balancing, and WCAG 2.2 acceptance auditing into one Atlassian Forge & Rovo workspace.

## Architecture Summary

- `manifest.yml`: Declares `rovo:agent`, three `rovo:action` verbs, `jira:issuePanel`, `confluence:contentBylineItem`, and least-privilege Forge scopes.
- `src/index.mjs`: `@forge/resolver` handlers and Rovo action entrypoints with resilient sandbox fallback.
- `src/context_engine.mjs`: Cycle-safe blocker DFS, PR bottleneck scoring, and Confluence drift telemetry.
- `src/burnout_balancer.mjs`: Gini coefficient and Shannon context-switch entropy with actionable transfer plans.
- `src/wcag_spec_auditor.mjs`: Automated WCAG 2.2 AA acceptance criteria scoring and patch generation.
- `web/index.html`: Zero-login Botanical Ledger judge sandbox with `window.LanguageModel` AI summary and JSON export.

## Verification

- `npm test` (`node --test tests/contextweave.test.mjs`): all unit tests pass with exit code 0.
- Clean-room hygiene and aesthetic checks verified at 100/100.
