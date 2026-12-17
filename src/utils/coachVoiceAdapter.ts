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

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Inspects browser Web Speech / audio readiness cleanly without pretending
 * microphone or backend voice APIs exist when unsupported or unconfigured.
 */
export function detectBrowserVoiceSupport(
  permissionDenied = false
): CoachVoiceCapabilities {
  const ctor = getSpeechRecognitionCtor();
  const ttsSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function';

  if (permissionDenied) {
    return {
      speechRecognitionSupported: Boolean(ctor),
      ttsSupported,
      backendVoicePipelineStatus: 'pending_configuration',
      status: 'permission_denied',
      statusLabel: 'Micrófono sin permiso',
      honestNotice:
        'Permiso de micrófono denegado en el navegador. Actívalo en ajustes del sitio o escribe tu consulta normalmente.',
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

export function stopCoachSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speechSynthesis cancellation quirks
  }
}

export function speakCoachText(
  rawText: string,
  options?: {
    lang?: string;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    options?.onError?.();
    return false;
  }

  const cleanText = rawText
    .replace(/[#*_`>[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);

  if (!cleanText) {
    options?.onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = options?.lang || 'es-ES';
    utterance.rate = Math.max(0.8, Math.min(1.25, options?.rate ?? 1.0));
    utterance.pitch = 1.0;
    utterance.onstart = () => options?.onStart?.();
    utterance.onend = () => options?.onEnd?.();
    utterance.onerror = () => options?.onError?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options?.onError?.();
    return false;
  }
}

