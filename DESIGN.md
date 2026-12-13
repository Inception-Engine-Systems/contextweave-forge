# DESIGN.md - ContextWeave Forge (`contextweave-forge`)

## 1. Overview & Purpose
- **Plan ID**: `DP-CONTEXTWEAVE-FORGE-v2`
- **Intent**: Atlassian Forge and Rovo dependency DAG solver, Confluence ADF AST differ, and 2,000-trial Monte Carlo sprint cockpit
- **Scroll & Stage Architecture**: `zero_scroll_paged` (Zero horizontal or outer-viewport scrolling across 7 viewports from `360x640` to `3840x2160`).

## 2. Unique Brand Palette (Editorial Graph Studio)
- **Canvas Ground**: `#FAF8F5` (warm ivory linen)
- **Surface Paper**: `#FFFFFF` / `#F3EFE8` (warm vellum)
- **Charcoal Ink**: `#18181B`
- **Primary Accent**: `#4338CA` (royal indigo-violet)
- **Semantic Accents**: `#0F766E` (verified teal), `#B45309` (cycle/risk amber), `#B91C1C` (tamper crimson)

## 3. Typography Pairing
- **Display & UI Font**: `Sora`
- **Telemetry & Tabular Mono**: `IBM Plex Mono` (`font-variant-numeric: tabular-nums`)

## 4. Screen-Space & Ergonomics Budgets
- **7 Verified Viewports**: `360x640`, `390x844`, `844x390`, `768x1024`, `1280x800`, `1920x1080`, `3840x2160`.
- **Touch Targets**: All interactive buttons and tabs enforce `min-height: 44px; min-width: 44px`.
- **Motion & Transitions**: Compositor-only (`transform`, `opacity`, `background-color`, `border-color`) `<= 200ms` with `prefers-reduced-motion` support and live animated HTML5 Canvas DAG + Monte Carlo CDF visuals.
