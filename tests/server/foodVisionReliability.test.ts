import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const genaiMocks = vi.hoisted(() => ({
  generateContent: vi.fn(),
}));

const firebaseAdminMocks = vi.hoisted(() => ({
  db: null as any,
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = {
      generateContent: genaiMocks.generateContent,
    };
  },
  Type: {
    OBJECT: 'OBJECT',
    STRING: 'STRING',
    NUMBER: 'NUMBER',
    BOOLEAN: 'BOOLEAN',
    ARRAY: 'ARRAY',
  },
}));

vi.mock('../../server/firebaseAdmin', () => ({
  getAdminFirestore: () => firebaseAdminMocks.db,
}));

import {
  analyzeFoodImageWithGemini,
  classifyGeminiError,
  clearFoodVisionCacheForTests,
  consumeUserAiQuota,
  FOOD_VISION_MAX_ITEMS,
  FOOD_VISION_TEMPERATURE,
  FOOD_VISION_TIMEOUT_MS,
  getDailyFoodVisionFailureStats,
  getUserAiQuotaStatus,
  resetFoodVisionTelemetryForTests,
  resetImageDeduplicationForTests,
  validateAndNormalizeGeminiFoodPayload,
} from '../../server/geminiService';
import { enrichGeminiIngredientsWithDatabases } from '../../server/nutritionService';
import {
  detectQuotaKind,
  executeFoodVisionEngine,
  extractRetryAfterMs,
  getFoodVisionModelChain,
} from '../../server/foodScanner/foodScannerEngine';
import { getFriendlyFoodVisionMessage } from '../../server/foodScanner/foodScannerCore';

function makeMockDb() {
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
        set: async (data: any) => {
          store.set(`${col}/${id}`, { ...(store.get(`${col}/${id}`) || {}), ...data });
        },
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
    _store: store,
    _usageLogs: usageLogs,
  };
}

function makeFakeBase64Photo(tag: string): string {
  return Buffer.from(`alba-test-jpeg-payload-${tag}-0123456789`).toString('base64');
}

function makeValidVisionResponse(dishTitle: string, items: Array<{ name: string; searchQuery?: string; estimatedGrams: number; confidence?: string }>) {
  return {
    candidates: [{ finishReason: 'STOP' }],
    text: JSON.stringify({
      dishTitle,
      notes: 'Lectura visual estable',
      items: items.map((it) => ({
        name: it.name,
        searchQuery: it.searchQuery || it.name,
        estimatedGrams: it.estimatedGrams,
        confidence: it.confidence || 'alta',
      })),
    }),
    usageMetadata: { promptTokenCount: 180, candidatesTokenCount: 70 },
  };
}

describe('Alba Food Scanner — Fiabilidad del servidor (reintentos, cuota justa, caché, telemetría y 10×2 fotos)', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...origEnv };
    process.env.GEMINI_API_KEY = 'AIzaSyTestKeyForFoodScanner1234567890';
    process.env.ALBA_DISABLE_EXTERNAL_LOOKUP = '1';
    genaiMocks.generateContent.mockReset();
    firebaseAdminMocks.db = makeMockDb();
    clearFoodVisionCacheForTests();
    resetImageDeduplicationForTests();
    resetFoodVisionTelemetryForTests();
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('usa temperature entre 0 y 0.2, timeout 12 s, límite de 12 alimentos y calcula macros desde el catálogo Alba', async () => {
    expect(FOOD_VISION_TEMPERATURE).toBeGreaterThanOrEqual(0);
    expect(FOOD_VISION_TEMPERATURE).toBeLessThanOrEqual(0.2);
    expect(FOOD_VISION_TIMEOUT_MS).toBe(12_000);
    expect(FOOD_VISION_MAX_ITEMS).toBe(12);

    // Payload with 20 foods must be capped to 12
    const manyItems = Array.from({ length: 20 }, (_, i) => ({
      name: i === 0 ? 'Pechuga de pollo' : `Ingrediente ${i + 1}`,
      searchQuery: i === 0 ? 'pechuga de pollo' : `ingrediente ${i + 1}`,
      estimatedGrams: 120,
      confidence: i === 0 ? 'alta' : 'baja',
    }));
    const validated = validateAndNormalizeGeminiFoodPayload(
      JSON.stringify({ dishTitle: 'Buffet', items: manyItems })
    );
    expect(validated.items).toHaveLength(12);

    genaiMocks.generateContent.mockResolvedValueOnce(
      makeValidVisionResponse('Pollo con arroz', [
        { name: 'Pechuga de pollo', searchQuery: 'pechuga de pollo', estimatedGrams: 150, confidence: 'alta' },
        { name: 'Arroz blanco cocido', searchQuery: 'arroz blanco cocido', estimatedGrams: 180, confidence: 'baja' },
      ])
    );

    const analysis = await analyzeFoodImageWithGemini(
      {
        uid: 'u-config',
        imageBase64: makeFakeBase64Photo('config-check'),
        mimeType: 'image/jpeg',
      },
      { retryDelaysMs: [0, 0] }
    );

    expect(analysis.status).toBe('ok');
    const callArgs = genaiMocks.generateContent.mock.calls[0][0];
    expect(callArgs.config.temperature).toBe(FOOD_VISION_TEMPERATURE);
    // Schema only requires lean fields (name, searchQuery, estimatedGrams, confidence)
    expect(callArgs.config.responseSchema.properties.items.items.required).toEqual([
      'name',
      'searchQuery',
      'estimatedGrams',
      'confidence',
    ]);

    // Enrich with Alba Catalog (external lookups disabled via fetch mock rejection)
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline in unit test')) as any;
    try {
      const enriched = await enrichGeminiIngredientsWithDatabases(analysis.items);
      expect(enriched.items).toHaveLength(2);
      expect(enriched.items[0].verifiedMatch).not.toBeNull();
      expect(enriched.items[0].activeSource).toBe('alba_catalog');
      expect((enriched.items[0].verifiedMatch?.per100g.caloriesKcal || 0)).toBeGreaterThan(0);
      expect(Array.isArray(enriched.items[1].alternatives)).toBe(true);
      expect((enriched.items[1].alternatives || []).length).toBeGreaterThanOrEqual(1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('clasifica timeouts y 429 transitorios como reintentables y maneja todas las respuestas defectuosas sin excepciones crudas', async () => {
    expect(classifyGeminiError(new Error('504 DEADLINE_EXCEEDED')).retryable).toBe(true);
    expect(classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED')).retryable).toBe(true);
    expect(classifyGeminiError(new Error('503 UNAVAILABLE')).retryable).toBe(true);
    expect(classifyGeminiError(new Error('RATE_LIMIT_DAILY: limit')).retryable).toBe(false);

    const opts = { retryDelaysMs: [0, 0], timeoutMs: 40, returnDegradedOnInvalidImage: true };

    // 1. Respuesta vacía -> reintenta 2 veces (3 intentos totales) y degrada con causa "vacio"
    genaiMocks.generateContent.mockResolvedValue({ candidates: [{ finishReason: 'STOP' }], text: '' });
    const resEmpty = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('empty'), mimeType: 'image/jpeg' },
      opts
    );
    expect(resEmpty.status).toBe('degraded');
    expect(resEmpty.degradedReason).toBe('vacio');
    expect(resEmpty.attempts).toBe(3);
    // 3rd attempt (2nd retry) uses simpler prompt
    expect(genaiMocks.generateContent.mock.calls[2][0].contents[1].text).toContain(
      'Lista los alimentos visibles'
    );

    // 2. JSON truncado -> degrada con "json_invalido"
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockResolvedValue({
      candidates: [{ finishReason: 'MAX_TOKENS' }],
      text: '{"dishTitle":"Avena","items":[{"name":"Avena"',
    });
    const resTruncated = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('truncated'), mimeType: 'image/jpeg' },
      opts
    );
    expect(resTruncated.status).toBe('degraded');
    expect(resTruncated.degradedReason).toBe('json_invalido');

    // 3. Lista vacía -> degrada con "vacio"
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockResolvedValue({
      candidates: [{ finishReason: 'STOP' }],
      text: '{"dishTitle":"Plato","items":[]}',
    });
    const resEmptyList = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('empty-list'), mimeType: 'image/jpeg' },
      opts
    );
    expect(resEmptyList.status).toBe('degraded');
    expect(resEmptyList.degradedReason).toBe('vacio');

    // 4. Bloqueada por safety / promptFeedback -> degrada con "bloqueado"
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockResolvedValue({
      promptFeedback: { blockReason: 'SAFETY' },
      candidates: [{ finishReason: 'SAFETY' }],
      text: '',
    });
    const resBlocked = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('blocked'), mimeType: 'image/jpeg' },
      opts
    );
    expect(resBlocked.status).toBe('degraded');
    expect(resBlocked.degradedReason).toBe('bloqueado');

    // 5. Timeout -> reintenta 1 vez (2 intentos totales) y degrada con "timeout" sin tecnicismos
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockImplementation(
      () => new Promise(() => {}) // never resolves -> triggers 40ms attempt timeout
    );
    const resTimeout = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('timeout'), mimeType: 'image/jpeg' },
      opts
    );
    expect(resTimeout.status).toBe('degraded');
    expect(resTimeout.degradedReason).toBe('timeout');
    expect(resTimeout.attempts).toBe(2);
    expect(resTimeout.userMessage).not.toContain('Gemini');
    expect(resTimeout.userMessage).not.toContain('Tiempo de espera agotado consultando Gemini');

    // 6. 429 transitorio -> reintenta y degrada con "cuota" si persiste
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockRejectedValue(new Error('429 RESOURCE_EXHAUSTED'));
    const res429 = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('err429'), mimeType: 'image/jpeg' },
      opts
    );
    expect(res429.status).toBe('degraded');
    expect(res429.degradedReason).toBe('cuota');
    expect(res429.attempts).toBe(3);

    // 7. 503 overloaded -> reintenta y degrada con "red" si persiste
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockRejectedValue(new Error('503 UNAVAILABLE overloaded'));
    const res503 = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('err503'), mimeType: 'image/jpeg' },
      opts
    );
    expect(res503.status).toBe('degraded');
    expect(res503.degradedReason).toBe('red');
    expect(res503.attempts).toBe(3);

    // 8. Imagen inválida -> degradación controlada con returnDegradedOnInvalidImage
    const resInvalidImg = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: '$$$not-base64$$$', mimeType: 'image/jpeg' },
      opts
    );
    expect(resInvalidImg.status).toBe('degraded');
    expect(resInvalidImg.degradedReason).toBe('imagen_invalida');

    // 9. Éxito en el segundo intento tras 503
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent
      .mockRejectedValueOnce(new Error('503 UNAVAILABLE'))
      .mockResolvedValueOnce(
        makeValidVisionResponse('Desayuno proteico', [
          { name: 'Huevo entero', estimatedGrams: 120, confidence: 'alta' },
        ])
      );
    const resRetrySuccess = await analyzeFoodImageWithGemini(
      { uid: 'u-err', imageBase64: makeFakeBase64Photo('retry-ok'), mimeType: 'image/jpeg' },
      opts
    );
    expect(resRetrySuccess.status).toBe('ok');
    expect(resRetrySuccess.attempts).toBe(2);
    expect(resRetrySuccess.items[0].name).toBe('Huevo entero');

    // Telemetry recorded all classified causes for admin panel
    const stats = await getDailyFoodVisionFailureStats(7);
    expect(stats.today.byCause.vacio).toBeGreaterThanOrEqual(2);
    expect(stats.today.byCause.json_invalido).toBeGreaterThanOrEqual(1);
    expect(stats.today.byCause.bloqueado).toBeGreaterThanOrEqual(1);
    expect(stats.today.byCause.timeout).toBeGreaterThanOrEqual(1);
    expect(stats.today.byCause.cuota).toBeGreaterThanOrEqual(1);
    expect(stats.today.byCause.red).toBeGreaterThanOrEqual(1);
  }, 15_000);

  it('análisis por foto ilimitado: nunca descuenta ni bloquea por cuota diaria (incluso tras 50+ comidas o con cuota IA general agotada) y mantiene caché por hash', async () => {
    const uid = 'u-unlimited-photo';
    const opts = { retryDelaysMs: [0, 0] };

    // Failed analysis -> quota remains 0
    genaiMocks.generateContent.mockResolvedValue({ text: '' });
    const failed = await analyzeFoodImageWithGemini(
      { uid, imageBase64: makeFakeBase64Photo('fail-quota'), mimeType: 'image/jpeg' },
      opts
    );
    expect(failed.status).toBe('degraded');
    expect(failed.usage.unlimited).toBe(true);
    expect((await getUserAiQuotaStatus(uid)).dailyUsed).toBe(0);

    // Successful analysis -> does NOT deduct daily quota, marks unlimited: true
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockResolvedValueOnce(
      makeValidVisionResponse('Ensalada con atún', [
        { name: 'Atún', estimatedGrams: 120, confidence: 'alta' },
      ])
    );
    const photoSame = makeFakeBase64Photo('same-photo-cache');
    const first = await analyzeFoodImageWithGemini(
      { uid, imageBase64: photoSame, mimeType: 'image/jpeg' },
      opts
    );
    expect(first.status).toBe('ok');
    expect(first.cached).toBe(false);
    expect(first.usage.unlimited).toBe(true);
    expect((await getUserAiQuotaStatus(uid)).dailyUsed).toBe(0);
    expect(genaiMocks.generateContent).toHaveBeenCalledTimes(1);

    // Same photo again -> exact same result from 24h hash cache, 0 extra model calls
    const second = await analyzeFoodImageWithGemini(
      { uid, imageBase64: photoSame, mimeType: 'image/jpeg' },
      opts
    );
    expect(second.status).toBe('ok');
    expect(second.cached).toBe(true);
    expect(second.usage.unlimited).toBe(true);
    expect(second.dishTitle).toBe(first.dishTitle);
    expect(second.items).toEqual(first.items);
    expect(genaiMocks.generateContent).toHaveBeenCalledTimes(1);
    expect((await getUserAiQuotaStatus(uid)).dailyUsed).toBe(0);

    // Even when general AI quota is 100% exhausted (40/40), user can still analyze 50+ distinct meal photos in the same day
    const heavyUid = 'u-unlimited-heavy';
    const baseNow = Date.UTC(2026, 5, 10, 12, 0, 0);
    for (let i = 0; i < 40; i += 1) {
      await consumeUserAiQuota(heavyUid, baseNow + i * 70_000);
    }
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockImplementation(async () =>
      makeValidVisionResponse('Plato ilimitado', [
        { name: 'Pechuga de pollo', estimatedGrams: 150, confidence: 'alta' },
      ])
    );

    for (let mealIdx = 0; mealIdx < 50; mealIdx += 1) {
      const mealRes = await analyzeFoodImageWithGemini(
        {
          uid: heavyUid,
          imageBase64: makeFakeBase64Photo(`unlimited-meal-${mealIdx}`),
          mimeType: 'image/jpeg',
        },
        { retryDelaysMs: [0, 0], nowMs: baseNow + 41 * 70_000 + mealIdx * 1000 }
      );
      expect(mealRes.status).toBe('ok');
      expect(mealRes.usage.unlimited).toBe(true);
    }
    expect(genaiMocks.generateContent).toHaveBeenCalledTimes(50);
  });

  it('20 envíos seguidos de la misma imagen con modelo simulado inestable => tasa de errores visibles al usuario = 0', async () => {
    const uid = 'u-20-burst';
    const photo = makeFakeBase64Photo('unstable-20');
    let callNum = 0;

    // Unstable model: fails attempt 1 (503) and attempt 2 (truncated JSON), succeeds on attempt 3
    genaiMocks.generateContent.mockImplementation(async () => {
      callNum += 1;
      if (callNum === 1) throw new Error('503 UNAVAILABLE');
      if (callNum === 2) return { candidates: [{ finishReason: 'MAX_TOKENS' }], text: '{"dishTitle":' };
      return makeValidVisionResponse('Bowl de salmón', [
        { name: 'Salmón', estimatedGrams: 160, confidence: 'alta' },
        { name: 'Arroz blanco', estimatedGrams: 150, confidence: 'alta' },
      ]);
    });

    let visibleErrors = 0;
    const results = [];
    for (let i = 0; i < 20; i += 1) {
      const res = await analyzeFoodImageWithGemini(
        { uid, imageBase64: photo, mimeType: 'image/jpeg' },
        { retryDelaysMs: [0, 0] }
      );
      if (res.status !== 'ok' || res.items.length === 0) {
        visibleErrors += 1;
      }
      results.push(res);
    }

    expect(visibleErrors).toBe(0);
    expect(results.every((r) => r.dishTitle === 'Bowl de salmón')).toBe(true);
    // Model only needed to succeed once; subsequent 19 submissions served from 24h hash cache
    expect(callNum).toBe(3);
    expect((await getUserAiQuotaStatus(uid)).dailyUsed).toBe(0);
    expect(results[0].usage.unlimited).toBe(true);
  });

  it('prueba sistemática de 10 fotos distintas repetidas 2 veces cada una (20 pruebas totales)', async () => {
    const scenarios = [
      {
        id: 'foto_01_pollo_arroz',
        dish: 'Pechuga con arroz',
        food: 'Pechuga de pollo',
        behavior: 'success_first',
      },
      {
        id: 'foto_02_avena_banano',
        dish: 'Avena con banano',
        food: 'Avena en hojuelas',
        behavior: 'timeout_then_ok',
      },
      {
        id: 'foto_03_huevos_pan',
        dish: 'Huevos revueltos con pan',
        food: 'Huevo entero',
        behavior: 'truncated_json_then_ok',
      },
      {
        id: 'foto_04_salmon_papa',
        dish: 'Salmón con papa',
        food: 'Salmón',
        behavior: 'err503_then_ok',
      },
      {
        id: 'foto_05_yogur_fresa',
        dish: 'Yogur griego con fresas',
        food: 'Yogur griego',
        behavior: 'err429_then_ok',
      },
      {
        id: 'foto_06_ensalada_atun',
        dish: 'Ensalada de atún',
        food: 'Atún en agua',
        behavior: 'empty_twice_then_simple_prompt_ok',
      },
      {
        id: 'foto_07_pasta_res',
        dish: 'Pasta con carne',
        food: 'Carne de res magra',
        behavior: 'blocked_once_then_ok',
      },
      {
        id: 'foto_08_borrosa_oscura',
        dish: '',
        food: '',
        behavior: 'persistent_empty',
      },
      {
        id: 'foto_09_timeout_red',
        dish: '',
        food: '',
        behavior: 'persistent_timeout',
      },
      {
        id: 'foto_10_bloqueada_seguridad',
        dish: '',
        food: '',
        behavior: 'persistent_blocked',
      },
    ] as const;

    const report: Array<{
      id: string;
      run1Status: string;
      run1Attempts: number;
      run1Message: string;
      run2Status: string;
      run2Cached: boolean;
      run2Message: string;
    }> = [];

    for (let idx = 0; idx < scenarios.length; idx += 1) {
      const sc = scenarios[idx];
      const uid = `u-10x2-${idx}`;
      const photo = makeFakeBase64Photo(sc.id);

      const configureMockForRun = () => {
        genaiMocks.generateContent.mockReset();
        switch (sc.behavior) {
          case 'success_first':
            genaiMocks.generateContent.mockResolvedValueOnce(
              makeValidVisionResponse(sc.dish, [{ name: sc.food, estimatedGrams: 150 }])
            );
            break;
          case 'timeout_then_ok':
            genaiMocks.generateContent
              .mockImplementationOnce(() => new Promise(() => {}))
              .mockResolvedValueOnce(
                makeValidVisionResponse(sc.dish, [{ name: sc.food, estimatedGrams: 150 }])
              );
            break;
          case 'truncated_json_then_ok':
            genaiMocks.generateContent
              .mockResolvedValueOnce({ candidates: [{ finishReason: 'MAX_TOKENS' }], text: '{"dishTitle":"X"' })
              .mockResolvedValueOnce(
                makeValidVisionResponse(sc.dish, [{ name: sc.food, estimatedGrams: 150 }])
              );
            break;
          case 'err503_then_ok':
            genaiMocks.generateContent
              .mockRejectedValueOnce(new Error('503 UNAVAILABLE'))
              .mockResolvedValueOnce(
                makeValidVisionResponse(sc.dish, [{ name: sc.food, estimatedGrams: 150 }])
              );
            break;
          case 'err429_then_ok':
            genaiMocks.generateContent
              .mockRejectedValueOnce(new Error('429 RESOURCE_EXHAUSTED'))
              .mockResolvedValueOnce(
                makeValidVisionResponse(sc.dish, [{ name: sc.food, estimatedGrams: 150 }])
              );
            break;
          case 'empty_twice_then_simple_prompt_ok':
            genaiMocks.generateContent
              .mockResolvedValueOnce({ candidates: [{ finishReason: 'STOP' }], text: '' })
              .mockResolvedValueOnce({ candidates: [{ finishReason: 'STOP' }], text: '{"dishTitle":"X","items":[]}' })
              .mockResolvedValueOnce(
                makeValidVisionResponse(sc.dish, [{ name: sc.food, estimatedGrams: 150 }])
              );
            break;
          case 'blocked_once_then_ok':
            genaiMocks.generateContent
              .mockResolvedValueOnce({ promptFeedback: { blockReason: 'SAFETY' }, text: '' })
              .mockResolvedValueOnce(
                makeValidVisionResponse(sc.dish, [{ name: sc.food, estimatedGrams: 150 }])
              );
            break;
          case 'persistent_empty':
            genaiMocks.generateContent.mockResolvedValue({
              candidates: [{ finishReason: 'STOP' }],
              text: '{"dishTitle":"Plato","items":[]}',
            });
            break;
          case 'persistent_timeout':
            genaiMocks.generateContent.mockImplementation(() => new Promise(() => {}));
            break;
          case 'persistent_blocked':
            genaiMocks.generateContent.mockResolvedValue({
              promptFeedback: { blockReason: 'SAFETY' },
              candidates: [{ finishReason: 'SAFETY' }],
              text: '',
            });
            break;
        }
      };

      // Run 1
      configureMockForRun();
      const run1 = await analyzeFoodImageWithGemini(
        { uid, imageBase64: photo, mimeType: 'image/jpeg' },
        { retryDelaysMs: [0, 0], timeoutMs: 25 }
      );

      // Run 2 (same photo repeated)
      configureMockForRun();
      const run2 = await analyzeFoodImageWithGemini(
        { uid, imageBase64: photo, mimeType: 'image/jpeg' },
        { retryDelaysMs: [0, 0], timeoutMs: 25 }
      );

      report.push({
        id: sc.id,
        run1Status: run1.status || 'ok',
        run1Attempts: run1.attempts || 0,
        run1Message: run1.status === 'ok' ? `OK (${run1.dishTitle})` : run1.userMessage || '',
        run2Status: run2.status || 'ok',
        run2Cached: Boolean(run2.cached),
        run2Message:
          run2.status === 'ok'
            ? run2.cached
              ? `OK desde caché (${run2.dishTitle})`
              : `OK (${run2.dishTitle})`
            : run2.userMessage || '',
      });
    }

    expect(report).toHaveLength(10);
    // 7/10 photos recover/succeed on Run 1 (6 after internal retries!) and are instant cache hits on Run 2
    const okRun1 = report.filter((r) => r.run1Status === 'ok');
    const degradedRun1 = report.filter((r) => r.run1Status === 'degraded');
    expect(okRun1).toHaveLength(7);
    expect(degradedRun1).toHaveLength(3);
    expect(okRun1.every((r) => r.run2Status === 'ok' && r.run2Cached)).toBe(true);
    // All 3 degraded photos display clear Spanish messages with zero technical jargon
    for (const d of degradedRun1) {
      expect(d.run1Message).not.toMatch(/Gemini|503|429|JSON|Tiempo de espera agotado consultando Gemini/i);
      expect(d.run2Message).not.toMatch(/Gemini|503|429|JSON|Tiempo de espera agotado consultando Gemini/i);
      expect(d.run1Message.length).toBeGreaterThan(20);
    }
  });

  it('extrae método de cocción, contexto casera/calle y ambigüedad de preparación manteniendo gemini-4-hydrogen', async () => {
    genaiMocks.generateContent.mockResolvedValueOnce({
      candidates: [{ finishReason: 'STOP' }],
      text: JSON.stringify({
        dishTitle: 'Hamburguesa con pechuga empanizada',
        notes: 'Contexto estimado visualmente',
        items: [
          {
            name: 'Pollo, pechuga empanizada frita',
            searchQuery: 'pollo pechuga empanizada frita',
            estimatedGrams: 160,
            confidence: 'alta',
            cookingMethod: 'frito_empanizado',
            preparationAmbiguous: false,
          },
          {
            name: 'Hamburguesa sencilla',
            searchQuery: 'hamburguesa sencilla',
            estimatedGrams: 180,
            confidence: 'media',
            preparationContext: 'calle',
            preparationAmbiguous: true,
          },
        ],
      }),
    });

    const result = await analyzeFoodImageWithGemini(
      {
        uid: 'u-cooking-ctx',
        imageBase64: makeFakeBase64Photo('cooking-ctx'),
        mimeType: 'image/jpeg',
        hintText: 'hamburguesa de calle',
      },
      { retryDelaysMs: [0, 0] }
    );

    expect(result.status).toBe('ok');
    expect(result.modelUsed).toBe('gemini-4-hydrogen');
    expect(result.items[0].cookingMethod).toBe('frito_empanizado');
    expect(result.items[0].preparationAmbiguous).toBeFalsy();
    expect(result.items[1]).toMatchObject({
      preparationContext: 'calle',
      preparationAmbiguous: true,
    });

    const callArgs = genaiMocks.generateContent.mock.calls[0][0];
    expect(callArgs.model).toBe('gemini-4-hydrogen');
    expect(callArgs.config.responseSchema.properties.items.items.properties).toHaveProperty(
      'cookingMethod'
    );
    expect(callArgs.config.responseSchema.properties.items.items.properties).toHaveProperty(
      'preparationContext'
    );
    expect(callArgs.config.responseSchema.properties.items.items.properties).toHaveProperty(
      'preparationAmbiguous'
    );
  });

  it('extractRetryAfterMs extrae milisegundos de retry in, retryDelay y try again in, o devuelve null sin pista', () => {
    expect(extractRetryAfterMs('Please retry in 12.3s')).toBe(12300);
    expect(extractRetryAfterMs('{"error":{"details":[{"retryDelay":"34s"}]}}')).toBe(34000);
    expect(extractRetryAfterMs('Rate limit hit, try again in 500ms')).toBe(500);
    expect(extractRetryAfterMs('429 RESOURCE_EXHAUSTED')).toBeNull();
  });

  it('detectQuotaKind distingue PerDay (daily), PerMinute (minute) y 429 genérico (undefined)', () => {
    expect(
      detectQuotaKind('429 RESOURCE_EXHAUSTED: GenerateRequestsPerDayPerProjectPerModel')
    ).toBe('daily');
    expect(
      detectQuotaKind('429 RESOURCE_EXHAUSTED: GenerateRequestsPerMinutePerProjectPerModel')
    ).toBe('minute');
    expect(detectQuotaKind('429 RESOURCE_EXHAUSTED')).toBeUndefined();
  });

  it('motor con cuotas Gemini: reintenta cuota por minuto hasta éxito, corta cuota diaria sin esperar, cambia a modelo de respaldo inmediato y respeta concurrencia máxima de 2', async () => {
    // 1. Error de cuota por minuto en el primer intento y éxito en el segundo -> termina en éxito
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent
      .mockRejectedValueOnce(
        new Error('429 RESOURCE_EXHAUSTED GenerateRequestsPerMinute, try again in 20ms')
      )
      .mockResolvedValueOnce(
        makeValidVisionResponse('Pollo a la plancha', [
          { name: 'Pechuga de pollo', estimatedGrams: 160, confidence: 'alta' },
        ])
      );

    const minuteRes = await executeFoodVisionEngine({
      normalizedMime: 'image/jpeg',
      cleanBase64: makeFakeBase64Photo('minute-retry-ok'),
      timeoutMs: 2_000,
    });
    expect(minuteRes.ok).toBe(true);
    if (minuteRes.ok) {
      expect(minuteRes.attempts).toBe(2);
      expect(minuteRes.modelUsed).toBe('gemini-4-hydrogen');
    }

    // 2. Error de cuota diaria -> termina inmediatamente sin esperar y con quotaKind 'daily'
    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent.mockRejectedValue(
      new Error('429 RESOURCE_EXHAUSTED: GenerateRequestsPerDay exceeded. Please retry in 30s')
    );
    const dailyStart = Date.now();
    const dailyRes = await executeFoodVisionEngine({
      normalizedMime: 'image/jpeg',
      cleanBase64: makeFakeBase64Photo('daily-quota-stop'),
      timeoutMs: 2_000,
    });
    const dailyElapsed = Date.now() - dailyStart;
    expect(dailyRes.ok).toBe(false);
    if (!dailyRes.ok) {
      expect(dailyRes.cause).toBe('cuota');
      expect(dailyRes.quotaKind).toBe('daily');
      expect(dailyRes.attempts).toBe(1);
    }
    expect(dailyElapsed).toBeLessThan(500);

    // 3. Con GEMINI_FOOD_VISION_FALLBACK_MODELS definido, cambia al segundo modelo de inmediato
    process.env.GEMINI_FOOD_VISION_FALLBACK_MODELS =
      'gemini-2.5-flash, gemini-4-hydrogen, gemini-2.5-pro, gemini-extra-ignored';
    expect(getFoodVisionModelChain()).toEqual([
      'gemini-4-hydrogen',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
    ]);

    genaiMocks.generateContent.mockReset();
    genaiMocks.generateContent
      .mockRejectedValueOnce(new Error('429 RESOURCE_EXHAUSTED: PerDay quota reached'))
      .mockResolvedValueOnce(
        makeValidVisionResponse('Arepa con huevo', [
          { name: 'Arepa asada', estimatedGrams: 110, confidence: 'alta' },
        ])
      );
    const fallbackStart = Date.now();
    const fallbackRes = await executeFoodVisionEngine({
      normalizedMime: 'image/jpeg',
      cleanBase64: makeFakeBase64Photo('fallback-model-switch'),
      timeoutMs: 2_000,
    });
    const fallbackElapsed = Date.now() - fallbackStart;
    expect(fallbackRes.ok).toBe(true);
    if (fallbackRes.ok) {
      expect(fallbackRes.modelUsed).toBe('gemini-2.5-flash');
      expect(fallbackRes.attempts).toBe(2);
    }
    expect(genaiMocks.generateContent.mock.calls[0][0].model).toBe('gemini-4-hydrogen');
    expect(genaiMocks.generateContent.mock.calls[1][0].model).toBe('gemini-2.5-flash');
    expect(fallbackElapsed).toBeLessThan(500);
    delete process.env.GEMINI_FOOD_VISION_FALLBACK_MODELS;

    // 4. Con 5 envíos simultáneos nunca hay más de 2 llamadas activas al modelo
    genaiMocks.generateContent.mockReset();
    let inFlight = 0;
    let peakInFlight = 0;
    genaiMocks.generateContent.mockImplementation(async () => {
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 30));
      inFlight -= 1;
      return makeValidVisionResponse('Bowl proteico', [
        { name: 'Huevo entero', estimatedGrams: 120, confidence: 'alta' },
      ]);
    });

    const concurrentResults = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        executeFoodVisionEngine({
          normalizedMime: 'image/jpeg',
          cleanBase64: makeFakeBase64Photo(`concurrent-${idx}`),
          timeoutMs: 2_000,
        })
      )
    );
    expect(concurrentResults.every((r) => r.ok)).toBe(true);
    expect(peakInFlight).toBeLessThanOrEqual(2);
    expect(peakInFlight).toBe(2);
  });

  it('mensajes de cuota devuelven el texto exacto para daily, minute y genérico', () => {
    expect(getFriendlyFoodVisionMessage('cuota', { blockedBy: 'daily' })).toBe(
      'El análisis por foto llegó al límite diario del proveedor de IA. Hoy puedes registrar tu comida con las opciones de abajo.'
    );
    expect(getFriendlyFoodVisionMessage('cuota', { blockedBy: 'minute' })).toBe(
      'El análisis por foto alcanzó el límite de velocidad del proveedor de IA y ya se reintentó automáticamente. Prueba de nuevo en unos segundos o registra tu comida abajo.'
    );
    expect(getFriendlyFoodVisionMessage('cuota')).toBe(
      'El proveedor de IA no pudo atender el análisis en este momento. Puedes reintentar con un toque o registrar tu comida con las opciones de abajo.'
    );
  });
});
