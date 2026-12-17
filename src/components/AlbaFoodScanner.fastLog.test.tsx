// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AlbaFoodScanner } from './AlbaFoodScanner';
import type { NutritionLog } from '../types';
import { getTodayKey } from '../utils/fitnessUtils';

const mocks = vi.hoisted(() => ({
  fetchFoodScannerStatus: vi.fn(),
  subscribeNutritionLogs: vi.fn(),
  searchNutritionFood: vi.fn(),
  saveNutritionLogEntry: vi.fn(),
  deleteNutritionLogEntry: vi.fn(),
  analyzeFoodPhoto: vi.fn(),
  lookupNutritionBarcode: vi.fn(),
  compressImageFile: vi.fn(),
  uploadMediaWithFallback: vi.fn(),
}));

vi.mock('../services/nutritionService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/nutritionService')>();
  return {
    ...actual,
    fetchFoodScannerStatus: mocks.fetchFoodScannerStatus,
    subscribeNutritionLogs: mocks.subscribeNutritionLogs,
    searchNutritionFood: mocks.searchNutritionFood,
    saveNutritionLogEntry: mocks.saveNutritionLogEntry,
    deleteNutritionLogEntry: mocks.deleteNutritionLogEntry,
    analyzeFoodPhoto: mocks.analyzeFoodPhoto,
    lookupNutritionBarcode: mocks.lookupNutritionBarcode,
  };
});

vi.mock('../utils/mediaUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/mediaUtils')>();
  return {
    ...actual,
    compressImageFile: mocks.compressImageFile,
  };
});

vi.mock('../utils/storageUpload', () => ({
  uploadMediaWithFallback: mocks.uploadMediaWithFallback,
}));

function getYesterdayDateKey(): string {
  const today = getTodayKey();
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function makeSamplePastLogs(): NutritionLog[] {
  const yesterday = getYesterdayDateKey();
  return [
    {
      id: 'log_yest_desayuno',
      userId: 'u-fast-1',
      dateKey: yesterday,
      mealSlot: 'desayuno',
      dishTitle: 'Arepa con queso y café',
      entryMethod: 'manual',
      items: [
        {
          id: 'item_arepa_1',
          name: 'Arepa con queso blanco (aprox.)',
          grams: 150,
          source: 'alba_catalog',
          caloriesKcal: 357,
          proteinG: 15.9,
          carbsG: 45.3,
          fatG: 12.3,
          fiberG: 2.9,
          sodiumMg: 0,
          sugarsG: 0,
        },
      ],
      totalCalories: 357,
      totalProteinG: 15.9,
      totalCarbsG: 45.3,
      totalFatG: 12.3,
      totalFiberG: 2.9,
      totalSodiumMg: 0,
      totalSugarsG: 0,
    },
    {
      id: 'log_yest_almuerzo',
      userId: 'u-fast-1',
      dateKey: yesterday,
      mealSlot: 'almuerzo',
      dishTitle: 'Pabellón criollo casero',
      entryMethod: 'manual',
      items: [
        {
          id: 'item_pabellon_1',
          name: 'Pabellón criollo (aprox.)',
          grams: 420,
          source: 'alba_catalog',
          caloriesKcal: 748,
          proteinG: 43.7,
          carbsG: 89,
          fatG: 24.4,
          fiberG: 13.4,
          sodiumMg: 0,
          sugarsG: 0,
        },
      ],
      totalCalories: 748,
      totalProteinG: 43.7,
      totalCarbsG: 89,
      totalFatG: 24.4,
      totalFiberG: 13.4,
      totalSodiumMg: 0,
      totalSugarsG: 0,
    },
  ];
}

describe('AlbaFoodScanner — Fase N2 (texto libre, voz, copiar comida/día, repetir y extras tras foto)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    mocks.fetchFoodScannerStatus.mockResolvedValue({
      geminiConfigured: true,
      usdaConfigured: false,
      openFoodFactsAvailable: true,
    });
    mocks.subscribeNutritionLogs.mockImplementation(
      (_userId: string, cb: (logs: NutritionLog[]) => void) => {
        cb(makeSamplePastLogs());
        return () => {};
      }
    );
    mocks.searchNutritionFood.mockResolvedValue({
      usdaConfigured: false,
      results: [],
      warnings: [],
    });
    mocks.saveNutritionLogEntry.mockResolvedValue('nut_fast_saved');
    mocks.compressImageFile.mockResolvedValue('data:image/jpeg;base64,/9j/4AAQSkZJRg==');
    mocks.uploadMediaWithFallback.mockResolvedValue('https://storage.example/photo.jpg');
  });

  afterEach(() => {
    cleanup();
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
  });

  it('interpreta texto libre en lista editable con porciones caseras y hace fallback a búsqueda si falla', async () => {
    render(<AlbaFoodScanner userId="u-fast-1" plan={null} />);

    // Voice button is cleanly hidden when SpeechRecognition is unavailable
    expect(screen.queryByTestId('voice-food-btn')).toBeNull();

    const input = screen.getByLabelText(/Registrar comida por texto libre o voz/i);
    fireEvent.change(input, { target: { value: '2 arepas con queso y un jugo de naranja' } });
    fireEvent.click(screen.getByRole('button', { name: /Cargar lista/i }));

    // Staged list has 2 editable items (Arepa con queso blanco + Jugo de naranja)
    expect(screen.getByText(/2 ingredientes/i)).toBeTruthy();
    const arepaGramsInput = screen.getByLabelText(
      /Porción en gramos de Arepa con queso blanco/i
    ) as HTMLInputElement;
    expect(arepaGramsInput.value).toBe('300');

    // Household portion button updates grams cleanly (1 arepa = 150 g aprox.)
    fireEvent.click(screen.getByRole('button', { name: /1 arepa \(150 g aprox\.\)/i }));
    expect(arepaGramsInput.value).toBe('150');

    // Unrecognized phrase falls back automatically to manual search with query pre-filled
    fireEvent.change(input, { target: { value: 'xyz999 plato inventado' } });
    fireEvent.click(screen.getByRole('button', { name: /Cargar lista/i }));

    const catalogSearchInput = screen.getByLabelText(
      /Buscar alimento en catálogo Alba/i
    ) as HTMLInputElement;
    expect(catalogSearchInput.value).toBe('xyz999 plato inventado');
  });

  it('usa Web Speech API cuando está disponible para dictar por voz y cargar lista editable', async () => {
    class MockSpeechRecognition {
      lang = '';
      interimResults = false;
      maxAlternatives = 1;
      continuous = false;
      onresult: ((ev: { results: Array<Array<{ transcript: string }>> }) => void) | null = null;
      onerror: ((ev: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        this.onresult?.({
          results: [[{ transcript: '1 taza de arroz y 1 cucharón de caraotas' }]],
        });
        this.onend?.();
      }
      stop() {}
    }

    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = MockSpeechRecognition;

    render(<AlbaFoodScanner userId="u-fast-1" plan={null} />);

    const voiceBtn = screen.getByTestId('voice-food-btn');
    expect(voiceBtn).toBeTruthy();
    fireEvent.click(voiceBtn);

    await waitFor(() => {
      expect(screen.getByText(/2 ingredientes/i)).toBeTruthy();
    });
    expect(screen.getByLabelText(/Porción en gramos de Arroz blanco/i)).toBeTruthy();
  });

  it('tras analizar una foto pregunta "¿Se usó aceite, mantequilla o salsa?" y añade filas editables o cierra con Ninguno', async () => {
    mocks.analyzeFoodPhoto.mockResolvedValueOnce({
      degraded: false,
      dishTitle: 'Pollo con arroz',
      modelUsed: 'gemini-4-hydrogen',
      notes: 'Análisis listo',
      usdaConfigured: false,
      items: [
        {
          name: 'Pechuga de pollo sin piel',
          estimatedGrams: 150,
          confidence: 'alta',
          activeSource: 'alba_catalog',
          verifiedMatch: {
            id: 'alba_pollo',
            name: 'Pechuga de pollo sin piel',
            source: 'alba_catalog',
            per100g: {
              caloriesKcal: 165,
              proteinG: 31,
              carbsG: 0,
              fatG: 3.6,
              fiberG: 0,
              sodiumMg: 0,
              sugarsG: 0,
            },
          },
          visualEstimate: {
            caloriesKcal: 0,
            proteinG: 0,
            carbsG: 0,
            fatG: 0,
            fiberG: 0,
            sodiumMg: 0,
            sugarsG: 0,
          },
        },
      ],
    });

    render(<AlbaFoodScanner userId="u-fast-1" plan={null} />);

    const fileInput = screen.getByTestId('food-file-input');
    const file = new File(['img'], 'almuerzo.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId('photo-hidden-ingredients-bar')).toBeTruthy();
    });
    expect(screen.getByText(/¿Se usó aceite, mantequilla o salsa\?/i)).toBeTruthy();
    expect(screen.getByTestId('photo-extra-chip-aceite')).toBeTruthy();
    expect(screen.getByTestId('photo-extra-chip-mantequilla')).toBeTruthy();
    expect(screen.getByTestId('photo-extra-chip-salsa')).toBeTruthy();
    expect(screen.getByTestId('photo-extra-chip-queso')).toBeTruthy();
    expect(screen.getByTestId('photo-extra-chip-ninguno')).toBeTruthy();

    // Tapping Aceite adds editable oil row
    fireEvent.click(screen.getByTestId('photo-extra-chip-aceite'));
    expect(screen.getByText(/2 ingredientes/i)).toBeTruthy();
    expect(screen.getByLabelText(/Porción en gramos de Aceite de oliva/i)).toBeTruthy();

    // Tapping Ninguno dismisses prompt cleanly
    fireEvent.click(screen.getByTestId('photo-extra-chip-ninguno'));
    expect(screen.queryByTestId('photo-hidden-ingredients-bar')).toBeNull();
  });

  it('permite "Copiar día anterior" y "Copiar comida" con vista previa y confirmación explícita, y "Repetir" por franja', async () => {
    render(<AlbaFoodScanner userId="u-fast-1" plan={null} />);

    // 1. Copy previous day -> opens preview first, does NOT save until confirmed
    fireEvent.click(screen.getByTestId('open-copy-prev-day-btn'));
    expect(screen.getByTestId('copy-meal-preview-modal')).toBeTruthy();
    expect(screen.getByText(/Vista previa: Copiar día anterior a hoy/i)).toBeTruthy();
    expect(mocks.saveNutritionLogEntry).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar y copiar día/i }));
    await waitFor(() => {
      expect(mocks.saveNutritionLogEntry).toHaveBeenCalledTimes(2);
    });
    expect(mocks.saveNutritionLogEntry.mock.calls[0][0].dateKey).toBe(getTodayKey());

    // 2. Copy single meal -> opens preview with slot selector & confirmation
    mocks.saveNutritionLogEntry.mockClear();
    fireEvent.click(screen.getByTestId('open-copy-meal-btn'));
    expect(screen.getByText(/Vista previa: Copiar comida a hoy/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Copiar en la franja de hoy/i), {
      target: { value: 'cena' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar y copiar comida/i }));
    await waitFor(() => {
      expect(mocks.saveNutritionLogEntry).toHaveBeenCalledTimes(1);
    });
    expect(mocks.saveNutritionLogEntry.mock.calls[0][0].mealSlot).toBe('cena');

    // 3. Per-slot "Repetir" button in Desayuno recents
    fireEvent.click(screen.getByRole('tab', { name: 'Desayuno' }));
    fireEvent.click(screen.getByRole('button', { name: /Repetir reciente Arepa con queso y café/i }));
    expect(screen.getByText(/1 ingrediente/i)).toBeTruthy();
  });
});
