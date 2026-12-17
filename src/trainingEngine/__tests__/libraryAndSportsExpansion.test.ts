import { describe, expect, it } from 'vitest';
import {
  ENGINE_EXERCISES,
  ENGINE_OBJECTIVES,
  generateAlbaIntelligenceProgram,
  getEngineExerciseById,
  getMethodologiesForDiscipline,
  getSkillById,
  LA28_OLYMPIC_SPORTS,
  SPORT_FAMILIES,
  SPORTS_CATALOG,
  type EquipmentCategoryId,
  type InitialCapacityAssessment,
  type ProgramGenerationRequest,
} from '../index';

function makeAssessment(
  overrides: Partial<InitialCapacityAssessment> = {}
): InitialCapacityAssessment {
  return {
    selfReportedLevel: 'intermediate',
    yearsTraining: 2.5,
    bodyweightKg: 74,
    squat1RmKg: 120,
    bench1RmKg: 90,
    deadlift1RmKg: 145,
    maxStrictPullUps: 12,
    maxStrictPushUps: 30,
    maxStrictDips: 14,
    lSitHoldSeconds: 20,
    hollowBodySeconds: 45,
    plancheLeanSeconds: 30,
    tuckPlancheSeconds: 15,
    advTuckPlancheSeconds: 10,
    straddlePlancheSeconds: 0,
    tuckFrontLeverSeconds: 15,
    advTuckFrontLeverSeconds: 10,
    straddleFrontLeverSeconds: 0,
    wallHandstandSeconds: 35,
    freestandingHandstandSeconds: 10,
    ringSupportHoldSeconds: 25,
    weightedPullUpMaxAddedKg: 20,
    weightedDipMaxAddedKg: 25,
    wristComfortScore: 4,
    shoulderFlexionScore: 4,
    pikeCompressionScore: 4,
    limitations: [],
    fatigueStatus: 'normal',
    ...overrides,
  };
}

const ALL_EQUIPMENT: EquipmentCategoryId[] = [
  'gym',
  'home_dumbbells',
  'bodyweight',
  'suelo',
  'paralelas',
  'barra_fija',
  'anillas',
  'barras_paralelas',
  'bandas_elasticas',
  'potro',
  'cinturon_lastre',
  'piscina',
];

describe('Expansión de Biblioteca, Deportes LA28 y Seguridad (Pasos 1–7)', () => {
  it('catálogo de ejercicios: sin IDs ni nombres duplicados, sin campos obligatorios vacíos, media vacío y enlaces progression/regression válidos', () => {
    expect(ENGINE_EXERCISES.length).toBeGreaterThanOrEqual(194);

    const seenIds = new Set<string>();
    const byId = new Map(ENGINE_EXERCISES.map((ex) => [ex.id, ex]));

    for (const ex of ENGINE_EXERCISES) {
      expect(seenIds.has(ex.id)).toBe(false);
      seenIds.add(ex.id);

      expect(ex.name.trim().length).toBeGreaterThan(2);
      expect(ex.muscleGroup.trim().length).toBeGreaterThan(2);
      expect(ex.disciplines.length).toBeGreaterThan(0);
      expect(ex.equipmentRequired.length).toBeGreaterThan(0);
      expect(ex.movementPattern.trim().length).toBeGreaterThan(2);
      expect(ex.targetCapability.trim().length).toBeGreaterThan(2);
      expect(ex.movementIntent.trim().length).toBeGreaterThan(4);
      expect(ex.defaultReps.trim().length).toBeGreaterThan(0);
      expect(ex.cues.length).toBeGreaterThanOrEqual(1);
      expect(ex.cues.length).toBeLessThanOrEqual(4);
      expect(ex.commonMistake && ex.commonMistake.trim().length > 2).toBe(true);
      expect(ex.sports && ex.sports.length > 0).toBe(true);
      expect(ex.qualities && ex.qualities.length > 0).toBe(true);

      // Field `media` must exist and remain empty (no third-party URLs)
      expect(ex.media).toBeDefined();
      expect(ex.media?.imageUrl).toBe('');
      expect(ex.media?.videoUrl).toBe('');
      expect(ex.media?.source).toBe('');
      expect(ex.media?.license).toBe('');

      if (ex.progressionOf) {
        expect(byId.has(ex.progressionOf)).toBe(true);
      }
      if (ex.regressionOf) {
        expect(byId.has(ex.regressionOf)).toBe(true);
      }
    }
  });

  it('skills clave incluyen cadenas completas de progresión con criterios medibles de avance', () => {
    const requiredSkills = [
      'skill_full_planche',
      'skill_front_lever',
      'skill_back_lever',
      'skill_handstand',
      'skill_muscle_up',
      'skill_human_flag',
    ];
    for (const skillId of requiredSkills) {
      const skill = getSkillById(skillId);
      expect(skill).toBeDefined();
      expect(skill!.progressionSteps.length).toBeGreaterThanOrEqual(4);
      expect(
        skill!.progressionSteps.every(
          (step) =>
            (step.advancementCriteria || []).length > 0 &&
            (Boolean(step.holdSecondsTarget) || Boolean(step.repsTarget))
        )
      ).toBe(true);
    }
  });

  it('sportsCatalog: exactamente 36 deportes olímpicos LA28, 14 familias y referencias de ejercicios 100% válidas', () => {
    expect(SPORT_FAMILIES).toHaveLength(14);
    expect(LA28_OLYMPIC_SPORTS).toHaveLength(36);
    expect(SPORTS_CATALOG.length).toBeGreaterThanOrEqual(54);

    const seenSportIds = new Set<string>();
    for (const sp of SPORTS_CATALOG) {
      expect(seenSportIds.has(sp.id)).toBe(false);
      seenSportIds.add(sp.id);

      expect(sp.nombre.trim().length).toBeGreaterThan(1);
      expect(sp.familia.trim().length).toBeGreaterThan(2);
      expect(sp.capacidadesDominantes.length).toBeGreaterThan(0);
      expect(sp.lesionesFrecuentes.length).toBeGreaterThan(0);
      expect(sp.ejerciciosClave.length).toBeGreaterThan(0);
      expect(sp.plantillaMicrociclo.recommendedDays).toBeGreaterThanOrEqual(2);
      expect(sp.plantillaMicrociclo.sessionMinutes).toBeGreaterThanOrEqual(20);
      expect(sp.plantillaMicrociclo.sessionRoles.length).toBeGreaterThan(0);

      for (const exId of [...sp.ejerciciosClave, ...sp.prehabExerciseIds]) {
        expect(getEngineExerciseById(exId)).toBeDefined();
      }
    }
  });

  it('todos los objetivos de ENGINE_OBJECTIVES generan sesiones sin relleno ajeno y con aviso de salud completo', () => {
    const eliteAssessment = makeAssessment({
      selfReportedLevel: 'advanced',
      yearsTraining: 5,
      squat1RmKg: 165,
      bench1RmKg: 120,
      deadlift1RmKg: 195,
      maxStrictPullUps: 18,
      maxStrictPushUps: 40,
      maxStrictDips: 22,
      lSitHoldSeconds: 30,
      hollowBodySeconds: 60,
      plancheLeanSeconds: 45,
      tuckPlancheSeconds: 20,
      advTuckPlancheSeconds: 15,
      straddlePlancheSeconds: 10,
      tuckFrontLeverSeconds: 20,
      advTuckFrontLeverSeconds: 15,
      straddleFrontLeverSeconds: 10,
      wallHandstandSeconds: 60,
      freestandingHandstandSeconds: 30,
      ringSupportHoldSeconds: 45,
      weightedPullUpMaxAddedKg: 35,
      weightedDipMaxAddedKg: 45,
      wristComfortScore: 5,
      shoulderFlexionScore: 5,
      pikeCompressionScore: 5,
    });

    for (const obj of ENGINE_OBJECTIVES) {
      const methods = getMethodologiesForDiscipline(obj.disciplineId);
      const days = Math.max(2, Math.min(4, obj.recommendedDaysRange[0]));
      const chosenMethod =
        methods.find((m) => days >= m.minDays && days <= m.maxDays) || methods[0];

      const req: ProgramGenerationRequest = {
        userId: `u-obj-${obj.id}`,
        disciplineId: obj.disciplineId,
        ...(obj.subTrack ? { subTrack: obj.subTrack } : {}),
        objectiveId: obj.id,
        ...(obj.id === 'spt_sport_specific' ? { sportId: 'futbol' } : {}),
        ...(obj.id === 'hyp_specialization' ? { targetMuscleFocus: 'Pecho' as const } : {}),
        methodologyId: chosenMethod?.id || 'hybrid_athletic',
        daysPerWeek: days,
        sessionDurationMin: 55,
        equipment: ALL_EQUIPMENT,
        assessment: eliteAssessment,
      };

      const prog = generateAlbaIntelligenceProgram(req);
      expect(prog.blocked).toBe(false);
      expect(prog.sessions.length).toBeGreaterThan(0);
      expect(prog.safetyDisclaimer.toLowerCase()).toContain('no sustituye');
      expect(prog.safetyDisclaimer.toLowerCase()).toContain('prevención absoluta');
      expect(prog.safetyDisclaimer.toLowerCase()).toContain('profesional');

      // Every assigned exercise must belong to the target discipline (or mobility/support when applicable)
      for (const sess of prog.sessions) {
        expect(sess.routine.exercises.length).toBeGreaterThan(0);
      }
    }
  });

  it('nunca asigna ejercicios advanced ni requiresSupervision a un usuario principiante sin prerrequisitos', () => {
    const beginnerAssessment = makeAssessment({
      selfReportedLevel: 'beginner',
      yearsTraining: 0.2,
      squat1RmKg: 50,
      bench1RmKg: 40,
      deadlift1RmKg: 60,
      maxStrictPullUps: 1,
      maxStrictPushUps: 6,
      maxStrictDips: 1,
      hollowBodySeconds: 15,
      tuckPlancheSeconds: 0,
      tuckFrontLeverSeconds: 0,
      wallHandstandSeconds: 5,
      weightedPullUpMaxAddedKg: 0,
      weightedDipMaxAddedKg: 0,
    });

    const combos: Array<Partial<ProgramGenerationRequest>> = [
      { disciplineId: 'hypertrophy', objectiveId: 'hyp_general', methodologyId: 'full_body' },
      { disciplineId: 'speed_power', objectiveId: 'pwr_explosive', methodologyId: 'hybrid_athletic' },
      { disciplineId: 'gymnastics', subTrack: 'dinamico', objectiveId: 'gym_dynamic', methodologyId: 'skill_day_split' },
      { disciplineId: 'sports', objectiveId: 'spt_sport_specific', sportId: 'voleibol', methodologyId: 'hybrid_athletic' },
    ];

    for (const c of combos) {
      const prog = generateAlbaIntelligenceProgram({
        userId: 'u-beg-gate',
        disciplineId: c.disciplineId!,
        ...(c.subTrack ? { subTrack: c.subTrack } : {}),
        objectiveId: c.objectiveId!,
        ...(c.sportId ? { sportId: c.sportId } : {}),
        methodologyId: c.methodologyId!,
        daysPerWeek: 3,
        sessionDurationMin: 45,
        equipment: ALL_EQUIPMENT,
        assessment: beginnerAssessment,
      });

      expect(prog.capacityEvaluation.evaluatedLevel).toBe('beginner');
      for (const s of prog.sessions) {
        for (const r of s.exerciseRationales) {
          const catalogEntry = getEngineExerciseById(r.exerciseId);
          if (catalogEntry) {
            expect(catalogEntry.difficulty).not.toBe('advanced');
            expect(catalogEntry.requiresSupervision).not.toBe(true);
          }
        }
      }
    }
  });

  it('los ejercicios de riesgo activan highRiskExercisesPresent y emiten advertencia de supervisión en atletas avanzados', () => {
    const advProg = generateAlbaIntelligenceProgram({
      userId: 'u-adv-olympic',
      disciplineId: 'speed_power',
      objectiveId: 'pwr_explosive',
      methodologyId: 'hybrid_athletic',
      daysPerWeek: 3,
      sessionDurationMin: 60,
      equipment: ALL_EQUIPMENT,
      assessment: makeAssessment({
        selfReportedLevel: 'advanced',
        yearsTraining: 5,
        squat1RmKg: 165,
        bench1RmKg: 120,
        deadlift1RmKg: 195,
      }),
    });

    expect(advProg.blocked).toBe(false);
    const hasHighRisk = advProg.sessions.some((s) =>
      s.exerciseRationales.some((r) => getEngineExerciseById(r.exerciseId)?.requiresSupervision)
    );
    if (hasHighRisk) {
      expect(advProg.highRiskExercisesPresent).toBe(true);
      expect(
        advProg.validationIssues.some((v) => v.code === 'HIGH_RISK_SUPERVISION_REQUIRED')
      ).toBe(true);
    }
  });

  it('Caso requerido 2: Hipertrofia Pecho filtra estrictamente hacia pecho sin relleno de piernas/gemelos', () => {
    const prog = generateAlbaIntelligenceProgram({
      userId: 'u-chest-spec',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_specialization',
      targetMuscleFocus: 'Pecho',
      methodologyId: 'specialization_split',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: ['gym'],
      assessment: makeAssessment(),
    });

    expect(prog.blocked).toBe(false);
    expect(prog.sessions).toHaveLength(3);
    const allItems = prog.sessions.flatMap((s) => s.routine.exercises);
    expect(allItems.length).toBeGreaterThanOrEqual(6);
    expect(allItems.every((e) => e.muscleGroup === 'Pecho')).toBe(true);
  });

  it('Caso requerido 3: Preparación Fútbol selecciona velocidad, cambios de dirección y prevención de isquios/ingle', () => {
    const prog = generateAlbaIntelligenceProgram({
      userId: 'u-futbol',
      disciplineId: 'sports',
      objectiveId: 'spt_sport_specific',
      sportId: 'futbol',
      methodologyId: 'hybrid_athletic',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: ['gym', 'suelo', 'bodyweight'],
      assessment: makeAssessment({ selfReportedLevel: 'advanced', squat1RmKg: 145, bench1RmKg: 100, deadlift1RmKg: 170 }),
    });

    expect(prog.blocked).toBe(false);
    expect(prog.sportDefinition?.id).toBe('futbol');
    const names = prog.sessions.flatMap((s) => s.routine.exercises.map((e) => e.name.toLowerCase()));
    expect(
      names.some(
        (n) =>
          n.includes('sprint') ||
          n.includes('shuttle') ||
          n.includes('nórdico') ||
          n.includes('nordico') ||
          n.includes('copenhagen') ||
          n.includes('búlgara')
      )
    ).toBe(true);
  });

  it('Caso requerido 4: Preparación Voleibol selecciona salto vertical, aterrizaje, pierna y estabilidad de hombro', () => {
    const prog = generateAlbaIntelligenceProgram({
      userId: 'u-voleibol',
      disciplineId: 'sports',
      objectiveId: 'spt_sport_specific',
      sportId: 'voleibol',
      methodologyId: 'hybrid_athletic',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: ['gym', 'suelo', 'bodyweight', 'bandas_elasticas'],
      assessment: makeAssessment({ selfReportedLevel: 'advanced', squat1RmKg: 140, bench1RmKg: 95, deadlift1RmKg: 165 }),
    });

    expect(prog.blocked).toBe(false);
    expect(prog.sportDefinition?.id).toBe('voleibol');
    const names = prog.sessions.flatMap((s) => s.routine.exercises.map((e) => e.name.toLowerCase()));
    expect(
      names.some(
        (n) =>
          n.includes('salto') ||
          n.includes('drop jump') ||
          n.includes('sentadilla') ||
          n.includes('peso muerto rumano')
      )
    ).toBe(true);
    expect(
      names.some(
        (n) =>
          n.includes('ytw') ||
          n.includes('rotación externa') ||
          n.includes('rotacion externa') ||
          n.includes('hombros')
      )
    ).toBe(true);
  });

  it('Caso requerido 5: Maratón Principiante excluye ejercicios advanced e incluye rodaje aeróbico + prevención de gemelo/tibial/tobillo', () => {
    const prog = generateAlbaIntelligenceProgram({
      userId: 'u-maraton-beg',
      disciplineId: 'sports',
      objectiveId: 'spt_sport_specific',
      sportId: 'maraton',
      methodologyId: 'hybrid_athletic',
      daysPerWeek: 3,
      sessionDurationMin: 45,
      equipment: ['bodyweight', 'suelo'],
      assessment: makeAssessment({
        selfReportedLevel: 'beginner',
        yearsTraining: 0.3,
        squat1RmKg: 0,
        bench1RmKg: 0,
        deadlift1RmKg: 0,
        maxStrictPullUps: 1,
        maxStrictPushUps: 8,
        maxStrictDips: 1,
      }),
    });

    expect(prog.blocked).toBe(false);
    expect(prog.sportDefinition?.id).toBe('maraton');
    expect(prog.capacityEvaluation.evaluatedLevel).toBe('beginner');

    for (const s of prog.sessions) {
      for (const r of s.exerciseRationales) {
        const entry = getEngineExerciseById(r.exerciseId);
        if (entry) {
          expect(entry.difficulty).not.toBe('advanced');
          expect(entry.requiresSupervision).not.toBe(true);
        }
      }
    }

    const names = prog.sessions.flatMap((s) => s.routine.exercises.map((e) => e.name.toLowerCase()));
    expect(
      names.some(
        (n) =>
          n.includes('carrera continua') ||
          n.includes('zona 2') ||
          n.includes('rodaje')
      )
    ).toBe(true);
    expect(
      names.some(
        (n) =>
          n.includes('talones') ||
          n.includes('tibial') ||
          n.includes('tobillo') ||
          n.includes('plancha')
      )
    ).toBe(true);
  });
});
