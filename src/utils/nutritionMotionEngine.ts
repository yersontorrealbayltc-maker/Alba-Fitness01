import type { NutritionLog } from '../types';
import type { AlbaCoachMood } from './albaMascotPoses';
import { formatLocalDateKey } from './weeklyNutritionEngine';

export type DailyGoalCelebrationKey = 'water' | 'protein' | 'fiber';
export type NutritionMilestoneBadgeKey = 'first_meal' | 'streak_3' | 'streak_7';

export interface NutritionMilestoneBadge {
  key: NutritionMilestoneBadgeKey;
  title: string;
  subtitle: string;
  daysRequired?: number;
}

export const NUTRITION_MILESTONE_BADGES: Record<
  NutritionMilestoneBadgeKey,
  NutritionMilestoneBadge
> = {
  first_meal: {
    key: 'first_meal',
    title: 'Primera comida registrada',
    subtitle: 'Gran primer paso para conocer tu energía diaria.',
  },
  streak_3: {
    key: 'streak_3',
    title: 'Racha de 3 días',
    subtitle: 'Tres días seguidos cuidando tu registro nutricional.',
    daysRequired: 3,
  },
  streak_7: {
    key: 'streak_7',
    title: 'Racha de 7 días',
    subtitle: 'Una semana completa de constancia amable con tu alimentación.',
    daysRequired: 7,
  },
};

export const MAX_CONFETTI_PARTICLES = 40;
export const CONFETTI_DURATION_MS = 1200;
export const RING_FILL_DURATION_MS = 800;
export const STAGGER_STEP_MS = 35; // <= 40 ms between detected food items

// ---------- Once-per-day & milestone localStorage flags ----------

function getDailyFlagStorageKey(
  userId: string,
  dateKey: string,
  goalKey: DailyGoalCelebrationKey
): string {
  return `alba_nut_celebrated_v1_${userId || 'local'}_${dateKey}_${goalKey}`;
}

function getMilestoneStorageKey(
  userId: string,
  badgeKey: NutritionMilestoneBadgeKey
): string {
  return `alba_nut_milestone_v1_${userId || 'local'}_${badgeKey}`;
}

export function hasCelebratedGoalToday(
  userId: string,
  dateKey: string,
  goalKey: DailyGoalCelebrationKey
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(getDailyFlagStorageKey(userId, dateKey, goalKey)) === '1';
  } catch {
    return false;
  }
}

export function markGoalCelebratedToday(
  userId: string,
  dateKey: string,
  goalKey: DailyGoalCelebrationKey
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getDailyFlagStorageKey(userId, dateKey, goalKey), '1');
  } catch {
    // Ignore storage quota errors
  }
}

export function hasEarnedMilestoneBadge(
  userId: string,
  badgeKey: NutritionMilestoneBadgeKey
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(getMilestoneStorageKey(userId, badgeKey)) === '1';
  } catch {
    return false;
  }
}

export function markMilestoneBadgeEarned(
  userId: string,
  badgeKey: NutritionMilestoneBadgeKey
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getMilestoneStorageKey(userId, badgeKey), '1');
  } catch {
    // Ignore storage quota errors
  }
}

// ---------- Streak & milestone computation ----------

export function computeNutritionLoggingStreak(
  logs: readonly NutritionLog[],
  referenceDate: Date = new Date()
): {
  currentStreakDays: number;
  totalMealsLogged: number;
  highestUnlockedBadge: NutritionMilestoneBadge | null;
} {
  const totalMealsLogged = logs.length;
  if (totalMealsLogged === 0) {
    return {
      currentStreakDays: 0,
      totalMealsLogged: 0,
      highestUnlockedBadge: null,
    };
  }

  const loggedDateSet = new Set(
    logs.map((l) => l.dateKey).filter((k): k is string => Boolean(k))
  );

  let streak = 0;
  for (let offset = 0; offset < 365; offset += 1) {
    const dt = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - offset,
      12,
      0,
      0
    );
    const key = formatLocalDateKey(dt);
    if (loggedDateSet.has(key)) {
      streak += 1;
    } else if (offset === 0) {
      // Allow checking yesterday if today has no meal yet
      continue;
    } else {
      break;
    }
  }

  let highestUnlockedBadge: NutritionMilestoneBadge | null = NUTRITION_MILESTONE_BADGES.first_meal;
  if (streak >= 7) {
    highestUnlockedBadge = NUTRITION_MILESTONE_BADGES.streak_7;
  } else if (streak >= 3) {
    highestUnlockedBadge = NUTRITION_MILESTONE_BADGES.streak_3;
  }

  return {
    currentStreakDays: streak,
    totalMealsLogged,
    highestUnlockedBadge,
  };
}

export function resolveNewlyEarnedNutritionBadge(
  userId: string,
  logs: readonly NutritionLog[],
  referenceDate: Date = new Date()
): NutritionMilestoneBadge | null {
  const { currentStreakDays, totalMealsLogged } = computeNutritionLoggingStreak(
    logs,
    referenceDate
  );

  if (totalMealsLogged === 0) return null;

  // Priority order: 7-day -> 3-day -> first meal
  const candidates: NutritionMilestoneBadgeKey[] = [];
  if (currentStreakDays >= 7) candidates.push('streak_7');
  if (currentStreakDays >= 3) candidates.push('streak_3');
  if (totalMealsLogged >= 1) candidates.push('first_meal');

  for (const key of candidates) {
    if (!hasEarnedMilestoneBadge(userId, key)) {
      return NUTRITION_MILESTONE_BADGES[key];
    }
  }
  return null;
}

// ---------- Alba mascot nutrition reaction state ----------

export interface NutritionMascotReaction {
  mood: AlbaCoachMood;
  title: string;
  caption: string;
}

export function resolveNutritionMascotReaction(input: {
  isAnalyzing?: boolean;
  reachedProtein?: boolean;
  reachedFiber?: boolean;
  reachedWater?: boolean;
  hasLoggedToday?: boolean;
  gentleScore?: number;
}): NutritionMascotReaction {
  if (input.isAnalyzing) {
    return {
      mood: 'thinking',
      title: 'Alba está analizando',
      caption: 'Identificando alimentos y calculando nutrientes de tu plato.',
    };
  }

  if (
    input.reachedProtein ||
    input.reachedWater ||
    input.reachedFiber ||
    (typeof input.gentleScore === 'number' && input.gentleScore >= 80)
  ) {
    const achieved: string[] = [];
    if (input.reachedProtein) achieved.push('proteína');
    if (input.reachedFiber) achieved.push('fibra');
    if (input.reachedWater) achieved.push('agua');
    const detail =
      achieved.length > 0
        ? `¡Lograste tu meta de ${achieved.join(' y ')} hoy!`
        : '¡Gran constancia nutricional hoy!';
    return {
      mood: 'cheering',
      title: '¡Meta celebrada!',
      caption: detail,
    };
  }

  if (!input.hasLoggedToday) {
    return {
      mood: 'motivation',
      title: 'Tu día empieza aquí',
      caption: 'Registra tu primera comida o un vaso de agua para activar tu progreso.',
    };
  }

  return {
    mood: 'supportive',
    title: 'Día en marcha',
    caption: 'Vas por buen camino; suma proteína, fibra o agua para completar tu jornada.',
  };
}

// ---------- Low-memory device check & single 3D canvas coordinator ----------

export function isLowMemoryDevice(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) {
    return true;
  }
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2) {
    return true;
  }
  if (nav.connection?.saveData) {
    return true;
  }
  return false;
}

const activeCanvasStack: string[] = [];
const canvasLeaseListeners = new Set<() => void>();

function notifyCanvasLeaseListeners(): void {
  for (const listener of canvasLeaseListeners) {
    listener();
  }
}

/**
 * Guarantees strictly ONE active 3D canvas across Nutrition surfaces at any time.
 * The most recently mounted/prioritized owner (e.g., modal scanner) holds the lease.
 */
export function acquireMascot3DCanvasLease(ownerId: string): void {
  const existingIdx = activeCanvasStack.indexOf(ownerId);
  if (existingIdx !== -1) {
    activeCanvasStack.splice(existingIdx, 1);
  }
  activeCanvasStack.push(ownerId);
  notifyCanvasLeaseListeners();
}

export function releaseMascot3DCanvasLease(ownerId: string): void {
  const existingIdx = activeCanvasStack.indexOf(ownerId);
  if (existingIdx !== -1) {
    activeCanvasStack.splice(existingIdx, 1);
    notifyCanvasLeaseListeners();
  }
}

export function isMascot3DCanvasLeaseOwner(ownerId: string): boolean {
  if (activeCanvasStack.length === 0) return false;
  return activeCanvasStack[activeCanvasStack.length - 1] === ownerId;
}

export function subscribeMascot3DCanvasLease(listener: () => void): () => void {
  canvasLeaseListeners.add(listener);
  return () => {
    canvasLeaseListeners.delete(listener);
  };
}

export function getActiveMascot3DCanvasCount(): number {
  return activeCanvasStack.length > 0 ? 1 : 0;
}

export function resetMascot3DCanvasLeasesForTests(): void {
  activeCanvasStack.length = 0;
  notifyCanvasLeaseListeners();
}

// ---------- Light haptic pulse ----------

export function triggerLightHaptic(reducedMotion: boolean): void {
  if (reducedMotion || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
  } catch {
    // Ignore unsupported environments
  }
}
