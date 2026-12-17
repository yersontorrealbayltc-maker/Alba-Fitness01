import { afterEach, describe, expect, it, vi } from 'vitest';

const { mockGetIdToken } = vi.hoisted(() => ({
  mockGetIdToken: vi.fn(async () => 'test-firebase-token'),
}));

vi.mock('../firebase', () => ({
  auth: {
    currentUser: {
      uid: 'test-user',
      getIdToken: mockGetIdToken,
    },
  },
}));

import {
  requestHybridCoachChat,
  requestHybridCoachChatStream,
} from './albaIntelligenceService';

const CHAT_CONTEXT = {
  displayName: 'Test',
  goalLabel: 'Salud',
  attendanceCount: 0,
  recentSessionDates: [],
  weeklyTargetDays: 3,
  liftLogsCount: 0,
  topLifts: [],
  routinesCount: 0,
  routineNames: [],
  bodyWeightsCount: 0,
  latestBodyWeightKg: null,
  nutritionLogsCount: 0,
  avgDailyCaloriesKcal: null,
  todayMealsCount: 0,
  todayCaloriesKcal: 0,
  todayProteinG: 0,
  activePrograms: [],
  routineDetails: [],
  coachMemory: null,
};

describe('requestHybridCoachChat — manejo de respuestas HTTP 200 no JSON y reintentos', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    mockGetIdToken.mockClear();
  });

  it('reintenta cuando recibe HTTP 200 text/html y devuelve la respuesta válida de Gemini en el segundo intento', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('<!doctype html><html><body>Proxy</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            answer: 'Entrenar descalzo mejora la propiocepción si la transición es gradual.',
            modelUsed: 'gemini-4-hydrogen',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      );

    vi.stubGlobal('fetch', fetchMock);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await requestHybridCoachChat({
      message: '¿Cuáles son los beneficios de entrenar descalzo?',
      conversationHistory: [{ role: 'user', content: '¿Qué pasa si entreno descalzo?' }],
      chatContext: CHAT_CONTEXT,
      adaptationsByProgramId: {},
      routines: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(1, false);
    expect(mockGetIdToken).toHaveBeenNthCalledWith(2, true);
    expect(warnSpy).toHaveBeenCalled();
    expect(res.sourceMode).toBe('gemini_hybrid');
    expect(res.answer).toContain('propiocepción');
  });

  it('si los dos intentos devuelven HTTP 200 HTML, reporta invalid_response con detalle real y responde el seguimiento', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response('<html>bad proxy</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const res = await requestHybridCoachChat({
      message: 'y cuáles serían los beneficios',
      conversationHistory: [
        { role: 'user', content: 'que pasa si entreno descalso' },
        { role: 'assistant', content: 'Respuesta previa de Gemini' },
      ],
      chatContext: CHAT_CONTEXT,
      adaptationsByProgramId: {},
      routines: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.sourceMode).toBe('local_deterministic');
    expect(res.degradedReason).toBe('invalid_response');
    expect(res.honestNotice).toContain('HTTP 200, text/html, cuerpo no JSON');
    expect(res.honestNotice).not.toContain('error temporal en el servidor');
    expect(res.answer).toMatch(/Beneficios/);
  });

  it('consume eventos SSE progresivamente y respeta la cancelación sin simular respaldo falso', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const encoder = new TextEncoder();
    const sseChunks = [
      'event: meta\ndata: {"detectedTopicId":"hypertrophy","detectedTopicLabel":"Hipertrofia"}\n\n',
      'event: delta\ndata: {"text":"Entrenar con buen rango "}\n\n',
      'event: delta\ndata: {"text":"estimula la hipertrofia."}\n\n',
      'event: done\ndata: {"ok":true,"answer":"Entrenar con buen rango estimula la hipertrofia.","detectedTopicId":"hypertrophy","detectedTopicLabel":"Hipertrofia","modelUsed":"gemini-4-hydrogen"}\n\n',
    ];
    const streamBody = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of sseChunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(streamBody, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
        })
      )
    );

    const streamedChunks: string[] = [];
    let metaTopic = '';
    const streamRes = await requestHybridCoachChatStream({
      message: '¿Cómo optimizar la hipertrofia?',
      conversationHistory: [],
      chatContext: CHAT_CONTEXT,
      adaptationsByProgramId: {},
      routines: [],
      onMeta: (m) => {
        metaTopic = m.detectedTopicId;
      },
      onDelta: (delta) => streamedChunks.push(delta),
    });

    expect(metaTopic).toBe('hypertrophy');
    expect(streamedChunks.join('')).toBe('Entrenar con buen rango estimula la hipertrofia.');
    expect(streamRes.sourceMode).toBe('gemini_hybrid');

    const abortController = new AbortController();
    abortController.abort();
    await expect(
      requestHybridCoachChatStream({
        message: 'Pregunta cancelada',
        conversationHistory: [],
        chatContext: CHAT_CONTEXT,
        adaptationsByProgramId: {},
        routines: [],
        signal: abortController.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
