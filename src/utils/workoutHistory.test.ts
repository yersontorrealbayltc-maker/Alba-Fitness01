import { describe, expect, it } from 'vitest';
import {
  buildWorkoutHistoryEntries,
  filterWorkoutHistoryEntries,
  formatHistoryDuration,
  readLocalQuickTestSessions,
  saveLocalQuickTestSession,
  type QuickTestSessionRecord,
} from './workoutHistory';
import type { AttendanceLog, LiftLog, WorkoutRoutine } from '../types';

describe('workoutHistory (búsqueda rápida, filtros y estado de sesión)', () => {
  const routines: WorkoutRoutine[] = [
    {
      id: 'r-strength',
      userId: 'u1',
      title: 'Torso Fuerza Base',
      focus: 'strength',
      discipline: 'strength',
      scheduledDays: ['lun', 'jue'],
      estimatedMinutes: 55,
      exercises: [
        {
          id: 'ex-1',
          name: 'Press de banca plano',
          muscleGroup: 'Pecho',
          sets: 4,
          reps: '5',
          weightKg: 80,
          restSeconds: 120,
        },
        {
          id: 'ex-2',
          name: 'Remo con barra',
          muscleGroup: 'Espalda',
          sets: 4,
          reps: '6',
          weightKg: 75,
          restSeconds: 120,
        },
      ],
      assignedByCoach: false,
    },
    {
      id: 'r-calisthenics',
      userId: 'u1',
      title: 'Calistenia Escapular',
      focus: 'strength',
      discipline: 'calisthenics',
      scheduledDays: ['mar'],
      estimatedMinutes: 45,
      exercises: [
        {
          id: 'ex-3',
          name: 'Dominadas pronas estrictas',
          muscleGroup: 'Espalda',
          sets: 4,
          reps: '8',
          weightKg: 0,
          restSeconds: 90,
        },
      ],
      assignedByCoach: false,
    },
  ];

  const logs: AttendanceLog[] = [
    {
      id: 'att-1',
      userId: 'u1',
      dateKey: '2026-11-28',
      routineId: 'r-strength',
      routineName: 'Torso Fuerza Base',
      durationMinutes: 58,
      feeling: 'optimo',
      notes: 'Buena velocidad de barra',
      createdAt: 1795860000000,
    },
    {
      id: 'att-2',
      userId: 'u1',
      dateKey: '2026-10-15',
      routineId: 'r-calisthenics',
      routineName: 'Calistenia Escapular',
      durationMinutes: 42,
      feeling: 'exigente',
      notes: 'Control excéntrico sólido',
      createdAt: 1792060000000,
    },
  ];

  const liftLogs: LiftLog[] = [
    {
      id: 'lift-1',
      userId: 'u1',
      exerciseName: 'Press de banca plano',
      muscleGroup: 'Pecho',
      weightKg: 82.5,
      sets: 4,
      reps: 5,
      rpe: 8,
      dateKey: '2026-11-28',
      notes: 'Desde rutina "Torso Fuerza Base"',
    },
    {
      id: 'lift-2',
      userId: 'u1',
      exerciseName: 'Dominadas pronas estrictas',
      muscleGroup: 'Espalda',
      weightKg: 0,
      sets: 4,
      reps: 8,
      dateKey: '2026-10-15',
      notes: 'Desde rutina "Calistenia Escapular"',
    },
  ];

  const quickTests: QuickTestSessionRecord[] = [
    {
      id: 'qt-1',
      userId: 'u1',
      dateKey: '2026-11-29',
      createdAtMs: 1795950000000,
      routineId: 'r-calisthenics',
      routineName: 'Calistenia Escapular',
      discipline: 'calisthenics',
      focus: 'strength',
      durationSeconds: 32,
      completedSetsCount: 2,
      totalPlannedSets: 4,
      reasonTitle: 'Sesión detectada como prueba rápida o exploración',
      explanation: 'Duración total menor a 90 segundos sin registro en racha.',
      exercisesSummary: [
        {
          name: 'Dominadas pronas estrictas',
          muscleGroup: 'Espalda',
          plannedSets: 4,
          completedSets: 2,
          reps: '8',
          weightKg: 0,
        },
      ],
    },
  ];

  it('unifica asistencia verificada, marcas del día y pruebas rápidas ordenadas de más reciente a más antigua', () => {
    const entries = buildWorkoutHistoryEntries({
      logs,
      liftLogs,
      routines,
      quickTestSessions: quickTests,
    });

    expect(entries).toHaveLength(3);
    expect(entries[0].id).toBe('qt:qt-1');
    expect(entries[0].status).toBe('exploratory_test');
    expect(entries[1].id).toBe('att:att-1');
    expect(entries[1].status).toBe('verified');
    expect(entries[1].matchedLiftLogs).toHaveLength(1);
    expect(entries[1].exerciseNames).toContain('Press de banca plano');
    expect(entries[1].exerciseNames).toContain('Remo con barra');
    expect(entries[2].id).toBe('att:att-2');
    expect(entries[2].discipline).toBe('calisthenics');
  });

  it('filtra por texto (nombre de ejercicio, rutina o nota), disciplina, rango de fechas y estado', () => {
    const entries = buildWorkoutHistoryEntries({
      logs,
      liftLogs,
      routines,
      quickTestSessions: quickTests,
    });

    const byExercise = filterWorkoutHistoryEntries(entries, { query: 'banca' });
    expect(byExercise.map((e) => e.id)).toEqual(['att:att-1']);

    const byAccentInsensitiveNote = filterWorkoutHistoryEntries(entries, { query: 'excentrico' });
    expect(byAccentInsensitiveNote.map((e) => e.id)).toEqual(['att:att-2']);

    const byDiscipline = filterWorkoutHistoryEntries(entries, { discipline: 'calisthenics' });
    expect(byDiscipline.map((e) => e.id)).toEqual(['qt:qt-1', 'att:att-2']);

    const onlyValid = filterWorkoutHistoryEntries(entries, { status: 'verified' });
    expect(onlyValid.map((e) => e.id)).toEqual(['att:att-1', 'att:att-2']);

    const onlyTests = filterWorkoutHistoryEntries(entries, { status: 'exploratory_test' });
    expect(onlyTests.map((e) => e.id)).toEqual(['qt:qt-1']);

    const last7d = filterWorkoutHistoryEntries(entries, {
      dateRange: '7d',
      todayKey: '2026-11-30',
    });
    expect(last7d.map((e) => e.id)).toEqual(['qt:qt-1', 'att:att-1']);

    const customRange = filterWorkoutHistoryEntries(entries, {
      dateRange: 'custom',
      fromDate: '2026-10-01',
      toDate: '2026-10-31',
    });
    expect(customRange.map((e) => e.id)).toEqual(['att:att-2']);
  });

  it('reconoce sesiones incompletas y en revisión a partir de las notas de asistencia', () => {
    const extraLogs: AttendanceLog[] = [
      ...logs,
      {
        id: 'att-inc',
        userId: 'u1',
        dateKey: '2026-11-30',
        routineId: 'r-strength',
        routineName: 'Torso Fuerza Base',
        durationMinutes: 18,
        notes: '[Estado: Incompleta · 3/8 series] Cerrada antes de completar el bloque',
        createdAt: 1796030000000,
      },
      {
        id: 'att-rev',
        userId: 'u1',
        dateKey: '2026-11-27',
        routineId: 'r-strength',
        routineName: 'Torso Fuerza Base',
        durationMinutes: 6,
        notes: '[Estado: En revisión] Confirmada por el usuario',
        createdAt: 1795780000000,
      },
    ];
    const entries = buildWorkoutHistoryEntries({
      logs: extraLogs,
      liftLogs,
      routines,
      quickTestSessions: quickTests,
    });
    expect(entries.find((e) => e.id === 'att:att-inc')?.status).toBe('incomplete');
    expect(entries.find((e) => e.id === 'att:att-inc')?.completedSetsCount).toBe(3);
    expect(entries.find((e) => e.id === 'att:att-inc')?.totalSetsCount).toBe(8);
    expect(entries.find((e) => e.id === 'att:att-rev')?.status).toBe('review');
  });

  it('formatea duraciones cortas en segundos y sesiones normales en minutos', () => {
    expect(formatHistoryDuration(32, 0)).toBe('32 s');
    expect(formatHistoryDuration(3480, 58)).toBe('58 min');
  });

  it('tolera lectura/escritura segura cuando localStorage no está disponible en Node', () => {
    const saved = saveLocalQuickTestSession('u1', quickTests[0]);
    expect(saved).toHaveLength(1);
    expect(readLocalQuickTestSessions('u1')).toEqual([]);
  });
});
