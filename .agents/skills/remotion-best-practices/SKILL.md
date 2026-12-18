---
name: "remotion-best-practices"
description: >
  Deterministic frame-based video, reel, story, and workout-recap composition
  standards for Alba Fitness and Alba Social: frame interpolation, spring
  physics by frame, safe 9:16 / 1:1 / 16:9 margins, measured typography scrims,
  and zero-flicker asset loading.
scope: "both"
version: "1.0.0"
triggers:
  - "remotion"
  - "video"
  - "reel"
  - "story"
  - "resumen"
  - "recap"
  - "composicion"
---

# Remotion Best Practices — Workout Recaps, Stories & Reels

Runtime helpers: `ALBA_REEL_COMPOSITIONS`, `interpolateFrame()`, and `computeRecapSceneTimeline()` in `shared/skills/motionAndUiTokens.ts` (re-exported via `src/skills/index.ts`).

## Deterministic Composition Principles
1. **Pure Frame-Driven State**: Express every visual property (opacity, translation, progress bar, counter) as a deterministic function of `(frame, fps)` using clamped interpolation (`extrapolateLeft: 'clamp'`, `extrapolateRight: 'clamp'`) — never rely on `setInterval` or unseeded `Math.random()`.
2. **Standard Alba Aspect Ratios & Safe Zones**:
   - **Stories / Reels (`9:16`, `1080x1920`, `30fps`)**: Keep interactive captions/metrics inside vertical safe margins (top `>= 14%`, bottom `>= 18%`, sides `>= 6%`) so top status bars and bottom reaction controls never occlude text.
   - **Feed Card Recap (`1:1`, `1080x1080`, `30fps`)**: Balanced hero metric + 3-stat strip.
   - **Landscape Showcase (`16:9`, `1920x1080`, `30fps`)**: Wide training analytics or coach tutorial overlay.
3. **Scene Sequencing & Pacing**: Structure workout/PR recaps into crisp 3-beat timelines (Intro Hook `0–1.5s` → Core Metric / PR Proof `1.5–4.5s` → Streak / CTA Outro `4.5–6.0s`).
4. **Legible Overlays**: Apply measured gradient scrims (`from-black/80 via-black/40 to-transparent`) behind white typography over gym photography or video frames.
5. **Preloaded Assets**: Ensure fonts (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`) and media URLs are resolved before frame export or preview playback to prevent layout flicker.
