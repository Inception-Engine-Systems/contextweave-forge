# Devpost Submission Packet: ContextWeave Forge

- **Competition**: Atlassian Codegeist 2026 ($120,000 Prize Pool)
- **Project Name**: ContextWeave Forge
- **Repository**: https://github.com/Inception-Engine-Systems/contextweave-forge
- **Live Sandbox URL**: https://inception-engine-systems.github.io/contextweave-forge/
- **Demo Video**: https://youtu.be/07WvU3EO4Ao (`demo/contextweave_demo.mp4`)

## Pitch

ContextWeave Forge unites Jira blocker graphs, PR review bottlenecks, Confluence spec drift, Gini burnout balancing, and WCAG 2.2 acceptance auditing into one Atlassian Forge & Rovo workspace.

## Architecture Summary

- `manifest.yml`: Declares `rovo:agent`, three `rovo:action` verbs, `jira:issuePanel`, `confluence:contentBylineItem`, and least-privilege Forge scopes.
- **Registered Atlassian Forge App ID**: `ari:cloud:ecosystem::app/09632aab-c393-43cc-9b16-d56049ff3d4e` (Developer Space: `Inception Engine Systems`, `forge lint`: `0 errors / 0 warnings`, deployed to Atlassian Forge `nodejs22.x` & eligible for **Runs on Atlassian**)
- **Architecture**: `manifest.yml` (`rovo:agent`, `action` verbs, `jira:issuePanel`, `confluence:contentBylineItem`, `nodejs22.x`, least-privilege scopes including `read:page:confluence`) + `src/index.js` (`@forge/api` `requestJira` + `requestConfluence`, `@forge/resolver`) + `web/app.mjs` (`@forge/bridge` `invoke` auto-detection + zero-login judge sandbox).
- `src/context_engine.mjs`: Cycle-safe blocker DFS, PR bottleneck scoring, and Confluence drift telemetry.
- `src/burnout_balancer.mjs`: Gini coefficient and Shannon context-switch entropy with actionable transfer plans.
- `src/wcag_spec_auditor.mjs`: Automated WCAG 2.2 AA acceptance criteria scoring and patch generation.
- `web/index.html`: Zero-login Botanical Ledger judge sandbox with `window.LanguageModel` AI summary and JSON export.

## Verification

- `npm test` (`node --test tests/contextweave.test.mjs`): all unit tests pass with exit code 0.
- Clean-room hygiene and aesthetic checks verified at 100/100.
