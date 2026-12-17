// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NutritionMacrosCard } from './NutritionMacrosCard';
import type {
  MonetizationSettings,
  NutritionLog,
  UserProfile,
  WeightLog,
} from '../types';
import { getLastSevenDateKeys } from '../utils/weeklyNutritionEngine';

vi.mock('./AlbaFoodScanner', () => ({
  AlbaFoodScanner: ({ userId }: { userId: string }) => (
    <div data-testid="mock-alba-food-scanner">
      <p>Escáner cargado para {userId}</p>
      <button type="button">Analizar plato</button>
    </div>
  ),
}));

const REF_DATE = new Date(2026, 5, 21, 12, 0, 0);
const SEVEN_DAYS = getLastSevenDateKeys(REF_DATE);

const PRO_PROFILE: UserProfile = {
  uid: 'athlete-redesign-1',
  displayName: 'Sofía Alba',
  username: 'sofia_alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: SEVEN_DAYS[6],
  heightCm: 168,
  age: 28,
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
  { id: 'w-1', userId: PRO_PROFILE.uid, dateKey: SEVEN_DAYS[6], weightKg: 63.5 },
];

const TODAY_LOG: NutritionLog = {
  id: 'log_today_1',
  userId: PRO_PROFILE.uid,
  dateKey: SEVEN_DAYS[6],
  mealSlot: 'almuerzo',
  dishTitle: 'Pollo con arroz',
  entryMethod: 'photo_ai',
  items: [
    {
      id: 'it_1',
      name: 'Pechuga de pollo',
      grams: 180,
      source: 'alba_catalog',
      caloriesKcal: 297,
      proteinG: 55.8,
      carbsG: 0,
      fatG: 6.5,
      fiberG: 0,
      sodiumMg: 120,
      sugarsG: 0,
    },
  ],
  totalCalories: 297,
  totalProteinG: 55.8,
  totalCarbsG: 0,
  totalFatG: 6.5,
  totalFiberG: 0,
  totalSodiumMg: 120,
  totalSugarsG: 0,
};

describe('NutritionMacrosCard — Rediseño Cal AI + Alba Fitness (Resumen primero, Chevrons y Ventana Alba Food Scanner)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.body.style.overflow = '';
  });

  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove('dark');
    document.body.style.overflow = '';
  });

  it('muestra el Resumen del día en primer lugar y despliega/contrae cada pestaña tipo Chevron con contenido real', () => {
    render(
      <NutritionMacrosCard
        userEmail="sofia@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        nutritionLogs={[TODAY_LOG]}
        waterByDateMl={{ [SEVEN_DAYS[6]]: 1250 }}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    const hero = screen.getByTestId('nutrition-daily-summary-hero');
    const chevronTabs = screen.getByTestId('nutrition-chevron-tabs');

    // Resumen del día aparece estrictamente antes de las pestañas Chevron en el DOM
    expect(
      hero.compareDocumentPosition(chevronTabs) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Datos reales del día en el resumen (sin inventar cifras)
    expect(hero.textContent).toContain('Resumen del día');
    expect(hero.textContent).toContain('297 kcal hoy');
    expect(hero.textContent).toContain('1 comida registrada');
    expect(hero.textContent).toContain('Proteínas');
    expect(hero.textContent).toContain('Carbos');
    expect(hero.textContent).toContain('Grasas');

    // Hidratación empieza contraída y se despliega al presionar su pestaña Chevron
    const hydrationBtn = screen.getByTestId('nutrition-chevron-trigger-hydration');
    expect(hydrationBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('nutrition-chevron-panel-hydration')).toBeNull();

    fireEvent.click(hydrationBtn);
    expect(hydrationBtn.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('nutrition-chevron-panel-hydration')).toBeTruthy();
    expect(screen.getByTestId('animated-water-vessel')).toBeTruthy();

    // Micronutrientes/suplementos/ayuno empieza contraída y se despliega al tocar su Chevron
    const extrasBtn = screen.getByTestId('nutrition-chevron-trigger-extras');
    expect(extrasBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(extrasBtn);
    expect(extrasBtn.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('nutrition-extras-section')).toBeTruthy();

    // Resumen semanal y Planificador se despliegan en sus respectivos Chevrons
    const weekBtn = screen.getByTestId('nutrition-tab-week');
    expect(weekBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(weekBtn);
    expect(weekBtn.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('weekly-nutrition-summary-card')).toBeTruthy();

    const plannerBtn = screen.getByTestId('nutrition-tab-planner');
    expect(plannerBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(plannerBtn);
    expect(plannerBtn.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('weekly-meal-planner-view')).toBeTruthy();

    // Contraer todo colapsa todas las pestañas Chevron y Expandir todo las vuelve a abrir
    const toggleAllBtn = screen.getByTestId('nutrition-toggle-all-chevrons');
    fireEvent.click(toggleAllBtn);
    expect(hydrationBtn.getAttribute('aria-expanded')).toBe('false');
    expect(extrasBtn.getAttribute('aria-expanded')).toBe('false');
    expect(weekBtn.getAttribute('aria-expanded')).toBe('false');
    expect(plannerBtn.getAttribute('aria-expanded')).toBe('false');
    expect(toggleAllBtn.textContent).toBe('Expandir todo');
  });

  it('abre Alba Food Scanner en ventana aparte (portal), bloquea scroll, cierra con botón Regresar y Escape conservando el estado previo', async () => {
    render(
      <NutritionMacrosCard
        userEmail="sofia@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        nutritionLogs={[TODAY_LOG]}
        waterByDateMl={{}}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    // El usuario modifica su estado previo en Nutrición: abre Hidratación y elige Vegetariana
    fireEvent.click(screen.getByTestId('nutrition-chevron-trigger-hydration'));
    fireEvent.click(screen.getByRole('button', { name: 'Vegetariana' }));
    expect(
      screen.getByTestId('nutrition-chevron-trigger-hydration').getAttribute('aria-expanded')
    ).toBe('true');

    // Abre Alba Food Scanner en ventana aparte
    const openBtn = screen.getByTestId('open-food-scanner-btn');
    fireEvent.click(openBtn);

    const scannerWindow = screen.getByTestId('alba-food-scanner-window');
    expect(scannerWindow.getAttribute('role')).toBe('dialog');
    expect(scannerWindow.getAttribute('aria-modal')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.getByTestId('scanner-window-back-btn').textContent).toContain(
      'Regresar a Nutrición'
    );

    await waitFor(() => {
      expect(screen.getByTestId('mock-alba-food-scanner')).toBeTruthy();
    });

    // Regresar cierra la ventana, restaura el scroll del body y conserva todo el estado previo
    fireEvent.click(screen.getByTestId('scanner-window-back-btn'));
    expect(screen.queryByTestId('alba-food-scanner-window')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(
      screen.getByTestId('nutrition-chevron-trigger-hydration').getAttribute('aria-expanded')
    ).toBe('true');
    expect(screen.getByText(/Vegetariana ·/i)).toBeTruthy();

    // También permite abrir desde Resumen semanal y cerrar con tecla Escape
    fireEvent.click(screen.getByTestId('nutrition-tab-week'));
    fireEvent.click(openBtn);
    expect(screen.getByTestId('alba-food-scanner-window')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('alba-food-scanner-window')).toBeNull();
    expect(screen.getByTestId('nutrition-tab-week').getAttribute('aria-expanded')).toBe('true');
  });

  it('cuando Alba Food Scanner se abre desde otra pestaña (ej. Inicio), muestra Regresar a Inicio y ejecuta el retorno al volver', async () => {
    const onReturnFromScanner = vi.fn();
    render(
      <NutritionMacrosCard
        userEmail="sofia@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        nutritionLogs={[TODAY_LOG]}
        waterByDateMl={{}}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        openScannerSignal={1}
        scannerReturnLabel="Inicio"
        onReturnFromScanner={onReturnFromScanner}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    const backBtn = await screen.findByTestId('scanner-window-back-btn');
    expect(backBtn.textContent).toContain('Regresar a Inicio');

    fireEvent.click(backBtn);
    expect(onReturnFromScanner).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('alba-food-scanner-window')).toBeNull();
  });

  it('mantiene legibilidad (>= 12 px), objetivos táctiles (>= 44-48 px), modo claro/oscuro y fluidez en móvil 360 px', () => {
    // Simula viewport móvil 360px y modo oscuro
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 360,
    });
    document.documentElement.classList.add('dark');

    const { container, rerender } = render(
      <NutritionMacrosCard
        userEmail="sofia@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        nutritionLogs={[TODAY_LOG]}
        waterByDateMl={{ [SEVEN_DAYS[6]]: 1500 }}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );

    // Identidad Alba Fitness en superficies oscuras y acento #F04E23
    const hero = screen.getByTestId('nutrition-daily-summary-hero');
    expect(hero.className).toContain('dark:bg-[#13161B]');
    expect(hero.innerHTML).toContain('#F04E23');

    // Sin micro-texto (< 12 px)
    expect(
      container.querySelectorAll('[class*="text-[10px]"], [class*="text-[11px]"]').length
    ).toBe(0);

    // Todos los botones Chevron cumplen objetivo táctil >= 48 px (min-h-[64px])
    const chevronButtons = container.querySelectorAll<HTMLButtonElement>(
      '[data-testid^="nutrition-chevron-trigger-"], [data-testid="nutrition-tab-week"], [data-testid="nutrition-tab-planner"]'
    );
    expect(chevronButtons.length).toBeGreaterThanOrEqual(5);
    chevronButtons.forEach((btn) => {
      expect(btn.className).toContain('min-h-[64px]');
    });

    // Cambia a modo claro y verifica que sigue renderizando limpio sin errores
    document.documentElement.classList.remove('dark');
    rerender(
      <NutritionMacrosCard
        userEmail="sofia@alba.test"
        profile={PRO_PROFILE}
        weights={WEIGHTS}
        nutritionLogs={[TODAY_LOG]}
        waterByDateMl={{ [SEVEN_DAYS[6]]: 1500 }}
        referenceDate={REF_DATE}
        monetizationSettings={MONETIZATION}
        onOpenMembership={vi.fn()}
        onSaveNutritionParams={vi.fn(async () => {})}
      />
    );
    expect(screen.getByTestId('nutrition-daily-summary-hero')).toBeTruthy();
  });
});
