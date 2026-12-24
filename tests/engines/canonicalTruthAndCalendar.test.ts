import { describe, expect, it } from 'vitest';
import type {
  AttendanceLog,
  LiftLog,
  TrainingProgramRecord,
  UserProfile,
  WorkoutRoutine,
} from '../../src/types';
import {
  applyCalendarOverridesTransactional,
  buildCanonicalAthleteTruth,
  buildMicrocycleCalendar,
  evaluateMissedSessionReschedule,
  generateAutonomousTrainingBrief,
  resolveDecisionConflicts,
  revertCalendarOverridesByDecision,
  type CoachDecisionRecord,
} from '../../src/coachDecisionEngine';
import { orchestrateAlbaIntelligenceQuery } from '../../src/coachDecisionEngine/albaIntelligenceOrchestrator';
import {
  buildAthleteContextPayload,
  buildDeterministicLocalChat,
} from '../../src/services/albaIntelligenceService';

const BASE_PROFILE: UserProfile = {
  uid: 'athlete_1',
  displayName: 'Carlos',
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '09:00',
  lastAttendanceDate: '2026-05-04',
};

const LEGS_ROUTINE: WorkoutRoutine = {
  id: 'rt_legs',
  userId: 'athlete_1',
  programId: 'prog_1',
  title: 'Pierna Fuerza',
  focus: 'strength',
  level: 'intermediate',
  scheduledDays: ['lun'],
  estimatedMinutes: 55,
  assignedByCoach: false,
  exercises: [
    {
      id: 'e1',
      name: 'Sentadilla trasera',
      muscleGroup: 'Piernas',
      sets: 4,
      reps: '5',
      weightKg: 110,
      restSeconds: 180,
    },
    {
      id: 'e2',
      name: 'Peso muerto rumano',
      muscleGroup: 'Piernas',
      sets: 3,
      reps: '8',
      weightKg: 90,
      restSeconds: 150,
    },
  ],
};

const UPPER_ROUTINE: WorkoutRoutine = {
  id: 'rt_upper',
  userId: 'athlete_1',
  programId: 'prog_1',
  title: 'Torso Empuje',
  focus: 'hypertrophy',
  level: 'intermediate',
  scheduledDays: ['mar'],
  estimatedMinutes: 50,
  assignedByCoach: false,
  exercises: [
    {
      id: 'e3',
      name: 'Press de banca plano',
      muscleGroup: 'Pecho',
      sets: 4,
      reps: '8',
      weightKg: 80,
      restSeconds: 120,
    },
    {
      id: 'e4',
      name: 'Press militar con barra',
      muscleGroup: 'Hombros',
      sets: 3,
      reps: '8',
      weightKg: 50,
      restSeconds: 120,
    },
  ],
};

const UPPER_OVERLAP_ROUTINE: WorkoutRoutine = {
  id: 'rt_upper_2',
  userId: 'athlete_1',
  programId: 'prog_1',
  title: 'Pecho y Hombros',
  focus: 'hypertrophy',
  level: 'intermediate',
  scheduledDays: ['mie'],
  estimatedMinutes: 45,
  assignedByCoach: false,
  exercises: [
    {
      id: 'e5',
      name: 'Press inclinado con mancuernas',
      muscleGroup: 'Pecho',
      sets: 4,
      reps: '10',
      weightKg: 32,
      restSeconds: 90,
    },
  ],
};

const MOBILITY_COMPLEMENT_ROUTINE: WorkoutRoutine = {
  id: 'rt_mob',
  userId: 'athlete_1',
  programId: 'prog_1',
  title: 'Movilidad opcional y core',
  focus: 'mobility',
  level: 'intermediate',
  scheduledDays: ['jue'],
  estimatedMinutes: 25,
  assignedByCoach: false,
  exercises: [
    {
      id: 'e6',
      name: 'Plancha abdominal',
      muscleGroup: 'Core',
      sets: 3,
      reps: '1',
      weightKg: 0,
      restSeconds: 60,
    },
  ],
};

const ACTIVE_PROGRAM: TrainingProgramRecord = {
  id: 'prog_1',
  userId: 'athlete_1',
  title: 'Fuerza Base 4D',
  disciplineId: 'strength',
  objectiveId: 'strength_general',
  objectiveLabel: 'Fuerza máxima',
  methodologyId: 'upper_lower',
  methodologyLabel: 'Torso-Pierna',
  evaluatedLevel: 'intermediate',
  daysPerWeek: 4,
  sessionDurationMin: 55,
  status: 'active',
  currentVersion: 2,
  equipmentProfileJson: '{}',
  assessmentJson: '{}',
  periodizationJson: '{}',
  sessionsSummaryJson: '[]',
  versionsJson: '[]',
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

describe('CanonicalAthleteTruth, Real Profile, UID Isolation & Conflict Resolution', () => {
  it('preserves exact real lift fields chronologically, filters foreign UIDs, deduplicates, and NEVER assumes missing goal as hypertrophy', () => {
    const lifts: LiftLog[] = [
      {
        id: 'l_old',
        userId: 'athlete_1',
        exerciseName: 'Front Lever Tuck',
        muscleGroup: 'Espalda',
        weightKg: 0,
        addedLoadKg: 5,
        sets: 5,
        reps: 1,
        durationSeconds: 18,
        rpe: 8,
        dateKey: '2026-04-20',
      },
      {
        id: 'l_old', // duplicate id
        userId: 'athlete_1',
        exerciseName: 'Front Lever Tuck',
        muscleGroup: 'Espalda',
        weightKg: 0,
        addedLoadKg: 5,
        sets: 5,
        reps: 1,
        durationSeconds: 18,
        rpe: 8,
        dateKey: '2026-04-20',
      },
      {
        id: 'l_recent',
        userId: 'athlete_1',
        exerciseName: 'Press de banca plano',
        muscleGroup: 'Pecho',
        weightKg: 82.5,
        sets: 4,
        reps: 6,
        rpe: 8.5,
        dateKey: '2026-05-03',
      },
      {
        id: 'l_foreign',
        userId: 'other_user_99',
        exerciseName: 'Sentadilla trasera',
        muscleGroup: 'Piernas',
        weightKg: 200,
        sets: 5,
        reps: 5,
        dateKey: '2026-05-04',
      },
    ];

    const truth = buildCanonicalAthleteTruth({
      uid: 'athlete_1',
      profile: { uid: 'athlete_1', displayName: 'Sin Objetivo' }, // goal intentionally missing
      trainingPrograms: [ACTIVE_PROGRAM],
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      attendanceLogs: [
        {
          id: 'att_1',
          userId: 'athlete_1',
          dateKey: '2026-05-03',
          routineName: 'Torso Empuje',
          durationMinutes: 52,
        },
        {
          id: 'att_foreign',
          userId: 'other_user_99',
          dateKey: '2026-05-04',
          routineName: 'Ajena',
          durationMinutes: 60,
        },
      ],
      liftLogs: lifts,
      referenceDateKey: '2026-05-05',
      timeZone: 'America/Bogota',
    });

    expect(truth.profile.goal).toBeNull();
    expect(truth.missingData.some((m) => /objetivo principal/i.test(m))).toBe(true);
    expect(truth.dataIntegrity.usedSyntheticRecords).toBe(false);
    expect(truth.dataIntegrity.filteredForeignUidCount).toBe(2);
    expect(truth.dataIntegrity.deduplicatedLiftCount).toBe(1);
    expect(truth.chronologicalLiftLogs).toHaveLength(2);
    expect(truth.chronologicalLiftLogs[0].durationSeconds).toBe(18);
    expect(truth.chronologicalLiftLogs[0].addedLoadKg).toBe(5);
    expect(truth.chronologicalLiftLogs[0].sets).toBe(5);
    expect(truth.timeWindows.d7.totalSets).toBe(4);
    expect(truth.timeWindows.d28.totalHoldSeconds).toBe(90);
    expect(truth.muscleVolumeModel.coefficients.agonist).toBe(1.0);
    expect(truth.muscleVolumeModel.coefficients.synergist).toBe(0.5);
    expect(truth.muscleVolumeModel.coefficients.stabilizer).toBe(0.25);
    expect(truth.muscleVolumeModel.coefficients.isConfigurableEstimate).toBe(true);
  });

  it('uses real canonicalSourceData in buildDeterministicLocalChat without synthesizing fake logs', () => {
    const realLifts: LiftLog[] = [
      {
        id: 'l1',
        userId: 'athlete_1',
        exerciseName: 'Press de banca plano',
        muscleGroup: 'Pecho',
        weightKg: 75,
        sets: 4,
        reps: 8,
        rpe: 8,
        dateKey: '2026-04-20',
      },
      {
        id: 'l2',
        userId: 'athlete_1',
        exerciseName: 'Press de banca plano',
        muscleGroup: 'Pecho',
        weightKg: 80,
        sets: 4,
        reps: 8,
        rpe: 8,
        dateKey: '2026-05-03',
      },
    ];
    const realLogs: AttendanceLog[] = [
      { id: 'a1', userId: 'athlete_1', dateKey: '2026-04-20', routineName: 'Torso Empuje', durationMinutes: 50 },
      { id: 'a2', userId: 'athlete_1', dateKey: '2026-05-03', routineName: 'Torso Empuje', durationMinutes: 48 },
    ];

    const bundle = buildAthleteContextPayload({
      profile: BASE_PROFILE,
      logs: realLogs,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      trainingPrograms: [ACTIVE_PROGRAM],
      liftLogs: realLifts,
      weights: [],
      nutritionLogs: [],
      coachMemory: null,
    });

    expect(bundle.canonicalSourceData.liftLogs).toHaveLength(2);
    expect(bundle.chatContext.chronologicalRecentLifts?.[0].sets).toBe(4);
    expect(bundle.chatContext.chronologicalRecentLifts?.[0].muscleGroup).toBe('Pecho');

    const localRes = buildDeterministicLocalChat({
      message: '¿Cuál es mi 1RM actual en press de banca?',
      chatContext: bundle.chatContext,
      canonicalSourceData: bundle.canonicalSourceData,
      adaptationsByProgramId: bundle.adaptationsByProgramId,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
    });

    expect(localRes.answer).toMatch(/Press de banca plano/i);
    expect(localRes.answer).toMatch(/80 kg/i);
  });

  it('resolves decision conflicts so safety_stop and schedule_deload ALWAYS suppress progression decisions', () => {
    const base: Omit<CoachDecisionRecord, 'id' | 'action' | 'actionLabel' | 'autonomyTier'> = {
      timestampIso: '2026-05-05T10:00:00Z',
      engineVersion: '2.1.0',
      analyzedData: 'test',
      historyUsed: 'test',
      missingData: [],
      ruleApplied: 'TEST',
      justification: 'test',
      expectedImpact: 'test',
      safetyConditions: [],
      programVersion: 1,
      confidence: 'alta',
      proposedChange: 'test',
      followUpResult: 'pendiente_evaluacion',
    };

    const { resolvedDecisions, suppressedDecisions, conflictsResolved } = resolveDecisionConflicts([
      {
        ...base,
        id: 'dec_safety',
        action: 'pause_for_safety_review',
        actionLabel: 'Pausa de seguridad',
        autonomyTier: 'safety_stop',
        targetExercise: 'Press de banca plano',
      },
      {
        ...base,
        id: 'dec_inc_bench',
        action: 'increase_load',
        actionLabel: 'Incrementar carga',
        autonomyTier: 'low_risk_auto',
        targetExercise: 'Press de banca plano',
      },
      {
        ...base,
        id: 'dec_deload',
        action: 'schedule_deload',
        actionLabel: 'Programar descarga',
        autonomyTier: 'requires_confirmation',
      },
      {
        ...base,
        id: 'dec_inc_squat',
        action: 'increase_reps',
        actionLabel: 'Incrementar repeticiones',
        autonomyTier: 'low_risk_auto',
        targetExercise: 'Sentadilla trasera',
      },
    ]);

    expect(resolvedDecisions.some((d) => d.action === 'increase_load')).toBe(false);
    expect(resolvedDecisions.some((d) => d.action === 'increase_reps')).toBe(false);
    expect(suppressedDecisions).toHaveLength(2);
    expect(conflictsResolved).toHaveLength(2);
  });

  it('explicitly resolves Rest Day on a non-scheduled day and NEVER silently falls back to routines[0]', () => {
    // 2026-05-08 is Friday ('vie'); only Monday ('lun') and Tuesday ('mar') are scheduled
    const brief = generateAutonomousTrainingBrief({
      uid: 'athlete_1',
      profile: BASE_PROFILE,
      trainingPrograms: [ACTIVE_PROGRAM],
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      logs: [],
      liftLogs: [],
      referenceDateKey: '2026-05-08',
      timeZone: 'America/Bogota',
    });

    expect(brief.calendar.todayResolution.kind).toBe('rest_day');
    expect(brief.calendar.todayResolution.routine).toBeNull();
    expect(brief.nextSession.routineId).toBeUndefined();
    expect(brief.nextSession.routineTitle).toMatch(/descanso/i);
  });
});

describe('Missed-Session Microcycle Rescheduler — All 9 Required Scenarios', () => {
  // Week of 2026-05-04 (Mon) to 2026-05-10 (Sun)

  it('Scenario 1: Missed legs yesterday (Mon), today is upper body (Tue) -> moves missed legs to free day cleanly without volume duplication', () => {
    const calendar = buildMicrocycleCalendar({
      activeProgram: ACTIVE_PROGRAM,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05', // Tuesday
      timeZone: 'America/Bogota',
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'athlete_1',
      calendar,
      currentPhase: 'acumulacion',
      hasSufficientHistory: true,
    });

    expect(plan.hasMissedSessions).toBe(true);
    expect(plan.recommendedOption?.code).toBe('A_shift_forward');
    expect(plan.recommendedOption?.volumeDuplicated).toBe(false);
    expect(plan.historicalRecordsUntouched).toBe(true);
    expect(plan.requiresConfirmation).toBe(true);
  });

  it('Scenario 2: Missed upper push (Tue), today is overlapping upper push (Wed) -> refuses combining overlapping sessions and keeps today cleanly', () => {
    const overlapProgram: TrainingProgramRecord = {
      ...ACTIVE_PROGRAM,
    };
    const calendar = buildMicrocycleCalendar({
      activeProgram: overlapProgram,
      routines: [UPPER_ROUTINE, UPPER_OVERLAP_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-06', // Wednesday
      timeZone: 'America/Bogota',
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'athlete_1',
      calendar,
      currentPhase: 'acumulacion',
      remainingAvailableDaysThisWeek: 1, // no extra free days -> cannot shift, must not combine overlapping
    });

    const combineOpt = [plan.recommendedOption, ...plan.alternatives].find(
      (o) => o?.code === 'C_combine_compatible_reduced'
    );
    expect(combineOpt?.allowed).toBe(false);
    expect(plan.recommendedOption?.code).toBe('B_keep_today_skip_missed');
    expect(plan.recommendedOption?.volumeDuplicated).toBe(false);
  });

  it('Scenario 3: Missed 2 consecutive sessions (Mon & Tue) -> reorganizes remaining microcycle (Option F) without compressing all missed work', () => {
    const calendar = buildMicrocycleCalendar({
      activeProgram: ACTIVE_PROGRAM,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE, MOBILITY_COMPLEMENT_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-06', // Wednesday
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'athlete_1',
      calendar,
      currentPhase: 'acumulacion',
    });

    expect(plan.missedInstances).toHaveLength(2);
    expect(plan.recommendedOption?.code).toBe('F_reorganize_microcycle');
    expect(plan.recommendedOption?.volumeDuplicated).toBe(false);
  });

  it('Scenario 4: Fewer remaining available days than pending sessions -> drops secondary work (Option E) and keeps priority', () => {
    const calendar = buildMicrocycleCalendar({
      activeProgram: ACTIVE_PROGRAM,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE, MOBILITY_COMPLEMENT_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05', // Tuesday (Tue Upper + Thu Mobility remaining = 2; available = 1)
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'athlete_1',
      calendar,
      currentPhase: 'acumulacion',
      remainingAvailableDaysThisWeek: 1,
    });

    expect(plan.recommendedOption?.code).toBe('E_drop_secondary_keep_priority');
    expect(plan.recommendedOption?.whatCombinesOrDrops).toMatch(/Movilidad opcional/i);
  });

  it('Scenario 5: Missed due to illness or pain -> blocks catch-up options and prioritizes recovery (Option F)', () => {
    const calendar = buildMicrocycleCalendar({
      activeProgram: ACTIVE_PROGRAM,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05',
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'athlete_1',
      calendar,
      currentPhase: 'acumulacion',
      reportedReason: 'illness',
    });

    expect(plan.recommendedOption?.code).toBe('F_reorganize_microcycle');
    const shiftOpt = plan.alternatives.find((o) => o.code === 'A_shift_forward');
    expect(shiftOpt?.allowed).toBe(false);
    expect(shiftOpt?.blockedReason).toMatch(/enfermedad|dolor/i);
  });

  it('Scenario 6: Skill-order sensitive calisthenics/gymnastics program prefers preserving sequence', () => {
    const skillRoutine: WorkoutRoutine = {
      id: 'rt_skill_planche',
      userId: 'athlete_1',
      programId: 'prog_skill',
      title: 'Skill Planche + Handstand',
      discipline: 'calisthenics',
      focus: 'strength',
      level: 'intermediate',
      scheduledDays: ['lun'],
      estimatedMinutes: 50,
      assignedByCoach: false,
      exercises: [
        {
          id: 'sk1',
          name: 'Tuck Planche',
          muscleGroup: 'Hombros',
          sets: 5,
          reps: '1',
          weightKg: 0,
          restSeconds: 180,
        },
      ],
    };
    const skillProgram: TrainingProgramRecord = {
      ...ACTIVE_PROGRAM,
      id: 'prog_skill',
      disciplineId: 'calisthenics',
    };
    const legsWed: WorkoutRoutine = { ...LEGS_ROUTINE, programId: 'prog_skill', scheduledDays: ['mie'] };

    const calendar = buildMicrocycleCalendar({
      activeProgram: skillProgram,
      routines: [skillRoutine, legsWed],
      attendanceLogs: [],
      referenceDateKey: '2026-05-05', // Tuesday (free day!)
    });

    const plan = evaluateMissedSessionReschedule({
      uid: 'athlete_1',
      calendar,
      currentPhase: 'acumulacion',
    });

    expect(plan.missedInstances[0].isSkillOrderSensitive).toBe(true);
    expect(plan.recommendedOption?.code).toBe('A_shift_forward');
  });

  it('Scenario 7: Week & timezone boundaries resolve exact Monday-Sunday microcycle', () => {
    const sundayCalendar = buildMicrocycleCalendar({
      activeProgram: ACTIVE_PROGRAM,
      routines: [LEGS_ROUTINE],
      attendanceLogs: [],
      referenceDateKey: '2026-05-10', // Sunday
      timeZone: 'Europe/Madrid',
    });

    expect(sundayCalendar.weekStartDateKey).toBe('2026-05-04');
    expect(sundayCalendar.weekEndDateKey).toBe('2026-05-10');
    expect(sundayCalendar.timeZone).toBe('Europe/Madrid');
  });

  it('Scenario 8: Applying and reverting calendar overrides is transactional, non-duplicating, and never mutates historical AttendanceLogs', () => {
    const originalHistory: AttendanceLog[] = [
      { id: 'hist_1', userId: 'athlete_1', dateKey: '2026-04-28', routineName: 'Pierna Fuerza', durationMinutes: 55 },
    ];
    const historySnapshot = JSON.stringify(originalHistory);

    const calBefore = buildMicrocycleCalendar({
      activeProgram: ACTIVE_PROGRAM,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      attendanceLogs: originalHistory,
      referenceDateKey: '2026-05-05',
    });
    const plan = evaluateMissedSessionReschedule({
      uid: 'athlete_1',
      calendar: calBefore,
      currentPhase: 'acumulacion',
    });

    const decisionId = 'dec_test_1';
    const stamped = (plan.recommendedOption?.proposedOverrides || []).map((o) => ({
      ...o,
      decisionId,
    }));

    // Apply twice to prove idempotency (no duplicate instances!)
    const once = applyCalendarOverridesTransactional('athlete_1', [], stamped);
    const twice = applyCalendarOverridesTransactional('athlete_1', once, stamped);
    expect(twice).toHaveLength(once.length);

    const calAfter = buildMicrocycleCalendar({
      activeProgram: ACTIVE_PROGRAM,
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      attendanceLogs: originalHistory,
      referenceDateKey: '2026-05-05',
      overrides: twice,
    });
    expect(calAfter.rescheduledCount).toBe(1);
    expect(calAfter.missedCount).toBe(0);
    expect(JSON.stringify(originalHistory)).toBe(historySnapshot);

    // Revert by decisionId restores original state cleanly
    const reverted = revertCalendarOverridesByDecision('athlete_1', twice, decisionId);
    expect(reverted).toHaveLength(0);
  });

  it('Scenario 9: Insufficient prior history includes honest insufficientDataNotice and orchestrator explains rescheduling in chat', () => {
    const orchestrated = orchestrateAlbaIntelligenceQuery({
      question: 'Ayer falté a mi sesión de pierna, ¿cómo reorganizo mi semana?',
      uid: 'athlete_1',
      profile: BASE_PROFILE,
      trainingPrograms: [ACTIVE_PROGRAM],
      routines: [LEGS_ROUTINE, UPPER_ROUTINE],
      logs: [],
      liftLogs: [],
      referenceDateKey: '2026-05-05',
    });

    expect(orchestrated.intent).toBe('missed_session_reschedule');
    expect(orchestrated.brief.reschedulePlan.insufficientDataNotice).toMatch(/historial previo limitado/i);
    expect(orchestrated.deterministicAnswer).toMatch(/Qué se mueve/i);
    expect(orchestrated.deterministicAnswer).toMatch(/Qué se mantiene/i);
    expect(orchestrated.deterministicAnswer).toMatch(/no se alteran registros históricos/i);
  });
});
