import {
  checkUserAiQuotaAvailable,
  computeImageHash,
  getNextUtcMidnightIso,
  getUserAiQuotaStatus,
  withImageDeduplicationGuard,
} from '../gemini/quotaAndGuards.js';
import {
  recordFoodVisionFailure,
  type FoodVisionFailureCause,
} from '../gemini/foodVisionTelemetry.js';
import {
  clampNum,
  GEMINI_MODELS,
  type GeminiAnalyzedIngredient,
  type GeminiFoodAnalysisResult,
} from '../gemini/typesAndConfig.js';
import {
  detectCookingMethodsFromText,
  detectPreparationContextFromText,
  normalizeCookingMethod,
  normalizePreparationContext,
} from '../../shared/nutritionShared.js';
import {
  FOOD_VISION_COMPLEX_MAX_ITEMS,
  type FoodScannerSportContext,
} from '../../shared/foodScannerBrain.js';
import {
  areFoodDetectionsSpatiallyDuplicate,
  cookingMethodToPreparationState,
  detectPreparationStateFromText,
  estimatePortionFromGeometryAndDensity,
  normalizeFoodSpatialBox,
  normalizePreparationState,
  preparationStateToCookingMethod,
  type SpatialFoodDetectionKey,
  type VisualCalibrationReference,
} from '../../shared/portionEstimationEngine.js';

export const FOOD_VISION_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FOOD_VISION_CACHE_MAX_ENTRIES = 500;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n]+$/;

export interface CachedFoodVisionEntry {
  dishTitle: string;
  items: GeminiAnalyzedIngredient[];
  notes: string;
  modelUsed: string;
  cachedAtMs: number;
  expiresAtMs: number;
}

export interface ValidatedFoodImagePayload {
  normalizedMime: string;
  cleanBase64: string;
  imageHash: string;
}

export interface FoodScannerAnalyzeRequest {
  uid: string;
  imageBase64: string;
  mimeType: string;
  secondaryImageBase64?: string;
  secondaryMimeType?: string;
  calibration?: VisualCalibrationReference | null;
  hintText?: string;
  sportContext?: FoodScannerSportContext | null;
}

const validatedImageHashCache = new Map<string, CachedFoodVisionEntry>();

export function getCachedFoodVisionEntry(
  imageHash: string,
  nowMs = Date.now()
): CachedFoodVisionEntry | null {
  const entry = validatedImageHashCache.get(imageHash);
  if (!entry) return null;
  if (entry.expiresAtMs <= nowMs) {
    validatedImageHashCache.delete(imageHash);
    return null;
  }
  return entry;
}

export function setCachedFoodVisionEntry(
  imageHash: string,
  entry: Omit<CachedFoodVisionEntry, 'cachedAtMs' | 'expiresAtMs'>,
  nowMs = Date.now()
): void {
  if (validatedImageHashCache.size >= FOOD_VISION_CACHE_MAX_ENTRIES) {
    const oldestKey = validatedImageHashCache.keys().next().value;
    if (oldestKey) validatedImageHashCache.delete(oldestKey);
  }
  validatedImageHashCache.set(imageHash, {
    ...entry,
    cachedAtMs: nowMs,
    expiresAtMs: nowMs + FOOD_VISION_CACHE_TTL_MS,
  });
}

export function clearFoodVisionCache(): void {
  validatedImageHashCache.clear();
}

export function getFoodVisionCacheSize(): number {
  return validatedImageHashCache.size;
}

function stripMarkdownJsonFences(rawText: string): string {
  const trimmed = (rawText || '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

/**
 * NÚCLEO — Validación estricta de imagen y cálculo de huella SHA-256.
 */
export function validateFoodImageInput(
  imageBase64: string,
  mimeType: string
):
  | { ok: true; data: ValidatedFoodImagePayload }
  | { ok: false; errorCode: 'INVALID_MIME' | 'INVALID_PAYLOAD'; message: string } {
  const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    return {
      ok: false,
      errorCode: 'INVALID_MIME',
      message: 'INVALID_IMAGE: Usa una fotografía JPG, PNG o WebP.',
    };
  }

  const cleanBase64 = (imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (
    !cleanBase64 ||
    cleanBase64.length < 8 ||
    cleanBase64.length > 5_600_000 ||
    !BASE64_PATTERN.test(cleanBase64)
  ) {
    return {
      ok: false,
      errorCode: 'INVALID_PAYLOAD',
      message: 'INVALID_IMAGE: La imagen está vacía o supera el tamaño permitido (4 MB).',
    };
  }

  return {
    ok: true,
    data: {
      normalizedMime,
      cleanBase64,
      imageHash: computeImageHash(cleanBase64),
    },
  };
}

/**
 * NÚCLEO — Validación estricta, deduplicación y estimación geométrica/densidad del payload de ingredientes (hasta 60 ingredientes).
 */
export function validateAndNormalizeFoodScannerPayload(
  rawJsonText: string,
  maxItems = FOOD_VISION_COMPLEX_MAX_ITEMS,
  calibration?: VisualCalibrationReference | null
): {
  dishTitle: string;
  items: GeminiAnalyzedIngredient[];
  notes: string;
} {
  const cleaned = stripMarkdownJsonFences(rawJsonText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('La respuesta de Gemini no contiene JSON válido.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estructura de respuesta Gemini inválida.');
  }

  const obj = parsed as Record<string, unknown>;
  const dishTitle =
    typeof obj.dishTitle === 'string' && obj.dishTitle.trim()
      ? obj.dishTitle.trim().slice(0, 100)
      : 'Plato analizado';
  const notes =
    typeof obj.notes === 'string' && obj.notes.trim()
      ? obj.notes.trim().slice(0, 260)
      : 'Valores calculados con el catálogo nutricional; ajusta porciones si lo necesitas.';

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  if (rawItems.length === 0) {
    throw new Error('No se detectaron alimentos identificables en la imagen.');
  }

  const safeCap = Math.max(1, Math.min(FOOD_VISION_COMPLEX_MAX_ITEMS, Math.round(maxItems)));
  const items: GeminiAnalyzedIngredient[] = [];
  const seenDetections: SpatialFoodDetectionKey[] = [];

  for (const entry of rawItems.slice(0, safeCap)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const searchQuery =
      typeof item.searchQuery === 'string' && item.searchQuery.trim()
        ? item.searchQuery.trim().slice(0, 80)
        : name;
    const rawConf = typeof item.confidence === 'string' ? item.confidence.toLowerCase() : 'media';
    const confidence: 'alta' | 'media' | 'baja' =
      rawConf === 'alta' || rawConf === 'high'
        ? 'alta'
        : rawConf === 'baja' || rawConf === 'low'
        ? 'baja'
        : 'media';

    const parseNumericField = (primary: unknown, nested?: unknown): number => {
      const candidate = primary !== undefined && primary !== null ? primary : nested;
      if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
      if (typeof candidate === 'string') {
        const cleanedNum = candidate.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
        if (cleanedNum) {
          const parsedNum = Number(cleanedNum[0]);
          if (Number.isFinite(parsedNum)) return parsedNum;
        }
      }
      return 0;
    };

    const parseOptionalPositive = (val: unknown, max: number): number | null => {
      const n = parseNumericField(val);
      if (n <= 0 || n > max) return null;
      return n;
    };

    const nestedVisual =
      item.visualEstimate && typeof item.visualEstimate === 'object'
        ? (item.visualEstimate as Record<string, unknown>)
        : undefined;

    const proteinG = clampNum(parseNumericField(item.proteinG, nestedVisual?.proteinG), 0, 300, 1);
    const carbsG = clampNum(parseNumericField(item.carbsG, nestedVisual?.carbsG), 0, 500, 1);
    const fatG = clampNum(parseNumericField(item.fatG, nestedVisual?.fatG), 0, 300, 1);
    const rawCalories = clampNum(
      parseNumericField(item.caloriesKcal, nestedVisual?.caloriesKcal),
      0,
      4000,
      0
    );
    const caloriesKcal =
      rawCalories > 0
        ? rawCalories
        : proteinG > 0 || carbsG > 0 || fatG > 0
        ? clampNum(Math.round(proteinG * 4 + carbsG * 4 + fatG * 9), 0, 4000, 0)
        : 0;
    const fiberG = clampNum(parseNumericField(item.fiberG, nestedVisual?.fiberG), 0, 120, 1);
    const sodiumMg = clampNum(parseNumericField(item.sodiumMg, nestedVisual?.sodiumMg), 0, 12000, 0);
    const sugarsG = clampNum(parseNumericField(item.sugarsG, nestedVisual?.sugarsG), 0, 300, 1);
    const hasVisualEstimate = caloriesKcal > 0 || proteinG > 0 || carbsG > 0 || fatG > 0;

    const explicitPrepState =
      normalizePreparationState(item.preparationState) ??
      detectPreparationStateFromText(`${name} ${searchQuery}`) ??
      null;
    const cookingMethod =
      normalizeCookingMethod(item.cookingMethod) ??
      detectCookingMethodsFromText(`${name} ${searchQuery}`)[0] ??
      (explicitPrepState ? preparationStateToCookingMethod(explicitPrepState) : null) ??
      null;
    const preparationState =
      explicitPrepState ?? cookingMethodToPreparationState(cookingMethod) ?? null;

    const dedupeKey = `${name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()}::${preparationState || 'none'}`;
    const spatialBox = normalizeFoodSpatialBox(item.spatialBox);
    const spatialRegion =
      typeof item.spatialRegion === 'string' && item.spatialRegion.trim()
        ? item.spatialRegion.trim().slice(0, 48)
        : null;
    const candidateDetection: SpatialFoodDetectionKey = {
      dedupeKey,
      spatialBox,
      spatialRegion,
    };
    if (seenDetections.some((existing) => areFoodDetectionsSpatiallyDuplicate(existing, candidateDetection))) {
      continue;
    }
    seenDetections.push(candidateDetection);

    const preparationContext =
      normalizePreparationContext(item.preparationContext) ??
      detectPreparationContextFromText(`${name} ${searchQuery}`) ??
      null;
    const preparationAmbiguous = Boolean(item.preparationAmbiguous);
    const isMixedDish =
      Boolean(item.isMixedDish) ||
      /\b(sopa|guiso|estofado|cazuela|batido|smoothie|licuado|crema de|curry|ragu|potaje|sancocho|cald[oa])\b/i.test(
        `${name} ${searchQuery}`
      );
    const occluded = Boolean(item.occluded);
    const rawUncertaintyReason =
      typeof item.uncertaintyReason === 'string' && item.uncertaintyReason.trim()
        ? item.uncertaintyReason.trim().slice(0, 180)
        : null;

    const modelGrams = clampNum(parseNumericField(item.estimatedGrams), 1, 2500, 0) || 100;
    const modelVolumeMl = parseOptionalPositive(item.volumeMl, 3000);
    const estimatedAreaPct = parseOptionalPositive(item.estimatedAreaPct, 100);
    const estimatedHeightCm = parseOptionalPositive(item.estimatedHeightCm, 30);

    const portionEst = estimatePortionFromGeometryAndDensity({
      foodName: name,
      searchQuery,
      preparationState,
      modelEstimatedGrams: modelGrams,
      modelVolumeMl,
      estimatedAreaPct,
      estimatedHeightCm,
      calibration: calibration ?? null,
      isMixedDish,
      occluded,
    });

    const combinedUncertainty =
      rawUncertaintyReason || portionEst.uncertaintyReason || null;

    items.push({
      name,
      searchQuery,
      estimatedGrams: portionEst.estimatedGrams,
      confidence,
      ...(cookingMethod ? { cookingMethod } : {}),
      ...(preparationState ? { preparationState } : {}),
      ...(preparationContext ? { preparationContext } : {}),
      ...(preparationAmbiguous ? { preparationAmbiguous: true } : {}),
      ...(portionEst.volumeMl !== null ? { volumeMl: portionEst.volumeMl } : {}),
      unit: portionEst.unit,
      ...(estimatedAreaPct !== null ? { estimatedAreaPct } : {}),
      ...(estimatedHeightCm !== null ? { estimatedHeightCm } : {}),
      estimationMethod: portionEst.estimationMethod,
      plausibleRangeG: portionEst.plausibleRangeG,
      ...(combinedUncertainty ? { uncertaintyReason: combinedUncertainty } : {}),
      ...(portionEst.densityGPerMl !== null ? { densityGPerMl: portionEst.densityGPerMl } : {}),
      ...(isMixedDish ? { isMixedDish: true } : {}),
      ...(occluded ? { occluded: true } : {}),
      ...(spatialBox ? { spatialBox } : {}),
      ...(spatialRegion ? { spatialRegion } : {}),
      geometryMode: portionEst.geometryMode,
      hasTrue3DReconstruction: portionEst.hasTrue3DReconstruction,
      calibrationLimitationEs: portionEst.calibrationLimitationEs,
      hasVisualEstimate,
      visualEstimate: {
        caloriesKcal,
        proteinG,
        carbsG,
        fatG,
        fiberG,
        sodiumMg,
        sugarsG,
      },
    });
  }

  if (items.length === 0) {
    throw new Error('La lista de ingredientes devuelta por Gemini estuvo vacía.');
  }

  return { dishTitle, items, notes };
}

export function getUnlimitedFoodScannerUsage(nowMs = Date.now()): {
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
  unlimited: true;
  resetsAtIso: string;
} {
  return {
    dailyUsed: 0,
    dailyLimit: 0,
    remainingToday: 999_999,
    unlimited: true,
    resetsAtIso: getNextUtcMidnightIso(nowMs),
  };
}

export function getFriendlyFoodVisionMessage(
  cause: FoodVisionFailureCause | 'imagen_invalida' | 'configuracion',
  quotaMeta?: { remainingToday?: number; dailyLimit?: number; blockedBy?: 'daily' | 'minute' }
): string {
  switch (cause) {
    case 'cuota':
      if (quotaMeta?.blockedBy === 'daily') {
        return 'El análisis por foto llegó al límite diario del proveedor de IA. Hoy puedes registrar tu comida con las opciones de abajo.';
      }
      if (quotaMeta?.blockedBy === 'minute') {
        return 'El análisis por foto alcanzó el límite de velocidad del proveedor de IA y ya se reintentó automáticamente. Prueba de nuevo en unos segundos o registra tu comida abajo.';
      }
      return 'El proveedor de IA no pudo atender el análisis en este momento. Puedes reintentar con un toque o registrar tu comida con las opciones de abajo.';
    case 'timeout':
      return 'El análisis tardó más de lo habitual. Puedes reintentar con un toque o registrar tu comida usando las opciones de abajo.';
    case 'bloqueado':
      return 'No pudimos analizar esta fotografía automáticamente. Prueba con otra foto más clara o elige tus alimentos abajo.';
    case 'vacio':
      return 'No logramos distinguir con claridad los alimentos en la foto. Puedes reintentar o buscarlos por nombre en segundos.';
    case 'json_invalido':
      return 'No pudimos completar la lectura automática de la foto. Puedes reintentar o elegir los alimentos directamente abajo.';
    case 'imagen_invalida':
      return 'No pudimos leer el archivo de imagen. Elige otra foto en formato JPG, PNG o WebP, o añade tus alimentos abajo.';
    case 'configuracion':
      return 'El análisis por foto no está disponible en este momento. Puedes buscar en el catálogo, escanear un código de barras o añadir manualmente.';
    case 'red':
    default:
      return 'No logramos completar el análisis ahora mismo. Reintenta con un toque o elige tus alimentos abajo.';
  }
}

export async function buildDegradedFoodScannerResult(params: {
  uid: string;
  reason: NonNullable<GeminiFoodAnalysisResult['degradedReason']>;
  nowMs: number;
  quotaExhaustedKind?: 'daily' | 'minute';
  attempts?: number;
  imageHash?: string;
  recordTelemetry?: boolean;
  detail?: string;
}): Promise<GeminiFoodAnalysisResult> {
  const { uid, reason, nowMs } = params;
  if (
    params.recordTelemetry !== false &&
    (reason === 'timeout' ||
      reason === 'cuota' ||
      reason === 'json_invalido' ||
      reason === 'vacio' ||
      reason === 'bloqueado' ||
      reason === 'red')
  ) {
    await recordFoodVisionFailure({
      cause: reason,
      uid,
      detail: params.detail,
      nowMs,
    });
  }

  const unlimitedUsage = getUnlimitedFoodScannerUsage(nowMs);
  return {
    status: 'degraded',
    degradedReason: reason,
    quotaExhaustedKind: params.quotaExhaustedKind,
    userMessage: getFriendlyFoodVisionMessage(reason, { blockedBy: params.quotaExhaustedKind }),
    cached: false,
    imageHash: params.imageHash,
    attempts: params.attempts ?? 0,
    dishTitle: '',
    modelUsed: GEMINI_MODELS.FOOD_VISION,
    items: [],
    notes: '',
    usage: unlimitedUsage,
  };
}

export async function chargeFoodScannerQuotaOnSuccess(params: {
  uid: string;
  nowMs: number;
  fallbackUsage: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
    resetsAtIso?: string;
  };
}): Promise<{
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
  unlimited: true;
  resetsAtIso: string;
}> {
  void params.uid;
  void params.fallbackUsage;
  return getUnlimitedFoodScannerUsage(params.nowMs);
}

export {
  checkUserAiQuotaAvailable,
  getUserAiQuotaStatus,
  withImageDeduplicationGuard,
};
