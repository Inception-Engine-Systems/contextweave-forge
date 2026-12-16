# SOTA Deconstruction: Atlassian Codegeist 2026 - ContextWeave Forge

## 1. Competition Profile
- **Deadline**: 2026-12-22 · **Prize (tracked)**: $120,000 (Devpost packet cites a $170,000 total pool)
- **Format**: Devpost judged build (Forge/Rovo app, live sandbox, demo video, repo). No numeric leaderboard; judged on working installability, use of Atlassian context, technical depth, design and clarity.

## 2. Why Typical Entries Stall
1. **Chat-wrapper Rovo agents** summarize tickets but compute nothing verifiable; judges cannot distinguish them.
2. **Cross-project dependency cycles** are ignored, so sprint forecasts are fiction.
3. **Spec drift** between Confluence pages and Jira acceptance criteria is detected by keyword match, not structure.
4. **Agent actions are unauditable**: no tamper evidence, no rollback.

## 3. Our Deconstruction (what is implemented, see `src/`)
| Gap | Mechanism | File |
|---|---|---|
| Cycles | Tarjan SCC + minimum-disruption edge break (1-step lookahead) + CPM slack | `src/jira_dag_solver.js` |
| Spec drift | Confluence ADF AST diff reconciled against Jira AC | `src/confluence_adf_diff.js` |
| Forecast realism | 2,000-trial Monte Carlo sprint simulation, P85 dates | `src/sprint_monte_carlo.js` |
| Burnout | Gini rebalance of assignments | `src/burnout_balancer.js` |
| Accessibility | WCAG 2.2 AA checks on acceptance criteria | `src/wcag_spec_auditor.js` |
| Trust | SHA-256 Merkle sealed context + compensating rollback receipts, 7 Rovo actions | `src/rovo_action_router.js` |

## 4. Empirical Evidence (reproducible)
Run `python3 run_depth_experiment.py --json`. It executes the real `node --test` suite, recomputes aggregates from per-workload rows in `benchmarks/benchmark_results.json`, cross-checks them against the file's summary and `artifacts/playwright_e2e_receipt.json`, and writes `artifacts/depth_eval_receipt.json`. The receipt is a verification of existing artifacts, not a competitive score.

## 5. Residual Risks
- Benchmarks use the bundled enterprise scenarios, not customer data.
- Judge install link/signature and Devpost fields must be re-verified before submission.
