export type CoachVoiceMode = 'silencioso' | 'acompanamiento';

export type VoiceInputAvailability =
  | 'ready'
  | 'permission_denied'
  | 'unsupported_browser'
  | 'backend_pending';

export interface CoachVoiceCapabilities {
  speechRecognitionSupported: boolean;
  ttsSupported: boolean;
  backendVoicePipelineStatus: 'pending_configuration' | 'active';
  status: VoiceInputAvailability;
  statusLabel: string;
  honestNotice: string;
  ttsPlatformNotice: string;
}

export type CoachSpeechStatus =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'completed'
  | 'error'
  | 'unsupported';

export interface SpeechSegment {
  index: number;
  paragraphIndex: number;
  text: string;
  charLength: number;
  isLast: boolean;
}

export interface CoachSpeechSnapshot {
  status: CoachSpeechStatus;
  sessionId: number;
  messageId: string | null;
  fullText: string;
  segments: SpeechSegment[];
  currentSegmentIndex: number;
  completedSegmentsCount: number;
  remainingSegmentsCount: number;
  totalSegments: number;
  isLastSegment: boolean;
  progressPct: number;
  recoveryAttempts: number;
  errorMessage: string | null;
  platformNotice: string;
}

export interface SpeakCoachOptions {
  messageId?: string;
  lang?: string;
  rate?: number;
  maxChunkChars?: number;
  maxRecoveryRetries?: number;
  stallTimeoutMs?: number;
  onStart?: () => void;
  onProgress?: (snapshot: CoachSpeechSnapshot) => void;
  onEnd?: () => void;
  onError?: (message?: string) => void;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

export interface BrowserSpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognitionInstance;

const DEFAULT_MAX_CHUNK_CHARS = 210;
const MIN_CHUNK_CHARS = 40;
const DEFAULT_MAX_RECOVERY_RETRIES = 2;
const DEFAULT_STALL_TIMEOUT_MS = 18_000;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getSpeechSynthesisApi(): SpeechSynthesis | null {
  if (typeof window === 'undefined') return null;
  if (!('speechSynthesis' in window) || !window.speechSynthesis) return null;
  if (typeof window.speechSynthesis.speak !== 'function') return null;
  return window.speechSynthesis;
}

function detectPlatformTtsNotice(): string {
  if (typeof navigator === 'undefined') {
    return 'Lectura local mediante SpeechSynthesis del navegador.';
  }
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'En iOS/Safari, el sistema operativo puede pausar la voz si bloqueas la pantalla o cambias de app; usa Reanudar para continuar donde quedó.';
  }
  if (/Android/i.test(ua)) {
    return 'En Android, la voz depende del motor TTS del sistema y puede pausarse en segundo plano; si se detiene, pulsa Reanudar o lee el texto completo.';
  }
  return 'Lectura secuencial por fragmentos mediante el motor de voz del navegador (sujeta a políticas de audio del navegador).';
}

/**
 * Inspects browser Web Speech / audio readiness cleanly without pretending
 * microphone or backend voice APIs exist when unsupported or unconfigured.
 */
export function detectBrowserVoiceSupport(
  permissionDenied = false
): CoachVoiceCapabilities {
  const ctor = getSpeechRecognitionCtor();
  const ttsSupported = Boolean(getSpeechSynthesisApi());
  const ttsPlatformNotice = ttsSupported
    ? detectPlatformTtsNotice()
    : 'Este navegador o dispositivo no dispone de SpeechSynthesis para lectura en voz alta. Puedes leer o copiar la respuesta completa en pantalla.';

  if (permissionDenied) {
    return {
      speechRecognitionSupported: Boolean(ctor),
      ttsSupported,
      backendVoicePipelineStatus: 'pending_configuration',
      status: 'permission_denied',
      statusLabel: 'Micrófono sin permiso',
      honestNotice:
        'Permiso de micrófono denegado en el navegador. Actívalo en ajustes del sitio o escribe tu consulta normalmente.',
      ttsPlatformNotice,
    };
  }

  if (!ctor) {
    return {
      speechRecognitionSupported: false,
      ttsSupported,
      backendVoicePipelineStatus: 'pending_configuration',
      status: 'unsupported_browser',
      statusLabel: 'Voz opcional · pendiente',
      honestNotice:
        'Dictado por voz opcional: este navegador o entorno no expone SpeechRecognition ni hay transcripción de voz en backend configurada todavía. Puedes escribir con normalidad.',
      ttsPlatformNotice,
    };
  }

  return {
    speechRecognitionSupported: true,
    ttsSupported,
    backendVoicePipelineStatus: 'pending_configuration',
    status: 'ready',
    statusLabel: 'Dictado por voz (beta navegador)',
    honestNotice:
      'Dictado local del navegador disponible bajo demanda; la respuesta se muestra en texto para que puedas revisarla antes de enviarla.',
    ttsPlatformNotice,
  };
}

export function startCoachVoiceDictation(params: {
  lang?: string;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (reason: VoiceInputAvailability, message: string) => void;
  onEnd: () => void;
}): (() => void) | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    const caps = detectBrowserVoiceSupport();
    params.onError('unsupported_browser', caps.honestNotice);
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = params.lang || 'es-ES';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    let transcript = '';
    let isFinal = false;
    for (let i = 0; i < event.results.length; i++) {
      const res = event.results[i];
      if (res?.[0]?.transcript) {
        transcript += res[0].transcript;
      }
      if (res?.isFinal) isFinal = true;
    }
    if (transcript.trim()) {
      params.onTranscript(transcript.trim(), isFinal);
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      params.onError(
        'permission_denied',
        'Permiso de micrófono bloqueado. Habilítalo en tu navegador o escribe tu pregunta directamente.'
      );
      return;
    }
    if (event.error === 'no-speech') {
      params.onError(
        'ready',
        'No detectamos voz clara en el micrófono. Intenta hablar más cerca o escribe tu consulta.'
      );
      return;
    }
    params.onError(
      'backend_pending',
      'La captura de audio no está disponible en este entorno; puedes escribir tu consulta.'
    );
  };

  recognition.onend = () => {
    params.onEnd();
  };

  try {
    recognition.start();
    return () => {
      try {
        recognition.stop();
      } catch {
        // Ignore already-stopped recognition
      }
    };
  } catch {
    params.onError(
      'unsupported_browser',
      'No se pudo iniciar el micrófono en este navegador.'
    );
    return null;
  }
}

/**
 * Prepares markdown, formulas, and special symbols for natural Spanish speech synthesis
 * while preserving paragraph breaks and never truncating content.
 */
export function normalizeTextForSpeech(rawText: string): string {
  if (!rawText) return '';

  return rawText
    .replace(/\r\n?/g, '\n')
    // Convert markdown links [label](url) into readable label
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    // Replace bare URLs so TTS does not spell out characters endlessly
    .replace(/https?:\/\/\S+/g, 'enlace de referencia')
    // Strip code fences and inline markdown formatting without deleting inner text
    .replace(/```[\s\S]*?```/g, (block) =>
      block.replace(/```[a-zA-Z0-9_-]*/g, ' ').replace(/```/g, ' ')
    )
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*[-*•][ \t]+/gm, '')
    .replace(/[*_`~>]/g, ' ')
    // Normalize mathematical & sports notation cleanly for Spanish dictation
    .replace(/\b1RM\b/gi, '1 R M')
    .replace(/≥/g, ' mayor o igual que ')
    .replace(/≤/g, ' menor o igual que ')
    .replace(/≠/g, ' distinto de ')
    .replace(/≈/g, ' aproximadamente ')
    .replace(/±/g, ' más o menos ')
    .replace(/→|->/g, ', luego ')
    .replace(/×/g, ' por ')
    .replace(/÷/g, ' dividido entre ')
    .replace(/\b(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\b/g, '$1 sobre $2')
    .replace(/[|]/g, ', ')
    // Collapse spaces within lines while keeping paragraph boundaries intact
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitLongUnitByWordBoundaries(unit: string, maxChars: number): string[] {
  const words = unit.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const result: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      result.push(current);
      current = word;
    }
  }
  if (current) result.push(current);
  return result;
}

function splitLongSentence(sentence: string, maxChars: number): string[] {
  const trimmed = sentence.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  // Try splitting on clause boundaries (; : , — –) first to preserve natural phrasing
  const clauses = trimmed
    .match(/[^;:,—–]+(?:[;:,—–]+|$)/g)
    ?.map((c) => c.trim())
    .filter(Boolean) || [trimmed];

  const chunks: string[] = [];
  let buffer = '';

  for (const clause of clauses) {
    if (clause.length > maxChars) {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      chunks.push(...splitLongUnitByWordBoundaries(clause, maxChars));
      continue;
    }
    if (!buffer) {
      buffer = clause;
    } else if (buffer.length + 1 + clause.length <= maxChars) {
      buffer = `${buffer} ${clause}`;
    } else {
      chunks.push(buffer);
      buffer = clause;
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

function splitParagraphIntoSentences(paragraph: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (let i = 0; i < paragraph.length; i += 1) {
    const ch = paragraph[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
      let end = i;
      while (end + 1 < paragraph.length && '.!?…'.includes(paragraph[end + 1])) {
        end += 1;
      }
      const nextChar = paragraph[end + 1];
      if (nextChar === undefined || /\s/.test(nextChar)) {
        const piece = paragraph.slice(start, end + 1).trim();
        if (piece) sentences.push(piece);
        start = end + 1;
        i = end;
      }
    }
  }
  const tail = paragraph.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences.length > 0 ? sentences : [paragraph];
}

/**
 * Intelligently segments arbitrarily long responses into browser-safe sequential chunks
 * respecting paragraph, sentence, and word boundaries without ever cutting words or
 * truncating the response to 420 characters.
 */
export function segmentTextForSpeech(
  rawText: string,
  maxChunkChars = DEFAULT_MAX_CHUNK_CHARS
): SpeechSegment[] {
  const safeMax = Math.max(MIN_CHUNK_CHARS, Math.round(maxChunkChars));
  const normalized = normalizeTextForSpeech(rawText);
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const rawSegments: Array<{ paragraphIndex: number; text: string }> = [];

  paragraphs.forEach((paragraph, paragraphIndex) => {
    const sentences = splitParagraphIntoSentences(paragraph);

    let currentBuffer = '';
    for (const sentence of sentences) {
      if (sentence.length > safeMax) {
        if (currentBuffer) {
          rawSegments.push({ paragraphIndex, text: currentBuffer });
          currentBuffer = '';
        }
        const subChunks = splitLongSentence(sentence, safeMax);
        for (const sub of subChunks) {
          rawSegments.push({ paragraphIndex, text: sub });
        }
        continue;
      }

      if (!currentBuffer) {
        currentBuffer = sentence;
      } else if (currentBuffer.length + 1 + sentence.length <= safeMax) {
        currentBuffer = `${currentBuffer} ${sentence}`;
      } else {
        rawSegments.push({ paragraphIndex, text: currentBuffer });
        currentBuffer = sentence;
      }
    }

    if (currentBuffer) {
      rawSegments.push({ paragraphIndex, text: currentBuffer });
    }
  });

  const total = rawSegments.length;
  return rawSegments.map((item, idx) => ({
    index: idx,
    paragraphIndex: item.paragraphIndex,
    text: item.text,
    charLength: item.text.length,
    isLast: idx === total - 1,
  }));
}

export interface CoachSpeechController {
  speak: (rawText: string, options?: SpeakCoachOptions) => boolean;
  pause: () => boolean;
  resume: () => boolean;
  stop: () => void;
  getSnapshot: () => CoachSpeechSnapshot;
  subscribe: (listener: (snapshot: CoachSpeechSnapshot) => void) => () => void;
}

const RECOVERABLE_TTS_ERRORS = new Set([
  'interrupted',
  'audio-busy',
  'network',
  'synthesis-unavailable',
  'synthesis-failed',
]);

export function createCoachSpeechController(): CoachSpeechController {
  const listeners = new Set<(snapshot: CoachSpeechSnapshot) => void>();

  let sessionCounter = 0;
  let activeOptions: SpeakCoachOptions = {};
  let activeLang = 'es-ES';
  let activeRate = 1.0;
  let maxRecoveryRetries = DEFAULT_MAX_RECOVERY_RETRIES;
  let stallTimeoutMs = DEFAULT_STALL_TIMEOUT_MS;
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  let hasFiredStart = false;
  let manualPauseRequested = false;
  let manualStopRequested = false;

  let snapshot: CoachSpeechSnapshot = {
    status: 'idle',
    sessionId: 0,
    messageId: null,
    fullText: '',
    segments: [],
    currentSegmentIndex: 0,
    completedSegmentsCount: 0,
    remainingSegmentsCount: 0,
    totalSegments: 0,
    isLastSegment: false,
    progressPct: 0,
    recoveryAttempts: 0,
    errorMessage: null,
    platformNotice: detectPlatformTtsNotice(),
  };

  const emit = () => {
    const copy: CoachSpeechSnapshot = { ...snapshot };
    listeners.forEach((fn) => {
      try {
        fn(copy);
      } catch {
        // Never allow subscriber errors to disrupt playback queue
      }
    });
    activeOptions.onProgress?.(copy);
  };

  const clearWatchdog = () => {
    if (watchdogTimer !== null) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const updateSnapshot = (patch: Partial<CoachSpeechSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    emit();
  };

  const selectSpanishVoice = (synth: SpeechSynthesis, lang: string): SpeechSynthesisVoice | null => {
    try {
      const voices = synth.getVoices?.() || [];
      if (voices.length === 0) return null;
      const prefix = lang.slice(0, 2).toLowerCase();
      return (
        voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
        null
      );
    } catch {
      return null;
    }
  };

  const failSession = (sessionId: number, message: string) => {
    if (sessionId !== snapshot.sessionId) return;
    clearWatchdog();
    updateSnapshot({
      status: 'error',
      errorMessage: message,
    });
    activeOptions.onError?.(message);
  };

  const armWatchdog = (sessionId: number, segmentIndex: number, textLength: number) => {
    clearWatchdog();
    // Dynamic timeout scaled to fragment length with minimum safety floor
    const estimatedMs = Math.max(
      stallTimeoutMs,
      Math.round((textLength / Math.max(8, 12 * activeRate)) * 1000) + 6_000
    );
    watchdogTimer = setTimeout(() => {
      if (sessionId !== snapshot.sessionId || snapshot.status !== 'playing') return;
      if (snapshot.currentSegmentIndex !== segmentIndex) return;

      const synth = getSpeechSynthesisApi();
      // If browser reports actively speaking & not paused, extend once cautiously
      if (synth && synth.speaking && !synth.paused && snapshot.recoveryAttempts < maxRecoveryRetries) {
        updateSnapshot({ recoveryAttempts: snapshot.recoveryAttempts + 1 });
        armWatchdog(sessionId, segmentIndex, textLength);
        return;
      }

      if (snapshot.recoveryAttempts < maxRecoveryRetries) {
        updateSnapshot({ recoveryAttempts: snapshot.recoveryAttempts + 1 });
        try {
          synth?.cancel();
        } catch {
          // ignore
        }
        speakSegment(sessionId, segmentIndex);
      } else {
        failSession(
          sessionId,
          'La reproducción de voz se detuvo o fue interrumpida por el navegador/sistema. Puedes pulsar Reanudar o leer el texto completo en pantalla.'
        );
      }
    }, estimatedMs);
  };

  const speakSegment = (sessionId: number, segmentIndex: number) => {
    if (sessionId !== snapshot.sessionId) return;
    if (manualStopRequested || manualPauseRequested) return;

    const synth = getSpeechSynthesisApi();
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      updateSnapshot({
        status: 'unsupported',
        errorMessage:
          'SpeechSynthesis no está disponible en este navegador. Lee o copia el texto completo.',
      });
      activeOptions.onError?.('SpeechSynthesis no está disponible.');
      return;
    }

    const segment = snapshot.segments[segmentIndex];
    if (!segment) {
      return;
    }

    const total = snapshot.segments.length;
    const completed = segmentIndex;
    const remaining = Math.max(0, total - completed);
    const progressPct = total > 0 ? Math.min(99, Math.round((completed / total) * 100)) : 0;

    updateSnapshot({
      status: 'playing',
      currentSegmentIndex: segmentIndex,
      completedSegmentsCount: completed,
      remainingSegmentsCount: remaining,
      totalSegments: total,
      isLastSegment: segment.isLast,
      progressPct,
      errorMessage: null,
    });

    const utterance = new SpeechSynthesisUtterance(segment.text);
    utterance.lang = activeLang;
    utterance.rate = activeRate;
    utterance.pitch = 1.0;

    const preferredVoice = selectSpanishVoice(synth, activeLang);
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      if (sessionId !== snapshot.sessionId) return;
      if (!hasFiredStart) {
        hasFiredStart = true;
        activeOptions.onStart?.();
      }
    };

    utterance.onend = () => {
      if (sessionId !== snapshot.sessionId) return;
      clearWatchdog();
      if (manualStopRequested || manualPauseRequested) return;

      const nextIndex = segmentIndex + 1;
      const hasPending = nextIndex < snapshot.segments.length;

      if (hasPending) {
        // Continue sequentially with the next chunk — NEVER mark completed early
        updateSnapshot({
          completedSegmentsCount: nextIndex,
          remainingSegmentsCount: snapshot.segments.length - nextIndex,
          progressPct: Math.min(99, Math.round((nextIndex / snapshot.segments.length) * 100)),
          recoveryAttempts: 0,
        });
        speakSegment(sessionId, nextIndex);
        return;
      }

      // Truly reached the final fragment and zero fragments remain
      updateSnapshot({
        status: 'completed',
        currentSegmentIndex: segmentIndex,
        completedSegmentsCount: snapshot.segments.length,
        remainingSegmentsCount: 0,
        isLastSegment: true,
        progressPct: 100,
        recoveryAttempts: 0,
        errorMessage: null,
      });
      activeOptions.onEnd?.();
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent | Event) => {
      if (sessionId !== snapshot.sessionId) return;
      clearWatchdog();
      if (manualStopRequested || manualPauseRequested) return;

      const errCode =
        typeof (event as SpeechSynthesisErrorEvent)?.error === 'string'
          ? (event as SpeechSynthesisErrorEvent).error
          : 'synthesis-failed';

      // 'canceled' during normal stop/restart is not a user-facing error
      if (errCode === 'canceled' && manualStopRequested) return;

      if (
        RECOVERABLE_TTS_ERRORS.has(errCode) &&
        snapshot.recoveryAttempts < maxRecoveryRetries
      ) {
        updateSnapshot({ recoveryAttempts: snapshot.recoveryAttempts + 1 });
        try {
          synth.cancel();
        } catch {
          // ignore
        }
        speakSegment(sessionId, segmentIndex);
        return;
      }

      failSession(
        sessionId,
        `El motor de voz del navegador reportó una interrupción (${errCode}). Puedes continuar leyendo el texto completo o intentar reanudar.`
      );
    };

    try {
      armWatchdog(sessionId, segmentIndex, segment.charLength);
      synth.speak(utterance);
    } catch {
      clearWatchdog();
      failSession(
        sessionId,
        'No fue posible iniciar la síntesis de voz en este navegador.'
      );
    }
  };

  const stop = () => {
    manualStopRequested = true;
    manualPauseRequested = false;
    clearWatchdog();
    sessionCounter += 1;

    const synth = getSpeechSynthesisApi();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // Ignore browser cancel quirks
      }
    }

    updateSnapshot({
      status: 'idle',
      sessionId: sessionCounter,
      currentSegmentIndex: 0,
      completedSegmentsCount: 0,
      remainingSegmentsCount: 0,
      isLastSegment: false,
      progressPct: 0,
      recoveryAttempts: 0,
      errorMessage: null,
    });
  };

  const speak = (rawText: string, options: SpeakCoachOptions = {}): boolean => {
    const synth = getSpeechSynthesisApi();
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      sessionCounter += 1;
      activeOptions = options;
      updateSnapshot({
        status: 'unsupported',
        sessionId: sessionCounter,
        messageId: options.messageId ?? null,
        fullText: rawText,
        segments: [],
        currentSegmentIndex: 0,
        completedSegmentsCount: 0,
        remainingSegmentsCount: 0,
        totalSegments: 0,
        isLastSegment: false,
        progressPct: 0,
        recoveryAttempts: 0,
        errorMessage:
          'Este navegador no soporta lectura en voz alta (SpeechSynthesis). Puedes leer o copiar el texto completo.',
        platformNotice: detectPlatformTtsNotice(),
      });
      options.onError?.('SpeechSynthesis no soportado.');
      return false;
    }

    const segments = segmentTextForSpeech(
      rawText,
      options.maxChunkChars ?? DEFAULT_MAX_CHUNK_CHARS
    );

    if (segments.length === 0) {
      options.onEnd?.();
      return false;
    }

    // Cancel any previous playback cleanly before starting the new session
    clearWatchdog();
    manualStopRequested = true;
    manualPauseRequested = false;
    try {
      synth.cancel();
    } catch {
      // ignore
    }

    sessionCounter += 1;
    const newSessionId = sessionCounter;
    manualStopRequested = false;
    hasFiredStart = false;
    activeOptions = options;
    activeLang = options.lang || 'es-ES';
    activeRate = Math.max(0.75, Math.min(1.4, options.rate ?? 1.0));
    maxRecoveryRetries = Math.max(0, Math.min(4, options.maxRecoveryRetries ?? DEFAULT_MAX_RECOVERY_RETRIES));
    stallTimeoutMs = Math.max(200, options.stallTimeoutMs ?? DEFAULT_STALL_TIMEOUT_MS);

    snapshot = {
      status: 'playing',
      sessionId: newSessionId,
      messageId: options.messageId ?? null,
      fullText: rawText,
      segments,
      currentSegmentIndex: 0,
      completedSegmentsCount: 0,
      remainingSegmentsCount: segments.length,
      totalSegments: segments.length,
      isLastSegment: segments.length === 1,
      progressPct: 0,
      recoveryAttempts: 0,
      errorMessage: null,
      platformNotice: detectPlatformTtsNotice(),
    };

    speakSegment(newSessionId, 0);
    return true;
  };

  const pause = (): boolean => {
    if (snapshot.status !== 'playing') return false;
    const synth = getSpeechSynthesisApi();
    manualPauseRequested = true;
    clearWatchdog();

    if (synth && typeof synth.pause === 'function') {
      try {
        synth.pause();
      } catch {
        // Fallback: mobile browsers that do not support pause() can resume from currentSegmentIndex
        try {
          synth.cancel();
        } catch {
          // ignore
        }
      }
    }

    updateSnapshot({ status: 'paused' });
    return true;
  };

  const resume = (): boolean => {
    if (snapshot.status !== 'paused' && snapshot.status !== 'error') return false;
    if (snapshot.segments.length === 0) return false;

    const synth = getSpeechSynthesisApi();
    if (!synth) return false;

    manualPauseRequested = false;
    manualStopRequested = false;

    // If native synth is still paused on the active utterance, try native resume first
    if (snapshot.status === 'paused' && synth.paused && typeof synth.resume === 'function') {
      try {
        updateSnapshot({ status: 'playing', errorMessage: null });
        const seg = snapshot.segments[snapshot.currentSegmentIndex];
        if (seg) {
          armWatchdog(snapshot.sessionId, snapshot.currentSegmentIndex, seg.charLength);
        }
        synth.resume();
        return true;
      } catch {
        // Fall through to deterministic re-speak of current segment
      }
    }

    // Resume deterministically from the exact pending fragment (never restarts at fragment 0)
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    const resumeIdx = Math.min(snapshot.currentSegmentIndex, snapshot.segments.length - 1);
    updateSnapshot({ recoveryAttempts: 0, errorMessage: null });
    speakSegment(snapshot.sessionId, resumeIdx);
    return true;
  };

  const getSnapshot = (): CoachSpeechSnapshot => ({ ...snapshot });

  const subscribe = (listener: (snap: CoachSpeechSnapshot) => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    speak,
    pause,
    resume,
    stop,
    getSnapshot,
    subscribe,
  };
}

const defaultCoachSpeechController = createCoachSpeechController();

export function stopCoachSpeech(): void {
  defaultCoachSpeechController.stop();
}

export function pauseCoachSpeech(): boolean {
  return defaultCoachSpeechController.pause();
}

export function resumeCoachSpeech(): boolean {
  return defaultCoachSpeechController.resume();
}

export function getCoachSpeechSnapshot(): CoachSpeechSnapshot {
  return defaultCoachSpeechController.getSnapshot();
}

export function subscribeCoachSpeechState(
  listener: (snapshot: CoachSpeechSnapshot) => void
): () => void {
  return defaultCoachSpeechController.subscribe(listener);
}

export function speakCoachText(
  rawText: string,
  options?: SpeakCoachOptions
): boolean {
  return defaultCoachSpeechController.speak(rawText, options);
}
