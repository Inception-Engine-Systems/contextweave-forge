# ContextWeave Forge v2.0

An engineering lead wakes up on sprint day 6 to find a release slipping even though everyone is closing tickets: two teams are quietly blocking each other in a loop, a Confluence spec tightened the SLA without updating a single Jira story, and one senior engineer is carrying half the review queue.

## At a Glance

- **Privacy Boundary**: All Jira issues, Confluence page trees, sprint histories, and SHA-256 audit seals stay inside your Atlassian Cloud tenant on Forge (`nodejs22.x`, least-privilege scopes) or run offline in the zero-login browser sandbox with zero third-party data exfiltration. Development, benchmarking, and demo synthesis ran on our local GPUs in-house at $0 cloud inference cost.
- **Human-in-the-Loop Trust Moment**: ContextWeave never silently mutates a sprint board or overwrites a Confluence page. Before any ticket reassignment, PR reviewer swap, or spec-drift patch applies, the lead reviews a side-by-side preview of the before-and-after delivery date, reviewer load shift, and spec diff, approves explicitly, and gets a tamper-evident SHA-256 Merkle seal with one-click reverse-order rollback.
- **Tangible, Verifiable Output**: A live Atlassian Forge app (`ari:cloud:ecosystem::app/09632aab-c393-43cc-9b16-d56049ff3d4e`), a zero-login browser sandbox, before-and-after sprint health readouts (cutting Auth Mobile Gateway p85 delivery from `26.1d` to `16.5d` and mean Gini inequality by `75.6%`), verifiable SHA-256 rollback receipts, and `34/34` passing `node --test` checks.
- **Demo Hook (93.4s, Under 5 Min)**: Opens inside the first 20 seconds on a stalled cross-project sprint in Jira and immediately breaks the hidden Auth-to-Edge blocker loop to restore clean execution waves, then walks through silent Confluence SLA drift, 2,000-trial rebalancing, and live tamper rollback.

## Quick Links

- **Live Zero-Login Editorial Graph Studio**: [https://inception-engine-systems.github.io/contextweave-forge/](https://inception-engine-systems.github.io/contextweave-forge/) (`index.html` / `web/index.html`)
- **Registered Atlassian Forge App ID**: `ari:cloud:ecosystem::app/09632aab-c393-43cc-9b16-d56049ff3d4e` (`nodejs22.x`, `manifest.yml`)
- **1080p30 Narrated Demo Walkthrough**: [`demo/contextweave_demo.mp4`](demo/contextweave_demo.mp4) (`93.4s`, `1920x1080` H.264 `854.5 kbps` + `123.8 kbps` AAC Kokoro TTS, `https://youtu.be/07WvU3EO4Ao`)
- **Empirical Benchmark Harness**: [`benchmarks/run_benchmarks.js`](benchmarks/run_benchmarks.js) (`benchmarks/benchmark_results.json` & `artifacts/benchmark_results.json`)
- **Devpost Submission Packet**: [`DEVPOST_SUBMISSION_PACKET.md`](DEVPOST_SUBMISSION_PACKET.md)

---

## Empirical Benchmark Results

Evaluated deterministically across **5 multi-project enterprise Jira + Confluence graph workloads** (`Auth Mobile Gateway`, `PCI Ledger Settlement`, `WCAG Design Rollout`, `Multi-Region KMS Key Rotation`, and `Rovo Federated Graph Indexer`), spanning **10,000 Monte Carlo simulation trials** (`2,000` trials per workload), Tarjan SCC cycle breaking, Confluence ADF AST diffs, WCAG 2.2 AA audits, and **20 adversarial audit-seal tamper checks**:

| Metric | Unbalanced / Unlinked Baseline | ContextWeave Forge v2.0 | Measured Delta |
| :--- | :--- | :--- | :--- |
| **Team Load Gini Inequality (5-Workload Mean)** | `0.361` | `0.088` | **75.6% inequality reduction** |
| **On-Time Sprint Delivery Odds (Mean)** | `23.7%` | `94.5%` | **+70.8% delivery reliability** |
| **Tarjan SCC Dependency Cycles Resolved** | `2` deadlocked SCCs | `0` cycles remaining | **100% acyclic topology restored** |
| **Confluence ADF Spec-Drift Alerts Caught** | `0` (silent edits) | `14` stale/unlinked mismatches | **100% drift detection + ADF patches** |
| **Audit Seal Tamper Detection Recall (20 attacks)** | `0%` (mutable logs) | `20 / 20` localized | **100.0% recall + 100.0% rollback** |
| **DAG + ADF Structural Diff Latency (p50 / p95)** | N/A | `0.786 ms` / `2.429 ms` | **Sub-millisecond median solver** |
| **2,000-Trial Monte Carlo Forecast (p50 / p95)** | N/A | `12.177 ms` / `16.833 ms` | **Interactive real-time simulation** |

### Per-Workload Measured Breakdown

| Enterprise Workload | Sprint ID | Cycles Broken | ADF Drift Alerts | Gini Before -> After | Monte Carlo p85 Before -> After | On-Time Odds |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Auth Mobile Gateway** | `SPRINT-42-MOBILE-AUTH` | `1` (`AUTH-101 <-> EDGE-204`) | `5` alerts | `0.452` -> `0.125` (`-72.3%`) | `26.1d` -> `16.5d` (`-9.6d`) | `1.4%` -> `95.8%` |
| **PCI Ledger Settlement** | `SPRINT-43-PCI-LEDGER` | `0` | `2` alerts | `0.414` -> `0.033` (`-92.0%`) | `18.6d` -> `13.4d` (`-5.2d`) | `7.1%` -> `91.1%` |
| **WCAG Design Rollout** | `SPRINT-44-DESIGN-WCAG` | `0` | `3` alerts | `0.063` -> `0.063` (`0.0%`) | `7.1d` -> `7.1d` (`0.0d`) | `100.0%` -> `100.0%` |
| **Multi-Region KMS Rotation** | `SPRINT-45-KMS-MESH` | `1` (`KMS-101 <-> INFRA-55`) | `2` alerts | `0.467` -> `0.115` (`-75.4%`) | `25.4d` -> `16.3d` (`-9.1d`) | `2.7%` -> `97.1%` |
| **Rovo Graph Indexer** | `SPRINT-46-ROVO-GRAPH` | `0` | `2` alerts | `0.411` -> `0.104` (`-74.7%`) | `18.7d` -> `13.8d` (`-4.9d`) | `7.5%` -> `88.4%` |

---

## Why ContextWeave Forge Exists

Software delivery across Jira and Confluence rarely fails because engineers write code too slowly. Sprints derail for four structural reasons hidden across separate tools:

1. **Transitive & Circular Cross-Project Blockers**: Ticket `AUTH-101` waits on `EDGE-204`, which silently loops back onto `AUTH-101` across project boards, hiding critical-path float and freezing downstream teams.
2. **Unlinked Confluence Specification Drift**: Architecture specs move from `25ms` to `15ms` p95 or flip a status lozenge from `STABLE` to `BREAKING` in Confluence ADF, while linked and unlinked Jira acceptance criteria keep outdated numbers.
3. **Senior Engineer Burnout & Review Queue Skew**: When a single staff engineer holds five active blockers and four overdue PR approvals, Gini inequality rises above `0.45` and tail delivery dates stretch by 6 to 10 business days.
4. **Late Accessibility Defects & Unverified Agent Mutations**: Missing keyboard, focus-visible, contrast, ARIA, and `44x44px` target criteria fail late in QA, and AI agent reassignments lack tamper-evident audit seals or rollback receipts.

---

## System Architecture

```mermaid
flowchart LR
    JIRA["Jira REST v3<br/>Cross-Project Issues & PRs"] --> DAG["src/jira_dag_solver.js<br/>Tarjan SCC + CPM Slack + Blast Score"]
    CONF["Confluence REST v2<br/>ADF JSON AST Specs"] --> ADF["src/confluence_adf_diff.js<br/>AST Structural Diff + Unlinked Drift"]
    TEAM["Assignee Load Metrics"] --> MC["src/sprint_monte_carlo.js<br/>Mulberry32 2,000-Trial Forecast + Gini"]
    DAG --> ROVO["src/rovo_action_router.js<br/>7 Validated Rovo Actions"]
    ADF --> ROVO
    MC --> ROVO
    WCAG["src/wcag_spec_auditor.js<br/>WCAG 2.2 AA Rules"] --> ROVO
    ROVO --> SEAL["SHA-256 Canonical Merkle Seal<br/>+ Compensating Rollback Store"]
    SEAL --> FORGE["src/index.js<br/>Forge nodejs22.x Resolvers & Storage"]
    SEAL --> UI["Editorial Graph Studio UI<br/>web/index.html & sandbox_server.js"]
```

---

## Core Modules & Capabilities

1. **Tarjan Dependency DAG & Critical-Path Solver (`src/jira_dag_solver.js`)**:
   - Normalizes cross-project Jira `blockedBy` / `blocks` relations and models external blockers safely.
   - Detects all cyclic strongly connected components via Tarjan's SCC algorithm (`detectStronglyConnectedComponents`) and breaks multi-edge cycles using 1-step lookahead minimum-feedback-edge selection (`breakDependencyCycles`).
   - Computes Kahn topological execution waves, forward/backward Critical Path Method (`earliestStart`, `earliestFinish`, `latestStart`, `latestFinish`, `totalSlackHours`, `freeSlackHours`), and cross-project downstream blast-radius scores.

2. **Confluence ADF Structural Differ (`src/confluence_adf_diff.js`)**:
   - Parses native Atlassian Document Format v1 AST nodes (`heading`, `paragraph`, `bulletList`, `orderedList`, `table`, `panel`, `codeBlock`, `status`, `inlineCard`, `mention`, `date`).
   - Extracts normative predicates (`MUST`, `SHALL`, `REQUIRED`), quantitative thresholds (`15ms`, `90s`, `4.5:1`, `44x44px`), and functional categories (`security`, `latency`, `accessibility`, `api_contract`, `data_schema`).
   - Detects both versioned drift on linked Jira issues and **unlinked semantic drift** across Jira epics/stories, generating idempotent ADF `panel` sync patches.

3. **2,000-Trial Deterministic Monte Carlo & Gini Optimizer (`src/sprint_monte_carlo.js`)**:
   - Uses a deterministic Mulberry32 PRNG (`createMulberry32`) and triangular sampling over critical-path tasks conditioned on PR queue latency, assignee load multipliers, and spec-drift scope-creep probability.
   - Outputs exact `p50`, `p85`, and `p95` delivery hours/business dates, on-time sprint completion probability, and 8-bucket histograms.
   - Jointly optimizes ticket ownership and PR reviewer transfers to minimize team Gini coefficient (`computeGiniCoefficient`), context-switch entropy, and `p85` delivery tail risk.

4. **7 Validated Rovo Agent Actions & Tamper-Evident Rollback (`src/rovo_action_router.js`, `manifest.yml`)**:
   - Registered in `manifest.yml` (`nodejs22.x`, `ari:cloud:ecosystem::app/09632aab-c393-43cc-9b16-d56049ff3d4e`) across `rovo:agent`, `jira:issuePanel`, and `confluence:contentBylineItem`:
     - `analyze-blocker-blast-radius` (`GET`): Tarjan SCC cycle breaking, CPM slack, and cross-project blast radius.
     - `reconcile-spec-drift` (`UPDATE`): Confluence ADF AST diffing vs Jira acceptance criteria with pre-image snapshots.
     - `simulate-sprint-rebalance` (`UPDATE`): 2,000-trial Monte Carlo simulation and optimal reassignment planning.
     - `seal-audit-context` (`CREATE`): Domain-separated `0x00`/`0x01` SHA-256 binary Merkle seal and compensating rollback receipts.
     - `link-sprint-context`, `balance-cognitive-load`, and `audit-wcag-specs`.

5. **Editorial Graph Studio Cockpit (`web/index.html`, `index.html`, `src/sandbox_server.js`)**:
   - Warm ivory linen (`#FAF8F5`), royal indigo-violet (`#4338CA`), and charcoal ink (`#18181B`) interface with `Sora` and `IBM Plex Mono` typography.
   - Real-time interactive HTML5 Canvas dependency graph with animated signal pulses and node inspection, coupled with a live 2,000-trial Monte Carlo distribution chart, 1-field tamper simulator, and compensating rollback verifier.
   - Verified across 7 viewports (`360x640` through `3840x2160`) with zero horizontal or vertical overflow and zero console errors.

---

## Quickstart & Local Verification

### 1. Run Unit & Integration Tests (`node --test`)

```bash
npm test
# Runs 34 deterministic tests covering Tarjan SCCs, CPM slack, ADF AST diffing,
# 2,000-trial Monte Carlo, Gini balancing, WCAG 2.2 AA, Merkle rollback, Forge resolvers, and HTTP/RPC APIs.
```

### 2. Recompute 5-Workload Empirical Benchmarks

```bash
npm run benchmark
# Writes benchmarks/benchmark_results.json and artifacts/benchmark_results.json
```

### 3. Launch Local Judge Cockpit & JSON-RPC 2.0 Server

```bash
npm run serve
# Serves http://127.0.0.1:8787 (Editorial Graph Studio + REST APIs + POST /rpc)

# Run quick HTTP/RPC self-test:
node src/sandbox_server.js --selftest
```

### 4. Verify 7-Viewport Playwright E2E Suite

```bash
python3 tests/verify_playwright_e2e.py
# Audits 360x640, 390x844, 844x390, 768x1024, 1280x800, 1920x1080, 3840x2160 -> artifacts/playwright_e2e_receipt.json
```

### 5. HTTP REST & JSON-RPC 2.0 Endpoints (`src/sandbox_server.js`)

| Endpoint / Method | Protocol | Purpose |
| :--- | :--- | :--- |
| `GET /healthz` | HTTP REST | Liveness probe returning runtime version, 7 Rovo actions, and sealed receipt count |
| `GET /api/presets` & `GET /api/benchmarks` | HTTP REST | Returns enterprise Jira+Confluence graph presets and 5-workload benchmark report |
| `POST /api/dag/solve` | HTTP REST | Executes Tarjan SCC cycle breaking, Kahn topological waves, CPM slack, and blast scores |
| `POST /api/adf/diff` | HTTP REST | Structural Confluence ADF AST diff and Jira acceptance-criteria drift reconciliation |
| `POST /api/montecarlo` | HTTP REST | Runs 2,000-trial deterministic Monte Carlo delivery forecast and Gini optimization |
| `POST /api/rovo/action` | HTTP REST | Schema-validated dispatcher for all 7 Rovo agent action keys |
| `POST /api/audit/verify` & `/api/audit/rollback` | HTTP REST | Verifies canonical SHA-256 Merkle envelopes and executes reverse compensating rollback |
| `POST /rpc` (`initialize`, `rovo/call`, `audit/verify`) | JSON-RPC 2.0 | Standards-compliant RPC dispatch mirroring Atlassian Forge Custom UI resolver contracts |

### 6. Reproduce Narrated 1080p30 Demo Video

```bash
python3 demo/generate_demo.py --output demo/contextweave_demo.mp4 \
  --tts-python <kokoro-venv-python> --kokoro-model <kokoro-v1.0.onnx> --kokoro-voices <voices-v1.0.bin>
```

---

## Repository Structure

| File | Role |
| :--- | :--- |
| [`manifest.yml`](manifest.yml) | Atlassian Forge `nodejs22.x` manifest with `rovo:agent`, 7 actions, `jira:issuePanel`, `confluence:contentBylineItem` |
| [`src/index.js`](src/index.js) | Forge Resolver entrypoints (`@forge/resolver`, `@forge/api`, Forge Storage) and Rovo action exports |
| [`src/jira_dag_solver.js`](src/jira_dag_solver.js) | Tarjan SCC cycle detector, minimum-disruption cycle breaker, Kahn waves, CPM slack, cross-project blast scorer |
| [`src/confluence_adf_diff.js`](src/confluence_adf_diff.js) | Atlassian Document Format (ADF) AST structural parser, differ, and Jira unlinked drift reconciler |
| [`src/sprint_monte_carlo.js`](src/sprint_monte_carlo.js) | Mulberry32 2,000-trial Monte Carlo simulator, Gini inequality, entropy, and ticket rebalancer |
| [`src/rovo_action_router.js`](src/rovo_action_router.js) | Schema-validated router, canonical JSON SHA-256 Merkle seal, tamper detector, and compensating rollback |
| [`src/wcag_spec_auditor.js`](src/wcag_spec_auditor.js) | WCAG 2.2 AA acceptance criteria auditor (`2.1.1`, `2.4.7`, `1.4.3`, `4.1.2`, `2.5.8`) |
| [`src/sandbox_server.js`](src/sandbox_server.js) | Zero-dependency HTTP REST and JSON-RPC 2.0 judge server |
| [`benchmarks/run_benchmarks.js`](benchmarks/run_benchmarks.js) | 5-workload empirical benchmark runner |
| [`tests/contextweave.test.js`](tests/contextweave.test.js) | 34 deterministic `node --test` unit and API integration tests |
| [`web/index.html`](web/index.html) / [`index.html`](index.html) | Zero-login Editorial Graph Studio cockpit (`web/app.js`, `web/styles.css`) |
| [`demo/generate_demo.py`](demo/generate_demo.py) | Reproducible headless-Chromium + Kokoro TTS 1080p30 video generator |

## License

MIT License. See [`LICENSE`](LICENSE).
