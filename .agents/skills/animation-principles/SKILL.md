---
name: "animation-principles"
description: >
  Adapts classic animation principles (timing, easing, anticipation,
  follow-through, staging, secondary action, restraint) to interactive product
  feedback across Alba Fitness workout tracking and Alba Social interactions.
scope: "both"
version: "1.0.0"
triggers:
  - "animation"
  - "animacion"
  - "principios"
  - "easing"
  - "timing"
  - "animation-principles"
---

# Animation Principles — Product UI Craft for Alba Fitness & Alba Social

## Adapted Principles for Product Interfaces
1. **Timing & Spacing (Easing)**: Fast acceleration out of rest, smooth deceleration into settling (`[0.16, 1, 0.3, 1]`). Avoid linear easing for UI panels; reserve linear strictly for continuous progress timers and audio/video playheads.
2. **Anticipation & Tactile Response**: Subtle press compression (`active:scale-[0.98]`, `90ms`) signals physical responsiveness on mobile touch targets before triggering sheets or set-completion feedback.
3. **Staging (Focal Guidance)**: Dim background overlays softly (`bg-black/50 backdrop-blur-sm`) so modals, PR celebrations, and story viewers direct attention cleanly to one focal anchor.
4. **Follow-Through & Overlapping Action**: When celebrating a workout streak or PR (`StreakCelebrationModal.tsx`), settle the primary number first (`0–180ms`), followed by secondary details (`+60ms`), never noisy confetti floods on routine taps.
5. **Restraint Over Exaggeration**: Athletic software feels crisp and decisive; reserve expressive spring overshoot strictly for milestone celebrations (new PR, streak unlock, Elite pass activation).
6. **Direct Cancelability**: Every transition must be interruptible if the user switches tabs, swipes a story, or dismisses a drawer mid-flight.
