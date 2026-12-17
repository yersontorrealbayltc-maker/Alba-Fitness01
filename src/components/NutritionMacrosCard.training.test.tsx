// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NutritionMacrosCard } from './NutritionMacrosCard';
import { HamburgerSettingsView } from './app/HamburgerSettingsView';
import type {
  AttendanceLog,
  MonetizationSettings,
  UserAppPreferences,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import { calculateNutritionPlan } from '../utils/nutritionPlanner';
import { setTrainingNutritionEnabled } from '../utils/trainingNutritionEngine';

vi.mock('../firebase', () => ({
  authErrorToSpanish: () => '',
  reauthenticateCurrentUser: vi.fn(async () => {}),
  updateOrLinkUserPassword: vi.fn(async () => 'updated'),
  userHasPasswordProvider: () => false,
}));

vi.mock('../services/gymService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/gymService')>();
  return {
    ...actual,
    deleteAccountOnServer: vi.fn(async () => {}),
    exportAccountProgressOnServer: vi.fn(async () => ({
      content: '',
      filename: 'export.json',
      mimeType: 'application/json',
    })),
    isMfaRequiredError: () => false,
  };
});

// Monday 2026-06-15 -> 'lun'
const MONDAY_DATE = new Date(2026, 5, 15, 12, 0, 0);
const MONDAY_KEY = '2026-06-15';

const PRO_PROFILE: UserProfile = {
  uid: 'athlete-n1-test',
  displayName: 'Carlos Alba',
  username: 'carlos_alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 5,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: MONDAY_KEY,
  heightCm: 178,
  age: 28,
  sex: 'male',
  membershipTier: 'pro',
  proStatus: 'active',
};

const WEIGHTS: WeightLog[] = [
  { id: 'w-1', userId: PRO_PROFILE.uid, dateKey: MONDAY_KEY, weightKg: 78 },
];

const MONETIZATION: MonetizationSettings = {
  adsEnabled: false,
  adTitle: '',
  adDescription: '',
  adCtaText: '',
  adTargetUrl: '',
  proPriceUsd: 2.99,
  proCheckoutUrl: '',
};

const APP_PREFS: UserAppPreferences = {
  userId: PRO_PROFILE.uid,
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
  restDaysPerWeek: 2,
  restDayCodes: ['dom'],
  streakProtectorMonthKey: '2026-06',
  streakProtectorsUsedThisMonth: 0,
  streakProtectedDateKeys: [],
};

const STRENGTH_ROUTINE: WorkoutRoutine = {
  id: 'rut-fuerza-lun',
  userId: PRO_PROFILE.uid,
  title: 'Empuje — Fuerza Pesada',
  focus: 'strength',
  scheduledDays: ['lun', 'jue'],
  estimatedMinutes: 60,
  assignedByCoach: false,
  exercises: [
    {
      id: 'e1',
      name: 'Press de banca',
      muscleGroup: 'Pecho',
      sets: 4,
      reps: '6',
      weightKg: 85,
      restSeconds: 120,
    },
  ],
};

describe('NutritionMacrosCard + Ajustes — Fase N1', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setTrainingNutritionEnabled(PRO_PROFILE.uid, true);
  });

  afterEach(() => {
    cleanup();
  });

  it('muestra etiqueta de día de fuerza, tarjeta Antes y después de entrenar con comida local y aviso general', () => {
    render(
      <NutritionMacrosCard
        userEmail="carlos@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        routines={[STRENGTH_ROUTINE]}
        attendanceLogs={[]}
        referenceDate={MONDAY_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    expect(screen.getByTestId('training-day-nutrition-label').textContent).toContain(
      'Día de fuerza: +carbohidratos'
    );
    const fuelingCard = screen.getByTestId('training-fueling-card');
    expect(fuelingCard).toBeTruthy();
    expect(screen.getByText('Antes y después de entrenar')).toBeTruthy();
    expect((fuelingCard.textContent || '').toLowerCase()).toContain('arepa');
    expect((fuelingCard.textContent || '').toLowerCase()).toContain('banano');
    expect(screen.getByTestId('training-nutrition-disclaimer').textContent).toContain(
      'no sustituyen'
    );
    expect(screen.queryByTestId('intra-workout-carbs-card')).toBeNull();
  });

  it('muestra sugerencia de carbohidratos de fácil digestión durante la sesión cuando dura > 90 min', () => {
    const longSession: AttendanceLog = {
      id: 'att-long',
      userId: PRO_PROFILE.uid,
      dateKey: MONDAY_KEY,
      routineName: 'Fondo ciclismo ruta',
      durationMinutes: 110,
      notes: 'Resistencia aeróbica larga',
    };

    render(
      <NutritionMacrosCard
        userEmail="carlos@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        routines={[]}
        attendanceLogs={[longSession]}
        referenceDate={MONDAY_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    expect(screen.getByTestId('training-day-nutrition-label').textContent).toContain(
      'Día de cardio y resistencia: +carbohidratos'
    );
    const intraCard = screen.getByTestId('intra-workout-carbs-card');
    expect(intraCard).toBeTruthy();
    expect(intraCard.textContent).toContain('carbohidratos de fácil digestión');
    expect((intraCard.textContent || '').toLowerCase()).toContain('banano');
  });

  it('permite desactivar el ajuste desde Ajustes (HamburgerSettingsView) y restaura las metas base en vivo', () => {
    const basePlan = calculateNutritionPlan({
      weightKg: 78,
      heightCm: 178,
      age: 28,
      sex: 'male',
      goal: 'hypertrophy',
      weeklyTargetDays: 5,
    });

    render(
      <div>
        <NutritionMacrosCard
          userEmail="carlos@alba.test"
          profile={PRO_PROFILE}
          weights={WEIGHTS}
          routines={[STRENGTH_ROUTINE]}
          attendanceLogs={[]}
          referenceDate={MONDAY_DATE}
          monetizationSettings={MONETIZATION}
          onOpenMembership={vi.fn()}
          onSaveNutritionParams={vi.fn(async () => {})}
        />
        <HamburgerSettingsView
          profile={PRO_PROFILE}
          userEmail="carlos@alba.test"
          isCurrentVerified
          isAdmin={false}
          userAppPrefs={APP_PREFS}
          themePreference="dark"
          initialSection="nutrition"
          onChangeThemePreference={vi.fn()}
          onSaveProfile={vi.fn(async () => {})}
          onUpdateAppPrefs={vi.fn(async () => {})}
          onOpenFullProfile={vi.fn()}
          onOpenMembership={vi.fn()}
          onBack={vi.fn()}
          onLogout={vi.fn()}
        />
      </div>
    );

    expect(screen.getByTestId('training-day-nutrition-label')).toBeTruthy();
    expect(screen.getByTestId('training-fueling-card')).toBeTruthy();
    expect(screen.getByTestId('settings-training-nutrition-disclaimer').textContent).toContain(
      'no sustituyen'
    );

    const toggleBtn = screen.getByTestId('hub-toggle-training-nutrition');
    expect(toggleBtn.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-checked')).toBe('false');

    expect(screen.queryByTestId('training-day-nutrition-label')).toBeNull();
    expect(screen.queryByTestId('training-fueling-card')).toBeNull();
    expect(screen.getByText(String(basePlan.targetCalories))).toBeTruthy();
  });
});
