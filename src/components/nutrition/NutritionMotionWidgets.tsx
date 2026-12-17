import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Check, Droplets, Minus, Sparkles } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import albaMascotFront from '../../assets/images/alba_mascot_front.png';
import {
  acquireMascot3DCanvasLease,
  CONFETTI_DURATION_MS,
  hasCelebratedGoalToday,
  isLowMemoryDevice,
  isMascot3DCanvasLeaseOwner,
  markGoalCelebratedToday,
  MAX_CONFETTI_PARTICLES,
  releaseMascot3DCanvasLease,
  resolveNutritionMascotReaction,
  RING_FILL_DURATION_MS,
  subscribeMascot3DCanvasLease,
  triggerLightHaptic,
  type NutritionMilestoneBadge,
} from '../../utils/nutritionMotionEngine';
import { isLowCpuDevice } from '../../utils/webglContextGuard';
import { useLightModeSettings } from '../../utils/lightModePreference';

const AlbaMascot3D = lazy(() =>
  import('../AlbaMascot3D').then((m) => ({ default: m.AlbaMascot3D }))
);

// ---------- 1. Animated numeric counter hook (respects reduced motion) ----------

function useAnimatedNumber(
  targetValue: number,
  reducedMotion: boolean,
  durationMs = 450
): number {
  const [displayValue, setDisplayValue] = useState<number>(Math.round(targetValue));
  const prevTargetRef = useRef<number>(Math.round(targetValue));

  useEffect(() => {
    const end = Math.round(targetValue);
    if (reducedMotion || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      prevTargetRef.current = end;
      setDisplayValue(end);
      return;
    }

    const start = prevTargetRef.current;
    if (start === end) {
      setDisplayValue(end);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (end - start) * eased);
      setDisplayValue(current);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        prevTargetRef.current = end;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      prevTargetRef.current = end;
    };
  }, [targetValue, reducedMotion, durationMs]);

  return reducedMotion ? Math.round(targetValue) : displayValue;
}

// ---------- 2. Animated Calorie Ring + 3 Macro Rings + Remaining Calories ----------

interface MacroRingProps {
  label: string;
  current: number;
  target: number;
  unit: string;
  strokeColor: string;
  size: number;
  strokeWidth: number;
  mountedFilled: boolean;
  reducedMotion: boolean;
  testId: string;
  achievedToday?: boolean;
  achievedText?: string;
}

const SingleProgressRing: React.FC<MacroRingProps> = ({
  label,
  current,
  target,
  unit,
  strokeColor,
  size,
  strokeWidth,
  mountedFilled,
  reducedMotion,
  testId,
  achievedToday = false,
  achievedText,
}) => {
  const safeTarget = Math.max(1, target);
  const rawRatio = current / safeTarget;
  const clampedRatio = Math.max(0, Math.min(1, rawRatio));
  const exceeded = current > safeTarget;
  const effectiveRatio = reducedMotion || mountedFilled ? clampedRatio : 0;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - effectiveRatio);
  const finalStroke = exceeded ? '#D97706' : strokeColor;

  return (
    <div
      data-testid={testId}
      data-exceeded={exceeded ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="flex flex-col items-center text-center min-w-0"
    >
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--alba-ring-track)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={finalStroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={
              reducedMotion
                ? undefined
                : {
                    transition: `stroke-dashoffset ${RING_FILL_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1), stroke 260ms ease`,
                  }
            }
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
          <span
            className={`font-display font-mono-num font-extrabold leading-none ${
              size >= 100 ? 'text-lg' : 'text-xs sm:text-sm'
            } ${exceeded ? 'text-amber-600 dark:text-amber-400' : ALBA_CLASSES.textPrimary}`}
          >
            {Math.round(current)}
          </span>
          <span className={`text-xs font-mono-num leading-tight ${ALBA_CLASSES.textMuted}`}>
            /{Math.round(safeTarget)}
            {unit}
          </span>
        </div>
      </div>

      <span className={`mt-1.5 text-xs font-semibold ${ALBA_CLASSES.textPrimary}`}>
        {label}
      </span>
      {achievedToday && achievedText && (
        <span
          data-testid={`${testId}-achieved`}
          className="mt-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400"
        >
          {achievedText}
        </span>
      )}
    </div>
  );
};

export interface AnimatedMacroRingsProps {
  userId: string;
  dateKey: string;
  consumedCalories: number;
  targetCalories: number;
  consumedProteinG: number;
  targetProteinG: number;
  consumedCarbsG: number;
  targetCarbsG: number;
  consumedFatG: number;
  targetFatG: number;
  consumedFiberG: number;
  targetFiberG: number;
  reducedMotionOverride?: boolean;
}

export const AnimatedMacroRings: React.FC<AnimatedMacroRingsProps> = ({
  userId,
  dateKey,
  consumedCalories,
  targetCalories,
  consumedProteinG,
  targetProteinG,
  consumedCarbsG,
  targetCarbsG,
  consumedFatG,
  targetFatG,
  consumedFiberG,
  targetFiberG,
  reducedMotionOverride,
}) => {
  const reducedMotion = useReducedMotionPreference(reducedMotionOverride);
  const [mountedFilled, setMountedFilled] = useState<boolean>(reducedMotion);
  const [proteinFlashActive, setProteinFlashActive] = useState(false);
  const [fiberFlashActive, setFiberFlashActive] = useState(false);
  const [proteinToast, setProteinToast] = useState<string>('');
  const [fiberToast, setFiberToast] = useState<string>('');
  const prevCaloriesRef = useRef<number>(consumedCalories);

  useEffect(() => {
    if (reducedMotion) {
      setMountedFilled(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => setMountedFilled(true));
    return () => window.cancelAnimationFrame(raf);
  }, [reducedMotion]);

  // Trigger light haptic when calorie total changes after initial mount
  useEffect(() => {
    if (prevCaloriesRef.current !== consumedCalories) {
      prevCaloriesRef.current = consumedCalories;
      triggerLightHaptic(reducedMotion);
    }
  }, [consumedCalories, reducedMotion]);

  // Once-per-day protein goal flash & short message ("Proteína lograda")
  const proteinReached = targetProteinG > 0 && consumedProteinG >= targetProteinG;
  useEffect(() => {
    if (!proteinReached) return;
    if (!hasCelebratedGoalToday(userId, dateKey, 'protein')) {
      markGoalCelebratedToday(userId, dateKey, 'protein');
      setProteinToast('Proteína lograda');
      if (!reducedMotion) {
        setProteinFlashActive(true);
        triggerLightHaptic(reducedMotion);
        const timer = window.setTimeout(() => setProteinFlashActive(false), 950);
        return () => window.clearTimeout(timer);
      }
    }
  }, [proteinReached, userId, dateKey, reducedMotion]);

  // Once-per-day fiber goal flash & short message ("Fibra lograda")
  const fiberReached = targetFiberG > 0 && consumedFiberG >= targetFiberG;
  useEffect(() => {
    if (!fiberReached) return;
    if (!hasCelebratedGoalToday(userId, dateKey, 'fiber')) {
      markGoalCelebratedToday(userId, dateKey, 'fiber');
      setFiberToast('Fibra lograda');
      if (!reducedMotion) {
        setFiberFlashActive(true);
        triggerLightHaptic(reducedMotion);
        const timer = window.setTimeout(() => setFiberFlashActive(false), 950);
        return () => window.clearTimeout(timer);
      }
    }
  }, [fiberReached, userId, dateKey, reducedMotion]);

  const rawRemaining = Math.round(targetCalories - consumedCalories);
  const exceeded = rawRemaining < 0;
  const animatedRemainingAbs = useAnimatedNumber(Math.abs(rawRemaining), reducedMotion, 480);

  const proteinRatio = Math.min(1, Math.max(0, consumedProteinG / Math.max(1, targetProteinG)));
  const carbsRatio = Math.min(1, Math.max(0, consumedCarbsG / Math.max(1, targetCarbsG)));
  const fatRatio = Math.min(1, Math.max(0, consumedFatG / Math.max(1, targetFatG)));
  const fiberRatio = Math.min(1, Math.max(0, consumedFiberG / Math.max(1, targetFiberG)));

  return (
    <div
      data-testid="animated-macro-rings"
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="space-y-4"
    >
      {/* Remaining Calories Animated Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-4 py-3">
        <div className="min-w-0">
          <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
            {exceeded ? 'Sobre la meta diaria (tono flexible)' : 'Calorías restantes'}
          </p>
          <p
            data-testid="animated-remaining-calories"
            className={`font-display font-mono-num text-2xl font-extrabold leading-tight ${
              exceeded ? 'text-amber-600 dark:text-amber-400' : 'text-[#F04E23]'
            }`}
          >
            {exceeded ? `+${animatedRemainingAbs}` : animatedRemainingAbs}{' '}
            <span className="text-xs font-semibold text-[var(--alba-ink-muted)]">kcal</span>
          </p>
        </div>

        {(proteinToast || fiberToast) && (
          <div className="flex flex-wrap gap-1.5" role="status" aria-live="polite">
            {proteinToast && (
              <span
                data-testid="protein-goal-message"
                className="inline-flex items-center gap-1 rounded-[var(--alba-radius-sm)] bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                {proteinToast}
              </span>
            )}
            {fiberToast && (
              <span
                data-testid="fiber-goal-message"
                className="inline-flex items-center gap-1 rounded-[var(--alba-radius-sm)] bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                {fiberToast}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Calorie Ring + 3 Macro Rings */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-center justify-items-center py-1">
        <SingleProgressRing
          label="Calorías"
          current={consumedCalories}
          target={targetCalories}
          unit=""
          strokeColor="#F04E23"
          size={108}
          strokeWidth={10}
          mountedFilled={mountedFilled}
          reducedMotion={reducedMotion}
          testId="ring-calories"
        />
        <SingleProgressRing
          label="Proteína"
          current={consumedProteinG}
          target={targetProteinG}
          unit="g"
          strokeColor="#10B981"
          size={88}
          strokeWidth={8}
          mountedFilled={mountedFilled}
          reducedMotion={reducedMotion}
          testId="ring-protein"
          achievedToday={Boolean(proteinToast)}
          achievedText={proteinToast || undefined}
        />
        <SingleProgressRing
          label="Carbos"
          current={consumedCarbsG}
          target={targetCarbsG}
          unit="g"
          strokeColor="#F04E23"
          size={88}
          strokeWidth={8}
          mountedFilled={mountedFilled}
          reducedMotion={reducedMotion}
          testId="ring-carbs"
        />
        <SingleProgressRing
          label="Grasas"
          current={consumedFatG}
          target={targetFatG}
          unit="g"
          strokeColor="#0EA5E9"
          size={88}
          strokeWidth={8}
          mountedFilled={mountedFilled}
          reducedMotion={reducedMotion}
          testId="ring-fat"
        />
      </div>

      {/* Smooth scaleX Macro + Fiber Bars with Brief Flash on Goal */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        {[
          {
            id: 'protein',
            label: 'Proteína',
            ratio: proteinRatio,
            exceeded: consumedProteinG > targetProteinG,
            color: 'bg-emerald-500',
            flash: proteinFlashActive,
            text: `${Math.round(consumedProteinG)}/${Math.round(targetProteinG)} g`,
          },
          {
            id: 'carbs',
            label: 'Carbos',
            ratio: carbsRatio,
            exceeded: consumedCarbsG > targetCarbsG,
            color: 'bg-[#F04E23]',
            flash: false,
            text: `${Math.round(consumedCarbsG)}/${Math.round(targetCarbsG)} g`,
          },
          {
            id: 'fat',
            label: 'Grasas',
            ratio: fatRatio,
            exceeded: consumedFatG > targetFatG,
            color: 'bg-sky-500',
            flash: false,
            text: `${Math.round(consumedFatG)}/${Math.round(targetFatG)} g`,
          },
          {
            id: 'fiber',
            label: 'Fibra',
            ratio: fiberRatio,
            exceeded: false,
            color: 'bg-emerald-500',
            flash: fiberFlashActive,
            text: `${Math.round(consumedFiberG)}/${Math.round(targetFiberG)} g`,
          },
        ].map((bar) => (
          <div key={bar.id} className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 font-mono-num">
              <span className={ALBA_CLASSES.textMuted}>{bar.label}</span>
              <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>{bar.text}</span>
            </div>
            <div
              data-testid={`macro-bar-${bar.id}`}
              className="relative h-2 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden"
            >
              <div
                className={`h-full w-full origin-left rounded-full ${
                  bar.exceeded ? 'bg-amber-500' : bar.color
                } ${reducedMotion ? '' : 'transition-transform duration-500 ease-out'}`}
                style={{ transform: `scaleX(${bar.ratio})` }}
              />
              {bar.flash && !reducedMotion && (
                <div
                  aria-hidden="true"
                  data-testid={`macro-bar-flash-${bar.id}`}
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/75 to-transparent alba-goal-flash"
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------- 3. Animated Water Vessel with Gentle Wave & 1x/day Goal Celebration ----------

export interface AnimatedWaterVesselProps {
  userId: string;
  dateKey: string;
  loggedMl: number;
  targetMl: number;
  onUpdateWaterMl: (deltaMl: number) => void;
  reducedMotionOverride?: boolean;
}

export const AnimatedWaterVessel: React.FC<AnimatedWaterVesselProps> = ({
  userId,
  dateKey,
  loggedMl,
  targetMl,
  onUpdateWaterMl,
  reducedMotionOverride,
}) => {
  const reducedMotion = useReducedMotionPreference(reducedMotionOverride);
  const safeTarget = Math.max(1000, targetMl);
  const pct = Math.min(100, Math.max(0, Math.round((loggedMl / safeTarget) * 100)));
  const goalReached = loggedMl >= safeTarget;
  const [celebratingNow, setCelebratingNow] = useState(false);

  useEffect(() => {
    if (!goalReached) return;
    if (!hasCelebratedGoalToday(userId, dateKey, 'water')) {
      markGoalCelebratedToday(userId, dateKey, 'water');
      setCelebratingNow(true);
      triggerLightHaptic(reducedMotion);
      if (!reducedMotion) {
        const timer = window.setTimeout(() => setCelebratingNow(false), 2600);
        return () => window.clearTimeout(timer);
      }
    }
  }, [goalReached, userId, dateKey, reducedMotion]);

  // Translate liquid layer vertically via transform only (100% = empty, 0% = full)
  const fillTranslatePct = 100 - pct;

  return (
    <div
      data-testid="animated-water-vessel"
      data-goal-reached={goalReached ? 'true' : 'false'}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        {/* Glass / Bottle Vessel with Wave (transform-only animation) */}
        <div
          aria-hidden="true"
          className="relative w-12 h-16 shrink-0 rounded-b-2xl rounded-t-md border-2 border-sky-500/60 bg-[var(--alba-surface)] overflow-hidden"
        >
          <div
            data-testid="water-vessel-fill"
            className={`absolute inset-0 ${
              reducedMotion ? '' : 'transition-transform duration-500 ease-out'
            }`}
            style={{ transform: `translateY(${fillTranslatePct}%)` }}
          >
            {/* Wave crest */}
            <svg
              viewBox="0 0 120 14"
              preserveAspectRatio="none"
              className={`absolute -top-2.5 left-0 w-[200%] h-3 text-sky-400/90 ${
                reducedMotion || pct === 0 ? '' : 'alba-water-wave'
              }`}
            >
              <path
                d="M0,7 Q15,1 30,7 T60,7 T90,7 T120,7 L120,14 L0,14 Z"
                fill="currentColor"
              />
            </svg>
            <div className="w-full h-full bg-gradient-to-b from-sky-400/85 to-sky-600/90" />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xs font-mono-num font-extrabold text-[var(--alba-ink)] drop-shadow-xs">
              {pct}%
            </span>
          </div>
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400">
            <Droplets className="w-4 h-4 shrink-0" />
            <span>Hidratación de hoy</span>
          </div>
          <p className={`text-sm font-mono-num font-extrabold ${ALBA_CLASSES.textPrimary}`}>
            {(loggedMl / 1000).toFixed(2).replace(/\.00$/, '')} / {(safeTarget / 1000).toFixed(1)} L
          </p>
          {celebratingNow && (
            <p
              role="status"
              aria-live="polite"
              data-testid="water-goal-celebration"
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>¡Meta de agua lograda hoy!</span>
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic(reducedMotion);
            onUpdateWaterMl(-250);
          }}
          disabled={loggedMl <= 0}
          aria-label="Restar 250 ml de agua"
          className="min-h-[48px] min-w-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] inline-flex items-center justify-center disabled:opacity-40"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic(reducedMotion);
            onUpdateWaterMl(250);
          }}
          data-testid="water-add-250"
          className="min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] bg-sky-500/15 text-sky-700 dark:text-sky-300 text-xs font-mono-num font-bold hover:bg-sky-500/25"
        >
          +250 ml
        </button>
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic(reducedMotion);
            onUpdateWaterMl(500);
          }}
          data-testid="water-add-500"
          className="min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] bg-sky-600 text-white text-xs font-mono-num font-bold hover:bg-sky-700"
        >
          +500 ml
        </button>
      </div>
    </div>
  );
};

// ---------- 4. Lightweight Confetti Badge (<= 40 particles, 1.2s) ----------

const CONFETTI_COLORS = ['#F04E23', '#10B981', '#F59E0B', '#0EA5E9', '#A855F7'] as const;

const CONFETTI_SPECS = Array.from({ length: Math.min(32, MAX_CONFETTI_PARTICLES) }, (_, idx) => {
  const angle = (idx / 32) * Math.PI * 2;
  const radius = 38 + (idx % 5) * 14;
  return {
    id: idx,
    cx: `${Math.round(Math.cos(angle) * radius)}px`,
    cy: `${Math.round(Math.sin(angle) * radius + 24)}px`,
    cr: `${(idx % 2 === 0 ? 1 : -1) * (120 + (idx % 4) * 55)}deg`,
    color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
    leftPct: 12 + ((idx * 19) % 76),
  };
});

export interface LightConfettiBadgeProps {
  badge: NutritionMilestoneBadge | null;
  onDismiss: () => void;
  reducedMotionOverride?: boolean;
}

export const LightConfettiBadge: React.FC<LightConfettiBadgeProps> = ({
  badge,
  onDismiss,
  reducedMotionOverride,
}) => {
  const reducedMotion = useReducedMotionPreference(reducedMotionOverride);
  const { effectiveLightMode } = useLightModeSettings();
  const disableParticles = reducedMotion || effectiveLightMode;
  const [particlesVisible, setParticlesVisible] = useState(!disableParticles);

  useEffect(() => {
    if (!badge) return;
    if (disableParticles) {
      setParticlesVisible(false);
      return;
    }
    setParticlesVisible(true);
    const timer = window.setTimeout(() => {
      setParticlesVisible(false);
    }, CONFETTI_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [badge, disableParticles]);

  if (!badge) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="nutrition-milestone-badge"
      data-badge-key={badge.key}
      className="relative overflow-hidden rounded-[var(--alba-radius-md)] border border-amber-500/40 bg-amber-500/10 p-4 flex items-center justify-between gap-3"
    >
      {/* Lightweight confetti burst (32 particles <= 40, 1.2s, transform + opacity only) */}
      {particlesVisible && !disableParticles && (
        <div
          aria-hidden="true"
          data-testid="nutrition-confetti-layer"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {CONFETTI_SPECS.map((p) => (
            <span
              key={p.id}
              data-testid="confetti-particle"
              className="alba-confetti-particle absolute top-3 w-2 h-2 rounded-xs"
              style={
                {
                  left: `${p.leftPct}%`,
                  backgroundColor: p.color,
                  '--cx': p.cx,
                  '--cy': p.cy,
                  '--cr': p.cr,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      <div className="relative z-10 flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
          <Award className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className={`text-sm font-extrabold ${ALBA_CLASSES.textPrimary}`}>
            {badge.title}
          </p>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>{badge.subtitle}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        className="relative z-10 min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 shrink-0"
      >
        Entendido
      </button>
    </div>
  );
};

// ---------- 5. Alba Mascot Companion (Single 3D Canvas Lease + Low-Memory Fallback) ----------

export interface NutritionMascotCompanionProps {
  ownerId: string;
  isAnalyzing?: boolean;
  reachedProtein?: boolean;
  reachedFiber?: boolean;
  reachedWater?: boolean;
  hasLoggedToday?: boolean;
  gentleScore?: number;
  allow3D?: boolean;
  compact?: boolean;
  reducedMotionOverride?: boolean;
}

export const NutritionMascotCompanion: React.FC<NutritionMascotCompanionProps> = ({
  ownerId,
  isAnalyzing = false,
  reachedProtein = false,
  reachedFiber = false,
  reachedWater = false,
  hasLoggedToday = false,
  gentleScore = 0,
  allow3D = true,
  compact = false,
  reducedMotionOverride,
}) => {
  const reducedMotion = useReducedMotionPreference(reducedMotionOverride);
  const { mascot3DEnabled, mascot3DOverride } = useLightModeSettings();
  const lowMemory = useMemo(() => isLowMemoryDevice() || isLowCpuDevice(), []);
  const wants3D =
    allow3D &&
    (mascot3DOverride === 'on'
      ? !reducedMotionOverride
      : mascot3DEnabled && !lowMemory && !reducedMotion);

  const [ownsLease, setOwnsLease] = useState<boolean>(false);

  useEffect(() => {
    if (!wants3D) {
      releaseMascot3DCanvasLease(ownerId);
      setOwnsLease(false);
      return;
    }

    acquireMascot3DCanvasLease(ownerId);
    setOwnsLease(isMascot3DCanvasLeaseOwner(ownerId));

    const unsubscribe = subscribeMascot3DCanvasLease(() => {
      setOwnsLease(isMascot3DCanvasLeaseOwner(ownerId));
    });

    return () => {
      unsubscribe();
      releaseMascot3DCanvasLease(ownerId);
    };
  }, [ownerId, wants3D]);

  const reaction = resolveNutritionMascotReaction({
    isAnalyzing,
    reachedProtein,
    reachedFiber,
    reachedWater,
    hasLoggedToday,
    gentleScore,
  });

  const render3D = wants3D && ownsLease;

  return (
    <div
      data-testid={`nutrition-mascot-${ownerId}`}
      data-mood={reaction.mood}
      data-render-mode={render3D ? '3d' : '2d-lite'}
      className={`flex items-center gap-3 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div
        className={`relative shrink-0 rounded-[var(--alba-radius-sm)] overflow-hidden border border-[var(--alba-hairline)] bg-[var(--alba-surface)] flex items-center justify-center ${
          compact ? 'w-14 h-14' : 'w-16 h-16'
        }`}
      >
        {render3D ? (
          <Suspense
            fallback={
              <img
                src={albaMascotFront}
                alt="Mascota Alba"
                className="w-full h-full object-contain p-1"
              />
            }
          >
            <AlbaMascot3D
              pose={reaction.mood}
              compact
              interactive={false}
              className="w-full h-full"
              ariaLabel={`Mascota Alba en estado ${reaction.mood}`}
            />
          </Suspense>
        ) : (
          <img
            src={albaMascotFront}
            alt="Mascota Alba"
            className={`w-full h-full object-contain p-1 ${
              !reducedMotion && reaction.mood === 'cheering'
                ? 'transition-transform duration-300 scale-105'
                : ''
            }`}
          />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-xs font-extrabold text-[#F04E23]">{reaction.title}</p>
        <p className={`text-xs leading-snug ${ALBA_CLASSES.textSecondary}`}>
          {reaction.caption}
        </p>
      </div>
    </div>
  );
};
