import { describe, expect, it } from 'vitest';
import type {
  AttendanceLog,
  DailyCheckInLog,
  HydrationLog,
  LiftLog,
  NutritionLog,
  UserProfile,
  WeightLog,
} from '../types';
import {
  calculateCurrentStreak,
  calculateLongestStreak,
  isDateInVacationRange,
} from './fitnessUtils';
import {
  classifyWeeklyVolumeZone,
  computeCalisthenicsSkillProgress,
  computeFilteredExerciseProgress,
  computeKeyMicronutrientsSummary,
  computeSmoothedWeightAndGoal,
  computeWeeklyMuscleZoneMap,
  computeWeeklyProgressDigest,
  computeWeeklyTrainingLoad,
  computeWellnessPerformanceSeries,
} from './progressAnalyticsEngine';
import { inspectExternalHistoryCsv } from '../types/futureIntegrations';
import { computeMonthlyReportSummary } from './monthlyPdfReport';

const BASE_PROFILE: UserProfile = {
  uid: 'u-progress-1',
  displayName: 'Diego Salas',
  goal: 'fat_loss',
  level: 'intermediate',
  weeklyTargetDays: 4,
  heightCm: 178,
  age: 29,
  sex: 'male',
  lastAttendanceDate: '2026-12-10',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '08:00',
};

describe('progressAnalyticsEngine — analítica real para Progreso', () => {
  it('calcula 1RM estimado automático (Epley), filtros de fechas y delta porcentual por ejercicio', () => {
    const liftLogs: LiftLog[] = [
      {
        id: 'l1',
        userId: 'u1',
        exerciseName: 'Press banca',
        muscleGroup: 'Pecho',
        weightKg: 80,
        sets: 3,
        reps: 5,
        dateKey: '2026-10-15',
      },
      {
        id: 'l2',
        userId: 'u1',
        exerciseName: 'Press banca',
        muscleGroup: 'Pecho',
        weightKg: 85,
        sets: 3,
        reps: 5,
        dateKey: '2026-11-25',
      },
      {
        id: 'l3',
        userId: 'u1',
        exerciseName: 'Press banca',
        muscleGroup: 'Pecho',
        weightKg: 90,
        sets: 3,
        reps: 5,
        dateKey: '2026-12-10',
      },
    ];

    const full3m = computeFilteredExerciseProgress({
      exerciseName: 'Press banca',
      liftLogs,
      metric: 'estimated1RmKg',
      rangePreset: '3m',
      referenceTodayKey: '2026-12-12',
    });

    expect(full3m.points).toHaveLength(3);
    // 80 * (1 + 5/30) = 93.3, 90 * (1 + 5/30) = 105.0
    expect(full3m.startPoint?.estimated1RmKg).toBe(93.3);
    expect(full3m.endPoint?.estimated1RmKg).toBe(105);
    expect(full3m.bestEstimated1RmKg).toBe(105);
    expect(full3m.deltaPct).toBeCloseTo(12.5, 1);

    const last4w = computeFilteredExerciseProgress({
      exerciseName: 'Press banca',
      liftLogs,
      metric: 'maxWeightKg',
      rangePreset: '4w',
      referenceTodayKey: '2026-12-12',
    });
    expect(last4w.points).toHaveLength(2);
    expect(last4w.startPoint?.maxWeightKg).toBe(85);
    expect(last4w.endPoint?.maxWeightKg).toBe(90);

    const customRange = computeFilteredExerciseProgress({
      exerciseName: 'Press banca',
      liftLogs,
      metric: 'totalVolumeKg',
      rangePreset: 'custom',
      customStartKey: '2026-11-01',
      customEndKey: '2026-11-30',
      referenceTodayKey: '2026-12-12',
    });
    expect(customRange.points).toHaveLength(1);
    expect(customRange.points[0].totalVolumeKg).toBe(85 * 5 * 3);
    expect(customRange.deltaPct).toBeNull();
  });

  it('soporta dominadas lastradas, asistidas y peso corporal en el cálculo de 1RM', () => {
    const lifts: LiftLog[] = [
      {
        id: 'w1',
        userId: 'u1',
        exerciseName: 'Dominadas',
        muscleGroup: 'Espalda',
        loadType: 'weighted_bodyweight',
        weightKg: 10,
        addedLoadKg: 10,
        sets: 3,
        reps: 6,
        dateKey: '2026-12-10',
      },
      {
        id: 'w2',
        userId: 'u1',
        exerciseName: 'Dominadas asistidas',
        muscleGroup: 'Espalda',
        loadType: 'assisted_bodyweight',
        weightKg: 15,
        assistanceKg: 15,
        sets: 3,
        reps: 8,
        dateKey: '2026-12-10',
      },
      {
        id: 'w3',
        userId: 'u1',
        exerciseName: 'Flexiones',
        muscleGroup: 'Pecho',
        loadType: 'bodyweight',
        weightKg: 0,
        sets: 3,
        reps: 15,
        dateKey: '2026-12-10',
      },
    ];

    const weighted = computeFilteredExerciseProgress({
      exerciseName: 'Dominadas',
      liftLogs: lifts,
      metric: 'maxWeightKg',
      rangePreset: 'all',
      bodyweightKg: 75,
      referenceTodayKey: '2026-12-12',
    });
    expect(weighted.points[0].maxWeightKg).toBe(85);

    const assisted = computeFilteredExerciseProgress({
      exerciseName: 'Dominadas asistidas',
      liftLogs: lifts,
      metric: 'maxWeightKg',
      rangePreset: 'all',
      bodyweightKg: 75,
      referenceTodayKey: '2026-12-12',
    });
    expect(assisted.points[0].maxWeightKg).toBe(60);

    const bw = computeFilteredExerciseProgress({
      exerciseName: 'Flexiones',
      liftLogs: lifts,
      metric: 'maxReps',
      rangePreset: 'all',
      bodyweightKg: 75,
      referenceTodayKey: '2026-12-12',
    });
    expect(bw.points[0].maxReps).toBe(15);
  });

  it('clasifica volumen semanal por músculo en zonas baja, óptima, alta y sin estímulo para MuscleMapSvg', () => {
    expect(classifyWeeklyVolumeZone(0)).toBe('sin_estimulo');
    expect(classifyWeeklyVolumeZone(4)).toBe('baja');
    expect(classifyWeeklyVolumeZone(10)).toBe('optima');
    expect(classifyWeeklyVolumeZone(22)).toBe('alta');

    const lifts: LiftLog[] = [
      {
        id: 'm1',
        userId: 'u1',
        exerciseName: 'Press banca plano',
        muscleGroup: 'Pecho',
        weightKg: 80,
        sets: 12,
        reps: 8,
        dateKey: '2026-12-10',
      },
      {
        id: 'm2',
        userId: 'u1',
        exerciseName: 'Sentadilla trasera',
        muscleGroup: 'Piernas',
        weightKg: 110,
        sets: 20,
        reps: 6,
        dateKey: '2026-12-11',
      },
      {
        id: 'm3',
        userId: 'u1',
        exerciseName: 'Elevación de gemelos',
        muscleGroup: 'Piernas',
        weightKg: 50,
        sets: 4,
        reps: 15,
        dateKey: '2026-12-11',
      },
    ];

    const map7 = computeWeeklyMuscleZoneMap(lifts, 7, '2026-12-12');
    expect(map7.hasData).toBe(true);
    expect(map7.regionById.pecho.zone).toBe('optima');
    expect(map7.regionById.pecho.weeklyEffectiveSets).toBe(12);
    expect(map7.regionById.cuadriceps.zone).toBe('alta');
    expect(map7.regionById.gemelos.zone).toBe('baja');
    expect(map7.regionById.dorsal.zone).toBe('sin_estimulo');
    expect(map7.muscleColors.pecho).toBe('#10B981');
    expect(map7.muscleColors.cuadriceps).toBe('#F04E23');
    expect(map7.muscleColors.gemelos).toBe('#38BDF8');
    expect(map7.muscleColors.dorsal).toBeUndefined();

    const map14 = computeWeeklyMuscleZoneMap(lifts, 14, '2026-12-12');
    expect(map14.regionById.pecho.weeklyEffectiveSets).toBe(6);
  });

  it('detecta etapas y evolución en habilidades de calistenia', () => {
    const lifts: LiftLog[] = [
      {
        id: 'c1',
        userId: 'u1',
        exerciseName: 'Tuck Planche',
        muscleGroup: 'Hombros',
        weightKg: 0,
        sets: 4,
        reps: 1,
        durationSeconds: 12,
        dateKey: '2026-12-01',
      },
      {
        id: 'c2',
        userId: 'u1',
        exerciseName: 'Adv. Tuck Planche',
        muscleGroup: 'Hombros',
        weightKg: 0,
        sets: 4,
        reps: 1,
        durationSeconds: 16,
        dateKey: '2026-12-10',
      },
      {
        id: 'c3',
        userId: 'u1',
        exerciseName: 'Muscle-Up estricto',
        muscleGroup: 'Espalda',
        weightKg: 0,
        sets: 3,
        reps: 5,
        dateKey: '2026-12-11',
      },
    ];

    const skills = computeCalisthenicsSkillProgress(lifts);
    expect(skills.trackedCount).toBe(2);
    const planche = skills.skills.find((s) => s.id === 'planche')!;
    expect(planche.currentStageIndex).toBe(2);
    expect(planche.bestHoldSeconds).toBe(16);
    expect(planche.series).toHaveLength(2);

    const muscleUp = skills.skills.find((s) => s.id === 'muscle_up')!;
    expect(muscleUp.bestReps).toBe(5);

    const handstand = skills.skills.find((s) => s.id === 'handstand')!;
    expect(handstand.sessionsCount).toBe(0);
    expect(handstand.currentStageLabel).toBe('Sin registro');
  });

  it('calcula carga semanal (RPE × minutos) vs promedio reciente y contabiliza sesiones sin RPE', () => {
    const attendance: AttendanceLog[] = [
      {
        id: 'a1',
        userId: 'u1',
        dateKey: '2026-11-24',
        routineName: 'Empuje',
        durationMinutes: 60,
        feeling: 'optimo', // RPE 7 -> 420
      },
      {
        id: 'a2',
        userId: 'u1',
        dateKey: '2026-12-02',
        routineName: 'Tirón',
        durationMinutes: 50,
        feeling: 'optimo', // RPE 7 -> 350
      },
      {
        id: 'a3',
        userId: 'u1',
        dateKey: '2026-12-08',
        routineName: 'Pierna fuerte',
        durationMinutes: 70, // Uses liftLog RPE 9 -> 630
      },
      {
        id: 'a4',
        userId: 'u1',
        dateKey: '2026-12-10',
        routineName: 'Movilidad libre',
        durationMinutes: 30, // No RPE and no feeling -> unrated
      },
    ];
    const lifts: LiftLog[] = [
      {
        id: 'lr1',
        userId: 'u1',
        exerciseName: 'Sentadilla',
        muscleGroup: 'Piernas',
        weightKg: 100,
        sets: 4,
        reps: 5,
        rpe: 9,
        dateKey: '2026-12-08',
      },
    ];

    const load = computeWeeklyTrainingLoad(attendance, lifts, 6, '2026-12-12');
    expect(load.hasData).toBe(true);
    expect(load.currentWeekLoad).toBe(630);
    expect(load.averageLoad).toBe(385);
    expect(load.currentStatus).toBe('alta');
    expect(load.unratedSessionsCount).toBe(1);
    expect(load.deltaVsAveragePct).toBeGreaterThan(30);
  });

  it('cruza chequeo diario y sueño manual con rendimiento y muestra aviso honesto con < 3 días', () => {
    const checkInsFew: DailyCheckInLog[] = [
      {
        id: '2026-12-10',
        userId: 'u1',
        dateKey: '2026-12-10',
        energy: 4,
        sleepQuality: 4,
        sleepHours: 7.5,
        soreness: 2,
        stress: 2,
      },
    ];
    const attendance: AttendanceLog[] = [
      { id: '1', userId: 'u1', dateKey: '2026-12-08', routineName: 'Full', durationMinutes: 65, feeling: 'optimo' },
      { id: '2', userId: 'u1', dateKey: '2026-12-10', routineName: 'Full', durationMinutes: 60, feeling: 'optimo' },
      { id: '3', userId: 'u1', dateKey: '2026-12-11', routineName: 'Full', durationMinutes: 30, feeling: 'fatigado' },
    ];

    const fewRes = computeWellnessPerformanceSeries(checkInsFew, attendance, [], 14, '2026-12-12');
    expect(fewRes.pairedTrainingDays).toBe(1);
    expect(fewRes.insightText).toContain('al menos 3 días');

    const checkInsEnough: DailyCheckInLog[] = [
      { id: '2026-12-08', userId: 'u1', dateKey: '2026-12-08', energy: 5, sleepQuality: 5, sleepHours: 8, soreness: 1, stress: 1 },
      { id: '2026-12-10', userId: 'u1', dateKey: '2026-12-10', energy: 4, sleepQuality: 4, sleepHours: 7.5, soreness: 2, stress: 2 },
      { id: '2026-12-11', userId: 'u1', dateKey: '2026-12-11', energy: 2, sleepQuality: 2, sleepHours: 5, soreness: 4, stress: 4 },
    ];
    const fullRes = computeWellnessPerformanceSeries(checkInsEnough, attendance, [], 14, '2026-12-12');
    expect(fullRes.pairedTrainingDays).toBe(3);
    expect(fullRes.avgSleepHours).toBe(6.8);
    expect(fullRes.insightText).toContain('descansaste bien');
  });

  it('calcula curva de peso suavizado (EWMA) y fecha estimada realista para peso objetivo', () => {
    const weights: WeightLog[] = [
      { id: 'w1', userId: 'u1', dateKey: '2026-11-15', weightKg: 82.0 },
      { id: 'w2', userId: 'u1', dateKey: '2026-11-22', weightKg: 81.4 },
      { id: 'w3', userId: 'u1', dateKey: '2026-11-29', weightKg: 80.7 },
      { id: 'w4', userId: 'u1', dateKey: '2026-12-06', weightKg: 80.1 },
      { id: 'w5', userId: 'u1', dateKey: '2026-12-12', weightKg: 79.4 },
    ];

    const onTrack = computeSmoothedWeightAndGoal({
      weights,
      targetWeightKg: 75,
      profile: BASE_PROFILE,
      referenceTodayKey: '2026-12-12',
    });
    expect(onTrack.status).toBe('on_track');
    expect(onTrack.points).toHaveLength(5);
    expect(onTrack.latestSmoothedKg).toBeGreaterThan(79.4); // EWMA lags raw drop smoothly
    expect(onTrack.estimatedDateKey).toBeTruthy();
    expect(onTrack.weeksRemaining).toBeGreaterThan(0);
    expect(onTrack.progressPct).toBeGreaterThan(0);

    const offTrack = computeSmoothedWeightAndGoal({
      weights,
      targetWeightKg: 86,
      referenceTodayKey: '2026-12-12',
    });
    expect(offTrack.status).toBe('off_track');

    const reached = computeSmoothedWeightAndGoal({
      weights,
      targetWeightKg: onTrack.latestSmoothedKg!,
      referenceTodayKey: '2026-12-12',
    });
    expect(reached.status).toBe('goal_reached');
    expect(reached.progressPct).toBe(100);

    const noData = computeSmoothedWeightAndGoal({
      weights: [],
      targetWeightKg: 75,
      referenceTodayKey: '2026-12-12',
    });
    expect(noData.status).toBe('no_data');
  });

  it('protege la racha actual y más larga con Modo vacaciones sin inflar el conteo', () => {
    const today = new Date();
    const toKey = (offsetDays: number) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offsetDays, 12, 0, 0);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    // Trained 4 days ago, 3 days ago, and today; vacation covers 2 days ago and yesterday
    const logs: AttendanceLog[] = [
      { id: '1', userId: 'u1', dateKey: toKey(-4), routineName: 'A', durationMinutes: 45 },
      { id: '2', userId: 'u1', dateKey: toKey(-3), routineName: 'B', durationMinutes: 45 },
      { id: '3', userId: 'u1', dateKey: toKey(0), routineName: 'C', durationMinutes: 45 },
    ];

    const vacationRange = {
      enabled: true,
      startDateKey: toKey(-2),
      endDateKey: toKey(-1),
    };

    expect(isDateInVacationRange(toKey(-2), vacationRange)).toBe(true);
    expect(calculateCurrentStreak(logs)).toBe(1);
    expect(calculateCurrentStreak(logs, { vacationRange })).toBe(3);
    expect(calculateLongestStreak(logs, { vacationRange })).toBe(3);
  });

  it('muestra micronutrientes clave sin inventar ceros, valida CSV Strong/Hevy e incluye hidratación en reportes', () => {
    const nutrition: NutritionLog[] = [
      {
        id: 'n1',
        userId: 'u1',
        dateKey: '2026-12-12',
        mealSlot: 'almuerzo',
        dishTitle: 'Pollo con arroz',
        entryMethod: 'manual',
        items: [],
        totalCalories: 620,
        totalProteinG: 48,
        totalCarbsG: 65,
        totalFatG: 14,
        totalFiberG: 4,
        totalSodiumMg: 540,
        totalSugarsG: 3,
      },
    ];
    const micros = computeKeyMicronutrientsSummary(nutrition, '2026-12-12');
    const sodium = micros.find((m) => m.id === 'sodium_mg')!;
    const vitD = micros.find((m) => m.id === 'vitamin_d_mcg')!;
    expect(sodium.loggedValue).toBe(540);
    expect(sodium.status).toBe('measured');
    expect(vitD.loggedValue).toBeNull();
    expect(vitD.status).toBe('untracked');

    const hevyPreview = inspectExternalHistoryCsv(
      'title,start_time,end_time,exercise_title,weight_kg,reps\nPush,2026-12-01,2026-12-01,Bench Press,80,8\nPush,2026-12-01,2026-12-01,Overhead Press,50,10'
    );
    expect(hevyPreview.source).toBe('hevy_csv');
    expect(hevyPreview.parsedRowsCount).toBe(2);
    expect(hevyPreview.sampleRows.map((r) => r.exerciseName)).toContain('Bench Press');

    const hydration: HydrationLog[] = [
      { id: '2026-12-10', userId: 'u1', dateKey: '2026-12-10', waterMl: 2500, targetMl: 2600 },
      { id: '2026-12-11', userId: 'u1', dateKey: '2026-12-11', waterMl: 3000, targetMl: 2600 },
    ];
    const digest = computeWeeklyProgressDigest({
      attendanceLogs: [],
      liftLogs: [],
      hydrationLogs: hydration,
      checkIns: [],
      vacationActiveToday: true,
      referenceTodayKey: '2026-12-12',
    });
    expect(digest.vacationActiveToday).toBe(true);

    const monthly = computeMonthlyReportSummary({
      monthKey: '2026-12',
      userEmail: 'diego@alba.app',
      profile: BASE_PROFILE,
      tier: 'pro',
      isAdmin: false,
      logs: [],
      weights: [],
      routines: [],
      hydrationLogs: hydration,
      checkIns: [
        {
          id: '2026-12-10',
          userId: 'u1',
          dateKey: '2026-12-10',
          energy: 4,
          sleepQuality: 4,
          sleepHours: 7.5,
          soreness: 2,
          stress: 2,
        },
      ],
    });
    expect(monthly.avgHydrationMl).toBe(2750);
    expect(monthly.hydrationDaysCount).toBe(2);
    expect(monthly.avgSleepHours).toBe(7.5);
    expect(monthly.avgEnergy).toBe(4);
  });
});
