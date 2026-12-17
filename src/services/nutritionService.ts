import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  requireVerifiedSession,
} from '../firebase';
import { subscribeSharedChannel } from './sharedFirestoreSubscriptions';
import type { FoodNutritionItem, MealSlotType, NutritionLog } from '../types';
import { getTodayKey } from '../utils/fitnessUtils';
import { createAiPerfTracker } from '../utils/perf';
import {
  type EnrichedFoodScanItem,
  sanitizeBarcodeCode,
  sanitizeFoodNutritionItem,
  sanitizeNutritionSearchQuery,
  sumFoodItemMacros,
  type VerifiedFoodCandidate,
} from '../../shared/nutritionShared';
import type { FoodScannerSportContext } from '../../shared/foodScannerBrain';
import type { VisualCalibrationReference } from '../../shared/portionEstimationEngine';

export interface ServerAiStatus {
  geminiConfigured: boolean;
  usdaConfigured: boolean;
  openFoodFactsAvailable: boolean;
  foodPhotoUnlimited?: boolean;
  quota?: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
    unlimited?: boolean;
    resetsAtIso?: string;
  };
}

export type ServerFoodCandidate = VerifiedFoodCandidate;

export type AnalyzedFoodResponseItem = EnrichedFoodScanItem;

export type FoodAnalysisDegradedReason =
  | 'timeout'
  | 'cuota'
  | 'json_invalido'
  | 'vacio'
  | 'bloqueado'
  | 'red'
  | 'imagen_invalida'
  | 'configuracion';

export interface FoodPhotoAnalysisResponse {
  degraded?: boolean;
  degradedReason?: FoodAnalysisDegradedReason;
  quotaExhaustedKind?: 'daily' | 'minute';
  userMessage?: string;
  cached?: boolean;
  dishTitle: string;
  modelUsed: string;
  notes: string;
  usdaConfigured: boolean;
  items: AnalyzedFoodResponseItem[];
  usage?: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
    unlimited?: boolean;
    resetsAtIso?: string;
  };
}

export class OfflineAnalysisError extends Error {
  constructor() {
    super('Se analizará cuando vuelvas a tener conexión');
    this.name = 'OfflineAnalysisError';
  }
}

async function getBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para usar Alba Food Scanner.');
  }
  return user.getIdToken();
}

export async function fetchFoodScannerStatus(): Promise<ServerAiStatus> {
  const token = await getBearerToken();
  const res = await fetch('/api/ai/status', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json()) as Partial<ServerAiStatus> & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'No se pudo consultar el estado del servicio de análisis.');
  }
  return {
    geminiConfigured: Boolean(data.geminiConfigured),
    usdaConfigured: Boolean(data.usdaConfigured),
    openFoodFactsAvailable: Boolean(data.openFoodFactsAvailable),
    foodPhotoUnlimited: data.foodPhotoUnlimited !== false,
    quota: data.quota,
  };
}

function isAbortError(err: unknown): boolean {
  return (
    Boolean(err) &&
    typeof err === 'object' &&
    ((err as { name?: string }).name === 'AbortError' ||
      /aborted|cancel/i.test(String((err as { message?: string }).message || '')))
  );
}

function shouldAutoRetryResponse(res: FoodPhotoAnalysisResponse): boolean {
  if (!res.degraded) return false;
  return (
    res.degradedReason !== 'cuota' &&
    res.degradedReason !== 'imagen_invalida' &&
    res.degradedReason !== 'configuracion'
  );
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx > -1 ? dataUrl.slice(5, commaIdx) : 'image/jpeg;base64';
  const mimeType = header.split(';')[0] || 'image/jpeg';
  const base64 = commaIdx > -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return { mimeType, base64 };
}

export async function analyzeFoodPhoto(params: {
  imageDataUrl: string;
  secondaryImageDataUrl?: string | null;
  calibration?: VisualCalibrationReference | null;
  imageQualityOk?: boolean;
  hintText?: string;
  sportContext?: FoodScannerSportContext | null;
  signal?: AbortSignal;
  onStageChange?: (stage: 'analyzing' | 'calculating') => void;
  autoRetryOnce?: boolean;
}): Promise<FoodPhotoAnalysisResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new OfflineAnalysisError();
  }

  const token = await getBearerToken();
  const primary = splitDataUrl(params.imageDataUrl);
  const secondary =
    params.secondaryImageDataUrl && params.secondaryImageDataUrl.length > 0
      ? splitDataUrl(params.secondaryImageDataUrl)
      : null;
  const maxAttempts = params.autoRetryOnce === false ? 1 : 2;
  const perf = createAiPerfTracker('/api/ai/food-analyze');

  const runOnce = async (): Promise<FoodPhotoAnalysisResponse> => {
    params.onStageChange?.('analyzing');
    const res = await fetch('/api/ai/food-analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        imageBase64: primary.base64,
        mimeType: primary.mimeType,
        ...(secondary
          ? {
              secondaryImageBase64: secondary.base64,
              secondaryMimeType: secondary.mimeType,
            }
          : {}),
        ...(params.calibration ? { calibration: params.calibration } : {}),
        ...(typeof params.imageQualityOk === 'boolean'
          ? { imageQualityOk: params.imageQualityOk }
          : {}),
        hintText: params.hintText?.trim() || '',
        ...(params.sportContext ? { sportContext: params.sportContext } : {}),
      }),
      signal: params.signal,
    });

    perf.attachServerTiming(res.headers?.get?.('Server-Timing') || null);
    params.onStageChange?.('calculating');
    let data: (Partial<FoodPhotoAnalysisResponse> & { ok?: boolean; error?: string }) | null = null;
    try {
      data = (await res.json()) as Partial<FoodPhotoAnalysisResponse> & {
        ok?: boolean;
        error?: string;
      };
    } catch {
      data = null;
    }

    if (!res.ok || !data || !data.ok) {
      const reason: FoodAnalysisDegradedReason =
        res.status === 429 ? 'cuota' : res.status === 400 ? 'imagen_invalida' : 'red';
      return {
        degraded: true,
        degradedReason: reason,
        userMessage:
          reason === 'cuota'
            ? 'El análisis por foto no pudo completarse ahora. Puedes reintentar con un toque o registrar tu comida abajo.'
            : reason === 'imagen_invalida'
            ? 'No pudimos leer esa imagen. Elige otra foto en formato JPG, PNG o WebP.'
            : 'No logramos completar el análisis ahora mismo. Reintenta con un toque o elige tus alimentos abajo.',
        dishTitle: '',
        modelUsed: 'gemini-4-hydrogen',
        notes: '',
        usdaConfigured: false,
        items: [],
        usage: data?.usage,
      };
    }

    const items = Array.isArray(data.items) ? data.items : [];
    const degraded = Boolean(data.degraded) || items.length === 0;
    return {
      degraded,
      degradedReason: degraded ? data.degradedReason || 'vacio' : undefined,
      quotaExhaustedKind: data.quotaExhaustedKind,
      userMessage: data.userMessage,
      cached: Boolean(data.cached),
      dishTitle: data.dishTitle || (degraded ? '' : 'Comida analizada'),
      modelUsed: data.modelUsed || 'gemini-4-hydrogen',
      notes: data.notes || '',
      usdaConfigured: Boolean(data.usdaConfigured),
      items,
      usage: data.usage,
    };
  };

  let lastResult: FoodPhotoAnalysisResponse | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (params.signal?.aborted) {
      const abortErr = new Error('Análisis cancelado');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    try {
      const result = await runOnce();
      lastResult = result;
      if (!result.degraded || !shouldAutoRetryResponse(result) || attempt >= maxAttempts - 1) {
        perf.finish({
          meta: {
            degraded: Boolean(result.degraded),
            cached: Boolean(result.cached),
            items: result.items.length,
          },
        });
        return result;
      }
      // Invisible automatic retry before showing anything to the user
      await new Promise((r) => setTimeout(r, 350));
    } catch (err) {
      if (isAbortError(err) || params.signal?.aborted) {
        throw err;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new OfflineAnalysisError();
      }
      if (attempt >= maxAttempts - 1) {
        return {
          degraded: true,
          degradedReason: 'red',
          userMessage:
            'No logramos conectar para analizar la foto ahora mismo. Puedes reintentar o elegir tus alimentos abajo.',
          dishTitle: '',
          modelUsed: 'gemini-4-hydrogen',
          notes: '',
          usdaConfigured: false,
          items: [],
        };
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  return (
    lastResult || {
      degraded: true,
      degradedReason: 'red',
      userMessage:
        'No logramos completar el análisis ahora mismo. Reintenta con un toque o elige tus alimentos abajo.',
      dishTitle: '',
      modelUsed: 'gemini-4-hydrogen',
      notes: '',
      usdaConfigured: false,
      items: [],
    }
  );
}

export async function lookupNutritionBarcode(
  code: string
): Promise<ServerFoodCandidate | null> {
  const token = await getBearerToken();
  const cleanCode = sanitizeBarcodeCode(code);
  const res = await fetch(`/api/nutrition/barcode/${encodeURIComponent(cleanCode)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (res.status === 404) {
    return null;
  }
  const data = (await res.json()) as {
    ok?: boolean;
    product?: ServerFoodCandidate;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'No se pudo consultar el código de barras.');
  }
  return data.product || null;
}

export interface ScannedNutritionLabel {
  productName: string;
  brand: string;
  servingGrams: number;
  basis: 'per_serving' | 'per_100g';
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarsG: number;
  sodiumMg: number;
  micronutrients: {
    ironMg: number | null;
    calciumMg: number | null;
    potassiumMg: number | null;
    vitaminDMcg: number | null;
    vitaminCMg: number | null;
  };
  notes: string;
}

export async function scanNutritionLabelPhoto(
  imageBase64: string,
  mimeType: string
): Promise<ScannedNutritionLabel> {
  const token = await getBearerToken();
  const res = await fetch('/api/nutrition/label-scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ imageBase64, mimeType }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    label?: ScannedNutritionLabel;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.label) {
    throw new Error(
      data.error ||
        'No se pudo leer la etiqueta nutricional automáticamente. Puedes rellenar los valores manualmente.'
    );
  }
  return data.label;
}

export async function searchNutritionFood(
  queryText: string,
  category?: string
): Promise<{
  usdaConfigured: boolean;
  results: ServerFoodCandidate[];
  warnings: string[];
}> {
  const token = await getBearerToken();
  const params = new URLSearchParams({
    q: sanitizeNutritionSearchQuery(queryText),
  });
  if (category && category !== 'ALL') {
    params.set('category', category);
  }
  const res = await fetch(`/api/nutrition/search?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json()) as {
    ok?: boolean;
    usdaConfigured?: boolean;
    results?: ServerFoodCandidate[];
    warnings?: string[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Error buscando alimentos en bases nutricionales.');
  }
  return {
    usdaConfigured: Boolean(data.usdaConfigured),
    results: Array.isArray(data.results) ? data.results : [],
    warnings: Array.isArray(data.warnings) ? data.warnings : [],
  };
}

export function subscribeNutritionLogs(
  userId: string,
  onData: (logs: NutritionLog[]) => void
): () => void {
  const path = `users/${userId}/nutritionLogs`;
  return subscribeSharedChannel<NutritionLog[]>(
    `nutritionLogs:${userId}`,
    (emit) => {
      const q = query(
        collection(db, 'users', userId, 'nutritionLogs'),
        orderBy('createdAt', 'desc'),
        limit(300)
      );
      return onSnapshot(
        q,
        (snap) => {
          const items: NutritionLog[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NutritionLog, 'id'>),
          }));
          emit(items);
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, path);
          } catch {
            emit([]);
          }
        }
      );
    },
    onData
  );
}

export async function saveNutritionLogEntry(payload: {
  userId: string;
  dateKey?: string;
  mealSlot: MealSlotType;
  dishTitle: string;
  entryMethod: 'photo_ai' | 'barcode' | 'text_search' | 'manual';
  photoUrl?: string;
  items: FoodNutritionItem[];
  notes?: string;
}): Promise<string> {
  requireVerifiedSession(payload.userId);
  if (!payload.items.length) {
    throw new Error('Agrega al menos un alimento antes de guardar.');
  }

  const baseLogId = `nut_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const dateKey = payload.dateKey || getTodayKey();
  const allSanitizedItems = payload.items.map((item) => sanitizeFoodNutritionItem(item));

  // Existing Firestore security rules allow up to 20 items per nutritionLogs document.
  // For multi-ingredient dishes (including 50+ individual ingredients), chunk losslessly into
  // groups of 20 so every ingredient and macro total is preserved without altering security rules.
  const MAX_ITEMS_PER_DOC = 20;
  const chunks: FoodNutritionItem[][] = [];
  for (let i = 0; i < allSanitizedItems.length; i += MAX_ITEMS_PER_DOC) {
    chunks.push(allSanitizedItems.slice(i, i + MAX_ITEMS_PER_DOC));
  }

  const baseTitle = payload.dishTitle.trim().slice(0, 106) || 'Comida registrada';

  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunkItems = chunks[idx];
    const logId = chunks.length === 1 ? baseLogId : `${baseLogId}_p${idx + 1}`;
    const path = `users/${payload.userId}/nutritionLogs/${logId}`;
    const totals = sumFoodItemMacros(chunkItems);
    const chunkTitle =
      chunks.length === 1
        ? baseTitle.slice(0, 120)
        : `${baseTitle} (${idx + 1}/${chunks.length})`.slice(0, 120);

    try {
      await setDoc(doc(db, 'users', payload.userId, 'nutritionLogs', logId), {
        userId: payload.userId,
        dateKey,
        mealSlot: payload.mealSlot,
        dishTitle: chunkTitle,
        entryMethod: payload.entryMethod,
        ...(idx === 0 && payload.photoUrl && payload.photoUrl.startsWith('https://')
          ? { photoUrl: payload.photoUrl.slice(0, 300) }
          : {}),
        items: chunkItems,
        totalCalories: totals.caloriesKcal,
        totalProteinG: totals.proteinG,
        totalCarbsG: totals.carbsG,
        totalFatG: totals.fatG,
        totalFiberG: totals.fiberG,
        totalSodiumMg: totals.sodiumMg,
        totalSugarsG: totals.sugarsG,
        ...(payload.notes?.trim() ? { notes: payload.notes.trim().slice(0, 240) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  return baseLogId;
}

/**
 * Updates an existing saved meal log in-place without duplicating records.
 * Strictly mutates ONLY the keys allowed by existing firestore.rules (`mealSlot`, `dishTitle`,
 * `items`, `totalCalories`, `totalProteinG`, `totalCarbsG`, `totalFatG`, `totalFiberG`,
 * `totalSodiumMg`, `totalSugarsG`, `notes`, `updatedAt`).
 */
export async function updateNutritionLogEntry(payload: {
  userId: string;
  logId: string;
  mealSlot: MealSlotType;
  dishTitle: string;
  items: FoodNutritionItem[];
  notes?: string;
}): Promise<string> {
  requireVerifiedSession(payload.userId);
  if (!payload.items.length) {
    throw new Error('Agrega al menos un alimento antes de guardar.');
  }

  const sanitizedItems = payload.items
    .slice(0, 20)
    .map((item) => sanitizeFoodNutritionItem(item));
  const totals = sumFoodItemMacros(sanitizedItems);
  const path = `users/${payload.userId}/nutritionLogs/${payload.logId}`;

  try {
    await updateDoc(doc(db, 'users', payload.userId, 'nutritionLogs', payload.logId), {
      mealSlot: payload.mealSlot,
      dishTitle: payload.dishTitle.trim().slice(0, 120) || 'Comida registrada',
      items: sanitizedItems,
      totalCalories: totals.caloriesKcal,
      totalProteinG: totals.proteinG,
      totalCarbsG: totals.carbsG,
      totalFatG: totals.fatG,
      totalFiberG: totals.fiberG,
      totalSodiumMg: totals.sodiumMg,
      totalSugarsG: totals.sugarsG,
      ...(payload.notes?.trim() ? { notes: payload.notes.trim().slice(0, 240) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return payload.logId;
}

export async function deleteNutritionLogEntry(
  userId: string,
  logId: string
): Promise<void> {
  requireVerifiedSession(userId);
  const path = `users/${userId}/nutritionLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'nutritionLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
