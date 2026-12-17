// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  CalzScannedPhotoHeader,
  CalzStyleFoodScanOverlay,
} from './CalzStyleFoodScanOverlay';

describe('CalzStyleFoodScanOverlay — Animación estilo Calz con identidad Alba', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra visor óptico con esquinas, haz láser Alba, retículas de enfoque y botón Cancelar funcional', () => {
    const onCancel = vi.fn();
    render(
      <CalzStyleFoodScanOverlay
        photoPreviewDataUrl="data:image/jpeg;base64,/9j/4AAQSkZJRg=="
        stage="analyzing"
        reducedMotion={false}
        onCancel={onCancel}
      />
    );

    expect(screen.getByTestId('food-analysis-progress')).toBeTruthy();
    expect(screen.getByTestId('photo-scan-overlay')).toBeTruthy();
    expect(screen.getByTestId('calz-scan-viewfinder')).toBeTruthy();
    expect(screen.getByTestId('photo-scan-line')).toBeTruthy();
    expect(screen.getByTestId('calz-scan-reticles')).toBeTruthy();
    expect(screen.getByTestId('calz-scan-stage-title').textContent).toBe('Analizando alimentos');

    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('respeta prefers-reduced-motion ocultando el haz en movimiento y retículas pulsantes', () => {
    render(
      <CalzStyleFoodScanOverlay
        photoPreviewDataUrl="data:image/jpeg;base64,/9j/4AAQSkZJRg=="
        stage="calculating"
        reducedMotion
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByTestId('calz-scan-viewfinder')).toBeTruthy();
    expect(screen.queryByTestId('photo-scan-line')).toBeNull();
    expect(screen.queryByTestId('calz-scan-reticles')).toBeNull();
    expect(screen.getByTestId('calz-scan-stage-title').textContent).toBe('Calculando nutrientes');
  });

  it('muestra la cabecera post-escaneo con calorías totales, macros y botón directo para registrar comida', () => {
    const onSelect = vi.fn();
    const onRegister = vi.fn();
    render(
      <CalzScannedPhotoHeader
        photoPreviewDataUrl="data:image/jpeg;base64,/9j/4AAQSkZJRg=="
        dishTitle="Pollo con arroz y aguacate"
        totalCalories={590}
        totalProteinG={44}
        totalCarbsG={52}
        totalFatG={22}
        items={[
          { id: 'i1', name: 'Pechuga a la plancha', grams: 150, caloriesKcal: 250 },
          { id: 'i2', name: 'Arroz blanco cocido', grams: 160, caloriesKcal: 210 },
          { id: 'i3', name: 'Aguacate', grams: 80, caloriesKcal: 130 },
        ]}
        reducedMotion={false}
        onSelectIngredient={onSelect}
        onRegisterMeal={onRegister}
      />
    );

    expect(screen.getByTestId('calz-scanned-photo-header')).toBeTruthy();
    expect(screen.getByText('Pollo con arroz y aguacate')).toBeTruthy();
    expect(screen.getByText('590')).toBeTruthy();
    expect(screen.getByText('P 44g · C 52g · G 22g')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir ingrediente 2' }));
    expect(onSelect).toHaveBeenCalledWith('i2');

    fireEvent.click(screen.getByRole('button', { name: 'Registrar comida' }));
    expect(onRegister).toHaveBeenCalledTimes(1);
  });
});
