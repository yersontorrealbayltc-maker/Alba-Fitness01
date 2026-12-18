/**
 * Runtime tokens & deterministic helpers implementing:
 * - frontend-design
 * - web-design-guidelines
 * - ui-sdk
 * - chart-animation
 * - motion-design
 * - animation-principles
 * - remotion-best-practices
 */

export const ALBA_MOTION_CURVES = {
  /** Smooth athletic settling curve (cubic-bezier(0.16, 1, 0.3, 1)) */
  settle: [0.16, 1, 0.3, 1] as const,
  /** Fast exit for dismissals and drawers */
  exit: [0.4, 0, 1, 1] as const,
  /** Strict linear curve reserved for timers and deterministic media playheads */
  linear: [0, 0, 1, 1] as const,
} as const;

export const ALBA_MOTION_DURATIONS_MS = {
  /** Tactile press compression (<= 100ms) */
  press: 90,
  /** Micro-interactions: hover, active tab, like feedback (<= 200ms budget) */
  micro: 150,
  /** Modals, sheets, and toast settling (<= 200ms routine budget) */
  panel: 190,
  /** Data chart reveal (420-550ms) */
  chartReveal: 460,
  /** Per-item list stagger cap (max total <= 240ms) */
  staggerStep: 35,
  staggerCap: 240,
} as const;

export const ALBA_SPRING_PRESETS = {
  sheet: { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.9 },
  tactile: { type: 'spring' as const, stiffness: 460, damping: 30, mass: 0.7 },
  milestone: { type: 'spring' as const, stiffness: 280, damping: 22, mass: 0.95 },
} as const;

/** Strictly GPU compositor-only properties (never layout geometry). */
export const COMPOSITOR_SAFE_PROPERTIES = ['transform', 'opacity', 'filter'] as const;

export const ALBA_UI_AUDIT_CONSTANTS = {
  minTouchTargetPx: 44,
  primaryButtonMinHeightPx: 48,
  minReadableFontPx: 12,
  maxMobileStickyViewportPct: 15,
  wcagAaNormalTextContrast: 4.5,
  wcagAaLargeTextContrast: 3.0,
  routineFeedbackBudgetMs: 200,
} as const;

export function resolveMotionTransition(
  kind: 'press' | 'micro' | 'panel',
  reducedMotion: boolean
): { duration: number; ease: readonly [number, number, number, number] } {
  if (reducedMotion) {
    return { duration: 0.01, ease: ALBA_MOTION_CURVES.linear };
  }
  return {
    duration: ALBA_MOTION_DURATIONS_MS[kind] / 1000,
    ease: ALBA_MOTION_CURVES.settle,
  };
}

export const ALBA_CHART_ANIMATION = {
  durationMs: ALBA_MOTION_DURATIONS_MS.chartReveal,
  easing: 'ease-out' as const,
  tooltipTransitionMs: 120,
} as const;

/**
 * Recharts-compatible animation props honoring `prefers-reduced-motion`.
 */
export function getChartAnimationProps(reducedMotion: boolean): {
  isAnimationActive: boolean;
  animationDuration: number;
  animationEasing: 'ease-out';
} {
  if (reducedMotion) {
    return {
      isAnimationActive: false,
      animationDuration: 0,
      animationEasing: 'ease-out',
    };
  }
  return {
    isAnimationActive: true,
    animationDuration: ALBA_CHART_ANIMATION.durationMs,
    animationEasing: ALBA_CHART_ANIMATION.easing,
  };
}

export interface ReelCompositionSpec {
  id: 'story_reel_9_16' | 'feed_recap_1_1' | 'landscape_16_9';
  width: number;
  height: number;
  fps: number;
  aspectRatio: '9:16' | '1:1' | '16:9';
  safeMarginPct: {
    top: number;
    bottom: number;
    horizontal: number;
  };
}

/**
 * Standard Alba Social & Fitness deterministic video/recap compositions (Remotion best practices).
 */
export const ALBA_REEL_COMPOSITIONS: Readonly<Record<ReelCompositionSpec['id'], ReelCompositionSpec>> = {
  story_reel_9_16: {
    id: 'story_reel_9_16',
    width: 1080,
    height: 1920,
    fps: 30,
    aspectRatio: '9:16',
    safeMarginPct: { top: 14, bottom: 18, horizontal: 6 },
  },
  feed_recap_1_1: {
    id: 'feed_recap_1_1',
    width: 1080,
    height: 1080,
    fps: 30,
    aspectRatio: '1:1',
    safeMarginPct: { top: 8, bottom: 10, horizontal: 8 },
  },
  landscape_16_9: {
    id: 'landscape_16_9',
    width: 1920,
    height: 1080,
    fps: 30,
    aspectRatio: '16:9',
    safeMarginPct: { top: 8, bottom: 10, horizontal: 7 },
  },
};

/**
 * Pure, deterministic Remotion-style frame interpolation (default clamped).
 */
export function interpolateFrame(
  frame: number,
  inputRange: readonly [number, number],
  outputRange: readonly [number, number],
  options?: { clamp?: boolean }
): number {
  const [inStart, inEnd] = inputRange;
  const [outStart, outEnd] = outputRange;
  const span = inEnd - inStart;
  if (span === 0) return outEnd;
  let progress = (frame - inStart) / span;
  if (options?.clamp !== false) {
    progress = Math.max(0, Math.min(1, progress));
  }
  return outStart + progress * (outEnd - outStart);
}

export interface RecapSceneBeat {
  id: 'intro_hook' | 'metric_proof' | 'streak_outro';
  fromFrame: number;
  durationInFrames: number;
}

/**
 * Generates a deterministic 3-beat workout/social recap timeline at a fixed FPS.
 */
export function computeRecapSceneTimeline(
  fps: number = 30,
  totalSeconds: number = 6
): { fps: number; durationInFrames: number; beats: RecapSceneBeat[] } {
  const safeFps = Math.max(24, Math.min(60, Math.round(fps)));
  const totalFrames = Math.max(safeFps * 3, Math.round(safeFps * totalSeconds));
  const introFrames = Math.round(totalFrames * 0.25);
  const metricFrames = Math.round(totalFrames * 0.5);
  const outroFrames = Math.max(1, totalFrames - introFrames - metricFrames);

  return {
    fps: safeFps,
    durationInFrames: totalFrames,
    beats: [
      { id: 'intro_hook', fromFrame: 0, durationInFrames: introFrames },
      { id: 'metric_proof', fromFrame: introFrames, durationInFrames: metricFrames },
      { id: 'streak_outro', fromFrame: introFrames + metricFrames, durationInFrames: outroFrames },
    ],
  };
}
