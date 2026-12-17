import type { IntervalConfig } from '../types';

export interface HoldTimerSnapshot {
  exId: string;
  totalSeconds: number;
  remainingSeconds: number;
  /** Wall-clock timestamp (ms) when the hold finishes while running; null while paused. */
  endAtMs: number | null;
}

export interface IntervalTimerSnapshot {
  running: boolean;
  wasRunningBeforePause: boolean;
  phase: 'work' | 'rest';
  round: number;
  remainingSeconds: number;
  /** Wall-clock timestamp (ms) when current phase finishes while running; null while paused. */
  phaseEndAtMs: number | null;
}

export interface WorkoutTimerSnapshot {
  sessionClientId: string;
  /** Effective training seconds accumulated BEFORE the current running segment. */
  accumulatedEffectiveSeconds: number;
  /** Wall-clock start (ms) of the current running segment; null when paused. */
  runningSinceMs: number | null;
  isPaused: boolean;
  pausedAtMs: number | null;
  /** Remaining rest seconds frozen when paused (or latest synced value when running). */
  restRemainingSeconds: number;
  /** Wall-clock end (ms) of active rest countdown while running; null when inactive or paused. */
  restEndAtMs: number | null;
  holdTimer: HoldTimerSnapshot | null;
  intervalTimer: IntervalTimerSnapshot | null;
}

export function createSessionClientId(routineId: string, nowMs = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ws-${routineId.slice(0, 16)}-${nowMs.toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function createInitialWorkoutTimer(params: {
  routineId: string;
  baseEffectiveSeconds?: number;
  nowMs?: number;
  sessionClientId?: string;
  isPaused?: boolean;
  intervalConfig?: IntervalConfig | null;
}): WorkoutTimerSnapshot {
  const now = params.nowMs ?? Date.now();
  const baseSec = Math.max(0, Math.floor(params.baseEffectiveSeconds ?? 0));
  const paused = Boolean(params.isPaused);
  return {
    sessionClientId: params.sessionClientId || createSessionClientId(params.routineId, now),
    accumulatedEffectiveSeconds: baseSec,
    runningSinceMs: paused ? null : now,
    isPaused: paused,
    pausedAtMs: paused ? now : null,
    restRemainingSeconds: 0,
    restEndAtMs: null,
    holdTimer: null,
    intervalTimer: params.intervalConfig
      ? {
          running: false,
          wasRunningBeforePause: false,
          phase: 'work',
          round: 1,
          remainingSeconds: Math.max(1, params.intervalConfig.workSeconds),
          phaseEndAtMs: null,
        }
      : null,
  };
}

/**
 * Computes exact effective training seconds excluding all paused intervals.
 * Reconstructs accurately after backgrounding, screen lock, tab switch, or page reload.
 */
export function computeEffectiveElapsedSeconds(
  timer: WorkoutTimerSnapshot,
  nowMs = Date.now()
): number {
  const base = Math.max(0, Math.floor(timer.accumulatedEffectiveSeconds || 0));
  if (timer.isPaused || timer.runningSinceMs === null) {
    return base;
  }
  const deltaSec = Math.max(0, Math.floor((nowMs - timer.runningSinceMs) / 1000));
  return base + deltaSec;
}

/**
 * Pauses the workout session:
 * - Freezes the general session elapsed timer (accumulates effective seconds up to nowMs).
 * - Freezes active rest countdown at its exact remaining seconds.
 * - Freezes active isometric hold timer at its exact remaining seconds.
 * - Freezes running interval (AMRAP/EMOM/Tabata) timer and remembers it was running.
 */
export function pauseWorkoutTimer(
  timer: WorkoutTimerSnapshot,
  nowMs = Date.now()
): WorkoutTimerSnapshot {
  if (timer.isPaused) return timer;

  const effectiveSeconds = computeEffectiveElapsedSeconds(timer, nowMs);
  const restRemaining =
    timer.restEndAtMs !== null
      ? Math.max(0, Math.ceil((timer.restEndAtMs - nowMs) / 1000))
      : Math.max(0, timer.restRemainingSeconds);

  const holdTimer: HoldTimerSnapshot | null = timer.holdTimer
    ? (() => {
        const rem =
          timer.holdTimer.endAtMs !== null
            ? Math.max(0, Math.ceil((timer.holdTimer.endAtMs - nowMs) / 1000))
            : Math.max(0, timer.holdTimer.remainingSeconds);
        return rem > 0
          ? {
              ...timer.holdTimer,
              remainingSeconds: rem,
              endAtMs: null,
            }
          : null;
      })()
    : null;

  const intervalTimer: IntervalTimerSnapshot | null = timer.intervalTimer
    ? (() => {
        const wasRunning = timer.intervalTimer.running;
        const rem =
          wasRunning && timer.intervalTimer.phaseEndAtMs !== null
            ? Math.max(0, Math.ceil((timer.intervalTimer.phaseEndAtMs - nowMs) / 1000))
            : Math.max(0, timer.intervalTimer.remainingSeconds);
        return {
          ...timer.intervalTimer,
          running: false,
          wasRunningBeforePause: wasRunning,
          remainingSeconds: rem,
          phaseEndAtMs: null,
        };
      })()
    : null;

  return {
    ...timer,
    accumulatedEffectiveSeconds: effectiveSeconds,
    runningSinceMs: null,
    isPaused: true,
    pausedAtMs: nowMs,
    restRemainingSeconds: restRemaining,
    restEndAtMs: null,
    holdTimer,
    intervalTimer,
  };
}

/**
 * Resumes a paused workout session:
 * - Resumes general timer from exact accumulatedEffectiveSeconds (zero paused time added).
 * - Resumes frozen rest countdown, isometric hold timer, and interval timer (if it was running before pause).
 */
export function resumeWorkoutTimer(
  timer: WorkoutTimerSnapshot,
  nowMs = Date.now()
): WorkoutTimerSnapshot {
  if (!timer.isPaused) return timer;

  const restEndAtMs =
    timer.restRemainingSeconds > 0 ? nowMs + timer.restRemainingSeconds * 1000 : null;

  const holdTimer: HoldTimerSnapshot | null =
    timer.holdTimer && timer.holdTimer.remainingSeconds > 0
      ? {
          ...timer.holdTimer,
          endAtMs: nowMs + timer.holdTimer.remainingSeconds * 1000,
        }
      : null;

  const intervalTimer: IntervalTimerSnapshot | null = timer.intervalTimer
    ? timer.intervalTimer.wasRunningBeforePause && timer.intervalTimer.remainingSeconds > 0
      ? {
          ...timer.intervalTimer,
          running: true,
          wasRunningBeforePause: false,
          phaseEndAtMs: nowMs + timer.intervalTimer.remainingSeconds * 1000,
        }
      : {
          ...timer.intervalTimer,
          wasRunningBeforePause: false,
        }
    : null;

  return {
    ...timer,
    runningSinceMs: nowMs,
    isPaused: false,
    pausedAtMs: null,
    restEndAtMs,
    holdTimer,
    intervalTimer,
  };
}

export function startRestOnTimer(
  timer: WorkoutTimerSnapshot,
  seconds: number,
  nowMs = Date.now()
): WorkoutTimerSnapshot {
  const safe = Math.max(0, Math.round(seconds));
  if (safe <= 0) {
    return { ...timer, restRemainingSeconds: 0, restEndAtMs: null };
  }
  return {
    ...timer,
    restRemainingSeconds: safe,
    restEndAtMs: timer.isPaused ? null : nowMs + safe * 1000,
  };
}

export function adjustRestOnTimer(
  timer: WorkoutTimerSnapshot,
  deltaSeconds: number,
  nowMs = Date.now()
): WorkoutTimerSnapshot {
  const currentRem =
    !timer.isPaused && timer.restEndAtMs !== null
      ? Math.max(0, Math.ceil((timer.restEndAtMs - nowMs) / 1000))
      : Math.max(0, timer.restRemainingSeconds);
  const next = Math.max(0, currentRem + deltaSeconds);
  return startRestOnTimer(timer, next, nowMs);
}

export function startHoldOnTimer(
  timer: WorkoutTimerSnapshot,
  exId: string,
  totalSeconds: number,
  nowMs = Date.now()
): WorkoutTimerSnapshot {
  const safe = Math.max(1, Math.round(totalSeconds));
  return {
    ...timer,
    holdTimer: {
      exId,
      totalSeconds: safe,
      remainingSeconds: safe,
      endAtMs: timer.isPaused ? null : nowMs + safe * 1000,
    },
  };
}

export function clearHoldOnTimer(timer: WorkoutTimerSnapshot): WorkoutTimerSnapshot {
  return { ...timer, holdTimer: null };
}

export interface TimerSyncOutcome {
  timer: WorkoutTimerSnapshot;
  effectiveSeconds: number;
  restFinished: boolean;
  holdFinished: boolean;
}

/**
 * Synchronizes all running wall-clock timers without advancing anything if the session is paused.
 */
export function syncWorkoutTimerFromClock(
  timer: WorkoutTimerSnapshot,
  nowMs = Date.now(),
  intervalConfig?: IntervalConfig | null
): TimerSyncOutcome {
  if (timer.isPaused) {
    return {
      timer,
      effectiveSeconds: computeEffectiveElapsedSeconds(timer, nowMs),
      restFinished: false,
      holdFinished: false,
    };
  }

  let nextTimer = timer;
  let restFinished = false;
  let holdFinished = false;

  if (nextTimer.restEndAtMs !== null) {
    const rem = Math.max(0, Math.ceil((nextTimer.restEndAtMs - nowMs) / 1000));
    if (rem <= 0) {
      restFinished = true;
      nextTimer = { ...nextTimer, restRemainingSeconds: 0, restEndAtMs: null };
    } else if (rem !== nextTimer.restRemainingSeconds) {
      nextTimer = { ...nextTimer, restRemainingSeconds: rem };
    }
  }

  if (nextTimer.holdTimer && nextTimer.holdTimer.endAtMs !== null) {
    const rem = Math.max(0, Math.ceil((nextTimer.holdTimer.endAtMs - nowMs) / 1000));
    if (rem <= 0) {
      holdFinished = true;
      nextTimer = { ...nextTimer, holdTimer: null };
    } else if (rem !== nextTimer.holdTimer.remainingSeconds) {
      nextTimer = {
        ...nextTimer,
        holdTimer: { ...nextTimer.holdTimer, remainingSeconds: rem },
      };
    }
  }

  if (nextTimer.intervalTimer && nextTimer.intervalTimer.running && intervalConfig) {
    let phase = nextTimer.intervalTimer.phase;
    let round = nextTimer.intervalTimer.round;
    let endAt =
      nextTimer.intervalTimer.phaseEndAtMs ??
      nowMs + Math.max(1, nextTimer.intervalTimer.remainingSeconds) * 1000;
    let running = true;
    let safetySteps = 0;

    while (nowMs >= endAt && safetySteps < intervalConfig.rounds * 3 + 4) {
      safetySteps += 1;
      if (phase === 'work') {
        if (intervalConfig.restSeconds > 0) {
          phase = 'rest';
          endAt += intervalConfig.restSeconds * 1000;
        } else if (round >= intervalConfig.rounds) {
          running = false;
          break;
        } else {
          phase = 'work';
          round += 1;
          endAt += intervalConfig.workSeconds * 1000;
        }
      } else {
        if (round >= intervalConfig.rounds) {
          running = false;
          break;
        }
        phase = 'work';
        round += 1;
        endAt += intervalConfig.workSeconds * 1000;
      }
    }

    const secondsLeft = running ? Math.max(0, Math.ceil((endAt - nowMs) / 1000)) : 0;
    if (
      nextTimer.intervalTimer.running !== running ||
      nextTimer.intervalTimer.phase !== phase ||
      nextTimer.intervalTimer.round !== round ||
      nextTimer.intervalTimer.remainingSeconds !== secondsLeft ||
      nextTimer.intervalTimer.phaseEndAtMs !== (running ? endAt : null)
    ) {
      nextTimer = {
        ...nextTimer,
        intervalTimer: {
          ...nextTimer.intervalTimer,
          running,
          phase,
          round,
          remainingSeconds: secondsLeft,
          phaseEndAtMs: running ? endAt : null,
        },
      };
    }
  }

  return {
    timer: nextTimer,
    effectiveSeconds: computeEffectiveElapsedSeconds(nextTimer, nowMs),
    restFinished,
    holdFinished,
  };
}

export function hydrateWorkoutTimer(
  raw: Partial<WorkoutTimerSnapshot> | null | undefined,
  routineId: string,
  fallbackSeconds = 0,
  nowMs = Date.now(),
  intervalConfig?: IntervalConfig | null
): WorkoutTimerSnapshot {
  if (!raw || typeof raw !== 'object') {
    return createInitialWorkoutTimer({
      routineId,
      baseEffectiveSeconds: fallbackSeconds,
      nowMs,
      intervalConfig,
    });
  }

  const isPaused = Boolean(raw.isPaused);
  const acc = Math.max(
    0,
    Math.floor(
      typeof raw.accumulatedEffectiveSeconds === 'number' &&
        Number.isFinite(raw.accumulatedEffectiveSeconds)
        ? raw.accumulatedEffectiveSeconds
        : fallbackSeconds
    )
  );
  const runningSinceMs = isPaused
    ? null
    : typeof raw.runningSinceMs === 'number' && Number.isFinite(raw.runningSinceMs)
    ? Math.min(nowMs, raw.runningSinceMs)
    : nowMs;

  const restRemainingSeconds = Math.max(0, Math.floor(Number(raw.restRemainingSeconds) || 0));
  const restEndAtMs = isPaused
    ? null
    : typeof raw.restEndAtMs === 'number' && Number.isFinite(raw.restEndAtMs)
    ? raw.restEndAtMs
    : restRemainingSeconds > 0
    ? nowMs + restRemainingSeconds * 1000
    : null;

  const holdTimer: HoldTimerSnapshot | null =
    raw.holdTimer && typeof raw.holdTimer.exId === 'string'
      ? {
          exId: raw.holdTimer.exId,
          totalSeconds: Math.max(1, Math.floor(Number(raw.holdTimer.totalSeconds) || 30)),
          remainingSeconds: Math.max(0, Math.floor(Number(raw.holdTimer.remainingSeconds) || 0)),
          endAtMs: isPaused
            ? null
            : typeof raw.holdTimer.endAtMs === 'number' && Number.isFinite(raw.holdTimer.endAtMs)
            ? raw.holdTimer.endAtMs
            : null,
        }
      : null;

  const intervalTimer: IntervalTimerSnapshot | null =
    raw.intervalTimer && typeof raw.intervalTimer.phase === 'string'
      ? {
          running: isPaused ? false : Boolean(raw.intervalTimer.running),
          wasRunningBeforePause: Boolean(raw.intervalTimer.wasRunningBeforePause),
          phase: raw.intervalTimer.phase === 'rest' ? 'rest' : 'work',
          round: Math.max(1, Math.floor(Number(raw.intervalTimer.round) || 1)),
          remainingSeconds: Math.max(0, Math.floor(Number(raw.intervalTimer.remainingSeconds) || 0)),
          phaseEndAtMs: isPaused
            ? null
            : typeof raw.intervalTimer.phaseEndAtMs === 'number' &&
              Number.isFinite(raw.intervalTimer.phaseEndAtMs)
            ? raw.intervalTimer.phaseEndAtMs
            : null,
        }
      : intervalConfig
      ? {
          running: false,
          wasRunningBeforePause: false,
          phase: 'work',
          round: 1,
          remainingSeconds: Math.max(1, intervalConfig.workSeconds),
          phaseEndAtMs: null,
        }
      : null;

  return {
    sessionClientId:
      typeof raw.sessionClientId === 'string' && raw.sessionClientId.trim()
        ? raw.sessionClientId
        : createSessionClientId(routineId, nowMs),
    accumulatedEffectiveSeconds: acc,
    runningSinceMs,
    isPaused,
    pausedAtMs:
      isPaused && typeof raw.pausedAtMs === 'number' && Number.isFinite(raw.pausedAtMs)
        ? raw.pausedAtMs
        : isPaused
        ? nowMs
        : null,
    restRemainingSeconds,
    restEndAtMs,
    holdTimer,
    intervalTimer,
  };
}

export function hasRecordedSessionProgress(
  completedSetsCount: number,
  effectiveSeconds: number
): boolean {
  return completedSetsCount > 0 || effectiveSeconds >= 15;
}
