import { describe, expect, it } from 'vitest';
import { CustomExerciseRecord, ExerciseItem, SCHEMA_BOUNDS, WorkoutRoutine } from '../types';
import {
  buildRoutineShareUrl,
  computeMuscleBalanceSummary,
  computeRoutineMuscleHighlights,
  decodeRoutineShareToken,
  encodeRoutineShareToken,
  estimateRoutineDurationMinutes,
  MUSCLE_REGION_IDS,
  resolveRoutineLevel,
} from './routineBuilderUtils';

const makeExercise = (overrides: Partial<ExerciseItem> = {}): ExerciseItem => ({
  id: 'ex-1',
  name: 'Press de banca plano con barra',
  muscleGroup: 'Pecho',
  sets: 3,
  reps: '8-12',
  weightKg: 60,
  restSeconds: 120,
  loadType: 'external_load',
  ...overrides,
});

const makeRoutine = (overrides: Partial<WorkoutRoutine> = {}): WorkoutRoutine => ({
  id: 'r-1',
  userId: 'u-1',
  title: 'Empuje Fuerza e Hipertrofia',
  focus: 'hypertrophy',
  scheduledDays: ['lun', 'jue'],
  estimatedMinutes: 50,
  exercises: [makeExercise()],
  assignedByCoach: false,
  ...overrides,
});

describe('routineBuilderUtils', () => {
  it('calcula highlights primarios y secundarios disjuntos incluyendo ejercicios personalizados', () => {
    const customExercises: CustomExerciseRecord[] = [
      {
        id: 'ce-1',
        userId: 'u-1',
        name: 'Prensa unilateral inclinada Alba',
        muscleGroup: 'Cuádriceps',
        secondaryMuscles: ['Glúteo'],
        equipment: 'Máquina',
        loadType: 'external_load',
        difficulty: 'intermediate',
      },
    ];

    const highlights = computeRoutineMuscleHighlights(
      [
        makeExercise({ name: 'Press de banca plano con barra', muscleGroup: 'Pecho' }),
        makeExercise({ id: 'ex-2', name: 'Dominadas pronas', muscleGroup: 'Espalda' }),
        makeExercise({
          id: 'ex-3',
          name: 'Prensa unilateral inclinada Alba',
          muscleGroup: 'Cuádriceps',
          customExerciseId: 'ce-1',
        }),
      ],
      customExercises
    );

    expect(highlights.primary).toContain('pecho');
    expect(highlights.primary).toContain('dorsal');
    expect(highlights.primary).toContain('cuadriceps');
    expect(highlights.secondary).toContain('gluteo');

    for (const p of highlights.primary) {
      expect(highlights.secondary).not.toContain(p);
      expect(MUSCLE_REGION_IDS).toContain(p);
    }
  });

  it('estima duración usando setRows, series/descansos legados, intervalos y límites seguros', () => {
    expect(estimateRoutineDurationMinutes([])).toBe(SCHEMA_BOUNDS.MIN_ROUTINE_MIN);

    const legacyDuration = estimateRoutineDurationMinutes([
      makeExercise({ sets: 4, restSeconds: 120 }),
      makeExercise({ id: 'ex-2', name: 'Remo con barra', muscleGroup: 'Espalda', sets: 4, restSeconds: 120 }),
    ]);
    expect(legacyDuration).toBeGreaterThanOrEqual(15);
    expect(legacyDuration).toBeLessThanOrEqual(45);

    const detailedDuration = estimateRoutineDurationMinutes(
      [
        makeExercise({
          setRows: [
            { setNumber: 1, setType: 'straight', repRange: '8-10', restSeconds: 150 },
            { setNumber: 2, setType: 'straight', repRange: '8-10', restSeconds: 150 },
            { setNumber: 3, setType: 'drop_set', repRange: '12', restSeconds: 15 },
          ],
        }),
      ],
      { workSeconds: 30, restSeconds: 30, rounds: 8 }
    );
    expect(detailedDuration).toBeGreaterThan(10);

    const giantList = Array.from({ length: 20 }, (_, i) =>
      makeExercise({ id: `g-${i}`, sets: 10, restSeconds: 300 })
    );
    expect(estimateRoutineDurationMinutes(giantList)).toBe(SCHEMA_BOUNDS.MAX_ROUTINE_MIN);
  });

  it('detecta desbalances empuje/tracción y rodilla/cadera en computeMuscleBalanceSummary', () => {
    const pushOnlySummary = computeMuscleBalanceSummary([
      makeExercise({ id: '1', name: 'Press banca', muscleGroup: 'Pecho', sets: 4 }),
      makeExercise({ id: '2', name: 'Press inclinado', muscleGroup: 'Pecho', sets: 4 }),
    ]);
    expect(pushOnlySummary.totalSets).toBe(8);
    expect(pushOnlySummary.bars[0]?.label).toBe('Pecho');
    expect(pushOnlySummary.advisories.some((a) => a.includes('empuje/tracción'))).toBe(true);

    const quadOnlySummary = computeMuscleBalanceSummary([
      makeExercise({ id: '1', name: 'Sentadilla con barra', muscleGroup: 'Cuádriceps', sets: 4 }),
      makeExercise({ id: '2', name: 'Prensa de piernas', muscleGroup: 'Cuádriceps', sets: 3 }),
    ]);
    expect(quadOnlySummary.advisories.some((a) => a.includes('rodilla/cadera'))).toBe(true);
  });

  it('codifica y decodifica enlaces compartidos UTF-8 (?rutina=) de forma segura', () => {
    const routine = makeRoutine({
      title: 'Torso Élite — Águila & Ñu',
      level: 'advanced',
      notes: 'Priorizar excéntrica 3s y control escapular.',
      exercises: [
        makeExercise({
          name: 'Press inclinado con mancuernas',
          techniqueId: 'drop_set',
          supersetGroupId: 'A',
          setRows: [
            { setNumber: 1, setType: 'straight', repRange: '8-10', restSeconds: 90 },
            { setNumber: 2, setType: 'drop_set', repRange: '10-12', restSeconds: 15 },
          ],
        }),
      ],
    });

    const token = encodeRoutineShareToken(routine);
    const decoded = decodeRoutineShareToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.title).toBe('Torso Élite — Águila & Ñu');
    expect(decoded?.level).toBe('advanced');
    expect(decoded?.exercises[0]?.sets).toBe(2);
    expect(decoded?.exercises[0]?.techniqueId).toBe('drop_set');
    expect(decoded?.exercises[0]?.supersetGroupId).toBe('A');

    const url = buildRoutineShareUrl(routine);
    expect(url).toContain('?rutina=');

    expect(decodeRoutineShareToken('')).toBeNull();
    expect(decodeRoutineShareToken('!!!not-valid-base64!!!')).toBeNull();
  });

  it('aplica nivel por defecto retrocompatible a rutinas legadas sin campo level', () => {
    expect(resolveRoutineLevel(undefined, 'beginner')).toBe('beginner');
    expect(resolveRoutineLevel(makeRoutine({ level: undefined }), 'advanced')).toBe('advanced');
    expect(resolveRoutineLevel(makeRoutine({ level: 'beginner' }), 'advanced')).toBe('beginner');
  });
});
