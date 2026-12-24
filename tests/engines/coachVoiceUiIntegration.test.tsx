// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createCoachSpeechController,
  stopCoachSpeech,
} from '../../src/utils/coachVoiceAdapter';
import { AlbaIntelligenceHub } from '../../src/components/AlbaIntelligenceHub';
import type { AlbaCoachThread, UserProfile } from '../../src/types';

vi.mock('../../src/services/albaIntelligenceService', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/albaIntelligenceService')>(
    '../../src/services/albaIntelligenceService'
  );
  return {
    ...actual,
    requestHybridCoachChatStream: vi.fn(),
  };
});

import { requestHybridCoachChatStream } from '../../src/services/albaIntelligenceService';

class MockSpeechSynthesisUtterance {
  text: string;
  lang = 'es-ES';
  rate = 1;
  pitch = 1;
  voice: SpeechSynthesisVoice | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((ev: { error: string }) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

function installMockSpeechSynthesis(options?: {
  autoComplete?: boolean;
  failWithErrorCode?: string;
}) {
  const spoken: MockSpeechSynthesisUtterance[] = [];
  const cancel = vi.fn();
  const pause = vi.fn();
  const resume = vi.fn();

  const mockSynth = {
    speaking: false,
    paused: false,
    pending: false,
    getVoices: () => [{ lang: 'es-ES', name: 'Spanish Test Voice' } as SpeechSynthesisVoice],
    cancel,
    pause,
    resume,
    speak: vi.fn((utt: MockSpeechSynthesisUtterance) => {
      spoken.push(utt);
      mockSynth.speaking = true;
      utt.onstart?.();
      if (options?.failWithErrorCode) {
        mockSynth.speaking = false;
        utt.onerror?.({ error: options.failWithErrorCode });
      } else if (options?.autoComplete) {
        mockSynth.speaking = false;
        utt.onend?.();
      }
    }),
  };

  Object.defineProperty(window, 'speechSynthesis', {
    value: mockSynth,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
    value: MockSpeechSynthesisUtterance,
    configurable: true,
    writable: true,
  });

  return { mockSynth, spoken, cancel, pause, resume };
}

function uninstallSpeechSynthesis() {
  Object.defineProperty(window, 'speechSynthesis', {
    value: undefined,
    configurable: true,
    writable: true,
  });
}

const TEST_PROFILE: UserProfile = {
  uid: 'voice_user_1',
  displayName: 'Ana',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '09:00',
  lastAttendanceDate: '',
};

const baseHubProps = {
  profile: TEST_PROFILE,
  routines: [],
  trainingPrograms: [],
  logs: [],
  liftLogs: [],
  weights: [],
  nutritionLogs: [],
  coachMemory: null,
  coachThreads: [] as AlbaCoachThread[],
  coachLibrary: [],
  onOpenWizard: vi.fn(),
  onOpenAlbaForm: vi.fn(),
  onUpdateRoutine: vi.fn().mockResolvedValue(undefined),
  onSaveTrainingProgram: vi.fn().mockResolvedValue(undefined),
  onDeleteProgram: vi.fn().mockResolvedValue(undefined),
  onSaveCoachMemory: vi.fn().mockResolvedValue(undefined),
  onClearCoachMemory: vi.fn().mockResolvedValue(undefined),
  onApplyAdaptation: vi.fn().mockResolvedValue(undefined),
};

function makeChatResponse(answer: string) {
  return {
    answer,
    groundedFactsUsed: [],
    missingDataNotices: [],
    detectedTopicId: 'routine_adjustment' as const,
    detectedTopicLabel: 'Entrenamiento',
    guidanceMode: 'personalized' as const,
    isSportsRelated: true,
    safetyLevel: 'bajo' as const,
    evidenceTierSummary: 'evidencia_solida' as const,
    memoryConsentRequired: false,
    topicShift: null,
    evidenceIds: [],
    evidenceDetails: [],
    externalSources: [],
    suggestedActions: [],
    sourceMode: 'local_deterministic' as const,
    modelUsed: 'deterministic_engine',
    honestNotice: 'Test mode',
  };
}

beforeEach(() => {
  localStorage.clear();
  stopCoachSpeech();
  vi.clearAllMocks();
});

afterEach(() => {
  stopCoachSpeech();
  cleanup();
});

describe('Alba Coach Voice — Service & UI Integration (All 11 Scenarios)', () => {
  it('1) Persists voice preference ON/OFF in localStorage across mounts', () => {
    installMockSpeechSynthesis();
    const { unmount } = render(<AlbaIntelligenceHub {...baseHubProps} />);

    const toggle = screen.getByTestId('coach-voice-mode-toggle');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('alba_coach_voice_mode')).toBe('acompanamiento');

    unmount();
    render(<AlbaIntelligenceHub {...baseHubProps} />);
    expect(screen.getByTestId('coach-voice-mode-toggle').getAttribute('aria-pressed')).toBe('true');
  });

  it('2 & 3) Auto-speaks full completed answer ONLY when voice preference is ON (and stays silent when OFF)', async () => {
    const { spoken } = installMockSpeechSynthesis();
    vi.mocked(requestHybridCoachChatStream).mockResolvedValue(
      makeChatResponse('Respuesta verificada completa para escuchar.')
    );

    render(<AlbaIntelligenceHub {...baseHubProps} />);

    // Preference OFF -> does NOT auto-speak
    const input = screen.getByPlaceholderText(/Pregunta sin tabúes/i);
    fireEvent.change(input, { target: { value: '¿Cómo voy esta semana?' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Respuesta verificada completa/i)).toBeTruthy();
    });
    expect(spoken).toHaveLength(0);

    // Turn preference ON -> next completed answer auto-speaks automatically
    fireEvent.click(screen.getByTestId('coach-voice-mode-toggle'));
    fireEvent.change(input, { target: { value: 'Dame mi recomendación hoy' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    await waitFor(() => {
      expect(spoken.length).toBeGreaterThan(0);
    });
    expect(screen.getByTestId('coach-audio-control-bar').getAttribute('data-speech-status')).toBe(
      'playing'
    );
  });

  it('4) Manual "Escuchar" button on assistant message plays, pauses, and resumes', async () => {
    const { spoken } = installMockSpeechSynthesis();
    vi.mocked(requestHybridCoachChatStream).mockResolvedValue(
      makeChatResponse('Explicación técnica detallada del empuje.')
    );

    render(<AlbaIntelligenceHub {...baseHubProps} />);
    const input = screen.getByPlaceholderText(/Pregunta sin tabúes/i);
    fireEvent.change(input, { target: { value: 'Explícame el press banca' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    const listenBtn = await screen.findByRole('button', { name: /Escuchar/i });
    fireEvent.click(listenBtn);

    expect(spoken).toHaveLength(1);
    expect(screen.getByTestId('coach-audio-control-bar').getAttribute('data-speech-status')).toBe(
      'playing'
    );

    fireEvent.click(screen.getByRole('button', { name: /Pausar lectura/i }));
    expect(screen.getByTestId('coach-audio-control-bar').getAttribute('data-speech-status')).toBe(
      'paused'
    );

    fireEvent.click(screen.getByRole('button', { name: /Reanudar lectura/i }));
    expect(screen.getByTestId('coach-audio-control-bar').getAttribute('data-speech-status')).toBe(
      'playing'
    );
  });

  it('5 & 11) Long multi-paragraph response plays ALL chunks and only marks completed on final onend; same messageId never double-plays', () => {
    const { spoken } = installMockSpeechSynthesis();
    const ctrl = createCoachSpeechController();

    const longText = [
      'Primer párrafo completo con análisis anatómico detallado del pectoral mayor, deltoides anterior y tríceps braquial en el press de banca horizontal.',
      'Segundo párrafo sobre biomecánica del brazo de momento externo, retracción escapular y estabilidad lumbar con técnica controlada y RIR de dos.',
      'Tercer párrafo de conclusión final con recomendaciones prácticas de progresión conservadora y descanso entre series de tres minutos completos.',
    ].join('\n\n');

    expect(ctrl.speak(longText, { messageId: 'msg_long_1', maxChunkChars: 140 })).toBe(true);
    const total = ctrl.getSnapshot().totalSegments;
    expect(total).toBeGreaterThanOrEqual(3);

    // Calling speak again for the exact same messageId while playing must NOT duplicate playback
    expect(ctrl.speak(longText, { messageId: 'msg_long_1', maxChunkChars: 140 })).toBe(true);
    expect(spoken).toHaveLength(1);

    // Finish all fragments except the last -> status MUST remain 'playing', never 'completed' early
    for (let i = 0; i < total - 1; i += 1) {
      spoken[i].onend?.();
      expect(ctrl.getSnapshot().status).toBe('playing');
      expect(ctrl.getSnapshot().remainingSegmentsCount).toBe(total - (i + 1));
    }

    // Final segment ends -> NOW status becomes 'completed' with 0 remaining
    spoken[total - 1].onend?.();
    expect(ctrl.getSnapshot().status).toBe('completed');
    expect(ctrl.getSnapshot().remainingSegmentsCount).toBe(0);
    expect(ctrl.getSnapshot().progressPct).toBe(100);
  });

  it('6) Synthesis error surfaces visible error state in UI while keeping full text readable', async () => {
    installMockSpeechSynthesis({ failWithErrorCode: 'language-unavailable' });
    vi.mocked(requestHybridCoachChatStream).mockResolvedValue(
      makeChatResponse('Texto íntegro visible aunque falle el sintetizador.')
    );

    render(<AlbaIntelligenceHub {...baseHubProps} />);
    const input = screen.getByPlaceholderText(/Pregunta sin tabúes/i);
    fireEvent.change(input, { target: { value: 'Dame recomendaciones' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    const listenBtn = await screen.findByRole('button', { name: /Escuchar/i });
    fireEvent.click(listenBtn);

    await waitFor(() => {
      const bar = screen.getByTestId('coach-audio-control-bar');
      expect(bar.getAttribute('data-speech-status')).toBe('error');
    });
    expect(screen.getByText(/Texto íntegro visible aunque falle el sintetizador/i)).toBeTruthy();
  });

  it('7) Unsupported browser (no SpeechSynthesis) visibly renders unsupported state instead of hiding it', async () => {
    uninstallSpeechSynthesis();
    vi.mocked(requestHybridCoachChatStream).mockResolvedValue(
      makeChatResponse('Respuesta visible sin soporte TTS.')
    );

    render(<AlbaIntelligenceHub {...baseHubProps} />);
    const input = screen.getByPlaceholderText(/Pregunta sin tabúes/i);
    fireEvent.change(input, { target: { value: 'Prueba sin soporte' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    const listenBtn = await screen.findByRole('button', { name: /Escuchar/i });
    fireEvent.click(listenBtn);

    await waitFor(() => {
      const bar = screen.getByTestId('coach-audio-control-bar');
      expect(bar.getAttribute('data-speech-status')).toBe('unsupported');
    });
    expect(screen.getByText(/Voz no compatible en este navegador/i)).toBeTruthy();
    expect(screen.getByText(/Respuesta visible sin soporte TTS/i)).toBeTruthy();
  });

  it('8) Autoplay blocked surfaces "Tocar para reproducir" CTA and recovers playback on tap', async () => {
    let blockFirst = true;
    const spoken: MockSpeechSynthesisUtterance[] = [];
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        speaking: false,
        paused: false,
        getVoices: () => [],
        cancel: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        speak: vi.fn((utt: MockSpeechSynthesisUtterance) => {
          spoken.push(utt);
          if (blockFirst) {
            blockFirst = false;
            utt.onerror?.({ error: 'not-allowed' });
          } else {
            utt.onstart?.();
          }
        }),
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: MockSpeechSynthesisUtterance,
      configurable: true,
      writable: true,
    });

    localStorage.setItem('alba_coach_voice_mode', 'acompanamiento');
    vi.mocked(requestHybridCoachChatStream).mockResolvedValue(
      makeChatResponse('Respuesta que fue bloqueada por política de autoplay.')
    );

    render(<AlbaIntelligenceHub {...baseHubProps} />);
    const input = screen.getByPlaceholderText(/Pregunta sin tabúes/i);
    fireEvent.change(input, { target: { value: 'Háblame del descanso' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    const cta = await screen.findByTestId('coach-audio-autoplay-cta');
    expect(screen.getByTestId('coach-audio-control-bar').getAttribute('data-speech-status')).toBe(
      'autoplay_blocked'
    );

    fireEvent.click(cta);
    await waitFor(() => {
      expect(screen.getByTestId('coach-audio-control-bar').getAttribute('data-speech-status')).toBe(
        'playing'
      );
    });
  });

  it('9) Cancelled/aborted request NEVER triggers speech playback', async () => {
    const { spoken } = installMockSpeechSynthesis();
    localStorage.setItem('alba_coach_voice_mode', 'acompanamiento');
    vi.mocked(requestHybridCoachChatStream).mockRejectedValue(
      new DOMException('Consulta cancelada.', 'AbortError')
    );

    render(<AlbaIntelligenceHub {...baseHubProps} />);
    const input = screen.getByPlaceholderText(/Pregunta sin tabúes/i);
    fireEvent.change(input, { target: { value: 'Pregunta cancelada' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Consulta cancelada/i)).toBeTruthy();
    });
    expect(spoken).toHaveLength(0);
  });

  it('10) Starting a new conversation stops active audio immediately and does not re-read old threads', async () => {
    const { spoken, cancel } = installMockSpeechSynthesis();
    localStorage.setItem('alba_coach_voice_mode', 'acompanamiento');
    vi.mocked(requestHybridCoachChatStream).mockResolvedValue(
      makeChatResponse('Respuesta activa reproduciéndose ahora.')
    );

    render(<AlbaIntelligenceHub {...baseHubProps} />);
    const input = screen.getByPlaceholderText(/Pregunta sin tabúes/i);
    fireEvent.change(input, { target: { value: 'Inicia explicación larga' } });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    await waitFor(() => {
      expect(spoken.length).toBeGreaterThan(0);
    });

    const newChatBtn = screen.getByRole('button', { name: /Nueva conversación/i });
    fireEvent.click(newChatBtn);

    expect(cancel).toHaveBeenCalled();
    expect(screen.queryByTestId('coach-audio-control-bar')).toBeNull();
  });

  it('Layer 2 server TTS fallback plays via HTML5 Audio when SpeechSynthesis is unavailable', async () => {
    uninstallSpeechSynthesis();
    const playMock = vi.fn().mockResolvedValue(undefined);
    const createdAudios: Array<{ onended: (() => void) | null }> = [];

    class MockAudio {
      src: string;
      duration = 4;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeupdate: (() => void) | null = null;
      play = playMock;
      pause = vi.fn();

      constructor(src: string) {
        this.src = src;
        createdAudios.push(this);
      }
    }

    Object.defineProperty(globalThis, 'Audio', {
      value: MockAudio,
      configurable: true,
      writable: true,
    });

    const ctrl = createCoachSpeechController();
    const started = ctrl.speak('Audio sintetizado por servidor.', {
      messageId: 'msg_server_tts',
      allowServerFallback: true,
      requestServerTts: vi.fn().mockResolvedValue({
        mimeType: 'audio/wav',
        audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=',
      }),
    });

    expect(started).toBe(true);
    await waitFor(() => {
      expect(ctrl.getSnapshot().status).toBe('playing');
      expect(ctrl.getSnapshot().audioSource).toBe('server_tts');
    });

    createdAudios[0]?.onended?.();
    expect(ctrl.getSnapshot().status).toBe('completed');
    expect(ctrl.getSnapshot().progressPct).toBe(100);
  });
});
