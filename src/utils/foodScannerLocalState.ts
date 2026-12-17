import type { FoodNutritionItem } from '../types';
import { normalizeFoodKey } from '../../shared/foodCatalog';
import type { Per100gNutrition, VerifiedFoodCandidate } from '../../shared/nutritionShared';
import {
  sanitizeVisualCalibration,
  type VisualCalibrationReference,
} from '../../shared/portionEstimationEngine';

export interface OfflineQueuedPhoto {
  id: string;
  imageDataUrl: string;
  hintText: string;
  createdAtIso: string;
}

export interface LearnedFrequentFood {
  key: string;
  name: string;
  count: number;
  lastGrams: number;
  per100g: Per100gNutrition;
  source: 'usda_fdc' | 'open_food_facts' | 'alba_catalog';
  category?: string;
  brand?: string;
  updatedAtIso: string;
}

export interface LearnedFoodCorrection {
  originalKey: string;
  preferredName: string;
  preferredGrams: number;
  per100g: Per100gNutrition;
  source: 'usda_fdc' | 'open_food_facts' | 'alba_catalog';
  category?: string;
  count: number;
  updatedAtIso: string;
}

export interface UserFoodLearningStore {
  frequentFoods: Record<string, LearnedFrequentFood>;
  corrections: Record<string, LearnedFoodCorrection>;
}

const MAX_OFFLINE_QUEUE = 5;
const MAX_FREQUENT_FOODS = 40;
const MAX_CORRECTIONS = 60;

function getOfflineQueueKey(userId: string): string {
  return `alba_food_offline_queue_${userId || 'local'}`;
}

function getLearningStoreKey(userId: string): string {
  return `alba_food_learning_${userId || 'local'}`;
}

function getLearningConsentKey(userId: string): string {
  return `alba_food_learning_consent_${userId || 'local'}`;
}

function getPersonalCalibrationKey(userId: string): string {
  return `alba_food_calibration_${userId || 'local'}`;
}

/**
 * Explicit revocable user consent for remembering personal food corrections & plate calibration locally.
 * Personal photos are never uploaded for model training and the global nutrition catalog is never mutated.
 */
export function readPersonalLearningConsent(userId: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(getLearningConsentKey(userId));
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setPersonalLearningConsent(userId: string, authorized: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getLearningConsentKey(userId), authorized ? 'true' : 'false');
    if (!authorized) {
      window.localStorage.removeItem(getPersonalCalibrationKey(userId));
    }
  } catch {
    // ignore storage errors
  }
}

export function readSavedPersonalCalibration(userId: string): VisualCalibrationReference | null {
  if (typeof window === 'undefined' || !readPersonalLearningConsent(userId)) return null;
  try {
    const raw = window.localStorage.getItem(getPersonalCalibrationKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return sanitizeVisualCalibration(parsed);
  } catch {
    return null;
  }
}

export function savePersonalCalibration(
  userId: string,
  calibration: VisualCalibrationReference
): void {
  if (typeof window === 'undefined' || !readPersonalLearningConsent(userId)) return;
  try {
    const safe = sanitizeVisualCalibration({ ...calibration, hasSecondaryPhoto: false });
    window.localStorage.setItem(getPersonalCalibrationKey(userId), JSON.stringify(safe));
  } catch {
    // ignore storage errors
  }
}

export function readOfflinePhotoQueue(userId: string): OfflineQueuedPhoto[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getOfflineQueueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineQueuedPhoto =>
        Boolean(item && typeof item.id === 'string' && typeof item.imageDataUrl === 'string')
    );
  } catch {
    return [];
  }
}

export function enqueueOfflinePhoto(
  userId: string,
  entry: { imageDataUrl: string; hintText: string }
): OfflineQueuedPhoto[] {
  const existing = readOfflinePhotoQueue(userId);
  const nextItem: OfflineQueuedPhoto = {
    id: `offline_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    imageDataUrl: entry.imageDataUrl,
    hintText: entry.hintText.trim().slice(0, 140),
    createdAtIso: new Date().toISOString(),
  };
  const next = [nextItem, ...existing].slice(0, MAX_OFFLINE_QUEUE);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getOfflineQueueKey(userId), JSON.stringify(next));
    } catch {
      // Storage quota fallback: keep latest single photo
      try {
        window.localStorage.setItem(getOfflineQueueKey(userId), JSON.stringify([nextItem]));
        return [nextItem];
      } catch {
        // ignore storage full
      }
    }
  }
  return next;
}

export function removeOfflinePhoto(userId: string, photoId: string): OfflineQueuedPhoto[] {
  const next = readOfflinePhotoQueue(userId).filter((item) => item.id !== photoId);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getOfflineQueueKey(userId), JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function readUserFoodLearning(userId: string): UserFoodLearningStore {
  if (typeof window === 'undefined') {
    return { frequentFoods: {}, corrections: {} };
  }
  try {
    const raw = window.localStorage.getItem(getLearningStoreKey(userId));
    if (!raw) return { frequentFoods: {}, corrections: {} };
    const parsed = JSON.parse(raw) as Partial<UserFoodLearningStore>;
    return {
      frequentFoods:
        parsed.frequentFoods && typeof parsed.frequentFoods === 'object'
          ? parsed.frequentFoods
          : {},
      corrections:
        parsed.corrections && typeof parsed.corrections === 'object' ? parsed.corrections : {},
    };
  } catch {
    return { frequentFoods: {}, corrections: {} };
  }
}

function estimatePer100gFromItem(item: FoodNutritionItem): Per100gNutrition {
  const grams = Math.max(1, item.grams || 100);
  const scale = 100 / grams;
  return {
    caloriesKcal: Math.round((item.caloriesKcal || 0) * scale),
    proteinG: Math.round((item.proteinG || 0) * scale * 10) / 10,
    carbsG: Math.round((item.carbsG || 0) * scale * 10) / 10,
    fatG: Math.round((item.fatG || 0) * scale * 10) / 10,
    fiberG:
      item.fiberG === null || item.fiberG === undefined
        ? null
        : Math.round(item.fiberG * scale * 10) / 10,
    sodiumMg: Math.round((item.sodiumMg || 0) * scale),
    sugarsG: Math.round((item.sugarsG || 0) * scale * 10) / 10,
  };
}

export function recordUserMealLearning(
  userId: string,
  items: Array<
    FoodNutritionItem & {
      originalAiName?: string;
      per100gDb?: Per100gNutrition & { source: 'usda_fdc' | 'open_food_facts' | 'alba_catalog' };
    }
  >
): UserFoodLearningStore {
  const store = readUserFoodLearning(userId);
  const nowIso = new Date().toISOString();

  for (const item of items) {
    const cleanName = item.name.trim();
    if (!cleanName) continue;
    const key = normalizeFoodKey(cleanName);
    if (!key) continue;

    const per100g: Per100gNutrition = item.per100gDb
      ? {
          caloriesKcal: item.per100gDb.caloriesKcal,
          proteinG: item.per100gDb.proteinG,
          carbsG: item.per100gDb.carbsG,
          fatG: item.per100gDb.fatG,
          fiberG: item.per100gDb.fiberG,
          sodiumMg: item.per100gDb.sodiumMg,
          sugarsG: item.per100gDb.sugarsG,
        }
      : estimatePer100gFromItem(item);

    const safeSource: 'usda_fdc' | 'open_food_facts' | 'alba_catalog' =
      item.per100gDb?.source ||
      (item.source === 'usda_fdc' ||
      item.source === 'open_food_facts' ||
      item.source === 'alba_catalog'
        ? item.source
        : 'alba_catalog');

    const prevFreq = store.frequentFoods[key];
    store.frequentFoods[key] = {
      key,
      name: cleanName,
      count: (prevFreq?.count || 0) + 1,
      lastGrams: Math.max(1, Math.round(item.grams || 100)),
      per100g,
      source: safeSource,
      category: item.category,
      brand: item.brand,
      updatedAtIso: nowIso,
    };

    if (item.originalAiName) {
      const origKey = normalizeFoodKey(item.originalAiName);
      if (origKey && origKey !== key) {
        const prevCorr = store.corrections[origKey];
        store.corrections[origKey] = {
          originalKey: origKey,
          preferredName: cleanName,
          preferredGrams: Math.max(1, Math.round(item.grams || 100)),
          per100g,
          source: safeSource,
          category: item.category,
          count: (prevCorr?.count || 0) + 1,
          updatedAtIso: nowIso,
        };
      }
    }
  }

  // Prune to bounded sizes sorted by frequency & recency
  const freqEntries = Object.values(store.frequentFoods)
    .sort((a, b) => b.count - a.count || b.updatedAtIso.localeCompare(a.updatedAtIso))
    .slice(0, MAX_FREQUENT_FOODS);
  store.frequentFoods = Object.fromEntries(freqEntries.map((e) => [e.key, e]));

  const corrEntries = Object.values(store.corrections)
    .sort((a, b) => b.count - a.count || b.updatedAtIso.localeCompare(a.updatedAtIso))
    .slice(0, MAX_CORRECTIONS);
  store.corrections = Object.fromEntries(corrEntries.map((e) => [e.originalKey, e]));

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getLearningStoreKey(userId), JSON.stringify(store));
    } catch {
      // ignore storage quota errors
    }
  }

  return store;
}

export function getUserFrequentFoods(
  userId: string,
  limit = 8
): Array<VerifiedFoodCandidate & { usageCount: number }> {
  const store = readUserFoodLearning(userId);
  return Object.values(store.frequentFoods)
    .sort((a, b) => b.count - a.count || b.updatedAtIso.localeCompare(a.updatedAtIso))
    .slice(0, limit)
    .map((entry) => ({
      id: `freq_${entry.key}`,
      name: entry.name,
      brand: entry.brand,
      category: entry.category,
      source: entry.source,
      defaultServingGrams: entry.lastGrams,
      per100g: entry.per100g,
      usageCount: entry.count,
    }));
}

export function getLearnedCorrectionCandidate(
  userId: string,
  aiName: string
): VerifiedFoodCandidate | null {
  const key = normalizeFoodKey(aiName);
  if (!key) return null;
  const store = readUserFoodLearning(userId);
  const corr = store.corrections[key];
  if (!corr) return null;
  return {
    id: `learned_${corr.originalKey}`,
    name: corr.preferredName,
    category: corr.category,
    source: corr.source,
    defaultServingGrams: corr.preferredGrams,
    per100g: corr.per100g,
  };
}
