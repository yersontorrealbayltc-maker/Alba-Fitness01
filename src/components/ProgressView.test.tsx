// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type {
  AttendanceLog,
  DailyCheckInLog,
  HydrationLog,
  LiftLog,
  MonetizationSettings,
  UserAppPreferences,
  UserProfile,
  WeightLog,
} from '../types';
import { getTodayKey } from '../utils/fitnessUtils';

const {
  mockSubscribeDailyCheckIns,
  mockSubscribeHydrationLogs,
  mockSaveDailyCheckIn,
  mockSaveHydrationLog,
} = vi.hoisted(() => ({
  mockSubscribeDailyCheckIns: vi.fn(),
  mockSubscribeHydrationLogs: vi.fn(),
  mockSaveDailyCheckIn: vi.fn(),
  mockSaveHydrationLog: vi.fn(),
}));

vi.mock('../services/progressTelemetryService', async () => {
  const actual = await vi.importActual<typeof import('../services/progressTelemetryService')>(
    '../services/progressTelemetryService'
  );
  return {
    ...actual,
    subscribeDailyCheckIns: mockSubscribeDailyCheckIns,
    subscribeHydrationLogs: mockSubscribeHydrationLogs,
    saveDailyCheckIn: mockSaveDailyCheckIn,
    saveHydrationLog: mockSaveHydrationLog,
  };
});

vi.mock('../services/gymService', () => ({
  exportAccountProgressOnServer: vi.fn().mockResolvedValue({
    content: 'date,value\n',
    filename: 'alba.csv',
    mimeType: 'text/csv',
  }),
  deleteAccountOnServer: vi.fn().mockResolvedValue(undefined),
  isMfaRequiredError: () => false,
  normalizeUsername: (v: string) => v.toLowerCase(),
  canAccessCommunity: () => true,
  getEffectiveTier: () => 'pro',
  subscribeBodyMeasurements: (_uid: string, cb: (items: unknown[]) => void) => {
    cb([]);
    return () => {};
  },
  subscribeProgressPhotos: (_uid: string, cb: (items: unknown[]) => void) => {
    cb([]);
    return () => {};
  },
}));

vi.mock('../firebase', () => ({
  authErrorToSpanish: () => 'Error de autenticación',
  reauthenticateCurrentUser: vi.fn().mockResolvedValue(undefined),
  updateOrLinkUserPassword: vi.fn().mockResolvedValue('updated'),
  userHasPasswordProvider: () => true,
}));

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 480, height: 220 }}>{children}</div>
    ),
  };
});

import { ProgressView } from './ProgressView';
import { HamburgerSettingsView } from './app/HamburgerSettingsView';
import { getProgressTabStorageKey } from './progress/progressTypes';

const BASE_PROFILE: UserProfile = {
  uid: 'u-prog-view-1',
  displayName: 'Camila Torres',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  heightCm: 168,
  age: 27,
  sex: 'female',
  membershipTier: 'pro',
  lastAttendanceDate: getTodayKey(),
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '08:00',
};

const BASE_PREFS: UserAppPreferences = {
  userId: 'u-prog-view-1',
  language: 'es',
  weightUnit: 'kg',
  lengthUnit: 'cm',
  largeText: false,
  highContrast: false,
  reducedMotion: true,
  isPrivateAccount: false,
  hideLikeAndViewCounts: false,
  hideActivityStatus: false,
  allowDirectMessagesFrom: 'everyone',
  allowStoryRepliesFrom: 'everyone',
  teenSafeMode: false,
  hiddenWords: [],
  mutedTags: [],
  restrictedUserIds: [],
  bestFriendIds: [],
  savedPostIds: [],
  interestTopics: [],
  quickMoodNote: '',
  quickMoodNoteExpiresAtMs: 0,
  restDaysPerWeek: 2,
  restDayCodes: ['J', 'D'],
  streakProtectorMonthKey: getTodayKey().slice(0, 7),
  streakProtectorsUsedThisMonth: 0,
  streakProtectedDateKeys: [],
  vacationModeEnabled: false,
  vacationStartDateKey: '',
  vacationEndDateKey: '',
  targetWeightKg: 60,
};

const MONETIZATION: MonetizationSettings = {
  adsEnabled: false,
  adTitle: 'Alba Pro',
  adDescription: 'Analítica avanzada',
  adCtaText: 'Ver Pro',
  adTargetUrl: 'https://albafitness.app',
  proPriceUsd: 9.99,
  proCheckoutUrl: 'https://albafitness.app/pro',
};

function renderProgressView(overrides: Partial<React.ComponentProps<typeof ProgressView>> = {}) {
  return render(
    <ProgressView
      userEmail="camila@alba.app"
      profile={BASE_PROFILE}
      logs={[]}
      weights={[]}
      liftLogs={[]}
      nutritionLogs={[]}
      routines={[]}
      monetizationSettings={MONETIZATION}
      userAppPrefs={BASE_PREFS}
      onSaveAttendance={vi.fn()}
      onDeleteAttendance={vi.fn()}
      onSaveWeight={vi.fn()}
      onDeleteWeight={vi.fn()}
      onSaveLift={vi.fn()}
      onDeleteLift={vi.fn()}
      onSaveHeight={vi.fn()}
      onSaveNutritionParams={vi.fn()}
      onOpenMembership={vi.fn()}
      onGoToTraining={vi.fn()}
      onGoToNotifications={vi.fn()}
      onShareToCommunity={vi.fn()}
      onShareToChat={vi.fn()}
      {...overrides}
    />
  );
}

beforeEach(() => {
  window.localStorage.clear();
  mockSubscribeDailyCheckIns.mockImplementation(
    (_uid: string, onData: (items: DailyCheckInLog[]) => void) => {
      onData([]);
      return () => {};
    }
  );
  mockSubscribeHydrationLogs.mockImplementation(
    (_uid: string, onData: (items: HydrationLog[]) => void) => {
      onData([
        {
          id: getTodayKey(),
          userId: 'u-prog-view-1',
          dateKey: getTodayKey(),
          waterMl: 1500,
          targetMl: 2200,
        },
      ]);
      return () => {};
    }
  );
  mockSaveDailyCheckIn.mockImplementation(async (uid: string, input: Partial<DailyCheckInLog>) => ({
    id: input.dateKey || getTodayKey(),
    userId: uid,
    dateKey: input.dateKey || getTodayKey(),
    energy: input.energy ?? 4,
    sleepQuality: input.sleepQuality ?? 4,
    sleepHours: input.sleepHours,
    soreness: input.soreness ?? 2,
    stress: input.stress ?? 2,
    notes: input.notes,
  }));
  mockSaveHydrationLog.mockImplementation(async (uid: string, input: Partial<HydrationLog>) => ({
    id: input.dateKey || getTodayKey(),
    userId: uid,
    dateKey: input.dateKey || getTodayKey(),
    waterMl: input.waterMl ?? 1750,
    targetMl: input.targetMl ?? 2200,
  }));
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe('ProgressView — estructura compacta por pestañas, BottomSheet y período global', () => {
  it('inicia en la pestaña Resumen (sin pestaña Todo) con 5 pestañas fijas, grid 2x2, chequeo de hoy y CTA de informe mensual', async () => {
    renderProgressView();

    const tablist = screen.getByTestId('progress-tablist');
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Resumen',
      'Fuerza',
      'Cuerpo',
      'Hábitos',
      'Logros',
    ]);
    expect(screen.queryByRole('tab', { name: 'Todo' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Resumen' }).getAttribute('aria-selected')).toBe('true');

    // Only Resumen panel is mounted
    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-resumen')).toBeTruthy();
    });
    expect(screen.queryByTestId('progress-tab-panel-fuerza')).toBeNull();
    expect(screen.queryByTestId('progress-tab-panel-cuerpo')).toBeNull();
    expect(screen.queryByTestId('progress-tab-panel-habitos')).toBeNull();
    expect(screen.queryByTestId('progress-tab-panel-logros')).toBeNull();

    // Resumen blocks: WeeklyGoalSummaryCard + 2x2 grid + Today check-in + Monthly report CTA
    expect(screen.getByText(/Cumplimiento de meta semanal/i)).toBeTruthy();
    const kpiGrid = screen.getByTestId('progress-summary-kpi-grid');
    expect(kpiGrid.querySelectorAll('button').length).toBe(4);
    expect(screen.getByTestId('progress-summary-checkin')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver informe mensual/i })).toBeTruthy();

    // FutureIntegrationsReadinessCard must NOT appear in ProgressView
    expect(screen.queryByText(/Relojes y anillos/i)).toBeNull();
  });

  it('monta solo la pestaña activa, soporta selector global 7d/30d/90d y abre/cierra BottomSheet restaurando el foco', async () => {
    const today = getTodayKey();
    const onGoToTraining = vi.fn();
    const liftLogs: LiftLog[] = [
      {
        id: 'l1',
        userId: BASE_PROFILE.uid,
        exerciseName: 'Sentadilla trasera',
        muscleGroup: 'Piernas',
        weightKg: 80,
        sets: 8,
        reps: 6,
        rpe: 8,
        dateKey: today,
      },
    ];
    const logs: AttendanceLog[] = [
      {
        id: 'a1',
        userId: BASE_PROFILE.uid,
        dateKey: today,
        routineName: 'Pierna A',
        durationMinutes: 60,
        feeling: 'optimo',
      },
    ];
    const weights: WeightLog[] = [
      { id: 'w1', userId: BASE_PROFILE.uid, dateKey: today, weightKg: 64.2 },
    ];

    renderProgressView({
      logs,
      weights,
      liftLogs,
      onGoToTraining,
    });

    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-resumen')).toBeTruthy();
    });

    // Global period selector switches cleanly (7d / 30d / 90d)
    const periodGroup = screen.getByTestId('progress-global-period');
    const btn7d = within(periodGroup).getByRole('button', { name: '7d' });
    const btn90d = within(periodGroup).getByRole('button', { name: '90d' });
    fireEvent.click(btn7d);
    expect(btn7d.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Sesiones (7d)')).toBeTruthy();

    fireEvent.click(btn90d);
    expect(btn90d.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Sesiones (90d)')).toBeTruthy();

    // Switch to Fuerza -> unmounts Resumen, mounts only Fuerza
    fireEvent.click(screen.getByRole('tab', { name: 'Fuerza' }));
    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-fuerza')).toBeTruthy();
    });
    expect(screen.queryByTestId('progress-tab-panel-resumen')).toBeNull();

    // Tap compact card -> opens BottomSheet with full ExerciseStrengthCurveCard
    const card1Rm = screen.getByTestId('compact-card-exercise-1rm');
    card1Rm.focus();
    fireEvent.click(card1Rm);

    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeTruthy();
      expect(within(dialog).getByRole('button', { name: 'Carga máx.' })).toBeTruthy();
    });

    // Interactive filter inside detail sheet works
    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }));
    expect(screen.getByLabelText('Fecha inicial personalizada')).toBeTruthy();

    // Closing via Escape closes sheet and restores focus to triggering card
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(card1Rm);

    // Open muscle map compact card and inspect zones
    const muscleCard = screen.getByTestId('compact-card-muscle-map');
    muscleCard.focus();
    fireEvent.click(muscleCard);
    await waitFor(() => {
      expect(screen.getByText('Zona óptima')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Cerrar panel de detalle/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(muscleCard);

    // Switch to Hábitos -> open Cloud Hydration in BottomSheet and log +250 ml
    fireEvent.click(screen.getByRole('tab', { name: 'Hábitos' }));
    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-habitos')).toBeTruthy();
    });
    expect(screen.queryByTestId('progress-tab-panel-fuerza')).toBeNull();

    fireEvent.click(screen.getByTestId('compact-card-cloud-hydration'));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '+250 ml' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: '+250 ml' }));
    await waitFor(() => {
      expect(mockSaveHydrationLog).toHaveBeenCalledWith(
        BASE_PROFILE.uid,
        expect.objectContaining({ dateKey: today, waterMl: 1750 })
      );
    });
  });

  it('guarda chequeo de hoy y abre Informe mensual desde Resumen en BottomSheet', async () => {
    const today = getTodayKey();
    const onUpdateVacationMode = vi.fn().mockResolvedValue(undefined);
    renderProgressView({ onUpdateVacationMode });

    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-resumen')).toBeTruthy();
    });

    // Vacation mode toggle still works inside compact WeeklyGoalSummaryCard
    fireEvent.click(screen.getByRole('button', { name: /Modo vacaciones/i }));
    await waitFor(() => {
      expect(onUpdateVacationMode).toHaveBeenCalledWith(
        expect.objectContaining({ enabled: true })
      );
    });

    // Today's check-in submit inside Resumen
    const sleepInput = screen.getByLabelText('Horas de sueño manuales');
    fireEvent.change(sleepInput, { target: { value: '7.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar chequeo/i }));
    await waitFor(() => {
      expect(mockSaveDailyCheckIn).toHaveBeenCalledWith(
        BASE_PROFILE.uid,
        expect.objectContaining({
          dateKey: today,
          energy: 4,
          sleepQuality: 4,
          sleepHours: 7.5,
          soreness: 2,
          stress: 2,
        })
      );
    });

    // "Ver informe mensual" opens MonthlyReportCard inside BottomSheet
    fireEvent.click(screen.getByTestId('progress-open-monthly-report-btn'));
    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText(/Hidratación nube/i)).toBeTruthy();
    });
  });

  it('recuerda la última pestaña elegida por usuario y usa Resumen por defecto para otro usuario', async () => {
    const firstRender = renderProgressView();
    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-resumen')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Cuerpo' }));
    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-cuerpo')).toBeTruthy();
    });
    expect(window.localStorage.getItem(getProgressTabStorageKey(BASE_PROFILE.uid))).toBe('cuerpo');

    firstRender.unmount();

    // Same user remounts -> restores 'Cuerpo'
    const secondRender = renderProgressView();
    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-cuerpo')).toBeTruthy();
    });
    expect(screen.getByRole('tab', { name: 'Cuerpo' }).getAttribute('aria-selected')).toBe('true');
    secondRender.unmount();

    // Different user mounts -> defaults to 'Resumen'
    renderProgressView({
      profile: { ...BASE_PROFILE, uid: 'u-prog-view-other' },
    });
    await waitFor(() => {
      expect(screen.getByTestId('progress-tab-panel-resumen')).toBeTruthy();
    });
    expect(screen.getByRole('tab', { name: 'Resumen' }).getAttribute('aria-selected')).toBe('true');
  });

  it('mueve FutureIntegrationsReadinessCard a Ajustes (HamburgerSettingsView)', async () => {
    render(
      <HamburgerSettingsView
        profile={BASE_PROFILE}
        userEmail="camila@alba.app"
        isCurrentVerified={false}
        isAdmin={false}
        userAppPrefs={BASE_PREFS}
        themePreference="dark"
        isDark
        nutritionLogs={[]}
        onChangeThemePreference={vi.fn()}
        onSaveProfile={vi.fn().mockResolvedValue(undefined)}
        onUpdateAppPrefs={vi.fn().mockResolvedValue(undefined)}
        onOpenFullProfile={vi.fn()}
        onOpenMembership={vi.fn()}
        onBack={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    const integrationsToggle = screen.getByTestId('chevron-tab-integrations');
    fireEvent.click(integrationsToggle);

    await waitFor(() => {
      expect(screen.getByText(/Micronutrientes clave/i)).toBeTruthy();
      expect(screen.queryByText(/Relojes y anillos/i)).toBeNull();
      expect(screen.queryByText(/Próximamente/i)).toBeNull();
    });
  });
});
