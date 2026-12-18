---
name: "chart-animation"
description: >
  Data visualization and chart animation standards for Alba Fitness analytics
  (Recharts & custom SVG progress charts): smooth 60fps entry curves,
  prefers-reduced-motion instant renders, tabular numeric tooltips, and clear
  RP volume / strength / attendance series contrast.
scope: "alba-fitness"
version: "1.0.0"
triggers:
  - "chart"
  - "grafica"
  - "grafico"
  - "recharts"
  - "analytics"
  - "progreso"
  - "chart-animation"
---

# Chart Animation — Alba Fitness Data Visualization Motion

Runtime helpers: `ALBA_CHART_ANIMATION` and `getChartAnimationProps(reducedMotion)` in `shared/skills/motionAndUiTokens.ts` (re-exported via `src/skills/index.ts`).

## Chart Motion Standards
1. **Intentional Duration**: Initial line/bar/area chart reveal runs `420–550ms` with smooth deceleration (`ease-out`), never sluggish multi-second sweeps.
2. **Reduced Motion Compliance**: When `prefers-reduced-motion: reduce` is active, disable animated sweep (`isAnimationActive: false`, `animationDuration: 0`) so metrics appear instantaneously.
3. **Interactive Hover & Scrubbing**: Tooltip transitions settle within `<= 140ms`, using `tabular-nums` alignment and explicit units (`kg`, `kcal`, `series`, `min`).
4. **Viewport Stability**: Always constrain Recharts containers with explicit height (`h-52` / `min-h-[200px]`) so charts never collapse or jump during responsive resizes.
5. **Target Components**: `ProfileAnalyticsChart.tsx`, `WeeklyAttendanceChart.tsx`, `WeeklyTrainingLoadBarCard.tsx`, `TrainingDistributionDonutCard.tsx`, `ExerciseStrengthCurveCard.tsx`, and `ProgressMuscleVolumeMapCard.tsx`.
