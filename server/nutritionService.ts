import type { GeminiAnalyzedIngredient } from './geminiService.js';
import {
  ALBA_FOOD_CATALOG,
  ALBA_FOOD_CATALOG_COOKING_NOTE,
  ALBA_FOOD_CATALOG_DISCLAIMER,
  ALBA_FOOD_CATALOG_LIMITATIONS,
  ALBA_FOOD_CATALOG_SPICES_NOTE,
  ALBA_FOOD_CATEGORY_SUMMARY,
  catalogEntryToFoodCandidate,
  findPreparationVariantsForFood,
  normalizeFoodKey,
  searchAlbaCatalogEntries,
  searchAlbaCatalogFoods,
} from '../shared/foodCatalog.js';
import {
  type CookingMethod,
  detectCookingMethodsFromText,
  detectPreparationContextFromText,
  type EnrichedFoodScanItem,
  type NutritionDataSource,
  type Per100gNutrition,
  type PreparationContext,
  roundNutritionValue,
  sanitizeBarcodeCode,
  sanitizeNutritionSearchQuery,
  scalePer100gMacros,
  type VerifiedFoodCandidate,
} from '../shared/nutritionShared.js';
import {
  arePreparationsCompatible,
  cookingMethodToPreparationState,
  detectPreparationStateFromText,
  evaluateTechnicalConfidence,
  resolveFoodDensityProfile,
  type VisualCalibrationReference,
} from '../shared/portionEstimationEngine.js';

export type {
  EnrichedFoodScanItem,
  NutritionDataSource,
  Per100gNutrition,
  VerifiedFoodCandidate,
};
export { scalePer100gMacros, searchAlbaCatalogFoods };

export function getAlbaFoodCatalogResponse(params?: {
  q?: string;
  category?: string;
  limit?: number;
}) {
  const query = sanitizeNutritionSearchQuery(params?.q || '');
  const category = (params?.category || '').trim();
  const limit = params?.limit ?? ALBA_FOOD_CATALOG.length;
  const entries = searchAlbaCatalogEntries(query, {
    category: category || undefined,
    limit,
  });
  return {
    totalFoods: ALBA_FOOD_CATALOG.length,
    totalCategories: ALBA_FOOD_CATEGORY_SUMMARY.length,
    categories: ALBA_FOOD_CATEGORY_SUMMARY,
    disclaimer: ALBA_FOOD_CATALOG_DISCLAIMER,
    spicesNote: ALBA_FOOD_CATALOG_SPICES_NOTE,
    cookingNote: ALBA_FOOD_CATALOG_COOKING_NOTE,
    limitations: ALBA_FOOD_CATALOG_LIMITATIONS,
    items: entries.map(catalogEntryToFoodCandidate),
  };
}

const REQUEST_TIMEOUT_MS = 9_000;
const USER_AGENT = 'AlbaFitness/1.0 (contact@albafitness.app)';

const ES_TO_EN_FOOD_TOKENS: Record<string, string[]> = {
  pollo: ['chicken'],
  pechuga: ['breast'],
  muslo: ['thigh'],
  arroz: ['rice'],
  blanco: ['white'],
  integral: ['brown', 'whole'],
  huevo: ['egg'],
  huevos: ['eggs', 'egg'],
  avena: ['oats', 'oatmeal'],
  manzana: ['apple'],
  platano: ['banana'],
  banano: ['banana'],
  carne: ['beef', 'meat'],
  res: ['beef'],
  cerdo: ['pork'],
  salmon: ['salmon'],
  atun: ['tuna'],
  papa: ['potato'],
  patata: ['potato'],
  camote: ['sweet', 'potato'],
  batata: ['sweet', 'potato'],
  pan: ['bread'],
  queso: ['cheese'],
  leche: ['milk'],
  yogur: ['yogurt'],
  griego: ['greek'],
  aguacate: ['avocado'],
  palta: ['avocado'],
  frijol: ['beans', 'bean'],
  frijoles: ['beans', 'bean'],
  lenteja: ['lentils'],
  lentejas: ['lentils'],
  garbanzo: ['chickpeas'],
  garbanzos: ['chickpeas'],
  espinaca: ['spinach'],
  brocoli: ['broccoli'],
  tomate: ['tomato'],
  ensalada: ['salad'],
  pasta: ['pasta'],
  aceite: ['oil'],
  oliva: ['olive'],
  cocido: ['cooked'],
  cocida: ['cooked'],
  hervido: ['boiled', 'cooked'],
  hervida: ['boiled', 'cooked'],
  asado: ['grilled', 'roasted'],
  asada: ['grilled', 'roasted'],
  plancha: ['grilled'],
  horno: ['baked', 'oven', 'roasted'],
  horneado: ['baked', 'oven'],
  horneada: ['baked', 'oven'],
  vapor: ['steamed'],
  sancochado: ['boiled'],
  sancochada: ['boiled'],
  salsa: ['sauce', 'braised'],
  guisado: ['stewed', 'braised'],
  crudo: ['raw', 'uncooked'],
  cruda: ['raw', 'uncooked'],
  frito: ['fried'],
  frita: ['fried'],
  empanizado: ['breaded', 'fried'],
  empanizada: ['breaded', 'fried'],
  solomillo: ['sirloin', 'tenderloin'],
  lomito: ['tenderloin', 'sirloin'],
  hamburguesa: ['burger', 'hamburger'],
  casera: ['homemade'],
  casero: ['homemade'],
  calle: ['street', 'fast', 'food'],
  callejero: ['street', 'fast', 'food'],
  callejera: ['street', 'fast', 'food'],
};

const COOKED_WORDS = ['cooked', 'boiled', 'steamed', 'grilled', 'roasted', 'baked', 'fried', 'cocido', 'cocida', 'asado', 'asada', 'hervido', 'horno', 'plancha', 'frito', 'frita'];
const RAW_WORDS = ['raw', 'uncooked', 'dry', 'crudo', 'cruda', 'seco'];
const JUNK_WORDS = ['candy', 'cookie', 'cookies', 'snack', 'chip', 'chips', 'flavor', 'flavored', 'soda', 'syrup', 'dressing', 'cake', 'ice cream', 'galleta', 'refresco', 'botana'];

function normalizeSearchWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function expandBilingualTokens(text: string): Set<string> {
  const base = normalizeSearchWords(text);
  const out = new Set<string>(base);
  for (const token of base) {
    const mapped = ES_TO_EN_FOOD_TOKENS[token];
    if (mapped) {
      for (const m of mapped) out.add(m);
    }
  }
  return out;
}

export function getUsdaApiKey(): string {
  const raw = (process.env.USDA_FDC_API_KEY || '').trim();
  if (!raw || raw === 'MY_USDA_FDC_API_KEY' || raw === 'DEMO_KEY') {
    return '';
  }
  return raw;
}

export function isUsdaConfigured(): boolean {
  return getUsdaApiKey().length > 0;
}

// Macro scaling and rounding now live in ../shared/nutritionShared.js

export function scoreNutritionCandidate(
  ingredient: Pick<
    GeminiAnalyzedIngredient,
    'name' | 'searchQuery' | 'estimatedGrams' | 'visualEstimate' | 'cookingMethod' | 'preparationContext'
  >,
  candidate: VerifiedFoodCandidate
): {
  score: number;
  plausible: boolean;
  plausibilityWarning?: string;
  reason: string;
} {
  const ingredientText = `${ingredient.name} ${ingredient.searchQuery || ''}`;
  const queryTokens = expandBilingualTokens(ingredientText);
  const candTokens = expandBilingualTokens(`${candidate.name} ${candidate.brand || ''}`);

  let overlap = 0;
  for (const t of queryTokens) {
    if (candTokens.has(t)) overlap += 1;
  }

  let score = overlap * 18;
  if (candidate.source === 'usda_fdc') score += 6;
  else if (candidate.source === 'alba_catalog') score += 4;

  const queryWantsCooked = COOKED_WORDS.some((w) => queryTokens.has(w));
  const queryWantsRaw = RAW_WORDS.some((w) => queryTokens.has(w));
  const candIsCooked = COOKED_WORDS.some((w) => candTokens.has(w));
  const candIsRaw = RAW_WORDS.some((w) => candTokens.has(w));

  if (queryWantsCooked && candIsCooked) score += 16;
  if (queryWantsCooked && candIsRaw) score -= 24;
  if (queryWantsRaw && candIsRaw) score += 14;
  if (queryWantsRaw && candIsCooked) score -= 18;

  // Explicit 13-state preparation compatibility guard (never mix raw/dry with cooked/fried tables)
  const wantedPrepState =
    ('preparationState' in ingredient
      ? (ingredient as { preparationState?: ReturnType<typeof detectPreparationStateFromText> })
          .preparationState
      : null) ??
    detectPreparationStateFromText(ingredientText) ??
    cookingMethodToPreparationState(ingredient.cookingMethod);
  const candPrepState =
    candidate.preparationState ??
    detectPreparationStateFromText(candidate.name) ??
    cookingMethodToPreparationState(candidate.cookingMethod);
  if (wantedPrepState && candPrepState) {
    if (wantedPrepState === candPrepState) {
      score += 24;
    } else if (!arePreparationsCompatible(wantedPrepState, candPrepState)) {
      score -= 42;
    }
  }

  // Fine-grained cooking method alignment (e.g. al_horno vs frito_empanizado vs plancha_asado)
  const wantedMethods = new Set<CookingMethod>(detectCookingMethodsFromText(ingredientText));
  if (ingredient.cookingMethod) {
    wantedMethods.add(ingredient.cookingMethod);
  }
  const candMethods = new Set<CookingMethod>(detectCookingMethodsFromText(candidate.name));
  if (candidate.cookingMethod) {
    candMethods.add(candidate.cookingMethod);
  }
  if (wantedMethods.size > 0 && candMethods.size > 0) {
    const methodMatch = Array.from(wantedMethods).some((m) => candMethods.has(m));
    if (methodMatch) {
      score += 28;
    } else {
      score -= 22;
    }
  }

  // Preparation context alignment (casera vs calle / fast food)
  const wantedContext: PreparationContext | null =
    ingredient.preparationContext ?? detectPreparationContextFromText(ingredientText);
  const candContext: PreparationContext | null =
    candidate.preparationContext ?? detectPreparationContextFromText(candidate.name);
  if (wantedContext && candContext) {
    if (wantedContext === candContext) {
      score += 28;
    } else {
      score -= 24;
    }
  }

  const queryHasJunk = JUNK_WORDS.some((w) => queryTokens.has(w));
  const candHasJunk = JUNK_WORDS.some((w) => candTokens.has(w));
  if (!queryHasJunk && candHasJunk) {
    score -= 22;
  }

  // Normalize visualEstimate (portion-based for estimatedGrams) to per-100g BEFORE comparing to candidate.per100g!
  const grams = Math.max(1, Number(ingredient.estimatedGrams) || 100);
  const factorTo100g = 100 / grams;
  const visualKcalPer100g = (Number(ingredient.visualEstimate?.caloriesKcal) || 0) * factorTo100g;
  const candKcalPer100g = Number(candidate.per100g?.caloriesKcal) || 0;

  let plausible = true;
  let plausibilityWarning: string | undefined;

  if (visualKcalPer100g > 15 && candKcalPer100g > 15) {
    const ratio = Math.max(visualKcalPer100g, candKcalPer100g) / Math.min(visualKcalPer100g, candKcalPer100g);
    if (ratio > 2.5) {
      plausible = false;
      score -= 30;
      plausibilityWarning = `Diferencia calórica alta por 100g (${Math.round(candKcalPer100g)} kcal en base vs ~${Math.round(visualKcalPer100g)} kcal estimados); verifica si el alimento está crudo o cocido.`;
    } else if (ratio <= 1.35) {
      score += 12;
    }
  }

  if (overlap === 0) {
    score -= 25;
  }

  const sourceLabel =
    candidate.source === 'usda_fdc'
      ? 'USDA FDC'
      : candidate.source === 'alba_catalog'
      ? 'Base orientativa Alba Fitness'
      : 'Open Food Facts';
  const reason = `Coincidencia ${sourceLabel} (${overlap} términos, score ${Math.round(score)}).`;
  return { score, plausible, plausibilityWarning, reason };
}

export function selectBestNutritionCandidate(
  ingredient: Pick<
    GeminiAnalyzedIngredient,
    'name' | 'searchQuery' | 'estimatedGrams' | 'visualEstimate' | 'cookingMethod' | 'preparationContext'
  >,
  candidates: VerifiedFoodCandidate[]
): {
  best: VerifiedFoodCandidate | null;
  reason?: string;
  plausibilityWarning?: string;
} {
  if (!candidates || candidates.length === 0) {
    return { best: null, reason: 'Sin coincidencias en bases verificadas; se mantiene estimación visual.' };
  }

  const scored = candidates
    .map((cand) => ({
      cand,
      eval: scoreNutritionCandidate(ingredient, cand),
    }))
    .sort((a, b) => b.eval.score - a.eval.score);

  const top = scored[0];
  if (!top || top.eval.score < 12) {
    return {
      best: null,
      reason: 'Ningún candidato alcanzó coincidencia semántica mínima; usando estimación visual.',
    };
  }

  return {
    best: top.cand,
    reason: top.eval.reason,
    plausibilityWarning: top.eval.plausibilityWarning,
  };
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface OffProductRaw {
  code?: string;
  product_name?: string;
  product_name_es?: string;
  brands?: string;
  serving_size?: string;
  nutriments?: Record<string, unknown>;
}

function extractOffPer100g(nutriments: Record<string, unknown> | undefined): Per100gNutrition | null {
  if (!nutriments) return null;
  const kcal =
    nutriments['energy-kcal_100g'] ??
    nutriments['energy-kcal'] ??
    (typeof nutriments['energy_100g'] === 'number'
      ? Number(nutriments['energy_100g']) / 4.184
      : undefined);

  const protein = nutriments['proteins_100g'];
  const carbs = nutriments['carbohydrates_100g'];
  const fat = nutriments['fat_100g'];

  if (
    kcal === undefined &&
    protein === undefined &&
    carbs === undefined &&
    fat === undefined
  ) {
    return null;
  }

  const sodiumG = nutriments['sodium_100g'];
  const saltG = nutriments['salt_100g'];
  const sodiumMg =
    typeof sodiumG === 'number'
      ? sodiumG * 1000
      : typeof saltG === 'number'
      ? (saltG / 2.5) * 1000
      : 0;

  const rawFiber = nutriments['fiber_100g'];
  const rawSatFat = nutriments['saturated-fat_100g'];
  return {
    caloriesKcal: roundNutritionValue(kcal ?? 0, 0),
    proteinG: roundNutritionValue(protein ?? 0, 1),
    carbsG: roundNutritionValue(carbs ?? 0, 1),
    fatG: roundNutritionValue(fat ?? 0, 1),
    saturatedFatG:
      typeof rawSatFat === 'number' && Number.isFinite(rawSatFat)
        ? roundNutritionValue(rawSatFat, 1)
        : null,
    fiberG:
      typeof rawFiber === 'number' && Number.isFinite(rawFiber)
        ? roundNutritionValue(rawFiber, 1)
        : null,
    sodiumMg: roundNutritionValue(sodiumMg, 0),
    sugarsG: roundNutritionValue(nutriments['sugars_100g'] ?? 0, 1),
  };
}

export async function lookupBarcodeOpenFoodFacts(
  rawBarcode: string
): Promise<VerifiedFoodCandidate | null> {
  const cleanCode = sanitizeBarcodeCode(rawBarcode);
  if (cleanCode.length < 6) {
    throw new Error('Código de barras inválido (mínimo 6 dígitos numéricos).');
  }

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json?fields=code,product_name,product_name_es,brands,serving_size,nutriments`;
  const data = await fetchJsonWithTimeout<{ status?: number; product?: OffProductRaw }>(url);
  if (data.status !== 1 || !data.product) {
    return null;
  }

  const per100g = extractOffPer100g(data.product.nutriments);
  if (!per100g) {
    return null;
  }

  const name =
    (data.product.product_name_es || data.product.product_name || '').trim() ||
    `Producto ${cleanCode}`;

  return {
    id: `off_${cleanCode}`,
    name: name.slice(0, 100),
    brand: data.product.brands?.trim().slice(0, 60) || undefined,
    barcode: cleanCode,
    source: 'open_food_facts',
    servingLabel: data.product.serving_size?.trim().slice(0, 40) || undefined,
    per100g,
  };
}

export async function searchOpenFoodFacts(
  query: string,
  limit = 6
): Promise<VerifiedFoodCandidate[]> {
  const clean = sanitizeNutritionSearchQuery(query);
  if (!clean) return [];
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(clean)}&search_simple=1&action=process&json=1&page_size=${Math.min(12, Math.max(1, limit))}&fields=code,product_name,product_name_es,brands,serving_size,nutriments`;
  const data = await fetchJsonWithTimeout<{ products?: OffProductRaw[] }>(url);
  const products = Array.isArray(data.products) ? data.products : [];
  const results: VerifiedFoodCandidate[] = [];

  for (const p of products) {
    const per100g = extractOffPer100g(p.nutriments);
    const name = (p.product_name_es || p.product_name || '').trim();
    if (!per100g || !name) continue;
    results.push({
      id: `off_${p.code || results.length}`,
      name: name.slice(0, 100),
      brand: p.brands?.trim().slice(0, 60) || undefined,
      barcode: p.code || undefined,
      source: 'open_food_facts',
      servingLabel: p.serving_size?.trim().slice(0, 40) || undefined,
      per100g,
    });
  }
  return results;
}

interface UsdaFoodRaw {
  fdcId: number;
  description?: string;
  brandOwner?: string;
  foodNutrients?: Array<{
    nutrientNumber?: string;
    nutrientName?: string;
    value?: number;
    unitName?: string;
  }>;
}

function extractUsdaPer100g(food: UsdaFoodRaw): Per100gNutrition | null {
  const nutrients = Array.isArray(food.foodNutrients) ? food.foodNutrients : [];
  if (nutrients.length === 0) return null;

  const findMatch = (numbers: string[], fallbackName?: RegExp) => {
    for (const num of numbers) {
      const match = nutrients.find(
        (n) => n.nutrientNumber === num && typeof n.value === 'number' && Number.isFinite(n.value)
      );
      if (match) return match;
    }
    if (fallbackName) {
      const match = nutrients.find(
        (n) =>
          typeof n.nutrientName === 'string' &&
          fallbackName.test(n.nutrientName) &&
          typeof n.value === 'number' &&
          Number.isFinite(n.value)
      );
      if (match) return match;
    }
    return null;
  };

  const findVal = (numbers: string[], fallbackName?: RegExp): number => {
    const match = findMatch(numbers, fallbackName);
    return match && typeof match.value === 'number' ? match.value : 0;
  };

  const findOptionalVal = (numbers: string[], fallbackName?: RegExp): number | null => {
    const match = findMatch(numbers, fallbackName);
    return match && typeof match.value === 'number' ? match.value : null;
  };

  const caloriesKcal = roundNutritionValue(findVal(['208', '957', '958'], /^Energy$/i), 0);
  const proteinG = roundNutritionValue(findVal(['203'], /^Protein$/i), 1);
  const fatG = roundNutritionValue(findVal(['204'], /^Total lipid/i), 1);
  const rawSatFat = findOptionalVal(['606'], /^Fatty acids, total saturated/i);
  const carbsG = roundNutritionValue(findVal(['205'], /^Carbohydrate/i), 1);
  const rawFiber = findOptionalVal(['291'], /^Fiber/i);
  const fiberG = rawFiber === null ? null : roundNutritionValue(rawFiber, 1);
  const sodiumMg = roundNutritionValue(findVal(['307'], /^Sodium/i), 0);
  const sugarsG = roundNutritionValue(findVal(['269'], /^Sugars/i), 1);

  if (caloriesKcal === 0 && proteinG === 0 && carbsG === 0 && fatG === 0) {
    return null;
  }

  // Key micronutrients from USDA FoodData Central (strictly null when absent)
  const rawIron = findOptionalVal(['303'], /^Iron/i);
  const rawCalcium = findOptionalVal(['301'], /^Calcium/i);
  const rawPotassium = findOptionalVal(['306'], /^Potassium/i);
  const rawVitC = findOptionalVal(['401'], /^Vitamin C|Ascorbic acid/i);
  const vitDMatch = findMatch(['328', '324'], /^Vitamin D/i);
  let rawVitDMcg: number | null = null;
  if (vitDMatch && typeof vitDMatch.value === 'number') {
    const unit = String(vitDMatch.unitName || '').toUpperCase();
    rawVitDMcg = unit === 'IU' ? vitDMatch.value / 40 : vitDMatch.value;
  }

  const micronutrients =
    rawIron !== null ||
    rawCalcium !== null ||
    rawPotassium !== null ||
    rawVitDMcg !== null ||
    rawVitC !== null
      ? {
          ironMg: rawIron === null ? null : roundNutritionValue(rawIron, 2),
          calciumMg: rawCalcium === null ? null : roundNutritionValue(rawCalcium, 1),
          potassiumMg: rawPotassium === null ? null : roundNutritionValue(rawPotassium, 0),
          vitaminDMcg: rawVitDMcg === null ? null : roundNutritionValue(rawVitDMcg, 2),
          vitaminCMg: rawVitC === null ? null : roundNutritionValue(rawVitC, 1),
        }
      : undefined;

  return {
    caloriesKcal,
    proteinG,
    carbsG,
    fatG,
    saturatedFatG: rawSatFat === null ? null : roundNutritionValue(rawSatFat, 1),
    fiberG,
    sodiumMg,
    sugarsG,
    ...(micronutrients ? { micronutrients } : {}),
  };
}

export async function searchUsdaFoods(
  query: string,
  limit = 6
): Promise<VerifiedFoodCandidate[]> {
  const apiKey = getUsdaApiKey();
  if (!apiKey) return [];

  const clean = sanitizeNutritionSearchQuery(query);
  if (!clean) return [];

  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(clean)}&pageSize=${Math.min(12, Math.max(1, limit))}`;
  const data = await fetchJsonWithTimeout<{ foods?: UsdaFoodRaw[] }>(url);
  const foods = Array.isArray(data.foods) ? data.foods : [];
  const results: VerifiedFoodCandidate[] = [];

  for (const f of foods) {
    const per100g = extractUsdaPer100g(f);
    const name = (f.description || '').trim();
    if (!per100g || !name) continue;
    results.push({
      id: `usda_${f.fdcId}`,
      name: name.slice(0, 100),
      brand: f.brandOwner?.trim().slice(0, 60) || undefined,
      source: 'usda_fdc',
      per100g,
    });
  }
  return results;
}

export async function searchNutritionDatabases(
  query: string,
  options?: {
    includeAlbaCatalog?: boolean;
    category?: string;
    cookingMethod?: CookingMethod | null;
    preparationContext?: PreparationContext | null;
  }
): Promise<{
  query: string;
  usdaConfigured: boolean;
  albaCatalogCount: number;
  results: VerifiedFoodCandidate[];
  warnings: string[];
}> {
  const usdaConfigured = isUsdaConfigured();
  const includeAlbaCatalog = options?.includeAlbaCatalog !== false;
  const warnings: string[] = [];

  if (!usdaConfigured) {
    warnings.push(
      'USDA_FDC_API_KEY no configurada en el servidor; consultando Open Food Facts y la base orientativa de Alba Fitness.'
    );
  }

  const albaResults = includeAlbaCatalog
    ? searchAlbaCatalogFoods(query, {
        category: options?.category,
        cookingMethod: options?.cookingMethod,
        preparationContext: options?.preparationContext,
        limit: 12,
      })
    : [];

  const [usdaRes, offRes] = await Promise.allSettled([
    usdaConfigured ? searchUsdaFoods(query, 5) : Promise.resolve([]),
    searchOpenFoodFacts(query, 6),
  ]);

  const rawCombined: VerifiedFoodCandidate[] = [];
  if (usdaRes.status === 'fulfilled') {
    rawCombined.push(...usdaRes.value);
  } else {
    warnings.push('No se pudo consultar USDA FoodData Central en este momento.');
  }

  if (offRes.status === 'fulfilled') {
    rawCombined.push(...offRes.value);
  } else {
    warnings.push('No se pudo consultar Open Food Facts en este momento.');
  }

  if (albaResults.length > 0) {
    rawCombined.push(...albaResults);
  }

  // Deduplicate identical normalized name within the same source
  const seenKeys = new Set<string>();
  const combined: VerifiedFoodCandidate[] = [];
  for (const cand of rawCombined) {
    const key = `${cand.source}:${normalizeFoodKey(cand.name)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    combined.push(cand);
  }

  return {
    query,
    usdaConfigured,
    albaCatalogCount: ALBA_FOOD_CATALOG.length,
    results: combined,
    warnings,
  };
}

export async function enrichGeminiIngredientsWithDatabases(
  ingredients: GeminiAnalyzedIngredient[],
  options?: {
    hintText?: string;
    calibration?: VisualCalibrationReference | null;
    imageQualityOk?: boolean;
  }
): Promise<{
  usdaConfigured: boolean;
  items: EnrichedFoodScanItem[];
}> {
  const usdaConfigured = isUsdaConfigured();
  const CONCURRENCY = 6;
  const items: EnrichedFoodScanItem[] = new Array(ingredients.length);
  const hintText = (options?.hintText || '').trim();
  const hintCookingMethod = hintText ? detectCookingMethodsFromText(hintText)[0] ?? null : null;
  const hintPrepContext = hintText ? detectPreparationContextFromText(hintText) : null;

  for (let start = 0; start < ingredients.length; start += CONCURRENCY) {
    const batch = ingredients.slice(start, start + CONCURRENCY);
    const enrichedBatch = await Promise.all(
      batch.map(async (rawIng): Promise<EnrichedFoodScanItem> => {
        const detectedItemMethod =
          rawIng.cookingMethod ??
          detectCookingMethodsFromText(`${rawIng.name} ${rawIng.searchQuery || ''}`)[0] ??
          null;
        const detectedItemContext =
          rawIng.preparationContext ??
          detectPreparationContextFromText(`${rawIng.name} ${rawIng.searchQuery || ''}`) ??
          null;

        const effectiveCookingMethod = detectedItemMethod ?? hintCookingMethod;
        const effectivePrepContext = detectedItemContext ?? hintPrepContext;

        const ing: GeminiAnalyzedIngredient = {
          ...rawIng,
          cookingMethod: effectiveCookingMethod,
          preparationContext: effectivePrepContext,
        };

        let verifiedMatch: VerifiedFoodCandidate | null = null;
        let selectionReason: string | undefined;
        let plausibilityWarning: string | undefined;
        let candidatePool: VerifiedFoodCandidate[] = [];

        try {
          const dbLookup = await searchNutritionDatabases(ing.searchQuery || ing.name, {
            cookingMethod: effectiveCookingMethod,
            preparationContext: effectivePrepContext,
          });
          candidatePool = dbLookup.results;
          // Also include Spanish-name Alba catalog candidates in the pool so cooking/context matches compete fairly
          const spanishAlba = searchAlbaCatalogFoods(ing.name, {
            cookingMethod: effectiveCookingMethod,
            preparationContext: effectivePrepContext,
            limit: 8,
          });
          if (spanishAlba.length > 0) {
            const existingIds = new Set(candidatePool.map((c) => c.id));
            for (const c of spanishAlba) {
              if (!existingIds.has(c.id)) {
                candidatePool.push(c);
                existingIds.add(c.id);
              }
            }
          }
          const selected = selectBestNutritionCandidate(ing, candidatePool);
          verifiedMatch = selected.best;
          selectionReason = selected.reason;
          plausibilityWarning = selected.plausibilityWarning;
        } catch {
          candidatePool = searchAlbaCatalogFoods(ing.searchQuery || ing.name, {
            cookingMethod: effectiveCookingMethod,
            preparationContext: effectivePrepContext,
            limit: 8,
          });
          const selected = selectBestNutritionCandidate(ing, candidatePool);
          verifiedMatch = selected.best;
          selectionReason = selected.reason;
          plausibilityWarning = selected.plausibilityWarning;
        }

        // Secondary local Alba Catalog fallback using Spanish name or core keywords
        if (!verifiedMatch) {
          const nameCatalog = searchAlbaCatalogFoods(ing.name, {
            cookingMethod: effectiveCookingMethod,
            preparationContext: effectivePrepContext,
            limit: 8,
          });
          if (nameCatalog.length > 0) {
            const selectedName = selectBestNutritionCandidate(ing, nameCatalog);
            if (selectedName.best) {
              verifiedMatch = selectedName.best;
              selectionReason = selectedName.reason;
              plausibilityWarning = selectedName.plausibilityWarning;
            }
            candidatePool = [...candidatePool, ...nameCatalog];
          }
        }

        // Tertiary core-noun catalog fallback for verbose dish ingredient labels (e.g. "Pechuga de pollo con especias frescas")
        if (!verifiedMatch) {
          const coreWords = normalizeSearchWords(ing.searchQuery || ing.name)
            .filter((w) => w.length >= 3 && !['con', 'sin', 'para', 'del', 'las', 'los', 'una', 'unos', 'unas', 'tipo', 'estilo', 'fresco', 'fresca', 'casero', 'casera'].includes(w));
          if (coreWords.length >= 1) {
            const conciseQuery = coreWords.slice(0, 2).join(' ');
            const conciseCatalog = searchAlbaCatalogFoods(conciseQuery, {
              cookingMethod: effectiveCookingMethod,
              preparationContext: effectivePrepContext,
              limit: 6,
            });
            if (conciseCatalog.length > 0) {
              const selectedConcise = selectBestNutritionCandidate(ing, conciseCatalog);
              if (selectedConcise.best) {
                verifiedMatch = selectedConcise.best;
                selectionReason = selectedConcise.reason;
                plausibilityWarning = selectedConcise.plausibilityWarning;
              }
              candidatePool = [...candidatePool, ...conciseCatalog];
            }
          }
        }

        // Resolve sibling cooking-method & homemade-vs-street variants for 1-tap user swaps
        const resolvedCookingMethod =
          effectiveCookingMethod ?? verifiedMatch?.cookingMethod ?? null;
        const resolvedPrepContext =
          effectivePrepContext ?? verifiedMatch?.preparationContext ?? null;

        const preparationAlternatives = findPreparationVariantsForFood(
          {
            id: verifiedMatch?.id,
            name: verifiedMatch?.name || ing.name,
            variantGroup: verifiedMatch?.variantGroup,
            cookingMethod: resolvedCookingMethod,
            preparationContext: resolvedPrepContext,
          },
          4
        );

        const hasCounterpartContext = preparationAlternatives.some(
          (alt) => Boolean(alt.preparationContext)
        );
        const hasDifferentCookingVariants = preparationAlternatives.some(
          (alt) => Boolean(alt.cookingMethod)
        );
        const preparationAmbiguous =
          Boolean(rawIng.preparationAmbiguous) ||
          (hasCounterpartContext && !effectivePrepContext) ||
          (hasDifferentCookingVariants && !effectiveCookingMethod && preparationAlternatives.length > 0);

        // Build 2-3 distinct alternatives for low-confidence confirmation (prioritizing preparation variants!)
        const seenAltKeys = new Set<string>();
        if (verifiedMatch) {
          seenAltKeys.add(normalizeFoodKey(verifiedMatch.name));
        }

        const alternatives: VerifiedFoodCandidate[] = [];
        for (const prepAlt of preparationAlternatives) {
          const key = normalizeFoodKey(prepAlt.name);
          if (seenAltKeys.has(key)) continue;
          seenAltKeys.add(key);
          alternatives.push(prepAlt);
          if (alternatives.length >= 3) break;
        }

        if (alternatives.length < 3) {
          const scoredAlts = candidatePool
            .map((cand) => ({
              cand,
              score: scoreNutritionCandidate(ing, cand).score,
            }))
            .sort((a, b) => b.score - a.score);

          for (const entry of scoredAlts) {
            const key = normalizeFoodKey(entry.cand.name);
            if (seenAltKeys.has(key)) continue;
            seenAltKeys.add(key);
            alternatives.push(entry.cand);
            if (alternatives.length >= 3) break;
          }
        }

        if (alternatives.length < 3) {
          const tokenFallback = searchAlbaCatalogFoods(
            ing.name.split(/\s+/)[0] || ing.searchQuery || '',
            { limit: 6 }
          );
          for (const cand of tokenFallback) {
            const key = normalizeFoodKey(cand.name);
            if (seenAltKeys.has(key)) continue;
            seenAltKeys.add(key);
            alternatives.push(cand);
            if (alternatives.length >= 3) break;
          }
        }

        const hasVisual =
          ing.hasVisualEstimate ??
          (ing.visualEstimate.caloriesKcal > 0 ||
            ing.visualEstimate.proteinG > 0 ||
            ing.visualEstimate.carbsG > 0 ||
            ing.visualEstimate.fatG > 0);

        // Safety net: never leave the user with a dead 0 kcal item when neither exact match nor visual estimate had energy
        let promotedApproxMatch = false;
        if (!verifiedMatch && !hasVisual && alternatives.length > 0) {
          const bestAlt = alternatives[0];
          const altEval = scoreNutritionCandidate(ing, bestAlt);
          if (altEval.score > 0 && bestAlt.per100g.caloriesKcal > 0) {
            verifiedMatch = bestAlt;
            promotedApproxMatch = true;
            selectionReason = `Coincidencia aproximada en catálogo (${bestAlt.name}); confirma o ajusta gramos.`;
          }
        }

        const resolvedPreparationState =
          ing.preparationState ??
          verifiedMatch?.preparationState ??
          cookingMethodToPreparationState(resolvedCookingMethod) ??
          detectPreparationStateFromText(`${verifiedMatch?.name || ing.name} ${ing.searchQuery}`) ??
          null;

        const densityProfile = resolveFoodDensityProfile(
          `${verifiedMatch?.name || ing.name} ${ing.searchQuery}`,
          resolvedPreparationState
        );
        const densityGPerMl =
          ing.densityGPerMl ??
          verifiedMatch?.densityGPerMl ??
          (densityProfile ? densityProfile.densityGPerMl : null);

        const preparationAligned =
          !resolvedPreparationState ||
          !verifiedMatch?.preparationState ||
          arePreparationsCompatible(resolvedPreparationState, verifiedMatch.preparationState);

        // Phase 9: Deterministic technical confidence based on real criteria when calibration/uncertainty metadata is active
        let finalConfidence: 'alta' | 'media' | 'baja' =
          verifiedMatch && !promotedApproxMatch ? ing.confidence : 'baja';
        let confidenceMissingCriteria: string[] | undefined;
        let finalUncertaintyReason = ing.uncertaintyReason ?? null;

        if (
          options?.calibration !== undefined ||
          ing.isMixedDish ||
          ing.occluded ||
          !preparationAligned
        ) {
          const techConf = evaluateTechnicalConfidence({
            modelConfidence: ing.confidence,
            calibration: options?.calibration ?? null,
            hasVerifiedMatch: Boolean(verifiedMatch && !promotedApproxMatch),
            preparationAligned,
            preparationAmbiguous,
            isMixedDish: Boolean(ing.isMixedDish),
            occluded: Boolean(ing.occluded),
            hasFoodSpecificDensity: densityGPerMl !== null,
            imageQualityOk: options?.imageQualityOk ?? true,
          });
          finalConfidence = techConf.confidence;
          if (techConf.missingCriteria.length > 0) {
            confidenceMissingCriteria = techConf.missingCriteria;
            if (!finalUncertaintyReason && techConf.uncertaintySummary) {
              finalUncertaintyReason = techConf.uncertaintySummary;
            }
          }
        }

        return {
          name: ing.name,
          searchQuery: ing.searchQuery,
          estimatedGrams: ing.estimatedGrams,
          confidence: finalConfidence,
          ...(resolvedCookingMethod ? { cookingMethod: resolvedCookingMethod } : {}),
          ...(resolvedPreparationState ? { preparationState: resolvedPreparationState } : {}),
          ...(resolvedPrepContext ? { preparationContext: resolvedPrepContext } : {}),
          ...(preparationAmbiguous ? { preparationAmbiguous: true } : {}),
          ...(ing.volumeMl !== undefined && ing.volumeMl !== null ? { volumeMl: ing.volumeMl } : {}),
          ...(ing.unit ? { unit: ing.unit } : {}),
          ...(ing.estimationMethod ? { estimationMethod: ing.estimationMethod } : {}),
          ...(ing.plausibleRangeG ? { plausibleRangeG: ing.plausibleRangeG } : {}),
          ...(finalUncertaintyReason ? { uncertaintyReason: finalUncertaintyReason } : {}),
          ...(confidenceMissingCriteria ? { confidenceMissingCriteria } : {}),
          ...(densityGPerMl !== null ? { densityGPerMl } : {}),
          ...(ing.isMixedDish ? { isMixedDish: true } : {}),
          ...(ing.occluded ? { occluded: true } : {}),
          activeSource: verifiedMatch ? verifiedMatch.source : 'gemini_visual_estimate',
          verifiedMatch,
          alternatives,
          ...(preparationAlternatives.length > 0 ? { preparationAlternatives } : {}),
          visualEstimate: ing.visualEstimate,
          hasVisualEstimate: hasVisual,
          selectionReason,
          plausibilityWarning,
        };
      })
    );

    enrichedBatch.forEach((entry, offset) => {
      items[start + offset] = entry;
    });
  }

  return {
    usdaConfigured,
    items,
  };
}
