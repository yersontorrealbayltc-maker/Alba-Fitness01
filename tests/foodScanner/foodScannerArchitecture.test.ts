import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildFoodScannerBrainPrompt,
  evaluateMealAgainstGoalAndSport,
  FOOD_VISION_COMPLEX_MAX_ITEMS,
  type BrainEvaluatedItem,
} from '../../shared/foodScannerBrain';
import {
  clearFoodVisionCache,
  FOOD_VISION_CACHE_TTL_MS,
  getCachedFoodVisionEntry,
  setCachedFoodVisionEntry,
  validateAndNormalizeFoodScannerPayload,
  validateFoodImageInput,
} from '../../server/foodScanner/foodScannerCore';
import {
  FOOD_VISION_RESPONSE_SCHEMA,
  inspectFoodVisionModelResponse,
  runWithEngineTimeout,
} from '../../server/foodScanner/foodScannerEngine';
import { enrichGeminiIngredientsWithDatabases } from '../../server/nutritionService';
import {
  createObjectUrlRegistry,
  resolveMobileCompressionProfile,
} from '../../src/foodScanner/foodScannerEngineClient';
import { buildClientSportContext } from '../../src/foodScanner/foodScannerCoreClient';

function makeItem(overrides: Partial<BrainEvaluatedItem> = {}): BrainEvaluatedItem {
  return {
    name: 'Pechuga de pollo a la plancha',
    grams: 180,
    caloriesKcal: 297,
    proteinG: 55.8,
    carbsG: 0,
    fatG: 6.5,
    fiberG: 0,
    sodiumMg: 130,
    sugarsG: 0,
    source: 'alba_catalog',
    cookingMethod: 'plancha_asado',
    preparationContext: 'casera',
    ...overrides,
  };
}

describe('Alba Food Scanner — Arquitectura de 3 capas (CEREBRO, NÚCLEO y MOTOR)', () => {
  beforeEach(() => {
    clearFoodVisionCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. CEREBRO (Razonamiento nutricional, deportivo y por objetivo)', () => {
    it('evalúa coherentemente un plato post-entreno óptimo para recomposición / fuerza', () => {
      const evalResult = evaluateMealAgainstGoalAndSport({
        items: [
          makeItem(),
          makeItem({
            name: 'Arroz blanco cocido',
            grams: 200,
            caloriesKcal: 260,
            proteinG: 5.4,
            carbsG: 56,
            fatG: 0.6,
            fiberG: 0.8,
            source: 'usda_fdc',
            micronutrients: {
              ironMg: 1.5,
              calciumMg: 20,
              potassiumMg: 120,
              vitaminDMcg: null,
              vitaminCMg: null,
            },
          }),
        ],
        plan: {
          targetCalories: 2300,
          proteinG: 165,
          carbsG: 250,
          fatG: 70,
          fiberG: 30,
        },
        todayConsumed: {
          caloriesKcal: 800,
          proteinG: 60,
          carbsG: 90,
          fatG: 22,
          fiberG: 10,
        },
        sportContext: {
          goal: 'recomposition',
          weightKg: 75,
          isTrainingDay: true,
          trainingIntensity: 'alta',
          mealTiming: 'post_entreno',
        },
      });

      expect(evalResult.alignment).toBe('optimo');
      expect(evalResult.timing).toBe('post_entreno');
      expect(evalResult.dailyImpact.hasPlan).toBe(true);
      expect(evalResult.dailyImpact.remainingAfterMeal?.caloriesKcal).toBe(943);
      expect(evalResult.mealTotals.availableMicronutrientsCount).toBe(3);
      expect(evalResult.sportsSignals.carbTimingNote.toLowerCase()).toContain('post-entreno');
      expect(evalResult.transparency.verifiedDbCount).toBe(2);
      expect(evalResult.transparency.aiEstimateCount).toBe(0);
    });

    it('detecta conflicto en déficit calórico, grasa alta pre-entreno, fritos/calle y ambigüedad', () => {
      const evalResult = evaluateMealAgainstGoalAndSport({
        items: [
          makeItem({
            name: 'Hamburguesa doble callejera con papas fritas',
            grams: 450,
            caloriesKcal: 1180,
            proteinG: 32,
            carbsG: 92,
            fatG: 72,
            fiberG: null,
            sodiumMg: 1650,
            source: 'gemini_visual_estimate',
            cookingMethod: 'frito_empanizado',
            preparationContext: 'calle',
            preparationAmbiguous: true,
          }),
        ],
        plan: {
          targetCalories: 1850,
          proteinG: 150,
          carbsG: 180,
          fatG: 55,
          fiberG: 28,
        },
        todayConsumed: {
          caloriesKcal: 1000,
          proteinG: 80,
          carbsG: 95,
          fatG: 30,
          fiberG: 12,
        },
        sportContext: {
          goal: 'fat_loss',
          weightKg: 78,
          isTrainingDay: true,
          mealTiming: 'pre_entreno',
        },
      });

      expect(evalResult.alignment).toBe('ajustar');
      expect(evalResult.dailyImpact.exceedsDailyCalories).toBe(true);
      expect(evalResult.sportsSignals.cookingContextNote).toContain('frita o de calle');
      expect(evalResult.sportsSignals.carbTimingNote.toLowerCase()).toContain('grasa');
      expect(evalResult.transparency.ambiguousItemsCount).toBe(1);
      expect(evalResult.transparency.aiEstimateCount).toBe(1);
      expect(evalResult.mealTotals.hasNoFiberData).toBe(true);
      expect(evalResult.recommendations.length).toBeGreaterThanOrEqual(2);
    });

    it('compone prompts multimodales integrando objetivo deportivo, contexto de usuario y soporte para 50+ ingredientes', () => {
      const prompt = buildFoodScannerBrainPrompt({
        hintText: 'arepa casera asada con carne mechada',
        sportContext: {
          goal: 'muscle_gain',
          isTrainingDay: true,
          trainingDayLabel: 'Día de fuerza intensa',
          mealTiming: 'post_entreno',
        },
      });

      expect(prompt).toContain('arepa casera asada con carne mechada');
      expect(prompt).toContain('Superávit / volumen');
      expect(prompt).toContain('Post-entreno');
      expect(prompt).toContain(String(FOOD_VISION_COMPLEX_MAX_ITEMS));
      expect(prompt).toContain('frito_empanizado');
      expect(prompt).toContain('preparationContext');
      expect(prompt).toContain('UNO POR UNO');
      expect(prompt).toContain('caloriesKcal');

      const fallbackPrompt = buildFoodScannerBrainPrompt({ simplifiedFallback: true });
      expect(fallbackPrompt).toContain('UNO POR UNO');
      expect(fallbackPrompt).toContain('caloriesKcal');
    });
  });

  describe('2. NÚCLEO (Validación hasta 60 ingredientes, caché SHA-256 y contratos cliente)', () => {
    it('valida payloads complejos de 55 ingredientes sin truncar prematuramente y detecta cocción/casera vs calle', () => {
      const items = Array.from({ length: 55 }, (_, i) => ({
        name: i === 0 ? 'Pechuga de pollo empanizada frita' : `Ingrediente ${i + 1}`,
        searchQuery: i === 0 ? 'pechuga de pollo frita' : `ingrediente ${i + 1}`,
        estimatedGrams: 25,
        confidence: 'alta',
        ...(i === 1 ? { preparationContext: 'calle', preparationAmbiguous: true } : {}),
      }));

      const validated = validateAndNormalizeFoodScannerPayload(
        JSON.stringify({
          dishTitle: 'Mesa de buffet deportivo',
          notes: 'Desglose completo',
          items,
        })
      );

      expect(validated.items).toHaveLength(55);
      expect(validated.items[0].cookingMethod).toBe('frito_empanizado');
      expect(validated.items[1].preparationContext).toBe('calle');
      expect(validated.items[1].preparationAmbiguous).toBe(true);
    });

    it('rechaza MIME inválido o payload base64 vacío y calcula huella SHA-256 estable', () => {
      const badMime = validateFoodImageInput('YWJjZGVmZ2hpamts', 'image/gif');
      expect(badMime.ok).toBe(false);

      const good = validateFoodImageInput('YWJjZGVmZ2hpamts', 'image/jpeg');
      expect(good.ok).toBe(true);
      if (good.ok) {
        expect(good.data.imageHash).toHaveLength(64);
      }
    });

    it('almacena y expira correctamente entradas en la caché de 24h por huella de imagen', () => {
      const t0 = 1_700_000_000_000;
      setCachedFoodVisionEntry(
        'hash_abc',
        {
          dishTitle: 'Pollo y arroz',
          items: [],
          notes: 'ok',
          modelUsed: 'gemini-4-hydrogen',
        },
        t0
      );

      expect(getCachedFoodVisionEntry('hash_abc', t0 + 1000)?.dishTitle).toBe('Pollo y arroz');
      expect(getCachedFoodVisionEntry('hash_abc', t0 + FOOD_VISION_CACHE_TTL_MS + 1)).toBeNull();
    });

    it('construye contexto deportivo cliente coherente con el tiempo de comida y día de entreno', () => {
      const ctx = buildClientSportContext({
        goal: 'strength',
        weightKg: 82,
        mealSlot: 'snack',
        trainingAdjustment: {
          enabled: true,
          dayLabel: 'Día de pierna pesada',
          carbDeltaG: 35,
          carbDeltaPct: 14,
          proteinDeltaG: 0,
          classification: {
            dayType: 'fuerza',
            label: 'Día de pierna pesada',
            reason: 'Rutina programada',
            matchedRoutineNames: ['Pierna'],
          },
          adjustedPlan: {
            bmr: 1800,
            tdee: 2600,
            targetCalories: 2740,
            proteinG: 164,
            carbsG: 320,
            fatG: 75,
            fiberG: 32,
            waterLiters: 3.1,
            addedSugarMaxG: 30,
            sodiumMaxMg: 2300,
          },
          preWorkoutTip: 'Carbos 60 min antes',
          postWorkoutTip: 'Proteína + carbos',
        } as any,
      });

      expect(ctx.goal).toBe('strength');
      expect(ctx.isTrainingDay).toBe(true);
      expect(ctx.mealTiming).toBe('post_entreno');
    });
  });

  describe('3. MOTOR (Inspección segura, timeout, perfil móvil Android y limpieza URL.revokeObjectURL)', () => {
    it('detecta respuestas bloqueadas por seguridad, truncadas por MAX_TOKENS o vacías', () => {
      const safetyBlocked = inspectFoodVisionModelResponse({
        candidates: [{ finishReason: 'SAFETY' }],
        text: '',
      } as any);
      expect(safetyBlocked.ok).toBe(false);
      if (!safetyBlocked.ok) expect(safetyBlocked.cause).toBe('bloqueado');

      const truncated = inspectFoodVisionModelResponse({
        candidates: [{ finishReason: 'MAX_TOKENS' }],
        text: '',
      } as any);
      expect(truncated.ok).toBe(false);
      if (!truncated.ok) expect(truncated.cause).toBe('json_invalido');

      const empty = inspectFoodVisionModelResponse({
        candidates: [{ finishReason: 'STOP' }],
        text: '',
      } as any);
      expect(empty.ok).toBe(false);
      if (!empty.ok) expect(empty.cause).toBe('vacio');
    });

    it('aborta limpiamente cuando una llamada supera el timeout del Motor', async () => {
      await expect(
        runWithEngineTimeout(
          () => new Promise((resolve) => setTimeout(() => resolve('late'), 200)),
          20
        )
      ).rejects.toThrow(/Tiempo de espera agotado/i);
    });

    it('ajusta el perfil de compresión móvil (768–1024px / < 1MB) y libera memoria con URL.revokeObjectURL', () => {
      const profile = resolveMobileCompressionProfile();
      expect(profile.maxWidth).toBeGreaterThanOrEqual(768);
      expect(profile.maxWidth).toBeLessThanOrEqual(1024);
      expect(profile.maxBytes).toBeLessThanOrEqual(1_000_000);
      expect(profile.outputFormat).toBe('image/jpeg');

      const createSpy = vi.fn().mockReturnValue('blob:alba-test-1');
      const revokeSpy = vi.fn();
      const origCreate = URL.createObjectURL;
      const origRevoke = URL.revokeObjectURL;
      URL.createObjectURL = createSpy;
      URL.revokeObjectURL = revokeSpy;
      try {
        const registry = createObjectUrlRegistry();
        const url = registry.create(new Blob(['img']));
        expect(url).toBe('blob:alba-test-1');
        expect(registry.activeCount()).toBe(1);
        registry.revokeAll();
        expect(revokeSpy).toHaveBeenCalledWith('blob:alba-test-1');
        expect(registry.activeCount()).toBe(0);
      } finally {
        URL.createObjectURL = origCreate;
        URL.revokeObjectURL = origRevoke;
      }
    });

    it('incluye campos nutricionales en FOOD_VISION_RESPONSE_SCHEMA y conserva macros reales en ingredientes con y sin coincidencia de catálogo', async () => {
      const itemProps = FOOD_VISION_RESPONSE_SCHEMA.properties.items.items.properties;
      expect(itemProps.caloriesKcal).toBeDefined();
      expect(itemProps.proteinG).toBeDefined();
      expect(itemProps.carbsG).toBeDefined();
      expect(itemProps.fatG).toBeDefined();
      expect(itemProps.fiberG).toBeDefined();
      expect(itemProps.sodiumMg).toBeDefined();
      expect(itemProps.sugarsG).toBeDefined();

      // Numeric strings & auto-derived calories from macros when caloriesKcal is omitted
      const normalized = validateAndNormalizeFoodScannerPayload(
        JSON.stringify({
          dishTitle: 'Plato fitness variado',
          notes: 'Desglose ingrediente por ingrediente',
          items: [
            {
              name: 'Pechuga de pollo a la plancha',
              searchQuery: 'pechuga pollo plancha',
              estimatedGrams: '160',
              confidence: 'alta',
              caloriesKcal: 264,
              proteinG: 49.6,
              carbsG: 0,
              fatG: 5.8,
            },
            {
              name: 'Salsa artesanal especial de ají amarillo',
              searchQuery: 'salsa artesanal aji amarillo',
              estimatedGrams: 35,
              confidence: 'media',
              proteinG: '1.2',
              carbsG: '4.5',
              fatG: '6.0',
            },
          ],
        })
      );

      expect(normalized.items).toHaveLength(2);
      expect(normalized.items[0].estimatedGrams).toBe(160);
      expect(normalized.items[0].hasVisualEstimate).toBe(true);
      expect(normalized.items[1].hasVisualEstimate).toBe(true);
      // Derived via Atwater: 1.2*4 + 4.5*4 + 6*9 = 4.8 + 18 + 54 = 76.8 -> 77 kcal
      expect(normalized.items[1].visualEstimate.caloriesKcal).toBe(77);

      const origFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline in unit test')) as any;
      try {
        const enriched = await enrichGeminiIngredientsWithDatabases(normalized.items);
        expect(enriched.items).toHaveLength(2);
        // Catalog-resolved chicken breast has real per-100g macros
        expect(enriched.items[0].verifiedMatch).not.toBeNull();
        expect(enriched.items[0].verifiedMatch!.per100g.caloriesKcal).toBeGreaterThan(0);
        // Unmatched artisan sauce STILL carries non-zero visualEstimate calories & macros
        expect(enriched.items[1].hasVisualEstimate).toBe(true);
        expect(enriched.items[1].visualEstimate.caloriesKcal).toBe(77);
        expect(enriched.items[1].visualEstimate.fatG).toBe(6);
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });
});
