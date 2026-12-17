import { describe, expect, it } from 'vitest';
import {
  analyzeRoutineWithAlbaIntelligence,
  recommendRoutineMethodology,
} from './routineIntelligenceAdvisor';

describe('routineIntelligenceAdvisor', () => {
  it('recommends Full Body for 2-3 days, Torso/Pierna for 4 days hypertrophy, DUP for strength, and PPL for 6 days', () => {
    const fb = recommendRoutineMethodology({
      daysPerWeek: 3,
      focus: 'hypertrophy',
      discipline: 'hypertrophy',
      level: 'beginner',
      exercises: [],
    });
    expect(fb.methodologyId).toBe('full_body');

    const ul = recommendRoutineMethodology({
      daysPerWeek: 4,
      focus: 'hypertrophy',
      discipline: 'hypertrophy',
      level: 'intermediate',
      exercises: [],
    });
    expect(ul.methodologyId).toBe('upper_lower');

    const dup = recommendRoutineMethodology({
      daysPerWeek: 4,
      focus: 'strength',
      discipline: 'strength',
      level: 'intermediate',
      exercises: [],
    });
    expect(dup.methodologyId).toBe('dup');

    const ppl = recommendRoutineMethodology({
      daysPerWeek: 6,
      focus: 'hypertrophy',
      discipline: 'hypertrophy',
      level: 'advanced',
      exercises: [],
    });
    expect(ppl.methodologyId).toBe('ppl');
  });

  it('detects excess volume, push/pull imbalance, excessive heavy compounds, disallowed beginner techniques, and duration overflow', () => {
    const report = analyzeRoutineWithAlbaIntelligence({
      level: 'beginner',
      focus: 'hypertrophy',
      discipline: 'hypertrophy',
      daysPerWeek: 3,
      targetMinutes: 45,
      exercises: [
        { id: 'e1', name: 'Press de banca plano con barra', muscleGroup: 'Pecho', sets: 5, repRange: '8-10', restSeconds: 150, techniqueId: 'myo_reps' },
        { id: 'e2', name: 'Press inclinado con mancuernas', muscleGroup: 'Pecho', sets: 4, repRange: '8-12', restSeconds: 120, techniqueId: 'drop_set' },
        { id: 'e3', name: 'Press militar de pie', muscleGroup: 'Hombros', sets: 4, repRange: '8-10', restSeconds: 120, techniqueId: 'rest_pause' },
        { id: 'e4', name: 'Sentadilla trasera libre con barra', muscleGroup: 'Piernas', sets: 4, repRange: '6-8', restSeconds: 180 },
        { id: 'e5', name: 'Peso muerto rumano con barra', muscleGroup: 'Piernas', sets: 4, repRange: '8-10', restSeconds: 150 },
        { id: 'e6', name: 'Remo con barra', muscleGroup: 'Espalda', sets: 3, repRange: '8-10', restSeconds: 120 },
      ],
    });

    const categories = new Set(report.warnings.map((w) => w.category));
    expect(categories.has('volume')).toBe(true);
    expect(categories.has('balance')).toBe(true);
    expect(categories.has('fatigue')).toBe(true);
    expect(categories.has('techniques')).toBe(true);
    expect(categories.has('duration')).toBe(true);
    expect(report.prescriptions).toHaveLength(6);
    expect(report.prescriptions[0].recommendedRir).toBeGreaterThan(0);
  });
});
