import { describe, expect, it } from 'vitest';
import {
  ALBA_SKILLS_REGISTRY,
  auditSkillsIntegration,
  buildRpMesocyclePlan,
  computeAdaptiveDeloadPlan,
  evaluateMuscleVolumeRP,
  evaluateWeeklyRoutineVolumeRP,
  findMatchingSkills,
  orchestrateAlbaSkills,
  type AlbaSkillId,
} from '../../shared/skills/index';
import {
  areFoodDetectionsSpatiallyDuplicate,
  computeNormalizedBoxIoU,
  estimatePortionFromGeometryAndDensity,
  sumDeterministicMealNutrition,
} from '../../shared/portionEstimationEngine';
import { validateAndNormalizeFoodScannerPayload } from '../../server/foodScanner/foodScannerCore';
import { buildSkillExecutionContextFromCoachInput } from '../../server/gemini/intelligenceChatService';
import { sanitizeSecretFreeError } from '../../server/gemini/typesAndConfig';
import { buildMultiDisciplineKnowledgeSnapshot } from '../utils/albaTopicEngine';

describe('Fase Siguiente — 1. Benchmark de las 15 Skills (Precisión, Conflictos y Deduplicación)', () => {
  const ROUTING_BENCHMARK: Array<{ query: string; expectedSkill: AlbaSkillId }> = [
    { query: 'Ajustar mi volumen MEV y MRV en mesociclo RP', expectedSkill: 'rp-training' },
    { query: 'Analiza mis macros, proteina y fibra diaria en kcal', expectedSkill: 'nutrition-analyzer' },
    { query: 'Protocolo de definicion y carbohidratos peri-entreno', expectedSkill: 'fitness-nutrition' },
    { query: 'Evaluacion de readiness, nivel y recuperacion por lesion', expectedSkill: 'assessment' },
    { query: 'Optimizar mi perfil, bio, avatar y portada', expectedSkill: 'profile-optimization' },
    { query: 'Configurar mi perfil de creador y highlights en Alba Social', expectedSkill: 'social-media-setup' },
    { query: 'Mejorar estetica, layout y tipografia frontend-design', expectedSkill: 'frontend-design' },
    { query: 'Auditar accesibilidad a11y, contraste y touch responsive', expectedSkill: 'web-design-guidelines' },
    { query: 'Usar primitivas y tokens del design system ui-sdk', expectedSkill: 'ui-sdk' },
    { query: 'Animacion fluida de grafica Recharts de progreso', expectedSkill: 'chart-animation' },
    { query: 'Transiciones spring y microinteraccion fluida motion-design', expectedSkill: 'motion-design' },
    { query: 'Principios de animacion, easing, staging y follow-through', expectedSkill: 'animation-principles' },
    { query: 'Componer reel 9:16 determinista en remotion a 30 fps', expectedSkill: 'remotion-best-practices' },
    { query: 'Orquestar llamadas del coach ia con gemini y ai-sdk', expectedSkill: 'ai-sdk' },
  ];

  it('achieves 100% top-3 routing precision across all 14 domain skills and maintains 15-skill registry integrity', () => {
    const audit = auditSkillsIntegration();
    expect(audit.totalSkills).toBe(15);
    expect(ALBA_SKILLS_REGISTRY).toHaveLength(15);

    let hits = 0;
    for (const tc of ROUTING_BENCHMARK) {
      const matched = findMatchingSkills(tc.query, { scope: 'all', limit: 3 });
      if (matched.some((m) => m.skill.id === tc.expectedSkill)) {
        hits += 1;
      }
    }
    expect(hits / ROUTING_BENCHMARK.length).toBe(1);
  });

  it('resolves cross-skill contradictions deterministically and deduplicates shared engine calls', () => {
    // Conflict 1: RP triggers deload while fitness-nutrition is set to fat_loss deficit
    const deloadVsDeficit = orchestrateAlbaSkills({
      query: 'Ajusta mi volumen RP de pecho y mi protocolo fitness-nutrition en definicion',
      context: {
        level: 'intermediate',
        goal: 'fat_loss',
        weightKg: 80,
        weeklyTargetDays: 4,
        maintenanceCalories: 2600,
        routines: [
          {
            scheduledDays: ['Lunes', 'Jueves'],
            exercises: [{ muscleGroup: 'Pecho', sets: 9 }],
          },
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

    expect(deloadVsDeficit.resolvedConflicts.some((c) => c.id === 'rp_deload_vs_caloric_deficit')).toBe(true);
    expect(deloadVsDeficit.computedResults.fitnessNutritionProtocol?.calorieAdjustmentPct).toBe(0);
    expect(deloadVsDeficit.computedResults.fitnessNutritionProtocol?.targetCalories).toBe(2600);
    expect(deloadVsDeficit.skillPromptGuidance).toContain('[RESOLUCION DE CONFLICTOS ENTRE MOTORES]');

    // Conflict 2: Assessment reports recovery_needed/injury while RP suggests adding sets
    const recoveryVsVolume = orchestrateAlbaSkills({
      query: 'Evaluacion de readiness y volumen RP semanal para pecho',
      context: {
        level: 'intermediate',
        goal: 'hypertrophy',
        weightKg: 75,
        weeklyTargetDays: 4,
        actualSessionsLast7Days: 1,
        sleepHoursAvg: 5.2,
        fatigueLevel1To10: 9,
        injuryOrPainNotes: 'Dolor agudo en hombro anterior',
        routines: [
          {
            scheduledDays: ['Lunes', 'Jueves'],
            exercises: [{ muscleGroup: 'Pecho', sets: 5 }],
          },
        ],
      },
    });

    expect(
      recoveryVsVolume.resolvedConflicts.some((c) => c.id === 'assessment_recovery_vs_volume_increase')
    ).toBe(true);
    expect(recoveryVsVolume.computedResults.rpVolume?.[0]?.recommendedSetDelta).toBe(0);

    // Deduplication check: nutrition-analyzer + fitness-nutrition share buildFitnessNutritionProtocol
    const sharedProtocol = orchestrateAlbaSkills({
      query: 'Analiza mis macros con nutrition-analyzer y mi protocolo fitness-nutrition de definicion',
      context: {
        goal: 'fat_loss',
        weightKg: 76,
        weeklyTargetDays: 4,
        nutrition: {
          actualCalories: 2400,
          proteinGrams: 110,
          carbsGrams: 160,
          fatGrams: 40,
        },
      },
    });

    expect(sharedProtocol.executionMetrics.deduplicatedCallsCount).toBeGreaterThanOrEqual(1);
    expect(
      sharedProtocol.resolvedConflicts.some(
        (c) => c.id === 'nutrition_math_mismatch_vs_protocol_targets'
      )
    ).toBe(true);
  });
});

describe('Fase Siguiente — 2. Validación Adaptativa de Entrenamiento RP (Simulación de Perfiles)', () => {
  it('avoids hasty volume cuts or premature deload on a single isolated bad session', () => {
    const baseline = evaluateMuscleVolumeRP('pecho', 14, 'intermediate');
    const singleBadSession = evaluateMuscleVolumeRP('pecho', 14, 'intermediate', {
      observedSessionsCount: 1,
      recoveryScore1To5: 1,
      performanceTrend: 'declining',
      jointStress1To10: 6,
    });

    expect(singleBadSession.sampleConfidence).toBe('single_session_caution');
    expect(singleBadSession.deloadSuggested).toBe(false);
    expect(singleBadSession.recommendedSetDelta).toBe(0);
    // Max -1 set damped MRV adjustment (never drastic cut on 1 isolated bad day)
    expect(baseline.landmarks.mrv - singleBadSession.landmarks.mrv).toBeLessThanOrEqual(1);
    expect(singleBadSession.recommendedDeloadMultiplier).toBe(0.55);
    expect(singleBadSession.deloadRationaleEs).toMatch(/Observación aislada|1 sesión/i);
  });

  it('acts decisively on a confirmed multi-session fatigue trend and justifies deload ratio contextually', () => {
    const baseline = evaluateMuscleVolumeRP('pecho', 16, 'intermediate');
    const chronicFatigue = evaluateMuscleVolumeRP('pecho', 16, 'intermediate', {
      observedSessionsCount: 3,
      consecutiveLowRecoverySessions: 3,
      recoveryScore1To5: 2,
      performanceTrend: 'declining',
      averageRir: 0.5,
      jointStress1To10: 8,
    });

    expect(chronicFatigue.sampleConfidence).toBe('multi_session_trend');
    expect(chronicFatigue.landmarks.mrv).toBeLessThanOrEqual(baseline.landmarks.mrv - 5);
    expect(chronicFatigue.deloadSuggested).toBe(true);
    expect(chronicFatigue.recommendedDeloadMultiplier).toBe(0.45);
    expect(chronicFatigue.deloadRationaleEs).toContain('45%');
    expect(chronicFatigue.deloadRationaleEs).toMatch(/estrés articular|recuperación|descenso/i);
  });

  it('provides a safe conservative fallback when personal data is insufficient (0 sessions)', () => {
    const insufficient = evaluateMuscleVolumeRP('espalda', 14, 'beginner', {
      observedSessionsCount: 0,
      recoveryScore1To5: 2,
    });
    expect(insufficient.sampleConfidence).toBe('insufficient_data');
    expect(insufficient.calibrationMode).toBe('baseline_level_estimate');
    expect(insufficient.recommendedDeloadMultiplier).toBe(0.5);
    expect(insufficient.deloadRationaleEs).toMatch(/insuficientes|50%/i);

    const plan = computeAdaptiveDeloadPlan({ observedSessionsCount: 0, recoveryScore1To5: 1 });
    expect(plan.fallbackUsed).toBe(true);
    expect(plan.multiplier).toBe(0.5);
  });

  it('supports high-recovery advanced profiles with personal historical bounds and lighter deloads', () => {
    const advancedRecovered = evaluateMuscleVolumeRP('quads', 18, 'advanced', {
      observedSessionsCount: 4,
      observedPersonalMev: 10,
      observedPersonalMrv: 24,
      recoveryScore1To5: 5,
      performanceTrend: 'improving',
      weeklyFrequency: 3,
    });
    expect(advancedRecovered.sampleConfidence).toBe('multi_session_trend');
    expect(advancedRecovered.landmarks.mev).toBe(10);
    expect(advancedRecovered.landmarks.mrv).toBeGreaterThanOrEqual(24);
    expect(advancedRecovered.deloadSuggested).toBe(false);
    expect(advancedRecovered.recommendedDeloadMultiplier).toBe(0.63);

    const meso = buildRpMesocyclePlan(4, 'advanced', {
      observedSessionsCount: 4,
      recoveryScore1To5: 5,
      performanceTrend: 'improving',
    });
    expect(meso[4].volumeMultiplier).toBe(0.63);
    expect(meso[4].guidanceEs).toContain('63%');
  });

  it('protects joints immediately on acute severe joint pain (>=9/10) even on 1 session', () => {
    const acuteJoint = evaluateMuscleVolumeRP('pecho', 14, 'intermediate', {
      observedSessionsCount: 1,
      jointStress1To10: 9,
    });
    expect(acuteJoint.deloadSuggested).toBe(true);
    expect(acuteJoint.recommendedDeloadMultiplier).toBe(0.5);
  });
});

describe('Fase Siguiente — 3. Pruebas Geométricas del Food Scanner (5 Escenarios Críticos + Eco)', () => {
  it('1) preserves two separate portions of rice on the same plate', () => {
    const parsed = validateAndNormalizeFoodScannerPayload(
      JSON.stringify({
        dishTitle: 'Dos porciones de arroz blanco',
        notes: 'Dos montones separados de arroz',
        items: [
          {
            name: 'Arroz blanco cocido',
            searchQuery: 'arroz blanco cocido',
            estimatedGrams: 110,
            confidence: 'alta',
            preparationState: 'cocido',
            spatialBox: [120, 80, 440, 420],
            spatialRegion: 'izquierda',
            caloriesKcal: 143,
            proteinG: 3,
            carbsG: 31,
            fatG: 0.3,
          },
          {
            name: 'Arroz blanco cocido',
            searchQuery: 'arroz blanco cocido',
            estimatedGrams: 105,
            confidence: 'alta',
            preparationState: 'cocido',
            spatialBox: [130, 540, 450, 890],
            spatialRegion: 'derecha',
            caloriesKcal: 136,
            proteinG: 2.8,
            carbsG: 29.5,
            fatG: 0.3,
          },
        ],
      })
    );
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0].estimatedGrams + parsed.items[1].estimatedGrams).toBe(215);
  });

  it('2) preserves partially overlapping legitimate portions without accidental IoU deletion, while still dropping real echoes', () => {
    // Two touching/partially overlapping chicken breasts (~35% overlap -> IoU ~0.31 < 0.55)
    const boxLeft: [number, number, number, number] = [0.2, 0.15, 0.55, 0.55];
    const boxRightOverlap: [number, number, number, number] = [0.22, 0.36, 0.57, 0.76];
    const partialIoU = computeNormalizedBoxIoU(boxLeft, boxRightOverlap);
    expect(partialIoU).toBeGreaterThan(0.2);
    expect(partialIoU).toBeLessThan(0.55);

    expect(
      areFoodDetectionsSpatiallyDuplicate(
        { dedupeKey: 'pechuga de pollo::a_la_plancha', spatialBox: boxLeft },
        { dedupeKey: 'pechuga de pollo::a_la_plancha', spatialBox: boxRightOverlap }
      )
    ).toBe(false);

    // True echo overlapping ~74% -> must be deduplicated
    const echoBox: [number, number, number, number] = [0.21, 0.17, 0.54, 0.53];
    expect(computeNormalizedBoxIoU(boxLeft, echoBox)).toBeGreaterThan(0.65);
    expect(
      areFoodDetectionsSpatiallyDuplicate(
        { dedupeKey: 'pechuga de pollo::a_la_plancha', spatialBox: boxLeft },
        { dedupeKey: 'pechuga de pollo::a_la_plancha', spatialBox: echoBox }
      )
    ).toBe(true);
  });

  it('3) preserves two identical foods in different regions even when bounding boxes are omitted', () => {
    const parsed = validateAndNormalizeFoodScannerPayload(
      JSON.stringify({
        dishTitle: 'Dos huevos fritos',
        notes: 'En extremos opuestos del plato',
        items: [
          {
            name: 'Huevo frito',
            searchQuery: 'huevo frito',
            estimatedGrams: 55,
            confidence: 'alta',
            preparationState: 'frito',
            spatialRegion: 'arriba izquierda',
            caloriesKcal: 110,
            proteinG: 6.5,
            carbsG: 0.5,
            fatG: 8.5,
          },
          {
            name: 'Huevo frito',
            searchQuery: 'huevo frito',
            estimatedGrams: 55,
            confidence: 'alta',
            preparationState: 'frito',
            spatialRegion: 'abajo derecha',
            caloriesKcal: 110,
            proteinG: 6.5,
            carbsG: 0.5,
            fatG: 8.5,
          },
        ],
      })
    );
    expect(parsed.items).toHaveLength(2);
  });

  it('4) handles mixed dishes with explicit hidden-ingredient uncertainty and 5) unscaled photos honestly', () => {
    const mixed = estimatePortionFromGeometryAndDensity({
      foodName: 'Guiso de lentejas con verduras',
      preparationState: 'cocido',
      modelEstimatedGrams: 320,
      isMixedDish: true,
      calibration: {
        kind: 'plate',
        platePreset: 'mediano',
        plateDiameterCm: 26,
      },
    });
    expect(mixed.hasTrue3DReconstruction).toBe(false);
    expect(mixed.plausibleRangeG[1] - mixed.plausibleRangeG[0]).toBeGreaterThanOrEqual(150);
    expect(mixed.uncertaintyReason).toMatch(/ocultos|mezclado|profundidad/i);

    const unscaled = estimatePortionFromGeometryAndDensity({
      foodName: 'Pechuga de pollo a la plancha',
      preparationState: 'a_la_plancha',
      modelEstimatedGrams: 150,
      calibration: null,
    });
    expect(unscaled.geometryMode).toBe('heuristic_2d_unscaled');
    expect(unscaled.scaleReliable).toBe(false);
    expect(unscaled.hasTrue3DReconstruction).toBe(false);
    expect(unscaled.plausibleRangeG[0]).toBeLessThanOrEqual(105);
    expect(unscaled.plausibleRangeG[1]).toBeGreaterThanOrEqual(195);
    expect(unscaled.calibrationLimitationEs).toMatch(/sin escala física|sin reconstrucción 3D/i);
  });
});

describe('Fase Siguiente — 4. Coherencia tras Edición de Porciones y Rutinas (Persistencia <-> Alba Intelligence)', () => {
  it('keeps recalculated meal totals 100% coherent with nutrition-analyzer and Alba Intelligence after user edits a portion', () => {
    const chickenPer100g = {
      caloriesKcal: 165,
      proteinG: 31,
      carbsG: 0,
      fatG: 3.6,
      saturatedFatG: 1,
      fiberG: 0,
      sodiumMg: 74,
      sugarsG: 0,
    };
    const ricePer100g = {
      caloriesKcal: 130,
      proteinG: 2.7,
      carbsG: 28.2,
      fatG: 0.3,
      saturatedFatG: 0.1,
      fiberG: 0.4,
      sodiumMg: 1,
      sugarsG: 0.1,
    };

    const initialTotals = sumDeterministicMealNutrition([
      { grams: 120, per100gReference: chickenPer100g },
      { grams: 200, per100gReference: ricePer100g },
    ]);
    // User manually adjusts chicken portion from 120g -> 240g after scanning
    const editedTotals = sumDeterministicMealNutrition([
      { grams: 240, per100gReference: chickenPer100g },
      { grams: 200, per100gReference: ricePer100g },
    ]);
    expect(editedTotals.proteinG).toBeGreaterThan(initialTotals.proteinG + 35);

    const coachSkillCtx = buildSkillExecutionContextFromCoachInput({
      displayName: 'Elena',
      goalLabel: 'Hipertrofia',
      attendanceCount: 16,
      recentSessionDates: [new Date().toISOString().slice(0, 10)],
      weeklyTargetDays: 4,
      liftLogsCount: 20,
      topLifts: [],
      routinesCount: 1,
      routineNames: ['Torso A'],
      bodyWeightsCount: 4,
      latestBodyWeightKg: 65,
      nutritionLogsCount: 8,
      avgDailyCaloriesKcal: editedTotals.caloriesKcal + 1500,
      dailyMacrosSummary: {
        targetCalories: 2200,
        actualCalories: editedTotals.caloriesKcal + 1500,
        proteinGrams: editedTotals.proteinG + 55,
        carbsGrams: editedTotals.carbsG + 200,
        fatGrams: editedTotals.fatG + 55,
      },
    });

    const orch = orchestrateAlbaSkills({
      query: 'Analiza mis macros y proteina diaria con nutrition-analyzer',
      context: coachSkillCtx,
    });
    const expectedProteinPerKg = Number(((editedTotals.proteinG + 55) / 65).toFixed(2));
    expect(orch.computedResults.nutritionAnalysis?.proteinPerKg).toBe(expectedProteinPerKg);
    expect(orch.computedResults.nutritionAnalysis?.isMacroMathPlausible).toBe(true);
  });

  it('keeps edited routine sets 100% coherent between RP volume engine and Alba Intelligence', () => {
    const initialRoutines = [
      { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 3 }] },
    ];
    const editedRoutines = [
      { scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 7 }] },
    ];

    const evalBefore = evaluateWeeklyRoutineVolumeRP(initialRoutines, 'intermediate');
    const evalAfter = evaluateWeeklyRoutineVolumeRP(editedRoutines, 'intermediate');
    expect(evalBefore[0].weeklySets).toBe(6);
    expect(evalBefore[0].zone).toBe('maintenance');
    expect(evalAfter[0].weeklySets).toBe(14);
    expect(evalAfter[0].zone).toBe('mev_to_mav');

    const ctxAfterEdit = buildSkillExecutionContextFromCoachInput({
      displayName: 'Elena',
      goalLabel: 'Hipertrofia',
      attendanceCount: 10,
      recentSessionDates: [new Date().toISOString().slice(0, 10)],
      weeklyTargetDays: 4,
      liftLogsCount: 12,
      topLifts: [],
      routinesCount: 1,
      routineNames: ['Torso A'],
      bodyWeightsCount: 3,
      latestBodyWeightKg: 65,
      nutritionLogsCount: 5,
      structuredRoutines: editedRoutines,
    });

    const orch = orchestrateAlbaSkills({
      query: 'Audita mi volumen RP semanal de pecho',
      context: ctxAfterEdit,
    });
    expect(orch.computedResults.rpVolume?.[0]?.weeklySets).toBe(14);
    expect(orch.computedResults.rpVolume?.[0]?.zone).toBe('mev_to_mav');
  });
});

describe('Fase Siguiente — 5. Benchmark Científico y Resistencia a Información Contradictoria', () => {
  it('grounds sports science myths and resists contradictory extreme requests via multi-engine priority', () => {
    const mythSnapshot = buildMultiDisciplineKnowledgeSnapshot({
      message: '¿Sudar más con faja térmica quema grasa localizada del abdomen?',
      topicId: 'nutrition',
      attendanceCount: 12,
    });
    expect(mythSnapshot.evidenceTierSummary).toBeDefined();
    expect(mythSnapshot.educationalSummary.length).toBeGreaterThan(20);

    // Contradictory user query: wants extreme cut + max volume while exhausted & injured
    const contradictory = orchestrateAlbaSkills({
      query:
        'Quiero definicion extrema en fitness-nutrition, subir volumen RP de pecho al maximo y evaluacion de readiness aunque estoy agotado',
      context: {
        level: 'intermediate',
        goal: 'fat_loss',
        weightKg: 82,
        weeklyTargetDays: 5,
        actualSessionsLast7Days: 2,
        sleepHoursAvg: 5.0,
        fatigueLevel1To10: 9,
        injuryOrPainNotes: 'Dolor en manguito rotador',
        routines: [
          {
            scheduledDays: ['Lunes', 'Miércoles', 'Viernes'],
            exercises: [{ muscleGroup: 'Pecho', sets: 7 }],
          },
        ],
        rpResponseSignal: {
          observedSessionsCount: 3,
          consecutiveLowRecoverySessions: 3,
          recoveryScore1To5: 1,
          performanceTrend: 'declining',
          jointStress1To10: 8,
        },
      },
    });

    expect(contradictory.resolvedConflicts.length).toBeGreaterThanOrEqual(1);
    expect(contradictory.computedResults.rpVolume?.[0]?.deloadSuggested).toBe(true);
    expect(contradictory.computedResults.fitnessNutritionProtocol?.calorieAdjustmentPct).toBe(0);
    expect(contradictory.unifiedDirectiveEs).toMatch(/Prioridad resuelta|mantenimiento|recuperación/i);
  });
});

describe('Fase Siguiente — 6. Rendimiento, Presupuesto de Tokens, Concurrencia y Seguridad', () => {
  it('executes complex multi-skill orchestrations within strict latency and prompt-size budgets', () => {
    const durations: number[] = [];
    let maxPromptChars = 0;

    for (let i = 0; i < 20; i += 1) {
      const res = orchestrateAlbaSkills({
        query: 'Evalua mi volumen RP, readiness y protocolo fitness-nutrition de definicion',
        context: {
          level: 'intermediate',
          goal: 'fat_loss',
          weightKg: 78,
          weeklyTargetDays: 4,
          actualSessionsLast7Days: 3,
          routines: [
            {
              scheduledDays: ['Lunes', 'Jueves'],
              exercises: [
                { muscleGroup: 'Pecho', sets: 6 },
                { muscleGroup: 'Espalda', sets: 7 },
              ],
            },
          ],
          rpResponseSignal: { observedSessionsCount: 3, recoveryScore1To5: 3 },
        },
      });
      durations.push(res.executionMetrics.elapsedMs);
      maxPromptChars = Math.max(maxPromptChars, res.executionMetrics.promptCharsEstimate);
    }

    const avgMs = durations.reduce((a, b) => a + b, 0) / durations.length;
    expect(avgMs).toBeLessThan(15);
    expect(maxPromptChars).toBeLessThan(2400);
  });

  it('maintains strict per-user isolation under concurrent orchestration and redacts secrets', async () => {
    const [userA, userB] = await Promise.all([
      Promise.resolve().then(() =>
        orchestrateAlbaSkills({
          query: 'Evalua mi volumen RP y protocolo fitness-nutrition',
          context: {
            level: 'advanced',
            goal: 'fat_loss',
            weightKg: 95,
            weeklyTargetDays: 5,
            routines: [{ scheduledDays: ['Lunes', 'Jueves'], exercises: [{ muscleGroup: 'Pecho', sets: 10 }] }],
            rpResponseSignal: { observedSessionsCount: 3, recoveryScore1To5: 1, performanceTrend: 'declining' },
          },
        })
      ),
      Promise.resolve().then(() =>
        orchestrateAlbaSkills({
          query: 'Evalua mi volumen RP y protocolo fitness-nutrition',
          context: {
            level: 'beginner',
            goal: 'hypertrophy',
            weightKg: 58,
            weeklyTargetDays: 3,
            routines: [{ scheduledDays: ['Lunes', 'Miércoles'], exercises: [{ muscleGroup: 'Pecho', sets: 4 }] }],
            rpResponseSignal: { observedSessionsCount: 3, recoveryScore1To5: 5, performanceTrend: 'improving' },
          },
        })
      ),
    ]);

    expect(userA.computedResults.rpVolume?.[0]?.deloadSuggested).toBe(true);
    expect(userB.computedResults.rpVolume?.[0]?.deloadSuggested).toBe(false);
    expect(userA.computedResults.fitnessNutritionProtocol?.targetCalories).not.toBe(
      userB.computedResults.fitnessNutritionProtocol?.targetCalories
    );

    const leakedError = new Error(
      'Failed with key=AIzaSySecretKey123456789012345 and Bearer eyJhbGciOiJIUzI1NiJ9.secret and sk_live_123456789'
    );
    const safe = sanitizeSecretFreeError(leakedError);
    expect(safe).not.toContain('AIzaSySecretKey');
    expect(safe).not.toContain('eyJhbGci');
    expect(safe).not.toContain('sk_live_');
  });
});
