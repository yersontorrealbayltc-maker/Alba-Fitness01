// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UserProfile, WorkoutRoutine } from '../types';
import { RoutinesView } from './RoutinesView';

vi.mock('../services/gymService', () => ({
  subscribeRoutineFolders: vi.fn((_uid: string, cb: (list: unknown[]) => void) => {
    cb([]);
    return () => {};
  }),
  subscribeCustomExercises: vi.fn((_uid: string, cb: (list: unknown[]) => void) => {
    cb([]);
    return () => {};
  }),
  saveRoutineFolder: vi.fn(),
  deleteRoutineFolder: vi.fn(),
  saveCustomExercise: vi.fn(),
  deleteCustomExercise: vi.fn(),
  getEffectiveTier: vi.fn(() => 'free'),
}));

vi.mock('./MiniAlbaCoach3D', () => ({
  MiniAlbaCoach3D: ({ primaryActionLabel, onPrimaryAction }: { primaryActionLabel?: string; onPrimaryAction?: () => void }) => (
    <div data-testid="mini-alba-coach-mock">
      {primaryActionLabel && onPrimaryAction && (
        <button type="button" onClick={onPrimaryAction}>
          {primaryActionLabel}
        </button>
      )}
    </div>
  ),
}));

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

const PROFILE: UserProfile = {
  uid: 'u-rv-1',
  displayName: 'Alba Test',
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '09:00',
  lastAttendanceDate: '',
};

const PLANCHE_FL_ROUTINE: WorkoutRoutine = {
  id: 'rt-planche-fl-1',
  userId: 'u-rv-1',
  title: 'Planche + Front Lever · Sesión A',
  focus: 'strength',
  discipline: 'calisthenics',
  level: 'intermediate',
  scheduledDays: [],
  estimatedMinutes: 55,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex-1',
      name: 'Elevaciones Zanetti con mancuerna',
      muscleGroup: 'Hombros',
      loadType: 'external_load',
      sets: 2,
      reps: '8',
      weightKg: 10,
      restSeconds: 90,
      targetCapability: 'Planche · Fuerza accesoria específica',
    },
    {
      id: 'ex-2',
      name: 'Front Lever Rows (Remos en Front Lever)',
      muscleGroup: 'Espalda',
      loadType: 'bodyweight',
      sets: 2,
      reps: '6',
      weightKg: 0,
      restSeconds: 120,
      targetCapability: 'Front Lever · Dinámico de tracción',
    },
  ],
};

describe('RoutinesView — Sesión a pantalla completa, autosave y duplicado de rutinas', () => {
  it('abre la sesión activa a pantalla completa sin elementos cortados, muestra el objetivo del ejercicio y restaura progreso y pesos al recargar', async () => {
    const onActiveWorkoutChange = vi.fn();
    const firstRender = render(
      <RoutinesView
        profile={PROFILE}
        routines={[PLANCHE_FL_ROUTINE]}
        logs={[]}
        liftLogs={[]}
        onSaveRoutine={vi.fn().mockResolvedValue(undefined)}
        onDeleteRoutine={vi.fn().mockResolvedValue(undefined)}
        onRegenerateRoutines={vi.fn().mockResolvedValue(undefined)}
        onCompleteWorkoutAttendance={vi.fn().mockResolvedValue(undefined)}
        onSaveLift={vi.fn().mockResolvedValue(undefined)}
        onActiveWorkoutChange={onActiveWorkoutChange}
      />
    );

    // Open Mis rutinas individual screen from full-screen Explorer Pill hub
    fireEvent.click(screen.getByTestId('explorer-pill-routines'));

    // Start workout from RoutineCard button
    const startBtns = screen.getAllByRole('button', { name: /^INICIAR$/i });
    fireEvent.click(startBtns[0]);

    const cockpit = await screen.findByTestId('active-workout-fullscreen');
    expect(cockpit.className).toContain('fixed');
    expect(cockpit.className).toContain('inset-0');
    expect(cockpit.className).toContain('h-[100dvh]');
    expect(onActiveWorkoutChange).toHaveBeenCalledWith(true);

    expect(screen.getByText(/Guardado automático activo/i)).toBeTruthy();
    expect(
      screen.getByText(/Sirve para: Planche · Fuerza accesoria específica/i)
    ).toBeTruthy();

    // Update set 1 weight & advance to exercise 2
    const weightInput1 = screen.getByLabelText(/Peso serie 1 \(kg\)/i) as HTMLInputElement;
    fireEvent.change(weightInput1, { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: /Siguiente ejercicio/i }));

    expect(screen.getByText(/Ejercicio 2 \/ 2/i)).toBeTruthy();
    expect(
      screen.getByText(/Sirve para: Front Lever · Dinámico de tracción/i)
    ).toBeTruthy();

    // Verify full draft persisted in localStorage
    const savedRaw = localStorage.getItem(`alba_active_workout_${PROFILE.uid}`);
    expect(savedRaw).toBeTruthy();
    const parsedDraft = JSON.parse(savedRaw!);
    expect(parsedDraft.activeExerciseIndex).toBe(1);
    expect(parsedDraft.executedSetRows['ex-1'][0].weightKg).toBe(14);

    // Unmount and remount fresh instance -> detect and restore paused workout cleanly
    firstRender.unmount();

    render(
      <RoutinesView
        profile={PROFILE}
        routines={[PLANCHE_FL_ROUTINE]}
        logs={[]}
        liftLogs={[]}
        onSaveRoutine={vi.fn().mockResolvedValue(undefined)}
        onDeleteRoutine={vi.fn().mockResolvedValue(undefined)}
        onRegenerateRoutines={vi.fn().mockResolvedValue(undefined)}
        onCompleteWorkoutAttendance={vi.fn().mockResolvedValue(undefined)}
        onSaveLift={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByText(/Sesión en progreso detectada/i)).toBeTruthy();
    const resumeButtons = screen.getAllByRole('button', { name: /Reanudar sesión/i });
    fireEvent.click(resumeButtons[0]);

    await screen.findByTestId('active-workout-fullscreen');
    expect(screen.getByText(/Ejercicio 2 \/ 2/i)).toBeTruthy();

    // Navigate back to exercise 1 and confirm set 1 weight restored at 14 kg
    fireEvent.click(screen.getByRole('button', { name: /Ejercicio anterior/i }));
    const restoredWeight1 = screen.getByLabelText(/Peso serie 1 \(kg\)/i) as HTMLInputElement;
    expect(restoredWeight1.value).toBe('14');
  });

  it('duplica una rutina desde Mis Rutinas preservando ejercicios y objetivos por ejercicio', async () => {
    const onSaveRoutine = vi.fn().mockResolvedValue(undefined);
    render(
      <RoutinesView
        profile={PROFILE}
        routines={[PLANCHE_FL_ROUTINE]}
        logs={[]}
        liftLogs={[]}
        onSaveRoutine={onSaveRoutine}
        onDeleteRoutine={vi.fn().mockResolvedValue(undefined)}
        onRegenerateRoutines={vi.fn().mockResolvedValue(undefined)}
        onCompleteWorkoutAttendance={vi.fn().mockResolvedValue(undefined)}
        onSaveLift={vi.fn().mockResolvedValue(undefined)}
      />
    );

    // Open Mis rutinas individual screen from full-screen Explorer Pill hub
    fireEvent.click(screen.getByTestId('explorer-pill-routines'));

    fireEvent.click(
      screen.getByRole('button', { name: `Opciones de ${PLANCHE_FL_ROUTINE.title}` })
    );
    fireEvent.click(screen.getByRole('menuitem', { name: /Duplicar/i }));

    await waitFor(() => {
      expect(onSaveRoutine).toHaveBeenCalledTimes(1);
    });
    const [copiedRoutine, isNew] = onSaveRoutine.mock.calls[0] as [WorkoutRoutine, boolean];
    expect(isNew).toBe(true);
    expect(copiedRoutine.title).toContain('(Copia)');
    expect(copiedRoutine.exercises).toHaveLength(2);
    expect(copiedRoutine.exercises[0].targetCapability).toBe(
      'Planche · Fuerza accesoria específica'
    );
  });
});
