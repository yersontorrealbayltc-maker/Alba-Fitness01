import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  enrichGeminiIngredientsWithDatabases,
  getAlbaFoodCatalogResponse,
  getUsdaApiKey,
  isUsdaConfigured,
  lookupBarcodeOpenFoodFacts,
  scalePer100gMacros,
  scoreNutritionCandidate,
  searchNutritionDatabases,
  searchOpenFoodFacts,
  searchUsdaFoods,
  selectBestNutritionCandidate,
  type VerifiedFoodCandidate,
} from '../../server/nutritionService';

describe('server/nutritionService.ts (Mocks de APIs externas y límites)', () => {
  const prevUsdaKey = process.env.USDA_FDC_API_KEY;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.USDA_FDC_API_KEY;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (prevUsdaKey === undefined) delete process.env.USDA_FDC_API_KEY;
    else process.env.USDA_FDC_API_KEY = prevUsdaKey;
    globalThis.fetch = origFetch;
  });

  it('valida configuración de USDA_FDC_API_KEY rechazando placeholders y aceptando clave real', () => {
    expect(isUsdaConfigured()).toBe(false);
    process.env.USDA_FDC_API_KEY = 'MY_USDA_FDC_API_KEY';
    expect(getUsdaApiKey()).toBe('');
    process.env.USDA_FDC_API_KEY = 'DEMO_KEY';
    expect(isUsdaConfigured()).toBe(false);
    process.env.USDA_FDC_API_KEY = 'real_usda_key_12345';
    expect(getUsdaApiKey()).toBe('real_usda_key_12345');
    expect(isUsdaConfigured()).toBe(true);
  });

  it('escala macros por gramos respetando límites [0, 5000] y valores negativos', () => {
    const per100 = {
      caloriesKcal: 165,
      proteinG: 31,
      carbsG: 0,
      fatG: 3.6,
      fiberG: 0,
      sodiumMg: 74,
      sugarsG: 0,
    };

    expect(scalePer100gMacros(per100, 0)).toEqual({
      caloriesKcal: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      sodiumMg: 0,
      sugarsG: 0,
    });
    expect(scalePer100gMacros(per100, -50).caloriesKcal).toBe(0);
    // Clamped to 5000g (factor 50)
    expect(scalePer100gMacros(per100, 99999).caloriesKcal).toBe(8250);
    expect(scalePer100gMacros(per100, 200).proteinG).toBe(62);
  });

  it('consulta Open Food Facts por código de barras (éxito, kJ->kcal, sal->sodio y código inválido)', async () => {
    await expect(lookupBarcodeOpenFoodFacts('123')).rejects.toThrow(/mínimo 6 dígitos/);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 1,
        product: {
          code: '7501055310883',
          product_name_es: 'Yogur Griego Natural',
          brands: 'Alba Dairy',
          serving_size: '150 g',
          nutriments: {
            energy_100g: 418.4, // -> ~100 kcal
            proteins_100g: 10.2,
            carbohydrates_100g: 4.1,
            fat_100g: 2.0,
            salt_100g: 0.25, // -> 100 mg sodium
          },
        },
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const item1 = await lookupBarcodeOpenFoodFacts('750-1055310883');
    const item2 = await lookupBarcodeOpenFoodFacts('7501055310883');

    expect(item1).toMatchObject({
      id: 'off_7501055310883',
      name: 'Yogur Griego Natural',
      source: 'open_food_facts',
      per100g: {
        caloriesKcal: 100,
        proteinG: 10.2,
        sodiumMg: 100,
      },
    });
    // Deterministic repeated query
    expect(item2).toEqual(item1);

    // Product not found or empty nutriments returns null
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 0 }) });
    expect(await lookupBarcodeOpenFoodFacts('12345678')).toBeNull();

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 1, product: { product_name: 'Sin datos' } }),
    });
    expect(await lookupBarcodeOpenFoodFacts('12345678')).toBeNull();
  });

  it('busca en USDA FDC + Open Food Facts, combina resultados y degrada con advertencia ante errores de red o HTTP', async () => {
    process.env.USDA_FDC_API_KEY = 'usda_test_key_999';

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('api.nal.usda.gov')) {
        return {
          ok: true,
          json: async () => ({
            foods: [
              {
                fdcId: 101,
                description: 'Chicken breast cooked',
                brandOwner: 'USDA',
                foodNutrients: [
                  { nutrientNumber: '208', value: 165 },
                  { nutrientNumber: '203', value: 31 },
                  { nutrientNumber: '204', value: 3.6 },
                  { nutrientNumber: '205', value: 0 },
                ],
              },
              {
                fdcId: 102,
                description: 'Zero food',
                foodNutrients: [{ nutrientNumber: '208', value: 0 }],
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          products: [
            {
              code: '999001',
              product_name: 'Pechuga de pollo cocida',
              nutriments: { 'energy-kcal_100g': 160, proteins_100g: 30, carbohydrates_100g: 0, fat_100g: 3 },
            },
          ],
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const combined = await searchNutritionDatabases('pechuga de pollo cocida');
    expect(combined.usdaConfigured).toBe(true);
    expect(combined.albaCatalogCount).toBe(463);
    expect(combined.warnings).toHaveLength(0);
    expect(Array.from(new Set(combined.results.map((r) => r.source)))).toEqual([
      'usda_fdc',
      'open_food_facts',
      'alba_catalog',
    ]);
    expect(
      combined.results.some(
        (r) => r.source === 'alba_catalog' && r.name.toLowerCase().includes('pechuga')
      )
    ).toBe(true);

    // Limit clamping and empty query handling
    expect(await searchOpenFoodFacts('   ')).toEqual([]);
    expect(await searchUsdaFoods('   ')).toEqual([]);

    // Network/HTTP resilience: USDA fails with 503 while OFF + Alba catalog succeed
    globalThis.fetch = vi.fn(async (url: string) => {
      if (url.includes('api.nal.usda.gov')) {
        return { ok: false, status: 503 };
      }
      return {
        ok: true,
        json: async () => ({
          products: [
            {
              code: '111222',
              product_name: 'Arroz blanco cocido',
              nutriments: { 'energy-kcal_100g': 130, proteins_100g: 2.7, carbohydrates_100g: 28, fat_100g: 0.3 },
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const partialFail = await searchNutritionDatabases('arroz cocido');
    expect(partialFail.results.some((r) => r.source === 'open_food_facts')).toBe(true);
    expect(partialFail.results.some((r) => r.source === 'alba_catalog')).toBe(true);
    expect(partialFail.warnings[0]).toContain('USDA FoodData Central');

    // Both external providers reject (network timeout/offline): Alba catalog still provides local reference!
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;
    const totalExternalFail = await searchNutritionDatabases('arroz cocido');
    expect(totalExternalFail.results.length).toBeGreaterThan(0);
    expect(totalExternalFail.results.every((r) => r.source === 'alba_catalog')).toBe(true);
    expect(totalExternalFail.warnings).toHaveLength(2);

    // Without Alba catalog, total external outage returns []
    const externalOnlyFail = await searchNutritionDatabases('arroz cocido', {
      includeAlbaCatalog: false,
    });
    expect(externalOnlyFail.results).toEqual([]);
    await expect(lookupBarcodeOpenFoodFacts('7501055310883')).rejects.toThrow(/ECONNREFUSED/);
  });

  it('puntúa candidatos por coincidencia bilingüe, estado crudo/cocido, penalización chatarra y plausibilidad calórica', () => {
    const cookedRiceCand: VerifiedFoodCandidate = {
      id: 'usda_rice_cooked',
      name: 'White rice cooked',
      source: 'usda_fdc',
      per100g: { caloriesKcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, fiberG: 0.4, sodiumMg: 1, sugarsG: 0.1 },
    };
    const rawRiceCand: VerifiedFoodCandidate = {
      id: 'off_rice_raw',
      name: 'White rice raw',
      source: 'open_food_facts',
      per100g: { caloriesKcal: 365, proteinG: 7, carbsG: 80, fatG: 0.7, fiberG: 1, sodiumMg: 2, sugarsG: 0.1 },
    };
    const junkCand: VerifiedFoodCandidate = {
      id: 'off_junk',
      name: 'Rice flavor cookie snack',
      source: 'open_food_facts',
      per100g: { caloriesKcal: 480, proteinG: 4, carbsG: 70, fatG: 20, fiberG: 1, sodiumMg: 300, sugarsG: 30 },
    };

    const ingredient = {
      name: 'Arroz blanco cocido',
      searchQuery: 'arroz blanco cocido',
      estimatedGrams: 150,
      visualEstimate: {
        caloriesKcal: 195, // 130 kcal/100g -> matches cooked rice closely!
        proteinG: 4,
        carbsG: 42,
        fatG: 0.5,
        fiberG: 0.6,
        sodiumMg: 2,
        sugarsG: 0.2,
      },
    };

    const rawEval = scoreNutritionCandidate(ingredient, rawRiceCand);
    expect(rawEval.plausible).toBe(false);
    expect(rawEval.plausibilityWarning).toContain('crudo o cocido');

    const junkEval = scoreNutritionCandidate(ingredient, junkCand);
    expect(junkEval.score).toBeLessThan(scoreNutritionCandidate(ingredient, cookedRiceCand).score);

    const best = selectBestNutritionCandidate(ingredient, [rawRiceCand, junkCand, cookedRiceCand]);
    expect(best.best?.id).toBe('usda_rice_cooked');
    expect(best.plausibilityWarning).toBeUndefined();

    // Unrelated candidates fall back to null
    const noMatch = selectBestNutritionCandidate(ingredient, [
      {
        id: 'off_unrelated',
        name: 'Aceite de oliva virgen extra',
        source: 'open_food_facts',
        per100g: { caloriesKcal: 884, proteinG: 0, carbsG: 0, fatG: 100, fiberG: 0, sodiumMg: 0, sugarsG: 0 },
      },
    ]);
    expect(noMatch.best).toBeNull();
  });

  it('enriquece ingredientes de Gemini con bases reales y hace fallback visual ante fallo de red', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (url.includes('banano')) {
        throw new Error('Network unreachable');
      }
      return {
        ok: true,
        json: async () => ({
          products: [
            {
              code: '777',
              product_name: 'Banana raw',
              nutriments: { 'energy-kcal_100g': 89, proteins_100g: 1.1, carbohydrates_100g: 23, fat_100g: 0.3 },
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const enriched = await enrichGeminiIngredientsWithDatabases([
      {
        name: 'Plátano maduro',
        searchQuery: 'banana',
        estimatedGrams: 120,
        confidence: 'alta',
        visualEstimate: {
          caloriesKcal: 105,
          proteinG: 1.3,
          carbsG: 27,
          fatG: 0.4,
          fiberG: 3,
          sodiumMg: 1,
          sugarsG: 14,
        },
      },
      {
        name: 'Platillo artesanal desconocido',
        searchQuery: 'platillo_artesanal_xyz_offline',
        estimatedGrams: 100,
        confidence: 'media',
        visualEstimate: {
          caloriesKcal: 90,
          proteinG: 1,
          carbsG: 22,
          fatG: 0.3,
          fiberG: 2,
          sodiumMg: 1,
          sugarsG: 10,
        },
      },
    ]);

    expect(enriched.usdaConfigured).toBe(false);
    expect(['open_food_facts', 'alba_catalog']).toContain(enriched.items[0].activeSource);
    expect(enriched.items[1].activeSource).toBe('gemini_visual_estimate');
  });

  it('expone el catálogo completo de 463 alimentos en 12 categorías y enriquece platos con 55 ingredientes (incluyendo Tempeh con fibra null)', async () => {
    const catalog = getAlbaFoodCatalogResponse();
    expect(catalog.totalFoods).toBe(463);
    expect(catalog.totalCategories).toBe(12);
    expect(catalog.items).toHaveLength(463);
    expect(catalog.cookingNote.toLowerCase()).toContain('casera vs. calle');

    // Offline external APIs -> enrichment falls back cleanly to Alba 450-food catalog for 55 ingredients
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;

    const fiftyFiveIngredients = Array.from({ length: 55 }, (_, idx) => {
      const sample = idx === 0 ? catalog.items.find((i) => i.name === 'Tempeh')! : catalog.items[idx];
      return {
        name: sample.name,
        searchQuery: sample.name,
        estimatedGrams: sample.defaultServingGrams ?? 100,
        confidence: 'alta' as const,
        visualEstimate: {
          caloriesKcal: sample.per100g.caloriesKcal,
          proteinG: sample.per100g.proteinG,
          carbsG: sample.per100g.carbsG,
          fatG: sample.per100g.fatG,
          fiberG: sample.per100g.fiberG ?? 0,
          sodiumMg: 0,
          sugarsG: 0,
        },
      };
    });

    const enriched = await enrichGeminiIngredientsWithDatabases(fiftyFiveIngredients);
    expect(enriched.items).toHaveLength(55);
    expect(enriched.items[0].activeSource).toBe('alba_catalog');
    expect(enriched.items[0].verifiedMatch?.name).toBe('Tempeh');
    expect(enriched.items[0].verifiedMatch?.per100g.fiberG).toBeNull();
  });

  it('resuelve variantes de cocción (horno vs. frito) y contexto casera vs. calle desde visión o hintText con alternativas rápidas', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;

    const enrichedCooking = await enrichGeminiIngredientsWithDatabases([
      {
        name: 'Pechuga de pollo empanizada frita',
        searchQuery: 'pollo pechuga empanizada frita',
        estimatedGrams: 150,
        confidence: 'alta',
        cookingMethod: 'frito_empanizado',
        visualEstimate: {
          caloriesKcal: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          fiberG: 0,
          sodiumMg: 0,
          sugarsG: 0,
        },
      },
      {
        name: 'Pechuga de pollo sin piel al horno',
        searchQuery: 'pollo pechuga sin piel al horno',
        estimatedGrams: 150,
        confidence: 'alta',
        cookingMethod: 'al_horno',
        visualEstimate: {
          caloriesKcal: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          fiberG: 0,
          sodiumMg: 0,
          sugarsG: 0,
        },
      },
    ]);

    expect(enrichedCooking.items[0].activeSource).toBe('alba_catalog');
    expect(enrichedCooking.items[0].verifiedMatch?.name).toBe('Pollo, pechuga empanizada, frita');
    expect(enrichedCooking.items[0].verifiedMatch?.per100g.caloriesKcal).toBe(286);
    expect(
      enrichedCooking.items[0].preparationAlternatives?.some(
        (alt) => alt.name === 'Pollo, pechuga sin piel, al horno'
      )
    ).toBe(true);

    expect(enrichedCooking.items[1].activeSource).toBe('alba_catalog');
    expect(enrichedCooking.items[1].verifiedMatch?.name).toBe('Pollo, pechuga sin piel, al horno');
    expect(enrichedCooking.items[1].verifiedMatch?.per100g.caloriesKcal).toBe(167);

    // Casera vs. Calle resolved from user hintText
    const burgerCasera = await enrichGeminiIngredientsWithDatabases(
      [
        {
          name: 'Hamburguesa clásica de res',
          searchQuery: 'hamburguesa clasica de res',
          estimatedGrams: 180,
          confidence: 'alta',
          visualEstimate: {
            caloriesKcal: 0,
            proteinG: 0,
            carbsG: 0,
            fatG: 0,
            fiberG: 0,
            sodiumMg: 0,
            sugarsG: 0,
          },
        },
      ],
      { hintText: 'hamburguesa casera' }
    );
    expect(burgerCasera.items[0].verifiedMatch?.name).toBe(
      'Hamburguesa clásica de res (versión casera)'
    );
    expect(burgerCasera.items[0].preparationContext).toBe('casera');
    expect(burgerCasera.items[0].preparationAmbiguous).toBeFalsy();
    expect(
      burgerCasera.items[0].preparationAlternatives?.some(
        (alt) => alt.name === 'Hamburguesa clásica de res (calle / fast food)'
      )
    ).toBe(true);

    const burgerCalle = await enrichGeminiIngredientsWithDatabases(
      [
        {
          name: 'Hamburguesa clásica de res',
          searchQuery: 'hamburguesa clasica de res',
          estimatedGrams: 180,
          confidence: 'alta',
          visualEstimate: {
            caloriesKcal: 0,
            proteinG: 0,
            carbsG: 0,
            fatG: 0,
            fiberG: 0,
            sodiumMg: 0,
            sugarsG: 0,
          },
        },
      ],
      { hintText: 'hamburguesa callejera' }
    );
    expect(burgerCalle.items[0].verifiedMatch?.name).toBe(
      'Hamburguesa clásica de res (calle / fast food)'
    );
    expect(burgerCalle.items[0].preparationContext).toBe('calle');

    // Ambiguous fast food without hint marks preparationAmbiguous so UI prompts 1-tap swap
    const burgerAmbiguous = await enrichGeminiIngredientsWithDatabases([
      {
        name: 'Hamburguesa clásica de res',
        searchQuery: 'hamburguesa clasica de res',
        estimatedGrams: 180,
        confidence: 'alta',
        preparationAmbiguous: true,
        visualEstimate: {
          caloriesKcal: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          fiberG: 0,
          sodiumMg: 0,
          sugarsG: 0,
        },
      },
    ]);
    expect(burgerAmbiguous.items[0].preparationAmbiguous).toBe(true);
    expect((burgerAmbiguous.items[0].preparationAlternatives || []).length).toBeGreaterThanOrEqual(1);
  });
});
