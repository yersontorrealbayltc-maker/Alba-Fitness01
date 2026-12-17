// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  ALL_FOOD_PREPARATION_STATES,
  arePreparationsCompatible,
  buildCalibrationCacheFingerprint,
  computeRawItemNutrition,
  convertGramsToVolumeMl,
  convertVolumeMlToGrams,
  cookingMethodToPreparationState,
  estimatePortionFromGeometryAndDensity,
  evaluateTechnicalConfidence,
  isCalibrationScaleReliable,
  preparationStateToCookingMethod,
  resolveFoodDensityProfile,
  roundDeterministicNutritionForDisplay,
  sanitizeVisualCalibration,
  sumDeterministicMealNutrition,
  supportsVolumeMl,
  validatePortionInput,
} from '../../shared/portionEstimationEngine';
import { buildFoodScannerBrainPrompt } from '../../shared/foodScannerBrain';
import { validateAndNormalizeFoodScannerPayload } from '../../server/foodScanner/foodScannerCore';
import { scoreNutritionCandidate } from '../../server/nutritionService';
import { assessImageMetricsFromRgba } from '../../src/utils/imageQualityValidator';
import { resolveHouseholdUnitGrams } from '../../src/utils/householdPortions';
import {
  getLearnedCorrectionCandidate,
  readPersonalLearningConsent,
} from '../../src/utils/foodScannerLocalState';
import { AlbaFoodScanner } from '../../src/components/AlbaFoodScanner';
import type { NutritionPlan } from '../../src/utils/nutritionPlanner';
import type { NutritionLog } from '../../src/types';

const serviceMocks = vi.hoisted(() => ({
  fetchFoodScannerStatus: vi.fn(),
  subscribeNutritionLogs: vi.fn(),
  searchNutritionFood: vi.fn(),
  saveNutritionLogEntry: vi.fn(),
  updateNutritionLogEntry: vi.fn(),
  deleteNutritionLogEntry: vi.fn(),
  analyzeFoodPhoto: vi.fn(),
  lookupNutritionBarcode: vi.fn(),
}));

vi.mock('../../src/services/nutritionService', () => ({
  fetchFoodScannerStatus: serviceMocks.fetchFoodScannerStatus,
  subscribeNutritionLogs: serviceMocks.subscribeNutritionLogs,
  searchNutritionFood: serviceMocks.searchNutritionFood,
  saveNutritionLogEntry: serviceMocks.saveNutritionLogEntry,
  updateNutritionLogEntry: serviceMocks.updateNutritionLogEntry,
  deleteNutritionLogEntry: serviceMocks.deleteNutritionLogEntry,
  analyzeFoodPhoto: serviceMocks.analyzeFoodPhoto,
  lookupNutritionBarcode: serviceMocks.lookupNutritionBarcode,
}));

const MOCK_PLAN: NutritionPlan = {
  bmr: 1700,
  tdee: 2200,
  targetCalories: 2200,
  calorieAdjustment: 0,
  goalStrategyTitle: 'Mantenimiento',
  goalStrategyNote: 'Balance energético estable',
  proteinG: 160,
  carbsG: 240,
  fatG: 70,
  proteinPct: 29,
  carbsPct: 44,
  fatPct: 27,
  proteinPerKg: 2.0,
  fiberG: 30,
  sodiumMaxMg: 2300,
  addedSugarMaxG: 45,
  waterLiters: 2.8,
  activityLabel: 'Moderado',
  usedFallbackHeight: false,
  usedNeutralSex: false,
};

describe('Alba Food Scanner — Calibración visual, porciones, densidades, preparación y recálculo determinístico', () => {
  describe('Fase 1–3: Referencias visuales, calibración, deduplicación y platos mezclados', () => {
    it('nunca asume un plato universal y distingue plato pequeño/mediano/grande/personalizado, mano, tarjeta y sin escala', () => {
      const smallPlate = sanitizeVisualCalibration({ kind: 'plate', platePreset: 'pequeno' });
      const largePlate = sanitizeVisualCalibration({ kind: 'plate', platePreset: 'grande' });
      const customPlate = sanitizeVisualCalibration({
        kind: 'plate',
        platePreset: 'personalizado',
        plateDiameterCm: 23.5,
      });
      const plateNoDiameter = sanitizeVisualCalibration({
        kind: 'plate',
        platePreset: 'personalizado',
      });
      const hand = sanitizeVisualCalibration({ kind: 'hand', handSize: 'mediana' });
      const cardSamePlane = sanitizeVisualCalibration({
        kind: 'calibration_object',
        objectLabel: 'Tarjeta bancaria',
        objectWidthCm: 8.56,
        objectHeightCm: 5.4,
        objectSamePlane: true,
      });
      const cardWrongPlane = sanitizeVisualCalibration({
        kind: 'calibration_object',
        objectWidthCm: 8.56,
        objectHeightCm: 5.4,
        objectSamePlane: false,
      });
      const noScale = sanitizeVisualCalibration({ kind: 'none' });

      expect(smallPlate?.plateDiameterCm).toBe(20);
      expect(largePlate?.plateDiameterCm).toBe(30);
      expect(customPlate?.plateDiameterCm).toBe(23.5);
      expect(isCalibrationScaleReliable(smallPlate)).toBe(true);
      expect(isCalibrationScaleReliable(plateNoDiameter)).toBe(false);
      expect(isCalibrationScaleReliable(hand)).toBe(false);
      expect(isCalibrationScaleReliable(cardSamePlane)).toBe(true);
      expect(isCalibrationScaleReliable(cardWrongPlane)).toBe(false);
      expect(isCalibrationScaleReliable(noScale)).toBe(false);

      expect(buildCalibrationCacheFingerprint(smallPlate)).not.toBe(
        buildCalibrationCacheFingerprint(largePlate)
      );
      expect(buildCalibrationCacheFingerprint(cardSamePlane)).not.toBe(
        buildCalibrationCacheFingerprint(cardWrongPlane)
      );
    });

    it('escala porciones con geometría de plato + densidad específica y mejora rango con 2.ª foto a 45°', () => {
      const plateSmall = sanitizeVisualCalibration({ kind: 'plate', platePreset: 'pequeno' });
      const plateLarge = sanitizeVisualCalibration({ kind: 'plate', platePreset: 'grande' });
      const plateTwoAngles = sanitizeVisualCalibration({
        kind: 'plate',
        platePreset: 'mediano',
        hasSecondAnglePhoto: true,
      });
      const noScale = sanitizeVisualCalibration({ kind: 'none' });

      const estSmall = estimatePortionFromGeometryAndDensity({
        foodName: 'Arroz blanco cocido',
        preparationState: 'cocido',
        modelEstimatedGrams: 150,
        estimatedAreaPct: 40,
        calibration: plateSmall,
      });
      const estLarge = estimatePortionFromGeometryAndDensity({
        foodName: 'Arroz blanco cocido',
        preparationState: 'cocido',
        modelEstimatedGrams: 150,
        estimatedAreaPct: 40,
        calibration: plateLarge,
      });
      const estTwoAngles = estimatePortionFromGeometryAndDensity({
        foodName: 'Arroz blanco cocido',
        preparationState: 'cocido',
        modelEstimatedGrams: 180,
        estimatedAreaPct: 40,
        estimatedHeightCm: 3.5,
        calibration: plateTwoAngles,
      });
      const estNoScale = estimatePortionFromGeometryAndDensity({
        foodName: 'Arroz blanco cocido',
        preparationState: 'cocido',
        modelEstimatedGrams: 150,
        calibration: noScale,
      });

      expect(estLarge.estimatedGrams).toBeGreaterThan(estSmall.estimatedGrams);
      expect(estSmall.estimationMethod).toBe('escala_calibrada_geometria_densidad');
      expect(estTwoAngles.estimationMethod).toBe('profundidad_doble_foto_densidad');
      expect(estNoScale.estimationMethod).toBe('estimacion_visual_sin_escala');
      expect(estNoScale.uncertaintyReason).toMatch(/Sin escala física fiable/i);

      const twoAngleSpread =
        (estTwoAngles.plausibleRangeG[1] - estTwoAngles.plausibleRangeG[0]) /
        estTwoAngles.estimatedGrams;
      const noScaleSpread =
        (estNoScale.plausibleRangeG[1] - estNoScale.plausibleRangeG[0]) /
        estNoScale.estimatedGrams;
      expect(noScaleSpread).toBeGreaterThan(twoAngleSpread);
    });

    it('separa salsas/aceites/acompañamientos, deduplica detecciones repetidas y marca platos mezclados/oclusiones sin inventar ingredientes', () => {
      const normalized = validateAndNormalizeFoodScannerPayload(
        JSON.stringify({
          dishTitle: 'Pollo a la plancha con arroz, ensalada y aceite de oliva',
          notes: 'Plato visible completo',
          items: [
            {
              name: 'Pechuga de pollo a la plancha',
              searchQuery: 'chicken breast grilled',
              estimatedGrams: 160,
              preparationState: 'a_la_plancha',
              confidence: 'alta',
            },
            {
              // Duplicate detection of the exact same food + prep state -> must collapse
              name: 'Pechuga de pollo a la plancha',
              searchQuery: 'chicken breast grilled',
              estimatedGrams: 150,
              preparationState: 'a_la_plancha',
              confidence: 'media',
            },
            {
              name: 'Aceite de oliva extra virgen',
              searchQuery: 'olive oil',
              estimatedGrams: 10,
              volumeMl: 11,
              confidence: 'media',
            },
            {
              name: 'Sopa de lentejas casera',
              searchQuery: 'lentil soup',
              estimatedGrams: 300,
              preparationState: 'cocido',
              isMixedDish: true,
              occluded: true,
              confidence: 'alta',
            },
          ],
        }),
        60,
        { kind: 'none' }
      );

      // Duplicate chicken collapsed -> 3 unique foods kept (chicken, olive oil, soup)
      expect(normalized.items).toHaveLength(3);
      const oil = normalized.items.find((i) => /aceite/i.test(i.name));
      const soup = normalized.items.find((i) => /sopa/i.test(i.name));
      expect(oil?.unit).toBe('ml');
      expect(oil?.densityGPerMl).toBeCloseTo(0.91, 2);
      expect(soup?.isMixedDish).toBe(true);
      expect(soup?.occluded).toBe(true);
      expect(soup?.uncertaintyReason).toBeTruthy();

      const prompt = buildFoodScannerBrainPrompt({
        calibration: { kind: 'plate', platePreset: 'mediano', plateDiameterCm: 26 },
        hasSecondaryPhoto: true,
      });
      expect(prompt).toContain('26 cm');
      expect(prompt).toContain('SEGUNDA FOTOGRAFÍA');
      expect(prompt).toMatch(/salsas, aceites|ingredientes ocultos/i);
    });
  });

  describe('Fase 3–4: Densidad específica (nunca 1.0 universal) y 13 estados de preparación', () => {
    it('convierte volumen (ml) a gramos usando densidad específica por alimento y preparación, devolviendo null si no aplica', () => {
      const oil = resolveFoodDensityProfile('Aceite de oliva');
      const honey = resolveFoodDensityProfile('Miel pura');
      const dryOats = resolveFoodDensityProfile('Avena en hojuelas', 'seco');
      const cookedOats = resolveFoodDensityProfile('Avena cocida', 'cocido');
      const rawRice = resolveFoodDensityProfile('Arroz blanco', 'crudo');
      const cookedRice = resolveFoodDensityProfile('Arroz blanco', 'cocido');
      const greens = resolveFoodDensityProfile('Ensalada de lechuga');

      expect(oil?.densityGPerMl).toBeCloseTo(0.91, 2);
      expect(honey?.densityGPerMl).toBeCloseTo(1.42, 2);
      expect(dryOats?.densityGPerMl).toBeCloseTo(0.42, 2);
      expect(cookedOats?.densityGPerMl).toBeCloseTo(0.95, 2);
      expect(rawRice?.densityGPerMl).toBeCloseTo(0.85, 2);
      expect(cookedRice?.densityGPerMl).toBeCloseTo(0.78, 2);
      expect(greens?.densityGPerMl).toBeCloseTo(0.18, 2);

      // 100 ml of olive oil != 100g, 100 ml of honey != 100g
      expect(convertVolumeMlToGrams(100, 'Aceite de oliva')).toBeCloseTo(91, 0);
      expect(convertVolumeMlToGrams(100, 'Miel pura')).toBeCloseTo(142, 0);
      expect(convertGramsToVolumeMl(91, 'Aceite de oliva')).toBeCloseTo(100, 0);

      // Solid food without ml support returns false / null (never universal 1.0)
      expect(supportsVolumeMl('Pechuga de pollo a la plancha')).toBe(false);
      expect(convertVolumeMlToGrams(100, 'Pechuga de pollo a la plancha')).toBeNull();
      expect(convertVolumeMlToGrams(100, 'Alimento desconocido xyz')).toBeNull();
    });

    it('soporta los 13 estados de preparación, rechaza mezclar crudo vs cocido y ajusta porciones caseras según preparación', () => {
      expect(ALL_FOOD_PREPARATION_STATES).toHaveLength(13);
      for (const state of ALL_FOOD_PREPARATION_STATES) {
        const legacy = preparationStateToCookingMethod(state);
        expect(legacy).not.toBeNull();
        expect(cookingMethodToPreparationState(legacy)).not.toBeNull();
      }

      expect(arePreparationsCompatible('crudo', 'cocido')).toBe(false);
      expect(arePreparationsCompatible('seco', 'hervido')).toBe(false);
      expect(arePreparationsCompatible('frito', 'al_vapor')).toBe(false);
      expect(arePreparationsCompatible('cocido', 'hervido')).toBe(true);

      // Raw vs cooked scoring guard in nutritionService
      const cookedIngredient = {
        name: 'Arroz blanco cocido',
        searchQuery: 'arroz blanco cocido',
        estimatedGrams: 150,
        cookingMethod: 'hervido' as const,
        visualEstimate: {
          caloriesKcal: 195,
          proteinG: 4.1,
          carbsG: 42.3,
          fatG: 0.5,
          fiberG: 0.6,
          sodiumMg: 2,
          sugarsG: 0.2,
        },
      };
      const rawCandScore = scoreNutritionCandidate(cookedIngredient, {
        id: 'test-raw-rice',
        name: 'Arroz blanco crudo',
        source: 'alba_catalog',
        preparationState: 'crudo',
        cookingMethod: 'crudo',
        per100g: {
          caloriesKcal: 365,
          proteinG: 7.1,
          carbsG: 80,
          fatG: 0.7,
          fiberG: 1.3,
          sodiumMg: 5,
          sugarsG: 0.1,
        },
      }).score;
      const cookedCandScore = scoreNutritionCandidate(cookedIngredient, {
        id: 'test-cooked-rice',
        name: 'Arroz blanco cocido',
        source: 'alba_catalog',
        preparationState: 'cocido',
        cookingMethod: 'hervido',
        per100g: {
          caloriesKcal: 130,
          proteinG: 2.7,
          carbsG: 28.2,
          fatG: 0.3,
          fiberG: 0.4,
          sodiumMg: 1,
          sugarsG: 0.1,
        },
      }).score;
      expect(cookedCandScore).toBeGreaterThan(rawCandScore + 25);

      // Preparation-aware household portions (dry oats cup ~80g vs cooked oats cup ~234g)
      const dryOatsCup = resolveHouseholdUnitGrams('taza', 'Avena en hojuelas', undefined, 'seco');
      const cookedOatsCup = resolveHouseholdUnitGrams('taza', 'Avena cocida', undefined, 'cocido');
      expect(cookedOatsCup.grams).toBeGreaterThan(dryOatsCup.grams * 2);
    });
  });

  describe('Fase 5, 6 y 9: Recálculo determinístico sin deriva, n/d honesto, validación y confianza técnica', () => {
    it('mantiene precisión flotante interna en sumas y redondea solo al mostrar, preservando null (n/d) en fibra/saturadas/micros', () => {
      // 3 items each with 33.34 kcal exact -> 3 * 33.34 = 100.02 -> rounds to 100 (whereas rounding each first would give 3*33=99)
      const per100g = {
        caloriesKcal: 100,
        proteinG: 10.1,
        carbsG: 12.1,
        fatG: 3.1,
        saturatedFatG: null,
        fiberG: null,
        sodiumMg: 100,
        sugarsG: 2.1,
        micronutrients: {
          ironMg: null,
          calciumMg: 40,
          potassiumMg: null,
          vitaminDMcg: null,
          vitaminCMg: 15,
        },
      };

      const rawSingle = computeRawItemNutrition(per100g, 33.34);
      expect(rawSingle.caloriesKcal).toBeCloseTo(33.34, 4);
      expect(rawSingle.fiberG).toBeNull();
      expect(rawSingle.saturatedFatG).toBeNull();

      const displaySingle = roundDeterministicNutritionForDisplay(rawSingle);
      expect(displaySingle.caloriesKcal).toBe(33);
      expect(displaySingle.fiberG).toBeNull();

      const summed = sumDeterministicMealNutrition([
        { grams: 33.34, per100gReference: per100g },
        { grams: 33.34, per100gReference: per100g },
        { grams: 33.34, per100gReference: per100g },
      ]);
      expect(summed.caloriesKcal).toBe(100);
      expect(summed.hasUnavailableFiber).toBe(true);
      expect(summed.unavailableFiberCount).toBe(3);
      expect(summed.saturatedFatG).toBeNull();
      expect(summed.micronutrients.ironMg).toBeNull();
      expect(summed.micronutrients.calciumMg).toBeCloseTo(40, 0);
    });

    it('rechaza valores vacíos, NaN, negativos, cero y absurdos en validatePortionInput', () => {
      expect(validatePortionInput('', 'g').valid).toBe(false);
      expect(validatePortionInput('abc', 'g').valid).toBe(false);
      expect(validatePortionInput('0', 'g').valid).toBe(false);
      expect(validatePortionInput('-25', 'g').valid).toBe(false);
      expect(validatePortionInput('99999', 'g').valid).toBe(false);
      expect(validatePortionInput('9999', 'ml').valid).toBe(false);
      expect(validatePortionInput('80', 'unidad').valid).toBe(false);

      const okGrams = validatePortionInput('145,5', 'g');
      expect(okGrams.valid).toBe(true);
      if (okGrams.valid) expect(okGrams.value).toBe(145.5);

      const okUnit = validatePortionInput('1.5', 'unidad');
      expect(okUnit.valid).toBe(true);
      if (okUnit.valid) expect(okUnit.value).toBe(1.5);
    });

    it('calcula confianza técnica determinística sin confiar ciegamente en la autoconfiabilidad del modelo', () => {
      // Model claims 'alta', but no scale + mixed dish + occluded -> MUST drop to 'baja' with explicit reasons
      const risky = evaluateTechnicalConfidence({
        modelConfidence: 'alta',
        calibration: { kind: 'none' },
        hasVerifiedMatch: true,
        isMixedDish: true,
        occluded: true,
        imageQualityOk: false,
      });
      expect(risky.confidence).toBe('baja');
      expect(risky.missingCriteria.length).toBeGreaterThanOrEqual(3);
      expect(risky.uncertaintySummary).toMatch(/Falta:/i);

      // Calibrated plate + 2nd angle + verified DB match + aligned prep + sharp photo -> 'alta'
      const solid = evaluateTechnicalConfidence({
        modelConfidence: 'media',
        calibration: {
          kind: 'plate',
          platePreset: 'mediano',
          plateDiameterCm: 26,
          hasSecondAnglePhoto: true,
        },
        hasVerifiedMatch: true,
        preparationAligned: true,
        hasFoodSpecificDensity: true,
        imageQualityOk: true,
      });
      expect(solid.confidence).toBe('alta');

      // Real scale weight ('medido') with verified DB -> 'alta' immediately
      const weighed = evaluateTechnicalConfidence({
        valueOrigin: 'medido',
        hasVerifiedMatch: true,
      });
      expect(weighed.confidence).toBe('alta');
      expect(weighed.missingCriteria).toHaveLength(0);
    });

    it('detecta resolución baja, foto oscura, sobreexpuesta, borrosa y foto nítida en assessImageMetricsFromRgba', () => {
      const makeSolidRgba = (w: number, h: number, val: number) => {
        const arr = new Uint8ClampedArray(w * h * 4);
        for (let i = 0; i < w * h; i += 1) {
          arr[i * 4] = val;
          arr[i * 4 + 1] = val;
          arr[i * 4 + 2] = val;
          arr[i * 4 + 3] = 255;
        }
        return arr;
      };
      const makeCheckerRgba = (w: number, h: number) => {
        const arr = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const v = (x + y) % 2 === 0 ? 185 : 75;
            const idx = (y * w + x) * 4;
            arr[idx] = v;
            arr[idx + 1] = v;
            arr[idx + 2] = v;
            arr[idx + 3] = 255;
          }
        }
        return arr;
      };

      const darkBlurry = assessImageMetricsFromRgba(makeSolidRgba(32, 32, 20), 32, 32, 200, 200);
      expect(darkBlurry.ok).toBe(false);
      expect(darkBlurry.issues.map((i) => i.code)).toEqual(
        expect.arrayContaining(['low_resolution', 'too_dark', 'blurry'])
      );

      const overexposed = assessImageMetricsFromRgba(makeSolidRgba(32, 32, 245), 32, 32, 800, 600);
      expect(overexposed.ok).toBe(false);
      expect(overexposed.issues.map((i) => i.code)).toContain('overexposed');

      const crisp = assessImageMetricsFromRgba(makeCheckerRgba(32, 32), 32, 32, 1024, 768);
      expect(crisp.ok).toBe(true);
      expect(crisp.issues).toHaveLength(0);
    });
  });

  describe('Fase 6, 7, 8, 10 y 11: Integración UI de AlbaFoodScanner (edición, recálculo en vivo, historial, error y privacidad)', () => {
    afterEach(() => {
      cleanup();
    });

    beforeEach(() => {
      vi.clearAllMocks();
      window.localStorage.clear();
      serviceMocks.fetchFoodScannerStatus.mockResolvedValue({
        geminiConfigured: true,
        usdaConfigured: true,
        openFoodFactsAvailable: true,
      });
      serviceMocks.searchNutritionFood.mockResolvedValue({
        usdaConfigured: true,
        results: [],
        warnings: [],
      });
      serviceMocks.saveNutritionLogEntry.mockResolvedValue('nut_new_1');
      serviceMocks.updateNutritionLogEntry.mockResolvedValue(undefined);
      serviceMocks.deleteNutritionLogEntry.mockResolvedValue(undefined);
    });

    it('permite calibración visual, editar gramos/ml/preparación/báscula, validar entradas inválidas y ver impacto diario en vivo', async () => {
      serviceMocks.subscribeNutritionLogs.mockImplementation(
        (_userId: string, cb: (logs: NutritionLog[]) => void) => {
          cb([]);
          return () => {};
        }
      );

      render(<AlbaFoodScanner userId="user-e2e-1" plan={MOCK_PLAN} />);

      // Guided Capture Reference Bar visible on Photo tab
      expect(screen.getByTestId('guided-capture-reference-bar')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /^Plato$/i }));
      fireEvent.click(screen.getByRole('button', { name: /Otro \(cm\)/i }));
      const diamInput = screen.getByLabelText(/Diámetro real del plato en centímetros/i) as HTMLInputElement;
      fireEvent.change(diamInput, { target: { value: '24' } });
      expect(diamInput.value).toBe('24');

      fireEvent.click(screen.getByRole('button', { name: /Tarjeta \/ obj\./i }));
      expect(screen.getByText(/mismo plano que la comida/i)).toBeTruthy();

      // Switch to Manual/Catalog and stage Aceite de oliva (supports ml)
      fireEvent.click(screen.getByRole('button', { name: /Buscar \/ Manual/i }));
      const searchInput = screen.getByLabelText(/Buscar alimento en catálogo Alba/i);
      fireEvent.change(searchInput, { target: { value: 'Aceite de oliva' } });
      fireEvent.click(screen.getAllByRole('button', { name: /Añadir (100|5)g/i })[0]);

      // Live projected daily totals card appears with calorie goal %
      const liveCard = screen.getByTestId('live-projected-daily-totals');
      expect(liveCard.textContent).toMatch(/Proyección diaria al guardar/i);
      expect(liveCard.textContent).toMatch(/% objetivo/);

      // Reject negative/invalid grams with alert message
      const gramsInput = screen.getByLabelText(/Porción en gramos de Aceite de oliva/i);
      fireEvent.change(gramsInput, { target: { value: '-10' } });
      expect(screen.getByRole('alert').textContent).toMatch(/mayor a 0/i);

      // Edit valid grams -> recalculates meal + daily totals and marks origin Corregido
      fireEvent.change(gramsInput, { target: { value: '20' } });
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText('Corregido')).toBeTruthy();

      // Switch unit to ml (olive oil supports ml via 0.91 g/ml density)
      fireEvent.click(screen.getByRole('button', { name: /^ml$/i }));
      const mlInput = screen.getByLabelText(/Volumen en ml de Aceite de oliva/i);
      fireEvent.change(mlInput, { target: { value: '15' } });
      // 15 ml * 0.91 g/ml ≈ 13.7 -> rounded to 14 g
      expect((gramsInput as HTMLInputElement).value).toBe('14');

      // Mark real scale weight ("medido") -> badge changes to Medido
      fireEvent.click(screen.getByRole('button', { name: /Marcar báscula/i }));
      expect(screen.getByText('Medido')).toBeTruthy();

      // Change explicit preparation state (13 states select)
      const prepSelect = screen.getByLabelText(/Estado de preparación de Aceite de oliva/i);
      fireEvent.change(prepSelect, { target: { value: 'crudo' } });
      expect((prepSelect as HTMLSelectElement).value).toBe('crudo');

      // Verify revocable personal learning consent checkbox
      fireEvent.click(screen.getByRole('button', { name: /Foto con IA/i }));
      const consentCheckbox = screen.getByRole('checkbox', {
        name: /Recordar en este dispositivo mis correcciones/i,
      }) as HTMLInputElement;
      expect(consentCheckbox.checked).toBe(true);
      fireEvent.click(consentCheckbox);
      expect(consentCheckbox.checked).toBe(false);
      expect(readPersonalLearningConsent('user-e2e-1')).toBe(false);
    });

    it('edita una comida ya guardada del historial in-place sin crear duplicados y conserva cambios si guardar falla', async () => {
      const todayKey = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
      })();

      const existingLog: NutritionLog = {
        id: 'log_existing_1',
        userId: 'user-e2e-hist',
        dateKey: todayKey,
        entryMethod: 'photo_ai',
        mealSlot: 'almuerzo',
        dishTitle: 'Pollo con arroz',
        items: [
          {
            id: 'item_pollo_1',
            name: 'Pechuga de pollo',
            grams: 150,
            originalEstimatedGrams: 150,
            valueOrigin: 'ia',
            source: 'alba_catalog',
            confidence: 'media',
            caloriesKcal: 248,
            proteinG: 46.5,
            carbsG: 0,
            fatG: 5.4,
            fiberG: 0,
            sodiumMg: 111,
            sugarsG: 0,
          },
        ],
        totalCalories: 248,
        totalProteinG: 46.5,
        totalCarbsG: 0,
        totalFatG: 5.4,
        totalFiberG: 0,
        totalSodiumMg: 111,
        totalSugarsG: 0,
      };

      serviceMocks.subscribeNutritionLogs.mockImplementation(
        (_userId: string, cb: (logs: NutritionLog[]) => void) => {
          cb([existingLog]);
          return () => {};
        }
      );

      // First save attempt rejects -> unsaved edits MUST remain intact
      serviceMocks.updateNutritionLogEntry
        .mockRejectedValueOnce(new Error('Sin conexión temporal'))
        .mockResolvedValueOnce(undefined);

      render(<AlbaFoodScanner userId="user-e2e-hist" plan={MOCK_PLAN} />);

      // Open Historial tab and click "Editar" on the saved history log
      fireEvent.click(screen.getByRole('button', { name: /Historial/i }));
      fireEvent.click(screen.getByRole('button', { name: /Editar comida Pollo con arroz/i }));

      // Editing notice & in-place save CTA appear (and single item is auto-expanded)
      expect(screen.getByText(/Editando comida guardada/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Guardar cambios en historial/i })).toBeTruthy();

      // Modify grams from 150g to 200g
      const gramsInput = screen.getByLabelText(/Porción en gramos de Pechuga de pollo/i);
      fireEvent.change(gramsInput, { target: { value: '200' } });

      // Verify Undo / Restore AI estimate button is shown and works
      expect(screen.getByText(/Estimación IA:/i)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Restaurar estimación IA/i }));
      expect((gramsInput as HTMLInputElement).value).toBe('150');

      // Change back to 200g and attempt save -> first attempt fails
      fireEvent.change(gramsInput, { target: { value: '200' } });
      fireEvent.click(screen.getByRole('button', { name: /Guardar cambios en historial/i }));

      await waitFor(() => {
        expect(screen.getByText(/Sin conexión temporal/i)).toBeTruthy();
      });
      // Unsaved edit (200g) MUST still be preserved in staging after failure
      expect((gramsInput as HTMLInputElement).value).toBe('200');
      expect(serviceMocks.saveNutritionLogEntry).not.toHaveBeenCalled();

      // Retry save -> succeeds in-place via updateNutritionLogEntry (zero duplicates!)
      fireEvent.click(screen.getByRole('button', { name: /Guardar cambios en historial/i }));

      await waitFor(() => {
        expect(serviceMocks.updateNutritionLogEntry).toHaveBeenCalledTimes(2);
      });
      expect(serviceMocks.saveNutritionLogEntry).not.toHaveBeenCalled();
      const [updatedPayload] = serviceMocks.updateNutritionLogEntry.mock.calls[1];
      expect(updatedPayload.logId).toBe('log_existing_1');
      expect(updatedPayload.items[0].grams).toBe(200);
      expect(updatedPayload.items[0].caloriesKcal).toBeGreaterThan(248);
      expect(updatedPayload.items[0].valueOrigin).toBe('corregido');

      // Local learning was not polluted with unexpected entries when no rename occurred
      expect(getLearnedCorrectionCandidate('user-e2e-hist', 'Pechuga de pollo')).toBeNull();
    });

    it('muestra siempre datos nutricionales completos y opción directa para registrar en catálogo, revisión, recientes e historial', async () => {
      const todayKey = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
      })();

      const loggedMeal: NutritionLog = {
        id: 'log_vis_1',
        userId: 'user-e2e-vis',
        dateKey: todayKey,
        entryMethod: 'text_search',
        mealSlot: 'almuerzo',
        dishTitle: 'Bowl de salmón y arroz',
        items: [
          {
            id: 'item_salmon_1',
            name: 'Salmón a la plancha',
            grams: 150,
            source: 'alba_catalog',
            caloriesKcal: 312,
            proteinG: 30,
            carbsG: 0,
            fatG: 20,
            fiberG: 0,
            sodiumMg: 90,
            sugarsG: 0,
          },
          {
            id: 'item_arroz_1',
            name: 'Arroz blanco cocido',
            grams: 150,
            source: 'alba_catalog',
            caloriesKcal: 195,
            proteinG: 4.1,
            carbsG: 42.3,
            fatG: 0.4,
            fiberG: 0.6,
            sodiumMg: 2,
            sugarsG: 0.1,
          },
        ],
        totalCalories: 507,
        totalProteinG: 34.1,
        totalCarbsG: 42.3,
        totalFatG: 20.4,
        totalFiberG: 0.6,
        totalSodiumMg: 92,
        totalSugarsG: 0.1,
      };

      serviceMocks.subscribeNutritionLogs.mockImplementation(
        (_userId: string, cb: (logs: NutritionLog[]) => void) => {
          cb([loggedMeal]);
          return () => {};
        }
      );

      render(<AlbaFoodScanner userId="user-e2e-vis" plan={MOCK_PLAN} />);

      // 1. QuickFoodEntryBar recent card displays complete P/C/G macros
      fireEvent.click(screen.getByRole('tab', { name: /^Almuerzo$/i }));
      const quickBar = screen.getByTestId('quick-food-entry-bar');
      expect(quickBar.textContent).toContain('507 kcal');
      expect(quickBar.textContent).toContain('P 34g');
      expect(quickBar.textContent).toContain('C 42g');
      expect(quickBar.textContent).toContain('G 20g');

      // 2. Repeating the recent meal immediately displays top nutrition summary + "Registrar comida" button
      fireEvent.click(screen.getByRole('button', { name: /Repetir reciente Bowl de salmón y arroz/i }));
      const topSummary = screen.getByTestId('staged-nutrition-summary-top');
      expect(topSummary.textContent).toContain('Datos nutricionales de esta comida');
      expect(topSummary.textContent).toContain('507');
      expect(topSummary.textContent).toContain('34.1');
      expect(topSummary.textContent).toContain('42.3');
      expect(topSummary.textContent).toContain('20.4');
      expect(topSummary.textContent).toContain('Fibra 0.6g');
      expect(topSummary.textContent).toContain('Azúcares 0g');
      expect(topSummary.textContent).toContain('Na 90mg');

      // Collapsed food rows still show Fibra/Azúcares/Na immediately
      const secondaryNodes = screen.getAllByTestId(/^food-secondary-nutrients-/);
      expect(secondaryNodes.length).toBe(2);
      expect(secondaryNodes[1].textContent).toContain('Fibra 0.6g');
      expect(secondaryNodes[1].textContent).toContain('Azúcares 0.1g');

      // Registering via top "Registrar comida" button saves the meal cleanly
      fireEvent.click(screen.getByTestId('register-meal-top-btn'));
      await waitFor(() => {
        expect(serviceMocks.saveNutritionLogEntry).toHaveBeenCalledTimes(1);
      });

      // 3. Catalog rows show full per-100g nutrition (including Azúcares & Na) + 1-tap Registrar button
      fireEvent.click(screen.getByRole('button', { name: /Buscar \/ Manual/i }));
      const searchInput = screen.getByLabelText(/Buscar alimento en catálogo Alba/i);
      fireEvent.change(searchInput, { target: { value: 'Avena' } });
      const catalogSection = screen.getByTestId('alba-catalog-results');
      expect(catalogSection.textContent).toMatch(/Por 100g:.*kcal.*Fibra.*Azúcares.*Na/i);

      const quickRegisterBtns = screen.getAllByRole('button', { name: /^Registrar /i });
      expect(quickRegisterBtns.length).toBeGreaterThan(0);
      fireEvent.click(quickRegisterBtns[0]);
      await waitFor(() => {
        expect(serviceMocks.saveNutritionLogEntry).toHaveBeenCalledTimes(2);
      });

      // 4. History card shows complete calories, P/C/G, Fibra, Azúcares and Na
      fireEvent.click(screen.getByRole('button', { name: /Historial/i }));
      expect(screen.getByText(/Fibra 0.6g · Azúcares 0.1g · Na 92mg/i)).toBeTruthy();
    });
  });
});
