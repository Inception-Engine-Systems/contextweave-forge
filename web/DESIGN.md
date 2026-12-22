# DESIGN.md - ContextWeave (`contextweave-forge`)

## 1. Overview & Brand Purpose
ContextWeave is a human-first Sprint Unblocker and Spec-Sync workspace for engineering leads using Atlassian Jira, Confluence, and Rovo. Synthesized jointly via Google Stitch (`projects/9304650716123058118`, Design System `assets/d6189d0f99fb4044befc121abcdc4cc3`) and ATELIER Studio (`.pen v2.26` on `:5460`), it lets any engineering manager or judge understand why a sprint is stalled and preview the one-click fix in under 3 seconds without login or academic algorithm jargon.

## 2. Color Palette & Functional Tints
- Workspace Recess (`--cw-bg`): `#F4F7FC`
- Elevated Card Surface (`--cw-surface`): `#FFFFFF`
- Subtle Tonal Container (`--cw-surface-low`): `#EEF3FB`
- Primary Ink (`--cw-ink`): `#0D1C2E`
- Secondary Ink (`--cw-muted`): `#475569`
- Structural Hairline (`--cw-border`): `#DCE3F0`
- Atlassian Rovo Cobalt (`--cw-primary`): `#0052CC` (hover `#003D9B`, soft `#DAE2FF`)
- Unblocked Emerald (`--cw-emerald`): `#047857` (soft `#D1FAE5`)
- Spec-Drift Amber (`--cw-amber`): `#B45309` (soft `#FEF3C7`)
- Critical Blocker Coral (`--cw-danger`): `#B91C1C` (soft `#FEE2E2`)

## 3. Typography (Display, Body & Telemetry)
- Headings & UI Controls: `Plus Jakarta Sans` (Weights 600, 700; tracking `-0.025em`)
- Body Copy: `Inter` (Weights 400, 500, 600; line-height 1.45)
- Ticket Keys, Story Points & Receipts: `JetBrains Mono` (`tabular-nums`)

## 4. Layout & Grid Schema
- Desktop (`>= 960px`): Zero-outer-scroll `100dvh` workspace with top command bar, 4-card executive KPI strip, and `62% / 38%` split between the Sprint Blocker Map (3-column Execution Wave Board + Flow Graph toggle + Delivery Timeline) and the 4-Tab Action Inspector.
- Mobile & Compact (`< 960px`): Segmented view switcher (`Blocker Map` vs `Inspector & Actions`) eliminating dual-column collisions across `360x640`, `390x844`, `844x390` landscape, and `768x1024`.
- Harmonic Fibonacci Spacing: `4px`, `8px`, `13px`, `21px`, `34px`, `55px`.

## 5. Elevation & Shadows
- Cards: `1px solid #DCE3F0` with ambient key/fill shadow `0 1px 2px rgba(13, 28, 46, 0.04), 0 6px 18px -10px rgba(13, 28, 46, 0.07)`.

## 6. Shapes & Border Radii
- Workspace Panels: `12px`; Cards: `10px`; Controls: `8px` (`min-height: 44px; min-width: 44px`); Chips: `999px`.

## 7. Motion Curves & Springs
- Spring Curve: `cubic-bezier(0.16, 1, 0.3, 1)` (`180ms` compositor-only transitions) + interactive Flow Graph canvas.

## 8. Brand Voice & Copy Guidelines
- Plain engineering outcomes first ("Sprint Blocker Map", "Wave 1: Start Today", "Circular blocker broken", "Spec Changes", "Team Workload", "Safety & Undo").

## 9. Component Taxonomy
- `TopCommandBar`, `ExecutiveKpiStrip`, `ExecutionWaveBoard`, `DependencyFlowCanvas`, `DeliveryTimelineBanner`, `InspectorPanel`, `BenchmarksDrawer`.
