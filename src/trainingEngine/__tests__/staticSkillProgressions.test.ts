import { describe, expect, it } from 'vitest';
import { EXERCISE_CATALOG } from '../../data/exerciseCatalog';
import { PROGRESSION_LADDERS } from '../../coachDecisionEngine/progressionLadders';
import { resolveExerciseVisual2D } from '../../utils/exerciseVisual2DRegistry';
import { computeCalisthenicsSkillProgress } from '../../utils/progressAnalyticsEngine';
import type { LiftLog } from '../../types';
import { ENGINE_EXERCISES } from '../exercisesCatalog';
import { LIBRARY_CALISTENIA_EXERCISES } from '../library/calistenia';
import { generateAlbaIntelligenceProgram } from '../selectionEngine';
import { getSkillById } from '../skillsCatalog';
import {
  ALL_STATIC_SKILL_STAGES,
  resolveConservativeStaticSkillStageIndex,
  STATIC_SKILL_PROGRESSIONS,
} from '../staticSkillProgressions';
import type { InitialCapacityAssessment, ProgramGenerationRequest } from '../types';

function makeAssessment(overrides: Partial<InitialCapacityAssessment> = {}): InitialCapacityAssessment {
  return {
    selfReportedLevel: 'beginner',
    maxStrictPullUps: 4,
    maxStrictPushUps: 15,
    maxStrictDips: 4,
    lSitHoldSeconds: 5,
    hollowBodySeconds: 20,
    plancheLeanSeconds: 5,
    tuckPlancheSeconds: 0,
    advTuckPlancheSeconds: 0,
    straddlePlancheSeconds: 0,
    tuckFrontLeverSeconds: 0,
    advTuckFrontLeverSeconds: 0,
    straddleFrontLeverSeconds: 0,
    wallHandstandSeconds: 10,
    freestandingHandstandSeconds: 0,
    ringSupportHoldSeconds: 10,
    weightedPullUpMaxAddedKg: 0,
    weightedDipMaxAddedKg: 0,
    wristComfortScore: 3,
    shoulderFlexionScore: 3,
    pikeCompressionScore: 3,
    limitations: [],
    fatigueStatus: 'normal',
    ...overrides,
  };
}

describe('Single source of truth: Planche & Front Lever progressions', () => {
  it('1-3. Define exactamente las 7 etapas de Planche y 6 de Front Lever, caminos alternativos y apoyo separado', () => {
    const planche = STATIC_SKILL_PROGRESSIONS.skill_full_planche;
    const frontLever = STATIC_SKILL_PROGRESSIONS.skill_front_lever;

    expect(planche.stages.map((s) => s.stageKey)).toEqual([
      'lean',
      'tuck',
      'advanced_tuck',
      'one_leg',
      'straddle',
      'half_lay',
      'full',
    ]);
    expect(frontLever.stages.map((s) => s.stageKey)).toEqual([
      'tuck',
      'advanced_tuck',
      'one_leg',
      'half_lay',
      'straddle',
      'full',
    ]);

    // One-leg, straddle y half-lay son caminos alternativos (no obligan a pasar por todos)
    for (const key of ['one_leg', 'straddle', 'half_lay'] as const) {
      const plStage = planche.stages.find((s) => s.stageKey === key);
      const flStage = frontLever.stages.find((s) => s.stageKey === key);
      expect(plStage?.alternativeBranchGroup).toBe('intermediate_lever');
      expect(flStage?.alternativeBranchGroup).toBe('intermediate_lever');
      expect(plStage?.progressionOf).toBe('ex-full-planche');
      expect(flStage?.progressionOf).toBe('ex-full-front-lever');
    }

    // Accesorios, negativas y dinámicos están en supportWork y NO en progressionSteps
    const plSkill = getSkillById('skill_full_planche')!;
    const flSkill = getSkillById('skill_front_lever')!;
    expect(plSkill.progressionSteps).toHaveLength(7);
    expect(flSkill.progressionSteps).toHaveLength(6);
    expect(plSkill.progressionSteps.every((s) => s.modality === 'isometric')).toBe(true);
    expect(flSkill.progressionSteps.every((s) => s.modality === 'isometric')).toBe(true);
    expect(planche.supportWork.every((w) => ['accessory', 'negative', 'dynamic'].includes(w.modality))).toBe(true);
    expect(frontLever.supportWork.every((w) => ['accessory', 'negative', 'dynamic'].includes(w.modality))).toBe(true);

    // Todos los catálogos leen de la misma fuente por ID
    const ladderPl = PROGRESSION_LADDERS.find((l) => l.id === 'planche')!;
    const ladderFl = PROGRESSION_LADDERS.find((l) => l.id === 'front_lever')!;
    expect(ladderPl.steps).toHaveLength(7);
    expect(ladderFl.steps).toHaveLength(6);

    for (const stage of ALL_STATIC_SKILL_STAGES) {
      expect(ENGINE_EXERCISES.some((e) => e.id === stage.exerciseId)).toBe(true);
      expect(EXERCISE_CATALOG.some((e) => e.id === stage.catalogId)).toBe(true);
    }
  });

  it('4. Conserva IDs legacy de usuarios y un registro antiguo agrupado nunca cuenta como etapa más avanzada', () => {
    // Legacy IDs preserved in catalogs
    expect(EXERCISE_CATALOG.some((e) => e.id === 'cat-planche')).toBe(true);
    expect(EXERCISE_CATALOG.some((e) => e.id === 'cat-front-lever')).toBe(true);
    expect(ENGINE_EXERCISES.some((e) => e.id === 'ex-planche-lean')).toBe(true);
    expect(ENGINE_EXERCISES.some((e) => e.id === 'ex-tuck-planche')).toBe(true);
    expect(ENGINE_EXERCISES.some((e) => e.id === 'ex-straddle-planche-band')).toBe(true);
    expect(ENGINE_EXERCISES.some((e) => e.id === 'ex-tuck-front-lever')).toBe(true);
    expect(LIBRARY_CALISTENIA_EXERCISES.some((e) => e.id === 'lib-planche-lean')).toBe(true);
    expect(LIBRARY_CALISTENIA_EXERCISES.some((e) => e.id === 'lib-tuck-planche')).toBe(true);
    expect(LIBRARY_CALISTENIA_EXERCISES.some((e) => e.id === 'lib-front-lever-progresion')).toBe(true);

    // Conservative stage resolution for grouped legacy labels
    expect(
      resolveConservativeStaticSkillStageIndex(
        'skill_full_planche',
        'Tuck / Advanced Tuck Planche (según nivel verificado)'
      )
    ).toBe(1); // Tuck, NEVER Advanced Tuck (2)
    expect(
      resolveConservativeStaticSkillStageIndex(
        'skill_full_planche',
        'Straddle / Full Planche (o asistida con banda elástica)'
      )
    ).toBe(4); // Straddle, NEVER Full (6)
    expect(
      resolveConservativeStaticSkillStageIndex(
        'skill_front_lever',
        'Front Lever Progression (Tuck / Adv Tuck / One Leg / Straddle)'
      )
    ).toBe(0); // Tuck, NEVER Adv Tuck / One Leg / Straddle
    expect(
      resolveConservativeStaticSkillStageIndex('skill_front_lever', 'Straddle / Full Front Lever')
    ).toBe(4); // Straddle, NEVER Full (5)

    // Progress analytics also stays conservative on legacy grouped lift logs
    const legacyLogs: LiftLog[] = [
      {
        id: 'l-pl',
        userId: 'u1',
        exerciseName: 'Tuck / Advanced Tuck Planche',
        muscleGroup: 'Hombros',
        weightKg: 0,
        sets: 4,
        reps: 1,
        dateKey: '2026-01-10',
        setLogs: [{ setIndex: 1, weightKg: 0, reps: 1, durationSeconds: 12, completed: true }],
      },
      {
        id: 'l-fl',
        userId: 'u1',
        exerciseName: 'Front Lever Progression (Tuck / Adv Tuck / One Leg / Straddle)',
        muscleGroup: 'Espalda',
        weightKg: 0,
        sets: 4,
        reps: 1,
        dateKey: '2026-01-10',
        setLogs: [{ setIndex: 1, weightKg: 0, reps: 1, durationSeconds: 10, completed: true }],
      },
    ];
    const progress = computeCalisthenicsSkillProgress(legacyLogs);
    expect(progress.skills.find((s) => s.id === 'planche')?.currentStageIndex).toBe(1);
    expect(progress.skills.find((s) => s.id === 'front_lever')?.currentStageIndex).toBe(0);
  });

  it('5. Cada etapa incluye requisitos, criterio de avance en segundos, regresión, errores comunes y aviso articular', () => {
    for (const stage of ALL_STATIC_SKILL_STAGES) {
      expect(stage.prerequisites.length).toBeGreaterThan(0);
      expect(stage.advancementCriteria.length).toBeGreaterThan(0);
      expect(stage.advancementCriteria.join(' ')).toMatch(/\d+\s*(?:-\s*\d+)?\s*s\b/i);
      expect(stage.regression.trim().length).toBeGreaterThan(5);
      expect(stage.commonMistakes.length).toBeGreaterThan(0);
      expect(stage.jointPainWarning.toLowerCase()).toContain('muñeca');
      expect(stage.jointPainWarning.toLowerCase()).toContain('codo');
      expect(stage.jointPainWarning.toLowerCase()).toContain('hombro');
    }
  });

  it('6. Si falta el dibujo 2D de una etapa, devuelve unavailable y nunca muestra el dibujo de otra etapa', () => {
    const missingStages = [
      ['Advanced Tuck Planche', 'ex-adv-tuck-planche'],
      ['One-Leg Planche', 'ex-one-leg-planche'],
      ['Straddle Planche', 'ex-straddle-planche-band'],
      ['Half-Lay Planche', 'ex-half-lay-planche'],
      ['Advanced Tuck Front Lever', 'ex-adv-tuck-front-lever'],
      ['One-Leg Front Lever', 'ex-one-leg-front-lever'],
      ['Half-Lay Front Lever', 'ex-half-lay-front-lever'],
      ['Straddle Front Lever', 'ex-straddle-front-lever'],
    ] as const;

    for (const [name, id] of missingStages) {
      const visual = resolveExerciseVisual2D(name, id);
      expect(visual.status).toBe('unavailable');
    }

    // Stages WITH dedicated drawings still resolve to their own exact pattern
    expect(resolveExerciseVisual2D('Planche Lean', 'ex-planche-lean').pattern).toBe('planche_lean');
    expect(resolveExerciseVisual2D('Tuck Planche', 'ex-tuck-planche').pattern).toBe('tuck_planche');
    expect(resolveExerciseVisual2D('Full Planche', 'ex-full-planche').pattern).toBe('planche');
    expect(resolveExerciseVisual2D('Tuck Front Lever', 'ex-tuck-front-lever').pattern).toBe(
      'tuck_front_lever'
    );
    expect(resolveExerciseVisual2D('Full Front Lever', 'ex-full-front-lever').pattern).toBe(
      'front_lever'
    );
  });

  it('7. Pedir Full Planche o Full Front Lever siendo principiante devuelve etapa actual + apoyos propios, nunca Skin the Cat ni Full directa', () => {
    const beginnerPlancheReq: ProgramGenerationRequest = {
      userId: 'u-beg-planche',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: ['suelo', 'paralelas', 'barra_fija', 'anillas', 'bandas_elasticas', 'home_dumbbells'],
      assessment: makeAssessment({ selfReportedLevel: 'beginner', plancheLeanSeconds: 5 }),
    };

    const plProg = generateAlbaIntelligenceProgram(beginnerPlancheReq);
    expect(plProg.blocked).toBe(false);
    expect(plProg.prerequisiteCheck?.assignedStepId).toBe('pl_lean');

    const plExercises = plProg.sessions.flatMap((s) => s.routine.exercises);
    expect(plExercises.length).toBeGreaterThan(0);
    expect(plExercises.some((e) => e.name.toLowerCase().includes('planche lean'))).toBe(true);
    expect(plExercises.some((e) => e.name.toLowerCase().includes('full planche'))).toBe(false);
    expect(plExercises.some((e) => e.name.toLowerCase().includes('skin the cat'))).toBe(false);
    expect(
      plExercises.some((e) =>
        /pseudo planche|protracción escapular|zanetti|negativas controladas de planche/i.test(e.name)
      )
    ).toBe(true);

    const beginnerFlReq: ProgramGenerationRequest = {
      userId: 'u-beg-fl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_front_lever',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: ['suelo', 'paralelas', 'barra_fija', 'anillas', 'bandas_elasticas', 'gym'],
      assessment: makeAssessment({ selfReportedLevel: 'beginner', maxStrictPullUps: 4, tuckFrontLeverSeconds: 0 }),
    };

    const flProg = generateAlbaIntelligenceProgram(beginnerFlReq);
    expect(flProg.blocked).toBe(false);
    expect(flProg.prerequisiteCheck?.assignedStepId).toBe('fl_tuck');

    const flExercises = flProg.sessions.flatMap((s) => s.routine.exercises);
    expect(flExercises.length).toBeGreaterThan(0);
    // 0s en primera etapa -> regresión / versión asistida, nunca sin asistencia
    expect(flExercises.some((e) => /tuck front lever.*asistido|regresión/i.test(e.name))).toBe(true);
    expect(flExercises.some((e) => e.name.toLowerCase().includes('full front lever'))).toBe(false);
    expect(flExercises.some((e) => e.name.toLowerCase().includes('skin the cat'))).toBe(false);
    // Apoyos con requisitos no cumplidos (Rows/Raises/Negativas/Dragon Flag) NO aparecen en principiante con 4 dominadas y 20s hollow
    expect(flExercises.some((e) => /front lever rows|front lever raises|negativas lentas|dragon flag/i.test(e.name))).toBe(false);
    expect(flExercises.some((e) => /pullover|escapular|hollow/i.test(e.name))).toBe(true);
  });

  it('8. Tres perfiles (Principiante, Intermedio, Avanzado) + dolor/muñeca baja: ninguna serie pide más de lo demostrado, 50-70% isométrico, dinámicos en reps y bajada por dolor', () => {
    const equip = [
      'suelo',
      'paralelas',
      'barra_fija',
      'anillas',
      'bandas_elasticas',
      'home_dumbbells',
      'gym',
    ] as const;

    const assertFormatsAndNeverExceedsMax = (
      exercises: Array<{ name: string; reps: string; loadType?: string; holdSeconds?: number }>,
      maxDemonstratedMap: Record<string, number>
    ) => {
      for (const ex of exercises) {
        const isSecondsReps = /^\d+(?:\s*-\s*\d+)?\s*s$/i.test(ex.reps.trim());
        if (ex.loadType === 'isometric') {
          expect(isSecondsReps).toBe(true);
          expect(ex.holdSeconds).toBeGreaterThan(0);
        } else {
          // Ejercicios dinámicos/negativas/accesorios SIEMPRE en repeticiones, nunca solo segundos
          expect(isSecondsReps).toBe(false);
          expect(ex.holdSeconds).toBeUndefined();
        }

        const isAssisted = /asistid|regresi[oó]n/i.test(ex.name);
        if (ex.loadType === 'isometric' && !isAssisted && ex.holdSeconds !== undefined) {
          for (const [key, maxSec] of Object.entries(maxDemonstratedMap)) {
            if (ex.name.toLowerCase().includes(key)) {
              // Nunca más del máximo demostrado y estrictamente en 50%-70%
              expect(ex.holdSeconds).toBeLessThanOrEqual(maxSec);
              expect(ex.holdSeconds).toBeGreaterThanOrEqual(Math.floor(maxSec * 0.5));
              expect(ex.holdSeconds).toBeLessThanOrEqual(Math.ceil(maxSec * 0.7));
            }
          }
        }
      }
    };

    // --- PERFIL 1: PRINCIPIANTE (5s Planche Lean, 0s Tuck FL) ---
    const beginnerAssessment = makeAssessment({
      selfReportedLevel: 'beginner',
      maxStrictPullUps: 4,
      maxStrictPushUps: 15,
      maxStrictDips: 4,
      hollowBodySeconds: 20,
      plancheLeanSeconds: 5,
      tuckFrontLeverSeconds: 0,
    });

    const begPl = generateAlbaIntelligenceProgram({
      userId: 'p-beg-pl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: [...equip],
      assessment: beginnerAssessment,
    });
    expect(begPl.prerequisiteCheck?.assignedStepId).toBe('pl_lean');
    const begPlEx = begPl.sessions.flatMap((s) => s.routine.exercises);
    assertFormatsAndNeverExceedsMax(begPlEx, { 'planche lean': 5, hollow: 20 });
    // Con 5s (<25s), Tuck Planche NO debe aparecer ni como intentos cortos
    expect(begPlEx.some((e) => /tuck planche/i.test(e.name))).toBe(false);
    // Sin requisitos para Zanetti (>=10s lean) ni Negativas (>=20s lean)
    expect(begPlEx.some((e) => /zanetti|negativas/i.test(e.name))).toBe(false);

    // --- PERFIL 2: INTERMEDIO (Adv. Tuck Planche 8s [<10s], Adv. Tuck FL 10s [<12s]) ---
    const interPlAssessment = makeAssessment({
      selfReportedLevel: 'intermediate',
      maxStrictPushUps: 28,
      maxStrictDips: 14,
      hollowBodySeconds: 40,
      plancheLeanSeconds: 25,
      tuckPlancheSeconds: 12,
      advTuckPlancheSeconds: 8,
      wristComfortScore: 4,
    });
    const interPl = generateAlbaIntelligenceProgram({
      userId: 'p-int-pl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: [...equip],
      assessment: interPlAssessment,
    });
    // Etapa principal = la más alta YA demostrada (Advanced Tuck), NO Straddle
    expect(interPl.prerequisiteCheck?.assignedStepId).toBe('pl_adv_tuck');
    const interPlEx = interPl.sessions.flatMap((s) => s.routine.exercises);
    assertFormatsAndNeverExceedsMax(interPlEx, { 'advanced tuck planche': 8, hollow: 40 });
    // Como 8s < 10s (criterio de avance), Straddle NO aparece aún
    expect(interPlEx.some((e) => /straddle planche/i.test(e.name))).toBe(false);

    const interFlAssessment = makeAssessment({
      selfReportedLevel: 'intermediate',
      maxStrictPullUps: 12,
      hollowBodySeconds: 40,
      tuckFrontLeverSeconds: 15,
      advTuckFrontLeverSeconds: 10,
    });
    const interFl = generateAlbaIntelligenceProgram({
      userId: 'p-int-fl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_front_lever',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: [...equip],
      assessment: interFlAssessment,
    });
    expect(interFl.prerequisiteCheck?.assignedStepId).toBe('fl_adv_tuck');
    const interFlEx = interFl.sessions.flatMap((s) => s.routine.exercises);
    assertFormatsAndNeverExceedsMax(interFlEx, { 'advanced tuck front lever': 10, hollow: 40 });
    // Como 10s < 12s (criterio de avance), One-Leg/Straddle NO aparecen aún
    expect(interFlEx.some((e) => /one-leg|straddle|half-lay|full front lever/i.test(e.name))).toBe(false);

    // --- PERFIL 3: AVANZADO (Straddle Planche 8s [>=6s], Straddle FL 8s [>=8s], aún sin Full demostrado) ---
    const advPlAssessment = makeAssessment({
      selfReportedLevel: 'advanced',
      maxStrictPullUps: 18,
      maxStrictPushUps: 35,
      maxStrictDips: 22,
      hollowBodySeconds: 50,
      plancheLeanSeconds: 30,
      tuckPlancheSeconds: 18,
      advTuckPlancheSeconds: 14,
      straddlePlancheSeconds: 8,
      wristComfortScore: 5,
      shoulderFlexionScore: 5,
    });
    const advPl = generateAlbaIntelligenceProgram({
      userId: 'p-adv-pl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: [...equip],
      assessment: advPlAssessment,
    });
    // Etapa principal = Straddle Planche (ya demostrada con 8s); Full solo como intentos cortos asistidos (2s)
    expect(advPl.prerequisiteCheck?.assignedStepId).toBe('pl_straddle');
    const advPlEx = advPl.sessions.flatMap((s) => s.routine.exercises);
    assertFormatsAndNeverExceedsMax(advPlEx, { 'straddle planche': 8, hollow: 50 });
    const fullAttemptPl = advPlEx.find((e) => /full planche/i.test(e.name));
    expect(fullAttemptPl).toBeDefined();
    expect(fullAttemptPl?.name).toContain('intentos cortos asistidos');
    expect(fullAttemptPl?.holdSeconds).toBeLessThanOrEqual(3);

    const advFlAssessment = makeAssessment({
      selfReportedLevel: 'advanced',
      maxStrictPullUps: 18,
      maxStrictPushUps: 35,
      maxStrictDips: 22,
      hollowBodySeconds: 50,
      tuckFrontLeverSeconds: 20,
      advTuckFrontLeverSeconds: 14,
      straddleFrontLeverSeconds: 8,
      wristComfortScore: 5,
      shoulderFlexionScore: 5,
    });
    const advFl = generateAlbaIntelligenceProgram({
      userId: 'p-adv-fl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_front_lever',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: [...equip],
      assessment: advFlAssessment,
    });
    expect(advFl.prerequisiteCheck?.assignedStepId).toBe('fl_straddle');
    const advFlEx = advFl.sessions.flatMap((s) => s.routine.exercises);
    assertFormatsAndNeverExceedsMax(advFlEx, { 'straddle front lever': 8, hollow: 50 });
    const fullAttemptFl = advFlEx.find((e) => /full front lever/i.test(e.name));
    expect(fullAttemptFl).toBeDefined();
    expect(fullAttemptFl?.name).toContain('intentos cortos asistidos');
    expect(fullAttemptFl?.holdSeconds).toBeLessThanOrEqual(3);

    // --- DOLOR / MUÑECA BAJA (wristComfortScore = 2): baja 1 etapa y bloquea intentos de siguiente etapa ---
    const lowWristPl = generateAlbaIntelligenceProgram({
      userId: 'p-low-wrist',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: [...equip],
      assessment: { ...advPlAssessment, wristComfortScore: 2 },
    });
    // Baja de Straddle -> Advanced Tuck y bloquea intentos de Full
    expect(lowWristPl.prerequisiteCheck?.assignedStepId).toBe('pl_adv_tuck');
    const lowWristEx = lowWristPl.sessions.flatMap((s) => s.routine.exercises);
    expect(lowWristEx.some((e) => /straddle planche|full planche/i.test(e.name))).toBe(false);
    assertFormatsAndNeverExceedsMax(lowWristEx, { 'advanced tuck planche': 14 });
  });
});
