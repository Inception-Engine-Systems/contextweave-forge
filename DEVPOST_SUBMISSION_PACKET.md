# Devpost Submission Packet: ContextWeave Forge v2.0

- **Competition**: Atlassian Codegeist 2026: Build with Context ($170,000 Prize Pool)
- **Project Name**: `ContextWeave Forge`
- **Elevator Pitch (Tagline <= 200 chars)**: `Atlassian Forge & Rovo graph studio: Tarjan cycle breaking, Confluence ADF AST spec diffs, 2,000-trial Monte Carlo sprint forecasts, Gini burnout balance, and SHA-256 Merkle rollback.`
- **Live Judge Sandbox URL**: `https://inception-engine-systems.github.io/contextweave-forge/`
- **Demo Video (1080p30 Narrated Walkthrough, 93.4s, 854.5 kbps H.264 + AAC)**: `https://youtu.be/07WvU3EO4Ao` (`demo/contextweave_demo.mp4`)
- **Public GitHub Repository**: `https://github.com/Inception-Engine-Systems/contextweave-forge`
- **Registered Forge App ID**: `ari:cloud:ecosystem::app/09632aab-c393-43cc-9b16-d56049ff3d4e`
- **Demo Atlassian Cloud Site**: `https://one-atlas-nate.atlassian.net`
- **Judge Forge Installation Link (Jira + Confluence Production)**: `https://developer.atlassian.com/console/install/09632aab-c393-43cc-9b16-d56049ff3d4e?signature=AYABeIFTNFSw97PnWqRV5WXvSPIAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB%2BJ71sixHiBRwIg59Rjj6ZgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDLzYasPHK9GsfU7oYQIBEIA71UR0VqbzrVLWJbyNFdjRPxt3tH4b5WgwEFY5vo7olbQpuy2xZNp3qhpA%2Fafl3zZn5iIrDrR9Ecubao0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHZYMZW2ZYPW7d4uPMsyoXtAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMHUWRs160uB7zerBpAgEQgDusJz3%2F2N7QDw27F5JO1LbOhPQDuLEQ2R3vnafPwM4CtL8ZSJ9B6Bhy4GyzGEGN6RrJgu2ZGz7Dps%2BxJwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaBngUPBXXboyY53Gel3XWwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy45IrG5pUdGNWuodICARCAO3pYLsP08CmSOsvYs%2BFxMPdIZUdyDM3Bq6Za%2FbbHqYut106B80aYPOUgH1dBXG31CeFC2gGALUzXQtwfAgAAAAAMAAAQAAAAAAAAAAAAAAAAADVfXxn6teKXN7p%2B0K0eoaL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLZnKGU7Zy0A6eZqxeCJrAoqbzcOgWTKE4nhBIQ6mUW%2FHPCoLNMDV73y5Jv9JGfwxC7U6%2FYGxuVMeG15oMdZevVh2E%3D&product=jira&product=confluence`
- **Built With Tags**: `atlassian-forge, atlassian-rovo, jira, confluence, nodejs, javascript, wcag, html5`
- **Builder Track Record**: `Solo Kaggle Featured Competition Silver Medalist (Enveda CASMI 2026 - Rank #353 / 7,275 teams, Top 4.85%)`

---

## Copy-Paste Devpost Written Answers

### Inspiration
Engineering teams across Jira and Confluence rarely miss sprint commitments because individuals code too slowly. Delivery slips because circular cross-project `blockedBy` dependencies conceal true critical-path float, Confluence architecture documents change SLAs without updating Jira acceptance criteria, senior engineers silently absorb disproportionate PR review queues until burnout hits, and accessibility requirements are caught too late in QA. We built ContextWeave Forge v2.0 to unify dependency graph mathematics, structural ADF document diffing, Monte Carlo delivery simulation, and tamper-evident audit seals directly inside Jira, Confluence, and Rovo.

### What It Does
1. **Tarjan Dependency DAG & Critical-Path Solver (`src/jira_dag_solver.js`)**: Runs Tarjan's strongly connected components algorithm to detect circular cross-project blocker loops, applies minimum-disruption feedback-edge cycle breaking, ranks Kahn execution waves, computes forward/backward Critical Path Method (`ES`/`EF`/`LS`/`LF`/`totalSlackHours`), and scores cross-project downstream blast radius.
2. **Confluence ADF AST Structural Differ (`src/confluence_adf_diff.js`)**: Parses native Atlassian Document Format JSON trees (`heading`, `paragraph`, `table`, `panel`, `status`, `bulletList`, `codeBlock`) to detect quantitative SLA shifts (e.g., `25ms -> 15ms p95`, `300s -> 90s` key rotation, `STABLE -> BREAKING` lozenges) and flags unlinked Jira semantic mismatches with idempotent ADF sync patches.
3. **2,000-Trial Deterministic Monte Carlo & Gini Rebalancer (`src/sprint_monte_carlo.js`)**: Executes 2,000 deterministic Mulberry32 simulation trials per sprint conditioned on critical-path slack, PR latency, cognitive overload multipliers, and spec-drift scope creep, jointly optimizing ticket and PR reviewer reassignments. Across 5 enterprise workloads (`10,000` total trials), ContextWeave cuts mean team Gini inequality by **75.6%** (`0.361 -> 0.088`) and lifts mean on-time delivery odds from **23.7%** to **94.5%**.
4. **Validated Rovo Action Router & SHA-256 Merkle Rollback (`src/rovo_action_router.js`, `manifest.yml`)**: Exposes 7 schema-validated Rovo actions (`analyze-blocker-blast-radius`, `reconcile-spec-drift`, `simulate-sprint-rebalance`, `seal-audit-context`, `link-sprint-context`, `balance-cognitive-load`, `audit-wcag-specs`) backed by canonical SHA-256 Merkle envelopes (`100%` tamper detection across 20 adversarial attacks) and reverse-order compensating rollback receipts (`100%` rollback verified).
5. **WCAG 2.2 AA Auditor & Editorial Graph Studio (`src/wcag_spec_auditor.js`, `web/index.html`)**: Audits Jira acceptance criteria against 5 core WCAG 2.2 AA rules and pairs Forge Custom UI with a zero-login Editorial Graph Studio cockpit (`#FAF8F5` ivory linen, `#4338CA` indigo-violet, `#18181B` charcoal ink, `Sora` + `IBM Plex Mono`) featuring live HTML5 Canvas dependency graphs and 2,000-trial Monte Carlo distribution charts.

### How We Built It
We declared least-privilege scopes (`storage:app`, `read:jira-work`, `read:jira-user`, `read:confluence-content.summary`, `read:confluence-space.summary`, `read:page:confluence`) in `manifest.yml` (`nodejs22.x`), wired `@forge/resolver` and `@forge/api` (`requestJira`, `requestConfluence`, `storage`) in `src/index.js`, built a zero-dependency HTTP & JSON-RPC 2.0 judge server (`src/sandbox_server.js`), and verified client-side Web Crypto SHA-256 sealing directly in `web/app.js`.

### Challenges We Ran Into
Making minimum-disruption cycle breaking eliminate multi-cycle SCCs cleanly in one step required 1-step lookahead SCC collapse scoring inside `breakDependencyCycles` rather than naive edge-weight sorting alone, and ensuring deterministic byte-invariant Merkle sealing required recursive sorted-key JSON canonicalization across both Node.js and browser Web Crypto.

### Accomplishments That We Are Proud Of
- **34/34 passing `node --test` unit and integration tests** (`0` failures) across Tarjan cycle breaking, CPM slack, ADF AST diffing, Monte Carlo percentiles, Rovo routing, Merkle rollback, Forge resolvers, and HTTP/JSON-RPC APIs.
- **5-Workload Empirical Benchmark (`10,000` Monte Carlo trials)**: `0.786 ms` median DAG+ADF latency, `12.177 ms` median 2,000-trial simulation, `75.6%` mean Gini reduction, `100%` tamper recall, and `100%` compensating rollback pass rate.
- **100/100 Aesthetic Taste Referee & 7/7 Playwright Viewports Verified** (`360x640` through `3840x2160`, `0` horizontal/vertical overflow, `0` console errors, `>= 44px` touch targets).

### What Is Next for ContextWeave Forge
Adding Bitbucket/GitHub PR webhook triggers via Forge webtriggers, inline Confluence ADF diff comment threads inside Rovo chat, and automated Jira sub-task creation for missing WCAG 2.2 acceptance checks.
