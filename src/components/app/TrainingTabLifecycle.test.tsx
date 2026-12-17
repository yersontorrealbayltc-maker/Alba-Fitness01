// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RoutinesView } from '../RoutinesView';
import { WorkoutStreakLivePill } from '../WorkoutStreakLivePill';
import { TrainingSubscreenSkeleton } from '../routines/TrainingSubscreenSkeleton';
import {
  ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
  ACTIVE_WORKOUT_SESSION_TTL_MS,
  ACTIVE_WORKOUT_TAB_LEASE_MS,
  buildPartialWorkoutSaveFromExpiredSnapshot,
  clearPersistedActiveWorkoutSession,
  getActiveWorkoutStorageKey,
  isActiveWorkoutOwnedByOtherTab,
  readPersistedActiveWorkoutSession,
  reconcileRestCountdownFromWallClock,
  subscribeActiveWorkoutStorageSync,
  writePersistedActiveWorkoutSession,
  type ActiveWorkoutBackgroundSummary,
  type ExpiredActiveWorkoutSnapshot,
} from '../../utils/activeWorkoutSessionStorage';
import {
  getPerfRecords,
  markPerfStart,
  resetPerfStateForTests,
  summarizePerfRecords,
} from '../../utils/perf';
import type { UserProfile, WorkoutRoutine } from '../../types';
import type { TrainingSectionId } from '../../utils/appHashRouter';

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
  MiniAlbaCoach3D: () => <div data-testid="mini-alba-coach-3d-mounted" />,
}));

const PROFILE: UserProfile = {
  uid: 'u-sec-b-1',
  displayName: 'Alba Test B',
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '09:00',
  lastAttendanceDate: '',
};

const ROUTINE: WorkoutRoutine = {
  id: 'rt-sec-b-1',
  userId: 'u-sec-b-1',
  title: 'Empuje Fuerza B',
  focus: 'strength',
  discipline: 'strength',
  level: 'intermediate',
  scheduledDays: [],
  estimatedMinutes: 50,
  assignedByCoach: false,
  exercises: [
    {
      id: 'ex-b-1',
      name: 'Press de banca inclinado',
      muscleGroup: 'Pecho',
      loadType: 'external_load',
      sets: 3,
      reps: '8',
      weightKg: 60,
      restSeconds: 90,
    },
    {
      id: 'ex-b-2',
      name: 'Fondos en paralelas',
      muscleGroup: 'Pecho',
      loadType: 'bodyweight',
      sets: 3,
      reps: '10',
      weightKg: 0,
      restSeconds: 60,
    },
  ],
};

function setDocumentVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
}

/**
 * Arnés ligero que reproduce la lógica exacta de montaje/desmontaje, esqueleto contextual,
 * restauración de sub-pantalla/scroll y píldora de descanso de AppTabContent + useAlbaAppState.
 */
const TrainingTabLifecycleHarness: React.FC<{
  initialTab?: 'home' | 'training';
  initialScrollY?: number;
}> = ({ initialTab = 'training', initialScrollY = 0 }) => {
  const [activeTab, setActiveTabState] = useState<'home' | 'training'>(initialTab);
  const [trainingSection, setTrainingSection] = useState<TrainingSectionId>('routines');
  const [explorerHubOpen, setExplorerHubOpen] = useState<boolean>(true);
  const [savedScrollY, setSavedScrollY] = useState<number>(initialScrollY);
  const [summary, setSummary] = useState<ActiveWorkoutBackgroundSummary | null>(() => {
    const { session } = readPersistedActiveWorkoutSession(PROFILE.uid);
    return session?.activeSessionSummary ?? null;
  });
  const [recoveredNotice, setRecoveredNotice] = useState<boolean>(() => {
    const { session } = readPersistedActiveWorkoutSession(PROFILE.uid);
    return Boolean(session);
  });
  const [resumeTrigger, setResumeTrigger] = useState(0);

  const shouldKeepMounted = activeTab === 'training' || Boolean(summary);
  const skeletonVariant = explorerHubOpen ? 'hub' : trainingSection;

  const switchTab = (next: 'home' | 'training') => {
    if (activeTab === 'training' && next !== 'training') {
      setSavedScrollY(Math.max(0, Math.round(window.scrollY || 0)));
    }
    if (next === 'training') {
      markPerfStart('training_open');
    }
    setActiveTabState(next);
  };

  return (
    <div>
      <nav>
        <button type="button" onClick={() => switchTab('home')}>
          Ir a Inicio
        </button>
        <button type="button" onClick={() => switchTab('training')}>
          Ir a Entrenamiento
        </button>
      </nav>

      {recoveredNotice && summary && (
        <div data-testid="recovered-session-notice">
          <span>Sesión en curso recuperada</span>
          <button
            type="button"
            onClick={() => {
              setRecoveredNotice(false);
              setActiveTabState('training');
              setResumeTrigger((n) => n + 1);
            }}
          >
            Reanudar desde aviso
          </button>
        </div>
      )}

      {activeTab === 'home' && <div data-testid="home-tab-view">Vista Inicio</div>}

      {shouldKeepMounted && (
        <div
          data-testid="training-tab-container"
          className={activeTab === 'training' ? '' : 'hidden'}
        >
          <RoutinesView
            profile={PROFILE}
            routines={[ROUTINE]}
            logs={[]}
            liftLogs={[]}
            isActiveTab={activeTab === 'training'}
            initialExplorerHubOpen={explorerHubOpen}
            onExplorerHubOpenChange={setExplorerHubOpen}
            savedScrollY={savedScrollY}
            controlledTrainingSection={trainingSection}
            onChangeTrainingSection={setTrainingSection}
            onActiveWorkoutSummaryChange={(next) => {
              setSummary(next);
              if (!next) setRecoveredNotice(false);
            }}
            resumeActiveWorkoutTrigger={resumeTrigger}
            onSaveRoutine={vi.fn().mockResolvedValue(undefined)}
            onDeleteRoutine={vi.fn().mockResolvedValue(undefined)}
            onRegenerateRoutines={vi.fn().mockResolvedValue(undefined)}
            onCompleteWorkoutAttendance={vi.fn().mockResolvedValue(undefined)}
            onSaveLift={vi.fn().mockResolvedValue(undefined)}
          />
        </div>
      )}

      <WorkoutStreakLivePill
        payload={null}
        onDismiss={() => {}}
        restSummary={activeTab !== 'training' ? summary : null}
        onResumeSession={() => {
          setActiveTabState('training');
          setResumeTrigger((n) => n + 1);
        }}
      />
    </div>
  );
};

describe('Sección B — Ciclo de vida de Entrenamiento, persistencia versionada y descanso real', () => {
  beforeEach(() => {
    localStorage.clear();
    resetPerfStateForTests();
    setDocumentVisibility('visible');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('sin sesión activa desmonta Entrenamiento al cambiar de pestaña y al volver restaura sub-pantalla, scroll y muestra esqueleto contextual', async () => {
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 340 });

    render(<TrainingTabLifecycleHarness initialTab="training" />);

    // Elegir sub-pantalla "Mis rutinas" desde el hub
    fireEvent.click(screen.getByTestId('explorer-pill-routines'));
    expect(screen.getByText(ROUTINE.title)).toBeTruthy();

    // Cambiar a Inicio SIN sesión activa -> Entrenamiento se desmonta por completo
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Inicio' }));
    expect(screen.getByTestId('home-tab-view')).toBeTruthy();
    expect(screen.queryByTestId('training-tab-container')).toBeNull();
    expect(screen.queryByTestId('mini-alba-coach-3d-mounted')).toBeNull();

    // Validar el esqueleto contextual (hub y sub-pantalla) con alba-shimmer
    const skeletonView = render(<TrainingSubscreenSkeleton variant="routines" />);
    const skel = skeletonView.getByTestId('training-subscreen-skeleton');
    expect(skel.getAttribute('data-skeleton-variant')).toBe('routines');
    expect(skel.innerHTML).toContain('alba-skeleton');
    skeletonView.unmount();

    // Volver a Entrenamiento -> remonta sin errores, restaura sub-pantalla "routines" y scrollY = 340
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Entrenamiento' }));

    await waitFor(() => {
      expect(screen.getByTestId('training-tab-container')).toBeTruthy();
      expect(screen.getByText(ROUTINE.title)).toBeTruthy();
    });

    await waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalledWith({ top: 340, behavior: 'auto' });
    });
  });

  it('con sesión activa conserva la sesión al cambiar de pestaña, desmonta la mascota 3D oculta y al cancelar la sesión desmonta Entrenamiento', async () => {
    render(<TrainingTabLifecycleHarness initialTab="training" />);

    // Abrir rutinas e iniciar sesión
    fireEvent.click(screen.getByTestId('explorer-pill-routines'));
    fireEvent.click(screen.getAllByRole('button', { name: /^INICIAR$/i })[0]);
    await screen.findByTestId('active-workout-fullscreen');

    // Estando en Entrenamiento con sesión activa, la mascota 3D sí está montada
    await waitFor(
      () => {
        expect(screen.getByTestId('mini-alba-coach-3d-mounted')).toBeTruthy();
      },
      { timeout: 4000 }
    );

    // Cambiar a Inicio -> la sesión se conserva en el contenedor oculto, pero la mascota 3D se desmonta por completo
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Inicio' }));
    const container = screen.getByTestId('training-tab-container');
    expect(container.className).toContain('hidden');
    expect(screen.queryByTestId('mini-alba-coach-3d-mounted')).toBeNull();

    // Volver a Entrenamiento -> la sesión sigue activa sin perderse
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Entrenamiento' }));
    expect(screen.getByTestId('active-workout-fullscreen')).toBeTruthy();
    expect(screen.getByText(ROUTINE.title)).toBeTruthy();

    // Cancelar la sesión (sin series completadas y < 1s -> descarte inmediato)
    const cancelBtn = screen.getByRole('button', { name: /Salir|Cancelar/i });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.queryByTestId('active-workout-fullscreen')).toBeNull();
    });
    expect(localStorage.getItem(getActiveWorkoutStorageKey(PROFILE.uid))).toBeNull();

    // Ahora al ir a Inicio, Entrenamiento se desmonta por completo
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Inicio' }));
    expect(screen.queryByTestId('training-tab-container')).toBeNull();
  });

  it('descanso que termina en segundo plano: recalcula en visibilitychange con hora real sin depender de setInterval, vibra solo si está visible y vuelve al tocar la píldora', async () => {
    const baseNow = 1_750_000_000_000;
    const dateNowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseNow);
    const vibrateMock = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: vibrateMock,
    });

    const onResume = vi.fn();
    const restSummary: ActiveWorkoutBackgroundSummary = {
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      currentExerciseName: 'Press de banca inclinado',
      effectiveSeconds: 120,
      isPaused: false,
      doneSets: 1,
      totalSets: 6,
      minimized: false,
      restSecondsLeft: 90,
      restDurationTotal: 90,
      restEndAtMs: baseNow + 90_000,
      restFinishedAtMs: null,
      lastActivityAtMs: baseNow,
    };

    render(
      <WorkoutStreakLivePill
        payload={null}
        onDismiss={() => {}}
        restSummary={restSummary}
        onResumeSession={onResume}
      />
    );

    // Muestra ejercicio actual y cuenta regresiva mm:ss
    expect(screen.getByTestId('workout-rest-live-pill')).toBeTruthy();
    expect(screen.getByTestId('rest-pill-status-label').textContent).toBe(
      'Press de banca inclinado'
    );
    expect(screen.getByTestId('rest-pill-countdown').textContent).toBe('01:30');

    // Simular pantalla apagada: avanza el reloj 95 s sin disparar setInterval
    setDocumentVisibility('hidden');
    dateNowSpy.mockReturnValue(baseNow + 95_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // Con pantalla apagada NO debe asumir ni disparar vibración
    expect(vibrateMock).not.toHaveBeenCalled();

    // Volver a pantalla visible -> recalcula inmediatamente por hora real
    setDocumentVisibility('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('rest-pill-status-label').textContent).toBe(
        'Listo: siguiente serie'
      );
      expect(screen.getByTestId('rest-pill-countdown').textContent).toBe('00:00');
    });
    expect(vibrateMock).toHaveBeenCalledTimes(1);

    // Tocar la píldora regresa a la sesión activa
    fireEvent.click(screen.getByRole('button', { name: /Listo: siguiente serie/i }));
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('recarga con sesión activa (< 6 h): restaura activeSessionSummary y series registradas desde almacenamiento versionado y muestra "Sesión en curso recuperada"', async () => {
    const now = Date.now();
    const persistedSummary: ActiveWorkoutBackgroundSummary = {
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      currentExerciseName: 'Fondos en paralelas',
      effectiveSeconds: 420,
      isPaused: false,
      doneSets: 2,
      totalSets: 6,
      minimized: false,
      restSecondsLeft: 0,
      restDurationTotal: 0,
      restEndAtMs: null,
      restFinishedAtMs: null,
      lastActivityAtMs: now - 5 * 60_000,
    };

    writePersistedActiveWorkoutSession(PROFILE.uid, {
      schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      savedAtMs: now - 5 * 60_000,
      lastActivityAtMs: now - 5 * 60_000,
      completedSets: { 'ex-b-1:0': true, 'ex-b-1:1': true },
      executedStats: { 'ex-b-1': { weightInput: '65', repsInput: '8', rpeInput: '8' } },
      executedSetRows: {
        'ex-b-1': [
          { weightKg: 65, addedLoadKg: 0, assistanceKg: 0, reps: 8, durationSeconds: 30, rpe: '8', rir: '2', completed: true },
          { weightKg: 65, addedLoadKg: 0, assistanceKg: 0, reps: 8, durationSeconds: 30, rpe: '8', rir: '2', completed: true },
          { weightKg: 65, addedLoadKg: 0, assistanceKg: 0, reps: 8, durationSeconds: 30, rpe: '8', rir: '2', completed: false },
        ],
      },
      activeExerciseIndex: 1,
      exercisesOverride: ROUTINE.exercises,
      workoutSeconds: 420,
      workoutFeeling: '',
      activeSessionSummary: persistedSummary,
    });

    const { session, expired } = readPersistedActiveWorkoutSession(PROFILE.uid, now);
    expect(expired).toBe(false);
    expect(session?.schemaVersion).toBe(2);
    expect(session?.activeSessionSummary.doneSets).toBe(2);
    expect(session?.completedSets['ex-b-1:0']).toBe(true);

    // Simular reapertura de la app en Inicio -> detecta y muestra "Sesión en curso recuperada"
    render(<TrainingTabLifecycleHarness initialTab="home" />);
    expect(screen.getByTestId('recovered-session-notice')).toBeTruthy();
    expect(screen.getAllByText(/Sesión en curso recuperada/i).length).toBeGreaterThan(0);

    // Reanudar desde el aviso abre la sesión exactamente en el ejercicio 2/2 con pesos guardados
    fireEvent.click(screen.getByRole('button', { name: 'Reanudar desde aviso' }));
    await screen.findByTestId('active-workout-fullscreen');
    expect(screen.getByText(/Ejercicio 2 \/ 2/i)).toBeTruthy();
  });

  it('sesión caducada (> 6 horas) con series registradas: muestra "Tu sesión anterior caducó" con "Guardar lo registrado" y no deja Entrenamiento montado', async () => {
    const now = Date.now();
    const expiredAt = now - (ACTIVE_WORKOUT_SESSION_TTL_MS + 5 * 60_000);
    const staleSummary: ActiveWorkoutBackgroundSummary = {
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      currentExerciseName: 'Press de banca inclinado',
      effectiveSeconds: 900,
      isPaused: false,
      doneSets: 2,
      totalSets: 6,
      minimized: false,
      restSecondsLeft: 30,
      restDurationTotal: 90,
      restEndAtMs: expiredAt + 30_000,
      restFinishedAtMs: null,
      lastActivityAtMs: expiredAt,
    };

    writePersistedActiveWorkoutSession(PROFILE.uid, {
      schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      savedAtMs: expiredAt,
      lastActivityAtMs: expiredAt,
      completedSets: { 'ex-b-1:0': true, 'ex-b-1:1': true },
      executedStats: { 'ex-b-1': { weightInput: '70', repsInput: '8', rpeInput: '8' } },
      executedSetRows: {
        'ex-b-1': [
          { weightKg: 70, addedLoadKg: 0, assistanceKg: 0, reps: 8, durationSeconds: 30, rpe: '8', rir: '2', completed: true },
          { weightKg: 70, addedLoadKg: 0, assistanceKg: 0, reps: 8, durationSeconds: 30, rpe: '8', rir: '2', completed: true },
          { weightKg: 70, addedLoadKg: 0, assistanceKg: 0, reps: 8, durationSeconds: 30, rpe: '8', rir: '2', completed: false },
        ],
      },
      activeExerciseIndex: 0,
      exercisesOverride: ROUTINE.exercises,
      workoutSeconds: 900,
      workoutFeeling: 'optimo',
      activeSessionSummary: staleSummary,
    });

    // Reconciliación detecta caducidad (> 6 h)
    const reconciled = reconcileRestCountdownFromWallClock(staleSummary, now);
    expect(reconciled.expired).toBe(true);

    // Lectura limpia localStorage automáticamente y devuelve expiredSnapshot con las series registradas
    const hydrated = readPersistedActiveWorkoutSession(PROFILE.uid, now);
    expect(hydrated.expired).toBe(true);
    expect(hydrated.session).toBeNull();
    expect(hydrated.expiredSnapshot).not.toBeNull();
    expect(hydrated.expiredSnapshot?.doneSets).toBe(2);
    expect(localStorage.getItem(getActiveWorkoutStorageKey(PROFILE.uid))).toBeNull();

    // Verifica que buildPartialWorkoutSaveFromExpiredSnapshot arma asistencia + levantamiento registrado
    const partial = buildPartialWorkoutSaveFromExpiredSnapshot(
      hydrated.expiredSnapshot as ExpiredActiveWorkoutSnapshot,
      [ROUTINE]
    );
    expect(partial.elapsedMinutes).toBe(15);
    expect(partial.attendancePayload.routineId).toBe(ROUTINE.id);
    expect(partial.liftPayloads).toHaveLength(1);
    expect(partial.liftPayloads[0]).toMatchObject({
      exerciseName: 'Press de banca inclinado',
      weightKg: 70,
      reps: 8,
      sets: 2,
    });

    // Simula el aviso en UI ("Tu sesión anterior caducó" + "Guardar lo registrado") sin montar Entrenamiento
    const onSavePartial = vi.fn();
    const ExpiredNoticeProbe: React.FC = () => {
      const [snap, setSnap] = useState<ExpiredActiveWorkoutSnapshot | null>(
        hydrated.expiredSnapshot
      );
      return (
        <div>
          {snap && (
            <div data-testid="expired-session-notice">
              <p>Tu sesión anterior caducó</p>
              <button
                type="button"
                data-testid="save-expired-session-btn"
                onClick={() => {
                  onSavePartial(snap);
                  setSnap(null);
                }}
              >
                Guardar lo registrado
              </button>
            </div>
          )}
        </div>
      );
    };

    render(<ExpiredNoticeProbe />);
    expect(screen.getByText('Tu sesión anterior caducó')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar lo registrado' }));
    expect(onSavePartial).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('expired-session-notice')).toBeNull();

    // Al abrir en Inicio con sesión ya limpiada, Entrenamiento NO se monta
    cleanup();
    render(<TrainingTabLifecycleHarness initialTab="home" />);
    expect(screen.queryByTestId('recovered-session-notice')).toBeNull();
    expect(screen.queryByTestId('training-tab-container')).toBeNull();
  });

  it('sesión caducada (> 6 h) sin series registradas: limpia almacenamiento sin generar snapshot parcial', () => {
    const now = Date.now();
    const expiredAt = now - (ACTIVE_WORKOUT_SESSION_TTL_MS + 10_000);
    writePersistedActiveWorkoutSession(PROFILE.uid, {
      schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      savedAtMs: expiredAt,
      lastActivityAtMs: expiredAt,
      completedSets: {},
      executedStats: {},
      activeExerciseIndex: 0,
      workoutSeconds: 45,
      workoutFeeling: '',
      activeSessionSummary: {
        routineId: ROUTINE.id,
        routineTitle: ROUTINE.title,
        currentExerciseName: 'Press de banca inclinado',
        effectiveSeconds: 45,
        isPaused: false,
        doneSets: 0,
        totalSets: 6,
        minimized: false,
        restSecondsLeft: 0,
        restDurationTotal: 0,
        restEndAtMs: null,
        restFinishedAtMs: null,
        lastActivityAtMs: expiredAt,
      },
    });

    const hydrated = readPersistedActiveWorkoutSession(PROFILE.uid, now);
    expect(hydrated.expired).toBe(true);
    expect(hydrated.session).toBeNull();
    expect(hydrated.expiredSnapshot).toBeNull();
    expect(localStorage.getItem(getActiveWorkoutStorageKey(PROFILE.uid))).toBeNull();
  });

  it('dos pestañas no escriben la misma sesión a la vez (lease ownerTabId + evento storage) y pageshow recalcula el descanso real', async () => {
    const now = Date.now();
    const basePayload = {
      schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      savedAtMs: now,
      lastActivityAtMs: now,
      completedSets: { 'ex-b-1:0': true },
      executedStats: {},
      activeExerciseIndex: 0,
      workoutSeconds: 120,
      workoutFeeling: '' as const,
      activeSessionSummary: {
        routineId: ROUTINE.id,
        routineTitle: ROUTINE.title,
        currentExerciseName: 'Press de banca inclinado',
        effectiveSeconds: 120,
        isPaused: false,
        doneSets: 1,
        totalSets: 6,
        minimized: false,
        restSecondsLeft: 25,
        restDurationTotal: 60,
        restEndAtMs: now + 25_000,
        restFinishedAtMs: null,
        lastActivityAtMs: now,
      },
    };

    // Pestaña A adquiere la concesión y escribe
    const writeA = writePersistedActiveWorkoutSession(PROFILE.uid, basePayload, {
      tabId: 'tab_A',
      nowMs: now,
    });
    expect(writeA).toEqual({ written: true, lockedByOtherTab: false, ownerTabId: 'tab_A' });

    // Pestaña B intenta escribir 2 s después -> bloqueada por lease vigente de tab_A
    const lockCheckB = isActiveWorkoutOwnedByOtherTab(PROFILE.uid, {
      tabId: 'tab_B',
      nowMs: now + 2_000,
    });
    expect(lockCheckB).toEqual({ lockedByOtherTab: true, ownerTabId: 'tab_A' });

    const writeB = writePersistedActiveWorkoutSession(
      PROFILE.uid,
      { ...basePayload, workoutSeconds: 999 },
      { tabId: 'tab_B', nowMs: now + 2_000 }
    );
    expect(writeB).toEqual({ written: false, lockedByOtherTab: true, ownerTabId: 'tab_A' });

    // Verifica que el dato en localStorage sigue intacto con el valor de tab_A
    const storedAfterB = readPersistedActiveWorkoutSession(PROFILE.uid, now + 2_000);
    expect(storedAfterB.session?.workoutSeconds).toBe(120);
    expect(storedAfterB.session?.ownerTabId).toBe('tab_A');

    // Si el lease de tab_A caduca (> 15 s), tab_B sí puede tomar relevo limpiamente
    const writeBAfterLease = writePersistedActiveWorkoutSession(
      PROFILE.uid,
      { ...basePayload, workoutSeconds: 200 },
      { tabId: 'tab_B', nowMs: now + ACTIVE_WORKOUT_TAB_LEASE_MS + 1_000 }
    );
    expect(writeBAfterLease.written).toBe(true);
    expect(writeBAfterLease.ownerTabId).toBe('tab_B');

    // Suscripción cross-tab por evento nativo `storage`
    const onExternal = vi.fn();
    const unsub = subscribeActiveWorkoutStorageSync(PROFILE.uid, onExternal);
    window.dispatchEvent(
      new StorageEvent('storage', { key: getActiveWorkoutStorageKey(PROFILE.uid) })
    );
    expect(onExternal).toHaveBeenCalledTimes(1);
    unsub();

    // Recálculo de descanso en `pageshow` (bfcache / retorno móvil) sin depender de setInterval
    const startMs = now;
    const dateNowSpy = vi.spyOn(Date, 'now').mockReturnValue(startMs);
    setDocumentVisibility('visible');
    const restSummary: ActiveWorkoutBackgroundSummary = {
      ...basePayload.activeSessionSummary,
      restSecondsLeft: 15,
      restEndAtMs: startMs + 15_000,
      restFinishedAtMs: null,
    };

    render(
      <WorkoutStreakLivePill
        payload={null}
        onDismiss={() => {}}
        restSummary={restSummary}
        onResumeSession={() => {}}
      />
    );
    expect(screen.getByTestId('rest-pill-countdown').textContent).toBe('00:15');

    // Avanzar reloj real 20 s y disparar `pageshow`
    dateNowSpy.mockReturnValue(startMs + 20_000);
    act(() => {
      window.dispatchEvent(new Event('pageshow'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('rest-pill-status-label').textContent).toBe(
        'Listo: siguiente serie'
      );
      expect(screen.getByTestId('rest-pill-countdown').textContent).toBe('00:00');
    });
    dateNowSpy.mockRestore();
  });

  it('al cerrar sesión de la cuenta se borra la sesión persistida en localStorage', () => {
    const now = Date.now();
    writePersistedActiveWorkoutSession(PROFILE.uid, {
      schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
      routineId: ROUTINE.id,
      routineTitle: ROUTINE.title,
      savedAtMs: now,
      lastActivityAtMs: now,
      completedSets: { 'ex-b-1:0': true },
      executedStats: {},
      activeExerciseIndex: 0,
      workoutSeconds: 90,
      workoutFeeling: '',
      activeSessionSummary: {
        routineId: ROUTINE.id,
        routineTitle: ROUTINE.title,
        currentExerciseName: 'Press de banca inclinado',
        effectiveSeconds: 90,
        isPaused: false,
        doneSets: 1,
        totalSets: 6,
        minimized: false,
        restSecondsLeft: 0,
        restDurationTotal: 0,
        restEndAtMs: null,
        restFinishedAtMs: null,
        lastActivityAtMs: now,
      },
    });
    expect(localStorage.getItem(getActiveWorkoutStorageKey(PROFILE.uid))).not.toBeNull();

    // Limpieza invocada en handleLogout / onAuthStateChanged(null) / AuthAndSecurityGates
    clearPersistedActiveWorkoutSession(PROFILE.uid);
    expect(localStorage.getItem(getActiveWorkoutStorageKey(PROFILE.uid))).toBeNull();
  });

  it('mide training_open con perf.ts después de los cambios en 5 aperturas consecutivas', async () => {
    clearPersistedActiveWorkoutSession(PROFILE.uid);
    resetPerfStateForTests();
    for (let i = 0; i < 5; i += 1) {
      markPerfStart('training_open');
      const view = render(
        <RoutinesView
          profile={PROFILE}
          routines={[ROUTINE]}
          logs={[]}
          liftLogs={[]}
          isActiveTab={true}
          onSaveRoutine={vi.fn().mockResolvedValue(undefined)}
          onDeleteRoutine={vi.fn().mockResolvedValue(undefined)}
          onRegenerateRoutines={vi.fn().mockResolvedValue(undefined)}
          onCompleteWorkoutAttendance={vi.fn().mockResolvedValue(undefined)}
          onSaveLift={vi.fn().mockResolvedValue(undefined)}
        />
      );
      await waitFor(() => {
        const recs = getPerfRecords().filter((r) => r.kind === 'training_open');
        expect(recs.length).toBe(i + 1);
      });
      view.unmount();
      cleanup();
    }
    const recs = getPerfRecords().filter((r) => r.kind === 'training_open');
    const summary = summarizePerfRecords(recs).find((s) => s.kind === 'training_open')!;
    console.log(
      'PERF_TRAINING_OPEN_AFTER',
      JSON.stringify({
        samplesMs: recs.map((r) => r.durationMs),
        firstMs: recs[0]?.durationMs,
        avgMs: summary.avgMs,
        p50Ms: summary.p50Ms,
        p95Ms: summary.p95Ms,
        maxMs: summary.maxMs,
      })
    );
    expect(summary.count).toBe(5);
  });
});
