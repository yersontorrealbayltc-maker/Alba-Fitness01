// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { NutritionLog } from '../types';
import {
  acquireMascot3DCanvasLease,
  computeNutritionLoggingStreak,
  CONFETTI_DURATION_MS,
  getActiveMascot3DCanvasCount,
  hasCelebratedGoalToday,
  isLowMemoryDevice,
  isMascot3DCanvasLeaseOwner,
  markGoalCelebratedToday,
  markMilestoneBadgeEarned,
  MAX_CONFETTI_PARTICLES,
  releaseMascot3DCanvasLease,
  resetMascot3DCanvasLeasesForTests,
  resolveNewlyEarnedNutritionBadge,
  resolveNutritionMascotReaction,
  RING_FILL_DURATION_MS,
  STAGGER_STEP_MS,
} from './nutritionMotionEngine';

function makeLog(dateKey: string, idx: number): NutritionLog {
  return {
    id: `log_${idx}_${dateKey}`,
    userId: 'user-n5',
    dateKey,
    mealSlot: 'almuerzo',
    dishTitle: 'Pollo con arroz',
    entryMethod: 'manual',
    items: [],
    totalCalories: 520,
    totalProteinG: 42,
    totalCarbsG: 54,
    totalFatG: 14,
    totalFiberG: 6,
    totalSodiumMg: 380,
    totalSugarsG: 4,
  };
}

describe('nutritionMotionEngine — Fase N5', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetMascot3DCanvasLeasesForTests();
  });

  it('mantiene constantes de rendimiento y animación dentro de los límites de Fase N5', () => {
    expect(RING_FILL_DURATION_MS).toBe(800);
    expect(MAX_CONFETTI_PARTICLES).toBeLessThanOrEqual(40);
    expect(CONFETTI_DURATION_MS).toBe(1200);
    expect(STAGGER_STEP_MS).toBeLessThanOrEqual(40);
  });

  it('controla celebraciones diarias (agua, proteína, fibra) una sola vez por día', () => {
    expect(hasCelebratedGoalToday('user-n5', '2026-06-15', 'protein')).toBe(false);
    markGoalCelebratedToday('user-n5', '2026-06-15', 'protein');
    expect(hasCelebratedGoalToday('user-n5', '2026-06-15', 'protein')).toBe(true);
    // Next day resets cleanly
    expect(hasCelebratedGoalToday('user-n5', '2026-06-16', 'protein')).toBe(false);
  });

  it('calcula rachas e insignias por primera comida, 3 días y 7 días sin repetir', () => {
    const refDate = new Date(2026, 5, 21, 12, 0, 0); // 2026-06-21

    // 1st meal
    const oneMeal = [makeLog('2026-06-21', 1)];
    const firstBadge = resolveNewlyEarnedNutritionBadge('user-n5', oneMeal, refDate);
    expect(firstBadge?.key).toBe('first_meal');
    markMilestoneBadgeEarned('user-n5', 'first_meal');
    expect(resolveNewlyEarnedNutritionBadge('user-n5', oneMeal, refDate)).toBeNull();

    // 3-day streak
    const threeDays = [
      makeLog('2026-06-21', 1),
      makeLog('2026-06-20', 2),
      makeLog('2026-06-19', 3),
    ];
    expect(computeNutritionLoggingStreak(threeDays, refDate).currentStreakDays).toBe(3);
    const badge3 = resolveNewlyEarnedNutritionBadge('user-n5', threeDays, refDate);
    expect(badge3?.key).toBe('streak_3');
    markMilestoneBadgeEarned('user-n5', 'streak_3');

    // 7-day streak
    const sevenDays = [
      '2026-06-21',
      '2026-06-20',
      '2026-06-19',
      '2026-06-18',
      '2026-06-17',
      '2026-06-16',
      '2026-06-15',
    ].map((d, i) => makeLog(d, i));
    expect(computeNutritionLoggingStreak(sevenDays, refDate).currentStreakDays).toBe(7);
    const badge7 = resolveNewlyEarnedNutritionBadge('user-n5', sevenDays, refDate);
    expect(badge7?.key).toBe('streak_7');
  });

  it('resuelve correctamente las reacciones de la mascota Alba según estado nutricional', () => {
    expect(resolveNutritionMascotReaction({ isAnalyzing: true }).mood).toBe('thinking');
    expect(resolveNutritionMascotReaction({ reachedProtein: true }).mood).toBe('cheering');
    expect(resolveNutritionMascotReaction({ hasLoggedToday: false }).mood).toBe('motivation');
    expect(resolveNutritionMascotReaction({ hasLoggedToday: true, gentleScore: 55 }).mood).toBe(
      'supportive'
    );
  });

  it('garantiza un solo canvas 3D activo a la vez y detecta dispositivos de poca memoria', () => {
    acquireMascot3DCanvasLease('nutrition-home');
    expect(isMascot3DCanvasLeaseOwner('nutrition-home')).toBe(true);
    expect(getActiveMascot3DCanvasCount()).toBe(1);

    // Opening scanner modal takes over the single 3D canvas lease
    acquireMascot3DCanvasLease('food-scanner-thinking');
    expect(isMascot3DCanvasLeaseOwner('food-scanner-thinking')).toBe(true);
    expect(isMascot3DCanvasLeaseOwner('nutrition-home')).toBe(false);
    expect(getActiveMascot3DCanvasCount()).toBe(1);

    // Closing scanner restores lease to nutrition-home
    releaseMascot3DCanvasLease('food-scanner-thinking');
    expect(isMascot3DCanvasLeaseOwner('nutrition-home')).toBe(true);
    expect(getActiveMascot3DCanvasCount()).toBe(1);

    // Low-memory detection (deviceMemory <= 2)
    Object.defineProperty(navigator, 'deviceMemory', {
      value: 2,
      configurable: true,
    });
    expect(isLowMemoryDevice()).toBe(true);

    Object.defineProperty(navigator, 'deviceMemory', {
      value: 8,
      configurable: true,
    });
    Object.defineProperty(navigator, 'hardwareConcurrency', {
      value: 8,
      configurable: true,
    });
    expect(isLowMemoryDevice()).toBe(false);
  });
});
