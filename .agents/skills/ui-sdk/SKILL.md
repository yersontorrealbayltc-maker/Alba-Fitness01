---
name: "ui-sdk"
description: >
  Alba reusable UI SDK and component system standards built on
  src/design/tokens.ts and src/components/ui/* (Button, Card, BottomSheet,
  BottomNav, ListItem, ProgressRing, Skeleton, StatCard, CollapsibleSection).
scope: "both"
version: "1.0.0"
triggers:
  - "ui-sdk"
  - "componentes ui"
  - "design system"
  - "tokens"
  - "primitivas"
---

# UI SDK — Alba Design System & Component Primitives

## Single Source of Truth
- **Tokens**: `src/design/tokens.ts` (`ALBA_TOKENS`, `ALBA_CLASSES`) and CSS custom properties in `src/index.css`.
- **Primitives**: `src/components/ui/index.ts` (`Button`, `Card`, `BottomNav`, `BottomSheet`, `CollapsibleSection`, `ListItem`, `ProgressRing`, `Skeleton`, `StatCard`).
- **Motion & Chart Extensions**: `shared/skills/motionAndUiTokens.ts` (re-exported via `src/skills/index.ts`).

## Component Contracts
1. Prefer primitives from `src/components/ui` over ad-hoc button/card divs so spacing, border radii, focus states, and 48px touch heights stay consistent across Alba Fitness and Alba Social.
2. Keep controls single-line (`whitespace-nowrap shrink-0`) with `truncate` escape hatches for dynamic text.
3. Never nest bordered cards inside bordered cards; use `CollapsibleSection` or hairline dividers (`ALBA_CLASSES.hairlineDivider`).
4. Validate primitive contracts with `src/components/ui/designSystem.test.tsx`.
