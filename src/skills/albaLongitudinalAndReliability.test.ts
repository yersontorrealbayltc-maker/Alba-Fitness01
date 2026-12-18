import { describe, expect, it } from 'vitest';
import {
  computeAdaptiveDeloadPlan,
  evaluateMuscleVolumeRP,
  evaluateWeeklyRoutineVolumeRP,
  orchestrateAlbaSkills,
  ORCHESTRATOR_ENGINE_VERSION,
  type RpExperienceLevel,
  type RpIndividualResponseSignal,
} from '../../shared/skills/index';
import {
  estimatePortionFromGeometryAndDensity,
  sumDeterministicMealNutrition,
  type FoodPreparationState,
  type VisualCalibrationReference,
} from '../../shared/portionEstimationEngine';
import { validateAndNormalizeFoodScannerPayload } from '../../server/foodScanner/foodScannerCore';
import { buildSkillExecutionContextFromCoachInput } from '../../server/gemini/intelligenceChatService';
import { estimateGeminiUsageCostUsd } from '../../server/gemini/typesAndConfig';

describe('Watchpoints A, B, C — RP 50% Fallback Clarity, Scoped Cache & Contextual Conflict Policy', () => {
  it('A) clarifies that RP 50% fallback applies only to scheduled deload working sets and never auto-triggers deload on missing data', () => {
    const plan = computeAdaptiveDeloadPlan(undefined);
    expect(plan.multiplier).toBe(0.5);
    expect(plan.deloadReferenceBasis).toBe('scheduled_deload_week_working_sets');
    expect(plan.autoDeloadOnMissingData).toBe(false);
    expect(plan.fallbackUsed).toBe(true);
    expect(plan.rationaleEs).toMatch(/NO se activa una descarga automática/i);

    const evalMissing = evaluateMuscleVolumeRP('pecho', 14, 'intermediate');
    expect(evalMissing.sampleConfidence).toBe('insufficient_data');
    expect(evalMissing.deloadSuggested).toBe(false);
    expect(evalMissing.deloadTargetSets).toBe(7);
    expect(evalMissing.deloadBasisEs).toContain('14 → 7 series/sem');
    expect(evalMissing.deloadBasisEs).toMatch(/nunca dispara descarga automática/i);

    // Even with 0 observed sessions and a noisy single low recovery flag, missing history does NOT force deload
    const evalZeroHistory = evaluateMuscleVolumeRP('pecho', 14, 'intermediate', {
      observedSessionsCount: 0,
      recoveryScore1To5: 1,
    });
    expect(evalZeroHistory.deloadSuggested).toBe(false);
  });

  it('B) scopes orchestrator cache by engineVersion + userScopeHash + contextFingerprint and invalidates immediately after edits', () => {
    const baseCtx = {
      level: 'intermediate',
      goal: 'hypertrophy',
      weightKg: 78,
      weeklyTargetDays: 4,
      routines: [
        { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 6 }] },
      ],
      nutrition: {
        actualCalories: 2600,
        proteinGrams: 155,
        carbsGrams: 320,
        fatGrams: 75,
      },
    };

    const user1 = orchestrateAlbaSkills({
      query: 'Evalua mi volumen RP y analiza mis macros',
      userScopeKey: 'uid-alice-001',
      context: baseCtx,
    });
    const user2 = orchestrateAlbaSkills({
      query: 'Evalua mi volumen RP y analiza mis macros',
      userScopeKey: 'uid-bob-002',
      context: baseCtx,
    });

    expect(user1.cacheScope.isolatedPerRequest).toBe(true);
    expect(user1.cacheScope.engineVersion).toBe(ORCHESTRATOR_ENGINE_VERSION);
    expect(user1.cacheScope.userScopeHash).not.toBe(user2.cacheScope.userScopeHash);
    expect(user1.cacheScope.userScopeHash).not.toContain('alice');
    expect(user2.cacheScope.userScopeHash).not.toContain('bob');

    // Editing a single routine set changes contextFingerprint immediately
    const editedRoutine = orchestrateAlbaSkills({
      query: 'Evalua mi volumen RP y analiza mis macros',
      userScopeKey: 'uid-alice-001',
      context: {
        ...baseCtx,
        routines: [
          { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 7 }] },
        ],
      },
    });
    expect(editedRoutine.cacheScope.contextFingerprint).not.toBe(
      user1.cacheScope.contextFingerprint
    );
    expect(editedRoutine.computedResults.rpVolume?.[0]?.weeklySets).toBe(14);
    expect(user1.computedResults.rpVolume?.[0]?.weeklySets).toBe(12);

    // Editing meal calories/macros changes contextFingerprint immediately
    const editedMeal = orchestrateAlbaSkills({
      query: 'Evalua mi volumen RP y analiza mis macros',
      userScopeKey: 'uid-alice-001',
      context: {
        ...baseCtx,
        nutrition: {
          ...baseCtx.nutrition,
          proteinGrams: 175,
          actualCalories: 2680,
        },
      },
    });
    expect(editedMeal.cacheScope.contextFingerprint).not.toBe(user1.cacheScope.contextFingerprint);
    expect(editedMeal.computedResults.nutritionAnalysis?.proteinPerKg).toBeGreaterThan(
      user1.computedResults.nutritionAnalysis!.proteinPerKg
    );
  });

  it('C) applies contextual deload nutrition policy (gentle -8% deficit when recovered vs 0% maintenance when fatigued/injured)', () => {
    // Well-recovered fat-loss user on a scheduled deload -> preserves gentle -8% deficit with high protein
    const freshDeload = orchestrateAlbaSkills({
      query: 'Mi protocolo fitness-nutrition y evaluacion de readiness para semana de descarga en definicion',
      userScopeKey: 'uid-fresh-cut',
      context: {
        level: 'intermediate',
        goal: 'fat_loss',
        weightKg: 80,
        weeklyTargetDays: 4,
        actualSessionsLast7Days: 4,
        sleepHoursAvg: 7.8,
        fatigueLevel1To10: 3,
        maintenanceCalories: 2600,
        isDeloadWeek: true,
        rpResponseSignal: {
          observedSessionsCount: 4,
          recoveryScore1To5: 5,
          performanceTrend: 'stable',
        },
      },
    });
    expect(freshDeload.computedResults.fitnessNutritionProtocol?.deloadPolicyApplied).toBe(
      'gentle_deficit'
    );
    expect(freshDeload.computedResults.fitnessNutritionProtocol?.calorieAdjustmentPct).toBe(-8);
    expect(freshDeload.computedResults.fitnessNutritionProtocol?.proteinGrams).toBe(176); // 80 * 2.2
    expect(
      freshDeload.resolvedConflicts.some((c) => c.id === 'rp_deload_gentle_deficit_preserved')
    ).toBe(true);

    // Fatigued & injured fat-loss user -> switches to 0% maintenance to protect recovery
    const fatiguedDeload = orchestrateAlbaSkills({
      query: 'Mi protocolo fitness-nutrition y volumen RP en definicion',
      userScopeKey: 'uid-fatigued-cut',
      context: {
        level: 'intermediate',
        goal: 'fat_loss',
        weightKg: 80,
        weeklyTargetDays: 4,
        maintenanceCalories: 2600,
        routines: [
          { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 9 }] },
        ],
        rpResponseSignal: {
          observedSessionsCount: 3,
          consecutiveLowRecoverySessions: 3,
          recoveryScore1To5: 2,
          performanceTrend: 'declining',
          jointStress1To10: 8,
        },
      },
    });
    expect(fatiguedDeload.computedResults.fitnessNutritionProtocol?.deloadPolicyApplied).toBe(
      'maintenance'
    );
    expect(fatiguedDeload.computedResults.fitnessNutritionProtocol?.calorieAdjustmentPct).toBe(0);
    expect(
      fatiguedDeload.resolvedConflicts.some((c) => c.id === 'rp_deload_vs_caloric_deficit')
    ).toBe(true);
  });
});

describe('Validación Longitudinal — Simulación de 12 Semanas (Principiante, Intermedio y Avanzado)', () => {
  interface ArchetypeProfile {
    label: string;
    level: RpExperienceLevel;
    startingSets: number;
    observedMev?: number;
    observedMrv?: number;
  }

  const ARCHETYPES: ArchetypeProfile[] = [
    { label: 'Principiante', level: 'beginner', startingSets: 8 },
    { label: 'Intermedio', level: 'intermediate', startingSets: 12 },
    { label: 'Avanzado', level: 'advanced', startingSets: 15, observedMev: 10, observedMrv: 24 },
  ];

  it('maintains physiological landmark stability, avoids overfitting to isolated bad weeks, and triggers timely deloads over 12 weeks', () => {
    for (const profile of ARCHETYPES) {
      let currentSets = profile.startingSets;
      let deloadsTriggered = 0;
      let prematureDeloadsOnSingleBadWeek = 0;

      for (let week = 1; week <= 12; week += 1) {
        const isIsolatedBadWeek = week === 3 || week === 8;
        const isAccumulatedPeakFatigueWeek = week === 5 || week === 10;

        let signal: RpIndividualResponseSignal;
        if (week === 1) {
          // Week 1: no personal history yet
          signal = { observedSessionsCount: 0 };
        } else if (isIsolatedBadWeek) {
          // Single isolated poor sleep / bad session -> must NOT cause drastic cut or premature deload
          signal = {
            observedSessionsCount: 1,
            recoveryScore1To5: 1,
            performanceTrend: 'declining',
            observedPersonalMev: profile.observedMev,
            observedPersonalMrv: profile.observedMrv,
          };
        } else if (isAccumulatedPeakFatigueWeek) {
          // Multi-session accumulated fatigue at end of block -> should trigger deload
          signal = {
            observedSessionsCount: 4,
            consecutiveLowRecoverySessions: 3,
            recoveryScore1To5: 2,
            performanceTrend: 'declining',
            averageRir: 0.5,
            jointStress1To10: 7,
            observedPersonalMev: profile.observedMev,
            observedPersonalMrv: profile.observedMrv,
          };
        } else {
          // Normal productive accumulation week
          signal = {
            observedSessionsCount: 3,
            recoveryScore1To5: 4,
            performanceTrend: 'improving',
            averageRir: 2,
            weeklyFrequency: 2,
            observedPersonalMev: profile.observedMev,
            observedPersonalMrv: profile.observedMrv,
          };
        }

        const evaluation = evaluateMuscleVolumeRP('pecho', currentSets, profile.level, signal);

        // Physiological landmark invariants must ALWAYS hold across all 12 weeks
        expect(evaluation.landmarks.mv).toBeGreaterThanOrEqual(0);
        expect(evaluation.landmarks.mev).toBeGreaterThanOrEqual(evaluation.landmarks.mv);
        expect(evaluation.landmarks.mavMin).toBeGreaterThan(evaluation.landmarks.mev);
        expect(evaluation.landmarks.mavMax).toBeGreaterThan(evaluation.landmarks.mavMin);
        expect(evaluation.landmarks.mrv).toBeGreaterThan(evaluation.landmarks.mavMax);
        expect(evaluation.landmarks.mrv).toBeLessThanOrEqual(34);

        if (isIsolatedBadWeek && currentSets <= evaluation.landmarks.mrv && evaluation.deloadSuggested) {
          prematureDeloadsOnSingleBadWeek += 1;
        }

        if (evaluation.deloadSuggested) {
          deloadsTriggered += 1;
          // After a deload week, resume next block near MEV
          currentSets = Math.max(evaluation.landmarks.mev, profile.startingSets);
        } else {
          // Follow engine's recommended set progression, bounded by MAV/MRV
          currentSets = Math.max(
            evaluation.landmarks.mev,
            Math.min(evaluation.landmarks.mrv, currentSets + evaluation.recommendedSetDelta)
          );
        }
      }

      expect(prematureDeloadsOnSingleBadWeek).toBe(0);
      expect(deloadsTriggered).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('Food Scanner vs. Báscula Real — Medición de Error (MAE/MAPE) y Cobertura de Rango Plausible', () => {
  interface KitchenScaleSample {
    label: string;
    foodName: string;
    preparationState: FoodPreparationState;
    actualScaleGrams: number;
    kcalPer100g: number;
    modelEstimatedGrams: number;
    estimatedAreaPct?: number;
    estimatedHeightCm?: number;
    isMixedDish?: boolean;
    calibration: VisualCalibrationReference | null;
  }

  const SCALE_BENCHMARK_SAMPLES: KitchenScaleSample[] = [
    {
      label: 'Pechuga a la plancha (plato 26cm + 2ª foto)',
      foodName: 'Pechuga de pollo a la plancha',
      preparationState: 'a_la_plancha',
      actualScaleGrams: 165,
      kcalPer100g: 165,
      modelEstimatedGrams: 175,
      estimatedAreaPct: 26,
      estimatedHeightCm: 2.2,
      calibration: { kind: 'plate', platePreset: 'mediano', plateDiameterCm: 26, hasSecondAnglePhoto: true },
    },
    {
      label: 'Arroz blanco cocido (plato 26cm + 2ª foto)',
      foodName: 'Arroz blanco cocido',
      preparationState: 'cocido',
      actualScaleGrams: 180,
      kcalPer100g: 130,
      modelEstimatedGrams: 170,
      estimatedAreaPct: 30,
      estimatedHeightCm: 2.6,
      calibration: { kind: 'plate', platePreset: 'mediano', plateDiameterCm: 26, hasSecondAnglePhoto: true },
    },
    {
      label: 'Salmón horneado (plato 26cm, 1 foto)',
      foodName: 'Salmón horneado',
      preparationState: 'horneado',
      actualScaleGrams: 140,
      kcalPer100g: 206,
      modelEstimatedGrams: 155,
      estimatedAreaPct: 22,
      calibration: { kind: 'plate', platePreset: 'mediano', plateDiameterCm: 26 },
    },
    {
      label: 'Avena cocida (tarjeta referencia en mismo plano)',
      foodName: 'Avena cocida',
      preparationState: 'cocido',
      actualScaleGrams: 220,
      kcalPer100g: 71,
      modelEstimatedGrams: 205,
      calibration: { kind: 'card', samePlaneConfirmed: true, hasSecondAnglePhoto: false },
    },
    {
      label: 'Huevo frito (referencia de mano)',
      foodName: 'Huevo frito',
      preparationState: 'frito',
      actualScaleGrams: 60,
      kcalPer100g: 196,
      modelEstimatedGrams: 55,
      calibration: { kind: 'hand', handPreset: 'mediana', handSpanCm: 18.5 },
    },
    {
      label: 'Guiso de lentejas (plato mezclado)',
      foodName: 'Guiso de lentejas',
      preparationState: 'cocido',
      actualScaleGrams: 320,
      kcalPer100g: 116,
      modelEstimatedGrams: 290,
      isMixedDish: true,
      calibration: { kind: 'plate', platePreset: 'mediano', plateDiameterCm: 26 },
    },
    {
      label: 'Pechuga sin referencia de escala',
      foodName: 'Pechuga de pollo a la plancha',
      preparationState: 'a_la_plancha',
      actualScaleGrams: 150,
      kcalPer100g: 165,
      modelEstimatedGrams: 175,
      calibration: null,
    },
  ];

  it('measures gram & calorie MAE/MAPE against kitchen scale ground truth and covers 100% of weighed samples inside plausibleRangeG', () => {
    let totalAbsErrorG = 0;
    let totalAbsPctError = 0;
    let totalAbsErrorKcal = 0;
    let coveredByPlausibleRange = 0;

    for (const sample of SCALE_BENCHMARK_SAMPLES) {
      const est = estimatePortionFromGeometryAndDensity({
        foodName: sample.foodName,
        preparationState: sample.preparationState,
        modelEstimatedGrams: sample.modelEstimatedGrams,
        estimatedAreaPct: sample.estimatedAreaPct,
        estimatedHeightCm: sample.estimatedHeightCm,
        isMixedDish: sample.isMixedDish,
        calibration: sample.calibration,
      });

      expect(est.hasTrue3DReconstruction).toBe(false);

      const errG = Math.abs(est.estimatedGrams - sample.actualScaleGrams);
      const pctErr = (errG / sample.actualScaleGrams) * 100;
      const actualKcal = (sample.actualScaleGrams / 100) * sample.kcalPer100g;
      const estKcal = (est.estimatedGrams / 100) * sample.kcalPer100g;
      const errKcal = Math.abs(estKcal - actualKcal);

      totalAbsErrorG += errG;
      totalAbsPctError += pctErr;
      totalAbsErrorKcal += errKcal;

      if (
        sample.actualScaleGrams >= est.plausibleRangeG[0] &&
        sample.actualScaleGrams <= est.plausibleRangeG[1]
      ) {
        coveredByPlausibleRange += 1;
      }
    }

    const maeG = totalAbsErrorG / SCALE_BENCHMARK_SAMPLES.length;
    const mapePct = totalAbsPctError / SCALE_BENCHMARK_SAMPLES.length;
    const maeKcal = totalAbsErrorKcal / SCALE_BENCHMARK_SAMPLES.length;

    expect(coveredByPlausibleRange).toBe(SCALE_BENCHMARK_SAMPLES.length);
    expect(maeG).toBeLessThan(35);
    expect(mapePct).toBeLessThan(20);
    expect(maeKcal).toBeLessThan(55);

    // Also verify two separate rice portions summed vs real combined scale weight (110g + 95g = 205g)
    const twoRice = validateAndNormalizeFoodScannerPayload(
      JSON.stringify({
        dishTitle: 'Dos porciones de arroz',
        notes: 'Arroz en ambos lados',
        items: [
          {
            name: 'Arroz blanco cocido',
            searchQuery: 'arroz blanco cocido',
            estimatedGrams: 112,
            confidence: 'alta',
            preparationState: 'cocido',
            spatialBox: [120, 80, 420, 410],
            spatialRegion: 'izquierda',
            caloriesKcal: 146,
            proteinG: 3,
            carbsG: 31.6,
            fatG: 0.3,
          },
          {
            name: 'Arroz blanco cocido',
            searchQuery: 'arroz blanco cocido',
            estimatedGrams: 94,
            confidence: 'alta',
            preparationState: 'cocido',
            spatialBox: [130, 560, 430, 890],
            spatialRegion: 'derecha',
            caloriesKcal: 122,
            proteinG: 2.5,
            carbsG: 26.5,
            fatG: 0.3,
          },
        ],
      })
    );
    expect(twoRice.items).toHaveLength(2);
    const totalEstimatedRiceG = twoRice.items.reduce((acc, it) => acc + it.estimatedGrams, 0);
    expect(Math.abs(totalEstimatedRiceG - 205)).toBeLessThanOrEqual(10);
  });
});

describe('Conversaciones Multi-Turno, Rendimiento, Coste, Concurrencia y Observabilidad sin PII', () => {
  it('maintains coherent state across a 5-turn Alba Intelligence conversation (missing data -> baseline -> edit -> isolated dip -> chronic fatigue)', () => {
    const uid = 'uid-multiturn-marcos';
    const seenFingerprints = new Set<string>();

    // Turn 1: Missing weight & routines -> honest missing_inputs
    const t1 = orchestrateAlbaSkills({
      query: 'Analiza mis macros con nutrition-analyzer y volumen RP',
      userScopeKey: uid,
      context: { level: 'intermediate', goal: 'fat_loss', weightKg: null },
    });
    seenFingerprints.add(t1.cacheScope.contextFingerprint);
    expect(t1.executions.find((e) => e.skillId === 'nutrition-analyzer')?.status).toBe('missing_inputs');
    expect(t1.executions.find((e) => e.skillId === 'rp-training')?.missingInputs.length).toBeGreaterThan(0);

    // Turn 2: User provides weight, routine, and meal logs
    const mealT2 = sumDeterministicMealNutrition([
      {
        grams: 180,
        per100gReference: {
          caloriesKcal: 165,
          proteinG: 31,
          carbsG: 0,
          fatG: 3.6,
          saturatedFatG: 1,
          fiberG: 0,
          sodiumMg: 74,
          sugarsG: 0,
        },
      },
    ]);
    const t2Ctx = buildSkillExecutionContextFromCoachInput({
      displayName: 'Marcos',
      goalLabel: 'Definición',
      attendanceCount: 14,
      recentSessionDates: [new Date().toISOString().slice(0, 10)],
      weeklyTargetDays: 4,
      liftLogsCount: 16,
      topLifts: [],
      routinesCount: 1,
      routineNames: ['Torso'],
      bodyWeightsCount: 4,
      latestBodyWeightKg: 80,
      nutritionLogsCount: 7,
      avgDailyCaloriesKcal: 2100,
      structuredRoutines: [
        { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 6 }] },
      ],
      dailyMacrosSummary: {
        actualCalories: mealT2.caloriesKcal + 1800,
        proteinGrams: mealT2.proteinG + 110,
        carbsGrams: 220,
        fatGrams: 60,
      },
    });
    const t2 = orchestrateAlbaSkills({
      query: 'Analiza mis macros con nutrition-analyzer y volumen RP',
      userScopeKey: uid,
      context: t2Ctx,
    });
    seenFingerprints.add(t2.cacheScope.contextFingerprint);
    expect(t2.computedResults.rpVolume?.[0]?.weeklySets).toBe(12);
    expect(t2.computedResults.nutritionAnalysis?.isMacroMathPlausible).toBe(true);

    // Turn 3: User edits routine sets 6 -> 8 (16 weekly sets) -> fingerprint updates & reflects 16 sets
    const t3 = orchestrateAlbaSkills({
      query: 'Revisar volumen RP tras subir series de pecho',
      userScopeKey: uid,
      context: {
        ...t2Ctx,
        routines: [
          { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 8 }] },
        ],
      },
    });
    seenFingerprints.add(t3.cacheScope.contextFingerprint);
    expect(t3.computedResults.rpVolume?.[0]?.weeklySets).toBe(16);

    // Turn 4: User reports 1 isolated bad night -> single_session_caution, NO premature deload
    const t4 = orchestrateAlbaSkills({
      query: 'Dormi mal hoy y falle en una serie, revisa mi volumen RP',
      userScopeKey: uid,
      context: {
        ...t2Ctx,
        routines: [
          { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 8 }] },
        ],
        rpResponseSignal: {
          observedSessionsCount: 1,
          recoveryScore1To5: 1,
          performanceTrend: 'declining',
        },
      },
    });
    seenFingerprints.add(t4.cacheScope.contextFingerprint);
    expect(t4.computedResults.rpVolume?.[0]?.sampleConfidence).toBe('single_session_caution');
    expect(t4.computedResults.rpVolume?.[0]?.deloadSuggested).toBe(false);

    // Turn 5: 3 consecutive exhausted sessions + joint pain while asking for extreme cut -> deload + maintenance sync
    const t5 = orchestrateAlbaSkills({
      query: 'Llevo 3 sesiones agotado con dolor de hombro, ajusta volumen RP y fitness-nutrition en definicion',
      userScopeKey: uid,
      context: {
        ...t2Ctx,
        routines: [
          { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 8 }] },
        ],
        rpResponseSignal: {
          observedSessionsCount: 3,
          consecutiveLowRecoverySessions: 3,
          recoveryScore1To5: 2,
          performanceTrend: 'declining',
          jointStress1To10: 8,
        },
      },
    });
    seenFingerprints.add(t5.cacheScope.contextFingerprint);
    expect(t5.computedResults.rpVolume?.[0]?.deloadSuggested).toBe(true);
    expect(t5.computedResults.fitnessNutritionProtocol?.calorieAdjustmentPct).toBe(0);
    expect(t5.resolvedConflicts.some((c) => c.id === 'rp_deload_vs_caloric_deficit')).toBe(true);

    // Every single turn with changed state produced a distinct contextFingerprint
    expect(seenFingerprints.size).toBe(5);
  });

  it('verifies latency p95, per-query token cost, 20-user concurrent isolation, and strict PII stripping in observabilityTrace', async () => {
    const users = Array.from({ length: 20 }, (_, idx) => ({
      uid: `uid-concurrent-${idx}-secret@alba.test`,
      name: `UsuarioPrivado${idx}`,
      weightKg: 55 + idx * 2,
      setsPerSession: 4 + (idx % 6),
      fatigued: idx % 2 === 0,
    }));

    const results = await Promise.all(
      users.map((u) =>
        Promise.resolve().then(() =>
          orchestrateAlbaSkills({
            query: 'Evalua mi volumen RP, readiness y protocolo fitness-nutrition de definicion',
            userScopeKey: u.uid,
            context: {
              level: u.fatigued ? 'intermediate' : 'advanced',
              goal: 'fat_loss',
              weightKg: u.weightKg,
              weeklyTargetDays: 4,
              actualSessionsLast7Days: u.fatigued ? 2 : 4,
              injuryOrPainNotes: u.fatigued ? 'Tendinitis privada de manguito rotador' : undefined,
              routines: [
                {
                  scheduledDays: ['Lunes', 'Jueves'],
                  exercises: [{ muscleGroup: 'Pecho', sets: u.setsPerSession }],
                },
              ],
              rpResponseSignal: u.fatigued
                ? {
                    observedSessionsCount: 3,
                    consecutiveLowRecoverySessions: 3,
                    recoveryScore1To5: 2,
                    performanceTrend: 'declining',
                    jointStress1To10: 8,
                  }
                : {
                    observedSessionsCount: 4,
                    recoveryScore1To5: 5,
                    performanceTrend: 'improving',
                  },
            },
          })
        )
      )
    );

    const uniqueUserHashes = new Set(results.map((r) => r.cacheScope.userScopeHash));
    expect(uniqueUserHashes.size).toBe(20);

    const sortedLatencies = results.map((r) => r.executionMetrics.elapsedMs).sort((a, b) => a - b);
    const p95Ms = sortedLatencies[Math.floor(sortedLatencies.length * 0.95)];
    expect(p95Ms).toBeLessThan(15);

    // Estimate Gemini cost overhead added by skillPromptGuidance tokens (strictly tiny fraction of a cent)
    const maxSkillTokens = Math.max(
      ...results.map((r) => r.observabilityTrace.metrics.estimatedSkillPromptTokens)
    );
    const skillPromptCost = estimateGeminiUsageCostUsd({
      promptTokenCount: maxSkillTokens,
      candidatesTokenCount: 350,
    });
    expect(maxSkillTokens).toBeLessThan(650);
    expect(skillPromptCost.estimatedCostUsd).toBeLessThan(0.001);

    // Strictly verify ZERO PII leakage in observabilityTrace across all 20 users
    for (let i = 0; i < results.length; i += 1) {
      const trace = results[i].observabilityTrace;
      expect(trace.piiStripped).toBe(true);
      expect(trace.engineVersion).toBe(ORCHESTRATOR_ENGINE_VERSION);
      const serialized = JSON.stringify(trace);
      expect(serialized).not.toContain(users[i].uid);
      expect(serialized).not.toContain(users[i].name);
      expect(serialized).not.toContain('@alba.test');
      expect(serialized).not.toContain('Tendinitis privada');
    }

    // Confirm evaluateWeeklyRoutineVolumeRP never cross-contaminates across profiles
    expect(results[0].computedResults.rpVolume?.[0]?.weeklySets).toBe(8);
    expect(results[5].computedResults.rpVolume?.[0]?.weeklySets).toBe(18);
  });
});
