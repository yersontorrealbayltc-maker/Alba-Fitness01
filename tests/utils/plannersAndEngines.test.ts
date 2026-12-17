import { describe, expect, it } from 'vitest';
import type {
  AttendanceLog,
  CommunityPost,
  CreatorLedgerEntry,
  CreatorPayoutRequest,
  FitnessGoal,
  FitnessLevel,
  RoutineDiscipline,
  UserProfile,
  WorkoutRoutine,
} from '../../src/types';
import {
  computeWeeklyCompliance,
  detectDuplicateRoutine,
  detectScheduleDayConflicts,
  distributeDaysAcrossWeek,
  generateTrainingProgram,
  getRestDaysFromRoutines,
  type EquipmentSetting,
} from '../../src/utils/trainingPlanner';
import {
  buildDietProposals,
  calculateNutritionPlan,
  computeDailyNutritionTotals,
  scaleNutritionByGrams,
} from '../../src/utils/nutritionPlanner';
import {
  buildViewDedupeId,
  computeBlockSettlementBreakdown,
  computeCommissionBreakdown,
  computeCreatorEligibility,
  computeCreatorWalletSummary,
  computeViewBlockProgress,
  evaluateMonetizableVideoView,
  resolveEffectiveMonetization,
} from '../../src/utils/creatorEngine';
import {
  buildDisciplineStarterRoutine,
  DISCIPLINE_SPECS,
  getDisciplineSpec,
  getDisciplineUnlockStatus,
  getEffectiveLevelRank,
  recommendSportsAndDisciplines,
} from '../../src/utils/disciplineEngine';

describe('Motores y Planificadores (trainingPlanner, nutritionPlanner, creatorEngine, disciplineEngine)', () => {
  describe('src/utils/trainingPlanner.ts', () => {
    it('distribuye días entre 1..7 con clamping y calcula días de descanso', () => {
      expect(distributeDaysAcrossWeek(0)).toEqual(['lun', 'mie', 'vie']);
      expect(distributeDaysAcrossWeek(-2)).toEqual(['lun']);
      expect(distributeDaysAcrossWeek(1)).toEqual(['lun']);
      expect(distributeDaysAcrossWeek(2)).toEqual(['lun', 'jue']);
      expect(distributeDaysAcrossWeek(5)).toEqual(['lun', 'mar', 'mie', 'vie', 'sab']);
      expect(distributeDaysAcrossWeek(12)).toEqual(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']);

      const routines: WorkoutRoutine[] = [
        {
          id: 'r1',
          userId: 'u1',
          title: 'Full Body',
          focus: 'fullbody',
          scheduledDays: ['lun', 'mie', 'vie'],
          estimatedMinutes: 50,
          exercises: [],
          assignedByCoach: false,
        },
      ];
      expect(getRestDaysFromRoutines(routines)).toEqual(['mar', 'jue', 'sab', 'dom']);
    });

    it('detecta duplicados, conflictos ignorando días repetidos dentro de una misma rutina y cumplimiento semanal completo', () => {
      const base: WorkoutRoutine = {
        id: 'r1',
        userId: 'u1',
        title: 'Empuje Base',
        focus: 'hypertrophy',
        scheduledDays: ['lun', 'lun', 'jue'],
        estimatedMinutes: 50,
        exercises: [
          { id: '1', name: 'Press banca', muscleGroup: 'Pecho', sets: 4, reps: '8', weightKg: 60, restSeconds: 90 },
          { id: '2', name: 'Press militar', muscleGroup: 'Hombros', sets: 3, reps: '10', weightKg: 35, restSeconds: 75 },
        ],
        assignedByCoach: false,
      };
      // Editing the same routine id does not self-collide
      expect(detectDuplicateRoutine({ id: 'r1', title: 'Empuje Base', exercises: base.exercises }, [base]).isDuplicate).toBe(false);
      // Different title & exercises -> not duplicate
      expect(
        detectDuplicateRoutine(
          { title: 'Pierna Pesada', exercises: [{ name: 'Sentadilla' }, { name: 'Peso muerto' }] },
          [base]
        ).isDuplicate
      ).toBe(false);

      // Single routine with repeated 'lun' has no conflict
      expect(detectScheduleDayConflicts([base])).toEqual([]);

      const week = [
        new Date(2026, 10, 23),
        new Date(2026, 10, 24),
        new Date(2026, 10, 25),
        new Date(2026, 10, 26),
        new Date(2026, 10, 27),
        new Date(2026, 10, 28),
        new Date(2026, 10, 29),
      ];
      expect(computeWeeklyCompliance([], [], week).statusLabel).toBe('Sin días planificados aún');
      expect(computeWeeklyCompliance([base], [], week).statusLabel).toBe(
        'Aún sin sesiones ejecutadas esta semana'
      );

      const fullLogs: AttendanceLog[] = [
        { id: 'a1', userId: 'u1', dateKey: '2026-11-23', durationMinutes: 50, routineName: 'A', notes: '' },
        { id: 'a2', userId: 'u1', dateKey: '2026-11-26', durationMinutes: 50, routineName: 'B', notes: '' },
      ];
      const achieved = computeWeeklyCompliance([base], fullLogs, week);
      expect(achieved.compliancePct).toBe(100);
      expect(achieved.statusLabel).toBe('Objetivo semanal cumplido');
    });

    it('genera programas para todo equipamiento (gym, home_dumbbells, bodyweight), niveles y objetivos', () => {
      const equipments: EquipmentSetting[] = ['gym', 'home_dumbbells', 'bodyweight'];
      const goals: FitnessGoal[] = ['strength', 'hypertrophy', 'fat_loss', 'endurance'];
      const levels: FitnessLevel[] = ['beginner', 'intermediate', 'advanced'];

      for (const equipment of equipments) {
        for (const goal of goals) {
          const prog3 = generateTrainingProgram({
            userId: 'u1',
            goal,
            level: levels[0],
            discipline: 'fullbody',
            daysPerWeek: 3,
            equipment,
            fatigueStatus: 'normal',
          });
          expect(prog3).toHaveLength(1);
          expect(prog3[0].exercises.length).toBeGreaterThanOrEqual(2);

          const prog5 = generateTrainingProgram({
            userId: 'u1',
            goal,
            level: levels[2],
            discipline: 'hypertrophy',
            daysPerWeek: 5,
            equipment,
            fatigueStatus: goal === 'fat_loss' ? 'fatigued' : 'fresh',
          });
          expect(prog5).toHaveLength(2);
          expect(prog5[0].scheduledDays.length + prog5[1].scheduledDays.length).toBe(5);
        }
      }
    });
  });

  describe('src/utils/nutritionPlanner.ts', () => {
    it('calcula BMR, TDEE, ajuste calórico y macros para los 4 objetivos, sexos, actividad y fallbacks', () => {
      const fatLossMale = calculateNutritionPlan({
        weightKg: 82,
        age: 29,
        heightCm: 178,
        sex: 'male',
        goal: 'fat_loss',
        weeklyTargetDays: 2,
      });
      expect(fatLossMale.usedFallbackHeight).toBe(false);
      expect(fatLossMale.usedNeutralSex).toBe(false);
      expect(fatLossMale.calorieAdjustment).toBeLessThan(0);
      expect(fatLossMale.proteinPerKg).toBe(2.1);

      const hypertrophyFemale = calculateNutritionPlan({
        weightKg: 58,
        age: 25,
        heightCm: 164,
        sex: 'female',
        goal: 'hypertrophy',
        weeklyTargetDays: 4,
      });
      expect(hypertrophyFemale.calorieAdjustment).toBeGreaterThan(0);
      expect(hypertrophyFemale.proteinPct + hypertrophyFemale.carbsPct + hypertrophyFemale.fatPct).toBe(100);

      const strengthIntense = calculateNutritionPlan({
        weightKg: 90,
        age: 34,
        goal: 'strength',
        weeklyTargetDays: 6,
      });
      expect(strengthIntense.usedFallbackHeight).toBe(true);
      expect(strengthIntense.usedNeutralSex).toBe(true);
      expect(strengthIntense.activityLabel).toContain('5–6 días/sem');

      const enduranceDaily = calculateNutritionPlan({
        weightKg: 10, // clamped to 20
        age: 10, // clamped to 13
        heightCm: 80, // triggers fallback height 170
        goal: 'endurance',
        weeklyTargetDays: 7,
      });
      expect(enduranceDaily.usedFallbackHeight).toBe(true);
      expect(enduranceDaily.targetCalories).toBeGreaterThanOrEqual(1250);
      expect(enduranceDaily.activityLabel).toContain('7 días/sem');
    });

    it('genera las 3 propuestas de dieta (omnívora, saciedad, vegetariana), escala por gramos y suma totales diarios', () => {
      const planCut = calculateNutritionPlan({
        weightKg: 75,
        age: 30,
        heightCm: 175,
        sex: 'male',
        goal: 'fat_loss',
        weeklyTargetDays: 4,
      });
      const proposalsCut = buildDietProposals(planCut, 'fat_loss');
      expect(Object.keys(proposalsCut)).toEqual(['omnivora', 'saciedad', 'vegetariana']);
      expect(proposalsCut.omnivora.meals).toHaveLength(4);
      expect(proposalsCut.omnivora.meals[1].portions).toContain('papa cocida');

      const planBulk = calculateNutritionPlan({
        weightKg: 75,
        age: 30,
        heightCm: 175,
        sex: 'male',
        goal: 'hypertrophy',
        weeklyTargetDays: 5,
      });
      const proposalsBulk = buildDietProposals(planBulk, 'hypertrophy');
      expect(proposalsBulk.vegetariana.meals).toHaveLength(4);
      expect(proposalsBulk.omnivora.meals[1].portions).toContain('arroz blanco');

      const scaled = scaleNutritionByGrams(
        { caloriesKcal: 200, proteinG: 20, carbsG: 15, fatG: 5, fiberG: 4, sodiumMg: 100, sugarsG: 2 },
        250
      );
      expect(scaled).toEqual({
        caloriesKcal: 500,
        proteinG: 50,
        carbsG: 37.5,
        fatG: 12.5,
        fiberG: 10,
        sodiumMg: 250,
        sugarsG: 5,
      });
      expect(scaleNutritionByGrams(scaled, NaN).caloriesKcal).toBe(0);

      const daily = computeDailyNutritionTotals([
        { totalCalories: 600, totalProteinG: 40, totalCarbsG: 65, totalFatG: 18, totalFiberG: 8 },
        { totalCalories: 550.4, totalProteinG: 35.2, totalCarbsG: 50, totalFatG: 15, totalSodiumMg: 420, totalSugarsG: 9 },
      ]);
      expect(daily.caloriesKcal).toBe(1150);
      expect(daily.proteinG).toBe(75.2);
      expect(daily.fiberG).toBe(8);
      expect(daily.sodiumMg).toBe(420);
      expect(daily.sugarsG).toBe(9);
    });
  });

  describe('src/utils/creatorEngine.ts', () => {
    it('resuelve límites de monetización y evalúa vistas monetizables en sus 7 escenarios', () => {
      const defaults = resolveEffectiveMonetization(null);
      expect(defaults.platformCommissionPct).toBe(20);
      expect(defaults.creatorSharePct).toBe(80);
      expect(defaults.creatorMinPayoutUsd).toBe(10);

      const clamped = resolveEffectiveMonetization({
        proPriceUsd: 500,
        platformCommissionPct: 90,
        creatorMinPayoutUsd: 1000,
        creatorMinFollowers: 0,
        creatorViewsBlockSize: 5,
        creatorGrossUsdPerBlock: 999,
      });
      expect(clamped.proPriceUsd).toBe(defaults.proPriceUsd);
      expect(clamped.platformCommissionPct).toBe(20);
      expect(clamped.creatorMinPayoutUsd).toBe(defaults.creatorMinPayoutUsd);

      const custom = resolveEffectiveMonetization({
        proPriceUsd: 4.99,
        platformCommissionPct: 15,
        creatorMinPayoutUsd: 25,
        creatorMinFollowers: 100,
        creatorMinAccountDays: 30,
        creatorMinActivityCount: 10,
        creatorMinEngagements: 50,
        minVideoWatchSeconds: 10,
        creatorViewsBlockSize: 500,
        creatorGrossUsdPerBlock: 2.5,
      });
      expect(custom.creatorSharePct).toBe(85);
      expect(custom.creatorViewsBlockSize).toBe(500);

      expect(buildViewDedupeId('vid/1?*', 'user@1', '2026-12-01T10:00')).toBe(
        'vid1_user1_2026-12-01'
      );

      expect(
        evaluateMonetizableVideoView({
          videoId: 'v1',
          creatorId: 'c1',
          creatorEligible: true,
          viewerUid: 'u2',
          viewerTier: 'promedio',
          isOnline: false,
          adCompleted: true,
          watchSeconds: 15,
        }).reason
      ).toBe('offline');

      expect(
        evaluateMonetizableVideoView({
          videoId: 'v1',
          creatorId: 'c1',
          creatorEligible: true,
          viewerUid: 'c1',
          viewerTier: 'promedio',
          isOnline: true,
          adCompleted: true,
          watchSeconds: 15,
        }).reason
      ).toBe('self_view');

      expect(
        evaluateMonetizableVideoView({
          videoId: 'v1',
          creatorId: 'c1',
          creatorEligible: true,
          viewerUid: 'u2',
          viewerTier: 'promedio',
          isOnline: true,
          adCompleted: true,
          watchSeconds: 2,
        }).reason
      ).toBe('insufficient_watch_time');

      expect(
        evaluateMonetizableVideoView({
          videoId: 'v1',
          creatorId: 'c1',
          creatorEligible: false,
          viewerUid: 'u2',
          viewerTier: 'promedio',
          isOnline: true,
          adCompleted: true,
          watchSeconds: 15,
        }).reason
      ).toBe('creator_ineligible');

      expect(
        evaluateMonetizableVideoView({
          videoId: 'v1',
          creatorId: 'c1',
          creatorEligible: true,
          viewerUid: 'u2',
          viewerTier: 'pro',
          isOnline: true,
          adCompleted: true,
          watchSeconds: 15,
        }).reason
      ).toBe('viewer_no_ads');

      expect(
        evaluateMonetizableVideoView({
          videoId: 'v1',
          creatorId: 'c1',
          creatorEligible: true,
          viewerUid: 'u2',
          viewerTier: 'promedio',
          isOnline: true,
          adCompleted: false,
          watchSeconds: 15,
        }).reason
      ).toBe('ad_not_completed');

      expect(
        evaluateMonetizableVideoView({
          videoId: 'v1',
          creatorId: 'c1',
          creatorEligible: true,
          viewerUid: 'u2',
          viewerTier: 'promedio',
          isOnline: true,
          adCompleted: true,
          watchSeconds: 15,
        })
      ).toEqual({ countedAsView: true, monetizable: true, reason: 'valid_monetizable' });
    });

    it('calcula elegibilidad, bloques de vistas, comisiones y resumen de billetera con débitos/pagos', () => {
      const oldSeconds = Math.floor((Date.now() - 40 * 86400_000) / 1000);
      const baseProfile: UserProfile = {
        uid: 'c1',
        displayName: 'Creador',
        goal: 'hypertrophy',
        level: 'intermediate',
        weeklyTargetDays: 4,
        inactivityThresholdDays: 3,
        notificationsEnabled: true,
        reminderHour: '08:00',
        lastAttendanceDate: '',
        createdAt: { seconds: oldSeconds },
      };

      const posts: CommunityPost[] = [
        {
          id: 'p1',
          authorId: 'c1',
          authorName: 'Creador',
          authorTier: 'pro',
          audience: 'all_members',
          category: 'entrenamiento',
          isPinned: false,
          content: 'Rutina',
          likesCount: 20,
          commentsCount: 10,
        },
      ];
      const logs: AttendanceLog[] = Array.from({ length: 4 }, (_, i) => ({
        id: `l${i}`,
        userId: 'c1',
        dateKey: `2026-11-0${i + 1}`,
        durationMinutes: 45,
        routineName: 'Gym',
        notes: '',
      }));

      const eligibleReport = computeCreatorEligibility({
        profile: { ...baseProfile, createdAt: { toMillis: () => oldSeconds * 1000 } },
        effectiveTier: 'pro',
        userEmail: 'creator@alba.test',
        followersCount: 80,
        userPosts: posts,
        logs,
      });
      expect(eligibleReport.eligible).toBe(true);
      expect(eligibleReport.metCount).toBe(4);

      const ineligibleReport = computeCreatorEligibility({
        profile: { ...baseProfile, createdAt: undefined },
        effectiveTier: 'promedio',
        userEmail: 'promedio@alba.test',
        followersCount: 5,
        userPosts: [],
        logs: [],
      });
      expect(ineligibleReport.eligible).toBe(false);

      const block = computeViewBlockProgress(
        { unsettledValidViews: 1200, totalValidAdViews: 2200, settledBlocksCount: 1, totalOrganicViews: 500 },
        { creatorViewsBlockSize: 1000, creatorGrossUsdPerBlock: 2.0, platformCommissionPct: 20 }
      );
      expect(block.progressPct).toBe(100);
      expect(block.remainingViews).toBe(0);
      expect(block.blockCreatorNetUsd).toBe(1.6);

      expect(computeBlockSettlementBreakdown({ creatorGrossUsdPerBlock: 10, platformCommissionPct: 20 })).toEqual({
        grossUsd: 10,
        commissionUsd: 2,
        netCreatorUsd: 8,
      });
      expect(computeCommissionBreakdown(10, 99).commissionUsd).toBe(5); // clamped 50%

      const ledger: CreatorLedgerEntry[] = [
        {
          id: 'e1',
          userId: 'c1',
          kind: 'video_views',
          grossUsd: 30,
          platformCommissionPct: 20,
          commissionUsd: 6,
          netCreatorUsd: 24,
          sourceSummary: 'Bloque 1',
          createdByAdminEmail: 'admin@alba.test',
        },
        {
          id: 'e2',
          userId: 'c1',
          kind: 'refund',
          grossUsd: 5,
          platformCommissionPct: 20,
          commissionUsd: 1,
          netCreatorUsd: 4,
          sourceSummary: 'Reembolso',
          createdByAdminEmail: 'admin@alba.test',
        },
      ];
      const payouts: CreatorPayoutRequest[] = [
        {
          id: 'pay1',
          userId: 'c1',
          creatorName: 'Creador',
          creatorUsername: 'creador',
          requestedUsd: 10,
          payoutDestination: 'c@alba.test',
          status: 'paid',
          idempotencyKey: 'k1',
        },
        {
          id: 'pay2',
          userId: 'c1',
          creatorName: 'Creador',
          creatorUsername: 'creador',
          requestedUsd: 5,
          payoutDestination: 'c@alba.test',
          status: 'pending_review',
          idempotencyKey: 'k2',
        },
      ];
      const wallet = computeCreatorWalletSummary({
        ledgerEntries: ledger,
        payoutRequests: payouts,
        stats: { unsettledValidViews: 500 },
        eligible: true,
      });
      expect(wallet.totalNetUsd).toBe(20);
      expect(wallet.adjustmentsDebitUsd).toBe(4);
      expect(wallet.paidOutUsd).toBe(10);
      expect(wallet.pendingPayoutUsd).toBe(5);
      expect(wallet.availableBalanceUsd).toBe(5);
      expect(wallet.canRequestPayout).toBe(false);
    });
  });

  describe('src/utils/disciplineEngine.ts', () => {
    it('resuelve especificaciones, rangos de nivel, estado de desbloqueo y rutinas iniciales para las 15 disciplinas', () => {
      expect(DISCIPLINE_SPECS).toHaveLength(15);
      expect(getDisciplineSpec(undefined, 'strength').id).toBe('strength');
      expect(getDisciplineSpec(undefined, 'unknown_focus' as never).id).toBe('fullbody');

      expect(getEffectiveLevelRank('beginner')).toBe(1);
      expect(getEffectiveLevelRank('intermediate')).toBe(2);
      expect(getEffectiveLevelRank('advanced')).toBe(3);

      expect(
        getDisciplineUnlockStatus('hypertrophy', {
          sessionsCount: 0,
          streakDays: 0,
          level: 'beginner',
          effectiveTier: 'promedio',
        }).progressText
      ).toContain('Disponible');

      expect(
        getDisciplineUnlockStatus('hiit', {
          sessionsCount: 0,
          streakDays: 0,
          level: 'beginner',
          effectiveTier: 'pro',
        }).unlockedByMembership
      ).toBe(true);

      const allIds: RoutineDiscipline[] = DISCIPLINE_SPECS.map((d) => d.id);
      for (const id of allIds) {
        const beginnerRt = buildDisciplineStarterRoutine('u1', id, 'beginner');
        const advRt = buildDisciplineStarterRoutine('u1', id, 'advanced');
        expect(beginnerRt.discipline).toBe(id);
        expect(beginnerRt.exercises.length).toBeGreaterThanOrEqual(1);
        expect(advRt.exercises.length).toBeGreaterThanOrEqual(1);
      }
    });

    it('recomienda disciplinas por objetivo aplicando bonus de novedad y nivel avanzado', () => {
      const goals: FitnessGoal[] = ['hypertrophy', 'strength', 'fat_loss', 'endurance'];
      for (const goal of goals) {
        const recs = recommendSportsAndDisciplines(
          {
            uid: 'u1',
            displayName: 'Atleta',
            goal,
            level: 'advanced',
            weeklyTargetDays: 5,
            inactivityThresholdDays: 3,
            notificationsEnabled: true,
            reminderHour: '08:00',
            lastAttendanceDate: '',
          },
          [],
          [
            {
              id: 'r1',
              userId: 'u1',
              title: 'Actual',
              focus: 'hypertrophy',
              discipline: 'hypertrophy',
              scheduledDays: ['lun'],
              estimatedMinutes: 50,
              exercises: [],
              assignedByCoach: false,
            },
          ],
          'elite',
          false
        );
        expect(recs).toHaveLength(4);
        expect(recs[0].matchScore).toBeGreaterThanOrEqual(recs[1].matchScore);
      }
    });
  });
});
