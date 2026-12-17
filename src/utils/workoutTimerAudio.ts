// Web Audio API + Speech Cue engine for timed exercises & workouts (Point 11)
// Exact audio choreography:
// - Prep 5s countdown: Sonido 1 at 3, 2, 1
// - Start (0s): Sonido 2 + cue «comienza»
// - Halfway point: Sonido 2
// - Final 3, 2, 1 seconds: Sonido 1
// - Completion (0s): Sonido 2 double beep (doble bip) + cue «felicidades»

export type TimerAudioCueKind =
  | 'sound1'
  | 'sound2'
  | 'sound2_double';

export type TimerVoiceCue = 'comienza' | 'felicidades';

export interface TimerAudioUnlockResult {
  unlocked: boolean;
  blocked: boolean;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContextCtor(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export async function unlockTimerAudio(): Promise<TimerAudioUnlockResult> {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) {
      return { unlocked: false, blocked: false };
    }
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const unlocked = ctx.state === 'running';
    return { unlocked, blocked: !unlocked };
  } catch {
    return { unlocked: false, blocked: true };
  }
}

function synthesizeTone(
  ctx: AudioContext,
  options: {
    frequency: number;
    endFrequency?: number;
    durationSec: number;
    startOffsetSec?: number;
    gainPeak: number;
    type: OscillatorType;
  }
): void {
  const now = ctx.currentTime + (options.startOffsetSec ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = options.type;
  osc.frequency.setValueAtTime(options.frequency, now);
  if (options.endFrequency && options.endFrequency !== options.frequency) {
    osc.frequency.exponentialRampToValueAtTime(
      options.endFrequency,
      now + options.durationSec * 0.85
    );
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(options.gainPeak, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + options.durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + options.durationSec + 0.02);
}

/**
 * Sonido 1 — Crisp, focused short countdown tick (880Hz sine, 115ms)
 * Used for prep 3-2-1 AND final 3-2-1 seconds.
 */
export function playTimerSound1(muted = false): boolean {
  if (muted) return false;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    synthesizeTone(ctx, {
      frequency: 880,
      durationSec: 0.115,
      gainPeak: 0.16,
      type: 'sine',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Sonido 2 — Distinct warm dual-harmonic chime (triangle 587Hz -> 1046Hz + overtone, 220ms)
 * Used for workout start (0s), halfway marker, and doubled at completion.
 */
export function playTimerSound2(muted = false, startOffsetSec = 0): boolean {
  if (muted) return false;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    synthesizeTone(ctx, {
      frequency: 587.33,
      endFrequency: 1046.5,
      durationSec: 0.21,
      startOffsetSec,
      gainPeak: 0.18,
      type: 'triangle',
    });
    synthesizeTone(ctx, {
      frequency: 1174.66,
      durationSec: 0.18,
      startOffsetSec,
      gainPeak: 0.07,
      type: 'sine',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Completion — Sonido 2 double beep (doble bip).
 */
export function playTimerFinishDoubleBeep(muted = false): boolean {
  if (muted) return false;
  const first = playTimerSound2(false, 0);
  const second = playTimerSound2(false, 0.25);
  return first || second;
}

/**
 * Safe Spanish speech cue for «comienza» and «felicidades» (fails silently if blocked/unsupported).
 */
export function speakTimerCue(cue: TimerVoiceCue, muted = false): boolean {
  if (muted || typeof window === 'undefined') return false;
  try {
    const synth = window.speechSynthesis;
    const Utterance = window.SpeechSynthesisUtterance;
    if (!synth || !Utterance) return false;
    synth.cancel();
    const utterance = new Utterance(cue === 'comienza' ? '¡Comienza!' : '¡Felicidades!');
    utterance.lang = 'es-ES';
    utterance.rate = 1.06;
    utterance.pitch = 1.02;
    utterance.volume = 0.9;
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export interface TimedCueEvaluation {
  audio: TimerAudioCueKind | null;
  voice: TimerVoiceCue | null;
  visualBanner: string | null;
}

/**
 * Pure deterministic scheduler for timed workout / exercise cues.
 * Guarantees exact sequence across prep 5s -> active -> completion.
 */
export function evaluatePrepCountdownCue(prepSecondsRemaining: number): TimedCueEvaluation {
  if (prepSecondsRemaining === 3 || prepSecondsRemaining === 2 || prepSecondsRemaining === 1) {
    return {
      audio: 'sound1',
      voice: null,
      visualBanner: `Prepárate · ${prepSecondsRemaining}`,
    };
  }
  if (prepSecondsRemaining === 0) {
    return {
      audio: 'sound2',
      voice: 'comienza',
      visualBanner: '¡Comienza!',
    };
  }
  return { audio: null, voice: null, visualBanner: null };
}

export function evaluateActiveSecondCue(
  remainingSeconds: number,
  totalSeconds: number,
  halfwayAlreadyFired: boolean
): TimedCueEvaluation & { marksHalfwayFired: boolean } {
  if (remainingSeconds <= 0) {
    return {
      audio: 'sound2_double',
      voice: 'felicidades',
      visualBanner: '¡Felicidades!',
      marksHalfwayFired: false,
    };
  }
  if (remainingSeconds === 3 || remainingSeconds === 2 || remainingSeconds === 1) {
    return {
      audio: 'sound1',
      voice: null,
      visualBanner: `Últimos ${remainingSeconds}s`,
      marksHalfwayFired: false,
    };
  }
  const halfwayTarget = Math.floor(totalSeconds / 2);
  if (
    totalSeconds >= 6 &&
    halfwayTarget > 3 &&
    !halfwayAlreadyFired &&
    remainingSeconds === halfwayTarget
  ) {
    return {
      audio: 'sound2',
      voice: null,
      visualBanner: '¡Mitad del tiempo!',
      marksHalfwayFired: true,
    };
  }
  return {
    audio: null,
    voice: null,
    visualBanner: null,
    marksHalfwayFired: false,
  };
}

export function dispatchTimerAudioCue(
  evaluation: TimedCueEvaluation,
  muted: boolean
): void {
  if (evaluation.audio === 'sound1') {
    playTimerSound1(muted);
  } else if (evaluation.audio === 'sound2') {
    playTimerSound2(muted);
  } else if (evaluation.audio === 'sound2_double') {
    playTimerFinishDoubleBeep(muted);
  }
  if (evaluation.voice) {
    speakTimerCue(evaluation.voice, muted);
  }
}
