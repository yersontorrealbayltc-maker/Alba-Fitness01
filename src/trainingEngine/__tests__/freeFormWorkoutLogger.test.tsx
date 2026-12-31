// @vitest-environment jsdom
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FreeFormWorkoutReviewCard } from '../../components/routines/FreeFormWorkoutReviewCard';
import {
  buildFreeFormAttendancePayload,
  isFreeFormWorkoutMessage,
  parseFreeFormWorkoutMessage,
  recomputeFreeFormWorkoutDraft,
  type FreeFormWorkoutDraft,
  type FreeFormWorkoutRecord,
} from '../freeFormWorkoutParser';
import {
  getFreeFormWorkoutsStorageKey,
  readLocalFreeFormWorkouts,
  saveLocalFreeFormWorkout,
  summarizeRecentFreeFormWorkoutsForContext,
} from '../../utils/freeFormWorkoutStorage';
import { buildWorkoutHistoryEntries } from '../../utils/workoutHistory';
import { isCountableLiftLog } from '../../utils/fitnessUtils';
import type { AttendanceLog, LiftLog, WorkoutRoutine } from '../../types';

const EXACT_USER_MESSAGE =
  'No entrené mi rutina, hice un Ant de 25 minutos, 10 rondas de 10 fondos, 5 dominadas, 10 flexiones, 15 abdominales, 8 vuelos laterales con mancuernas de 30 lb cada una y 10 sentadillas con 60 lb';

const PLANNED_ROUTINE_TODAY: WorkoutRoutine = {
  id: 'routine-planned-today',
  userId: 'u-1',
  title: 'Pierna y Espalda (Planificada)',
  focus: 'hypertrophy',
  discipline: 'hypertrophy',
  scheduledDays: ['mie'],
  estimatedMinutes: 55,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex-1',
      name: 'Peso muerto rumano',
      muscleGroup: 'Piernas',
      sets: 4,
      reps: '8-10',
      weightKg: 80,
      restSeconds: 120,
    },
    {
      id: 'ex-2',
      name: 'Remo en polea',
      muscleGroup: 'Espalda',
      sets: 4,
      reps: '10-12',
      weightKg: 55,
      restSeconds: 90,
    },
    {
      id: 'ex-3',
      name: 'Curl de bíceps',
      muscleGroup: 'Brazos',
      sets: 3,
      reps: '10-12',
      weightKg: 14,
      restSeconds: 60,
    },
  ],
};

describe('Alba Intelligence — Registro de entrenamientos en lenguaje libre', () => {
  beforeEach(() => {
    window.localStorage.removeItem(getFreeFormWorkoutsStorageKey('u-1'));
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Convierte el mensaje exacto del usuario en datos estructurados, valida contra catálogo, calcula totales con código y pregunta solo lo ambiguo (Ant y 60 lb)', () => {
    expect(isFreeFormWorkoutMessage(EXACT_USER_MESSAGE)).toBe(true);

    const draft = parseFreeFormWorkoutMessage({
      message: EXACT_USER_MESSAGE,
      dateKey: '2026-12-30',
      todayPlannedRoutine: PLANNED_ROUTINE_TODAY,
    });

    expect(draft.format).toBe('ambiguo');
    expect(draft.rawFormatToken).toBe('Ant');
    expect(draft.durationMinutes).toBe(25);
    expect(draft.completedRounds).toBe(10);
    expect(draft.exercises).toHaveLength(6);
    expect(draft.exercises.every((e) => e.validatedInCatalog)).toBe(true);

    // Totales estrictamente calculados con código (10 rondas)
    expect(draft.exercises.map((e) => e.totalReps)).toEqual([100, 50, 100, 150, 80, 100]);
    expect(draft.totals.totalReps).toBe(580);

    // 30 lb cada una -> NO pregunta, calcula 60 lb total (~27.2 kg)
    const lateralRaises = draft.exercises[4];
    expect(lateralRaises.weightValue).toBe(30);
    expect(lateralRaises.weightScope).toBe('per_dumbbell');
    expect(lateralRaises.effectiveLoadKg).toBe(27.2);

    // 60 lb en sentadillas -> ambiguo, pregunta si es total o por mancuerna
    const squats = draft.exercises[5];
    expect(squats.weightValue).toBe(60);
    expect(squats.weightScope).toBe('ambiguous');
    expect(squats.effectiveLoadKg).toBeNull();

    // Solo 2 aclaraciones: "Ant" y "60 lb"
    expect(draft.clarifications).toHaveLength(2);
    expect(draft.clarifications[0].prompt).toContain('Ant');
    expect(draft.clarifications[1].prompt).toContain('60 lb');

    // Sustituye hoy sin marcar la rutina planificada como completada y sin 1RM
    expect(draft.replacesTodayPlannedRoutine).toBe(true);
    expect(draft.allow1RmOrPrDeduction).toBe(false);
    const attPayload = buildFreeFormAttendancePayload(draft);
    expect(attPayload.routineId).toMatch(/^free-workout-/);
    expect(attPayload.routineId).not.toBe(PLANNED_ROUTINE_TODAY.id);
    expect(attPayload.notes).toContain('[NO_1RM_CIRCUIT]');

    // Comparación con rutina pendiente + propuesta de 2 días sin mutar el plan
    expect(draft.planComparison.plannedRoutineId).toBe(PLANNED_ROUTINE_TODAY.id);
    expect(draft.planComparison.coveredMuscles).toContain('Piernas');
    expect(draft.planComparison.coveredMuscles).toContain('Espalda');
    expect(draft.planComparison.nextTwoDaysProposal.length).toBeGreaterThanOrEqual(2);
    expect(draft.planComparison.requiresConfirmationNotice).toContain('sin tu confirmación');
  });

  it('2. Maneja errores de dictado (emón, domiandas, flexsiones, buelos laterales, livras, sentadiyas)', () => {
    const dictated =
      'Hoy hice un emón de 20 min, 6 rondas de 8 domiandas, 12 flexsiones, 10 buelos laterales con 20 livras cada una y 15 sentadiyas';
    expect(isFreeFormWorkoutMessage(dictated)).toBe(true);

    const draft = parseFreeFormWorkoutMessage({
      message: dictated,
      dateKey: '2026-12-30',
    });

    expect(draft.format).toBe('emom');
    expect(draft.durationMinutes).toBe(20);
    expect(draft.completedRounds).toBe(6);
    expect(draft.exercises).toHaveLength(4);
    expect(draft.exercises.every((e) => e.validatedInCatalog)).toBe(true);
    expect(draft.exercises.map((e) => e.totalReps)).toEqual([48, 72, 60, 90]);
    expect(draft.totals.totalReps).toBe(270);
    expect(draft.clarifications).toHaveLength(0);
  });

  it('3. Maneja rondas incompletas (con reps parciales explícitas y "4 rondas y media")', () => {
    const partialExplicit =
      'Hice un AMRAP de 18 minutos, 4 rondas de 10 fondos, 5 dominadas + 6 fondos y 3 dominadas';
    const d1 = parseFreeFormWorkoutMessage({
      message: partialExplicit,
      dateKey: '2026-12-30',
    });
    expect(d1.format).toBe('amrap');
    expect(d1.completedRounds).toBe(4);
    expect(d1.hasIncompleteRound).toBe(true);
    expect(d1.exercises[0].totalReps).toBe(46); // 4*10 + 6
    expect(d1.exercises[1].totalReps).toBe(23); // 4*5 + 3
    expect(d1.totals.totalReps).toBe(69);

    const halfRound =
      'Hice un circuito de 20 min, 4 rondas y media de 10 flexiones y 15 sentadillas';
    const d2 = parseFreeFormWorkoutMessage({
      message: halfRound,
      dateKey: '2026-12-30',
    });
    expect(d2.completedRounds).toBe(4);
    expect(d2.hasIncompleteRound).toBe(true);
    expect(d2.clarifications.some((q) => q.kind === 'incomplete_round')).toBe(true);
  });

  it('4. Detecta mensajes repetidos, bloquea duplicados, integra en historial/contexto futuro y bloquea 1RM de circuitos', () => {
    const draft = recomputeFreeFormWorkoutDraft(
      {
        ...parseFreeFormWorkoutMessage({
          message: EXACT_USER_MESSAGE,
          dateKey: '2026-12-30',
          todayPlannedRoutine: PLANNED_ROUTINE_TODAY,
        }),
        format: 'amrap',
        rpe1To10: 8,
        painScore0To10: 2,
      },
      PLANNED_ROUTINE_TODAY
    );

    const record: FreeFormWorkoutRecord = {
      id: 'ff-test-1',
      userId: 'u-1',
      dateKey: '2026-12-30',
      createdAtIso: '2026-12-30T18:00:00.000Z',
      fingerprint: draft.fingerprint,
      format: draft.format,
      formatLabel: 'AMRAP',
      durationMinutes: 25,
      completedRounds: 10,
      hasIncompleteRound: false,
      exercises: draft.exercises,
      totals: draft.totals,
      rpe1To10: 8,
      painScore0To10: 2,
      replacesTodayPlannedRoutine: true,
      allow1RmOrPrDeduction: false,
      loadEstimate: draft.loadEstimate,
      planComparison: draft.planComparison,
      rawMessage: EXACT_USER_MESSAGE,
    };

    const firstSave = saveLocalFreeFormWorkout('u-1', record);
    expect(firstSave.saved).toBe(true);
    expect(firstSave.duplicate).toBe(false);

    // Segundo intento con el mismo mensaje el mismo día -> detectado como duplicado
    const secondSave = saveLocalFreeFormWorkout('u-1', record);
    expect(secondSave.saved).toBe(false);
    expect(secondSave.duplicate).toBe(true);

    const repeatedDraft = parseFreeFormWorkoutMessage({
      message: EXACT_USER_MESSAGE,
      dateKey: '2026-12-30',
      existingFreeWorkouts: readLocalFreeFormWorkouts('u-1'),
    });
    expect(repeatedDraft.isDuplicateOfToday).toBe(true);
    expect(repeatedDraft.duplicateReason).toContain('Ya registraste');

    // Aparece en historial sin duplicar el AttendanceLog correspondiente
    const attPayload = buildFreeFormAttendancePayload(draft);
    const attLog: AttendanceLog = {
      id: 'att-free-1',
      userId: 'u-1',
      dateKey: '2026-12-30',
      ...attPayload,
    };
    const history = buildWorkoutHistoryEntries({
      logs: [attLog],
      liftLogs: [],
      routines: [PLANNED_ROUTINE_TODAY],
      freeFormWorkouts: readLocalFreeFormWorkouts('u-1'),
    });
    expect(history).toHaveLength(1);
    expect(history[0].disciplineLabel).toBe('Entrenamiento libre');
    expect(history[0].matchedRoutine).toBeNull();
    expect(history[0].exerciseNames).toHaveLength(6);

    // Se usa en contexto futuro indicando explícitamente "sin 1RM/PR"
    const contextSummary = summarizeRecentFreeFormWorkoutsForContext(
      readLocalFreeFormWorkouts('u-1')
    );
    expect(contextSummary).toHaveLength(1);
    expect(contextSummary[0]).toContain('sin 1RM/PR');

    // Ningún LiftLog de circuito/entrenamiento libre entra en 1RM ni récords
    const fakeCircuitLift: LiftLog = {
      id: 'lift-circuit',
      userId: 'u-1',
      exerciseName: 'Sentadilla',
      muscleGroup: 'Piernas',
      weightKg: 27.2,
      sets: 10,
      reps: 10,
      notes: '[Entrenamiento libre · Sustituye hoy] [NO_1RM_CIRCUIT]',
      dateKey: '2026-12-30',
    };
    expect(isCountableLiftLog(fakeCircuitLift)).toBe(false);
  });

  it('5. Tarjeta editable bloquea guardado hasta aclarar Ant y 60 lb, permite editar RPE/dolor y guarda al confirmar', () => {
    const initial = parseFreeFormWorkoutMessage({
      message: EXACT_USER_MESSAGE,
      dateKey: '2026-12-30',
      todayPlannedRoutine: PLANNED_ROUTINE_TODAY,
    });
    const onSave = vi.fn();

    const Wrapper: React.FC = () => {
      const [draft, setDraft] = useState<FreeFormWorkoutDraft>(initial);
      return (
        <FreeFormWorkoutReviewCard
          draft={draft}
          todayPlannedRoutine={PLANNED_ROUTINE_TODAY}
          onChangeDraft={setDraft}
          onSave={onSave}
          onDismiss={() => {}}
        />
      );
    };

    render(<Wrapper />);

    // Inicialmente bloqueado hasta responder "Ant" y "60 lb"
    const saveBtn = screen.getByRole('button', {
      name: /Responde las aclaraciones arriba para guardar/i,
    }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);

    // Responder "Ant" -> AMRAP
    fireEvent.click(screen.getByRole('button', { name: 'AMRAP' }));
    // Responder "60 lb" -> en total
    fireEvent.click(screen.getByRole('button', { name: /60 lb en total/i }));

    // Seleccionar RPE 8 y Dolor 4 (debe mostrar alerta de dolor >3/10)
    fireEvent.change(screen.getByLabelText(/Esfuerzo RPE 1 a 10/i), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText(/Nivel de dolor 0 a 10/i), { target: { value: '4' } });
    expect(screen.getByText(/Dolor >3\/10 reportado/i)).toBeTruthy();

    // Ahora el botón principal está habilitado y dispara onSave
    const readyBtn = screen.getByRole('button', {
      name: /Guardar entrenamiento libre/i,
    }) as HTMLButtonElement;
    expect(readyBtn.disabled).toBe(false);
    fireEvent.click(readyBtn);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
