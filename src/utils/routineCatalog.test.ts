import { describe, expect, it } from 'vitest';
import {
  deduplicateRoutineCatalog,
  filterDeduplicatedRoutines,
  normalizeRoutineTitle,
} from './routineCatalog';
import type { WorkoutRoutine } from '../types';

const makeRoutine = (overrides: Partial<WorkoutRoutine>): WorkoutRoutine => ({
  id: 'r-1',
  userId: 'u1',
  title: 'Calistenia - Plan Base',
  focus: 'strength',
  discipline: 'calisthenics',
  scheduledDays: [],
  estimatedMinutes: 45,
  exercises: [
    {
      id: 'e1',
      name: 'Dominadas pronas estrictas',
      muscleGroup: 'Espalda',
      sets: 4,
      reps: '6-8',
      weightKg: 0,
      restSeconds: 90,
    },
    {
      id: 'e2',
      name: 'Fondos en paralelas',
      muscleGroup: 'Pecho',
      sets: 4,
      reps: '8-10',
      weightKg: 0,
      restSeconds: 90,
    },
  ],
  assignedByCoach: false,
  ...overrides,
});

describe('routineCatalog (deduplicación y búsqueda del catálogo)', () => {
  it('agrupa múltiples copias repetidas de "Calistenia - Plan Base" priorizando la programada', () => {
    const routines: WorkoutRoutine[] = [
      makeRoutine({ id: 'copy-unscheduled-1', scheduledDays: [], updatedAt: 1000 }),
      makeRoutine({ id: 'copy-scheduled', scheduledDays: ['lun', 'jue'], updatedAt: 500 }),
      makeRoutine({ id: 'copy-unscheduled-2', title: '  calistenia - plan base ', scheduledDays: [], updatedAt: 2000 }),
      makeRoutine({
        id: 'variant-diff',
        title: 'Calistenia - Plan Base',
        scheduledDays: ['mie'],
        exercises: [
          {
            id: 'e3',
            name: 'Flexiones diamante',
            muscleGroup: 'Pecho',
            sets: 3,
            reps: '12',
            weightKg: 0,
            restSeconds: 60,
          },
        ],
      }),
      makeRoutine({
        id: 'hypertrophy-1',
        title: 'Torso Hipertrofia',
        focus: 'hypertrophy',
        discipline: 'hypertrophy',
        scheduledDays: ['mar'],
        exercises: [
          {
            id: 'e4',
            name: 'Press de banca plano',
            muscleGroup: 'Pecho',
            sets: 4,
            reps: '8',
            weightKg: 70,
            restSeconds: 120,
          },
        ],
      }),
    ];

    const deduped = deduplicateRoutineCatalog(routines);
    expect(deduped).toHaveLength(2);

    const calisteniaGroup = deduped.find(
      (g) => normalizeRoutineTitle(g.primary.title) === 'calistenia - plan base'
    )!;
    expect(calisteniaGroup.primary.id).toBe('copy-scheduled');
    expect(calisteniaGroup.duplicateIds).toEqual(['copy-unscheduled-2', 'copy-unscheduled-1']);
    expect(calisteniaGroup.variantRoutines.map((v) => v.id)).toEqual(['variant-diff']);
    expect(calisteniaGroup.exactCopyCount).toBe(3);
    expect(calisteniaGroup.totalCount).toBe(4);
  });

  it('filtra rutinas deduplicadas por búsqueda (nombre o ejercicio), objetivo y disciplina', () => {
    const deduped = deduplicateRoutineCatalog([
      makeRoutine({ id: 'r1', title: 'Calistenia - Plan Base', discipline: 'calisthenics', focus: 'strength' }),
      makeRoutine({
        id: 'r2',
        title: 'Pierna Fuerza',
        discipline: 'hypertrophy',
        focus: 'hypertrophy',
        exercises: [
          {
            id: 'e9',
            name: 'Sentadilla libre con barra',
            muscleGroup: 'Piernas',
            sets: 4,
            reps: '6',
            weightKg: 100,
            restSeconds: 150,
          },
        ],
      }),
    ]);

    expect(filterDeduplicatedRoutines(deduped, { query: 'sentadilla' }).map((e) => e.primary.id)).toEqual([
      'r2',
    ]);
    expect(filterDeduplicatedRoutines(deduped, { discipline: 'calisthenics' }).map((e) => e.primary.id)).toEqual([
      'r1',
    ]);
    expect(filterDeduplicatedRoutines(deduped, { focus: 'hypertrophy' }).map((e) => e.primary.id)).toEqual([
      'r2',
    ]);
  });
});
