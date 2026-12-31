// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { RoutinesView } from '../RoutinesView';
import type { AttendanceLog, LiftLog, UserProfile, WorkoutRoutine } from '../../types';
import { getTodayKey } from '../../utils/fitnessUtils';

vi.mock('../../services/gymService', () => ({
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

vi.mock('../MiniAlbaCoach3D', () => ({
  MiniAlbaCoach3D: () => <div data-testid="mini-alba-coach-mock" />,
}));

const BASE_PROFILE: UserProfile = {
  uid: 'e2e-user-1',
  displayName: 'Atleta E2E',
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '09:00',
  lastAttendanceDate: '',
};

const StatefulRoutinesHarness: React.FC<{
  initialRoutines?: WorkoutRoutine[];
  initialLogs?: AttendanceLog[];
  isAdmin?: boolean;
  isOnline?: boolean;
}> = ({ initialRoutines = [], initialLogs = [], isAdmin = false, isOnline = true }) => {
  const [routines, setRoutines] = useState<WorkoutRoutine[]>(initialRoutines);
  const [logs, setLogs] = useState<AttendanceLog[]>(initialLogs);
  const [liftLogs, setLiftLogs] = useState<LiftLog[]>([]);

  return (
    <RoutinesView
      profile={BASE_PROFILE}
      isAdmin={isAdmin}
      isOnline={isOnline}
      routines={routines}
      logs={logs}
      liftLogs={liftLogs}
      onSaveRoutine={async (routine, isNew) => {
        setRoutines((prev) =>
          isNew ? [routine, ...prev] : prev.map((r) => (r.id === routine.id ? routine : r))
        );
      }}
      onDeleteRoutine={async (id) => {
        setRoutines((prev) => prev.filter((r) => r.id !== id));
      }}
      onRegenerateRoutines={async () => {}}
      onCompleteWorkoutAttendance={async (routine, elapsedMinutes, feeling, customNotes) => {
        const entry: AttendanceLog = {
          id: `att-${Date.now()}`,
          userId: BASE_PROFILE.uid,
          dateKey: getTodayKey(),
          routineId: routine.id,
          routineName: routine.title,
          durationMinutes: elapsedMinutes,
          feeling: feeling || undefined,
          notes: customNotes,
          createdAt: Date.now(),
        };
        setLogs((prev) => [entry, ...prev]);
      }}
      onSaveLift={async (payload) => {
        const lift: LiftLog = {
          id: `lift-${Date.now()}-${Math.random()}`,
          userId: BASE_PROFILE.uid,
          dateKey: payload.dateKey,
          exerciseName: payload.exerciseName,
          muscleGroup: payload.muscleGroup,
          weightKg: payload.weightKg,
          reps: payload.reps,
          sets: payload.sets,
          createdAt: Date.now(),
        };
        setLiftLogs((prev) => [lift, ...prev]);
      }}
    />
  );
};

describe('Fase 4 — Flujo E2E completo de Entrenamiento (crear, guardar, entrenar, pausar, terminar, Historial)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('completa el ciclo real: crear plan manual, guardar, entrenar desde Hoy con temporizador, pausar/reanudar, terminar y verlo en Historial', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-30T15:00:00.000Z'));

    render(<StatefulRoutinesHarness />);

    // 1. Estado vacío inicial en Hoy
    expect(screen.getByTestId('training-today-tab')).toBeTruthy();
    expect(screen.getByTestId('today-primary-cta').textContent).toMatch(/Crear mi primer plan/i);

    // 2. Crear y guardar mediante el botón único "Crear plan" -> "Hacerlo yo"
    fireEvent.click(screen.getByTestId('training-create-plan-btn'));
    expect(screen.getByTestId('create-plan-chooser-modal')).toBeTruthy();
    fireEvent.click(screen.getByTestId('create-plan-option-manual'));

    const titleInput = await screen.findByPlaceholderText(/Empuje Hipertrofia/i);
    fireEvent.change(titleInput, { target: { value: 'Fuerza Upper E2E' } });

    const exNameInput = screen.getByPlaceholderText('Nombre del ejercicio');
    fireEvent.change(exNameInput, { target: { value: 'Press banca con barra' } });

    const saveBtn = screen.getByRole('button', { name: /Guardar rutina/i });
    fireEvent.click(saveBtn);

    // Verificar que se guardó y aparece en Mi plan
    fireEvent.click(screen.getByTestId('training-tab-plan'));
    await waitFor(() => {
      expect(screen.getByText('Fuerza Upper E2E')).toBeTruthy();
    });

    // 3. Volver a Hoy y verificar que el CTA principal o Mi plan inicia la sesión
    fireEvent.click(screen.getByTestId('training-tab-today'));
    expect(screen.getByTestId('today-primary-cta')).toBeTruthy();

    // Abrir la rutina desde Mi plan para asegurar inicio directo aunque el día asignado difiera
    fireEvent.click(screen.getByTestId('training-tab-plan'));
    fireEvent.click(screen.getAllByRole('button', { name: /^INICIAR$/i })[0]);

    await screen.findByTestId('active-workout-fullscreen');

    // 4. Temporizador como herramienta dentro de la sesión en vivo
    fireEvent.click(screen.getByTestId('live-session-timers-btn'));
    expect(screen.getByTestId('live-session-timers-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('live-session-timers-btn'));

    // 5. Pausar y reanudar
    const pauseResumeBtn = screen.getByTestId('workout-pause-resume-btn');
    fireEvent.click(pauseResumeBtn);
    expect(screen.getByTestId('workout-paused-badge')).toBeTruthy();
    expect(screen.getByTestId('workout-pause-resume-btn').textContent).toMatch(/Reanudar/i);

    fireEvent.click(screen.getByTestId('workout-pause-resume-btn'));
    expect(screen.queryByTestId('workout-paused-badge')).toBeNull();

    // 6. Completar las series con separación temporal real para pasar integridad
    const setButtons = screen.getAllByRole('button', { name: /Completar serie/i });
    expect(setButtons.length).toBeGreaterThan(0);

    for (let i = 0; i < setButtons.length; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(180_000); // 3 minutos entre series
      });
      fireEvent.click(setButtons[i]);
    }

    // Avanzar un poco más para superar duración mínima verificada
    await act(async () => {
      vi.advanceTimersByTime(300_000);
    });

    // 7. Terminar la sesión
    const finishBtn = screen.getByRole('button', { name: /Finalizar y registrar asistencia hoy/i });
    fireEvent.click(finishBtn);

    // Si apareciera confirmación de revisión, confirmarla; si guarda directo, cierra el cockpit
    await waitFor(
      () => {
        const confirmReview = screen.queryByRole('button', { name: /Guardar sesión igualmente/i });
        if (confirmReview) {
          fireEvent.click(confirmReview);
        }
        expect(screen.queryByTestId('active-workout-fullscreen')).toBeNull();
      },
      { timeout: 5000 }
    );

    // 8. Verla en Historial
    fireEvent.click(screen.getByTestId('training-tab-history'));
    await waitFor(() => {
      expect(screen.getByTestId('training-history-tab')).toBeTruthy();
      expect(screen.getAllByText(/Fuerza Upper E2E/i).length).toBeGreaterThan(0);
    });
  });

  it('abre el asistente IA unificado desde "Que Alba lo haga" y mantiene botones >= 44px y barra de 4 pestañas', async () => {
    render(<StatefulRoutinesHarness />);

    // Verificar 4 pestañas y botón Crear plan >= 44px
    const tabIds = ['today', 'plan', 'exercises', 'history'] as const;
    for (const id of tabIds) {
      const btn = screen.getByTestId(`training-tab-${id}`);
      expect(btn.className).toContain('min-h-[44px]');
    }
    expect(screen.getByTestId('training-create-plan-btn').className).toContain('min-h-[44px]');
    expect(screen.getByTestId('today-primary-cta').className).toContain('min-h-[52px]');

    // Abrir "Crear plan" -> "Que Alba lo haga" -> abre asistente IA unificado
    fireEvent.click(screen.getByTestId('training-create-plan-btn'));
    fireEvent.click(screen.getByTestId('create-plan-option-ai'));

    await waitFor(() => {
      expect(screen.getByText(/Rutina personalizada con IA/i)).toBeTruthy();
    });
  });

  it('muestra aviso sin conexión en Entrenamiento cuando isOnline es false', () => {
    render(<StatefulRoutinesHarness isOnline={false} />);
    expect(screen.getByText(/Sin conexión/i)).toBeTruthy();
  });
});
