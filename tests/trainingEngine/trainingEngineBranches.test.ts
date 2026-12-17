import { describe, expect, it, vi, beforeEach } from 'vitest';
import { computeVolumeAndIntensity } from '../../src/trainingEngine/volumeIntensityEngine';
import { validateAndBuildAiProgramProposal } from '../../src/trainingEngine/aiProgramProposalValidator';
import {
  analyzeProgramAdaptation,
  applyConfirmedProgramAdaptation,
  evaluateMesocycleStatus,
} from '../../src/trainingEngine/progressionAndAdaptationEngine';
import { generateAlbaIntelligenceProgram } from '../../src/trainingEngine/selectionEngine';
import type { InitialCapacityAssessment } from '../../src/trainingEngine/types';
import type { AttendanceLog, LiftLog, TrainingProgramRecord, WorkoutRoutine } from '../../src/types';

const mockFirebaseState: { currentUser: any } = { currentUser: null };
vi.mock('../../src/firebase', () => ({
  auth: {
    get currentUser() {
      return mockFirebaseState.currentUser;
    },
  },
}));

import {
  buildDeterministicTrainingExplanation,
  requestTrainingProgramExplanation,
} from '../../src/trainingEngine/trainingAiService';

function baseAssessment(overrides: Partial<InitialCapacityAssessment> = {}): InitialCapacityAssessment {
  return {
    selfReportedLevel: 'intermediate',
    yearsTraining: 2,
    bodyweightKg: 74,
    maxStrictPullUps: 10,
    maxStrictPushUps: 30,
    maxStrictDips: 14,
    lSitHoldSeconds: 15,
    hollowBodySeconds: 30,
    plancheLeanSeconds: 20,
    tuckPlancheSeconds: 0,
    advTuckPlancheSeconds: 0,
    straddlePlancheSeconds: 0,
    tuckFrontLeverSeconds: 0,
    advTuckFrontLeverSeconds: 0,
    straddleFrontLeverSeconds: 0,
    wallHandstandSeconds: 30,
    freestandingHandstandSeconds: 12,
    ringSupportHoldSeconds: 30,
    weightedPullUpMaxAddedKg: 15,
    weightedDipMaxAddedKg: 20,
    wristComfortScore: 4,
    shoulderFlexionScore: 4,
    pikeCompressionScore: 4,
    fatigueStatus: 'normal',
    limitations: [],
    priorityMuscles: ['Pecho', 'Espalda'],
    ...overrides,
  };
}

describe('trainingAiService', () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    mockFirebaseState.currentUser = null;
    globalThis.fetch = origFetch;
  });

  it('builds deterministic explanation and handles offline / authenticated / error paths', async () => {
    const program = generateAlbaIntelligenceProgram({
      userId: 'u1',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_global',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 55,
      equipment: ['gym'],
      assessment: baseAssessment(),
    });

    const text = buildDeterministicTrainingExplanation(program);
    expect(text).toContain('Objetivo de bloque:');
    expect(text).toContain('Criterio de progresión:');

    // Unauthenticated -> local deterministic
    const noAuthRes = await requestTrainingProgramExplanation(program);
    expect(noAuthRes.usedLiveGemini).toBe(false);
    expect(noAuthRes.modelUsed).toBe('deterministic_engine');

    // Authenticated + 200 OK
    mockFirebaseState.currentUser = { getIdToken: vi.fn(async () => 'tok-123') };
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: true, explanation: 'Explicación Gemini verificada', modelUsed: 'gemini-4-hydrogen' }),
        { status: 200 }
      )
    ) as any;
    const okRes = await requestTrainingProgramExplanation(program);
    expect(okRes.usedLiveGemini).toBe(true);
    expect(okRes.explanation).toBe('Explicación Gemini verificada');

    // Authenticated + non-OK server error
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false, error: 'Servicio ocupado' }), { status: 503 })
    ) as any;
    const errRes = await requestTrainingProgramExplanation(program);
    expect(errRes.usedLiveGemini).toBe(false);
    expect(errRes.honestStatusNote).toBe('Servicio ocupado');

    // Network exception fallback
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('offline')) as any;
    const netRes = await requestTrainingProgramExplanation(program);
    expect(netRes.usedLiveGemini).toBe(false);
    expect(netRes.honestStatusNote).toContain('sin conexión');
  });
});

describe('volumeIntensityEngine branches', () => {
  it('covers all specialized discipline and objective prescriptions', () => {
    const fatigued = baseAssessment({
      fatigueStatus: 'fatigued',
      maxStrictPullUps: 0,
      weightedPullUpMaxAddedKg: 0,
      weightedDipMaxAddedKg: 0,
    });

    const wCal = computeVolumeAndIntensity({
      disciplineId: 'weighted_calisthenics',
      objectiveId: 'wc_strength',
      level: 'advanced',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      assessment: baseAssessment(),
    });
    expect(wCal.primarySetsPerExercise).toBe(5);
    expect(wCal.loadPercentageNote).toContain('77–88%');

    const wCalDeload = computeVolumeAndIntensity({
      disciplineId: 'weighted_calisthenics',
      objectiveId: 'wc_strength',
      level: 'intermediate',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      assessment: fatigued,
    });
    expect(wCalDeload.deloadApplied).toBe(true);
    expect(wCalDeload.loadPercentageNote).toContain('calibración de lastre');

    const strength = computeVolumeAndIntensity({
      disciplineId: 'strength',
      objectiveId: 'str_max',
      level: 'advanced',
      daysPerWeek: 4,
      sessionDurationMin: 60,
      assessment: baseAssessment(),
    });
    expect(strength.primaryRepRange).toBe('3-5');

    const skills = computeVolumeAndIntensity({
      disciplineId: 'calisthenics',
      subTrack: 'skills',
      objectiveId: 'cal_skills',
      level: 'beginner',
      daysPerWeek: 3,
      sessionDurationMin: 50,
      assessment: baseAssessment(),
    });
    expect(skills.isometricHoldSeconds).toBe(18);

    const basicCalZeroPull = computeVolumeAndIntensity({
      disciplineId: 'calisthenics',
      objectiveId: 'cal_basic',
      level: 'beginner',
      daysPerWeek: 3,
      sessionDurationMin: 45,
      assessment: fatigued,
    });
    expect(basicCalZeroPull.primaryRepRange).toContain('exc./asist.');

    const gymFlex = computeVolumeAndIntensity({
      disciplineId: 'gymnastics',
      subTrack: 'flexibilidad',
      objectiveId: 'gym_flex',
      level: 'intermediate',
      daysPerWeek: 3,
      sessionDurationMin: 45,
      assessment: baseAssessment(),
    });
    expect(gymFlex.primaryRepRange).toBe('30-40s');

    const speed = computeVolumeAndIntensity({
      disciplineId: 'speed_power',
      objectiveId: 'sp_explosive',
      level: 'intermediate',
      daysPerWeek: 3,
      sessionDurationMin: 50,
      assessment: baseAssessment(),
    });
    expect(speed.targetRir).toBe(3);

    for (const objectiveId of ['hyp_upper', 'hyp_lower', 'hyp_specialization', 'hyp_powerbuilding']) {
      const hyp = computeVolumeAndIntensity({
        disciplineId: 'hypertrophy',
        objectiveId,
        level: 'intermediate',
        daysPerWeek: 4,
        sessionDurationMin: objectiveId === 'hyp_upper' ? 35 : 80,
        assessment: baseAssessment(),
      });
      expect(hyp.weeklySetsPerMuscle.Pecho).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('aiProgramProposalValidator repairs and gates', () => {
  it('repairs unknown discipline/objective/methodology, rejects missing IDs, substitutes conflicts, and fills sessions', () => {
    const res = validateAndBuildAiProgramProposal({
      userId: 'u-ai',
      equipment: ['bodyweight'],
      assessment: baseAssessment({
        maxStrictPullUps: 2,
        maxStrictDips: 3,
        tuckPlancheSeconds: 0,
        limitations: ['shoulder_impingement'],
        avoidedExerciseNames: ['Flexiones'],
      }),
      proposal: {
        disciplineId: 'unknown_disc',
        objectiveId: 'invalid_obj',
        methodologyId: 'invalid_meth',
        daysPerWeek: 3,
        sessionDurationMin: 45,
        evidenceIds: ['schoenfeld-2017-volume', 'fake-hallucinated-paper-99'],
        sessions: [
          {
            title: 'Día 1 IA',
            exercises: [
              { exerciseId: 'does_not_exist_999', sets: 4, reps: '8' },
              { exerciseId: 'weighted-pullup', sets: 4, reps: '5', addedLoadKg: 25 },
              { exerciseId: 'straddle-planche', sets: 5, holdSeconds: 10 },
              { exerciseId: 'barbell-bench-press', sets: 4, weightKg: 100 },
            ],
          },
          // Identical exercises to session 1 triggers clone differentiation or incomplete fill
          {
            title: 'Día 2 IA vacío',
            exercises: [],
          },
        ],
      },
    });

    expect(res.valid).toBe(true);
    expect(res.rejectedExerciseIds).toContain('does_not_exist_999');
    expect(res.acceptedEvidenceIds).not.toContain('fake-hallucinated-paper-99');
    expect(res.repairsApplied.length).toBeGreaterThan(2);
    expect(res.program.sessions.length).toBe(3);
  });

  it('prevents cloned sessions across the week', () => {
    const res = validateAndBuildAiProgramProposal({
      userId: 'u-clone',
      equipment: ['gym'],
      assessment: baseAssessment(),
      proposal: {
        disciplineId: 'hypertrophy',
        objectiveId: 'hyp_global',
        methodologyId: 'fullbody',
        daysPerWeek: 2,
        sessionDurationMin: 50,
        sessions: [
          {
            title: 'S1',
            exercises: [
              { exerciseId: 'barbell-bench-press', sets: 3, weightKg: 80 },
              { exerciseId: 'barbell-row', sets: 3, weightKg: 70 },
              { exerciseId: 'barbell-back-squat', sets: 3, weightKg: 100 },
            ],
          },
          {
            title: 'S2 clonada',
            exercises: [
              { exerciseId: 'barbell-bench-press', sets: 3, weightKg: 80 },
              { exerciseId: 'barbell-row', sets: 3, weightKg: 70 },
              { exerciseId: 'barbell-back-squat', sets: 3, weightKg: 100 },
            ],
          },
        ],
      },
    });

    expect(res.repairsApplied.some((r) => r.includes('clonados'))).toBe(true);
    expect(res.program.sessions).toHaveLength(2);
  });
});

describe('progressionAndAdaptationEngine', () => {
  const program: TrainingProgramRecord = {
    id: 'prog-1',
    userId: 'u1',
    title: 'Bloque Fuerza',
    disciplineId: 'strength',
    objectiveId: 'str_max',
    objectiveLabel: 'Fuerza máxima',
    methodologyId: 'upper_lower',
    methodologyLabel: 'Torso/Pierna',
    evaluatedLevel: 'intermediate',
    daysPerWeek: 4,
    sessionDurationMin: 60,
    status: 'active',
    currentVersion: 1,
    equipmentProfileJson: '["gym"]',
    periodizationJson: JSON.stringify({ durationWeeks: 6, mesocyclePhase: 'acumulacion' }),
    sessionsSummaryJson: '[]',
    versionsJson: JSON.stringify([{ version: 1 }]),
    assessmentJson: '{}',
  };

  const routines: WorkoutRoutine[] = [
    {
      id: 'rt-1',
      userId: 'u1',
      title: 'Torso',
      focus: 'strength',
      discipline: 'strength',
      phaseLabel: 'acumulacion',
      scheduledDays: ['lun', 'jue'],
      estimatedMinutes: 60,
      assignedByCoach: false,
      programId: 'prog-1',
      exercises: [
        { id: 'e1', name: 'Press Banca', muscleGroup: 'Pecho', sets: 4, reps: '5', weightKg: 100, loadType: 'external_load', restSeconds: 180 },
        { id: 'e2', name: 'Dominada Lastrada', muscleGroup: 'Espalda', sets: 4, reps: '5', weightKg: 15, addedLoadKg: 15, loadType: 'weighted_bodyweight', restSeconds: 150 },
        { id: 'e3', name: 'L-Sit', muscleGroup: 'Core', sets: 3, reps: '15s', weightKg: 0, loadType: 'isometric', holdSeconds: 15, restSeconds: 90 },
      ],
    },
  ];

  it('evaluates mesocycle phases correctly', () => {
    expect(
      evaluateMesocycleStatus({
        program: { ...program, status: 'deload' },
        relevantAttendance: [],
        relevantLifts: [],
        todayKey: '2026-03-10',
      }).phase
    ).toBe('descarga');

    expect(
      evaluateMesocycleStatus({
        program: { ...program, periodizationJson: 'bad-json' },
        relevantAttendance: [{ dateKey: '2026-03-08' }],
        relevantLifts: [],
        todayKey: '2026-03-10',
      }).phase
    ).toBe('adaptacion');

    expect(
      evaluateMesocycleStatus({
        program,
        relevantAttendance: Array.from({ length: 14 }, (_, i) => ({ dateKey: `2026-02-${String(10 + i).padStart(2, '0')}` })),
        relevantLifts: [],
        todayKey: '2026-03-10',
      }).phase
    ).toBe('intensificacion');

    expect(
      evaluateMesocycleStatus({
        program,
        relevantAttendance: Array.from({ length: 24 }, (_, i) => ({ dateKey: `2026-02-${String((i % 28) + 1).padStart(2, '0')}` })),
        relevantLifts: [],
        todayKey: '2026-03-10',
      }).phase
    ).toBe('pico');
  });

  it('detects insufficient data, sustained drop (deload), plateau, progression_ready, and low adherence', () => {
    const insufficient = analyzeProgramAdaptation({
      program,
      routines,
      attendanceLogs: [{ id: 'a1', userId: 'u1', dateKey: '2026-03-01', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 50, notes: '' }],
      liftLogs: [],
      todayKey: '2026-03-10',
    });
    expect(insufficient.hasSufficientData).toBe(false);
    expect(insufficient.proposal).toBeNull();

    // Sustained drop + consecutive fatigued -> deload proposal + low adherence (old dates)
    const dropAtt: AttendanceLog[] = [
      { id: 'a1', userId: 'u1', dateKey: '2026-01-01', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 50, notes: '', feeling: 'optimo' },
      { id: 'a2', userId: 'u1', dateKey: '2026-01-03', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 50, notes: '', feeling: 'fatigado' },
      { id: 'a3', userId: 'u1', dateKey: '2026-01-05', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 50, notes: '', feeling: 'fatigado' },
      { id: 'a4', userId: 'u1', dateKey: '2026-01-08', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 50, notes: '', feeling: 'fatigado' },
    ];
    const dropLifts: LiftLog[] = [
      { id: 'l1', userId: 'u1', exerciseName: 'Press Banca', muscleGroup: 'Pecho', weightKg: 100, sets: 3, reps: 5, notes: '', dateKey: '2026-01-01' },
      { id: 'l2', userId: 'u1', exerciseName: 'Press Banca', muscleGroup: 'Pecho', weightKg: 85, sets: 3, reps: 5, notes: '', dateKey: '2026-01-05' },
      { id: 'l3', userId: 'u1', exerciseName: 'Press Banca', muscleGroup: 'Pecho', weightKg: 82, sets: 3, reps: 5, notes: '', dateKey: '2026-01-08' },
    ];
    const dropAnalysis = analyzeProgramAdaptation({
      program,
      routines,
      attendanceLogs: dropAtt,
      liftLogs: dropLifts,
      todayKey: '2026-03-10',
    });
    expect(dropAnalysis.proposal?.kind).toBe('deload');
    expect(dropAnalysis.signals.some((s) => s.type === 'sustained_drop')).toBe(true);
    expect(dropAnalysis.signals.some((s) => s.type === 'overload_risk')).toBe(true);
    expect(dropAnalysis.signals.some((s) => s.type === 'low_adherence')).toBe(true);

    // Plateau
    const recentAtt: AttendanceLog[] = [
      { id: 'a1', userId: 'u1', dateKey: '2026-03-04', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 55, notes: '', feeling: 'exigente' },
      { id: 'a2', userId: 'u1', dateKey: '2026-03-06', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 55, notes: '', feeling: 'exigente' },
      { id: 'a3', userId: 'u1', dateKey: '2026-03-08', routineId: 'rt-1', routineName: 'Torso', durationMinutes: 55, notes: '', feeling: 'exigente' },
    ];
    const plateauLifts: LiftLog[] = [
      { id: 'l1', userId: 'u1', exerciseName: 'Press Banca', muscleGroup: 'Pecho', weightKg: 100, sets: 3, reps: 5, rpe: 9, notes: '', dateKey: '2026-03-04' },
      { id: 'l2', userId: 'u1', exerciseName: 'Press Banca', muscleGroup: 'Pecho', weightKg: 100, sets: 3, reps: 5, rpe: 9, notes: '', dateKey: '2026-03-06' },
      { id: 'l3', userId: 'u1', exerciseName: 'Press Banca', muscleGroup: 'Pecho', weightKg: 100, sets: 3, reps: 5, rpe: 9, notes: '', dateKey: '2026-03-08' },
    ];
    const plateauAnalysis = analyzeProgramAdaptation({
      program,
      routines,
      attendanceLogs: recentAtt,
      liftLogs: plateauLifts,
      todayKey: '2026-03-10',
    });
    expect(plateauAnalysis.proposal?.kind).toBe('reduce_volume');

    // Progression ready (weighted_bodyweight & isometric coverage too)
    const progLifts: LiftLog[] = [
      { id: 'l1', userId: 'u1', exerciseName: 'Dominada Lastrada', muscleGroup: 'Espalda', weightKg: 10, addedLoadKg: 10, loadType: 'weighted_bodyweight', sets: 3, reps: 5, rpe: 7, notes: '', dateKey: '2026-03-04' },
      { id: 'l2', userId: 'u1', exerciseName: 'Dominada Lastrada', muscleGroup: 'Espalda', weightKg: 12.5, addedLoadKg: 12.5, loadType: 'weighted_bodyweight', sets: 3, reps: 5, rpe: 7, notes: '', dateKey: '2026-03-06' },
      { id: 'l3', userId: 'u1', exerciseName: 'Dominada Lastrada', muscleGroup: 'Espalda', weightKg: 15, addedLoadKg: 15, loadType: 'weighted_bodyweight', sets: 3, reps: 5, rpe: 7.5, notes: '', dateKey: '2026-03-08' },
      { id: 'i1', userId: 'u1', exerciseName: 'L-Sit', muscleGroup: 'Core', weightKg: 0, durationSeconds: 12, loadType: 'isometric', sets: 3, reps: 1, notes: '', dateKey: '2026-03-04' },
      { id: 'i2', userId: 'u1', exerciseName: 'L-Sit', muscleGroup: 'Core', weightKg: 0, durationSeconds: 15, loadType: 'isometric', sets: 3, reps: 1, notes: '', dateKey: '2026-03-06' },
      { id: 'i3', userId: 'u1', exerciseName: 'L-Sit', muscleGroup: 'Core', weightKg: 0, durationSeconds: 18, loadType: 'isometric', sets: 3, reps: 1, notes: '', dateKey: '2026-03-08' },
    ];
    const progAnalysis = analyzeProgramAdaptation({
      program,
      routines,
      attendanceLogs: recentAtt,
      liftLogs: progLifts,
      todayKey: '2026-03-10',
    });
    expect(progAnalysis.proposal?.kind).toBe('progress_load');

    // Apply all 3 confirmed adaptation types
    const appliedDeload = applyConfirmedProgramAdaptation({
      program,
      routines,
      proposal: dropAnalysis.proposal!,
    });
    expect(appliedDeload.nextStatus).toBe('deload');
    expect(appliedDeload.updatedRoutines[0].exercises[0].targetRpe).toBe(6.5);

    const appliedReduce = applyConfirmedProgramAdaptation({
      program,
      routines,
      proposal: plateauAnalysis.proposal!,
    });
    expect(appliedReduce.updatedRoutines[0].exercises[2].sets).toBe(2);

    const appliedProgress = applyConfirmedProgramAdaptation({
      program,
      routines,
      proposal: progAnalysis.proposal!,
    });
    expect(appliedProgress.updatedRoutines[0].exercises[0].weightKg).toBe(102.5);
    expect(appliedProgress.updatedRoutines[0].exercises[1].addedLoadKg).toBe(17.5);
    expect(appliedProgress.updatedRoutines[0].exercises[2].holdSeconds).toBe(17);
  });
});
