---
name: "frontend-design"
description: >
  Visual design constitution for Alba Fitness and Alba Social: domain-native
  athletic precision, 60-30-10 color balance (#F04E23 reserved for primary CTAs
  and key metrics), zero-pill static metadata discipline, Outfit + Plus Jakarta
  Sans + JetBrains Mono typography, tabular figures, and dual light/dark parity.
scope: "both"
version: "1.0.0"
triggers:
  - "frontend"
  - "diseno"
  - "design"
  - "layout"
  - "interfaz"
  - "estetica"
  - "visual"
---

# Frontend Design — Alba Fitness & Alba Social Visual Constitution

## Order of Priority
1. **Function**: Every button, tab, filter, and modal control must execute real logic — zero dead stubs.
2. **Legibility & Contrast**: WCAG AA contrast (>= 4.5:1 text, >= 3:1 large text), visible `focus-visible` outlines, light and dark surface pairing via `var(--alba-*)`.
3. **Spatial Hierarchy**: Single-level card elevation, outer container padding >= inner child gap, whitespace and hairline dividers instead of cards-inside-cards.
4. **Restraint & Zero-Pill Metadata**: Render static metadata (muscle groups, dates, read times, counts) as crisp unboxed text separated by `·`. Reserve rounded segmented buttons strictly for interactive filters/tabs.
5. **Typography**:
   - Display: `Outfit` (`font-display`), balanced headlines (`text-wrap: balance`).
   - Body: `Plus Jakarta Sans`, minimum `12px` (`text-xs`), never sub-12px micro-text.
   - Data & Metrics: `JetBrains Mono` / `tabular-nums` (`font-mono-num`) for all sets, weights, macros, streaks, and KPIs.
6. **Color Discipline (60-30-10)**:
   - 60% neutral canvas (`--alba-canvas`)
   - 30% structural surfaces (`--alba-surface`, `--alba-surface-subtle`, `--alba-hairline`)
   - 10% brand accent `#F04E23` concentrated strictly on primary actions and active state markers.
   - Never convey error/warning/success by color alone; pair with clear text or functional icons.
