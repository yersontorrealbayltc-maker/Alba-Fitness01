import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Pause, Play, RotateCcw, Timer, Volume2, VolumeX } from 'lucide-react';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import {
  dispatchTimerAudioCue,
  evaluateActiveSecondCue,
  evaluatePrepCountdownCue,
  playTimerSound2,
  unlockTimerAudio,
} from '../../utils/workoutTimerAudio';

export type SmartWodMode = 'amrap' | 'emom' | 'tabata' | 'for_time';

interface SmartWodTimersPanelProps {
  className?: string;
}

const PREP_SECONDS = 5;
const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const MODE_META: Record<
  SmartWodMode,
  { label: string; subtitle: string; hint: string }
> = {
  amrap: {
    label: 'AMRAP',
    subtitle: 'Máximas rondas posibles dentro del tiempo',
    hint: 'Cuenta atrás de 5s + anillo de progreso con alertas sonoras al inicio, mitad, 3-2-1 y final.',
  },
  emom: {
    label: 'EMOM',
    subtitle: 'Cada minuto en el minuto',
    hint: 'Cuenta atrás de 5s y aviso sonoro en cada cambio de minuto, mitad del entrenamiento y cierre.',
  },
  tabata: {
    label: 'Tabata / HIIT',
    subtitle: 'Trabajo intenso alternado con descanso',
    hint: 'Intervalos de trabajo y recuperación por rondas con cuenta atrás de 5s y Progress Ring.',
  },
  for_time: {
    label: 'For Time',
    subtitle: 'Cronómetro ascendente con tope opcional',
    hint: 'Cuenta atrás de 5s al iniciar, avisos en mitad y últimos 3 segundos, más registro de parciales.',
  },
};

export const SmartWodTimersPanel: React.FC<SmartWodTimersPanelProps> = ({ className = '' }) => {
  const reducedMotion = useReducedMotionPreference();
  const [mode, setMode] = useState<SmartWodMode>('amrap');
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  // Configurable parameters per mode
  const [amrapMinutes, setAmrapMinutes] = useState(12);
  const [emomMinutes, setEmomMinutes] = useState(10);
  const [tabataWorkSec, setTabataWorkSec] = useState(20);
  const [tabataRestSec, setTabataRestSec] = useState(10);
  const [tabataRounds, setTabataRounds] = useState(8);
  const [forTimeCapMinutes, setForTimeCapMinutes] = useState(15);

  // Wall-clock runner state with 5s prep phase
  const [status, setStatus] = useState<'idle' | 'prep' | 'running' | 'paused' | 'finished'>('idle');
  const [prepRemaining, setPrepRemaining] = useState<number>(PREP_SECONDS);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [roundsCounter, setRoundsCounter] = useState(0);
  const [laps, setLaps] = useState<string[]>([]);
  const [visualCue, setVisualCue] = useState<string>('');

  const accumulatedMsRef = useRef<number>(0);
  const startedAtMsRef = useRef<number | null>(null);
  const lastCueKeyRef = useRef<string>('');
  const lastActiveRemainingRef = useRef<number | null>(null);
  const lastPrepCueRef = useRef<number | null>(null);
  const halfwayFiredRef = useRef<boolean>(false);
  const pausedFromRef = useRef<'prep' | 'running'>('running');
  const mutedRef = useRef(muted);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const totalTargetSeconds =
    mode === 'amrap'
      ? Math.max(1, amrapMinutes) * 60
      : mode === 'emom'
      ? Math.max(1, emomMinutes) * 60
      : mode === 'tabata'
      ? Math.max(1, tabataRounds) * (Math.max(5, tabataWorkSec) + Math.max(0, tabataRestSec))
      : Math.max(1, forTimeCapMinutes) * 60;

  const resetTimer = () => {
    accumulatedMsRef.current = 0;
    startedAtMsRef.current = null;
    lastCueKeyRef.current = '';
    lastActiveRemainingRef.current = null;
    lastPrepCueRef.current = null;
    halfwayFiredRef.current = false;
    setStatus('idle');
    setPrepRemaining(PREP_SECONDS);
    setElapsedSeconds(0);
    setRoundsCounter(0);
    setLaps([]);
    setVisualCue('');
  };

  const handleModeChange = (nextMode: SmartWodMode) => {
    setMode(nextMode);
    accumulatedMsRef.current = 0;
    startedAtMsRef.current = null;
    lastCueKeyRef.current = '';
    lastActiveRemainingRef.current = null;
    lastPrepCueRef.current = null;
    halfwayFiredRef.current = false;
    setStatus('idle');
    setPrepRemaining(PREP_SECONDS);
    setElapsedSeconds(0);
    setRoundsCounter(0);
    setLaps([]);
    setVisualCue('');
  };

  const handleStartOrResume = async () => {
    const unlock = await unlockTimerAudio();
    setAudioBlocked(unlock.blocked && !mutedRef.current);

    if (status === 'paused') {
      if (pausedFromRef.current === 'prep') {
        setStatus('prep');
      } else {
        startedAtMsRef.current = Date.now();
        setStatus('running');
      }
      return;
    }

    if (status === 'finished') {
      accumulatedMsRef.current = 0;
      startedAtMsRef.current = null;
      lastCueKeyRef.current = '';
      setElapsedSeconds(0);
      setRoundsCounter(0);
      setLaps([]);
    }

    halfwayFiredRef.current = false;
    lastActiveRemainingRef.current = null;
    lastPrepCueRef.current = null;
    setPrepRemaining(PREP_SECONDS);
    setVisualCue(`Preparación · ${PREP_SECONDS}s`);
    setStatus('prep');
  };

  const handlePause = () => {
    if (status === 'prep') {
      pausedFromRef.current = 'prep';
      setStatus('paused');
      return;
    }
    if (status !== 'running') return;
    if (startedAtMsRef.current !== null) {
      accumulatedMsRef.current += Math.max(0, Date.now() - startedAtMsRef.current);
      startedAtMsRef.current = null;
    }
    setElapsedSeconds(Math.floor(accumulatedMsRef.current / 1000));
    pausedFromRef.current = 'running';
    setStatus('paused');
  };

  const handleFinishEarly = () => {
    if (status !== 'running' && status !== 'paused') return;
    if (status === 'running' && startedAtMsRef.current !== null) {
      accumulatedMsRef.current += Math.max(0, Date.now() - startedAtMsRef.current);
      startedAtMsRef.current = null;
    }
    const finalElapsed = Math.floor(accumulatedMsRef.current / 1000);
    setElapsedSeconds(finalElapsed);
    setStatus('finished');
    lastActiveRemainingRef.current = 0;
    const finishCue = evaluateActiveSecondCue(0, totalTargetSeconds, true);
    dispatchTimerAudioCue(finishCue, mutedRef.current);
    setVisualCue(
      mode === 'amrap' && roundsCounter > 0
        ? `¡Felicidades! ${roundsCounter} rondas en ${formatClock(finalElapsed)}`
        : `¡Felicidades! Finalizado en ${formatClock(finalElapsed)}`
    );
  };

  // 5s prep countdown with Sonido 1 at 3-2-1, then «comienza» + Sonido 2 at 0s
  useEffect(() => {
    if (status !== 'prep') return;
    const interval = window.setInterval(() => {
      setPrepRemaining((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          if (lastPrepCueRef.current !== 0) {
            lastPrepCueRef.current = 0;
            const cue = evaluatePrepCountdownCue(0);
            dispatchTimerAudioCue(cue, mutedRef.current);
            if (cue.visualBanner) setVisualCue(cue.visualBanner);
          }
          startedAtMsRef.current = Date.now();
          setStatus('running');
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
    return () => window.clearInterval(interval);
  }, [status]);

  // Wall-clock active execution loop with halfway Sonido 2, final 3-2-1 Sonido 1, finish double Sonido 2 + «felicidades»
  useEffect(() => {
    if (status !== 'running') return;
    const tick = () => {
      const now = Date.now();
      const totalMs =
        accumulatedMsRef.current +
        (startedAtMsRef.current !== null ? Math.max(0, now - startedAtMsRef.current) : 0);
      const nextElapsed = Math.floor(totalMs / 1000);
      const remaining = Math.max(0, totalTargetSeconds - nextElapsed);

      if (nextElapsed >= totalTargetSeconds) {
        accumulatedMsRef.current = totalTargetSeconds * 1000;
        startedAtMsRef.current = null;
        setElapsedSeconds(totalTargetSeconds);
        setStatus('finished');
        if (lastActiveRemainingRef.current !== 0) {
          lastActiveRemainingRef.current = 0;
          const finishCue = evaluateActiveSecondCue(0, totalTargetSeconds, true);
          dispatchTimerAudioCue(finishCue, mutedRef.current);
          if (finishCue.visualBanner) setVisualCue(finishCue.visualBanner);
        }
        return;
      }

      setElapsedSeconds(nextElapsed);

      if (lastActiveRemainingRef.current !== remaining) {
        lastActiveRemainingRef.current = remaining;
        const activeCue = evaluateActiveSecondCue(
          remaining,
          totalTargetSeconds,
          halfwayFiredRef.current
        );
        if (activeCue.marksHalfwayFired) {
          halfwayFiredRef.current = true;
        }
        if (activeCue.audio || activeCue.voice) {
          dispatchTimerAudioCue(activeCue, mutedRef.current);
        }
        if (activeCue.visualBanner) {
          setVisualCue(activeCue.visualBanner);
        }
      }

      if (mode === 'emom') {
        const currentMinute = Math.floor(nextElapsed / 60) + 1;
        const cueKey = `emom:${currentMinute}`;
        if (lastCueKeyRef.current && lastCueKeyRef.current !== cueKey) {
          playTimerSound2(mutedRef.current);
        }
        lastCueKeyRef.current = cueKey;
      } else if (mode === 'tabata') {
        const cycle = Math.max(5, tabataWorkSec) + Math.max(0, tabataRestSec);
        const pos = nextElapsed % cycle;
        const phase = pos < Math.max(5, tabataWorkSec) ? 'work' : 'rest';
        const roundIdx = Math.floor(nextElapsed / cycle) + 1;
        const cueKey = `tabata:${roundIdx}:${phase}`;
        if (lastCueKeyRef.current && lastCueKeyRef.current !== cueKey) {
          playTimerSound2(mutedRef.current);
        }
        lastCueKeyRef.current = cueKey;
      }
    };

    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [status, totalTargetSeconds, mode, tabataWorkSec, tabataRestSec]);

  // Derived display state
  let displayClock = formatClock(elapsedSeconds);
  let phaseLabel = MODE_META[mode].label;
  let phaseBadgeClass = 'text-[var(--alba-accent)]';
  const workProgressFraction =
    totalTargetSeconds > 0 ? Math.min(1, Math.max(0, elapsedSeconds / totalTargetSeconds)) : 0;

  if (status === 'prep') {
    displayClock = String(prepRemaining);
    phaseLabel = 'Preparación · 5s';
    phaseBadgeClass = 'text-amber-300';
  } else if (mode === 'amrap') {
    const remaining = Math.max(0, totalTargetSeconds - elapsedSeconds);
    displayClock = formatClock(remaining);
    phaseLabel = status === 'finished' ? '¡Felicidades! AMRAP completado' : 'Tiempo restante';
  } else if (mode === 'emom') {
    const currentMin = Math.min(emomMinutes, Math.floor(elapsedSeconds / 60) + 1);
    const secInMinute = 60 - (elapsedSeconds % 60);
    displayClock = formatClock(
      status === 'finished' ? 0 : secInMinute === 60 && elapsedSeconds === 0 ? 60 : secInMinute
    );
    phaseLabel =
      status === 'finished'
        ? `¡Felicidades! EMOM (${emomMinutes}/${emomMinutes})`
        : `Minuto ${currentMin} de ${emomMinutes}`;
  } else if (mode === 'tabata') {
    const work = Math.max(5, tabataWorkSec);
    const rest = Math.max(0, tabataRestSec);
    const cycle = work + rest;
    const round = Math.min(tabataRounds, Math.floor(elapsedSeconds / cycle) + 1);
    const pos = elapsedSeconds % cycle;
    const isWork = pos < work;
    const rem = isWork ? work - pos : cycle - pos;
    displayClock = formatClock(status === 'finished' ? 0 : rem);
    phaseLabel =
      status === 'finished'
        ? `¡Felicidades! Tabata (${tabataRounds} rondas)`
        : `Ronda ${round}/${tabataRounds} · ${isWork ? 'TRABAJO' : 'DESCANSO'}`;
    phaseBadgeClass = isWork ? 'text-[var(--alba-accent)]' : 'text-emerald-600 dark:text-emerald-400';
  } else {
    displayClock = formatClock(elapsedSeconds);
    phaseLabel =
      status === 'finished'
        ? `¡Felicidades! Tope (${forTimeCapMinutes} min)`
        : `Tope: ${formatClock(totalTargetSeconds)}`;
  }

  const ringFraction =
    status === 'prep'
      ? Math.max(0, Math.min(1, prepRemaining / PREP_SECONDS))
      : status === 'finished'
      ? 1
      : status === 'idle'
      ? 1
      : Math.max(0, Math.min(1, 1 - workProgressFraction));

  const ringStrokeOffset = RING_CIRCUMFERENCE * (1 - ringFraction);
  const ringStrokeColor =
    status === 'prep'
      ? '"var(--alba-status-warn)"'
      : status === 'finished'
      ? '"var(--alba-status-ok)"'
      : '"var(--alba-accent)"';

  const configLocked = status === 'running' || status === 'prep';

  return (
    <section
      data-testid="smart-wod-timers-panel"
      className={`bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5 ${className}`}
      aria-label="Temporizadores especializados de entrenamiento"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--alba-accent)] inline-flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5" />
            Temporizadores inteligentes · AMRAP · EMOM · Tabata · For Time
          </p>
          <h2 className="font-display text-xl font-extrabold text-[var(--alba-ink)]">
            {MODE_META[mode].label} — {MODE_META[mode].subtitle}
          </h2>
          <p className="text-xs text-[var(--alba-ink-muted)]">{MODE_META[mode].hint}</p>
        </div>
        <button
          type="button"
          data-testid="wod-mute-toggle"
          onClick={() => {
            const nextMuted = !muted;
            setMuted(nextMuted);
            if (!nextMuted) {
              void unlockTimerAudio().then((r) => setAudioBlocked(r.blocked));
            }
          }}
          aria-pressed={muted}
          className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[var(--alba-accent)]" />}
          <span>{muted ? 'Silenciado' : 'Audio activo'}</span>
        </button>
      </div>

      {/* Mode selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(Object.keys(MODE_META) as SmartWodMode[]).map((mKey) => {
          const active = mode === mKey;
          return (
            <button
              key={mKey}
              type="button"
              onClick={() => handleModeChange(mKey)}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-bold transition-colors border ${
                active
                  ? 'bg-[var(--alba-accent)] text-white border-[var(--alba-accent)]'
                  : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)] hover:border-[var(--alba-accent)]/40'
              }`}
            >
              {MODE_META[mKey].label}
            </button>
          );
        })}
      </div>

      {/* Configuration controls (locked while running or prepping) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {mode === 'amrap' && (
          <label className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 text-xs space-y-1 block">
            <span className="font-semibold text-zinc-600 dark:text-zinc-300">Duración (minutos)</span>
            <input
              type="number"
              min={1}
              max={60}
              disabled={configLocked}
              value={amrapMinutes}
              onChange={(e) => setAmrapMinutes(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
              className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 font-mono-num font-bold text-sm"
            />
          </label>
        )}

        {mode === 'emom' && (
          <label className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 text-xs space-y-1 block">
            <span className="font-semibold text-zinc-600 dark:text-zinc-300">Rondas / minutos</span>
            <input
              type="number"
              min={1}
              max={60}
              disabled={configLocked}
              value={emomMinutes}
              onChange={(e) => setEmomMinutes(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
              className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 font-mono-num font-bold text-sm"
            />
          </label>
        )}

        {mode === 'tabata' && (
          <>
            <label className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 text-xs space-y-1 block">
              <span className="font-semibold text-zinc-600 dark:text-zinc-300">Trabajo (seg)</span>
              <input
                type="number"
                min={5}
                max={300}
                disabled={configLocked}
                value={tabataWorkSec}
                onChange={(e) => setTabataWorkSec(Math.max(5, Math.min(300, Number(e.target.value) || 5)))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 font-mono-num font-bold text-sm"
              />
            </label>
            <label className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 text-xs space-y-1 block">
              <span className="font-semibold text-zinc-600 dark:text-zinc-300">Descanso (seg)</span>
              <input
                type="number"
                min={0}
                max={300}
                disabled={configLocked}
                value={tabataRestSec}
                onChange={(e) => setTabataRestSec(Math.max(0, Math.min(300, Number(e.target.value) || 0)))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 font-mono-num font-bold text-sm"
              />
            </label>
            <label className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 text-xs space-y-1 block">
              <span className="font-semibold text-zinc-600 dark:text-zinc-300">Rondas</span>
              <input
                type="number"
                min={1}
                max={40}
                disabled={configLocked}
                value={tabataRounds}
                onChange={(e) => setTabataRounds(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 font-mono-num font-bold text-sm"
              />
            </label>
          </>
        )}

        {mode === 'for_time' && (
          <label className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 text-xs space-y-1 block">
            <span className="font-semibold text-zinc-600 dark:text-zinc-300">Tiempo límite (min)</span>
            <input
              type="number"
              min={1}
              max={90}
              disabled={configLocked}
              value={forTimeCapMinutes}
              onChange={(e) =>
                setForTimeCapMinutes(Math.max(1, Math.min(90, Number(e.target.value) || 1)))
              }
              className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 font-mono-num font-bold text-sm"
            />
          </label>
        )}
      </div>

      {/* Main Progress Ring Digital Display (Point 11) */}
      <div className="rounded-3xl bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] p-6 text-center space-y-4 border border-[var(--alba-hairline-strong)]">
        <div className="flex items-center justify-center gap-2">
          <span className={`text-xs font-bold uppercase tracking-wider ${phaseBadgeClass}`}>
            {phaseLabel}
          </span>
          {status === 'paused' && (
            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-bold">
              En pausa
            </span>
          )}
        </div>

        {/* SVG Progress Ring */}
        <div className="relative flex items-center justify-center py-1">
          <svg
            width="216"
            height="216"
            viewBox="0 0 216 216"
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="108"
              cy="108"
              r={RING_RADIUS}
              fill="none"
              stroke="var(--alba-ring-track)"
              strokeWidth="12"
            />
            <motion.circle
              data-testid="wod-progress-ring"
              cx="108"
              cy="108"
              r={RING_RADIUS}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              animate={{ strokeDashoffset: ringStrokeOffset }}
              transition={
                reducedMotion ? { duration: 0.08 } : { duration: 0.3, ease: 'easeOut' }
              }
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
            {status === 'finished' ? (
              <>
                <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mb-1" />
                <p className="font-display text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                  ¡Felicidades!
                </p>
              </>
            ) : (
              <p
                data-testid="wod-primary-clock"
                aria-live="polite"
                className="font-mono-num text-5xl font-extrabold tracking-tight text-[var(--alba-ink)]"
              >
                {displayClock}
              </p>
            )}
            {status === 'prep' && (
              <span className="text-xs text-amber-700 dark:text-amber-300 font-semibold mt-1">
                Prepárate
              </span>
            )}
          </div>
        </div>

        {/* Live Visual Cue Banner */}
        <AnimatePresence mode="wait">
          {visualCue && (
            <motion.div
              key={visualCue}
              data-testid="wod-visual-cue"
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`max-w-sm mx-auto rounded-xl px-3.5 py-2 text-xs font-extrabold border ${
                status === 'finished'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : status === 'prep'
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-200'
                  : 'bg-[var(--alba-accent)]/12 border-[var(--alba-accent)]/35 text-[var(--alba-accent-hover)] dark:text-[var(--alba-accent)]'
              }`}
            >
              {visualCue}
            </motion.div>
          )}
        </AnimatePresence>

        {audioBlocked && !muted && (
          <p
            role="status"
            className="max-w-md mx-auto text-xs text-amber-800 dark:text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2"
          >
            El navegador bloqueó el audio automático. Pulsa «Audio activo» para habilitar las señales sonoras.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {status === 'running' || status === 'prep' ? (
            <button
              type="button"
              onClick={handlePause}
              className="min-h-[46px] px-6 rounded-xl bg-amber-500 text-zinc-950 text-sm font-bold inline-flex items-center gap-2 hover:bg-amber-400 transition-colors"
            >
              <Pause className="w-4 h-4" />
              Pausar
            </button>
          ) : (
            <button
              type="button"
              data-testid="wod-start-btn"
              onClick={() => void handleStartOrResume()}
              className="min-h-[46px] px-6 rounded-xl bg-[var(--alba-accent)] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-[var(--alba-accent-hover)] transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              {status === 'paused'
                ? 'Reanudar'
                : status === 'finished'
                ? 'Iniciar de nuevo (5s)'
                : 'Iniciar (5s prep)'}
            </button>
          )}

          {mode === 'amrap' && (
            <button
              type="button"
              onClick={() => setRoundsCounter((c) => c + 1)}
              className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] hover:border-[var(--alba-accent)]/50 text-[var(--alba-ink)] text-xs font-bold font-mono-num transition-colors"
            >
              +1 ronda ({roundsCounter})
            </button>
          )}

          {mode === 'for_time' && status === 'running' && (
            <button
              type="button"
              onClick={() =>
                setLaps((prev) => [
                  ...prev,
                  `Parcial ${prev.length + 1}: ${formatClock(elapsedSeconds)}`,
                ])
              }
              className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] hover:border-[var(--alba-accent)]/50 text-[var(--alba-ink)] text-xs font-bold transition-colors"
            >
              Marcar parcial
            </button>
          )}

          {(status === 'running' || status === 'paused') && (
            <button
              type="button"
              data-testid="wod-finish-btn"
              onClick={handleFinishEarly}
              className="min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Finalizar
            </button>
          )}

          <button
            type="button"
            onClick={resetTimer}
            aria-label="Reiniciar temporizador"
            className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[var(--alba-accent)]/50 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reiniciar
          </button>
        </div>

        {laps.length > 0 && (
          <div className="pt-2 border-t border-[var(--alba-hairline)] flex flex-wrap justify-center gap-2">
            {laps.map((lap) => (
              <span
                key={lap}
                className="px-2.5 py-1 rounded-lg bg-[var(--alba-surface)] border border-[var(--alba-hairline)] text-xs font-mono-num text-[var(--alba-ink-secondary)]"
              >
                {lap}
              </span>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--alba-ink-muted)]">
        Cuenta atrás manual de 5s (Sonido 1 en 3-2-1, «comienza» + Sonido 2 al inicio, Sonido 2 a la mitad, Sonido 1 en últimos 3s y doble bip + «felicidades» al terminar).
      </p>
    </section>
  );
};
