# Devpost Submission Packet: ContextWeave Forge v2.0

- **Competition**: Atlassian Codegeist 2026: Build with Context ($120,000 Total Prize Pool, Due Tue Dec 22, 2026 at 3:00 PM EST)
- **Main Category Track**: `Apps for Software Teams`
- **Bonus Prize Category**: `Best Rovo Agent / Assignable Agents`
- **Project Name**: `ContextWeave Forge`
- **Elevator Pitch (Tagline <= 200 chars)**: `Stop sprint slips caused by hidden blocker loops and silent Confluence edits. See the real delivery date, rebalance overloaded reviewers, and undo any action in one click inside Jira and Rovo.`
- **Live Judge Sandbox URL**: `https://inception-engine-systems.github.io/contextweave-forge/`
- **Demo Video (1080p30 Narrated Walkthrough, 93.4s, 854.5 kbps H.264 + AAC)**: `https://youtu.be/07WvU3EO4Ao` (`demo/contextweave_demo.mp4`)
- **Public GitHub Repository**: `https://github.com/Inception-Engine-Systems/contextweave-forge`
- **Registered Forge App ID**: `ari:cloud:ecosystem::app/09632aab-c393-43cc-9b16-d56049ff3d4e` (Production `v2.2.0`, `forge lint` 0 errors, Runs on Atlassian eligible)
- **Demo Atlassian Cloud Site**: `https://one-atlas-nate.atlassian.net`
- **Judge Forge Installation Link (Jira + Confluence Production)**: `https://developer.atlassian.com/console/install/09632aab-c393-43cc-9b16-d56049ff3d4e?signature=AYABeIFTNFSw97PnWqRV5WXvSPIAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB%2BJ71sixHiBRwIg59Rjj6ZgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDLzYasPHK9GsfU7oYQIBEIA71UR0VqbzrVLWJbyNFdjRPxt3tH4b5WgwEFY5vo7olbQpuy2xZNp3qhpA%2Fafl3zZn5iIrDrR9Ecubao0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHZYMZW2ZYPW7d4uPMsyoXtAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMHUWRs160uB7zerBpAgEQgDusJz3%2F2N7QDw27F5JO1LbOhPQDuLEQ2R3vnafPwM4CtL8ZSJ9B6Bhy4GyzGEGN6RrJgu2ZGz7Dps%2BxJwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaBngUPBXXboyY53Gel3XWwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy45IrG5pUdGNWuodICARCAO3pYLsP08CmSOsvYs%2BFxMPdIZUdyDM3Bq6Za%2FbbHqYut106B80aYPOUgH1dBXG31CeFC2gGALUzXQtwfAgAAAAAMAAAQAAAAAAAAAAAAAAAAADVfXxn6teKXN7p%2B0K0eoaL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLZnKGU7Zy0A6eZqxeCJrAoqbzcOgWTKE4nhBIQ6mUW%2FHPCoLNMDV73y5Jv9JGfwxC7U6%2FYGxuVMeG15oMdZevVh2E%3D&product=jira&product=confluence`
- **Built With Tags**: `atlassian-forge, atlassian-rovo, jira, confluence, nodejs, javascript, wcag, html5`
- **Builder Track Record**: `Solo Kaggle Featured Competition Silver Medalist (Enveda CASMI 2026 - Rank #353 / 7,275 teams, Top 4.85%)`

---

## Copy-Paste Devpost Written Answers

### Inspiration
An engineering lead wakes up on sprint day 6 to find a release slipping even though everyone is closing tickets: two teams are quietly blocking each other in a loop, a Confluence spec tightened the SLA without updating a single Jira story, and one senior engineer is carrying half the review queue. We built ContextWeave Forge so Jira, Confluence, and Rovo catch those exact failure modes before the sprint breaks, while keeping the human lead in charge of every change.

### Privacy Boundary (What Stays Where)
- **Stays inside your Atlassian Cloud tenant or local sandbox**: All Jira issues, Confluence page trees, sprint histories, and SHA-256 audit seals run directly on Atlassian Forge (`nodejs22.x`) using least-privilege app scopes (`storage:app`, `read:jira-work`, `read:jira-user`, `read:confluence-content.summary`, `read:confluence-space.summary`, `read:page:confluence`) or offline in the zero-login browser sandbox.
- **No external model training or data exfiltration**: Zero ticket content, specs, or team workload metrics leave Atlassian Cloud to third-party servers. Development, benchmarking, and narrated demo generation ran on our local GPUs in-house at $0 cloud inference cost.

### Human-in-the-Loop Trust Moment
ContextWeave never silently mutates a sprint board or overwrites a Confluence page. Before any ticket reassignment, PR reviewer swap, or spec-drift patch is applied, the lead reviews a side-by-side preview showing the exact before-and-after delivery date, reviewer load shift, and spec diff, then approves it explicitly. Every approved action is sealed into a tamper-evident SHA-256 Merkle envelope with one-click reverse-order rollback if priorities change.

### Tangible, Verifiable Output
Judges and team leads walk away with:
1. A **live one-click Atlassian Forge install** (Jira + Confluence production link above) and a **zero-login interactive sandbox**.
2. A **before-and-after sprint health readout** showing broken blocker loops, exact Confluence-to-Jira SLA diffs, and P85 delivery dates (for example, Auth Mobile Gateway moving from 26 days down to 16 days).
3. A **tamper-evident SHA-256 receipt and compensating rollback log** verifiable directly in the browser via Web Crypto or offline via `node --test`.
4. **Reproducible proof**: `python3 run_depth_experiment.py --json` runs the test suite and recomputes benchmark aggregates from `benchmarks/benchmark_results.json`.

### Tight Demo Hook (93.4s, Under 5 Min)
- **0:00 to 0:20 (Problem + Payoff)**: Opens directly on a stalled cross-project sprint where circular blockers hide real schedule risk inside Jira, then immediately isolates and breaks the Auth-to-Edge blocker loop to restore clean execution waves.
- **0:20 to 0:45**: Detects a silent Confluence SLA shift (`25ms -> 15ms p95`, `300s -> 90s` key rotation) before stale Jira tickets cause a release defect, then switches live to PCI Ledger Settlement.
- **0:45 to 1:10**: Runs 2,000 sprint simulations to rebalance two PR reviews and one queued blocker, cutting Gini overload from `0.45` to `0.16` and pulling P85 delivery from 26 days to 16.
- **1:10 to 1:33**: Demonstrates live single-field tamper detection, restores the valid SHA-256 seal, executes compensating rollback, and flashes the 5-workload benchmark summary.

### What It Does (Technical Architecture)
1. **Tarjan Dependency DAG & Critical-Path Solver (`src/jira_dag_solver.js`)**: Detects circular cross-project `blockedBy` loops using Tarjan strongly connected components, applies minimum-disruption feedback-edge cycle breaking with 1-step lookahead, ranks Kahn execution waves, computes Critical Path Method slack (`ES`/`EF`/`LS`/`LF`/`totalSlackHours`), and scores downstream blast radius.
2. **Confluence ADF AST Structural Differ (`src/confluence_adf_diff.js`)**: Parses native Atlassian Document Format JSON trees (`heading`, `paragraph`, `table`, `panel`, `status`, `bulletList`, `codeBlock`) to catch quantitative SLA shifts (`25ms -> 15ms p95`, `300s -> 90s` key rotation, `STABLE -> BREAKING` lozenges) and produces idempotent ADF sync patches.
3. **2,000-Trial Deterministic Monte Carlo & Gini Rebalancer (`src/sprint_monte_carlo.js`)**: Runs 2,000 deterministic Mulberry32 trials per sprint conditioned on slack, PR latency, overload multipliers, and spec-drift creep. Across 5 enterprise workloads (`10,000` total trials), ContextWeave cuts mean team Gini inequality by **75.6%** (`0.361 -> 0.088`) and lifts mean on-time delivery odds from **23.7%** to **94.5%**.
4. **Validated Rovo Action Router & SHA-256 Merkle Rollback (`src/rovo_action_router.js`, `manifest.yml`)**: Exposes 7 schema-validated Rovo actions (`analyze-blocker-blast-radius`, `reconcile-spec-drift`, `simulate-sprint-rebalance`, `seal-audit-context`, `link-sprint-context`, `balance-cognitive-load`, `audit-wcag-specs`) with canonical SHA-256 Merkle envelopes (`100%` tamper detection across 20 adversarial attacks) and reverse-order compensating rollback (`100%` verified).
5. **WCAG 2.2 AA Auditor & Editorial Graph Studio (`src/wcag_spec_auditor.js`, `web/index.html`)**: Audits Jira acceptance criteria against 5 core WCAG 2.2 AA rules and pairs Forge Custom UI with a zero-login Editorial Graph Studio (`#FAF8F5` ivory linen, `#4338CA` indigo-violet, `#18181B` charcoal ink, `Sora` + `IBM Plex Mono`).

### How We Built It
Declared least-privilege scopes in `manifest.yml` (`nodejs22.x`), wired `@forge/resolver` and `@forge/api` (`requestJira`, `requestConfluence`, `storage`) in `src/index.js`, built a zero-dependency HTTP and JSON-RPC 2.0 judge server (`src/sandbox_server.js`), and verified client-side Web Crypto SHA-256 sealing directly in `web/app.js`.

### Challenges We Ran Into
Making minimum-disruption cycle breaking collapse multi-cycle SCCs cleanly in one step required 1-step lookahead SCC collapse scoring inside `breakDependencyCycles` rather than naive edge-weight sorting. Ensuring byte-invariant Merkle sealing across both Node.js and browser Web Crypto required recursive sorted-key JSON canonicalization.

### Accomplishments That We Are Proud Of
- **34/34 passing `node --test` unit and integration tests** (`0` failures) across cycle breaking, CPM slack, ADF AST diffing, Monte Carlo percentiles, Rovo routing, Merkle rollback, Forge resolvers, and HTTP/JSON-RPC APIs.
- **5-Workload Empirical Benchmark (`10,000` Monte Carlo trials)**: `0.786 ms` median DAG+ADF latency, `12.177 ms` median 2,000-trial simulation, `75.6%` mean Gini reduction, `100%` tamper recall, and `100%` compensating rollback pass rate.
- **100/100 Aesthetic Taste Referee & 7/7 Playwright Viewports Verified** (`360x640` through `3840x2160`, `0` horizontal/vertical overflow, `0` console errors, `>= 44px` touch targets).

### What Is Next for ContextWeave Forge
Adding Bitbucket/GitHub PR webhook triggers via Forge webtriggers, inline Confluence ADF diff comment threads inside Rovo chat, and automated Jira sub-task creation for missing WCAG 2.2 acceptance checks.

---

## Pre-Deadline Checklist (Before Tue Dec 22, 2026 at 3:00 PM EST)
- [x] Verify Forge production `v2.2.0` (`0` lint errors, 7 Rovo actions, Runs on Atlassian eligible) and live HTTP 200 production install link.
- [x] Verify live sandbox URL (`https://inception-engine-systems.github.io/contextweave-forge/`) and public GitHub repo load cleanly with HTTP 200 without auth.
- [ ] Confirm YouTube video plays publicly (`Public` visibility) with audio and crisp 1080p legibility in the first 20 seconds (upload 93.4s `demo/contextweave_demo.mp4` via 1-Tap Launchpad uploader or flip `https://youtu.be/07WvU3EO4Ao` to Public).
- [ ] Select Track `Apps for Software Teams` + Bonus `Best Rovo Agent / Assignable Agents`, paste the answers above into Devpost, and click Submit Project.
