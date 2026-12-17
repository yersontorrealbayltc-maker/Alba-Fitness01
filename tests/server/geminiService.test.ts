import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const genaiMocks = vi.hoisted(() => ({
  generateContent: vi.fn(),
  generateContentStream: vi.fn(),
  list: vi.fn(),
}));

const firebaseAdminMocks = vi.hoisted(() => ({
  db: null as any,
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = {
      generateContent: genaiMocks.generateContent,
      generateContentStream: genaiMocks.generateContentStream,
      list: genaiMocks.list,
    };
  },
  Type: {
    OBJECT: 'OBJECT',
    STRING: 'STRING',
    NUMBER: 'NUMBER',
    BOOLEAN: 'BOOLEAN',
    ARRAY: 'ARRAY',
  },
  ThinkingLevel: {
    MINIMAL: 'MINIMAL',
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH',
  },
}));

vi.mock('../../server/firebaseAdmin', () => ({
  getAdminFirestore: () => firebaseAdminMocks.db,
}));

import {
  analyzeFoodImageWithGemini,
  askAlbaIntelligenceCoach,
  classifyGeminiError,
  consumeUserAiQuota,
  createAlbaMetaStreamSplitter,
  diagnoseGeminiModelSetup,
  estimateGeminiUsageCostUsd,
  explainTrainingProgramWithGemini,
  GEMINI_AUTO_FALLBACK_ENABLED,
  GEMINI_MODELS,
  getGeminiApiKey,
  getUserAiQuotaStatus,
  isGeminiConfigured,
  listAvailableGeminiModels,
  parseAlbaStreamMetaBlock,
  parseGeminiJsonPayload,
  sanitizeSecretFreeError,
  streamChatWithAlbaIntelligence,
  validateAndNormalizeGeminiFoodPayload,
  verifyGeminiConnection,
} from '../../server/geminiService';

function makeQuotaMockDb() {
  const store = new Map<string, any>();
  const usageLogs: any[] = [];
  return {
    collection: (col: string) => ({
      doc: (id: string) => ({
        path: `${col}/${id}`,
        get: async () => ({
          exists: store.has(`${col}/${id}`),
          data: () => store.get(`${col}/${id}`),
        }),
      }),
      add: async (entry: any) => {
        usageLogs.push(entry);
      },
    }),
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: { path: string }) => ({
          exists: store.has(ref.path),
          data: () => store.get(ref.path),
        }),
        set: (ref: { path: string }, data: any) => {
          store.set(ref.path, { ...(store.get(ref.path) || {}), ...data });
        },
      };
      return fn(tx);
    },
    _usageLogs: usageLogs,
  };
}

describe('geminiService core helpers, errors, and quotas', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv };
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContentStream.mockReset();
    genaiMocks.list.mockReset();
    firebaseAdminMocks.db = makeQuotaMockDb();
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('checks API key config and redacts secrets from errors', () => {
    delete process.env.GEMINI_API_KEY;
    expect(getGeminiApiKey()).toBe('');
    expect(isGeminiConfigured()).toBe(false);

    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
    expect(isGeminiConfigured()).toBe(false);

    process.env.GEMINI_API_KEY = 'AIzaSyFakeKeyForTesting1234567890';
    expect(isGeminiConfigured()).toBe(true);

    const scrubbed = sanitizeSecretFreeError(
      new Error(
        'Failed with AIzaSyFakeKeyForTesting1234567890 Bearer tok123 sk_test_12345abc whsec_secret_999 ' +
          'https://api.example.com/v1?api_key=my_hidden_key&token=tok999 ' +
          '-----BEGIN PRIVATE KEY-----MIIEvQIBADAN-----END PRIVATE KEY-----\n    at Object.run (/app/server.ts:10:5)'
      )
    );
    expect(scrubbed).not.toContain('AIzaSy');
    expect(scrubbed).not.toContain('sk_test_12345abc');
    expect(scrubbed).not.toContain('whsec_secret_999');
    expect(scrubbed).not.toContain('my_hidden_key');
    expect(scrubbed).not.toContain('tok999');
    expect(scrubbed).not.toContain('BEGIN PRIVATE KEY');
    expect(scrubbed).not.toContain('Object.run');
    expect(scrubbed).toContain('[REDACTED_KEY]');
    expect(scrubbed).toContain('Bearer [REDACTED]');
    expect(scrubbed).toContain('[REDACTED_STRIPE_KEY]');
    expect(scrubbed).toContain('[REDACTED_WEBHOOK_SECRET]');
    expect(scrubbed).toContain('[REDACTED_PRIVATE_KEY]');
  });

  it('classifies all Gemini error categories and estimates token cost', () => {
    expect(classifyGeminiError(new Error('GEMINI_NOT_CONFIGURED')).category).toBe('not_configured');
    expect(classifyGeminiError(new Error('401 API key not valid')).category).toBe('auth');
    expect(classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED')).category).toBe('quota');
    expect(classifyGeminiError(new Error('504 DEADLINE_EXCEEDED')).category).toBe('timeout');
    expect(classifyGeminiError(new Error('503 UNAVAILABLE')).category).toBe('unavailable');
    expect(classifyGeminiError(new Error('404 NOT_FOUND model')).category).toBe('model_not_found');
    expect(classifyGeminiError(new Error('400 INVALID_ARGUMENT')).category).toBe('bad_request');
    expect(classifyGeminiError(new Error('ECONNRESET')).category).toBe('unavailable');
    expect(classifyGeminiError(new Error('unexpected glitch')).category).toBe('unknown');

    const cost = estimateGeminiUsageCostUsd({
      promptTokenCount: 1000,
      candidatesTokenCount: 500,
      totalTokenCount: 1500,
    });
    expect(cost.totalTokens).toBe(1500);
    expect(cost.estimatedCostUsd).toBeGreaterThan(0);
  });

  it('parses and validates food JSON payloads and handles invalid JSON', () => {
    expect(() => parseGeminiJsonPayload('', 'test')).toThrow('GEMINI_INVALID_JSON');
    expect(() => parseGeminiJsonPayload('{bad json', 'test')).toThrow('GEMINI_INVALID_JSON');
    expect(parseGeminiJsonPayload<{ ok: boolean }>('{"ok":true}', 'test')).toEqual({ ok: true });

    expect(() => validateAndNormalizeGeminiFoodPayload('bad')).toThrow('JSON válido');
    expect(() => validateAndNormalizeGeminiFoodPayload('{"items":[]}')).toThrow('No se detectaron');
    expect(() => validateAndNormalizeGeminiFoodPayload('{"items":[{"name":""}]}')).toThrow('vacía');

    const food = validateAndNormalizeGeminiFoodPayload(
      JSON.stringify({
        dishTitle: 'Pollo con arroz',
        items: [
          {
            name: 'Pechuga de pollo',
            searchQuery: 'cooked chicken breast',
            estimatedGrams: 180,
            confidence: 'high',
            caloriesKcal: 297,
            proteinG: 55,
            carbsG: 0,
            fatG: 6.5,
            fiberG: 0,
            sodiumMg: 120,
            sugarsG: 0,
          },
          {
            name: 'Arroz blanco',
            estimatedGrams: 150,
            confidence: 'low',
            caloriesKcal: 195,
            proteinG: 4,
            carbsG: 42,
            fatG: 0.4,
            fiberG: 0.6,
            sodiumMg: 2,
            sugarsG: 0.1,
          },
        ],
      })
    );
    expect(food.items).toHaveLength(2);
    expect(food.items[0].confidence).toBe('alta');
    expect(food.items[1].confidence).toBe('baja');
  });

  it('enforces per-minute and daily AI user quotas via Firestore transaction', async () => {
    const uid = 'quota-user-1';
    const now = Date.UTC(2026, 2, 10, 12, 0, 0);

    const initial = await getUserAiQuotaStatus(uid, now);
    expect(initial.dailyUsed).toBe(0);

    for (let i = 0; i < 6; i++) {
      await consumeUserAiQuota(uid, now + i * 100);
    }
    await expect(consumeUserAiQuota(uid, now + 700)).rejects.toThrow('RATE_LIMIT_MINUTE');

    // Window resets after 60s
    const afterMinute = await consumeUserAiQuota(uid, now + 65_000);
    expect(afterMinute.dailyUsed).toBe(7);
  });
});

describe('geminiService diagnostics, vision, coach & training explanation (mocked @google/genai)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv };
    genaiMocks.generateContent.mockReset();
    genaiMocks.list.mockReset();
    firebaseAdminMocks.db = makeQuotaMockDb();
    process.env.ALBA_DISABLE_EXTERNAL_LOOKUP = '1';
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('lists available models and diagnoses configured model honestly without auto-fallback', async () => {
    expect(GEMINI_AUTO_FALLBACK_ENABLED).toBe(false);
    delete process.env.GEMINI_API_KEY;
    const unconfList = await listAvailableGeminiModels();
    expect(unconfList.configured).toBe(false);
    const unconfDiag = await diagnoseGeminiModelSetup();
    expect(unconfDiag.configured).toBe(false);
    expect(unconfDiag.capabilities.structuredJsonSupported).toBe('not_tested');

    process.env.GEMINI_API_KEY = 'AIzaSyFakeKeyForTesting1234567890';
    genaiMocks.list.mockResolvedValueOnce(
      (async function* () {
        yield {
          name: `models/${GEMINI_MODELS.COACH}`,
          displayName: 'Gemini Coach',
          supportedActions: ['generateContent'],
        };
      })()
    );
    const listed = await listAvailableGeminiModels();
    expect(listed.ok).toBe(true);
    expect(listed.models[0].id).toBe(GEMINI_MODELS.COACH);

    // Diagnostic with 503 failure marks structuredJsonSupported = not_tested (never incompatible)
    const diag503 = await diagnoseGeminiModelSetup({
      runLiveProbe: true,
      deps: {
        isConfigured: () => true,
        listModels: async () => listed,
        runJsonProbe: async () => {
          throw new Error('503 UNAVAILABLE');
        },
      },
    });
    expect(diag503.capabilities.generateContentTested).toBe(true);
    expect(diag503.capabilities.generateContentSucceeded).toBe(false);
    expect(diag503.capabilities.structuredJsonSupported).toBe('not_tested');

    // Diagnostic with live probe skipped
    const diagSkipped = await diagnoseGeminiModelSetup({
      runLiveProbe: false,
      deps: { isConfigured: () => true, listModels: async () => listed },
    });
    expect(diagSkipped.liveProbe.executed).toBe(false);

    // Diagnostic with valid JSON
    const diagOk = await diagnoseGeminiModelSetup({
      runLiveProbe: true,
      deps: {
        isConfigured: () => true,
        listModels: async () => listed,
        runJsonProbe: async () => ({ text: '{"ok": true}' }),
      },
    });
    expect(diagOk.capabilities.structuredJsonSupported).toBe('supported');
    expect(diagOk.liveProbe.connected).toBe(true);
  });

  it('verifies connection, analyzes food images, explains training programs, and answers coach questions', async () => {
    delete process.env.GEMINI_API_KEY;
    expect((await verifyGeminiConnection()).configured).toBe(false);

    process.env.GEMINI_API_KEY = 'AIzaSyFakeKeyForTesting1234567890';
    genaiMocks.generateContent.mockResolvedValueOnce({ text: 'OK' });
    const conn = await verifyGeminiConnection();
    expect(conn.connected).toBe(true);

    // Invalid mime / empty base64 validation
    await expect(
      analyzeFoodImageWithGemini({ uid: 'u1', imageBase64: 'abc', mimeType: 'image/gif' })
    ).rejects.toThrow('INVALID_IMAGE');

    // Successful food analysis
    genaiMocks.generateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        dishTitle: 'Bowl Proteico',
        notes: 'Estimación visual',
        items: [{ name: 'Salmón', estimatedGrams: 150, confidence: 'alta', caloriesKcal: 310, proteinG: 30, carbsG: 0, fatG: 20, fiberG: 0, sodiumMg: 90, sugarsG: 0 }],
      }),
      usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 100 },
    });
    const foodRes = await analyzeFoodImageWithGemini({
      uid: 'u1',
      imageBase64: 'data:image/jpeg;base64,/9j/4AAQ',
      mimeType: 'image/jpeg',
      hintText: 'almuerzo',
    });
    expect(foodRes.dishTitle).toBe('Bowl Proteico');

    // Training program explanation
    genaiMocks.generateContent.mockResolvedValueOnce({
      text: 'Este bloque prioriza la progresión segura de carga.',
      usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 80 },
    });
    const expRes = await explainTrainingProgramWithGemini({
      uid: 'u1',
      programTitle: 'Fuerza 4d',
      disciplineId: 'strength',
      objectiveLabel: 'Fuerza máxima',
      methodologyLabel: 'Torso/Pierna',
      evaluatedLevel: 'intermediate',
      periodization: { durationWeeks: 6 },
      prerequisiteSummary: 'Base sólida',
      missingPrerequisites: [],
      sessions: [{ title: 'Torso', dayRoleLabel: 'Día 1', exercises: ['Press Banca 4x5'] }],
      evidenceSummaries: [],
    });
    expect(expRes.explanation).toContain('progresión');

    // Coach chat via askAlbaIntelligenceCoach
    await expect(
      askAlbaIntelligenceCoach({
        uid: 'u1',
        question: 'hi',
        context: { displayName: 'Alba', goal: 'strength', level: 'intermediate' } as any,
      })
    ).rejects.toThrow('INVALID_QUESTION');

    genaiMocks.generateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        answer: 'Para ganar fuerza en press banca, mantén 2–3 minutos de descanso entre series pesadas.',
        groundedFactsUsed: ['Nivel intermedio', 'Meta fuerza'],
        evidenceIds: ['schoenfeld-2016-rest'],
        suggestedActions: [{ type: 'open_stats', label: 'Ver progreso' }],
      }),
      usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 120 },
    });
    const coachRes = await askAlbaIntelligenceCoach({
      uid: 'u1',
      question: '¿Cuánto descansar entre series pesadas de press banca?',
      context: {
        displayName: 'Alba',
        goalLabel: 'Fuerza máxima',
        attendanceCount: 10,
        recentSessionDates: ['2026-03-08'],
        weeklyTargetDays: 4,
        liftLogsCount: 12,
        topLifts: [{ exerciseName: 'Press Banca', weightKg: 90, reps: 5, dateKey: '2026-03-08' }],
        routinesCount: 2,
        routineNames: ['Torso', 'Pierna'],
        bodyWeightsCount: 3,
        latestBodyWeightKg: 74,
        nutritionLogsCount: 5,
        avgDailyCaloriesKcal: 2400,
      },
    });
    expect(coachRes.answer).toContain('descanso');
    expect(coachRes.groundedFactsUsed).toContain('Nivel intermedio');
  });

  it('separa chunks fragmentados con <<<ALBA_META>>> sin filtrar JSON al texto visible y soporta streaming/cancelación', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSyFakeKeyForTesting1234567890';
    let emitted = '';
    const splitter = createAlbaMetaStreamSplitter((chunk) => {
      emitted += chunk;
    });
    splitter.push('Hola ');
    splitter.push('atleta.\n<<<AL');
    splitter.push('BA_META>>>{"evidenceTierSummary":"evidencia_solida",');
    splitter.push('"groundedFactsUsed":["Descanso 120s"]}');
    const rawMeta = splitter.finish();

    expect(emitted).toBe('Hola atleta.\n');
    expect(emitted).not.toContain('<<<ALBA_META>>>');
    expect(parseAlbaStreamMetaBlock(rawMeta)).toEqual({
      evidenceTierSummary: 'evidencia_solida',
      groundedFactsUsed: ['Descanso 120s'],
    });

    genaiMocks.generateContentStream.mockImplementationOnce(async () => ({
      async *[Symbol.asyncIterator]() {
        yield { text: 'Entrenar fuerza mejora la coordinación neuromuscular.\n<<<ALBA' };
        yield {
          text: '_META>>>{"evidenceTierSummary":"evidencia_solida","groundedFactsUsed":["3 sesiones"],"suggestedActions":[{"type":"open_stats","label":"Ver progreso"}]}',
          usageMetadata: { promptTokenCount: 220, candidatesTokenCount: 65 },
        };
      },
    }));

    const deltas: string[] = [];
    let metaReceived: string | undefined;
    const streamed = await streamChatWithAlbaIntelligence(
      {
        uid: 'u-stream-1',
        message: '¿Cómo mejorar mi fuerza máxima en sentadilla?',
        conversationHistory: [],
        context: {
          displayName: 'Alba',
          goalLabel: 'Fuerza',
          attendanceCount: 3,
          recentSessionDates: ['2026-04-01'],
          weeklyTargetDays: 4,
          liftLogsCount: 2,
          topLifts: [],
          routinesCount: 1,
          routineNames: ['Pierna'],
          bodyWeightsCount: 1,
          nutritionLogsCount: 0,
        },
      },
      {
        onMeta: (m) => {
          metaReceived = m.detectedTopicId;
        },
        onDelta: (d) => deltas.push(d),
      }
    );

    expect(metaReceived).toBeTruthy();
    expect(deltas.join('')).toBe('Entrenar fuerza mejora la coordinación neuromuscular.\n');
    expect(streamed.answer).toBe('Entrenar fuerza mejora la coordinación neuromuscular.');
    expect(streamed.evidenceTierSummary).toBe('evidencia_solida');
    expect(streamed.suggestedActions[0]?.type).toBe('open_stats');

    // Cancellation propagates cleanly via AbortError
    const ac = new AbortController();
    ac.abort();
    await expect(
      streamChatWithAlbaIntelligence(
        {
          uid: 'u-stream-1',
          message: '¿Y cuántas series semanales?',
          conversationHistory: [],
          context: {
            attendanceCount: 0,
            recentSessionDates: [],
            weeklyTargetDays: 3,
            liftLogsCount: 0,
            topLifts: [],
            routinesCount: 0,
            routineNames: [],
            bodyWeightsCount: 0,
            nutritionLogsCount: 0,
          },
        },
        { signal: ac.signal }
      )
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
