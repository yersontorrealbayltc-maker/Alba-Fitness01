import { describe, expect, it } from 'vitest';
import {
  analyzeProgramAdaptation,
  applyConfirmedProgramAdaptation,
  buildDeterministicTrainingExplanation,
  canApplyIntensificationToExercise,
  computeVolumeAndIntensity,
  ENGINE_EXERCISES,
  evaluateCapacityLevel,
  evaluateMesocycleStatus,
  evaluateSkillPrerequisites,
  findExerciseSubstitutes,
  generateAlbaIntelligenceProgram,
  getSkillById,
  serializeProgramToRecord,
  validateAndBuildAiProgramProposal,
  type InitialCapacityAssessment,
  type ProgramGenerationRequest,
} from '../index';
import type { AttendanceLog, LiftLog, WorkoutRoutine } from '../../types';

function makeAssessment(
  overrides: Partial<InitialCapacityAssessment> = {}
): InitialCapacityAssessment {
  return {
    selfReportedLevel: 'intermediate',
    yearsTraining: 2,
    bodyweightKg: 75,
    squat1RmKg: 105,
    bench1RmKg: 80,
    deadlift1RmKg: 130,
    maxStrictPullUps: 8,
    maxStrictPushUps: 22,
    maxStrictDips: 10,
    lSitHoldSeconds: 12,
    hollowBodySeconds: 35,
    plancheLeanSeconds: 20,
    tuckPlancheSeconds: 0,
    advTuckPlancheSeconds: 0,
    straddlePlancheSeconds: 0,
    tuckFrontLeverSeconds: 0,
    advTuckFrontLeverSeconds: 0,
    straddleFrontLeverSeconds: 0,
    wallHandstandSeconds: 20,
    freestandingHandstandSeconds: 0,
    ringSupportHoldSeconds: 20,
    weightedPullUpMaxAddedKg: 10,
    weightedDipMaxAddedKg: 15,
    wristComfortScore: 4,
    shoulderFlexionScore: 4,
    pikeCompressionScore: 3,
    limitations: [],
    fatigueStatus: 'normal',
    ...overrides,
  };
}

describe('Alba Intelligence Training Engine — 10 Mandatory Cases & Integrity', () => {
  it('Caso 1: Principiante en Musculación / Hipertrofia · Full Body 3d con calibración por marcas reales', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-case-1',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      methodologyId: 'full_body',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      equipment: ['gym'],
      assessment: makeAssessment({
        selfReportedLevel: 'beginner',
        yearsTraining: 0.2,
        squat1RmKg: 55,
        bench1RmKg: 42,
        deadlift1RmKg: 70,
        maxStrictPullUps: 2,
        maxStrictPushUps: 10,
      }),
    };

    const prog = generateAlbaIntelligenceProgram(req);
    expect(prog.blocked).toBe(false);
    expect(prog.capacityEvaluation.evaluatedLevel).toBe('beginner');
    expect(prog.sessions).toHaveLength(3);

    // Ensure sessions are NOT cloned across the 3 days
    const sessionSignatures = prog.sessions.map((s) =>
      s.routine.exercises.map((e) => e.name).join('|')
    );
    expect(new Set(sessionSignatures).size).toBeGreaterThan(1);

    // All 9 periodization fields populated
    expect(prog.periodization.macrocycleLabel.length).toBeGreaterThan(5);
    expect(prog.periodization.microcycleStructure.length).toBeGreaterThan(5);
    expect(prog.periodization.blockGoal.length).toBeGreaterThan(5);
    expect(prog.periodization.priorityCapacities.length).toBeGreaterThan(0);
    expect(prog.periodization.intensityDistribution.length).toBeGreaterThan(5);
    expect(prog.periodization.volumeDistribution.length).toBeGreaterThan(5);
    expect(prog.periodization.plannedProgression.length).toBeGreaterThan(5);
    expect(prog.periodization.deloadCriteria.length).toBeGreaterThan(5);
    expect(prog.periodization.evaluationCriteria.length).toBeGreaterThan(5);
  });

  it('Caso 2: Avanzado en Musculación · Arnold Split 6 días/semana', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-case-2',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_symmetry',
      methodologyId: 'arnold_split',
      daysPerWeek: 6,
      sessionDurationMin: 70,
      equipment: ['gym'],
      assessment: makeAssessment({
        selfReportedLevel: 'advanced',
        yearsTraining: 5,
        bodyweightKg: 80,
        squat1RmKg: 150,
        bench1RmKg: 115,
        deadlift1RmKg: 185,
        maxStrictPullUps: 16,
      }),
    };

    const prog = generateAlbaIntelligenceProgram(req);
    expect(prog.blocked).toBe(false);
    expect(prog.capacityEvaluation.evaluatedLevel).toBe('advanced');
    expect(prog.sessions).toHaveLength(6);
    expect(prog.sessions[0].dayRoleLabel).toContain('Pecho + Espalda');
    expect(prog.sessions[1].dayRoleLabel).toContain('Hombros + Brazos');
    expect(prog.sessions[2].dayRoleLabel).toContain('Piernas');
  });

  it('Caso 3: Calistenia Básica principiante buscando primeras dominadas (0 estrictas)', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-case-3',
      disciplineId: 'calisthenics',
      subTrack: 'basica',
      objectiveId: 'cal_bas_first_pullups',
      methodologyId: 'full_body',
      daysPerWeek: 3,
      sessionDurationMin: 45,
      equipment: ['barra_fija', 'suelo', 'bandas_elasticas'],
      assessment: makeAssessment({
        selfReportedLevel: 'intermediate', // Self-overestimated; should downgrade to beginner!
        maxStrictPullUps: 0,
        maxStrictPushUps: 5,
        maxStrictDips: 1,
        hollowBodySeconds: 15,
      }),
    };

    const prog = generateAlbaIntelligenceProgram(req);
    expect(prog.blocked).toBe(false);
    expect(prog.capacityEvaluation.evaluatedLevel).toBe('beginner');
    expect(prog.capacityEvaluation.downgradedFromSelfReport).toBe(true);

    const allNames = prog.sessions.flatMap((s) => s.routine.exercises.map((e) => e.name));
    expect(
      allNames.some(
        (n) =>
          n.toLowerCase().includes('remo') ||
          n.toLowerCase().includes('excéntricas') ||
          n.toLowerCase().includes('escapulares')
      )
    ).toBe(true);
    // Must not assign weighted pull-ups or advanced skills to someone with 0 pull-ups
    expect(allNames.some((n) => n.toLowerCase().includes('lastrad'))).toBe(false);
  });

  it('Caso 4: Calistenia Lastrada Intermedio enfocada en fondos lastrados vs bloqueo sin base', () => {
    const reqValid: ProgramGenerationRequest = {
      userId: 'u-case-4',
      disciplineId: 'weighted_calisthenics',
      objectiveId: 'wcal_dips',
      methodologyId: 'weighted_streetlifting',
      daysPerWeek: 3,
      sessionDurationMin: 60,
      equipment: ['barra_fija', 'paralelas', 'cinturon_lastre', 'gym'],
      assessment: makeAssessment({
        selfReportedLevel: 'intermediate',
        maxStrictPullUps: 10,
        maxStrictDips: 14,
        weightedDipMaxAddedKg: 30,
        weightedPullUpMaxAddedKg: 20,
      }),
    };

    const prog = generateAlbaIntelligenceProgram(reqValid);
    expect(prog.blocked).toBe(false);
    const weightedDipEx = prog.sessions
      .flatMap((s) => s.routine.exercises)
      .find((e) => e.name.toLowerCase().includes('fondos en paralelas lastrados'));
    expect(weightedDipEx).toBeDefined();
    expect(weightedDipEx?.restSeconds).toBeGreaterThanOrEqual(150);
    expect(weightedDipEx?.addedLoadKg).toBeGreaterThan(0);

    // Contradictory request: weighted calisthenics with <6 pull-ups and <8 dips must fail/block safely
    const reqInsufficient: ProgramGenerationRequest = {
      ...reqValid,
      assessment: makeAssessment({
        maxStrictPullUps: 2,
        maxStrictDips: 3,
        weightedDipMaxAddedKg: 0,
      }),
    };
    const blockedProg = generateAlbaIntelligenceProgram(reqInsufficient);
    expect(blockedProg.blocked).toBe(true);
    expect(blockedProg.validationIssues.some((i) => i.severity === 'error')).toBe(true);
  });

  it('Caso 5: Calistenia Skills hacia Full Planche — bloqueada/puente sin prerrequisitos y habilitada con base real', () => {
    const lowReq: ProgramGenerationRequest = {
      userId: 'u-case-5a',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      methodologyId: 'skill_day_split',
      daysPerWeek: 4,
      sessionDurationMin: 55,
      equipment: ['suelo', 'paralelas', 'barra_fija'],
      assessment: makeAssessment({
        selfReportedLevel: 'advanced',
        maxStrictDips: 8,
        plancheLeanSeconds: 10,
        tuckPlancheSeconds: 0,
        advTuckPlancheSeconds: 0,
        straddlePlancheSeconds: 0,
        wristComfortScore: 3,
      }),
    };

    const bridged = generateAlbaIntelligenceProgram(lowReq);
    expect(bridged.prerequisiteCheck.allowedTargetSkill).toBe(false);
    expect(bridged.prerequisiteCheck.missingPrerequisites.length).toBeGreaterThan(0);

    const readyPrereq = evaluateSkillPrerequisites(
      'skill_full_planche',
      makeAssessment({
        maxStrictPushUps: 32,
        maxStrictDips: 22,
        plancheLeanSeconds: 45,
        tuckPlancheSeconds: 20,
        advTuckPlancheSeconds: 12,
        straddlePlancheSeconds: 8,
        hollowBodySeconds: 45,
        wristComfortScore: 5,
      })
    );
    expect(readyPrereq.allowedTargetSkill).toBe(true);
  });

  it('Caso 6: Front Lever progresión y prerrequisitos escapulares', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-case-6',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_front_lever',
      methodologyId: 'skill_day_split',
      daysPerWeek: 4,
      sessionDurationMin: 50,
      equipment: ['barra_fija', 'anillas', 'suelo'],
      assessment: makeAssessment({
        maxStrictPullUps: 12,
        hollowBodySeconds: 40,
        tuckFrontLeverSeconds: 15,
        advTuckFrontLeverSeconds: 8,
      }),
    };

    const prog = generateAlbaIntelligenceProgram(req);
    expect(prog.blocked).toBe(false);
    expect(prog.sessions).toHaveLength(4);
    expect(prog.sessions.some((s) => s.routine.exercises.some((e) => e.name.toLowerCase().includes('front lever')))).toBe(true);
  });

  it('Caso 7: Gimnasia Artística · Flexibilidad activa y preparación articular (sin prometer prevención absoluta)', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-case-7',
      disciplineId: 'gymnastics',
      subTrack: 'flexibilidad',
      objectiveId: 'gym_flexibility',
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 45,
      equipment: ['suelo', 'barra_fija', 'bandas_elasticas'],
      assessment: makeAssessment({
        selfReportedLevel: 'intermediate',
        shoulderFlexionScore: 2,
        pikeCompressionScore: 2,
      }),
    };

    const prog = generateAlbaIntelligenceProgram(req);
    expect(prog.blocked).toBe(false);
    expect(prog.sessions).toHaveLength(3);
    expect(prog.safetyDisclaimer.toLowerCase()).toContain('no sustituye');
    expect(prog.safetyDisclaimer.toLowerCase()).toContain('prevención absoluta');
  });

  it('Caso 8: Gimnasia Artística · Anillas, estáticos y catálogo verificado Carusso/Carmona', () => {
    const carusso = getSkillById('skill_carusso_rings');
    const carmona = getSkillById('skill_carmona_rings');
    expect(carusso).toBeDefined();
    expect(carusso?.evidenceLevel).toBe('criterio_tecnico');
    expect(carusso?.variantDocumentation?.toLowerCase()).toContain('front lever');
    expect(carmona).toBeDefined();
    expect(carmona?.variantDocumentation?.toLowerCase()).toContain('back lever');

    const req: ProgramGenerationRequest = {
      userId: 'u-case-8',
      disciplineId: 'gymnastics',
      subTrack: 'aparatos',
      objectiveId: 'gym_apparatus',
      methodologyId: 'skill_day_split',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      equipment: ['anillas', 'suelo', 'barras_paralelas'],
      apparatusFocus: ['anillas', 'suelo'],
      assessment: makeAssessment({
        selfReportedLevel: 'intermediate',
        ringSupportHoldSeconds: 30,
        maxStrictPullUps: 10,
        maxStrictDips: 12,
      }),
    };

    const prog = generateAlbaIntelligenceProgram(req);
    expect(prog.blocked).toBe(false);
    expect(
      prog.sessions.some((s) =>
        s.routine.exercises.some((e) => e.name.toLowerCase().includes('anillas'))
      )
    ).toBe(true);
  });

  it('Caso 9: Equipamiento limitado (solo peso corporal/suelo) a 3 días/semana + sustituciones compatibles', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-case-9',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      methodologyId: 'full_body',
      daysPerWeek: 3,
      sessionDurationMin: 40,
      equipment: ['bodyweight', 'suelo'],
      assessment: makeAssessment({
        limitations: ['wrist_pain'],
      }),
    };

    const prog = generateAlbaIntelligenceProgram(req);
    expect(prog.blocked).toBe(false);
    expect(prog.sessions).toHaveLength(3);

    const subs = findExerciseSubstitutes({
      exerciseName: 'Flexiones estrictas (Push-ups)',
      muscleGroup: 'Pecho',
      equipment: ['bodyweight', 'suelo', 'paralelas'],
      limitations: ['wrist_pain'],
    });
    expect(subs.every((s) => !s.jointStress.includes('wrist_pain'))).toBe(true);
  });

  it('Caso 10: Retroalimentación y adaptación real — caída sostenida propone descarga con confirmación (1 sesión aislada NO dispara descarga)', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-case-10',
      disciplineId: 'strength',
      objectiveId: 'str_maximal',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      equipment: ['gym'],
      assessment: makeAssessment(),
    };
    const generated = generateAlbaIntelligenceProgram(req);
    const programRecord = serializeProgramToRecord('u-case-10', req, generated) as any;
    programRecord.createdAt = null;
    programRecord.updatedAt = null;

    const routines: WorkoutRoutine[] = generated.sessions.map((s) => ({
      ...s.routine,
      createdAt: null,
      updatedAt: null,
    }));

    const firstExName = routines[0].exercises[0].name;

    // 1 isolated drop -> should NOT trigger sustained_drop deload
    const isolatedDropLifts: LiftLog[] = [
      { id: 'l1', userId: 'u-case-10', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 100, sets: 4, reps: 5, dateKey: '2026-11-10', createdAt: null },
      { id: 'l2', userId: 'u-case-10', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 102.5, sets: 4, reps: 5, dateKey: '2026-11-14', createdAt: null },
      { id: 'l3', userId: 'u-case-10', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 85, sets: 4, reps: 4, dateKey: '2026-11-18', createdAt: null },
    ];
    const isolatedAnalysis = analyzeProgramAdaptation({
      program: programRecord,
      routines,
      liftLogs: isolatedDropLifts,
      attendanceLogs: [],
      todayKey: '2026-11-20',
    });
    expect(isolatedAnalysis.signals.some((s) => s.type === 'sustained_drop')).toBe(false);

    // 2 consecutive drops + fatigued logs -> SHOULD propose deload requiring user confirmation
    const sustainedDropLifts: LiftLog[] = [
      { id: 'l1', userId: 'u-case-10', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 100, sets: 4, reps: 5, dateKey: '2026-11-10', createdAt: null },
      { id: 'l2', userId: 'u-case-10', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 85, sets: 4, reps: 4, dateKey: '2026-11-14', createdAt: null },
      { id: 'l3', userId: 'u-case-10', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 80, sets: 4, reps: 4, dateKey: '2026-11-18', createdAt: null },
    ];
    const attendanceLogs: AttendanceLog[] = [
      { id: '2026-11-10', userId: 'u-case-10', dateKey: '2026-11-10', routineId: routines[0].id, routineName: routines[0].title, durationMinutes: 60, notes: '', feeling: 'optimo', createdAt: null },
      { id: '2026-11-14', userId: 'u-case-10', dateKey: '2026-11-14', routineId: routines[0].id, routineName: routines[0].title, durationMinutes: 60, notes: '', feeling: 'fatigado', createdAt: null },
      { id: '2026-11-18', userId: 'u-case-10', dateKey: '2026-11-18', routineId: routines[0].id, routineName: routines[0].title, durationMinutes: 60, notes: '', feeling: 'fatigado', createdAt: null },
    ];

    const sustainedAnalysis = analyzeProgramAdaptation({
      program: programRecord,
      routines,
      liftLogs: sustainedDropLifts,
      attendanceLogs,
      todayKey: '2026-11-20',
    });

    expect(sustainedAnalysis.hasSufficientData).toBe(true);
    expect(sustainedAnalysis.signals.some((s) => s.type === 'sustained_drop')).toBe(true);
    expect(sustainedAnalysis.proposal?.kind).toBe('deload');
    expect(sustainedAnalysis.proposal?.requiresUserConfirmation).toBe(true);

    // Apply confirmed adaptation -> creates v2 with reduced sets and descarga phase
    const applied = applyConfirmedProgramAdaptation({
      program: programRecord,
      routines,
      proposal: sustainedAnalysis.proposal!,
    });
    expect(applied.nextVersion.version).toBe(2);
    expect(applied.nextStatus).toBe('deload');
    expect(applied.updatedRoutines[0].phaseLabel).toBe('descarga');
    expect(applied.updatedRoutines[0].exercises[0].sets).toBeLessThan(
      routines[0].exercises[0].sets
    );

    // Deterministic explanation helper produces non-empty honest text
    const explanation = buildDeterministicTrainingExplanation(generated);
    expect(explanation.length).toBeGreaterThan(80);
  });

  it('Evaluación de nivel por rendimiento degrada autodeclaración inflada y valida contradicciones de split-días', () => {
    const evalRes = evaluateCapacityLevel(
      'strength',
      makeAssessment({
        selfReportedLevel: 'advanced',
        yearsTraining: 6,
        bodyweightKg: 80,
        squat1RmKg: 70,
        bench1RmKg: 50,
        deadlift1RmKg: 80,
      })
    );
    expect(evalRes.evaluatedLevel).toBe('beginner');
    expect(evalRes.downgradedFromSelfReport).toBe(true);

    const arnold2Days = generateAlbaIntelligenceProgram({
      userId: 'u-contradict',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      methodologyId: 'arnold_split',
      daysPerWeek: 2,
      sessionDurationMin: 50,
      equipment: ['gym'],
      assessment: makeAssessment({ selfReportedLevel: 'advanced', squat1RmKg: 150, bench1RmKg: 110, deadlift1RmKg: 180 }),
    });
    expect(
      arnold2Days.validationIssues.some((i) => i.code === 'SPLIT_DAYS_CONTRADICTION')
    ).toBe(true);
  });

  it('Diferencia objetivos distintos (Hipertrofia vs Fuerza Máxima vs Calistenia Skills) en volumen, descansos y selección', () => {
    const baseAssessment = makeAssessment({
      selfReportedLevel: 'intermediate',
      squat1RmKg: 130,
      bench1RmKg: 95,
      deadlift1RmKg: 155,
      maxStrictPullUps: 12,
      maxStrictDips: 15,
    });

    const hyp = generateAlbaIntelligenceProgram({
      userId: 'u-diff',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      equipment: ['gym'],
      assessment: baseAssessment,
    });

    const str = generateAlbaIntelligenceProgram({
      userId: 'u-diff',
      disciplineId: 'strength',
      objectiveId: 'str_maximal',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      equipment: ['gym'],
      assessment: baseAssessment,
    });

    const cal = generateAlbaIntelligenceProgram({
      userId: 'u-diff',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_handstand',
      methodologyId: 'skill_day_split',
      daysPerWeek: 4,
      sessionDurationMin: 50,
      equipment: ['suelo', 'paralelas', 'barra_fija'],
      assessment: baseAssessment,
    });

    expect(hyp.objectiveId).not.toBe(str.objectiveId);
    expect(hyp.sessions[0].routine.exercises[0].restSeconds).toBeLessThan(
      str.sessions[0].routine.exercises[0].restSeconds
    );
    expect(cal.sessions.some((s) => s.routine.exercises.some((e) => e.loadType === 'isometric'))).toBe(true);
    expect(hyp.periodization.intensityDistribution).not.toBe(str.periodization.intensityDistribution);
  });

  it('validateAndBuildAiProgramProposal rechaza IDs inventados, bloquea skills élite y lastre sin base, resuelve equipo/dolor y filtra estudios falsos', () => {
    const lowCapAssessment = makeAssessment({
      selfReportedLevel: 'beginner',
      maxStrictPullUps: 2,
      maxStrictDips: 3,
      maxStrictPushUps: 8,
      plancheLeanSeconds: 5,
      tuckPlancheSeconds: 0,
      advTuckPlancheSeconds: 0,
      straddlePlancheSeconds: 0,
      wristComfortScore: 2,
      limitations: ['wrist_pain'],
    });

    const result = validateAndBuildAiProgramProposal({
      userId: 'u-validator',
      assessment: lowCapAssessment,
      equipment: ['bodyweight', 'suelo', 'barra_fija'],
      proposal: {
        title: 'Plan IA con fallos intencionales',
        disciplineId: 'calisthenics',
        subTrack: 'skills',
        objectiveId: 'cal_skill_planche',
        methodologyId: 'full_body',
        daysPerWeek: 3,
        sessionDurationMin: 45,
        evidenceIds: ['study-schoenfeld-2017-volume', 'res_fake_doi_9999'],
        sessions: [
          {
            title: 'Día 1 Cloned',
            exercises: [
              { exerciseId: 'ex-inventado-alucinacion-123' },
              { exerciseId: 'cal-full-planche' },
              { exerciseId: 'wcal-weighted-pullup', addedLoadKg: 25 },
              { exerciseId: 'hyp-bench-press', weightKg: 90 }, // requires gym (barbell), user only has bodyweight/bar
              { exerciseId: 'cal-pushup-strict' }, // wrist_pain conflict -> should swap to wrist-friendly alt
            ],
          },
          {
            // Intentionally duplicate / empty to trigger anti-cloning & deterministic completion
            title: 'Día 2 Cloned',
            exercises: [
              { exerciseId: 'cal-full-planche' },
              { exerciseId: 'wcal-weighted-pullup', addedLoadKg: 20 },
              { exerciseId: 'cal-pushup-strict' },
            ],
          },
          {
            title: 'Día 3',
            exercises: [],
          },
        ],
      },
    });

    expect(result.valid).toBe(true);
    expect(result.rejectedExerciseIds).toContain('ex-inventado-alucinacion-123');
    expect(result.rejectedExerciseIds).toContain('cal-full-planche');
    expect(result.acceptedEvidenceIds).toEqual(['study-schoenfeld-2017-volume']);
    expect(result.repairsApplied.length).toBeGreaterThan(0);

    const allEx = result.program.sessions.flatMap((s) => s.routine.exercises);
    // Must never contain hallucinated or elite unmet full planche or barbell bench press
    expect(allEx.some((e) => e.name.toLowerCase().includes('full planche'))).toBe(false);
    expect(allEx.some((e) => e.name.toLowerCase().includes('press banca'))).toBe(false);
    // Weighted pull-up must have 0 added load because pull-ups < 6 & dips < 8
    const pullUpItems = allEx.filter((e) => e.name.toLowerCase().includes('dominadas'));
    for (const item of pullUpItems) {
      expect(item.addedLoadKg || 0).toBe(0);
    }
    // Weekly sessions must NOT all be identical clones
    const sigs = result.program.sessions.map((s) => s.routine.exercises.map((e) => e.name).join('|'));
    expect(new Set(sigs).size).toBeGreaterThan(1);
  });

  it('evaluateMesocycleStatus clasifica correctamente las 5 fases del mesociclo (Adaptación, Acumulación, Intensificación, Pico, Descarga)', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-meso',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      equipment: ['gym'],
      assessment: makeAssessment(),
    };
    const generated = generateAlbaIntelligenceProgram(req);
    const programRecord = serializeProgramToRecord('u-meso', req, generated) as any;

    const adapt = evaluateMesocycleStatus({
      program: programRecord,
      relevantAttendance: [{ dateKey: '2026-11-27' }, { dateKey: '2026-11-28' }],
      relevantLifts: [],
      todayKey: '2026-11-28',
    });
    expect(adapt.phase).toBe('adaptacion');

    const accum = evaluateMesocycleStatus({
      program: programRecord,
      relevantAttendance: Array.from({ length: 6 }, (_, i) => ({
        dateKey: `2026-11-${String(18 + i).padStart(2, '0')}`,
      })),
      relevantLifts: [],
      todayKey: '2026-11-28',
    });
    expect(accum.phase).toBe('acumulacion');

    const intensificacion = evaluateMesocycleStatus({
      program: programRecord,
      relevantAttendance: Array.from({ length: 14 }, (_, i) => ({
        dateKey: `2026-11-${String(1 + i).padStart(2, '0')}`,
      })),
      relevantLifts: [],
      todayKey: '2026-11-28',
    });
    expect(intensificacion.phase).toBe('intensificacion');

    const pico = evaluateMesocycleStatus({
      program: programRecord,
      relevantAttendance: Array.from({ length: 24 }, (_, i) => ({
        dateKey: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`,
      })),
      relevantLifts: [],
      todayKey: '2026-11-28',
    });
    expect(pico.phase).toBe('pico');

    const descarga = evaluateMesocycleStatus({
      program: { ...programRecord, status: 'deload' },
      relevantAttendance: [{ dateKey: '2026-11-27' }],
      relevantLifts: [],
      todayKey: '2026-11-28',
    });
    expect(descarga.phase).toBe('descarga');
  });

  it('analyzeProgramAdaptation ignora sesiones exploratorias o en revisión para no contaminar adaptaciones', () => {
    const req: ProgramGenerationRequest = {
      userId: 'u-anticontam',
      disciplineId: 'strength',
      objectiveId: 'str_maximal',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      equipment: ['gym'],
      assessment: makeAssessment({ squat1RmKg: 140, bench1RmKg: 100, deadlift1RmKg: 160 }),
    };
    const generated = generateAlbaIntelligenceProgram(req);
    const programRecord = serializeProgramToRecord('u-anticontam', req, generated) as any;
    const routines: WorkoutRoutine[] = generated.sessions.map((s) => ({
      ...s.routine,
      createdAt: null,
      updatedAt: null,
    }));
    const firstExName = routines[0].exercises[0].name;

    const contaminatedLifts: LiftLog[] = [
      { id: 'c1', userId: 'u-anticontam', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 100, sets: 4, reps: 5, notes: '[Estado: En revisión] prueba rapida', dateKey: '2026-11-10', createdAt: null },
      { id: 'c2', userId: 'u-anticontam', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 60, sets: 4, reps: 4, notes: '[Estado: En revisión]', dateKey: '2026-11-14', createdAt: null },
      { id: 'c3', userId: 'u-anticontam', exerciseName: firstExName, muscleGroup: 'Piernas', weightKg: 50, sets: 4, reps: 4, notes: 'exploracion', dateKey: '2026-11-18', createdAt: null },
    ];
    const contaminatedAttendance: AttendanceLog[] = [
      { id: 'a1', userId: 'u-anticontam', dateKey: '2026-11-10', routineId: routines[0].id, routineName: routines[0].title, durationMinutes: 1, notes: 'prueba rapida', feeling: 'fatigado', createdAt: null },
      { id: 'a2', userId: 'u-anticontam', dateKey: '2026-11-14', routineId: routines[0].id, routineName: routines[0].title, durationMinutes: 10, notes: '[Estado: En revisión]', feeling: 'fatigado', createdAt: null },
      { id: 'a3', userId: 'u-anticontam', dateKey: '2026-11-18', routineId: routines[0].id, routineName: routines[0].title, durationMinutes: 2, notes: 'exploracion', feeling: 'fatigado', createdAt: null },
    ];

    const analysis = analyzeProgramAdaptation({
      program: programRecord,
      routines,
      liftLogs: contaminatedLifts,
      attendanceLogs: contaminatedAttendance,
      todayKey: '2026-11-20',
    });

    expect(analysis.analyzedSessionsCount).toBe(0);
    expect(analysis.analyzedLiftLogsCount).toBe(0);
    expect(analysis.hasSufficientData).toBe(false);
    expect(analysis.proposal).toBeNull();
  });

  it('protocolos de intensificación respetan límites semanales y bloquean principiantes, descarga, skills y básicos axiales', () => {
    const beginnerHyp = computeVolumeAndIntensity({
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      level: 'beginner',
      daysPerWeek: 3,
      sessionDurationMin: 55,
      assessment: makeAssessment({ selfReportedLevel: 'beginner' }),
    });
    expect(beginnerHyp.intensificationRecommendation.allowed).toBe(false);
    expect(beginnerHyp.intensificationRecommendation.protocol).toBe('none');
    expect(beginnerHyp.intensificationRecommendation.maxWeeklyAcceleratedSets).toBe(0);

    const deloadHyp = computeVolumeAndIntensity({
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      level: 'advanced',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      assessment: makeAssessment({ fatigueStatus: 'fatigued' }),
    });
    expect(deloadHyp.intensificationRecommendation.allowed).toBe(false);
    expect(deloadHyp.intensificationRecommendation.protocol).toBe('none');

    const skillsPlan = computeVolumeAndIntensity({
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      level: 'advanced',
      daysPerWeek: 4,
      sessionDurationMin: 55,
      assessment: makeAssessment(),
    });
    expect(skillsPlan.intensificationRecommendation.allowed).toBe(false);

    const advHyp = computeVolumeAndIntensity({
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_general',
      level: 'advanced',
      daysPerWeek: 5,
      sessionDurationMin: 60,
      assessment: makeAssessment({ selfReportedLevel: 'advanced' }),
    });
    expect(advHyp.intensificationRecommendation.allowed).toBe(true);
    expect(advHyp.intensificationRecommendation.maxWeeklyAcceleratedSets).toBeLessThanOrEqual(4);

    const squat = ENGINE_EXERCISES.find((e) => e.id === 'ex-back-squat');
    const curl = ENGINE_EXERCISES.find((e) => e.id === 'ex-leg-curl');
    if (squat) {
      expect(canApplyIntensificationToExercise(squat, advHyp.intensificationRecommendation)).toBe(false);
    }
    if (curl) {
      expect(canApplyIntensificationToExercise(curl, advHyp.intensificationRecommendation)).toBe(true);
    }

    const advStr = computeVolumeAndIntensity({
      disciplineId: 'strength',
      objectiveId: 'str_maximal',
      level: 'advanced',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      assessment: makeAssessment({ selfReportedLevel: 'advanced' }),
    });
    expect(advStr.intensificationRecommendation.protocol).toBe('cluster');
    expect(advStr.intensificationRecommendation.maxWeeklyAcceleratedSets).toBe(2);
  });

  it('Planche + Front Lever: reparte volumen 60/40 (y 50/25/25 con tope 2 secundarios), evalúa cada habilidad por separado y cubre 4 modalidades con criterios de avance', () => {
    const plancheSkill = getSkillById('skill_full_planche');
    const flSkill = getSkillById('skill_front_lever');
    expect(plancheSkill?.progressionSteps.length).toBeGreaterThanOrEqual(7);
    expect(flSkill?.progressionSteps.length).toBeGreaterThanOrEqual(6);
    expect(
      plancheSkill?.progressionSteps.every((s) => (s.advancementCriteria || []).length > 0)
    ).toBe(true);
    expect(
      flSkill?.progressionSteps.every((s) => (s.advancementCriteria || []).length > 0)
    ).toBe(true);

    // Confirm catalog covers all 4 modalities for both Planche and Front Lever
    for (const skillId of ['skill_full_planche', 'skill_front_lever'] as const) {
      const mods = new Set(
        ENGINE_EXERCISES.filter((e) => e.skillId === skillId).map((e) => e.modality)
      );
      expect(mods.has('isometric')).toBe(true);
      expect(mods.has('negative')).toBe(true);
      expect(mods.has('dynamic')).toBe(true);
      expect(mods.has('accessory')).toBe(true);
    }

    const reqDual: ProgramGenerationRequest = {
      userId: 'u-planche-fl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      secondaryObjectiveIds: ['cal_skill_front_lever'],
      methodologyId: 'skill_day_split',
      daysPerWeek: 4,
      sessionDurationMin: 65,
      equipment: ['suelo', 'paralelas', 'barra_fija', 'anillas', 'bandas_elasticas', 'home_dumbbells'],
      assessment: makeAssessment({
        selfReportedLevel: 'intermediate',
        maxStrictPullUps: 12,
        maxStrictDips: 14,
        maxStrictPushUps: 28,
        hollowBodySeconds: 45,
        perSkillEvaluations: {
          cal_skill_planche: {
            objectiveId: 'cal_skill_planche',
            skillId: 'skill_full_planche',
            level: 'foundation',
            holdSeconds: 20,
          },
          cal_skill_front_lever: {
            objectiveId: 'cal_skill_front_lever',
            skillId: 'skill_front_lever',
            level: 'adv_tuck',
            holdSeconds: 12,
          },
        },
      }),
    };

    const dualProg = generateAlbaIntelligenceProgram(reqDual);
    expect(dualProg.blocked).toBe(false);
    expect(dualProg.objectiveAllocations).toHaveLength(2);
    expect(dualProg.objectiveAllocations?.[0].sharePct).toBe(60);
    expect(dualProg.objectiveAllocations?.[1].sharePct).toBe(40);
    expect(dualProg.coverageGaps).toEqual([]);

    // Per-skill evaluations reflect independent levels and advancement criteria
    expect(dualProg.skillEvaluations).toHaveLength(2);
    const plancheEval = dualProg.skillEvaluations?.find((e) => e.objectiveId === 'cal_skill_planche');
    const flEval = dualProg.skillEvaluations?.find((e) => e.objectiveId === 'cal_skill_front_lever');
    expect(plancheEval?.advancementCriteria.length).toBeGreaterThan(0);
    expect(flEval?.advancementCriteria.length).toBeGreaterThan(0);
    expect(plancheEval?.assignedStepId).not.toBe(flEval?.assignedStepId);

    // Every generated exercise explicitly states which objective & modality it serves
    const allItems = dualProg.sessions.flatMap((s) => s.routine.exercises);
    expect(allItems.length).toBeGreaterThanOrEqual(8);
    expect(allItems.every((ex) => Boolean(ex.targetCapability && ex.targetCapability.length > 0))).toBe(true);
    expect(allItems.some((ex) => ex.targetCapability?.includes('Planche'))).toBe(true);
    expect(allItems.some((ex) => ex.targetCapability?.includes('Front Lever'))).toBe(true);

    // Both skills receive exercises across the week respecting 60/40 weighting
    const plancheExCount = allItems.filter((ex) => ex.targetCapability?.includes('Planche')).length;
    const flExCount = allItems.filter((ex) => ex.targetCapability?.includes('Front Lever')).length;
    expect(plancheExCount).toBeGreaterThanOrEqual(flExCount);
    expect(flExCount).toBeGreaterThan(0);

    // 1 primary + 3 secondary passed -> capped at 2 secondary with 50/25/25 split
    const tripleProg = generateAlbaIntelligenceProgram({
      ...reqDual,
      secondaryObjectiveIds: ['cal_skill_front_lever', 'cal_skill_handstand', 'hyp_general'],
    });
    expect(tripleProg.objectiveAllocations).toHaveLength(3);
    expect(tripleProg.objectiveAllocations?.map((o) => o.sharePct)).toEqual([50, 25, 25]);
    expect(
      tripleProg.validationIssues.some((i) => i.code === 'SECONDARY_OBJECTIVES_CAPPED')
    ).toBe(true);
  });

  it('Planche + Front Lever sin relleno: reporta huecos honestos cuando faltan barra/anillas o hay dolor articular sin inyectar ejercicios ajenos', () => {
    const restrictedProg = generateAlbaIntelligenceProgram({
      userId: 'u-no-bar-planche-fl',
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skill_planche',
      secondaryObjectiveIds: ['cal_skill_front_lever'],
      methodologyId: 'skill_day_split',
      daysPerWeek: 3,
      sessionDurationMin: 50,
      equipment: ['suelo', 'paralelas'], // No fixed bar, no rings, no dumbbells
      assessment: makeAssessment({
        maxStrictPullUps: 10,
        maxStrictDips: 12,
        limitations: ['elbow_tendonitis'],
        perSkillEvaluations: {
          cal_skill_planche: {
            objectiveId: 'cal_skill_planche',
            skillId: 'skill_full_planche',
            level: 'tuck',
            hasPain: true,
            painNotes: 'Molestia leve en epicóndilo derecho',
          },
          cal_skill_front_lever: {
            objectiveId: 'cal_skill_front_lever',
            skillId: 'skill_front_lever',
            level: 'tuck',
          },
        },
      }),
    });

    expect(restrictedProg.blocked).toBe(false);
    expect(restrictedProg.coverageGaps?.length).toBeGreaterThan(0);
    expect(
      restrictedProg.coverageGaps?.some(
        (g) => g.includes('Front Lever') && g.includes('sin barra fija ni anillas')
      )
    ).toBe(true);

    // Honest pain warning preserved per skill
    const plancheReport = restrictedProg.skillEvaluations?.find(
      (e) => e.objectiveId === 'cal_skill_planche'
    );
    expect(plancheReport?.painWarning).toContain('Molestia leve en epicóndilo derecho');

    // Never injects unrelated filler like Squats, Bench Press, Bicep Curl, or Running
    const allNames = restrictedProg.sessions
      .flatMap((s) => s.routine.exercises.map((e) => e.name.toLowerCase()));
    expect(allNames.some((n) => n.includes('sentadilla') || n.includes('press de banca'))).toBe(false);
    expect(allNames.some((n) => n.includes('carrera') || n.includes('curl de bíceps'))).toBe(false);
  });
});

