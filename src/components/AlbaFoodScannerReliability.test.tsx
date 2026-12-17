// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AlbaFoodScanner } from './AlbaFoodScanner';
import { readUserFoodLearning } from '../utils/foodScannerLocalState';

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

function setNavigatorOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

describe('AlbaFoodScanner — UX móvil fiable, degradación controlada, cola offline y aprendizaje local', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setNavigatorOnline(true);

    mocks.fetchFoodScannerStatus.mockResolvedValue({
      geminiConfigured: true,
      usdaConfigured: false,
      openFoodFactsAvailable: true,
      quota: {
        dailyUsed: 2,
        dailyLimit: 40,
        remainingToday: 38,
        resetsAtIso: '2026-12-14T00:00:00.000Z',
      },
    });
    mocks.subscribeNutritionLogs.mockImplementation(
      (_userId: string, cb: (logs: unknown[]) => void) => {
        cb([]);
        return () => {};
      }
    );
    mocks.searchNutritionFood.mockResolvedValue({
      usdaConfigured: false,
      results: [],
      warnings: [],
    });
    mocks.saveNutritionLogEntry.mockResolvedValue('nut_saved_ok');
    mocks.uploadMediaWithFallback.mockResolvedValue('https://storage.example/food.jpg');
    mocks.compressImageFile.mockResolvedValue('data:image/jpeg;base64,/9j/4AAQSkZJRg==');
  });

  afterEach(() => {
    cleanup();
    setNavigatorOnline(true);
  });

  it('comprime a JPEG < 1 MB, muestra aviso con "Elegir otra foto" si falla la compresión, y muestra estados con "Cancelar" siempre visible', async () => {
    mocks.compressImageFile.mockRejectedValueOnce(
      new Error('No se pudo leer la imagen seleccionada.')
    );

    render(<AlbaFoodScanner userId="u-ux-1" plan={null} />);
    const fileInput = screen.getByTestId('food-file-input') as HTMLInputElement;
    const badFile = new File(['corrupt'], 'corrupt.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('food-compression-error')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: /Elegir otra foto/i })).toBeTruthy();

    // Now test active analysis states + disabled buttons + Cancel button
    let resolveAnalysis!: (val: unknown) => void;
    mocks.compressImageFile.mockResolvedValueOnce('data:image/jpeg;base64,/9j/4AAQSkZJRg==');
    mocks.analyzeFoodPhoto.mockImplementationOnce(
      ({ onStageChange }: { onStageChange?: (s: 'analyzing' | 'calculating') => void }) => {
        onStageChange?.('analyzing');
        return new Promise((resolve) => {
          resolveAnalysis = resolve;
        });
      }
    );

    const goodFile = new File(['jpegdata'], 'meal.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('food-analysis-progress')).toBeTruthy();
    });
    expect(mocks.compressImageFile).toHaveBeenLastCalledWith(
      goodFile,
      expect.objectContaining({
        maxWidth: 1024,
        maxHeight: 1024,
        maxBytes: 1_000_000,
        quality: 0.8,
        outputFormat: 'image/jpeg',
      })
    );
    expect(screen.getByText('Analizando alimentos')).toBeTruthy();
    expect(screen.getByText('1. Preparando foto')).toBeTruthy();
    expect(screen.getByText('3. Calculando nutrientes')).toBeTruthy();
    // Double submit prevented while analyzing
    expect((screen.getByRole('button', { name: /Subir imagen/i }) as HTMLButtonElement).disabled).toBe(
      true
    );

    // Cancel button aborts cleanly
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('food-analysis-progress')).toBeNull();
    });
    resolveAnalysis({ degraded: true, items: [] });
  });

  it('sin conexión guarda la foto en cola local con aviso claro y la analiza automáticamente al reconectar', async () => {
    setNavigatorOnline(false);
    render(<AlbaFoodScanner userId="u-offline-1" plan={null} />);

    const fileInput = screen.getByTestId('food-file-input') as HTMLInputElement;
    const file = new File(['jpegdata'], 'offline-meal.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId('food-offline-queue-banner')).toBeTruthy();
    });
    expect(screen.getByText(/Se analizará cuando vuelvas a tener conexión/i)).toBeTruthy();
    expect(mocks.analyzeFoodPhoto).not.toHaveBeenCalled();

    // Reconnect -> automatically processes queued photo
    setNavigatorOnline(true);
    mocks.analyzeFoodPhoto.mockResolvedValueOnce({
      degraded: false,
      dishTitle: 'Bowl recuperado online',
      modelUsed: 'gemini-4-hydrogen',
      notes: 'Listo',
      usdaConfigured: false,
      items: [
        {
          name: 'Avena',
          estimatedGrams: 80,
          confidence: 'alta',
          activeSource: 'alba_catalog',
          verifiedMatch: {
            id: 'alba_avena',
            name: 'Avena',
            source: 'alba_catalog',
            per100g: {
              caloriesKcal: 389,
              proteinG: 16.9,
              carbsG: 66.3,
              fatG: 6.9,
              fiberG: 10.6,
              sodiumMg: 2,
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

    fireEvent(window, new Event('online'));

    await waitFor(() => {
      expect(mocks.analyzeFoodPhoto).toHaveBeenCalledTimes(1);
      expect(screen.getByDisplayValue('Bowl recuperado online')).toBeTruthy();
    });
  });

  it('muestra la pantalla de degradación controlada (Parte 3) con todas las salidas, contexto prellenado y aviso de cuota agotada', async () => {
    mocks.analyzeFoodPhoto.mockResolvedValueOnce({
      degraded: true,
      degradedReason: 'timeout',
      userMessage:
        'El análisis tardó más de lo habitual. Puedes reintentar con un toque o registrar tu comida usando las opciones de abajo.',
      dishTitle: '',
      modelUsed: 'gemini-4-hydrogen',
      notes: '',
      usdaConfigured: false,
      items: [],
    });

    render(<AlbaFoodScanner userId="u-degraded-1" plan={null} />);

    // Enter context hint before uploading photo
    const hintInput = screen.getByPlaceholderText(/Indica cocción/i);
    fireEvent.change(hintInput, { target: { value: 'Salmón' } });

    const fileInput = screen.getByTestId('food-file-input') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(['img'], 'dish.jpg', { type: 'image/jpeg' })] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('food-scanner-degraded-panel')).toBeTruthy();
    });

    // All 5 controlled degradation elements present
    expect(screen.getByRole('button', { name: /^Reintentar$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Buscar por nombre/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Escanear código de barras/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Añadir manualmente/i })).toBeTruthy();
    expect(screen.getByText(/Foto guardada/i)).toBeTruthy();
    // Context used as instant catalog suggestions
    expect(screen.getByText(/Sugerencias del catálogo para "Salmón"/i)).toBeTruthy();

    // Clicking "Buscar por nombre" opens catalog search pre-filled with "Salmón"
    fireEvent.click(screen.getByRole('button', { name: /Buscar por nombre/i }));
    const searchInput = screen.getByLabelText(
      /Buscar alimento en catálogo Alba/i
    ) as HTMLInputElement;
    expect(searchInput.value).toBe('Salmón');

    // Upstream transient congestion ("cuota") never shows a daily limit and keeps Reintentar available
    fireEvent.click(screen.getByRole('button', { name: /Foto con IA/i }));
    mocks.analyzeFoodPhoto.mockResolvedValueOnce({
      degraded: true,
      degradedReason: 'cuota',
      userMessage:
        'El servicio de análisis por foto está muy solicitado en este momento. Puedes reintentar en unos segundos o registrar tu comida con las opciones de abajo.',
      dishTitle: '',
      modelUsed: 'gemini-4-hydrogen',
      notes: '',
      usdaConfigured: false,
      items: [],
      usage: {
        dailyUsed: 0,
        dailyLimit: 0,
        remainingToday: 999_999,
        unlimited: true,
        resetsAtIso: '2026-12-14T00:00:00.000Z',
      },
    });
    fireEvent.change(screen.getByTestId('food-file-input'), {
      target: { files: [new File(['img2'], 'dish2.jpg', { type: 'image/jpeg' })] },
    });

    await waitFor(() => {
      expect(screen.getByText(/El análisis por foto no está disponible ahora/i)).toBeTruthy();
    });
    expect(screen.queryByText(/Análisis restantes hoy/i)).toBeNull();
    expect(screen.queryByText(/Se renuevan mañana/i)).toBeNull();
    expect(screen.getByText(/Análisis por foto ilimitados/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Reintentar$/i })).toBeTruthy();
  });

  it('muestra resultado editable con botones -/+, resalta baja confianza con "Confirma este alimento" y alternativas, pregunta "¿Falta algo?" y guarda aprendizaje local', async () => {
    mocks.analyzeFoodPhoto.mockResolvedValueOnce({
      degraded: false,
      dishTitle: 'Almuerzo proteico',
      modelUsed: 'gemini-4-hydrogen',
      notes: 'Revisar porciones',
      usdaConfigured: false,
      items: [
        {
          name: 'Carne blanca asada',
          estimatedGrams: 150,
          confidence: 'baja',
          activeSource: 'alba_catalog',
          verifiedMatch: {
            id: 'alba_pollo_raw',
            name: 'Pechuga de pollo',
            source: 'alba_catalog',
            per100g: {
              caloriesKcal: 165,
              proteinG: 31,
              carbsG: 0,
              fatG: 3.6,
              fiberG: 0,
              sodiumMg: 74,
              sugarsG: 0,
            },
          },
          alternatives: [
            {
              id: 'alt_pavo',
              name: 'Pechuga de pavo',
              source: 'alba_catalog',
              per100g: {
                caloriesKcal: 135,
                proteinG: 30,
                carbsG: 0,
                fatG: 1,
                fiberG: 0,
                sodiumMg: 60,
                sugarsG: 0,
              },
            },
            {
              id: 'alt_merluza',
              name: 'Merluza a la plancha',
              source: 'alba_catalog',
              per100g: {
                caloriesKcal: 92,
                proteinG: 18,
                carbsG: 0,
                fatG: 2,
                fiberG: 0,
                sodiumMg: 80,
                sugarsG: 0,
              },
            },
          ],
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

    render(<AlbaFoodScanner userId="u-learn-1" plan={null} />);
    fireEvent.change(screen.getByTestId('food-file-input'), {
      target: { files: [new File(['img'], 'lunch.jpg', { type: 'image/jpeg' })] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('low-confidence-banner')).toBeTruthy();
    });
    expect(screen.getByText('Confirma este alimento')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pechuga de pavo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Merluza a la plancha' })).toBeTruthy();

    // Select alternative -> swaps name & clears low-confidence banner
    fireEvent.click(screen.getByRole('button', { name: 'Pechuga de pavo' }));
    expect(screen.queryByTestId('low-confidence-banner')).toBeNull();

    // Adjust grams via + and - buttons
    const plusBtn = screen.getByLabelText('Sumar gramos de Pechuga de pavo');
    const minusBtn = screen.getByLabelText('Restar gramos de Pechuga de pavo');
    const gramsInput = screen.getByLabelText('Porción en gramos de Pechuga de pavo') as HTMLInputElement;
    expect(gramsInput.value).toBe('150');
    fireEvent.click(plusBtn);
    expect(gramsInput.value).toBe('160');
    fireEvent.click(minusBtn);
    expect(gramsInput.value).toBe('150');

    // "¿Falta algo?" quick add bar present
    expect(screen.getByTestId('staged-missing-anything-bar')).toBeTruthy();
    expect(screen.getByText(/¿Falta algo\?/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Añadir alimento rápido/i })).toBeTruthy();

    // Confirm and save -> persists local learning (frequent food + AI correction)
    fireEvent.click(screen.getByRole('button', { name: /Confirmar y guardar en historial/i }));
    await waitFor(() => {
      expect(mocks.saveNutritionLogEntry).toHaveBeenCalledTimes(1);
    });

    const learned = readUserFoodLearning('u-learn-1');
    expect(Object.values(learned.frequentFoods).some((f) => f.name === 'Pechuga de pavo')).toBe(
      true
    );
    expect(
      Object.values(learned.corrections).some((c) => c.preferredName === 'Pechuga de pavo')
    ).toBe(true);
  });

  it('desglosa múltiples alimentos como pestañas tipo Chevron que se despliegan y pliegan con un toque', async () => {
    mocks.analyzeFoodPhoto.mockResolvedValueOnce({
      degraded: false,
      dishTitle: 'Bowl balanceado',
      modelUsed: 'gemini-4-hydrogen',
      notes: '3 alimentos detectados',
      usdaConfigured: false,
      items: [
        {
          name: 'Pechuga de pollo',
          estimatedGrams: 150,
          confidence: 'alta',
          activeSource: 'alba_catalog',
          verifiedMatch: {
            id: 'alba_pollo',
            name: 'Pechuga de pollo',
            source: 'alba_catalog',
            per100g: {
              caloriesKcal: 165,
              proteinG: 31,
              carbsG: 0,
              fatG: 3.6,
              fiberG: 0,
              sodiumMg: 74,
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
        {
          name: 'Arroz blanco cocido',
          estimatedGrams: 180,
          confidence: 'alta',
          activeSource: 'alba_catalog',
          verifiedMatch: {
            id: 'alba_arroz',
            name: 'Arroz blanco cocido',
            source: 'alba_catalog',
            per100g: {
              caloriesKcal: 130,
              proteinG: 2.7,
              carbsG: 28,
              fatG: 0.3,
              fiberG: 0.4,
              sodiumMg: 1,
              sugarsG: 0.1,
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
        {
          name: 'Aguacate Hass',
          estimatedGrams: 60,
          confidence: 'media',
          activeSource: 'alba_catalog',
          verifiedMatch: {
            id: 'alba_aguacate',
            name: 'Aguacate Hass',
            source: 'alba_catalog',
            per100g: {
              caloriesKcal: 160,
              proteinG: 2,
              carbsG: 9,
              fatG: 15,
              fiberG: 7,
              sodiumMg: 7,
              sugarsG: 0.7,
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

    render(<AlbaFoodScanner userId="u-chevron-1" plan={null} />);
    fireEvent.change(screen.getByTestId('food-file-input'), {
      target: { files: [new File(['img'], 'bowl.jpg', { type: 'image/jpeg' })] },
    });

    await waitFor(() => {
      expect(screen.getAllByTestId('food-chevron-tab-trigger')).toHaveLength(3);
    });

    const triggers = screen.getAllByTestId('food-chevron-tab-trigger');
    // Multi-item high/medium confidence items start folded cleanly
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(triggers[1].getAttribute('aria-expanded')).toBe('false');
    expect(triggers[2].getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Porción en gramos de Pechuga de pollo')).toBeNull();

    // Tap first Chevron tab -> expands its full detail
    fireEvent.click(triggers[0]);
    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText('Porción en gramos de Pechuga de pollo')).toBeTruthy();
    expect(screen.getByText(/Reparto calórico/i)).toBeTruthy();

    // Tap first Chevron tab again -> collapses it
    fireEvent.click(triggers[0]);
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    await waitFor(() => {
      expect(screen.queryByLabelText('Porción en gramos de Pechuga de pollo')).toBeNull();
    });

    // Toggle all button expands and collapses all tabs
    fireEvent.click(screen.getByTestId('food-chevron-toggle-all'));
    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');
    expect(triggers[1].getAttribute('aria-expanded')).toBe('true');
    expect(triggers[2].getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByTestId('food-chevron-toggle-all'));
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(triggers[1].getAttribute('aria-expanded')).toBe('false');
    expect(triggers[2].getAttribute('aria-expanded')).toBe('false');
  });

  it('muestra botones rápidos para cambiar método de cocción o versión (casera vs. calle) con un toque y guarda la variante elegida', async () => {
    mocks.analyzeFoodPhoto.mockResolvedValueOnce({
      degraded: false,
      dishTitle: 'Hamburguesa y pechuga',
      modelUsed: 'gemini-4-hydrogen',
      notes: 'Verifica cocción y versión',
      usdaConfigured: false,
      items: [
        {
          name: 'Hamburguesa sencilla (casera)',
          estimatedGrams: 200,
          confidence: 'alta',
          activeSource: 'alba_catalog',
          preparationContext: 'casera',
          preparationAmbiguous: true,
          verifiedMatch: {
            id: 'alba_burger_casera',
            name: 'Hamburguesa sencilla (casera)',
            category: 'COMIDAS RÁPIDAS Y CALLEJERAS',
            source: 'alba_catalog',
            preparationContext: 'casera',
            variantGroup: 'hamburguesa sencilla',
            per100g: {
              caloriesKcal: 215,
              proteinG: 14,
              carbsG: 20,
              fatG: 8.5,
              fiberG: 1.5,
              sodiumMg: 0,
              sugarsG: 0,
            },
          },
          preparationAlternatives: [
            {
              id: 'alba_burger_calle',
              name: 'Hamburguesa sencilla (calle / rápida)',
              category: 'COMIDAS RÁPIDAS Y CALLEJERAS',
              source: 'alba_catalog',
              preparationContext: 'calle',
              variantGroup: 'hamburguesa sencilla',
              per100g: {
                caloriesKcal: 265,
                proteinG: 12,
                carbsG: 24,
                fatG: 13,
                fiberG: 1.2,
                sodiumMg: 0,
                sugarsG: 0,
              },
            },
          ],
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
        {
          name: 'Pollo, pechuga al horno',
          estimatedGrams: 150,
          confidence: 'alta',
          activeSource: 'alba_catalog',
          cookingMethod: 'al_horno',
          preparationAmbiguous: true,
          verifiedMatch: {
            id: 'alba_pollo_horno',
            name: 'Pollo, pechuga al horno',
            category: 'CARNES Y AVES',
            source: 'alba_catalog',
            cookingMethod: 'al_horno',
            variantGroup: 'pollo pechuga',
            per100g: {
              caloriesKcal: 158,
              proteinG: 30,
              carbsG: 0,
              fatG: 3.4,
              fiberG: 0,
              sodiumMg: 0,
              sugarsG: 0,
            },
          },
          preparationAlternatives: [
            {
              id: 'alba_pollo_frita',
              name: 'Pollo, pechuga empanizada frita',
              category: 'CARNES Y AVES',
              source: 'alba_catalog',
              cookingMethod: 'frito_empanizado',
              variantGroup: 'pollo pechuga',
              per100g: {
                caloriesKcal: 245,
                proteinG: 21,
                carbsG: 11,
                fatG: 13,
                fiberG: 0.6,
                sodiumMg: 0,
                sugarsG: 0,
              },
            },
          ],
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

    render(<AlbaFoodScanner userId="u-prep-variants" plan={null} />);
    fireEvent.change(screen.getByTestId('food-file-input'), {
      target: { files: [new File(['img'], 'fastfood.jpg', { type: 'image/jpeg' })] },
    });

    await waitFor(() => {
      expect(screen.getAllByTestId('preparation-variant-chips')).toHaveLength(2);
    });

    // Initial calories: 200g * 2.15 = 430 kcal for casera burger; 150g * 1.58 = 237 kcal for baked chicken
    expect((screen.getByLabelText('Calorías de Hamburguesa sencilla (casera)') as HTMLInputElement).value).toBe('430');
    expect((screen.getByLabelText('Calorías de Pollo, pechuga al horno') as HTMLInputElement).value).toBe('237');

    // 1-tap swap to "calle" burger -> immediately recalculates to 200g * 2.65 = 530 kcal
    fireEvent.click(screen.getByRole('button', { name: /Hamburguesa sencilla \(calle \/ rápida\)/i }));
    expect(
      (screen.getByLabelText('Calorías de Hamburguesa sencilla (calle / rápida)') as HTMLInputElement)
        .value
    ).toBe('530');

    // 1-tap swap to breaded fried chicken -> immediately recalculates to 150g * 2.45 = 368 kcal
    fireEvent.click(screen.getByRole('button', { name: /Pollo, pechuga empanizada frita/i }));
    expect(
      (screen.getByLabelText('Calorías de Pollo, pechuga empanizada frita') as HTMLInputElement)
        .value
    ).toBe('368');

    // Confirm and save -> sends chosen variants cleanly without UI-only helper fields
    fireEvent.click(screen.getByRole('button', { name: /Confirmar y guardar en historial/i }));
    await waitFor(() => {
      expect(mocks.saveNutritionLogEntry).toHaveBeenCalledTimes(1);
    });

    const savedPayload = mocks.saveNutritionLogEntry.mock.calls[0][0];
    expect(savedPayload.items).toHaveLength(2);
    expect(savedPayload.items[0]).toMatchObject({
      name: 'Hamburguesa sencilla (calle / rápida)',
      grams: 200,
      caloriesKcal: 530,
    });
    expect(savedPayload.items[1]).toMatchObject({
      name: 'Pollo, pechuga empanizada frita',
      grams: 150,
      caloriesKcal: 368,
    });
    expect(savedPayload.items[0]).not.toHaveProperty('preparationAlternatives');
    expect(savedPayload.items[0]).not.toHaveProperty('preparationAmbiguous');
  });
});
