# DESIGN.md - ContextWeave Forge Web Surface (`contextweave-forge`)

## 1. Overview & Purpose
- **Plan ID**: `DP-CONTEXTWEAVE-FORGE-WEB-v2`
- **Intent**: Atlassian Forge and Rovo dependency DAG solver, Confluence ADF AST differ, and 2,000-trial Monte Carlo sprint cockpit
- **Scroll & Stage Architecture**: `zero_scroll_paged` (Zero outer-viewport scrolling across 7 viewports from `360x640` to `3840x2160`).

## 2. Unique Brand Palette (Editorial Graph Studio)
- **Canvas Ground**: `#FAF8F5` (warm ivory linen)
- **Surface Paper**: `#FFFFFF` / `#F3EFE8` (warm vellum)
- **Charcoal Ink**: `#18181B`
- **Primary Accent**: `#4338CA` (royal indigo-violet)
- **Semantic Accents**: `#0F766E` (verified teal), `#B45309` (cycle/risk amber), `#B91C1C` (tamper crimson)

## 3. Typography Pairing
- **Display & UI Font**: `Sora`
- **Telemetry & Tabular Mono**: `IBM Plex Mono` (`font-variant-numeric: tabular-nums`)

## 4. Interactive Controls
- Scenario selector (`Auth Mobile Gateway`, `PCI Ledger Settlement`, `WCAG Design Rollout`)
- Primary solver trigger (`Run Graph & Rebalance`) + Cycle-break and Rebalance preview toggles
- 4 diagnostic tabs (`DAG & Cycles`, `ADF Spec Drift`, `Monte Carlo & Gini`, `WCAG & Audit Seal`)
- Interactive SHA-256 tamper simulator, restore seal, compensating rollback, slide-over Benchmarks drawer, and JSON proof export
