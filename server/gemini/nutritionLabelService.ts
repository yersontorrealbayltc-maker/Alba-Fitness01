import { ThinkingLevel, Type } from '@google/genai';
import {
  roundNutritionValue,
  roundOptionalNutritionValue,
  sanitizeMicronutrientProfile,
  type MicronutrientProfile,
} from '../../shared/nutritionShared.js';
import { getUnlimitedFoodScannerUsage } from '../foodScanner/foodScannerCore.js';
import {
  createGeminiClient,
  FOOD_VISION_TIMEOUT_MS,
  GEMINI_MODELS,
  isGeminiConfigured,
  sanitizeSecretFreeError,
} from './typesAndConfig.js';

export interface ParsedNutritionLabelResult {
  productName: string;
  brand: string;
  servingGrams: number;
  basis: 'per_serving' | 'per_100g';
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarsG: number;
  sodiumMg: number;
  micronutrients: MicronutrientProfile;
  notes: string;
}

const NUTRITION_LABEL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    productName: {
      type: Type.STRING,
      description: 'Nombre del producto si es visible en la etiqueta, o cadena vacía.',
    },
    brand: {
      type: Type.STRING,
      description: 'Marca si es visible, o cadena vacía.',
    },
    servingGrams: {
      type: Type.NUMBER,
      description: 'Tamaño de porción en gramos o mililitros (ej. 30, 100).',
    },
    basis: {
      type: Type.STRING,
      description: '"per_serving" si los valores leídos son por porción, o "per_100g" si son por 100 g.',
    },
    caloriesKcal: { type: Type.NUMBER },
    proteinG: { type: Type.NUMBER },
    carbsG: { type: Type.NUMBER },
    fatG: { type: Type.NUMBER },
    fiberG: { type: Type.NUMBER, nullable: true },
    sugarsG: { type: Type.NUMBER },
    sodiumMg: { type: Type.NUMBER },
    ironMg: { type: Type.NUMBER, nullable: true },
    calciumMg: { type: Type.NUMBER, nullable: true },
    potassiumMg: { type: Type.NUMBER, nullable: true },
    vitaminDMcg: { type: Type.NUMBER, nullable: true },
    vitaminCMg: { type: Type.NUMBER, nullable: true },
    notes: {
      type: Type.STRING,
      description: 'Nota breve si algún valor no era legible en la etiqueta.',
    },
  },
  required: [
    'servingGrams',
    'basis',
    'caloriesKcal',
    'proteinG',
    'carbsG',
    'fatG',
    'sugarsG',
    'sodiumMg',
  ],
};

function stripCodeFences(raw: string): string {
  const trimmed = (raw || '').trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

export function validateAndNormalizeNutritionLabelPayload(
  rawJson: string
): ParsedNutritionLabelResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFences(rawJson));
  } catch {
    throw new Error('No se pudo leer la tabla nutricional de la imagen.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Respuesta de etiqueta nutricional inválida.');
  }

  const obj = parsed as Record<string, unknown>;
  const rawServing = Number(obj.servingGrams);
  const servingGrams =
    Number.isFinite(rawServing) && rawServing >= 1 && rawServing <= 2000
      ? Math.round(rawServing)
      : 100;
  const basis = obj.basis === 'per_100g' ? 'per_100g' : 'per_serving';

  const caloriesKcal = roundNutritionValue(obj.caloriesKcal, 0);
  const proteinG = roundNutritionValue(obj.proteinG, 1);
  const carbsG = roundNutritionValue(obj.carbsG, 1);
  const fatG = roundNutritionValue(obj.fatG, 1);
  const fiberG = roundOptionalNutritionValue(obj.fiberG, 1);
  const sugarsG = roundNutritionValue(obj.sugarsG, 1);
  const sodiumMg = roundNutritionValue(obj.sodiumMg, 0);

  if (caloriesKcal === 0 && proteinG === 0 && carbsG === 0 && fatG === 0) {
    throw new Error('No se detectaron valores numéricos legibles en la etiqueta nutricional.');
  }

  const micronutrients: MicronutrientProfile = sanitizeMicronutrientProfile({
    ironMg: roundOptionalNutritionValue(obj.ironMg, 2),
    calciumMg: roundOptionalNutritionValue(obj.calciumMg, 1),
    potassiumMg: roundOptionalNutritionValue(obj.potassiumMg, 0),
    vitaminDMcg: roundOptionalNutritionValue(obj.vitaminDMcg, 2),
    vitaminCMg: roundOptionalNutritionValue(obj.vitaminCMg, 1),
  }) || {
    ironMg: null,
    calciumMg: null,
    potassiumMg: null,
    vitaminDMcg: null,
    vitaminCMg: null,
  };

  return {
    productName:
      typeof obj.productName === 'string' && obj.productName.trim()
        ? obj.productName.trim().slice(0, 100)
        : 'Producto por etiqueta nutricional',
    brand: typeof obj.brand === 'string' ? obj.brand.trim().slice(0, 60) : '',
    servingGrams,
    basis,
    caloriesKcal,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    sugarsG,
    sodiumMg,
    micronutrients,
    notes:
      typeof obj.notes === 'string' && obj.notes.trim()
        ? obj.notes.trim().slice(0, 200)
        : 'Revisa y ajusta manualmente cualquier valor antes de agregarlo.',
  };
}

export async function analyzeNutritionLabelWithGemini(input: {
  uid: string;
  imageBase64: string;
  mimeType: string;
}): Promise<{
  ok: true;
  label: ParsedNutritionLabelResult;
  modelUsed: string;
  usage: { dailyUsed: number; dailyLimit: number; remainingToday: number; unlimited: true };
}> {
  if (!isGeminiConfigured()) {
    throw new Error('El lector de etiquetas con IA no está disponible en este momento.');
  }

  const cleanBase64 = (input.imageBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
  if (cleanBase64.length < 40) {
    throw new Error('Imagen de etiqueta vacía o demasiado pequeña.');
  }

  const ai = createGeminiClient();
  const model = GEMINI_MODELS.FOOD_VISION;

  const prompt = [
    'Lee únicamente los datos impresos en esta etiqueta nutricional (Información Nutricional / Nutrition Facts).',
    'Devuelve JSON estricto con porción en gramos, base (per_serving o per_100g), calorías (kcal), proteína (g), carbohidratos (g), grasa total (g), fibra (g o null si no aparece), azúcares (g), sodio (mg), y los 5 micronutrientes (ironMg, calciumMg, potassiumMg, vitaminDMcg, vitaminCMg) como número o null si NO aparecen en la etiqueta.',
    'Nunca inventes valores ausentes: usa null para fibra o micronutrientes que no aparezcan impresos.',
  ].join(' ');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FOOD_VISION_TIMEOUT_MS);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: input.mimeType || 'image/jpeg',
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: NUTRITION_LABEL_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = (response.text ?? '').trim();
    const label = validateAndNormalizeNutritionLabelPayload(rawText);
    return {
      ok: true,
      label,
      modelUsed: model,
      usage: getUnlimitedFoodScannerUsage(),
    };
  } catch (err) {
    throw new Error(sanitizeSecretFreeError(err));
  } finally {
    clearTimeout(timeout);
  }
}
