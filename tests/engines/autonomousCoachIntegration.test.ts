import { describe, expect, it } from 'vitest';
import type { AttendanceLog, LiftLog, WorkoutRoutine } from '../../src/types';
import { analyzeAthleteLongitudinalProgress } from '../../src/progressEngine';
import { generateAutonomousTrainingBrief } from '../../src/coachDecisionEngine';
import { orchestrateAlbaIntelligenceQuery } from '../../src/coachDecisionEngine/albaIntelligenceOrchestrator';

const SAMPLE_ROUTINE: WorkoutRoutine = {
  id: 'rut-upper-1',
  userId: 'athlete-test-1',
  title: 'Torso Fuerza & Hipertrofia',
  level: 'intermediate',
  estimatedMinutes: 55,
  assignedByCoach: false,
  focus: 'hypertrophy',
  scheduledDays: ['Lunes', 'Jueves'],
  phaseLabel: 'acumulacion',
  exercises: [
    {
      id: 'ex-bench',
      name: 'Press de banca',
      sets: 4,
      reps: '8',
      restSeconds: 180,
      weightKg: 80,
      muscleGroup: 'pecho',
    },
    {
      id: 'ex-pullup',
      name: 'Dominadas',
      sets: 4,
      reps: '8',
      restSeconds: 150,
      weightKg: 10,
      muscleGroup: 'espalda',
    },
  ],
};

function makeAttendance(dateKey: string, feeling: AttendanceLog['feeling'] = 'optimo', notes?: string): AttendanceLog {
  return {
    id: `att-${dateKey}`,
    userId: 'athlete-test-1',
    routineName: 'Torso Fuerza & Hipertrofia',
    dateKey,
    durationMinutes: 55,
    feeling,
    notes,
  };
}

function makeLift(
  dateKey: string,
  exerciseName: string,
  weightKg: number,
  reps: number,
  sets = 4,
  rpe = 8,
  notes?: string
): LiftLog {
  return {
    id: `lift-${exerciseName}-${dateKey}`,
    userId: 'athlete-test-1',
    dateKey,
    exerciseName,
    muscleGroup: exerciseName.toLowerCase().includes('banca') ? 'Pecho' : 'Espalda',
    weightKg,
    reps,
    sets,
    rpe,
    notes,
  };
}

describe('Alba Intelligence 2.0 — Longitudinal Progress, Autonomous Coach & Cross-Engine Coherence', () => {
  it('classifies real progression cleanly and separates observed 1RM from projected 4-session 1RM', () => {
    const logs = [
      makeAttendance('2026-03-02'),
      makeAttendance('2026-03-06'),
      makeAttendance('2026-03-10'),
      makeAttendance('2026-03-14'),
      makeAttendance('2026-03-18'),
      makeAttendance('2026-03-22'),
      makeAttendance('2026-03-26'),
      makeAttendance('2026-03-30'),
    ];
    const lifts = [
      makeLift('2026-03-02', 'Press de banca', 72.5, 8, 4, 8),
      makeLift('2026-03-10', 'Press de banca', 75, 8, 4, 8),
      makeLift('2026-03-18', 'Press de banca', 77.5, 8, 4, 8),
      makeLift('2026-03-26', 'Press de banca', 80, 8, 4, 8),
      makeLift('2026-03-30', 'Press de banca', 82.5, 8, 4, 8),
    ];

    const analysis = analyzeAthleteLongitudinalProgress({
      logs,
      liftLogs: lifts,
      weeklyTargetDays: 2,
      referenceDateKey: '2026-03-30',
    });

    expect(analysis.overallState).toBe('real_progression');
    expect(analysis.exercises[0].state).toBe('real_progression');
    expect(analysis.exercises[0].observedDeltaPct).toBeGreaterThan(10);
    expect(analysis.exercises[0].projected4Session1RM).not.toBeNull();
    expect(analysis.projectedTrendNote).toContain('NO resultado observado');

    const brief = generateAutonomousTrainingBrief({
      profile: { goal: 'hypertrophy', weeklyTargetDays: 2 },
      routines: [SAMPLE_ROUTINE],
      logs,
      liftLogs: lifts,
      referenceDateKey: '2026-03-30',
    });

    expect(brief.decisions.some((d) => d.action === 'increase_load')).toBe(true);
    expect(brief.periodization.recommendedPhase).toBe('acumulacion');
  });

  it('protects athlete from single-bad-session overreaction (RULE_NO_PUNISH_SINGLE_BAD_SESSION)', () => {
    const logs = [
      makeAttendance('2026-03-02'),
      makeAttendance('2026-03-09'),
      makeAttendance('2026-03-16'),
      makeAttendance('2026-03-23'),
    ];
    const lifts = [
      makeLift('2026-03-02', 'Press de banca', 80, 8, 4, 8),
      makeLift('2026-03-09', 'Press de banca', 80, 8, 4, 8),
      makeLift('2026-03-16', 'Press de banca', 82.5, 8, 4, 8),
      // Single off day
      makeLift('2026-03-23', 'Press de banca', 75, 6, 4, 8.5),
    ];

    const brief = generateAutonomousTrainingBrief({
      profile: { goal: 'strength', weeklyTargetDays: 2 },
      routines: [SAMPLE_ROUTINE],
      logs,
      liftLogs: lifts,
      referenceDateKey: '2026-03-23',
    });

    const benchDecision = brief.decisions.find((d) => d.targetExercise === 'Press de banca');
    expect(brief.longitudinal.exercises[0].state).toBe('isolated_dip');
    expect(benchDecision).toBeDefined();
    expect(benchDecision!.action).toBe('maintain_load');
    expect(benchDecision!.ruleApplied).toBe('RULE_NO_PUNISH_SINGLE_BAD_SESSION');
  });

  it('triggers safety_stop without diagnosing injuries when acute pain is logged', () => {
    const logs = [
      makeAttendance('2026-03-10'),
      makeAttendance('2026-03-15'),
      makeAttendance('2026-03-20'),
    ];
    const lifts = [
      makeLift('2026-03-10', 'Press de banca', 80, 8, 4, 8),
      makeLift('2026-03-15', 'Press de banca', 80, 8, 4, 8),
      makeLift('2026-03-20', 'Press de banca', 80, 4, 2, 9, 'Sentí un pinchazo agudo en el hombro anterior'),
    ];

    const brief = generateAutonomousTrainingBrief({
      profile: { goal: 'hypertrophy', weeklyTargetDays: 3 },
      routines: [SAMPLE_ROUTINE],
      logs,
      liftLogs: lifts,
      referenceDateKey: '2026-03-20',
    });

    expect(brief.safetyAlerts.length).toBeGreaterThan(0);
    expect(brief.primaryRecommendation.action).toBe('pause_for_safety_review');
    expect(brief.primaryRecommendation.autonomyTier).toBe('safety_stop');
    expect(brief.safetyAlerts[0].toLowerCase()).toContain('no diagnostica lesiones');
  });

  it('detects accumulated fatigue and recommends a controlled deload week', () => {
    const logs = [
      makeAttendance('2026-03-04', 'fatigado'),
      makeAttendance('2026-03-08', 'fatigado'),
      makeAttendance('2026-03-12', 'exigente'),
      makeAttendance('2026-03-16', 'fatigado'),
      makeAttendance('2026-03-20', 'fatigado'),
      makeAttendance('2026-03-24', 'fatigado'),
    ];
    const lifts = [
      makeLift('2026-03-04', 'Press de banca', 82.5, 8, 4, 8.5),
      makeLift('2026-03-12', 'Press de banca', 80, 7, 4, 9.5),
      makeLift('2026-03-20', 'Press de banca', 75, 6, 4, 9.5),
    ];

    const brief = generateAutonomousTrainingBrief({
      profile: { goal: 'hypertrophy', weeklyTargetDays: 3 },
      routines: [SAMPLE_ROUTINE],
      logs,
      liftLogs: lifts,
      referenceDateKey: '2026-03-24',
    });

    expect(brief.periodization.recommendedPhase).toBe('descarga');
    expect(brief.decisions.some((d) => d.action === 'schedule_deload')).toBe(true);
  });

  it('handles insufficient data honestly without fabricating records or progressions', () => {
    const brief = generateAutonomousTrainingBrief({
      profile: { goal: 'hypertrophy', weeklyTargetDays: 4 },
      routines: [SAMPLE_ROUTINE],
      logs: [],
      liftLogs: [],
      referenceDateKey: '2026-03-24',
    });

    expect(brief.longitudinal.overallState).toBe('insufficient_data');
    expect(brief.longitudinal.confidence).toBe('baja');
    expect(brief.primaryRecommendation.ruleApplied).toBe('RULE_HONEST_INSUFFICIENT_DATA_BASELINE');
    expect(brief.longitudinal.missingDataNotices.length).toBeGreaterThan(0);
  });

  it('guarantees cross-engine coherence between Entrenamiento, Progreso, and Alba Intelligence Orchestrator', () => {
    const logs = [
      makeAttendance('2026-03-04', 'fatigado'),
      makeAttendance('2026-03-08', 'fatigado'),
      makeAttendance('2026-03-12', 'fatigado'),
      makeAttendance('2026-03-16', 'fatigado'),
      makeAttendance('2026-03-20', 'optimo'),
    ];
    const lifts = [
      makeLift('2026-03-04', 'Press de banca', 80, 8, 4, 9),
      makeLift('2026-03-12', 'Press de banca', 77.5, 7, 4, 9.5),
      makeLift('2026-03-20', 'Press de banca', 72.5, 6, 4, 9.5),
    ];

    const trainingBrief = generateAutonomousTrainingBrief({
      profile: { goal: 'hypertrophy', weeklyTargetDays: 3 },
      routines: [SAMPLE_ROUTINE],
      logs,
      liftLogs: lifts,
      referenceDateKey: '2026-03-20',
    });

    const coachFatigueReply = orchestrateAlbaIntelligenceQuery({
      question: '¿Debería hacer semana de descarga por fatiga?',
      profile: { goal: 'hypertrophy', weeklyTargetDays: 3 },
      routines: [SAMPLE_ROUTINE],
      logs,
      liftLogs: lifts,
    });

    const coachPhaseReply = orchestrateAlbaIntelligenceQuery({
      question: '¿En qué fase del ciclo me encuentro ahora?',
      profile: { goal: 'hypertrophy', weeklyTargetDays: 3 },
      routines: [SAMPLE_ROUTINE],
      logs,
      liftLogs: lifts,
    });

    // Exact coherence: Training Brief, Fatigue Reply, and Phase Reply ALL agree on 'descarga'
    expect(trainingBrief.periodization.recommendedPhase).toBe('descarga');
    expect(coachFatigueReply.brief.periodization.recommendedPhase).toBe('descarga');
    expect(coachFatigueReply.deterministicAnswer.toLowerCase()).toContain('descarga');
    expect(coachPhaseReply.brief.periodization.recommendedPhase).toBe('descarga');
    expect(coachPhaseReply.deterministicAnswer.toLowerCase()).toContain('descarga');
  });
});
