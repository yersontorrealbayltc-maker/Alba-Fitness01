---
name: "motion-design"
description: >
  Motion design system for Alba Fitness and Alba Social built on motion/react:
  compositor-only GPU animations (transform, opacity), <=200ms routine UI
  feedback, spring physics for sheets and cards, and strict reduced-motion
  accessibility fallbacks.
scope: "both"
version: "1.0.0"
triggers:
  - "motion"
  - "transiciones"
  - "spring"
  - "microinteraccion"
  - "framer"
  - "motion-design"
---

# Motion Design — Alba Fitness & Alba Social Choreography

Runtime tokens: `ALBA_MOTION_CURVES`, `ALBA_MOTION_DURATIONS_MS`, `ALBA_SPRING_PRESETS`, and `resolveMotionTransition()` in `shared/skills/motionAndUiTokens.ts` (re-exported via `src/skills/index.ts`).

## Motion Budgets & Rules
1. **Routine Feedback <= 200ms**: Button taps, tab indicator slides, likes, and toggle feedback complete within `120–180ms` using `cubic-bezier(0.16, 1, 0.3, 1)`.
2. **Compositor-Only Properties**: Animate strictly `transform`, `opacity`, and `filter` (never `height`, `width`, `top`, `left`, or `margin` during interactions).
3. **Spatial Continuity**:
   - Bottom sheets enter from bottom with snappy damped spring (`stiffness: 360, damping: 32`).
   - Modals enter with subtle scale (`0.97 -> 1`) + opacity fade (`180ms`), never dramatic bouncing.
   - Staggered feed/list reveals cap total stagger at `<= 240ms` (`35ms` per item max) so primary content is immediately usable.
4. **Zero-Latency Content**: Never block primary metrics, forms, or buttons behind scroll-reveal delays.
5. **Reduced Motion**: Collapse spatial translation to instant opacity fade (`duration: 0.01`) whenever reduced motion is enabled.
