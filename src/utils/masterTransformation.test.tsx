// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
import {
  adjustRestOnTimer,
  computeEffectiveElapsedSeconds,
  createInitialWorkoutTimer,
  hasRecordedSessionProgress,
  hydrateWorkoutTimer,
  pauseWorkoutTimer,
  resumeWorkoutTimer,
  startHoldOnTimer,
  startRestOnTimer,
  syncWorkoutTimerFromClock,
} from './workoutSessionTimerEngine';
import {
  buildHashFromRouteState,
  DEFAULT_ALBA_ROUTE,
  getRouteBreadcrumbLabel,
  parseRouteStateFromHash,
} from './appHashRouter';
import { TrainingProgramsLibraryView } from '../components/routines/TrainingProgramsLibraryView';
import { TrainingProgramDetailView } from '../components/routines/TrainingProgramDetailView';
import { RoutinesView } from '../components/RoutinesView';
import type { TrainingProgramRecord, UserProfile, WorkoutRoutine } from '../types';

const MOCK_PROFILE: UserProfile = {
  uid: 'user-test-master',
  displayName: 'Carlos Alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  membershipTier: 'pro',
  role: 'user',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  socialNotificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const MOCK_PROGRAM: TrainingProgramRecord = {
  id: 'prog-hyp-4d',
  userId: 'user-test-master',
  title: 'Hipertrofia Upper/Lower 4 Días',
  disciplineId: 'hypertrophy',
  objectiveId: 'hyp_general',
  objectiveLabel: 'Hipertrofia general',
  methodologyId: 'double_progression',
  methodologyLabel: 'Doble progresión',
  evaluatedLevel: 'intermediate',
  daysPerWeek: 4,
  sessionDurationMin: 60,
  status: 'active',
  currentVersion: 1,
  equipmentProfileJson: '{}',
  assessmentJson: '{}',
  periodizationJson: JSON.stringify({
    modelLabel: 'Ondulante semanal',
    durationWeeks: 6,
    blockGoal: 'Aumentar volumen efectivo sin fatiga articular excesiva.',
    weeklySchedule: [
      { weekNumber: 1, phaseLabel: 'Acumulación I', targetRirRange: '2-3', isDeload: false },
      { weekNumber: 6, phaseLabel: 'Descarga', targetRirRange: '4', isDeload: true },
    ],
  }),
  sessionsSummaryJson: JSON.stringify([
    { routineId: 'rt-upper-a', title: 'Torso A (Empuje + Tracción)', scheduledDays: ['mon'] },
    { routineId: 'rt-lower-a', title: 'Pierna A (Cuádriceps)', scheduledDays: ['tue'] },
  ]),
  versionsJson: '[]',
  aiExplanation: 'Distribución equilibrada con enfoque en progresión medible.',
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
};

const MOCK_ROUTINES: WorkoutRoutine[] = [
  {
    id: 'rt-upper-a',
    userId: 'user-test-master',
    title: 'Torso A (Empuje + Tracción)',
    focus: 'hypertrophy',
    level: 'intermediate',
    discipline: 'hypertrophy',
    scheduledDays: ['mon'],
    estimatedMinutes: 55,
    assignedByCoach: false,
    programId: 'prog-hyp-4d',
    exercises: [
      {
        id: 'ex-bench',
        name: 'Press de banca con barra',
        muscleGroup: 'Pecho',
        sets: 3,
        reps: '8-10',
        weightKg: 70,
        restSeconds: 90,
      },
    ],
  },
  {
    id: 'rt-lower-a',
    userId: 'user-test-master',
    title: 'Pierna A (Cuádriceps)',
    focus: 'hypertrophy',
    level: 'intermediate',
    discipline: 'hypertrophy',
    scheduledDays: ['tue'],
    estimatedMinutes: 60,
    assignedByCoach: false,
    programId: 'prog-hyp-4d',
    exercises: [
      {
        id: 'ex-squat',
        name: 'Sentadilla trasera',
        muscleGroup: 'Piernas',
        sets: 4,
        reps: '6-8',
        weightKg: 100,
        restSeconds: 120,
      },
    ],
  },
];

describe('Workout Session Timer Engine (Real Pause/Resume & Synchronized Freeze)', () => {
  it('freezes general timer, rest countdown, isometric hold, and intervals on pause and adds zero paused seconds on resume', () => {
    const t0 = 1_700_000_000_000;
    let timer = createInitialWorkoutTimer({
      routineId: 'rt-upper-a',
      nowMs: t0,
      intervalConfig: { workSeconds: 40, restSeconds: 20, rounds: 4 },
    });

    // Start a 90s rest, a 30s isometric hold, and an active 40s work interval at t0
    timer = startRestOnTimer(timer, 90, t0);
    timer = startHoldOnTimer(timer, 'ex-plank', 30, t0);
    timer = {
      ...timer,
      intervalTimer: {
        running: true,
        wasRunningBeforePause: false,
        phase: 'work',
        round: 1,
        remainingSeconds: 40,
        phaseEndAtMs: t0 + 40_000,
      },
    };

    // Run for 10 seconds -> elapsed = 10s, rest = 80s, hold = 20s, interval = 30s
    const t10 = t0 + 10_000;
    const synced10 = syncWorkoutTimerFromClock(timer, t10, {
      workSeconds: 40,
      restSeconds: 20,
      rounds: 4,
    });
    expect(synced10.effectiveSeconds).toBe(10);
    expect(synced10.timer.restRemainingSeconds).toBe(80);
    expect(synced10.timer.holdTimer?.remainingSeconds).toBe(20);
    expect(synced10.timer.intervalTimer?.remainingSeconds).toBe(30);

    // Pause at t10
    const paused = pauseWorkoutTimer(synced10.timer, t10);
    expect(paused.isPaused).toBe(true);
    expect(paused.accumulatedEffectiveSeconds).toBe(10);
    expect(paused.restRemainingSeconds).toBe(80);
    expect(paused.restEndAtMs).toBeNull();
    expect(paused.holdTimer?.remainingSeconds).toBe(20);
    expect(paused.holdTimer?.endAtMs).toBeNull();
    expect(paused.intervalTimer?.running).toBe(false);
    expect(paused.intervalTimer?.wasRunningBeforePause).toBe(true);
    expect(paused.intervalTimer?.remainingSeconds).toBe(30);

    // Wait 5 FULL MINUTES while paused -> NOTHING advances!
    const tAfter5MinPause = t10 + 300_000;
    const syncedWhilePaused = syncWorkoutTimerFromClock(paused, tAfter5MinPause, {
      workSeconds: 40,
      restSeconds: 20,
      rounds: 4,
    });
    expect(syncedWhilePaused.effectiveSeconds).toBe(10);
    expect(syncedWhilePaused.timer.restRemainingSeconds).toBe(80);
    expect(syncedWhilePaused.timer.holdTimer?.remainingSeconds).toBe(20);
    expect(syncedWhilePaused.timer.intervalTimer?.remainingSeconds).toBe(30);

    // Resume at tAfter5MinPause -> zero paused seconds added
    const resumed = resumeWorkoutTimer(paused, tAfter5MinPause);
    expect(resumed.isPaused).toBe(false);
    expect(computeEffectiveElapsedSeconds(resumed, tAfter5MinPause)).toBe(10);
    expect(resumed.intervalTimer?.running).toBe(true);

    // Advance 5 seconds after resume -> elapsed = 15s (NOT 315s!), rest = 75s, hold = 15s, interval = 25s
    const tResumePlus5 = tAfter5MinPause + 5_000;
    const syncedAfterResume = syncWorkoutTimerFromClock(resumed, tResumePlus5, {
      workSeconds: 40,
      restSeconds: 20,
      rounds: 4,
    });
    expect(syncedAfterResume.effectiveSeconds).toBe(15);
    expect(syncedAfterResume.timer.restRemainingSeconds).toBe(75);
    expect(syncedAfterResume.timer.holdTimer?.remainingSeconds).toBe(15);
    expect(syncedAfterResume.timer.intervalTimer?.remainingSeconds).toBe(25);
  });

  it('hydrates accurately across reload/persistence and detects session progress threshold', () => {
    const t0 = 1_700_000_000_000;
    const paused = pauseWorkoutTimer(
      adjustRestOnTimer(
        createInitialWorkoutTimer({ routineId: 'rt-1', baseEffectiveSeconds: 42, nowMs: t0 }),
        60,
        t0
      ),
      t0 + 8_000
    );
    const serialized = JSON.parse(JSON.stringify(paused));
    const hydrated = hydrateWorkoutTimer(serialized, 'rt-1', 0, t0 + 120_000);
    expect(hydrated.isPaused).toBe(true);
    expect(computeEffectiveElapsedSeconds(hydrated, t0 + 120_000)).toBe(50);
    expect(hydrated.restRemainingSeconds).toBe(52);

    expect(hasRecordedSessionProgress(0, 0)).toBe(false);
    expect(hasRecordedSessionProgress(0, 14)).toBe(false);
    expect(hasRecordedSessionProgress(0, 15)).toBe(true);
    expect(hasRecordedSessionProgress(1, 2)).toBe(true);
  });
});

describe('Typed Hash Router (Deep links, Back/Forward, Reload)', () => {
  it('round-trips every independent Alba Fitness & Alba Social route cleanly', () => {
    const cases = [
      {
        state: { ...DEFAULT_ALBA_ROUTE, activeTab: 'home' as const },
        hash: '#/inicio',
        breadcrumb: 'Alba Fitness / Inicio',
      },
      {
        state: {
          ...DEFAULT_ALBA_ROUTE,
          activeTab: 'training' as const,
          trainingSection: 'programs' as const,
          selectedProgramId: 'prog-hyp-4d',
        },
        hash: '#/entrenamiento/programas/prog-hyp-4d',
        breadcrumb: 'Entrenamiento / Mis programas / Detalle',
      },
      {
        state: {
          ...DEFAULT_ALBA_ROUTE,
          activeTab: 'training' as const,
          trainingSection: 'my_training' as const,
          myTrainingSubTab: 'timers' as const,
        },
        hash: '#/entrenamiento/temporizadores',
        breadcrumb: 'Entrenamiento / Temporizadores',
      },
      {
        state: {
          ...DEFAULT_ALBA_ROUTE,
          appMode: 'social' as const,
          activeTab: 'community' as const,
          communitySection: 'explore' as const,
        },
        hash: '#/social/explorar',
        breadcrumb: 'Alba Social / Explorar y Comunidad',
      },
      {
        state: {
          ...DEFAULT_ALBA_ROUTE,
          appMode: 'social' as const,
          activeTab: 'profile' as const,
          viewedProfileUid: 'uid-athlete-99',
        },
        hash: '#/social/perfil/uid-athlete-99',
        breadcrumb: 'Alba Social / Perfil',
      },
    ];

    for (const c of cases) {
      expect(buildHashFromRouteState(c.state)).toBe(c.hash);
      expect(parseRouteStateFromHash(c.hash)).toEqual(c.state);
      expect(getRouteBreadcrumbLabel(c.state)).toBe(c.breadcrumb);
    }
  });
});

describe('Mis programas Library & Full Program Detail View', () => {
  it('lists saved programs, shows linked sessions count, and archives with inline confirmation keeping sessions intact', async () => {
    const onOpenProgram = vi.fn();
    const onDuplicateProgram = vi.fn().mockResolvedValue(undefined);
    const onArchiveProgram = vi.fn().mockResolvedValue(undefined);
    const onRestoreProgram = vi.fn().mockResolvedValue(undefined);

    render(
      <TrainingProgramsLibraryView
        programs={[MOCK_PROGRAM]}
        routines={MOCK_ROUTINES}
        onOpenProgram={onOpenProgram}
        onDuplicateProgram={onDuplicateProgram}
        onArchiveProgram={onArchiveProgram}
        onRestoreProgram={onRestoreProgram}
        onOpenAiGenerator={vi.fn()}
        onOpenPresetsLibrary={vi.fn()}
      />
    );

    expect(screen.getByText('Hipertrofia Upper/Lower 4 Días')).toBeTruthy();
    expect(screen.getByText(/2 sesiones/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Abrir programa/i }));
    expect(onOpenProgram).toHaveBeenCalledWith('prog-hyp-4d');

    // Archive requires explicit confirmation and informs sessions remain intact
    fireEvent.click(screen.getByRole('button', { name: /Archivar/i }));
    expect(screen.getByText(/seguirán disponibles en Mis rutinas/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Sí, archivar programa/i }));
    await waitFor(() => {
      expect(onArchiveProgram).toHaveBeenCalledWith(MOCK_PROGRAM);
    });
  });

  it('renders full Program Detail screen with weeks, ordered sessions, exercises, and Start/Edit actions', () => {
    const onStartSession = vi.fn();
    const onEditSession = vi.fn();
    const onBack = vi.fn();

    render(
      <TrainingProgramDetailView
        program={MOCK_PROGRAM}
        linkedRoutines={MOCK_ROUTINES}
        onBack={onBack}
        onStartSession={onStartSession}
        onEditSession={onEditSession}
        onDuplicateProgram={vi.fn().mockResolvedValue(undefined)}
        onArchiveProgram={vi.fn().mockResolvedValue(undefined)}
        onRestoreProgram={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getAllByText('Hipertrofia Upper/Lower 4 Días').length).toBeGreaterThan(0);
    expect(screen.getByText('Acumulación I')).toBeTruthy();
    expect(screen.getByText('Torso A (Empuje + Tracción)')).toBeTruthy();
    expect(screen.getByText('Press de banca con barra')).toBeTruthy();
    expect(screen.getByText('Pierna A (Cuádriceps)')).toBeTruthy();

    const startButtons = screen.getAllByRole('button', { name: /Iniciar sesión/i });
    fireEvent.click(startButtons[0]);
    expect(onStartSession).toHaveBeenCalledWith(MOCK_ROUTINES[0]);

    const editButtons = screen.getAllByRole('button', { name: /Editar/i });
    fireEvent.click(editButtons[0]);
    expect(onEditSession).toHaveBeenCalledWith(MOCK_ROUTINES[0]);
  });
});

describe('RoutinesView Active Session Pause/Resume, Discard Confirm & Mis programas Navigation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('supports starting a workout, pausing/resuming with visual paused state, confirming discard after set progress, and navigating to Mis programas', async () => {
    render(
      <RoutinesView
        profile={MOCK_PROFILE}
        routines={MOCK_ROUTINES}
        trainingPrograms={[MOCK_PROGRAM]}
        logs={[]}
        liftLogs={[]}
        onSaveRoutine={vi.fn().mockResolvedValue(undefined)}
        onDeleteRoutine={vi.fn().mockResolvedValue(undefined)}
        onRegenerateRoutines={vi.fn().mockResolvedValue(undefined)}
        onCompleteWorkoutAttendance={vi.fn().mockResolvedValue(undefined)}
        onSaveLift={vi.fn().mockResolvedValue(undefined)}
      />
    );

    // Mi plan -> Programas opens the dedicated library
    fireEvent.click(screen.getByTestId('training-tab-plan'));
    fireEvent.click(screen.getByTestId('plan-subtab-programs'));
    expect(screen.getByText('Hipertrofia Upper/Lower 4 Días')).toBeTruthy();

    // Open full program detail and start session directly from Mis programas
    fireEvent.click(screen.getByRole('button', { name: /Abrir programa/i }));
    const startBtns = screen.getAllByRole('button', { name: /Iniciar sesión/i });
    fireEvent.click(startBtns[0]);

    expect(screen.getByTestId('active-workout-fullscreen')).toBeTruthy();

    // Pause workout -> displays "En pausa" badge and switches button to "Reanudar"
    const pauseBtn = screen.getByTestId('workout-pause-resume-btn');
    expect(pauseBtn.textContent).toMatch(/Pausar/i);
    fireEvent.click(pauseBtn);
    expect(screen.getByTestId('workout-paused-badge')).toBeTruthy();
    expect(screen.getByTestId('workout-pause-resume-btn').textContent).toMatch(/Reanudar/i);

    // Resume workout -> removes "En pausa" badge
    fireEvent.click(screen.getByTestId('workout-pause-resume-btn'));
    expect(screen.queryByTestId('workout-paused-badge')).toBeNull();

    // Complete 1 set so session has recorded progress, then attempt Cancel -> triggers confirmation dialog
    const completeSetBtn = screen.getAllByRole('button', { name: /Completar serie 1/i })[0];
    fireEvent.click(completeSetBtn);

    fireEvent.click(screen.getByTestId('workout-cancel-btn'));
    expect(screen.getByRole('alertdialog', { name: /Confirmar cancelación de sesión/i })).toBeTruthy();

    // Confirm discard cleanly closes active workout
    fireEvent.click(screen.getByRole('button', { name: /Sí, descartar sesión/i }));
    expect(screen.queryByTestId('active-workout-fullscreen')).toBeNull();
  });
});
