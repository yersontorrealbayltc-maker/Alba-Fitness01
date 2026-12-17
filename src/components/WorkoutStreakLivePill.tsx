import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Flame, Sparkles, Timer, X } from 'lucide-react';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import {
  reconcileRestCountdownFromWallClock,
  tryVibrateIfVisible,
  type ActiveWorkoutBackgroundSummary,
} from '../utils/activeWorkoutSessionStorage';

export interface WorkoutFinishLivePillPayload {
  id: string;
  routineTitle: string;
  elapsedMinutes: number;
  streakDays: number;
}

interface WorkoutStreakLivePillProps {
  payload: WorkoutFinishLivePillPayload | null;
  onDismiss: () => void;
  onInspectStreak?: () => void;
  autoHideMs?: number;
  /** Resumen de sesión activa en segundo plano para mostrar píldora compacta de descanso fuera de Entrenamiento. */
  restSummary?: ActiveWorkoutBackgroundSummary | null;
  /** Al tocar la píldora de descanso, vuelve directamente a la sesión activa. */
  onResumeSession?: () => void;
}

function formatRestClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * Notificación tipo Live Pill reutilizable:
 * 1) Al finalizar un entrenamiento: felicita al atleta con duración real y racha actualizada.
 * 2) Durante un descanso activo fuera de Entrenamiento: píldora compacta con ejercicio actual y
 *    cuenta regresiva mm:ss sincronizada por reloj real (visibilitychange), que al terminar cambia
 *    a "Listo: siguiente serie" con vibración breve solo cuando la pantalla está visible.
 */
export const WorkoutStreakLivePill: React.FC<WorkoutStreakLivePillProps> = ({
  payload,
  onDismiss,
  onInspectStreak,
  autoHideMs = 7500,
  restSummary = null,
  onResumeSession,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const vibratedForFinishedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!payload) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, autoHideMs);
    return () => window.clearTimeout(timer);
  }, [payload, autoHideMs, onDismiss]);

  // Recalcular el descanso usando reloj de pared en visibilitychange/focus y tick ligero solo mientras corre
  const hasRunningRest = Boolean(
    !payload &&
      restSummary &&
      !restSummary.isPaused &&
      (restSummary.restEndAtMs !== null || restSummary.restSecondsLeft > 0)
  );

  useEffect(() => {
    if (!restSummary || payload) return;
    const syncNow = () => setNowMs(Date.now());
    syncNow();

    const onVisibilityChange = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncNow();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', syncNow);
      window.addEventListener('pageshow', syncNow);
    }

    const intervalId = hasRunningRest ? window.setInterval(syncNow, 500) : null;
    return () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', syncNow);
        window.removeEventListener('pageshow', syncNow);
      }
    };
  }, [restSummary, payload, hasRunningRest]);

  const reconciledRest = restSummary
    ? reconcileRestCountdownFromWallClock(restSummary, nowMs)
    : null;
  const effectiveRest =
    reconciledRest && !reconciledRest.expired ? reconciledRest.summary : null;

  const isRestFinished = Boolean(
    effectiveRest && effectiveRest.restSecondsLeft <= 0 && effectiveRest.restFinishedAtMs !== null
  );
  const showRestPill = Boolean(
    !payload &&
      effectiveRest &&
      (effectiveRest.restSecondsLeft > 0 || isRestFinished)
  );

  useEffect(() => {
    if (!showRestPill || !isRestFinished || !effectiveRest?.restFinishedAtMs) return;
    if (vibratedForFinishedAtRef.current === effectiveRest.restFinishedAtMs) return;
    if (tryVibrateIfVisible(180)) {
      vibratedForFinishedAtRef.current = effectiveRest.restFinishedAtMs;
    }
  }, [showRestPill, isRestFinished, effectiveRest?.restFinishedAtMs, nowMs]);

  return (
    <AnimatePresence>
      {payload ? (
        <motion.div
          key={payload.id}
          role="status"
          aria-live="polite"
          data-testid="workout-streak-live-pill"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -18, scale: 0.92 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.94 }}
          transition={
            reducedMotion
              ? { duration: 0.08 }
              : { type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }
          }
          className="fixed top-[62px] lg:top-4 left-1/2 -translate-x-1/2 lg:left-[calc(50%+128px)] z-50 w-[min(94vw,460px)] pointer-events-auto"
        >
          <div className="relative overflow-hidden rounded-full bg-[var(--alba-surface)]/95 backdrop-blur-xl border border-[#F04E23]/55 shadow-[0_14px_34px_-12px_rgba(240,78,35,0.35)] px-3 py-2 flex items-center gap-3 text-[var(--alba-ink)]">
            {/* Streak Anchor Orb */}
            <button
              type="button"
              onClick={() => {
                onInspectStreak?.();
                onDismiss();
              }}
              aria-label={`Racha actual de ${payload.streakDays} días`}
              className="relative shrink-0 min-h-[44px] px-3 rounded-full bg-[#F04E23] text-white flex items-center gap-1.5 shadow-[0_0_20px_rgba(240,78,35,0.5)] hover:bg-[#DC4118] transition-colors"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full border border-[#FFB08A]/70 ${
                  reducedMotion ? '' : 'animate-ping opacity-35'
                }`}
              />
              <Flame className="relative z-10 w-4 h-4 fill-current" />
              <span
                data-testid="live-pill-streak-count"
                className="relative z-10 font-mono-num text-xs font-extrabold leading-none"
              >
                {payload.streakDays}d
              </span>
            </button>

            {/* Congratulatory Copy */}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold tracking-tight text-[var(--alba-ink)] flex items-center gap-1.5 truncate">
                <Sparkles className="w-3.5 h-3.5 text-[#F04E23] shrink-0" />
                <span className="truncate">¡Felicidades! Sesión completada</span>
              </p>
              <p className="text-xs text-[var(--alba-ink-muted)] truncate">
                {payload.routineTitle}
                {payload.elapsedMinutes > 0 ? ` · ${payload.elapsedMinutes} min` : ''} · Racha viva
              </p>
            </div>

            {/* Dismiss */}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar notificación de entrenamiento completado"
              className="shrink-0 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] hover:bg-[var(--alba-surface-subtle)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Subtle auto-hide progress rim */}
            {!reducedMotion && (
              <motion.span
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: autoHideMs / 1000, ease: 'linear' }}
                className="pointer-events-none absolute bottom-0 left-5 right-5 h-[2px] origin-left bg-gradient-to-r from-[#F04E23] via-[#FF855D] to-amber-300"
              />
            )}
          </div>
        </motion.div>
      ) : showRestPill && effectiveRest ? (
        <motion.div
          key={`rest-pill-${effectiveRest.routineId}`}
          role="status"
          aria-live="polite"
          data-testid="workout-rest-live-pill"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -14, scale: 0.95 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96 }}
          transition={
            reducedMotion
              ? { duration: 0.08 }
              : { type: 'spring', stiffness: 420, damping: 32, mass: 0.75 }
          }
          className="fixed top-[62px] lg:top-4 left-1/2 -translate-x-1/2 lg:left-[calc(50%+128px)] z-50 w-[min(94vw,420px)] pointer-events-auto"
        >
          <button
            type="button"
            onClick={() => onResumeSession?.()}
            aria-label={
              isRestFinished
                ? `Listo: siguiente serie de ${effectiveRest.currentExerciseName || effectiveRest.routineTitle}. Volver a la sesión activa`
                : `Descanso activo ${formatRestClock(effectiveRest.restSecondsLeft)} en ${effectiveRest.currentExerciseName || effectiveRest.routineTitle}. Volver a la sesión activa`
            }
            className={`w-full min-h-[48px] rounded-full px-3 py-2 flex items-center justify-between gap-2.5 text-left border shadow-lg transition-colors ${
              isRestFinished
                ? 'bg-[var(--alba-surface)] border-emerald-500/65 text-[var(--alba-ink)] shadow-emerald-500/15'
                : 'bg-[var(--alba-surface)]/95 border-[#F04E23]/55 text-[var(--alba-ink)] shadow-[#F04E23]/15'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span
                className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white ${
                  isRestFinished ? 'bg-emerald-600' : 'bg-[#F04E23]'
                }`}
              >
                {isRestFinished ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Timer className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  data-testid="rest-pill-status-label"
                  className={`text-xs font-extrabold tracking-tight truncate ${
                    isRestFinished
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--alba-ink)]'
                  }`}
                >
                  {isRestFinished
                    ? 'Listo: siguiente serie'
                    : effectiveRest.currentExerciseName || effectiveRest.routineTitle}
                </p>
                <p className="text-xs text-[var(--alba-ink-muted)] truncate">
                  {isRestFinished
                    ? effectiveRest.currentExerciseName || effectiveRest.routineTitle
                    : effectiveRest.isPaused
                    ? 'Descanso en pausa · Toca para volver'
                    : 'Descanso activo · Toca para volver'}
                </p>
              </div>
            </div>
            <span
              data-testid="rest-pill-countdown"
              className={`shrink-0 font-mono-num text-xs font-extrabold px-2.5 py-1.5 rounded-full ${
                isRestFinished
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#F04E23]/15 text-[#F04E23]'
              }`}
            >
              {isRestFinished ? '00:00' : formatRestClock(effectiveRest.restSecondsLeft)}
            </span>
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
