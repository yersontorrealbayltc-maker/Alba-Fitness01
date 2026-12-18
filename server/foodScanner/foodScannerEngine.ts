import { Type, type GenerateContentResponse, type ThinkingLevel } from '@google/genai';
import type { FoodVisionFailureCause } from '../gemini/foodVisionTelemetry.js';
import type { ServerTimingTracker } from '../gemini/serverTiming.js';
import {
  classifyGeminiError,
  createGeminiClient,
  FOOD_VISION_MAX_ITEMS,
  FOOD_VISION_TEMPERATURE,
  FOOD_VISION_TIMEOUT_MS,
  GEMINI_MODELS,
  GEMINI_SHORT_RETRY_DELAYS_MS,
  sanitizeSecretFreeError,
} from '../gemini/typesAndConfig.js';
import {
  buildFoodScannerBrainPrompt,
  type FoodScannerSportContext,
} from '../../shared/foodScannerBrain.js';
import type { VisualCalibrationReference } from '../../shared/portionEstimationEngine.js';
import { validateAndNormalizeFoodScannerPayload } from './foodScannerCore.js';

export const FOOD_VISION_TOTAL_BUDGET_MS = 30_000;
export const FOOD_VISION_MAX_QUOTA_WAIT_MS = 8_000;
export const FOOD_VISION_MAX_CONCURRENT = 2;

let activeVisionCalls = 0;
const visionSlotWaiters: Array<() => void> = [];

async function withVisionSlot<T>(fn: () => Promise<T>): Promise<T> {
  while (activeVisionCalls >= FOOD_VISION_MAX_CONCURRENT) {
    await new Promise<void>((resolve) => {
      visionSlotWaiters.push(resolve);
    });
  }
  activeVisionCalls += 1;
  try {
    return await fn();
  } finally {
    activeVisionCalls = Math.max(0, activeVisionCalls - 1);
    const next = visionSlotWaiters.shift();
    if (next) next();
  }
}

export function getFoodVisionModelChain(): string[] {
  const envModels = (process.env.GEMINI_FOOD_VISION_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const chain: string[] = [];
  for (const candidate of [GEMINI_MODELS.FOOD_VISION, ...envModels]) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    chain.push(candidate);
    if (chain.length >= 3) break;
  }
  return chain;
}

export function extractRetryAfterMs(message: string): number | null {
  const text = String(message || '');
  if (!text) return null;

  const phraseMatch = text.match(/(?:retry|try\s+again)\s+in\s+(\d+(?:\.\d+)?)\s*(ms|s)\b/i);
  if (phraseMatch) {
    const value = Number(phraseMatch[1]);
    if (Number.isFinite(value) && value >= 0) {
      return phraseMatch[2].toLowerCase() === 'ms' ? Math.round(value) : Math.round(value * 1000);
    }
  }

  const delayMatch = text.match(/["']?retryDelay["']?\s*:\s*["']?(\d+(?:\.\d+)?)\s*(ms|s)\b/i);
  if (delayMatch) {
    const value = Number(delayMatch[1]);
    if (Number.isFinite(value) && value >= 0) {
      return delayMatch[2].toLowerCase() === 'ms' ? Math.round(value) : Math.round(value * 1000);
    }
  }

  return null;
}

export function detectQuotaKind(message: string): 'daily' | 'minute' | undefined {
  const text = String(message || '');
  if (!text) return undefined;
  if (/PerDay|per\s+day|daily|diario/i.test(text)) {
    return 'daily';
  }
  if (/PerMinute|per\s+minute|\bRPM\b|\bTPM\b|retry|try\s+again|reintent/i.test(text)) {
    return 'minute';
  }
  return undefined;
}

export const FOOD_VISION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    dishTitle: {
      type: Type.STRING,
      description: 'Nombre breve del plato o comida completa en español.',
    },
    notes: {
      type: Type.STRING,
      description: 'Nota práctica breve (1 frase) sobre porciones, cocción o contexto nutricional.',
    },
    items: {
      type: Type.ARRAY,
      description:
        'Lista desglosada de CADA ingrediente o componente individual visible en la foto, uno por uno. Nunca agrupes un plato variado en un solo elemento genérico.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: {
            type: Type.STRING,
            description:
              'Nombre específico del ingrediente individual en español incluyendo cocción o contexto si aplica (ej. "Pechuga de pollo a la plancha", "Arroz blanco cocido", "Aguacate en láminas").',
          },
          searchQuery: {
            type: Type.STRING,
            description:
              'Consulta corta y limpia en español (2 a 4 palabras) para buscar este ingrediente en el catálogo nutricional (ej. "pechuga pollo plancha", "arroz blanco cocido", "aguacate").',
          },
          estimatedGrams: {
            type: Type.NUMBER,
            description: 'Peso estimado realista en gramos de este ingrediente visible.',
          },
          confidence: {
            type: Type.STRING,
            description: 'Nivel de certeza visual: "alta", "media" o "baja".',
          },
          preparationState: {
            type: Type.STRING,
            description:
              'Estado de preparación explícito: "crudo", "cocido", "hervido", "al_vapor", "asado", "a_la_plancha", "frito", "horneado", "salteado", "seco", "deshidratado", "en_conserva" o "escurrido".',
          },
          cookingMethod: {
            type: Type.STRING,
            description:
              'Método de cocción visible: "crudo", "al_vapor", "hervido", "al_horno", "plancha_asado", "en_salsa", "frito_empanizado" o "desconocido".',
          },
          preparationContext: {
            type: Type.STRING,
            description:
              'Contexto de preparación: "casera", "calle" o "desconocido".',
          },
          preparationAmbiguous: {
            type: Type.BOOLEAN,
            description:
              'true si la cocción o si es casera vs. calle es visualmente dudosa.',
          },
          volumeMl: {
            type: Type.NUMBER,
            description:
              'Volumen estimado en ml cuando aplique (líquidos, bebidas, sopas, salsas, aceites, granos o bowls).',
          },
          estimatedAreaPct: {
            type: Type.NUMBER,
            description:
              'Porcentaje aproximado (1-100) del área del plato/encuadre que ocupa este alimento.',
          },
          estimatedHeightCm: {
            type: Type.NUMBER,
            description:
              'Altura o profundidad estimada en centímetros (0.2-15) del alimento, especialmente con segunda foto lateral.',
          },
          isMixedDish: {
            type: Type.BOOLEAN,
            description:
              'true si es un plato mezclado, guiso, sopa, crema o batido con ingredientes parcialmente ocultos.',
          },
          occluded: {
            type: Type.BOOLEAN,
            description:
              'true si el alimento está parcialmente tapado u ocluido por otro alimento o borde.',
          },
          spatialBox: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description:
              'Caja delimitadora opcional [ymin, xmin, ymax, xmax] en escala 0-1000 para distinguir porciones separadas del mismo alimento en el plato.',
          },
          spatialRegion: {
            type: Type.STRING,
            description:
              'Ubicación visual breve opcional (ej. "izquierda", "derecha", "centro", "superior", "porcion_2") cuando hay más de una porción del mismo alimento.',
          },
          uncertaintyReason: {
            type: Type.STRING,
            description:
              'Motivo breve de incertidumbre cuando la confianza no sea alta (ej. sin referencia de escala, ingredientes ocultos o ángulo parcial).',
          },
          caloriesKcal: {
            type: Type.NUMBER,
            description:
              'Calorías estimadas (kcal) para la porción estimatedGrams de este ingrediente.',
          },
          proteinG: {
            type: Type.NUMBER,
            description:
              'Proteínas estimadas en gramos (g) para la porción estimatedGrams de este ingrediente.',
          },
          carbsG: {
            type: Type.NUMBER,
            description:
              'Carbohidratos totales estimados en gramos (g) para estimatedGrams.',
          },
          fatG: {
            type: Type.NUMBER,
            description:
              'Grasas totales estimadas en gramos (g) para estimatedGrams.',
          },
          fiberG: {
            type: Type.NUMBER,
            description:
              'Fibra dietética estimada en gramos (g) para estimatedGrams.',
          },
          sodiumMg: {
            type: Type.NUMBER,
            description:
              'Sodio estimado en miligramos (mg) para estimatedGrams.',
          },
          sugarsG: {
            type: Type.NUMBER,
            description:
              'Azúcares estimados en gramos (g) para estimatedGrams.',
          },
        },
        required: ['name', 'searchQuery', 'estimatedGrams', 'confidence'],
      },
    },
  },
  required: ['dishTitle', 'items'],
};

export function inspectFoodVisionModelResponse(
  response: GenerateContentResponse,
  options?: { calibration?: VisualCalibrationReference | null }
):
  | {
      ok: true;
      validated: ReturnType<typeof validateAndNormalizeFoodScannerPayload>;
    }
  | {
      ok: false;
      cause: FoodVisionFailureCause;
      detail: string;
    } {
  const promptBlockReason = (response as { promptFeedback?: { blockReason?: string } })
    ?.promptFeedback?.blockReason;
  if (promptBlockReason && promptBlockReason !== 'BLOCK_REASON_UNSPECIFIED') {
    return {
      ok: false,
      cause: 'bloqueado',
      detail: `promptFeedback:${promptBlockReason}`,
    };
  }

  const candidate = (
    response as {
      candidates?: Array<{
        finishReason?: string;
        safetyRatings?: Array<{ blocked?: boolean }>;
      }>;
    }
  )?.candidates?.[0];

  const finishReason = candidate?.finishReason;
  const hasSafetyBlock = Boolean(
    candidate?.safetyRatings?.some((r) => r && r.blocked === true)
  );
  if (
    hasSafetyBlock ||
    (finishReason &&
      ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(finishReason))
  ) {
    return {
      ok: false,
      cause: 'bloqueado',
      detail: `finishReason:${finishReason || 'SAFETY'}`,
    };
  }

  const rawText = (response?.text || '').trim();
  if (!rawText) {
    if (finishReason && finishReason !== 'STOP') {
      return {
        ok: false,
        cause: finishReason === 'MAX_TOKENS' ? 'json_invalido' : 'bloqueado',
        detail: `empty_with_finishReason:${finishReason}`,
      };
    }
    return {
      ok: false,
      cause: 'vacio',
      detail: 'empty_response_text',
    };
  }

  try {
    const validated = validateAndNormalizeFoodScannerPayload(
      rawText,
      undefined,
      options?.calibration ?? null
    );
    if (finishReason && finishReason !== 'STOP' && validated.items.length === 0) {
      return {
        ok: false,
        cause: 'vacio',
        detail: `non_stop_empty:${finishReason}`,
      };
    }
    return { ok: true, validated };
  } catch (err) {
    const msg = sanitizeSecretFreeError(err);
    if (/No se detectaron|estuvo vacía/i.test(msg)) {
      return { ok: false, cause: 'vacio', detail: msg };
    }
    return { ok: false, cause: 'json_invalido', detail: msg };
  }
}

export async function runWithEngineTimeout<T>(
  fn: () => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () =>
          reject(new Error('Tiempo de espera agotado consultando Gemini.'))
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function mapCaughtErrorToCause(err: unknown): {
  cause: FoodVisionFailureCause;
  retryable: boolean;
  category: ReturnType<typeof classifyGeminiError>['category'];
} {
  const classified = classifyGeminiError(err);
  if (classified.category === 'timeout') {
    return { cause: 'timeout', retryable: true, category: classified.category };
  }
  if (classified.category === 'quota') {
    return { cause: 'cuota', retryable: classified.retryable, category: classified.category };
  }
  if (classified.category === 'unavailable') {
    return { cause: 'red', retryable: true, category: classified.category };
  }
  if (/SAFETY|BLOCKED|PROHIBITED/i.test(classified.safeMessage)) {
    return { cause: 'bloqueado', retryable: true, category: classified.category };
  }
  return { cause: 'red', retryable: false, category: classified.category };
}

export type FoodVisionEngineExecutionResult =
  | {
      ok: true;
      validated: ReturnType<typeof validateAndNormalizeFoodScannerPayload>;
      attempts: number;
      usageMetadata?: GenerateContentResponse['usageMetadata'];
      modelUsed?: string;
    }
  | {
      ok: false;
      cause: FoodVisionFailureCause;
      detail: string;
      attempts: number;
      quotaKind?: 'daily' | 'minute';
    };

/**
 * MOTOR — Ejecución de visión multimodal con timeouts, reintentos inteligentes,
 * cadena de respaldo de modelos, semáforo de concurrencia y manejo explícito de cuotas Gemini.
 */
export async function executeFoodVisionEngine(params: {
  normalizedMime: string;
  cleanBase64: string;
  secondaryNormalizedMime?: string;
  secondaryCleanBase64?: string;
  calibration?: VisualCalibrationReference | null;
  hintText?: string;
  sportContext?: FoodScannerSportContext | null;
  timeoutMs?: number;
  retryDelaysMs?: readonly number[];
  timing?: ServerTimingTracker;
}): Promise<FoodVisionEngineExecutionResult> {
  const timeoutMs = params.timeoutMs ?? FOOD_VISION_TIMEOUT_MS;
  const retryDelaysMs = params.retryDelaysMs ?? GEMINI_SHORT_RETRY_DELAYS_MS;
  const timing = params.timing;
  const hasSecondaryPhoto = Boolean(params.secondaryCleanBase64 && params.secondaryNormalizedMime);

  timing?.start('contexto', 'Contexto');
  const ai = createGeminiClient();
  timing?.end('contexto', 'Contexto');

  const modelChain = getFoodVisionModelChain();
  let modelIndex = 0;
  const startedAtMs = Date.now();
  let lastQuotaKind: 'daily' | 'minute' | undefined;

  const maxAttempts = 3 + (modelChain.length - 1);
  let timeoutRetriesUsed = 0;
  let lastCause: FoodVisionFailureCause = 'red';
  let lastDetail = '';
  let attemptsExecuted = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    attemptsExecuted = attempt + 1;
    const currentModel = modelChain[modelIndex];
    const prompt = buildFoodScannerBrainPrompt({
      hintText: params.hintText,
      sportContext: params.sportContext,
      calibration: params.calibration,
      hasSecondaryPhoto,
      simplifiedFallback: attempt === 2,
      defaultTargetMaxItems: FOOD_VISION_MAX_ITEMS,
    });

    const lowThinkingLevel = 'LOW' as ThinkingLevel;

    const contentParts: Array<
      { inlineData: { mimeType: string; data: string } } | { text: string }
    > = [
      {
        inlineData: {
          mimeType: params.normalizedMime,
          data: params.cleanBase64,
        },
      },
    ];
    if (hasSecondaryPhoto && params.secondaryNormalizedMime && params.secondaryCleanBase64) {
      contentParts.push({
        inlineData: {
          mimeType: params.secondaryNormalizedMime,
          data: params.secondaryCleanBase64,
        },
      });
    }
    contentParts.push({ text: prompt });

    const callModel = async (includeTemperature: boolean) =>
      runWithEngineTimeout(
        () =>
          ai.models.generateContent({
            model: currentModel,
            contents: contentParts,
            config: {
              ...(includeTemperature ? { temperature: FOOD_VISION_TEMPERATURE } : {}),
              seed: 42,
              responseMimeType: 'application/json',
              responseSchema: FOOD_VISION_RESPONSE_SCHEMA,
              thinkingConfig: { thinkingLevel: lowThinkingLevel },
            },
          }),
        timeoutMs
      );

    let response: GenerateContentResponse;
    timing?.start('modelo', 'Modelo Gemini');
    try {
      try {
        response = await withVisionSlot(() => callModel(true));
      } catch (innerErr) {
        const innerMsg = sanitizeSecretFreeError(innerErr);
        // Safeguard for Gemini 4 models that reject deprecated sampling params (temperature) with 400
        if (/\b400\b|INVALID_ARGUMENT|temperature|sampling/i.test(innerMsg)) {
          response = await withVisionSlot(() => callModel(false));
        } else {
          throw innerErr;
        }
      }
    } catch (err) {
      timing?.end('modelo', 'Modelo Gemini');
      const mapped = mapCaughtErrorToCause(err);
      lastCause = mapped.cause;
      lastDetail = sanitizeSecretFreeError(err);

      if (mapped.cause === 'cuota') {
        lastQuotaKind = detectQuotaKind(lastDetail);
        if (modelIndex + 1 < modelChain.length) {
          modelIndex += 1;
          continue;
        }
        if (lastQuotaKind === 'daily' || !mapped.retryable || attempt >= maxAttempts - 1) {
          break;
        }
        const retryAfterMs = extractRetryAfterMs(lastDetail);
        const waitMs = Math.min(
          retryAfterMs ?? 1500 * (attempt + 1),
          FOOD_VISION_MAX_QUOTA_WAIT_MS
        );
        const elapsedMs = Date.now() - startedAtMs;
        if (elapsedMs + waitMs + timeoutMs > FOOD_VISION_TOTAL_BUDGET_MS) {
          break;
        }
        if (waitMs > 0) {
          await new Promise((r) => setTimeout(r, waitMs));
        }
        continue;
      }

      if (mapped.category === 'unavailable' && modelIndex + 1 < modelChain.length) {
        modelIndex += 1;
        continue;
      }

      if (mapped.cause === 'timeout') {
        // Timeout is retried at most once (max 2 total timeout attempts)
        if (timeoutRetriesUsed >= 1 || attempt >= maxAttempts - 1) {
          break;
        }
        timeoutRetriesUsed += 1;
      } else if (!mapped.retryable || attempt >= maxAttempts - 1) {
        break;
      }

      const delayMs = retryDelaysMs[Math.min(attempt, retryDelaysMs.length - 1)] ?? 500;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      continue;
    }

    timing?.end('modelo', 'Modelo Gemini');
    const inspected = inspectFoodVisionModelResponse(response, {
      calibration: params.calibration,
    });
    if (inspected.ok) {
      return {
        ok: true,
        validated: inspected.validated,
        attempts: attemptsExecuted,
        usageMetadata: response.usageMetadata,
        modelUsed: currentModel,
      };
    }

    lastCause = inspected.cause;
    lastDetail = inspected.detail;
    if (attempt < maxAttempts - 1) {
      const delayMs = retryDelaysMs[Math.min(attempt, retryDelaysMs.length - 1)] ?? 500;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  return {
    ok: false,
    cause: lastCause,
    detail: lastDetail,
    attempts: attemptsExecuted,
    ...(lastCause === 'cuota' && lastQuotaKind ? { quotaKind: lastQuotaKind } : {}),
  };
}
