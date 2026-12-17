import { describe, expect, it } from 'vitest';
import {
  AttendanceLog,
  ExecutedSetEntry,
  LiftLog,
  WorkoutRoutine,
} from '../types';
import {
  RPE_HUMAN_SCALE,
  computeDoubleProgressionSuggestions,
  computeEpley1Rm,
  describeRpeHuman,
  detectInstantSetPr,
  getPreviousExercisePerformance,
  recommendDailyRoutineByRecovery,
} from './progressiveOverloadEngine';

const SAMPLE_LIFTS: LiftLog[] = [
  {
    id: 'lift-1',
    userId: 'u1',
    exerciseName: 'Press de Banca',
    muscleGroup: 'Pecho',
    weightKg: 80,
    sets: 3,
    reps: 8,
    dateKey: '2026-12-01',
    setLogs: [
      { setIndex: 0, weightKg: 80, reps: 8, rpe: 8, completed: true },
      { setIndex: 1, weightKg: 80, reps: 8, rpe: 8.5, completed: true },
    ],
  },
  {
    id: 'lift-old',
    userId: 'u1',
    exerciseName: 'Press de Banca',
    muscleGroup: 'Pecho',
    weightKg: 75,
    sets: 3,
    reps: 8,
    dateKey: '2026-11-20',
  },
];

describe('progressiveOverloadEngine', () => {
  it('describeRpeHuman maps known RPE values and handles undefined', () => {
    expect(RPE_HUMAN_SCALE.length).toBeGreaterThanOrEqual(7);
    const missing = describeRpeHuman(undefined);
    expect(missing.rirLabel).toBe('RIR —');

    const rpe8 = describeRpeHuman(8);
    expect(rpe8.rirLabel).toBe('2 RIR');
    expect(rpe8.label).toContain('Exigente');

    const rpe10 = describeRpeHuman(10);
    expect(rpe10.rirLabel).toBe('0 RIR');
  });

  it('getPreviousExercisePerformance returns latest session sets keyed by setIndex', () => {
    const perf = getPreviousExercisePerformance('press de banca', SAMPLE_LIFTS);
    expect(perf.latestLog?.id).toBe('lift-1');
    expect(perf.bySetIndex[0]?.weightKg).toBe(80);
    expect(perf.bySetIndex[1]?.rpe).toBe(8.5);
    expect(perf.fallbackSummary).toBe('80kg × 8');

    const empty = getPreviousExercisePerformance('Sentadilla Búlgara', SAMPLE_LIFTS);
    expect(empty.latestLog).toBeNull();
    expect(empty.fallbackSummary).toBe('Sin previa');
  });

  it('computeEpley1Rm calculates 1RM cleanly', () => {
    expect(computeEpley1Rm(0, 8)).toBe(0);
    expect(computeEpley1Rm(100, 1)).toBe(100);
    expect(computeEpley1Rm(100, 10)).toBeCloseTo(133.3, 1);
  });

  it('detectInstantSetPr detects weight PR, 1RM PR, bodyweight rep PR, and non-PR sets', () => {
    const first = detectInstantSetPr('Dominadas', 0, 10, [], 'bodyweight');
    expect(first.isPr).toBe(true);
    expect(first.deltaLabel).toBe('Primera marca');

    const weightPr = detectInstantSetPr('Press de Banca', 85, 6, SAMPLE_LIFTS);
    expect(weightPr.isPr).toBe(true);
    expect(weightPr.kind).toBe('weight');
    expect(weightPr.deltaLabel).toBe('+5kg');

    const rep1RmPr = detectInstantSetPr('Press de Banca', 80, 12, SAMPLE_LIFTS);
    expect(rep1RmPr.isPr).toBe(true);
    expect(rep1RmPr.kind).toBe('1rm');

    const noPr = detectInstantSetPr('Press de Banca', 70, 6, SAMPLE_LIFTS);
    expect(noPr.isPr).toBe(false);
  });

  it('computeDoubleProgressionSuggestions suggests +2.5kg on compound when top reps hit with RPE <= 8.5, and hold when RPE >= 9.5', () => {
    const routine: WorkoutRoutine = {
      id: 'r1',
      userId: 'u1',
      title: 'Torso A',
      focus: 'hypertrophy',
      scheduledDays: ['L', 'J'],
      estimatedMinutes: 50,
      assignedByCoach: false,
      exercises: [
        {
          id: 'ex-bench',
          name: 'Press de Banca',
          muscleGroup: 'Pecho',
          sets: 2,
          reps: '8-10',
          repRange: '8-10',
          weightKg: 80,
          restSeconds: 120,
        },
        {
          id: 'ex-curl',
          name: 'Curl Bíceps',
          muscleGroup: 'Brazos',
          sets: 2,
          reps: '10-12',
          repRange: '10-12',
          weightKg: 15,
          restSeconds: 60,
        },
      ],
    };

    const executed: Record<string, ExecutedSetEntry[]> = {
      'ex-bench': [
        { setIndex: 0, reps: 10, weightKg: 80, rpe: 8, completed: true },
        { setIndex: 1, reps: 10, weightKg: 80, rpe: 8.5, completed: true },
      ],
      'ex-curl': [
        { setIndex: 0, reps: 10, weightKg: 15, rpe: 9.5, completed: true },
        { setIndex: 1, reps: 9, weightKg: 15, rpe: 10, completed: true },
      ],
    };

    const suggestions = computeDoubleProgressionSuggestions(routine, executed, SAMPLE_LIFTS);
    expect(suggestions).toHaveLength(2);

    const bench = suggestions.find((s) => s.exerciseId === 'ex-bench');
    expect(bench?.readyToProgress).toBe(true);
    expect(bench?.suggestedWeightKg).toBe(82.5);

    const curl = suggestions.find((s) => s.exerciseId === 'ex-curl');
    expect(curl?.readyToProgress).toBe(false);
    expect(curl?.suggestedWeightKg).toBe(15);
  });

  it('recommendDailyRoutineByRecovery respects scheduled rest days and favors recovered muscles', () => {
    const now = new Date('2026-12-08T12:00:00'); // Tuesday => 'M'
    const routines: WorkoutRoutine[] = [
      {
        id: 'r-chest',
        userId: 'u1',
        title: 'Pecho Pesado',
        focus: 'strength',
        scheduledDays: ['M'],
        estimatedMinutes: 45,
        assignedByCoach: false,
        exercises: [
          {
            id: 'e1',
            name: 'Press Banca',
            muscleGroup: 'Pecho',
            sets: 4,
            reps: '6-8',
            weightKg: 80,
            restSeconds: 120,
          },
        ],
      },
      {
        id: 'r-legs',
        userId: 'u1',
        title: 'Pierna Completa',
        focus: 'hypertrophy',
        scheduledDays: ['M'],
        estimatedMinutes: 55,
        assignedByCoach: false,
        exercises: [
          {
            id: 'e2',
            name: 'Sentadilla',
            muscleGroup: 'Piernas',
            sets: 4,
            reps: '8-10',
            weightKg: 100,
            restSeconds: 150,
          },
        ],
      },
      {
        id: 'r-mob',
        userId: 'u1',
        title: 'Movilidad Activa',
        focus: 'mobility',
        scheduledDays: ['D'],
        estimatedMinutes: 20,
        assignedByCoach: false,
        exercises: [],
      },
    ];

    const recentLogs: AttendanceLog[] = [
      {
        userId: 'u1',
        dateKey: '2026-12-07',
        routineName: 'Pecho Pesado',
        durationMinutes: 45,
        feeling: 'optimo',
      },
    ];
    const recentChestLift: LiftLog[] = [
      {
        id: 'l-chest',
        userId: 'u1',
        exerciseName: 'Press Banca',
        muscleGroup: 'Pecho',
        weightKg: 80,
        sets: 4,
        reps: 8,
        dateKey: '2026-12-07', // 24h ago
      },
    ];

    // On normal day, legs are 100% recovered while chest is ~33% recovered -> recommends Pierna Completa
    const rec = recommendDailyRoutineByRecovery(
      routines,
      recentLogs,
      recentChestLift,
      ['D'],
      now
    );
    expect(rec.routine?.id).toBe('r-legs');

    // When Tuesday ('M') is a configured rest day, recommends mobility routine
    const restRec = recommendDailyRoutineByRecovery(
      routines,
      recentLogs,
      recentChestLift,
      ['M'],
      now
    );
    expect(restRec.routine?.id).toBe('r-mob');
    expect(restRec.readinessLabel).toContain('descanso');
  });
});
