import type {
  FoodPreparationState,
  FoodValueOrigin,
  PortionEstimationMethod,
  PortionUnit,
} from './portionEstimationEngine.js';

export type NutritionDataSource =
  | 'usda_fdc'
  | 'open_food_facts'
  | 'alba_catalog'
  | 'gemini_visual_estimate';

export type FoodItemSource = NutritionDataSource | 'user_adjusted';

export type CookingMethod =
  | 'crudo'
  | 'al_vapor'
  | 'hervido'
  | 'al_horno'
  | 'plancha_asado'
  | 'en_salsa'
  | 'frito_empanizado';

export type PreparationContext = 'casera' | 'calle';

export const COOKING_METHOD_LABELS: Record<CookingMethod, string> = {
  crudo: 'Crudo',
  al_vapor: 'Al vapor',
  hervido: 'Hervido / sancochado',
  al_horno: 'Al horno / airfryer',
  plancha_asado: 'A la plancha / asado',
  en_salsa: 'En salsa / guisado',
  frito_empanizado: 'Frito / empanizado',
};

export const PREPARATION_CONTEXT_LABELS: Record<PreparationContext, string> = {
  casera: 'Versión casera',
  calle: 'Calle / fast food',
};

function normalizePrepText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectCookingMethodsFromText(text: string): CookingMethod[] {
  const norm = normalizePrepText(text);
  if (!norm) return [];
  const methods: CookingMethod[] = [];

  // Check breaded/fried first because "empanizada, al horno" vs "empanizada, frita" matters
  const hasAirfryerOrOven =
    /\b(al horno|horno|horneado|horneada|horneados|horneadas|airfryer|air fryer|baked|oven)\b/.test(
      norm
    );
  const hasExplicitFried =
    /\b(frito|frita|fritos|fritas|chicharron|tempura|broaster|deep fried|pan fried|fried)\b/.test(
      norm
    );
  const hasBreaded = /\b(empanizado|empanizada|empanizadas|rebozado|rebozados|milanesa|escalope|breaded|battered)\b/.test(
    norm
  );

  // "papas fritas al horno" or "pechuga empanizada, al horno" -> oven, not deep-fried
  const isOvenCounterpart =
    hasAirfryerOrOven &&
    (/\b(papas fritas al horno|al horno \/ airfryer|empanizada,?\s*al horno|empanizado,?\s*al horno|casero horno)\b/.test(
      norm
    ) ||
      !hasExplicitFried);

  if (hasAirfryerOrOven) {
    methods.push('al_horno');
  }
  if ((hasExplicitFried || (hasBreaded && !hasAirfryerOrOven)) && !isOvenCounterpart) {
    methods.push('frito_empanizado');
  }
  if (
    /\b(plancha|asado|asada|asadas|parrilla|rostizado|rostizada|sellado|bbq|comal|grilled|broiled|seared|roasted)\b/.test(
      norm
    )
  ) {
    methods.push('plancha_asado');
  }
  if (/\b(al vapor|vapor|steamed)\b/.test(norm)) {
    methods.push('al_vapor');
  }
  if (
    /\b(hervido|hervida|sancochado|sancochada|escalfado|en caldo|boiled|poached)\b/.test(norm)
  ) {
    methods.push('hervido');
  }
  if (
    /\b(en salsa|salsa|guisado|guisada|estofado|al ajillo|ajillo|criolla|encebollado|tarkari|braised|sauce)\b/.test(
      norm
    )
  ) {
    methods.push('en_salsa');
  }
  if (/\b(crudo|cruda|crudas|sashimi|carpaccio|raw|uncooked)\b/.test(norm)) {
    methods.push('crudo');
  }

  return Array.from(new Set(methods));
}

export function normalizeCookingMethod(raw: unknown): CookingMethod | null {
  if (typeof raw !== 'string') return null;
  const norm = normalizePrepText(raw);
  if (!norm || norm === 'desconocido' || norm === 'unknown' || norm === 'none') return null;
  if (
    norm === 'crudo' ||
    norm === 'al_vapor' ||
    norm === 'hervido' ||
    norm === 'al_horno' ||
    norm === 'plancha_asado' ||
    norm === 'en_salsa' ||
    norm === 'frito_empanizado'
  ) {
    return norm;
  }
  const detected = detectCookingMethodsFromText(norm);
  return detected[0] ?? null;
}

export function detectPreparationContextFromText(text: string): PreparationContext | null {
  const norm = normalizePrepText(text);
  if (!norm) return null;
  const isHomemade =
    /\b(casera|casero|version casera|hecho en casa|hecha en casa|en casa|homemade|home made|ligera|ligero)\b/.test(
      norm
    );
  const isStreet =
    /\b(calle|callejera|callejero|callejeros|fast food|fastfood|comercial|cadena|tienda|fiesta|street|takeout|delivery|restaurante|restaurant|comida rapida)\b/.test(
      norm
    );
  if (isHomemade && !isStreet) return 'casera';
  if (isStreet && !isHomemade) return 'calle';
  return null;
}

export function normalizePreparationContext(raw: unknown): PreparationContext | null {
  if (typeof raw !== 'string') return null;
  const norm = normalizePrepText(raw);
  if (!norm || norm === 'desconocido' || norm === 'unknown' || norm === 'none') return null;
  if (norm === 'casera' || norm === 'casero') return 'casera';
  if (norm === 'calle' || norm === 'comercial' || norm === 'fast_food') return 'calle';
  return detectPreparationContextFromText(norm);
}

export interface MicronutrientProfile {
  /** null indica dato no disponible, nunca 0 inventado. */
  ironMg: number | null;
  calciumMg: number | null;
  potassiumMg: number | null;
  vitaminDMcg: number | null;
  vitaminCMg: number | null;
}

export interface Per100gNutrition {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** null o undefined indica dato no disponible, nunca 0 inventado. */
  saturatedFatG?: number | null;
  /** null indica dato no disponible (n/d), nunca un 0 inventado. */
  fiberG: number | null;
  sodiumMg: number;
  sugarsG: number;
  micronutrients?: MicronutrientProfile;
}

export interface DailyNutritionTotals {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  saturatedFatG?: number | null;
  fiberG: number;
  sodiumMg: number;
  sugarsG: number;
}

export interface VerifiedFoodCandidate {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  category?: string;
  source: 'usda_fdc' | 'open_food_facts' | 'alba_catalog';
  version?: string;
  synonyms?: readonly string[];
  servingLabel?: string;
  defaultServingGrams?: number;
  isApproximate?: boolean;
  smallPortionNote?: string;
  disclaimer?: string;
  cookingMethod?: CookingMethod;
  preparationState?: FoodPreparationState;
  preparationContext?: PreparationContext;
  densityGPerMl?: number | null;
  variantGroup?: string;
  per100g: Per100gNutrition;
}

export interface EnrichedFoodScanItem {
  name: string;
  searchQuery?: string;
  estimatedGrams: number;
  volumeMl?: number | null;
  unit?: PortionUnit;
  estimationMethod?: PortionEstimationMethod;
  plausibleRangeG?: [number, number];
  uncertaintyReason?: string | null;
  confidence: 'alta' | 'media' | 'baja';
  confidenceMissingCriteria?: string[];
  cookingMethod?: CookingMethod | null;
  preparationState?: FoodPreparationState | null;
  preparationContext?: PreparationContext | null;
  preparationAmbiguous?: boolean;
  isMixedDish?: boolean;
  occluded?: boolean;
  densityGPerMl?: number | null;
  activeSource: NutritionDataSource;
  verifiedMatch: VerifiedFoodCandidate | null;
  alternatives?: VerifiedFoodCandidate[];
  preparationAlternatives?: VerifiedFoodCandidate[];
  visualEstimate: Per100gNutrition;
  hasVisualEstimate?: boolean;
  selectionReason?: string;
  plausibilityWarning?: string;
}

export interface SanitizedFoodItemInput {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  category?: string;
  grams: number;
  quantity?: number;
  unit?: PortionUnit;
  volumeMl?: number | null;
  preparationState?: FoodPreparationState | null;
  estimationMethod?: PortionEstimationMethod;
  plausibleRangeG?: [number, number];
  uncertaintyReason?: string;
  confidenceMissingCriteria?: string[];
  valueOrigin?: FoodValueOrigin;
  referenceNutritionId?: string;
  originalEstimatedGrams?: number;
  source: FoodItemSource;
  confidence?: 'alta' | 'media' | 'baja';
  plausibilityWarning?: string;
  selectionReason?: string;
  smallPortionNote?: string;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  saturatedFatG?: number | null;
  fiberG: number | null;
  sodiumMg: number;
  sugarsG: number;
  micronutrients?: MicronutrientProfile;
}

export function roundNutritionValue(val: unknown, decimals = 1): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

export function roundOptionalNutritionValue(
  val: unknown,
  decimals = 1
): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    if (!trimmed || trimmed === 'n/d' || trimmed === 'nd' || trimmed === 'null') {
      return null;
    }
  }
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return 0;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

export function clampFoodGrams(grams: unknown, min = 0, max = 5000): number {
  const n = typeof grams === 'number' && Number.isFinite(grams) ? grams : Number(grams);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeMicronutrientProfile(
  raw?: Partial<MicronutrientProfile> | null
): MicronutrientProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const profile: MicronutrientProfile = {
    ironMg: roundOptionalNutritionValue(raw.ironMg, 2),
    calciumMg: roundOptionalNutritionValue(raw.calciumMg, 1),
    potassiumMg: roundOptionalNutritionValue(raw.potassiumMg, 0),
    vitaminDMcg: roundOptionalNutritionValue(raw.vitaminDMcg, 2),
    vitaminCMg: roundOptionalNutritionValue(raw.vitaminCMg, 1),
  };
  const hasAny = Object.values(profile).some((v) => v !== null);
  return hasAny ? profile : undefined;
}

export function scaleMicronutrients(
  micros: MicronutrientProfile | undefined,
  grams: number
): MicronutrientProfile | undefined {
  if (!micros) return undefined;
  const safeGrams = clampFoodGrams(grams, 0, 5000);
  const factor = safeGrams / 100;
  return sanitizeMicronutrientProfile({
    ironMg: micros.ironMg === null ? null : micros.ironMg * factor,
    calciumMg: micros.calciumMg === null ? null : micros.calciumMg * factor,
    potassiumMg: micros.potassiumMg === null ? null : micros.potassiumMg * factor,
    vitaminDMcg: micros.vitaminDMcg === null ? null : micros.vitaminDMcg * factor,
    vitaminCMg: micros.vitaminCMg === null ? null : micros.vitaminCMg * factor,
  });
}

export function scalePer100gMacros(
  per100g: Per100gNutrition,
  grams: number
): Per100gNutrition {
  const safeGrams = clampFoodGrams(grams, 0, 5000);
  const factor = safeGrams / 100;
  const scaledMicros = scaleMicronutrients(per100g.micronutrients, safeGrams);
  const scaledSatFat =
    per100g.saturatedFatG === null || per100g.saturatedFatG === undefined
      ? undefined
      : roundNutritionValue(per100g.saturatedFatG * factor, 1);
  return {
    caloriesKcal: roundNutritionValue(per100g.caloriesKcal * factor, 0),
    proteinG: roundNutritionValue(per100g.proteinG * factor, 1),
    carbsG: roundNutritionValue(per100g.carbsG * factor, 1),
    fatG: roundNutritionValue(per100g.fatG * factor, 1),
    ...(scaledSatFat !== undefined ? { saturatedFatG: scaledSatFat } : {}),
    fiberG:
      per100g.fiberG === null || per100g.fiberG === undefined
        ? null
        : roundNutritionValue(per100g.fiberG * factor, 1),
    sodiumMg: roundNutritionValue(per100g.sodiumMg * factor, 0),
    sugarsG: roundNutritionValue(per100g.sugarsG * factor, 1),
    ...(scaledMicros ? { micronutrients: scaledMicros } : {}),
  };
}

export function sanitizeBarcodeCode(rawBarcode: string): string {
  return (rawBarcode || '').replace(/\D/g, '').slice(0, 32);
}

export function sanitizeNutritionSearchQuery(query: string): string {
  return (query || '').trim().slice(0, 100);
}

export function sanitizeFoodNutritionItem<T extends SanitizedFoodItemInput>(item: T): T {
  const cleanMicros = sanitizeMicronutrientProfile(item.micronutrients);
  const cleanRange: [number, number] | undefined =
    Array.isArray(item.plausibleRangeG) &&
    item.plausibleRangeG.length === 2 &&
    Number.isFinite(item.plausibleRangeG[0]) &&
    Number.isFinite(item.plausibleRangeG[1])
      ? [
          Math.max(1, Math.min(5000, Math.round(item.plausibleRangeG[0]))),
          Math.max(1, Math.min(5000, Math.round(item.plausibleRangeG[1]))),
        ]
      : undefined;
  const cleanSatFat =
    item.saturatedFatG === undefined ? undefined : roundOptionalNutritionValue(item.saturatedFatG, 1);

  const sanitized = {
    id: String(item.id).slice(0, 64),
    name: String(item.name).trim().slice(0, 100) || 'Alimento',
    ...(item.brand ? { brand: String(item.brand).trim().slice(0, 60) } : {}),
    ...(item.barcode ? { barcode: String(item.barcode).trim().slice(0, 32) } : {}),
    ...(item.category ? { category: String(item.category).trim().slice(0, 64) } : {}),
    grams: Math.max(1, Math.min(5000, Math.round(item.grams || 0))),
    ...(typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0
      ? { quantity: Math.round(item.quantity * 100) / 100 }
      : {}),
    ...(item.unit === 'g' || item.unit === 'ml' || item.unit === 'unidad'
      ? { unit: item.unit }
      : {}),
    ...(typeof item.volumeMl === 'number' && Number.isFinite(item.volumeMl) && item.volumeMl > 0
      ? { volumeMl: Math.round(item.volumeMl) }
      : {}),
    ...(item.preparationState ? { preparationState: item.preparationState } : {}),
    ...(item.estimationMethod ? { estimationMethod: item.estimationMethod } : {}),
    ...(cleanRange ? { plausibleRangeG: cleanRange } : {}),
    ...(item.uncertaintyReason
      ? { uncertaintyReason: String(item.uncertaintyReason).trim().slice(0, 220) }
      : {}),
    ...(item.valueOrigin === 'ia' || item.valueOrigin === 'corregido' || item.valueOrigin === 'medido'
      ? { valueOrigin: item.valueOrigin }
      : {}),
    ...(item.referenceNutritionId
      ? { referenceNutritionId: String(item.referenceNutritionId).trim().slice(0, 80) }
      : {}),
    ...(typeof item.originalEstimatedGrams === 'number' &&
    Number.isFinite(item.originalEstimatedGrams) &&
    item.originalEstimatedGrams > 0
      ? { originalEstimatedGrams: Math.max(1, Math.min(5000, Math.round(item.originalEstimatedGrams))) }
      : {}),
    source: item.source,
    ...(item.confidence ? { confidence: item.confidence } : {}),
    ...(item.plausibilityWarning
      ? { plausibilityWarning: String(item.plausibilityWarning).trim().slice(0, 220) }
      : {}),
    ...(item.selectionReason
      ? { selectionReason: String(item.selectionReason).trim().slice(0, 160) }
      : {}),
    ...(item.smallPortionNote
      ? { smallPortionNote: String(item.smallPortionNote).trim().slice(0, 140) }
      : {}),
    caloriesKcal: roundNutritionValue(item.caloriesKcal || 0, 0),
    proteinG: roundNutritionValue(item.proteinG || 0, 1),
    carbsG: roundNutritionValue(item.carbsG || 0, 1),
    fatG: roundNutritionValue(item.fatG || 0, 1),
    ...(cleanSatFat !== undefined ? { saturatedFatG: cleanSatFat } : {}),
    fiberG: roundOptionalNutritionValue(item.fiberG, 1),
    sodiumMg: roundNutritionValue(item.sodiumMg || 0, 0),
    sugarsG: roundNutritionValue(item.sugarsG || 0, 1),
    ...(cleanMicros ? { micronutrients: cleanMicros } : {}),
  };
  return sanitized as T;
}

export function hasUnavailableFiber(
  items: ReadonlyArray<Pick<Per100gNutrition, 'fiberG'>>
): boolean {
  return items.some((item) => item.fiberG === null || item.fiberG === undefined);
}

export function sumFoodItemMacros(
  items: ReadonlyArray<Per100gNutrition>
): DailyNutritionTotals {
  let caloriesKcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;
  let sodiumMg = 0;
  let sugarsG = 0;

  for (const item of items) {
    caloriesKcal += Math.max(0, Number(item.caloriesKcal) || 0);
    proteinG += Math.max(0, Number(item.proteinG) || 0);
    carbsG += Math.max(0, Number(item.carbsG) || 0);
    fatG += Math.max(0, Number(item.fatG) || 0);
    if (typeof item.fiberG === 'number' && Number.isFinite(item.fiberG)) {
      fiberG += Math.max(0, item.fiberG);
    }
    sodiumMg += Math.max(0, Number(item.sodiumMg) || 0);
    sugarsG += Math.max(0, Number(item.sugarsG) || 0);
  }

  return {
    caloriesKcal: Math.round(caloriesKcal),
    proteinG: roundNutritionValue(proteinG, 1),
    carbsG: roundNutritionValue(carbsG, 1),
    fatG: roundNutritionValue(fatG, 1),
    fiberG: roundNutritionValue(fiberG, 1),
    sodiumMg: Math.round(sodiumMg),
    sugarsG: roundNutritionValue(sugarsG, 1),
  };
}
