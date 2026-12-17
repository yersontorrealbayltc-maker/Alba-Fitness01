// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NutritionMacrosCard } from './NutritionMacrosCard';
import type {
  MonetizationSettings,
  NutritionLog,
  UserProfile,
  WeightLog,
} from '../types';
import { getLastSevenDateKeys } from '../utils/weeklyNutritionEngine';

const REF_DATE = new Date(2026, 5, 21, 12, 0, 0);
const SEVEN_DAYS = getLastSevenDateKeys(REF_DATE);

const PRO_PROFILE: UserProfile = {
  uid: 'athlete-n3-test',
  displayName: 'María Alba',
  username: 'maria_alba',
  goal: 'strength',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: SEVEN_DAYS[6],
  heightCm: 168,
  age: 29,
  sex: 'female',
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
  { id: 'w-1', userId: PRO_PROFILE.uid, dateKey: SEVEN_DAYS[0], weightKg: 64.4 },
  { id: 'w-2', userId: PRO_PROFILE.uid, dateKey: SEVEN_DAYS[6], weightKg: 64.0 },
];

function buildLog(dateKey: string, idx: number, calories: number, protein: number, fiber: number): NutritionLog {
  return {
    id: `log_${idx}_${dateKey}`,
    userId: PRO_PROFILE.uid,
    dateKey,
    mealSlot: 'almuerzo',
    dishTitle: 'Almuerzo balanceado',
    entryMethod: 'manual',
    items: [
      {
        id: `it_${idx}_1`,
        name: 'Pechuga de pollo sin piel',
        category: 'CARNES Y AVES',
        grams: 180,
        source: 'alba_catalog',
        caloriesKcal: 297,
        proteinG: protein,
        carbsG: 0,
        fatG: 6,
        fiberG: 0,
        sodiumMg: 100,
        sugarsG: 0,
      },
      {
        id: `it_${idx}_2`,
        name: 'Caraotas negras guisadas venezolanas (aprox.)',
        category: 'LEGUMBRES Y DERIVADOS',
        grams: 160,
        source: 'alba_catalog',
        caloriesKcal: 234,
        proteinG: 13,
        carbsG: 35,
        fatG: 5,
        fiberG: fiber,
        sodiumMg: 120,
        sugarsG: 2,
      },
      {
        id: `it_${idx}_3`,
        name: 'Banano / cambur',
        category: 'FRUTAS',
        grams: 120,
        source: 'alba_catalog',
        caloriesKcal: 107,
        proteinG: 1.3,
        carbsG: 27,
        fatG: 0.4,
        fiberG: 3,
        sodiumMg: 1,
        sugarsG: 14,
      },
      {
        id: `it_${idx}_4`,
        name: 'Arepa de harina de maíz, asada (aprox.)',
        category: 'CEREALES, PANES Y DERIVADOS',
        grams: 120,
        source: 'alba_catalog',
        caloriesKcal: 228,
        proteinG: 4.8,
        carbsG: 48,
        fatG: 1.8,
        fiberG: 3,
        sodiumMg: 60,
        sugarsG: 1,
      },
    ],
    totalCalories: calories,
    totalProteinG: protein,
    totalCarbsG: 180,
    totalFatG: 55,
    totalFiberG: fiber,
    totalSodiumMg: 800,
    totalSugarsG: 20,
  };
}

describe('NutritionMacrosCard — Fase N3 (pestaña Semana, puntuación amable y tono ámbar)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('muestra semana completa (7/7), días de proteína (5/7), tendencia de peso, recomendación única y tono ámbar positivo en excesos', () => {
    // 5 days hit protein (>=115g), 2 days below; today exceeds calories by +450 kcal
    const logs = SEVEN_DAYS.map((dateKey, idx) =>
      buildLog(dateKey, idx, idx === 6 ? 2650 : 1950, idx < 5 ? 120 : 75, 28)
    );
    const waterMap = Object.fromEntries(SEVEN_DAYS.map((k) => [k, 2500]));

    render(
      <NutritionMacrosCard
        userEmail="maria@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        nutritionLogs={logs}
        waterByDateMl={waterMap}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    // Hoy tab renders today's gentle score card with amber positive excess banner
    expect(screen.getByTestId('gentle-daily-score-card')).toBeTruthy();
    const excessBanner = screen.getByTestId('gentle-score-excess-banner');
    expect(excessBanner.className).toContain('amber');
    expect(excessBanner.className).not.toContain('red-');

    // Switch to Semana tab
    fireEvent.click(screen.getByTestId('nutrition-tab-week'));
    expect(screen.getByTestId('weekly-nutrition-summary-card')).toBeTruthy();
    expect(screen.getByTestId('weekly-protein-days').textContent).toContain('5/7');
    expect(screen.getByTestId('weekly-consistency').textContent).toContain('7/7');
    expect(screen.getByTestId('weekly-weight-trend').textContent).toContain('-0.4 kg');
    expect(screen.getByTestId('weekly-single-recommendation').textContent).toContain(
      'Recomendación de la semana'
    );
  });

  it('muestra semana incompleta (3/7) con constancia parcial y promedios reales', () => {
    const partialLogs = [
      buildLog(SEVEN_DAYS[1], 1, 1800, 115, 24),
      buildLog(SEVEN_DAYS[3], 2, 2000, 120, 26),
      buildLog(SEVEN_DAYS[6], 3, 1900, 110, 25),
    ];

    render(
      <NutritionMacrosCard
        userEmail="maria@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        nutritionLogs={partialLogs}
        waterByDateMl={{}}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    fireEvent.click(screen.getByTestId('nutrition-tab-week'));
    expect(screen.getByTestId('weekly-consistency').textContent).toContain('3/7');
    expect(screen.getByTestId('weekly-avg-calories').textContent).toContain('1900');
    expect(screen.getByTestId('weekly-single-recommendation').textContent).toContain('Repetir');
  });

  it('muestra semana vacía (0/7) con estado amigable y botón para registrar primera comida', () => {
    render(
      <NutritionMacrosCard
        userEmail="maria@alba.test"
        profile={PRO_PROFILE}
        weights={[]}
        nutritionLogs={[]}
        waterByDateMl={{}}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    fireEvent.click(screen.getByTestId('nutrition-tab-week'));
    expect(screen.getByTestId('weekly-consistency').textContent).toContain('0/7');
    expect(screen.getByTestId('weekly-avg-calories').textContent).toBe('—');
    expect(screen.getByRole('button', { name: /Registrar primera comida/i })).toBeTruthy();
  });
});
