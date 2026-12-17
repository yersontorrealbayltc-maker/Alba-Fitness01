import type { ServerTimingTracker } from './serverTiming.js';
import {
  FOOD_VISION_MAX_ITEMS,
  FOOD_VISION_TIMEOUT_MS,
  GEMINI_MODELS,
  GEMINI_SHORT_RETRY_DELAYS_MS,
  isGeminiConfigured,
  logAiUsageCost,
  type GeminiFoodAnalysisResult,
} from './typesAndConfig.js';
import type { FoodScannerSportContext } from '../../shared/foodScannerBrain.js';
import {
  buildCalibrationCacheFingerprint,
  sanitizeVisualCalibration,
  type VisualCalibrationReference,
} from '../../shared/portionEstimationEngine.js';
import {
  buildDegradedFoodScannerResult,
  clearFoodVisionCache,
  FOOD_VISION_CACHE_TTL_MS,
  getCachedFoodVisionEntry,
  getFoodVisionCacheSize,
  getUnlimitedFoodScannerUsage,
  setCachedFoodVisionEntry,
  validateAndNormalizeFoodScannerPayload,
  validateFoodImageInput,
  withImageDeduplicationGuard,
} from '../foodScanner/foodScannerCore.js';
import { executeFoodVisionEngine } from '../foodScanner/foodScannerEngine.js';

export { FOOD_VISION_CACHE_TTL_MS, getFoodVisionCacheSize };

export function clearFoodVisionCacheForTests(): void {
  clearFoodVisionCache();
}

export function validateAndNormalizeGeminiFoodPayload(
  rawJsonText: string,
  maxItems = FOOD_VISION_MAX_ITEMS
) {
  return validateAndNormalizeFoodScannerPayload(rawJsonText, maxItems);
}

export interface AnalyzeFoodImageOptions {
  timeoutMs?: number;
  retryDelaysMs?: readonly number[];
  nowMs?: number;
  /** When true, invalid images also return controlled degradation instead of throwing INVALID_IMAGE. */
  returnDegradedOnInvalidImage?: boolean;
  timing?: ServerTimingTracker;
}

/**
 * Orquestador de Alba Food Scanner: conecta CEREBRO (prompts/objetivo),
 * NÚCLEO (validación, caché SHA-256, deduplicación 10s, análisis ilimitado y degradación controlada)
 * y MOTOR (ejecución multimodal Gemini con timeout y reintentos).
 */
export async function analyzeFoodImageWithGemini(
  params: {
    uid: string;
    imageBase64: string;
    mimeType: string;
    secondaryImageBase64?: string;
    secondaryMimeType?: string;
    calibration?: VisualCalibrationReference | null;
    hintText?: string;
    sportContext?: FoodScannerSportContext | null;
  },
  options?: AnalyzeFoodImageOptions
): Promise<GeminiFoodAnalysisResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const timeoutMs = options?.timeoutMs ?? FOOD_VISION_TIMEOUT_MS;
  const retryDelaysMs = options?.retryDelaysMs ?? GEMINI_SHORT_RETRY_DELAYS_MS;
  const timing = options?.timing;

  if (!isGeminiConfigured()) {
    return buildDegradedFoodScannerResult({
      uid: params.uid,
      reason: 'configuracion',
      nowMs,
      recordTelemetry: false,
    });
  }

  // NÚCLEO: validación estricta + SHA-256
  timing?.start('contexto', 'Contexto');
  const imageValidation = validateFoodImageInput(params.imageBase64, params.mimeType);
  if (!imageValidation.ok) {
    timing?.end('contexto', 'Contexto');
    timing?.set('modelo', 0, 'Modelo Gemini');
    if (options?.returnDegradedOnInvalidImage) {
      return buildDegradedFoodScannerResult({
        uid: params.uid,
        reason: 'imagen_invalida',
        nowMs,
        recordTelemetry: false,
      });
    }
    throw new Error(imageValidation.message);
  }

  const { normalizedMime, cleanBase64, imageHash } = imageValidation.data;

  let secondaryNormalizedMime: string | undefined;
  let secondaryCleanBase64: string | undefined;
  let secondaryImageHash = '';
  if (params.secondaryImageBase64 && params.secondaryMimeType) {
    const secValidation = validateFoodImageInput(
      params.secondaryImageBase64,
      params.secondaryMimeType
    );
    if (secValidation.ok) {
      secondaryNormalizedMime = secValidation.data.normalizedMime;
      secondaryCleanBase64 = secValidation.data.cleanBase64;
      secondaryImageHash = secValidation.data.imageHash.slice(0, 12);
    }
  }

  const sanitizedCalibration = params.calibration
    ? sanitizeVisualCalibration({
        ...params.calibration,
        hasSecondaryPhoto: Boolean(secondaryCleanBase64) || params.calibration.hasSecondaryPhoto,
      })
    : secondaryCleanBase64
    ? sanitizeVisualCalibration({ kind: 'none', hasSecondaryPhoto: true })
    : null;

  const normalizedHint = (params.hintText || '').trim().toLowerCase().slice(0, 120);
  const calFingerprint = sanitizedCalibration
    ? buildCalibrationCacheFingerprint(sanitizedCalibration)
    : '';
  const cacheParts = [imageHash];
  if (secondaryImageHash) cacheParts.push(`s2:${secondaryImageHash}`);
  if (calFingerprint && calFingerprint !== 'none') cacheParts.push(`cal:${calFingerprint}`);
  if (normalizedHint) cacheParts.push(normalizedHint);
  const cacheKey = cacheParts.join('::');
  timing?.end('contexto', 'Contexto');

  // NÚCLEO (1): caché 24h por huella de imagen (+ contexto si existe) -> respuesta instantánea
  const cached = getCachedFoodVisionEntry(cacheKey, nowMs);
  if (cached) {
    timing?.set('modelo', 0, 'Cache local');
    return {
      status: 'ok',
      cached: true,
      imageHash,
      attempts: 0,
      dishTitle: cached.dishTitle,
      modelUsed: cached.modelUsed,
      items: cached.items,
      notes: cached.notes,
      usage: getUnlimitedFoodScannerUsage(nowMs),
    };
  }

  // NÚCLEO (2): deduplicación por usuario + huella (10s) y coalescencia en vuelo contra dobles toques
  const { value: result } = await withImageDeduplicationGuard(
    params.uid,
    cacheKey,
    async () => {
      const cachedAgain = getCachedFoodVisionEntry(cacheKey, nowMs);
      if (cachedAgain) {
        timing?.set('modelo', 0, 'Cache local');
        return {
          status: 'ok' as const,
          cached: true,
          imageHash,
          attempts: 0,
          dishTitle: cachedAgain.dishTitle,
          modelUsed: cachedAgain.modelUsed,
          items: cachedAgain.items,
          notes: cachedAgain.notes,
          usage: getUnlimitedFoodScannerUsage(nowMs),
        };
      }

      // MOTOR + CEREBRO: análisis por foto ilimitado (sin límite diario ni descuento de cuota)
      const execution = await executeFoodVisionEngine({
        normalizedMime,
        cleanBase64,
        secondaryNormalizedMime,
        secondaryCleanBase64,
        calibration: sanitizedCalibration,
        hintText: params.hintText,
        sportContext: params.sportContext,
        timeoutMs,
        retryDelaysMs,
        timing,
      });

      if (!execution.ok) {
        return buildDegradedFoodScannerResult({
          uid: params.uid,
          reason: execution.cause,
          nowMs,
          quotaExhaustedKind: execution.quotaKind,
          imageHash,
          attempts: execution.attempts,
          detail: execution.detail,
        });
      }

      const resolvedModelUsed = execution.modelUsed ?? GEMINI_MODELS.FOOD_VISION;

      setCachedFoodVisionEntry(
        cacheKey,
        {
          dishTitle: execution.validated.dishTitle,
          items: execution.validated.items,
          notes: execution.validated.notes,
          modelUsed: resolvedModelUsed,
        },
        nowMs
      );

      await logAiUsageCost({
        uid: params.uid,
        feature: 'food_vision',
        model: resolvedModelUsed,
        usageMetadata: execution.usageMetadata,
      });

      return {
        status: 'ok' as const,
        cached: false,
        imageHash,
        attempts: execution.attempts,
        dishTitle: execution.validated.dishTitle,
        modelUsed: resolvedModelUsed,
        items: execution.validated.items,
        notes: execution.validated.notes,
        usage: getUnlimitedFoodScannerUsage(nowMs),
      };
    },
    nowMs
  );

  return result;
}
