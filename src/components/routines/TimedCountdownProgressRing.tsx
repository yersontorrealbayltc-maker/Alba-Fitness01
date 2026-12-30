import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import {
  dispatchTimerAudioCue,
  evaluateActiveSecondCue,
  evaluatePrepCountdownCue,
  unlockTimerAudio,
} from '../../utils/workoutTimerAudio';

export type TimedRingPhase = 'idle' | 'prep' | 'active' | 'paused' | 'completed';

export interface TimedCountdownProgressRingProps {
  title: string;
  subtitle?: string;
  durationSeconds: number;
  prepSeconds?: number;
  initialMuted?: boolean;
  compact?: boolean;
  onComplete?: () => void;
  onClose?: () => void;
}

const RING_RADIUS = 86;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatTimerClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const TimedCountdownProgressRing: React.FC<TimedCountdownProgressRingProps> = ({
  title,
  subtitle,
  durationSeconds,
  prepSeconds = 5,
  initialMuted = false,
  compact = false,
  onComplete,
  onClose,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const safeDuration = Math.max(5, Math.round(durationSeconds));
  const safePrep = Math.max(3, Math.round(prepSeconds));

  const [phase, setPhase] = useState<TimedRingPhase>('idle');
  const [prepRemaining, setPrepRemaining] = useState<number>(safePrep);
  const [workRemaining, setWorkRemaining] = useState<number>(safeDuration);
  const [muted, setMuted] = useState<boolean>(initialMuted);
  const [audioBlocked, setAudioBlocked] = useState<boolean>(false);
  const [visualCue, setVisualCue] = useState<string>('');

  const mutedRef = useRef(muted);
  const halfwayFiredRef = useRef(false);
  const pausedFromPhaseRef = useRef<'prep' | 'active'>('active');
  const lastPrepCueRef = useRef<number | null>(null);
  const lastWorkCueRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Reset if duration prop changes while idle
  useEffect(() => {
    if (phase === 'idle') {
      setWorkRemaining(safeDuration);
      setPrepRemaining(safePrep);
    }
  }, [safeDuration, safePrep, phase]);

  const handleStartManual = async () => {
    const unlock = await unlockTimerAudio();
    setAudioBlocked(unlock.blocked && !mutedRef.current);

    if (phase === 'paused') {
      setPhase(pausedFromPhaseRef.current);
      return;
    }

    halfwayFiredRef.current = false;
    lastPrepCueRef.current = null;
    lastWorkCueRef.current = null;
    setPrepRemaining(safePrep);
    setWorkRemaining(safeDuration);
    setVisualCue(`Preparación · ${safePrep}s`);
    setPhase('prep');
  };

  const handlePause = () => {
    if (phase !== 'prep' && phase !== 'active') return;
    pausedFromPhaseRef.current = phase;
    setPhase('paused');
  };

  const handleReset = () => {
    halfwayFiredRef.current = false;
    lastPrepCueRef.current = null;
    lastWorkCueRef.current = null;
    setPrepRemaining(safePrep);
    setWorkRemaining(safeDuration);
    setVisualCue('');
    setPhase('idle');
  };

  // Prep 5s countdown tick
  useEffect(() => {
    if (phase !== 'prep') return;

    const timer = window.setInterval(() => {
      setPrepRemaining((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          if (lastPrepCueRef.current !== 0) {
            lastPrepCueRef.current = 0;
            const cue = evaluatePrepCountdownCue(0);
            dispatchTimerAudioCue(cue, mutedRef.current);
            if (cue.visualBanner) setVisualCue(cue.visualBanner);
          }
          setPhase('active');
          return 0;
        }
        if (lastPrepCueRef.current !== next) {
          lastPrepCueRef.current = next;
          const cue = evaluatePrepCountdownCue(next);
          dispatchTimerAudioCue(cue, mutedRef.current);
          if (cue.visualBanner) setVisualCue(cue.visualBanner);
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase]);

  // Active execution countdown tick
  useEffect(() => {
    if (phase !== 'active') return;

    const timer = window.setInterval(() => {
      setWorkRemaining((prev) => {
        const next = prev - 1;
        if (lastWorkCueRef.current !== next) {
          lastWorkCueRef.current = next;
          const cue = evaluateActiveSecondCue(
            next,
            safeDuration,
            halfwayFiredRef.current
          );
          if (cue.marksHalfwayFired) {
            halfwayFiredRef.current = true;
          }
          dispatchTimerAudioCue(cue, mutedRef.current);
          if (cue.visualBanner) {
            setVisualCue(cue.visualBanner);
          }
        }
        if (next <= 0) {
          setPhase('completed');
          onCompleteRef.current?.();
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, safeDuration]);

  // Compute progress ring fraction
  const progressFraction =
    phase === 'prep'
      ? Math.max(0, Math.min(1, prepRemaining / safePrep))
      : phase === 'completed'
      ? 1
      : phase === 'idle'
      ? 1
      : Math.max(0, Math.min(1, workRemaining / safeDuration));

  const strokeOffset = RING_CIRCUMFERENCE * (1 - progressFraction);
  const ringStrokeColor =
    phase === 'prep'
      ? '"var(--alba-status-warn)"'
      : phase === 'completed'
      ? '"var(--alba-status-ok)"'
      : '"var(--alba-accent)"';

  return (
    <div
      data-testid="timed-progress-ring"
      data-phase={phase}
      className={`rounded-3xl bg-[var(--alba-surface)] text-[var(--alba-ink)] border border-[var(--alba-hairline-strong)] shadow-[var(--alba-shadow-card)] ${
        compact ? 'p-4 space-y-3' : 'p-6 space-y-4'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--alba-accent)]">
            {phase === 'prep'
              ? 'Cuenta atrás de preparación (5s)'
              : phase === 'active'
              ? 'Ejercicio en curso'
              : phase === 'paused'
              ? 'En pausa'
              : phase === 'completed'
              ? '¡Felicidades! Completado'
              : 'Temporizador con guía sonora'}
          </p>
          <h3 className="font-display text-base sm:text-lg font-extrabold text-[var(--alba-ink)] truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[var(--alba-ink-muted)] truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="ring-mute-toggle"
            aria-pressed={muted}
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              if (!nextMuted) {
                void unlockTimerAudio().then((r) => setAudioBlocked(r.blocked));
              }
            }}
            aria-label={muted ? 'Activar sonido del cronómetro' : 'Silenciar cronómetro'}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] hover:border-[var(--alba-accent)]/50 flex items-center justify-center text-[var(--alba-ink)] transition-colors"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[var(--alba-ink-muted)]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--alba-accent)]" />
            )}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar temporizador"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] hover:border-[var(--alba-accent)]/50 flex items-center justify-center text-[var(--alba-ink-secondary)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Animated SVG Progress Ring */}
      <div className="relative flex items-center justify-center py-2">
        <svg
          width={compact ? 176 : 210}
          height={compact ? 176 : 210}
          viewBox="0 0 210 210"
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="105"
            cy="105"
            r={RING_RADIUS}
            fill="none"
            stroke="var(--alba-ring-track)"
            strokeWidth="12"
          />
          <motion.circle
            cx="105"
            cy="105"
            r={RING_RADIUS}
            fill="none"
            stroke={ringStrokeColor}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            animate={{ strokeDashoffset: strokeOffset }}
            transition={
              reducedMotion
                ? { duration: 0.01 }
                : { duration: 0.28, ease: 'easeOut' }
            }
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          {phase === 'completed' ? (
            <>
              <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mb-1" />
              <p
                data-testid="ring-cue-text"
                className="font-display text-xl font-extrabold text-emerald-700 dark:text-emerald-300"
              >
                ¡Felicidades!
              </p>
              <p className="text-xs text-[var(--alba-ink-secondary)] font-mono-num">
                {formatTimerClock(safeDuration)} completados
              </p>
            </>
          ) : phase === 'prep' ? (
            <>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Prepárate
              </span>
              <span
                data-testid="ring-primary-clock"
                aria-live="assertive"
                className="font-mono-num text-5xl font-extrabold text-[var(--alba-ink)]"
              >
                {prepRemaining}
              </span>
              <span className="text-xs text-[var(--alba-ink-muted)]">segundos</span>
            </>
          ) : (
            <>
              <span
                data-testid="ring-primary-clock"
                aria-live="polite"
                className="font-mono-num text-4xl sm:text-5xl font-extrabold text-[var(--alba-ink)] tracking-tight"
              >
                {formatTimerClock(workRemaining)}
              </span>
              <span className="text-xs text-[var(--alba-ink-muted)] font-mono-num mt-0.5">
                Meta {formatTimerClock(safeDuration)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Live Visual Cue Banner («comienza», «mitad», «últimos 3s», «felicidades») */}
      {visualCue && (
        <motion.div
          key={visualCue}
          data-testid="ring-visual-cue"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: reducedMotion ? 0.06 : 0.16 }}
          className={`rounded-xl px-3.5 py-2 text-center text-xs font-extrabold tracking-wide border ${
            phase === 'completed'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : phase === 'prep'
              ? 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-200'
              : 'bg-[var(--alba-accent)]/12 border-[var(--alba-accent)]/35 text-[var(--alba-accent-hover)] dark:text-[var(--alba-accent)]'
          }`}
        >
          {visualCue}
        </motion.div>
      )}

      {audioBlocked && !muted && (
        <p
          role="status"
          className="text-xs text-amber-800 dark:text-amber-300/90 text-center bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2"
        >
          El navegador bloqueó el audio automático. Pulsa el icono de sonido para activarlo.
        </p>
      )}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {phase === 'prep' || phase === 'active' ? (
          <button
            type="button"
            data-testid="ring-pause-btn"
            onClick={handlePause}
            className="min-h-[46px] px-5 rounded-xl bg-amber-500 text-zinc-950 text-sm font-bold inline-flex items-center gap-2 hover:bg-amber-400 transition-colors"
          >
            <Pause className="w-4 h-4" />
            Pausar
          </button>
        ) : (
          <button
            type="button"
            data-testid="ring-start-btn"
            onClick={() => void handleStartManual()}
            className="min-h-[46px] px-6 rounded-xl bg-[var(--alba-accent)] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-[var(--alba-accent-hover)] transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            {phase === 'paused'
              ? 'Reanudar'
              : phase === 'completed'
              ? 'Repetir (5s prep)'
              : 'Iniciar (5s prep)'}
          </button>
        )}

        <button
          type="button"
          data-testid="ring-reset-btn"
          onClick={handleReset}
          className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[var(--alba-accent)]/50 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Reiniciar
        </button>
      </div>
    </div>
  );
};
