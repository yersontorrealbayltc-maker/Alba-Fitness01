// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AlbaFoodScanner } from './AlbaFoodScanner';
import { ALBA_FOOD_CATALOG } from '../../shared/foodCatalog';

const serviceMocks = vi.hoisted(() => ({
  fetchFoodScannerStatus: vi.fn(),
  subscribeNutritionLogs: vi.fn(),
  searchNutritionFood: vi.fn(),
  saveNutritionLogEntry: vi.fn(),
  deleteNutritionLogEntry: vi.fn(),
  analyzeFoodPhoto: vi.fn(),
  lookupNutritionBarcode: vi.fn(),
}));

vi.mock('../services/nutritionService', () => ({
  fetchFoodScannerStatus: serviceMocks.fetchFoodScannerStatus,
  subscribeNutritionLogs: serviceMocks.subscribeNutritionLogs,
  searchNutritionFood: serviceMocks.searchNutritionFood,
  saveNutritionLogEntry: serviceMocks.saveNutritionLogEntry,
  deleteNutritionLogEntry: serviceMocks.deleteNutritionLogEntry,
  analyzeFoodPhoto: serviceMocks.analyzeFoodPhoto,
  lookupNutritionBarcode: serviceMocks.lookupNutritionBarcode,
}));

describe('AlbaFoodScanner — Catálogo de 450 alimentos, fibra n/d y platos con 50+ ingredientes', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    serviceMocks.fetchFoodScannerStatus.mockResolvedValue({
      geminiConfigured: false,
      usdaConfigured: false,
      openFoodFactsAvailable: true,
    });
    serviceMocks.subscribeNutritionLogs.mockImplementation(
      (_userId: string, cb: (logs: unknown[]) => void) => {
        cb([]);
        return () => {};
      }
    );
    serviceMocks.searchNutritionFood.mockResolvedValue({
      usdaConfigured: false,
      results: [],
      warnings: [],
    });
    serviceMocks.saveNutritionLogEntry.mockResolvedValue('nut_saved_1');
  });

  it('muestra las 12 categorías (450 alimentos), busca Tempeh preservando fibra n/d, muestra comidas rápidas/carnes y aplica porción habitual de especias', async () => {
    render(<AlbaFoodScanner userId="user-test-1" plan={null} />);

    fireEvent.click(screen.getByRole('button', { name: /Buscar \/ Manual/i }));

    // 12 categories + "Todas (463)"
    expect(screen.getByRole('tab', { name: `Todas (${ALBA_FOOD_CATALOG.length})` })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Frutas (50)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Carnes y aves (96)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Comidas rápidas (61)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Especias y hierbas (32)' })).toBeTruthy();
    expect(screen.getByText(/Valores orientativos por 100 g/i)).toBeTruthy();

    // Selecting "Comidas rápidas" shows cooking/casera vs calle note
    fireEvent.click(screen.getByRole('tab', { name: 'Comidas rápidas (61)' }));
    expect(screen.getByText(/versión casera vs\. calle varía/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: `Todas (${ALBA_FOOD_CATALOG.length})` }));

    // Search Tempeh -> fiber must display n/d, NEVER 0g
    const searchInput = screen.getByLabelText(/Buscar alimento en catálogo Alba/i);
    fireEvent.change(searchInput, { target: { value: 'Tempeh' } });

    expect(screen.getByText(/Tempeh/)).toBeTruthy();
    expect(screen.getByText(/Fibra n\/d/)).toBeTruthy();

    // Stage Tempeh and verify fiber input stays empty (placeholder="n/d") and total shows Fibra n/d
    fireEvent.click(screen.getByRole('button', { name: /Añadir 100g/i }));

    const tempehFiberInput = screen.getByLabelText('Fibra de Tempeh') as HTMLInputElement;
    expect(tempehFiberInput.value).toBe('');
    expect(tempehFiberInput.placeholder).toBe('n/d');
    expect(screen.getByText(/Total comida:/i).parentElement?.textContent).toContain('Fibra n/d');

    // Filter spices category -> shows 1-5 g note and default 5g quick-add
    fireEvent.change(searchInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Especias y hierbas (32)' }));
    expect(screen.getAllByText(/1 a 5 g/i).length).toBeGreaterThan(0);

    fireEvent.change(searchInput, { target: { value: 'Cúrcuma' } });
    fireEvent.click(screen.getByRole('button', { name: /Añadir 5g/i }));

    // Verify 2 ingredients staged (Tempeh 100g + Cúrcuma 5g) and fiber total indicates partial data
    expect(screen.getByText(/2 ingredientes/i)).toBeTruthy();
    expect(screen.getByText(/\(parcial\)/i)).toBeTruthy();
  });

  it('permite construir, filtrar, editar y guardar un plato con 52 ingredientes individuales sin perder datos', async () => {
    render(<AlbaFoodScanner userId="user-test-52" plan={null} />);

    fireEvent.click(screen.getByRole('button', { name: /Buscar \/ Manual/i }));
    // Expand all 450 items and add 52 distinct foods from the catalog
    fireEvent.click(
      screen.getByRole('button', {
        name: new RegExp(`Mostrar los ${ALBA_FOOD_CATALOG.length} alimentos`, 'i'),
      })
    );

    const addButtons = screen.getAllByRole('button', { name: /^Añadir (100|5)g$/i });
    expect(addButtons.length).toBe(ALBA_FOOD_CATALOG.length);

    for (let i = 0; i < 52; i += 1) {
      fireEvent.click(addButtons[i]);
    }

    expect(screen.getByText(/52 ingredientes/i)).toBeTruthy();

    // Filter input appears for large dishes and narrows visible staged ingredients
    const stagedFilter = screen.getByLabelText(/Filtrar ingredientes en este plato/i);
    fireEvent.change(stagedFilter, { target: { value: 'Manzana' } });
    expect(screen.getByLabelText('Calorías de Manzana')).toBeTruthy();
    fireEvent.change(stagedFilter, { target: { value: '' } });

    // Confirm and save -> all 52 items passed to saveNutritionLogEntry
    fireEvent.click(screen.getByRole('button', { name: /Confirmar y guardar en historial/i }));

    await waitFor(() => {
      expect(serviceMocks.saveNutritionLogEntry).toHaveBeenCalledTimes(1);
    });

    const savedPayload = serviceMocks.saveNutritionLogEntry.mock.calls[0][0];
    expect(savedPayload.items).toHaveLength(52);
  }, 20000);
});
