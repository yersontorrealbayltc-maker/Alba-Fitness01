// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NutritionExtrasSection } from './NutritionExtrasSection';
import { NutritionLabelScannerPanel } from './NutritionLabelScannerPanel';
import type { FoodNutritionItem } from '../../types';

const mockScanNutritionLabelPhoto = vi.fn();
const mockCompressImageFile = vi.fn();

vi.mock('../../services/nutritionService', () => ({
  scanNutritionLabelPhoto: (...args: unknown[]) => mockScanNutritionLabelPhoto(...args),
}));

vi.mock('../../utils/mediaUtils', () => ({
  compressImageFile: (...args: unknown[]) => mockCompressImageFile(...args),
}));

describe('Fase N6 UI — NutritionExtrasSection & NutritionLabelScannerPanel', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('displays "Dato no disponible" for missing micronutrients and real totals when USDA data is present', () => {
    const itemsWithPartialMicros: FoodNutritionItem[] = [
      {
        id: 'usda_1',
        name: 'Salmón USDA',
        grams: 150,
        caloriesKcal: 309,
        proteinG: 33.2,
        carbsG: 0,
        fatG: 18.5,
        fiberG: 0,
        sodiumMg: 92,
        sugarsG: 0,
        source: 'usda_fdc',
        micronutrients: {
          ironMg: 0.5,
          calciumMg: 23,
          potassiumMg: 576,
          vitaminDMcg: 19.5,
          vitaminCMg: null,
        },
      },
    ];

    render(
      <NutritionExtrasSection
        userId="u_n6_micro"
        dateKey="2026-05-12"
        todayFoodItems={itemsWithPartialMicros}
        sex="male"
        referenceDate={new Date(2026, 4, 12, 11, 0)}
      />
    );

    expect(screen.getByTestId('micro-item-ironMg').textContent).toContain('0.5 mg');
    expect(screen.getByTestId('micro-item-calciumMg').textContent).toContain('23 mg');
    expect(screen.getByTestId('micro-item-potassiumMg').textContent).toContain('576 mg');
    expect(screen.getByTestId('micro-item-vitaminDMcg').textContent).toContain('19.5 µg');
    expect(screen.getByTestId('micro-item-vitaminCMg').textContent).toContain('Dato no disponible');
    expect(screen.getByTestId('micro-item-vitaminCMg').getAttribute('data-has-data')).toBe('false');
  });

  it('lets users optionally enable creatine/protein powder, set reminder time, and mark taken today', () => {
    render(
      <NutritionExtrasSection
        userId="u_n6_supp"
        dateKey="2026-05-12"
        todayFoodItems={[]}
        referenceDate={new Date(2026, 4, 12, 10, 30)}
      />
    );

    const creatineSwitch = screen.getByTestId('supplement-toggle-creatina');
    expect(creatineSwitch.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(creatineSwitch);
    expect(creatineSwitch.getAttribute('aria-checked')).toBe('true');

    // Reminder time is 09:00 by default and current time is 10:30 -> pending today
    expect(screen.getByTestId('supplement-reminder-due-creatina')).toBeTruthy();

    fireEvent.click(screen.getByTestId('supplement-taken-creatina'));
    expect(screen.queryByTestId('supplement-reminder-due-creatina')).toBeNull();
    expect(screen.getByTestId('supplement-taken-creatina').textContent).toContain('Tomado hoy');
  });

  it('keeps intermittent fasting OFF by default with health disclaimer and starts/stops timer when enabled', () => {
    render(
      <NutritionExtrasSection
        userId="u_n6_fast"
        dateKey="2026-05-12"
        todayFoodItems={[]}
        referenceDate={new Date(2026, 4, 12, 10, 0)}
      />
    );

    const fastingSwitch = screen.getByTestId('fasting-enabled-switch');
    expect(fastingSwitch.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByTestId('fasting-timer-controls')).toBeNull();
    expect(screen.getByTestId('fasting-health-disclaimer').textContent?.toLowerCase()).toContain(
      'profesional de la salud'
    );

    // Enable optional fasting
    fireEvent.click(fastingSwitch);
    expect(fastingSwitch.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('fasting-timer-controls')).toBeTruthy();

    // Start fast
    fireEvent.click(screen.getByTestId('fasting-start-btn'));
    expect(screen.getByTestId('fasting-stop-btn')).toBeTruthy();

    // Finish fast
    fireEvent.click(screen.getByTestId('fasting-stop-btn'));
    expect(screen.getByTestId('fasting-start-btn')).toBeTruthy();
  });

  it('scans a nutrition label photo, lets user manually edit values, and adds the edited item', async () => {
    mockCompressImageFile.mockResolvedValue('data:image/jpeg;base64,ZmFrZQ==');
    mockScanNutritionLabelPhoto.mockResolvedValue({
      productName: 'Leche de almendras fortificada',
      brand: 'Alba',
      servingGrams: 240,
      basis: 'per_serving',
      caloriesKcal: 60,
      proteinG: 2,
      carbsG: 8,
      fatG: 2.5,
      fiberG: 1,
      sugarsG: 7,
      sodiumMg: 150,
      micronutrients: {
        ironMg: 0.7,
        calciumMg: 300,
        potassiumMg: 160,
        vitaminDMcg: 2.5,
        vitaminCMg: null,
      },
      notes: 'Lectura orientativa de la etiqueta.',
    });

    const onAdd = vi.fn();
    render(<NutritionLabelScannerPanel onAddScannedLabelItem={onAdd} />);

    const fileInput = screen.getByTestId('label-photo-file-input');
    const file = new File(['dummy'], 'etiqueta.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId('nutrition-label-editor-form')).toBeTruthy();
    });

    // User manually edits calories and protein before confirming
    fireEvent.change(screen.getByTestId('label-input-kcal'), { target: { value: '70' } });
    fireEvent.change(screen.getByTestId('label-input-protein'), { target: { value: '3.5' } });

    fireEvent.click(screen.getByTestId('label-add-to-meal-btn'));

    expect(onAdd).toHaveBeenCalledTimes(1);
    const addedRow = onAdd.mock.calls[0][0];
    expect(addedRow.name).toBe('Leche de almendras fortificada');
    expect(addedRow.grams).toBe(240);
    expect(addedRow.caloriesKcal).toBe(70);
    expect(addedRow.proteinG).toBe(3.5);
    expect(addedRow.micronutrients).toEqual({
      ironMg: 0.7,
      calciumMg: 300,
      potassiumMg: 160,
      vitaminDMcg: 2.5,
      vitaminCMg: null,
    });
  });
});
