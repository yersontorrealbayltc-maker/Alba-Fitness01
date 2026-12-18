---
name: "web-design-guidelines"
description: >
  Web interface and UX audit guidelines for Alba Fitness and Alba Social:
  accessibility, keyboard navigation, 44-48px mobile touch targets, 100dvh
  viewport stability, safe-area insets, light/dark token parity, and
  prefers-reduced-motion compliance.
scope: "both"
version: "1.0.0"
triggers:
  - "web design"
  - "guidelines"
  - "accesibilidad"
  - "a11y"
  - "responsive"
  - "ux"
  - "auditoria ui"
---

# Web Design Guidelines — Alba Fitness & Alba Social

## Audit Checklist
1. **Touch Targets & Thumb Ergonomics**:
   - Interactive controls >= `44px` (`min-h-[48px]` for primary Alba buttons and modal headers).
   - Keep mobile aggregate fixed/sticky navigation + headers <= 15% of viewport height.
   - Full-screen drawers and modals use `100dvh` with `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`.
2. **Semantic Accessibility**:
   - Real `<button type="button">` for actions, `<a href>` for navigation, `role="dialog"` + `aria-modal="true"` on modals, `role="alert"` on errors, and `aria-label` on icon-only controls.
   - Preserve keyboard focus rings (`focus-visible`) and Escape key dismissal on modals/sheets.
3. **Dual-Theme Integrity**:
   - Use Tailwind v4 `@custom-variant dark` and CSS variables (`--alba-canvas`, `--alba-surface`, `--alba-ink`, `--alba-hairline`). Never hardcode raw dark-only hex colors on light surfaces.
4. **Resilient Media & States**:
   - Provide loading skeletons, empty states with clear recovery CTAs, and actionable error alerts.
   - Every `<img>` sets descriptive `alt`, `decoding="async"`, and safe fallback styling.
5. **Reduced Motion**:
   - Honor `prefers-reduced-motion: reduce` across all CSS transitions, `motion/react` animations, and chart renders (`shared/skills/motionAndUiTokens.ts`, re-exported via `src/skills/index.ts`).
