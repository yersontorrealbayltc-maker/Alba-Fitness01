// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NutritionMacrosCard } from './NutritionMacrosCard';
import type {
  MonetizationSettings,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';

const { mockSaveNutritionLogEntry } = vi.hoisted(() => ({
  mockSaveNutritionLogEntry: vi.fn<(payload: Record<string, unknown>) => Promise<string>>(
    async () => 'nut_mock_1'
  ),
}));

vi.mock('../services/nutritionService', async (importOriginal) => {
  const original = await importOriginal<typeof import('../services/nutritionService')>();
  return {
    ...original,
    saveNutritionLogEntry: mockSaveNutritionLogEntry,
    subscribeNutritionLogs: vi.fn(() => () => {}),
  };
});

const REF_DATE = new Date(2026, 5, 15, 12, 0, 0); // Monday 2026-06-15

const PRO_PROFILE: UserProfile = {
  uid: 'athlete-n4-test',
  displayName: 'Carlos Alba',
  username: 'carlos_alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '2026-06-15',
  heightCm: 175,
  age: 28,
  sex: 'male',
  membershipTier: 'pro',
  proStatus: 'active',
};

const MONETIZATION: MonetizationSettings = {
  adsEnabled: false,
  adTitle: '',
  adDescription: '',
  adCtaText: '',
  adTargetUrl: '',
  proPriceUsd: 2.99,
  proCheckoutUrl: '',
};

const WEIGHTS: WeightLog[] = [
  { id: 'w-1', userId: PRO_PROFILE.uid, dateKey: '2026-06-15', weightKg: 75.0 },
];

const ROUTINES: WorkoutRoutine[] = [
  {
    id: 'r-lun',
    userId: PRO_PROFILE.uid,
    title: 'Torso Fuerza',
    focus: 'strength',
    estimatedMinutes: 55,
    assignedByCoach: false,
    scheduledDays: ['LUN'],
    exercises: [
      {
        id: 'ex-1',
        name: 'Press militar',
        muscleGroup: 'Hombros',
        sets: 4,
        reps: '8',
        weightKg: 45,
        restSeconds: 120,
      },
    ],
  },
];

describe('NutritionMacrosCard — Fase N4 (Planificador semanal y lista de compras)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockSaveNutritionLogEntry.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('permite filtrar por vegetariano/sin lácteos/alergias, cambiar una comida y registrar en 1 toque', async () => {
    render(
      <NutritionMacrosCard
        userEmail="carlos@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        routines={ROUTINES}
        nutritionLogs={[]}
        waterByDateMl={{}}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    // Open Plan semanal tab
    fireEvent.click(screen.getByTestId('nutrition-tab-planner'));
    expect(screen.getByTestId('weekly-meal-planner-view')).toBeTruthy();

    // Activate vegetarian + dairy-free + egg allergy
    fireEvent.click(screen.getByTestId('pref-toggle-vegetarian'));
    fireEvent.click(screen.getByTestId('pref-toggle-dairy-free'));
    fireEvent.click(screen.getByTestId('pref-allergy-huevo'));

    expect(screen.getByTestId('pref-toggle-vegetarian').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('pref-toggle-dairy-free').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('pref-allergy-huevo').getAttribute('aria-pressed')).toBe('true');

    // Verify rendered menu contains no meat/dairy/egg terms
    const menuText = screen.getByTestId('weekly-meal-planner-view').textContent || '';
    expect(menuText).not.toMatch(/Pechuga de pollo|Carne mechada|Queso blanco|Huevo entero/i);

    // Swap almuerzo to a different compatible alternative
    const beforeTitle = screen.getByTestId('planned-meal-title-almuerzo').textContent;
    fireEvent.click(screen.getByTestId('swap-meal-btn-almuerzo'));
    const optionsContainer = screen.getByTestId('swap-options-almuerzo');
    const enabledOptions = Array.from(optionsContainer.querySelectorAll('button')).filter(
      (btn) => !btn.disabled
    );
    expect(enabledOptions.length).toBeGreaterThan(0);
    fireEvent.click(enabledOptions[0]);

    const afterTitle = screen.getByTestId('planned-meal-title-almuerzo').textContent;
    expect(afterTitle).not.toBe(beforeTitle);

    // 1-tap log planned meal to today's journal
    fireEvent.click(screen.getByTestId('log-meal-btn-almuerzo'));
    await waitFor(() => {
      expect(mockSaveNutritionLogEntry).toHaveBeenCalledTimes(1);
    });

    const loggedPayload = mockSaveNutritionLogEntry.mock.calls[0]?.[0] as unknown as {
      userId: string;
      dateKey: string;
      mealSlot: string;
      dishTitle: string;
      entryMethod: string;
      items: unknown[];
    };
    expect(loggedPayload.userId).toBe(PRO_PROFILE.uid);
    expect(loggedPayload.dateKey).toBe('2026-06-15');
    expect(loggedPayload.mealSlot).toBe('almuerzo');
    expect(loggedPayload.dishTitle).toBe(afterTitle);
    expect(loggedPayload.entryMethod).toBe('manual');
    expect(loggedPayload.items.length).toBeGreaterThan(0);

    expect(screen.getByTestId('planner-status-banner').textContent).toContain(
      'registrada en tu diario'
    );
  });

  it('muestra la lista de compras agrupada con casillas interactivas y opción de compartir como texto', async () => {
    const writeTextMock = vi.fn<(text: string) => Promise<void>>(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <NutritionMacrosCard
        userEmail="carlos@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        routines={ROUTINES}
        nutritionLogs={[]}
        waterByDateMl={{}}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    fireEvent.click(screen.getByTestId('nutrition-tab-planner'));
    fireEvent.click(screen.getByTestId('planner-subtab-shopping'));

    const shoppingSection = screen.getByTestId('weekly-shopping-list-section');
    const checkboxes = shoppingSection.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"]'
    );
    expect(checkboxes.length).toBeGreaterThan(5);

    // Check first item off
    fireEvent.click(checkboxes[0]);
    expect(checkboxes[0].checked).toBe(true);
    expect(shoppingSection.textContent).toContain('1 de ');

    // Share as plain text
    fireEvent.click(screen.getByTestId('share-shopping-list-btn'));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });

    const copiedText = writeTextMock.mock.calls[0]?.[0] ?? '';
    expect(copiedText).toContain('Lista de compras Alba Fitness');
    expect(copiedText).toContain('[x] ');
    expect(copiedText).toContain('[ ] ');
    expect(screen.getByTestId('shopping-text-preview')).toBeTruthy();
  });
});
