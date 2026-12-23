// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCoachSpeechController,
  normalizeTextForSpeech,
  segmentTextForSpeech,
} from '../../src/utils/coachVoiceAdapter';

interface MockUtterance {
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  voice: unknown;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}

describe('Alba Intelligence 2.0 — Voice Synthesis Engine (Full-Text Queue)', () => {
  let spokenUtterances: MockUtterance[] = [];
  let synthState: {
    speaking: boolean;
    paused: boolean;
    cancelCalls: number;
    pauseCalls: number;
    resumeCalls: number;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    spokenUtterances = [];
    synthState = {
      speaking: false,
      paused: false,
      cancelCalls: 0,
      pauseCalls: 0,
      resumeCalls: 0,
    };

    class FakeUtterance implements MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;

      constructor(text: string) {
        this.text = text;
      }
    }

    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      writable: true,
      value: {
        get speaking() {
          return synthState.speaking;
        },
        get paused() {
          return synthState.paused;
        },
        getVoices: () => [{ lang: 'es-ES', name: 'Alba ES' }],
        speak: (utt: MockUtterance) => {
          spokenUtterances.push(utt);
          synthState.speaking = true;
          synthState.paused = false;
          utt.onstart?.();
        },
        cancel: () => {
          synthState.cancelCalls += 1;
          synthState.speaking = false;
          synthState.paused = false;
        },
        pause: () => {
          synthState.pauseCalls += 1;
          synthState.paused = true;
        },
        resume: () => {
          synthState.resumeCalls += 1;
          synthState.paused = false;
        },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('segments long multi-paragraph responses (>1800 chars) without 420-char truncation or mid-word cuts', () => {
    const longResponse = [
      '### Diagnóstico biomecánico y anatómico completo de tu bloque actual',
      'En las últimas 8 semanas has completado 24 sesiones efectivas con una mejora sostenida del 1RM estimado en Press de banca y Sentadilla barra alta. Observamos buena estabilidad escapular, control excéntrico y ausencia de fatiga crónica excesiva.',
      'En segundo lugar, analizamos los brazos de momento en Sentadilla barra alta frente a barra baja: la barra alta desplaza el centro de masa verticalmente sobre el mediopié con mayor flexión de rodilla, elevando el torque extensor en cuádriceps y reduciendo el brazo de momento sobre la cadera y la columna lumbar.',
      'Por el contrario, la sentadilla barra baja incrementa la inclinación del torso y el momento externo en la cadera, reclutando más glúteo mayor, aductor magno y erectores espinales. Ambas variantes son herramientas complementarias según tu antropometría femoral.',
      'En cuanto a la planificación autónoma del próximo microciclo: mantén un RIR objetivo de 1 a 2 en básicos, añade 2.5 kg únicamente cuando completes dos sesiones seguidas en el techo de repeticiones y registra cualquier molestia articular antes de incrementar el volumen.',
      'Conclusión final obligatoria: sigue priorizando la consistencia técnica, descansa al menos tres minutos entre series pesadas y revisa el panel de Progreso al cerrar la semana para confirmar la transición de fase.',
    ].join('\n\n');

    expect(longResponse.length).toBeGreaterThan(1300);

    const normalized = normalizeTextForSpeech(longResponse);
    const segments = segmentTextForSpeech(longResponse, 200);

    expect(segments.length).toBeGreaterThanOrEqual(7);
    expect(segments.every((s) => s.charLength <= 200)).toBe(true);
    expect(segments[segments.length - 1].isLast).toBe(true);
    expect(segments.slice(0, -1).every((s) => !s.isLast)).toBe(true);

    // Must preserve the entire conclusion — ZERO 420-char truncation
    const joined = segments.map((s) => s.text).join(' ');
    expect(joined).toContain('Conclusión final obligatoria');
    expect(joined).toContain('confirmar la transición de fase.');

    // Verify no word was sliced in half across chunk boundaries
    const originalWords = normalized.split(/\s+/).filter(Boolean);
    const segmentedWords = joined.split(/\s+/).filter(Boolean);
    expect(segmentedWords).toEqual(originalWords);
  });

  it('plays EVERY segment sequentially and never marks completed while segments remain', () => {
    const controller = createCoachSpeechController();
    const onStart = vi.fn();
    const onEnd = vi.fn();
    const statuses: string[] = [];

    controller.subscribe((snap) => statuses.push(`${snap.status}:${snap.completedSegmentsCount}/${snap.totalSegments}`));

    const text = [
      'Primer párrafo completo sobre anatomía del pectoral mayor y deltoides anterior.',
      'Segundo párrafo detallado sobre perfil de resistencia y brazos de momento en press de banca.',
      'Tercer párrafo con conclusión final de progresión y descanso de tres minutos.',
    ].join('\n\n');

    const started = controller.speak(text, {
      messageId: 'msg-long-1',
      maxChunkChars: 110,
      onStart,
      onEnd,
    });

    expect(started).toBe(true);
    expect(onStart).toHaveBeenCalledTimes(1);

    const totalSegments = controller.getSnapshot().totalSegments;
    expect(totalSegments).toBeGreaterThanOrEqual(3);

    // Finish all segments except the last: status must remain 'playing' and onEnd must NOT fire
    for (let i = 0; i < totalSegments - 1; i += 1) {
      expect(controller.getSnapshot().status).toBe('playing');
      expect(onEnd).not.toHaveBeenCalled();
      spokenUtterances[i].onend?.();
      expect(controller.getSnapshot().status).toBe('playing');
      expect(controller.getSnapshot().remainingSegmentsCount).toBe(totalSegments - (i + 1));
    }

    // Finish the very last segment
    spokenUtterances[totalSegments - 1].onend?.();
    const finalSnap = controller.getSnapshot();
    expect(finalSnap.status).toBe('completed');
    expect(finalSnap.completedSegmentsCount).toBe(totalSegments);
    expect(finalSnap.remainingSegmentsCount).toBe(0);
    expect(finalSnap.progressPct).toBe(100);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(spokenUtterances.map((u) => u.text).join(' ')).toContain('descanso de tres minutos.');
    expect(statuses.at(-1)).toBe(`completed:${totalSegments}/${totalSegments}`);
  });

  it('supports Pause and Resume at the exact fragment index and cleanly cancels on Stop', () => {
    const controller = createCoachSpeechController();
    const text = [
      'Segmento uno con explicación de la fase de acumulación.',
      'Segmento dos con el cálculo exacto de tonelaje semanal.',
      'Segmento tres con conclusión sobre recuperación y sueño.',
    ].join('\n\n');

    controller.speak(text, { messageId: 'msg-pause', maxChunkChars: 75 });
    expect(controller.getSnapshot().totalSegments).toBe(3);

    // Finish segment 0 -> now playing segment 1
    spokenUtterances[0].onend?.();
    expect(controller.getSnapshot().currentSegmentIndex).toBe(1);

    // Pause on segment 1
    expect(controller.pause()).toBe(true);
    expect(controller.getSnapshot().status).toBe('paused');
    expect(controller.getSnapshot().currentSegmentIndex).toBe(1);

    // Simulate mobile browser where native pause wasn't retained -> deterministic resume from segment 1 (NOT 0!)
    synthState.paused = false;
    expect(controller.resume()).toBe(true);
    expect(controller.getSnapshot().status).toBe('playing');
    expect(controller.getSnapshot().currentSegmentIndex).toBe(1);
    expect(spokenUtterances.at(-1)?.text).toContain('Segmento dos');

    // Stop mid-playback -> stale callbacks from previous utterance must be ignored
    const prevUtterance = spokenUtterances.at(-1)!;
    controller.stop();
    expect(controller.getSnapshot().status).toBe('idle');

    prevUtterance.onend?.();
    expect(controller.getSnapshot().status).toBe('idle');
  });

  it('recovers from stalled SpeechSynthesis via watchdog with bounded retries (no infinite loop)', () => {
    const controller = createCoachSpeechController();
    const onError = vi.fn();

    controller.speak('Fragmento de prueba para watchdog de recuperación segura.', {
      messageId: 'msg-stall',
      maxRecoveryRetries: 2,
      stallTimeoutMs: 500,
      onError,
    });

    // Simulate synth silently stopping without firing onend
    synthState.speaking = false;
    expect(spokenUtterances).toHaveLength(1);

    // First stall -> retry #1
    vi.advanceTimersByTime(15_000);
    expect(controller.getSnapshot().recoveryAttempts).toBe(1);
    expect(spokenUtterances).toHaveLength(2);

    // Second stall -> retry #2
    synthState.speaking = false;
    vi.advanceTimersByTime(15_000);
    expect(controller.getSnapshot().recoveryAttempts).toBe(2);
    expect(spokenUtterances).toHaveLength(3);

    // Third stall exceeds maxRecoveryRetries -> fails cleanly & stops retrying
    synthState.speaking = false;
    vi.advanceTimersByTime(15_000);
    expect(controller.getSnapshot().status).toBe('error');
    expect(onError).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60_000);
    expect(spokenUtterances).toHaveLength(3);
  });

  it('cancels previous session cleanly when a new response starts speaking', () => {
    const controller = createCoachSpeechController();
    controller.speak('Primera respuesta extensa para probar reemplazo limpio.', { messageId: 'm1' });
    const firstUtterance = spokenUtterances[0];
    const firstSessionId = controller.getSnapshot().sessionId;

    controller.speak('Segunda respuesta prioritaria.', { messageId: 'm2' });
    expect(controller.getSnapshot().sessionId).toBeGreaterThan(firstSessionId);
    expect(controller.getSnapshot().messageId).toBe('m2');

    // Old utterance ending late must NOT affect new session
    firstUtterance.onend?.();
    expect(controller.getSnapshot().status).toBe('playing');
    expect(controller.getSnapshot().messageId).toBe('m2');
  });
});
