import type {
  CookingMethod,
  MicronutrientProfile,
  Per100gNutrition,
} from './nutritionShared.js';

/**
 * Estados de preparación explícitos para evitar mezclar tablas crudas vs. cocidas
 * y ajustar densidades/equivalencias de porción con transparencia.
 */
export type FoodPreparationState =
  | 'crudo'
  | 'cocido'
  | 'hervido'
  | 'al_vapor'
  | 'asado'
  | 'a_la_plancha'
  | 'frito'
  | 'horneado'
  | 'salteado'
  | 'seco'
  | 'deshidratado'
  | 'en_conserva'
  | 'escurrido';

export const FOOD_PREPARATION_STATE_LABELS: Record<FoodPreparationState, string> = {
  crudo: 'Crudo',
  cocido: 'Cocido',
  hervido: 'Hervido',
  al_vapor: 'Al vapor',
  asado: 'Asado',
  a_la_plancha: 'A la plancha',
  frito: 'Frito',
  horneado: 'Horneado',
  salteado: 'Salteado',
  seco: 'Seco',
  deshidratado: 'Deshidratado',
  en_conserva: 'En conserva',
  escurrido: 'Escurrido',
};

export const ALL_FOOD_PREPARATION_STATES: readonly FoodPreparationState[] = [
  'crudo',
  'cocido',
  'hervido',
  'al_vapor',
  'asado',
  'a_la_plancha',
  'frito',
  'horneado',
  'salteado',
  'seco',
  'deshidratado',
  'en_conserva',
  'escurrido',
];

export const PREPARATION_STATE_LABELS = FOOD_PREPARATION_STATE_LABELS;
export const FOOD_PREPARATION_STATES = ALL_FOOD_PREPARATION_STATES;

export type FoodValueOrigin = 'ia' | 'corregido' | 'medido';
export type ValueOrigin = FoodValueOrigin;

export const VALUE_ORIGIN_LABELS: Record<FoodValueOrigin, string> = {
  ia: 'IA',
  corregido: 'Corregido',
  medido: 'Medido',
};

export type PortionUnit = 'g' | 'ml' | 'unidad' | 'medida_casera';

export type PortionEstimationMethod =
  | 'escala_calibrada_geometria_densidad'
  | 'escala_calibrada_area'
  | 'referencia_mano_aproximada'
  | 'profundidad_doble_foto_densidad'
  | 'tabla_porciones_auxiliar'
  | 'estimacion_visual_sin_escala'
  | 'ajuste_manual_usuario'
  | 'peso_real_bascula';

export const PORTION_ESTIMATION_METHOD_LABELS: Record<PortionEstimationMethod, string> = {
  escala_calibrada_geometria_densidad: 'Escala calibrada + geometría + densidad',
  escala_calibrada_area: 'Escala calibrada + área proyectada',
  referencia_mano_aproximada: 'Referencia de mano (secundaria)',
  profundidad_doble_foto_densidad: 'Doble foto (superior + 45°) + densidad',
  tabla_porciones_auxiliar: 'Tabla de porciones auxiliar',
  estimacion_visual_sin_escala: 'Estimación visual sin escala fiable',
  ajuste_manual_usuario: 'Ajuste manual del usuario',
  peso_real_bascula: 'Peso real en báscula',
};

export const ESTIMATION_METHOD_LABELS = PORTION_ESTIMATION_METHOD_LABELS;

export type PlateSizePreset = 'pequeno' | 'mediano' | 'grande' | 'personalizado';
export type HandSizePreset = 'pequena' | 'mediana' | 'grande';
export type CalibrationCardType = 'tarjeta_estandar' | 'moneda' | 'objeto_personalizado';

export type CalibrationGeometryMode =
  | 'heuristic_2d_plate_reference'
  | 'heuristic_2d_card_reference'
  | 'heuristic_2d_hand_reference'
  | 'heuristic_2d_unscaled';

/** Bounding box normalizado [ymin, xmin, ymax, xmax] en rango 0..1 (acepta entrada 0..1000). */
export type FoodSpatialBox = [number, number, number, number];

export const PLATE_DIAMETER_PRESETS_CM: Record<Exclude<PlateSizePreset, 'personalizado'>, number> = {
  pequeno: 20,
  mediano: 26,
  grande: 30,
};

export const PLATE_PRESET_DIAMETERS_CM = PLATE_DIAMETER_PRESETS_CM;

export const HAND_SPAN_PRESETS_CM: Record<HandSizePreset, number> = {
  pequena: 16.5,
  mediana: 18.5,
  grande: 20.5,
};

export const STANDARD_CARD_DIMENSIONS_CM = {
  widthCm: 8.56,
  heightCm: 5.4,
} as const;

export function normalizeFoodSpatialBox(raw: unknown): FoodSpatialBox | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v)));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const maxVal = Math.max(...nums);
  const scale = maxVal > 1.001 ? 1000 : 1;
  const ymin = Math.max(0, Math.min(1, nums[0] / scale));
  const xmin = Math.max(0, Math.min(1, nums[1] / scale));
  const ymax = Math.max(0, Math.min(1, nums[2] / scale));
  const xmax = Math.max(0, Math.min(1, nums[3] / scale));
  if (ymax <= ymin + 0.005 || xmax <= xmin + 0.005) return null;
  return [
    Number(ymin.toFixed(4)),
    Number(xmin.toFixed(4)),
    Number(ymax.toFixed(4)),
    Number(xmax.toFixed(4)),
  ];
}

export function computeNormalizedBoxIoU(a: FoodSpatialBox, b: FoodSpatialBox): number {
  const interYMin = Math.max(a[0], b[0]);
  const interXMin = Math.max(a[1], b[1]);
  const interYMax = Math.min(a[2], b[2]);
  const interXMax = Math.min(a[3], b[3]);
  const interH = Math.max(0, interYMax - interYMin);
  const interW = Math.max(0, interXMax - interXMin);
  const interArea = interH * interW;
  if (interArea <= 0) return 0;
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const union = areaA + areaB - interArea;
  if (union <= 0) return 0;
  return Number((interArea / union).toFixed(4));
}

export interface SpatialFoodDetectionKey {
  dedupeKey: string;
  spatialBox?: FoodSpatialBox | null;
  spatialRegion?: string | null;
}

/**
 * Spatial-aware deduplication for Food Scanner detections.
 * - Preserves two legitimate separate or partially overlapping portions of the same food
 *   when their bounding boxes do not strongly overlap (IoU < 0.55) or have distinct regions
 *   with IoU < 0.70.
 * - Deduplicates true overlapping echoes (IoU >= 0.55, or identical region with IoU >= 0.45)
 *   and legacy payloads without spatial metadata.
 */
export function areFoodDetectionsSpatiallyDuplicate(
  existing: SpatialFoodDetectionKey,
  candidate: SpatialFoodDetectionKey,
  iouThreshold = 0.55
): boolean {
  if (existing.dedupeKey !== candidate.dedupeKey) return false;
  const regA = (existing.spatialRegion || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const regB = (candidate.spatialRegion || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (existing.spatialBox && candidate.spatialBox) {
    const iou = computeNormalizedBoxIoU(existing.spatialBox, candidate.spatialBox);
    if (regA && regB && regA !== regB) {
      // Distinct named regions only merge if nearly identical box overlap (obvious echo)
      return iou >= Math.max(iouThreshold, 0.7);
    }
    if (regA && regB && regA === regB) {
      return iou >= Math.min(iouThreshold, 0.45);
    }
    return iou >= iouThreshold;
  }

  if (regA && regB) {
    return regA === regB;
  }
  return true;
}

export interface ImageQualityAssessment {
  ok: boolean;
  score: number;
  width: number;
  height: number;
  brightness: 'oscura' | 'correcta' | 'sobreexpuesta';
  sharpness: 'borrosa' | 'aceptable' | 'nitida';
  warnings: string[];
}

export interface VisualCalibrationReference {
  kind: 'plate' | 'hand' | 'card' | 'calibration_object' | 'none';
  platePreset?: PlateSizePreset;
  plateDiameterCm?: number | null;
  handPreset?: HandSizePreset;
  handSize?: HandSizePreset;
  handSpanCm?: number | null;
  cardType?: CalibrationCardType;
  objectLabel?: string;
  cardWidthCm?: number | null;
  cardHeightCm?: number | null;
  objectWidthCm?: number | null;
  objectHeightCm?: number | null;
  samePlaneConfirmed?: boolean;
  objectSamePlane?: boolean;
  formatVerified?: boolean;
  hasSecondAnglePhoto?: boolean;
  hasSecondaryPhoto?: boolean;
  imageQuality?: ImageQualityAssessment | null;
}

export interface FoodDensityProfile {
  key: string;
  label: string;
  densityGPerMl: number;
  supportsVolumeMl: boolean;
  isLiquidOrPourable: boolean;
  typicalHeightCm: number;
  sourceNote: string;
}

interface DensityRule {
  key: string;
  label: string;
  keywords: RegExp;
  preparationFilter?: FoodPreparationState[];
  densityGPerMl: number;
  supportsVolumeMl: boolean;
  isLiquidOrPourable: boolean;
  typicalHeightCm: number;
  sourceNote: string;
}

const FOOD_DENSITY_RULES: readonly DensityRule[] = [
  {
    key: 'aceite',
    label: 'Aceite vegetal / oliva',
    keywords: /\b(aceite|olive oil|oil|vinagreta)\b/,
    densityGPerMl: 0.91,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 0.3,
    sourceNote: 'Densidad específica de aceites comestibles (~0.91 g/ml, menor que el agua).',
  },
  {
    key: 'miel_jarabe',
    label: 'Miel / sirope',
    keywords: /\b(miel|honey|sirope|jarabe|melaza|papelon liquido)\b/,
    densityGPerMl: 1.42,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 0.5,
    sourceNote: 'Densidad específica de miel/jarabes (~1.42 g/ml, mayor que el agua).',
  },
  {
    key: 'leche_bebida',
    label: 'Leche / bebida vegetal',
    keywords: /\b(leche|milk|bebida de almendra|bebida de avena|bebida de soya|kefir)\b/,
    densityGPerMl: 1.03,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 8.5,
    sourceNote: 'Densidad específica láctea (~1.03 g/ml).',
  },
  {
    key: 'yogur',
    label: 'Yogur / yogur griego',
    keywords: /\b(yogur|yogurt|skyr|cuajada)\b/,
    densityGPerMl: 1.04,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 3.5,
    sourceNote: 'Densidad específica de yogur (~1.04 g/ml).',
  },
  {
    key: 'batido_jugo',
    label: 'Batido / jugo / licuado',
    keywords: /\b(batido|smoothie|licuado|merengada|jugo|zumo|malteada|proteina liquida)\b/,
    densityGPerMl: 1.02,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 9.0,
    sourceNote: 'Densidad aproximada de batidos y jugos (~1.02 g/ml).',
  },
  {
    key: 'agua_caldo_sopa',
    label: 'Sopa / caldo / crema',
    keywords: /\b(sopa|caldo|consome|sancocho|hervido|crema de|gazpacho|agua|cafe|te |infusion|refresco|papelon)\b/,
    densityGPerMl: 1.01,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 4.0,
    sourceNote: 'Densidad específica de caldos y sopas (~1.01 g/ml).',
  },
  {
    key: 'salsa_aderezo',
    label: 'Salsa / aderezo / mayonesa',
    keywords: /\b(salsa|aderezo|mayonesa|ketchup|mostaza|guasacaca|guacamole|alioli|pesto|hummus|tahini|bbq|soya|soja)\b/,
    densityGPerMl: 0.96,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 1.0,
    sourceNote: 'Densidad específica de salsas y aderezos (~0.96 g/ml).',
  },
  {
    key: 'avena_seca',
    label: 'Avena seca / en hojuelas',
    keywords: /\b(avena|oats|hojuelas|granola)\b/,
    preparationFilter: ['crudo', 'seco', 'deshidratado'],
    densityGPerMl: 0.42,
    supportsVolumeMl: true,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.0,
    sourceNote: 'Densidad aparente de avena seca en hojuelas (~0.42 g/ml).',
  },
  {
    key: 'avena_cocida',
    label: 'Avena cocida / porridge',
    keywords: /\b(avena|porridge|gachas)\b/,
    preparationFilter: ['cocido', 'hervido', 'al_vapor'],
    densityGPerMl: 0.95,
    supportsVolumeMl: true,
    isLiquidOrPourable: true,
    typicalHeightCm: 3.0,
    sourceNote: 'Densidad aparente de avena cocida (~0.95 g/ml).',
  },
  {
    key: 'arroz_crudo',
    label: 'Arroz crudo / seco',
    keywords: /\b(arroz|rice|quinua|quinoa|cuscus|couscous)\b/,
    preparationFilter: ['crudo', 'seco', 'deshidratado'],
    densityGPerMl: 0.85,
    supportsVolumeMl: true,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.0,
    sourceNote: 'Densidad aparente de grano seco/crudo (~0.85 g/ml).',
  },
  {
    key: 'arroz_cocido',
    label: 'Arroz / grano cocido',
    keywords: /\b(arroz|rice|quinua|quinoa|cuscus|couscous)\b/,
    densityGPerMl: 0.78,
    supportsVolumeMl: true,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.6,
    sourceNote: 'Densidad aparente de arroz/grano cocido (~0.78 g/ml).',
  },
  {
    key: 'pasta_cocida',
    label: 'Pasta cocida',
    keywords: /\b(pasta|espagueti|spaghetti|macarron|fideo|tallarin|penne|fusilli|lasana)\b/,
    densityGPerMl: 0.62,
    supportsVolumeMl: false,
    isLiquidOrPourable: false,
    typicalHeightCm: 3.0,
    sourceNote: 'Densidad aparente de pasta cocida (~0.62 g/ml).',
  },
  {
    key: 'legumbres_cocidas',
    label: 'Legumbres cocidas / escurridas',
    keywords: /\b(caraota|frijol|lenteja|garbanzo|alubia|poroto|habichuela|legumbre)\b/,
    densityGPerMl: 0.76,
    supportsVolumeMl: true,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.5,
    sourceNote: 'Densidad aparente de legumbres cocidas (~0.76 g/ml).',
  },
  {
    key: 'pure',
    label: 'Puré de papa / batata / yuca',
    keywords: /\b(pure|mashed)\b/,
    densityGPerMl: 0.88,
    supportsVolumeMl: true,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.8,
    sourceNote: 'Densidad aparente de puré (~0.88 g/ml).',
  },
  {
    key: 'hojas_verdes',
    label: 'Ensalada / hojas verdes',
    keywords: /\b(ensalada|lechuga|espinaca|rucula|arugula|berro|repollo|kale|acelga)\b/,
    densityGPerMl: 0.18,
    supportsVolumeMl: false,
    isLiquidOrPourable: false,
    typicalHeightCm: 3.5,
    sourceNote: 'Densidad aparente baja de vegetales de hoja (~0.18 g/ml).',
  },
  {
    key: 'vegetales_troceados',
    label: 'Vegetales / frutas troceadas',
    keywords: /\b(brocoli|coliflor|zanahoria|tomate|pepino|cebolla|pimenton|calabacin|berenjena|vegetal|verdura|fresa|mango|pina|papaya|lechosa|melon|sandia|fruta)\b/,
    densityGPerMl: 0.55,
    supportsVolumeMl: false,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.4,
    sourceNote: 'Densidad aparente de vegetales o frutas troceadas (~0.55 g/ml).',
  },
  {
    key: 'carnes_pescados',
    label: 'Carnes / aves / pescados',
    keywords: /\b(pollo|pechuga|muslo|carne|res|bistec|lomito|solomo|cerdo|chuleta|pavo|salmon|atun|pescado|merluza|tilapia|camaron|marisco)\b/,
    densityGPerMl: 1.05,
    supportsVolumeMl: false,
    isLiquidOrPourable: false,
    typicalHeightCm: 1.9,
    sourceNote: 'Densidad aparente de proteínas animales cocidas (~1.05 g/ml).',
  },
  {
    key: 'tuberculos_platano',
    label: 'Papa / batata / yuca / plátano',
    keywords: /\b(papa|patata|batata|camote|yuca|mandioca|platano|tajada|toston|patacon|ocumo|name)\b/,
    densityGPerMl: 0.72,
    supportsVolumeMl: false,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.0,
    sourceNote: 'Densidad aparente de tubérculos/plátano (~0.72 g/ml).',
  },
  {
    key: 'pan_arepa',
    label: 'Pan / arepa / masa',
    keywords: /\b(pan|arepa|cachapa|tortilla|tostada|empanada|bollo|casabe|pizza|hamburguesa)\b/,
    densityGPerMl: 0.48,
    supportsVolumeMl: false,
    isLiquidOrPourable: false,
    typicalHeightCm: 2.2,
    sourceNote: 'Densidad aparente de panes/arepas (~0.48 g/ml).',
  },
  {
    key: 'frutos_secos',
    label: 'Frutos secos / semillas',
    keywords: /\b(almendra|nuez|mani|cacahuete|pistacho|avellana|merey|anacardo|semilla|chia|linaza)\b/,
    densityGPerMl: 0.58,
    supportsVolumeMl: false,
    isLiquidOrPourable: false,
    typicalHeightCm: 1.4,
    sourceNote: 'Densidad aparente de frutos secos y semillas (~0.58 g/ml).',
  },
];

function normalizeText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectPreparationStateFromText(text: string): FoodPreparationState | null {
  const norm = normalizeText(text);
  if (!norm) return null;

  if (/\b(escurrido|escurrida|escurridos|drained)\b/.test(norm)) return 'escurrido';
  if (/\b(en conserva|enlatado|enlatada|en lata|en aceite|en agua|canned)\b/.test(norm)) return 'en_conserva';
  if (/\b(deshidratado|deshidratada|liofilizado|dehydrated|dried fruit)\b/.test(norm)) return 'deshidratado';
  if (/\b(salteado|salteada|salteados|wok|stir fry|sauteed)\b/.test(norm)) return 'salteado';
  if (/\b(al horno|horneado|horneada|horneados|airfryer|air fryer|baked|oven)\b/.test(norm)) return 'horneado';
  if (/\b(frito|frita|fritos|fritas|empanizado|empanizada|rebozado|broaster|tempura|chicharron|deep fried|fried)\b/.test(norm)) {
    return 'frito';
  }
  if (/\b(a la plancha|plancha|comal|sellado|seared)\b/.test(norm)) return 'a_la_plancha';
  if (/\b(asado|asada|asados|asadas|parrilla|rostizado|rostizada|bbq|grilled|roasted)\b/.test(norm)) {
    return 'asado';
  }
  if (/\b(al vapor|vapor|steamed)\b/.test(norm)) return 'al_vapor';
  if (/\b(hervido|hervida|sancochado|sancochada|escalfado|boiled|poached)\b/.test(norm)) return 'hervido';
  if (/\b(crudo|cruda|crudas|sashimi|carpaccio|raw|uncooked)\b/.test(norm)) return 'crudo';
  if (/\b(seco|seca|secos|en hojuelas|sin cocer|dry)\b/.test(norm)) return 'seco';
  if (/\b(cocido|cocida|cocidos|cocidas|guisado|guisada|estofado|cooked|braised)\b/.test(norm)) {
    return 'cocido';
  }
  return null;
}

export function normalizePreparationState(raw: unknown): FoodPreparationState | null {
  if (typeof raw !== 'string') return null;
  const norm = normalizeText(raw).replace(/\s+/g, '_');
  if (!norm || norm === 'desconocido' || norm === 'unknown' || norm === 'none') return null;
  if ((ALL_FOOD_PREPARATION_STATES as readonly string[]).includes(norm)) {
    return norm as FoodPreparationState;
  }
  if (norm === 'al_horno') return 'horneado';
  if (norm === 'plancha_asado') return 'a_la_plancha';
  if (norm === 'frito_empanizado') return 'frito';
  if (norm === 'en_salsa') return 'cocido';
  return detectPreparationStateFromText(raw);
}

export function preparationStateToCookingMethod(
  state: FoodPreparationState | null | undefined
): CookingMethod | null {
  if (!state) return null;
  switch (state) {
    case 'crudo':
    case 'seco':
    case 'deshidratado':
      return 'crudo';
    case 'al_vapor':
      return 'al_vapor';
    case 'hervido':
    case 'cocido':
    case 'en_conserva':
    case 'escurrido':
      return 'hervido';
    case 'horneado':
      return 'al_horno';
    case 'asado':
    case 'a_la_plancha':
    case 'salteado':
      return 'plancha_asado';
    case 'frito':
      return 'frito_empanizado';
    default:
      return null;
  }
}

export function cookingMethodToPreparationState(
  method: CookingMethod | null | undefined
): FoodPreparationState | null {
  if (!method) return null;
  switch (method) {
    case 'crudo':
      return 'crudo';
    case 'al_vapor':
      return 'al_vapor';
    case 'hervido':
      return 'hervido';
    case 'al_horno':
      return 'horneado';
    case 'plancha_asado':
      return 'a_la_plancha';
    case 'en_salsa':
      return 'cocido';
    case 'frito_empanizado':
      return 'frito';
    default:
      return null;
  }
}

export function arePreparationsCompatible(
  requested: FoodPreparationState | null | undefined,
  candidate: FoodPreparationState | null | undefined
): boolean {
  if (!requested || !candidate) return true;
  if (requested === candidate) return true;
  const rawOrDry = new Set<FoodPreparationState>(['crudo', 'seco', 'deshidratado']);
  const reqIsRaw = rawOrDry.has(requested);
  const candIsRaw = rawOrDry.has(candidate);
  if (reqIsRaw !== candIsRaw) return false;
  if (requested === 'frito' && (candidate === 'hervido' || candidate === 'al_vapor')) return false;
  if ((requested === 'hervido' || requested === 'al_vapor') && candidate === 'frito') return false;
  return true;
}

export function resolveFoodDensityProfile(
  foodName: string,
  preparationState?: FoodPreparationState | null,
  category?: string
): FoodDensityProfile | null {
  const norm = normalizeText(`${foodName} ${category || ''}`);
  if (!norm) return null;
  const effectivePrep = preparationState ?? detectPreparationStateFromText(foodName);

  if (effectivePrep) {
    for (const rule of FOOD_DENSITY_RULES) {
      if (
        rule.preparationFilter &&
        rule.preparationFilter.includes(effectivePrep) &&
        rule.keywords.test(norm)
      ) {
        return {
          key: rule.key,
          label: rule.label,
          densityGPerMl: rule.densityGPerMl,
          supportsVolumeMl: rule.supportsVolumeMl,
          isLiquidOrPourable: rule.isLiquidOrPourable,
          typicalHeightCm: rule.typicalHeightCm,
          sourceNote: rule.sourceNote,
        };
      }
    }
  }

  for (const rule of FOOD_DENSITY_RULES) {
    if (!rule.preparationFilter && rule.keywords.test(norm)) {
      return {
        key: rule.key,
        label: rule.label,
        densityGPerMl: rule.densityGPerMl,
        supportsVolumeMl: rule.supportsVolumeMl,
        isLiquidOrPourable: rule.isLiquidOrPourable,
        typicalHeightCm: rule.typicalHeightCm,
        sourceNote: rule.sourceNote,
      };
    }
  }

  return null;
}

export function supportsVolumeMl(
  foodName: string,
  preparationState?: FoodPreparationState | null,
  category?: string
): boolean {
  const profile = resolveFoodDensityProfile(foodName, preparationState, category);
  return Boolean(profile?.supportsVolumeMl);
}

function resolveEffectiveDensityValue(
  profileOrFoodName: FoodDensityProfile | string | null | undefined,
  preparationState?: FoodPreparationState | null,
  explicitDensityGPerMl?: number | null
): number | null {
  if (typeof explicitDensityGPerMl === 'number' && Number.isFinite(explicitDensityGPerMl) && explicitDensityGPerMl > 0) {
    return explicitDensityGPerMl;
  }
  if (!profileOrFoodName) return null;
  if (typeof profileOrFoodName === 'string') {
    const profile = resolveFoodDensityProfile(profileOrFoodName, preparationState);
    if (!profile || !profile.supportsVolumeMl) return null;
    return profile.densityGPerMl;
  }
  return Number.isFinite(profileOrFoodName.densityGPerMl) && profileOrFoodName.densityGPerMl > 0
    ? profileOrFoodName.densityGPerMl
    : null;
}

export function convertVolumeMlToGrams(
  volumeMl: number,
  profileOrFoodName: FoodDensityProfile | string | null | undefined,
  preparationState?: FoodPreparationState | null,
  explicitDensityGPerMl?: number | null
): number | null {
  if (!Number.isFinite(volumeMl) || volumeMl <= 0) return null;
  const density = resolveEffectiveDensityValue(
    profileOrFoodName,
    preparationState,
    explicitDensityGPerMl
  );
  if (density === null) return null;
  return Math.round(volumeMl * density * 10) / 10;
}

export function convertGramsToVolumeMl(
  grams: number,
  profileOrFoodName: FoodDensityProfile | string | null | undefined,
  preparationState?: FoodPreparationState | null,
  explicitDensityGPerMl?: number | null
): number | null {
  if (!Number.isFinite(grams) || grams <= 0) return null;
  const density = resolveEffectiveDensityValue(
    profileOrFoodName,
    preparationState,
    explicitDensityGPerMl
  );
  if (density === null) return null;
  return Math.round((grams / density) * 10) / 10;
}

export function sanitizeVisualCalibration(
  raw: unknown
): VisualCalibrationReference | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawKind = obj.kind;
  const kind: VisualCalibrationReference['kind'] =
    rawKind === 'plate' || rawKind === 'hand' || rawKind === 'card' || rawKind === 'none'
      ? rawKind
      : rawKind === 'calibration_object'
      ? 'card'
      : 'none';

  const platePreset: PlateSizePreset | undefined =
    obj.platePreset === 'pequeno' ||
    obj.platePreset === 'mediano' ||
    obj.platePreset === 'grande' ||
    obj.platePreset === 'personalizado'
      ? obj.platePreset
      : undefined;

  let plateDiameterCm: number | null = null;
  if (kind === 'plate') {
    const rawDiam = typeof obj.plateDiameterCm === 'number' ? obj.plateDiameterCm : Number(obj.plateDiameterCm);
    if (Number.isFinite(rawDiam) && rawDiam >= 12 && rawDiam <= 40) {
      plateDiameterCm = Math.round(rawDiam * 10) / 10;
    } else if (platePreset && platePreset !== 'personalizado') {
      plateDiameterCm = PLATE_DIAMETER_PRESETS_CM[platePreset];
    }
  }

  const rawHandPreset = obj.handPreset ?? obj.handSize;
  const handPreset: HandSizePreset | undefined =
    rawHandPreset === 'pequena' || rawHandPreset === 'mediana' || rawHandPreset === 'grande'
      ? rawHandPreset
      : undefined;
  let handSpanCm: number | null = null;
  if (kind === 'hand') {
    const rawSpan = typeof obj.handSpanCm === 'number' ? obj.handSpanCm : Number(obj.handSpanCm);
    if (Number.isFinite(rawSpan) && rawSpan >= 13 && rawSpan <= 25) {
      handSpanCm = Math.round(rawSpan * 10) / 10;
    } else if (handPreset) {
      handSpanCm = HAND_SPAN_PRESETS_CM[handPreset];
    }
  }

  const cardType: CalibrationCardType | undefined =
    obj.cardType === 'tarjeta_estandar' ||
    obj.cardType === 'moneda' ||
    obj.cardType === 'objeto_personalizado'
      ? obj.cardType
      : undefined;
  const objectLabel =
    typeof obj.objectLabel === 'string' && obj.objectLabel.trim()
      ? obj.objectLabel.trim().slice(0, 40)
      : undefined;
  let cardWidthCm: number | null = null;
  let cardHeightCm: number | null = null;
  if (kind === 'card') {
    const rawWidth = obj.cardWidthCm ?? obj.objectWidthCm;
    const rawHeight = obj.cardHeightCm ?? obj.objectHeightCm;
    if (cardType === 'tarjeta_estandar' && rawWidth === undefined && rawHeight === undefined) {
      cardWidthCm = STANDARD_CARD_DIMENSIONS_CM.widthCm;
      cardHeightCm = STANDARD_CARD_DIMENSIONS_CM.heightCm;
    } else {
      const rw = typeof rawWidth === 'number' ? rawWidth : Number(rawWidth);
      const rh = typeof rawHeight === 'number' ? rawHeight : Number(rawHeight);
      if (Number.isFinite(rw) && rw >= 1 && rw <= 40) cardWidthCm = Math.round(rw * 100) / 100;
      if (Number.isFinite(rh) && rh >= 1 && rh <= 40) cardHeightCm = Math.round(rh * 100) / 100;
    }
  }

  const samePlaneConfirmed = Boolean(obj.samePlaneConfirmed ?? obj.objectSamePlane);
  const formatVerified =
    kind === 'card'
      ? Boolean(
          cardWidthCm &&
            cardHeightCm &&
            cardWidthCm >= 1 &&
            cardHeightCm >= 1 &&
            obj.formatVerified !== false
        )
      : undefined;

  let imageQuality: ImageQualityAssessment | null = null;
  if (obj.imageQuality && typeof obj.imageQuality === 'object') {
    const iq = obj.imageQuality as Record<string, unknown>;
    imageQuality = {
      ok: Boolean(iq.ok),
      score: Math.max(0, Math.min(100, Math.round(Number(iq.score) || 0))),
      width: Math.max(0, Math.round(Number(iq.width) || 0)),
      height: Math.max(0, Math.round(Number(iq.height) || 0)),
      brightness:
        iq.brightness === 'oscura' || iq.brightness === 'sobreexpuesta' ? iq.brightness : 'correcta',
      sharpness:
        iq.sharpness === 'borrosa' || iq.sharpness === 'nitida' ? iq.sharpness : 'aceptable',
      warnings: Array.isArray(iq.warnings)
        ? iq.warnings.filter((w): w is string => typeof w === 'string').slice(0, 4)
        : [],
    };
  }

  const hasSecond = Boolean(obj.hasSecondAnglePhoto ?? obj.hasSecondaryPhoto);

  return {
    kind,
    ...(platePreset ? { platePreset } : {}),
    ...(plateDiameterCm !== null ? { plateDiameterCm } : {}),
    ...(handPreset ? { handPreset, handSize: handPreset } : {}),
    ...(handSpanCm !== null ? { handSpanCm } : {}),
    ...(cardType ? { cardType } : {}),
    ...(objectLabel ? { objectLabel } : {}),
    ...(cardWidthCm !== null ? { cardWidthCm, objectWidthCm: cardWidthCm } : {}),
    ...(cardHeightCm !== null ? { cardHeightCm, objectHeightCm: cardHeightCm } : {}),
    ...(kind === 'card'
      ? { samePlaneConfirmed, objectSamePlane: samePlaneConfirmed, formatVerified }
      : {}),
    hasSecondAnglePhoto: hasSecond,
    hasSecondaryPhoto: hasSecond,
    ...(imageQuality ? { imageQuality } : {}),
  };
}

export function isCalibrationScaleReliable(
  calibration?: VisualCalibrationReference | null
): boolean {
  if (!calibration || calibration.kind === 'none') return false;
  if (calibration.kind === 'plate') {
    return typeof calibration.plateDiameterCm === 'number' && calibration.plateDiameterCm >= 12 && calibration.plateDiameterCm <= 40;
  }
  if (calibration.kind === 'card' || calibration.kind === 'calibration_object') {
    const widthCm = calibration.cardWidthCm ?? calibration.objectWidthCm;
    const heightCm = calibration.cardHeightCm ?? calibration.objectHeightCm;
    const samePlane = Boolean(calibration.samePlaneConfirmed ?? calibration.objectSamePlane);
    return Boolean(
      samePlane &&
        calibration.formatVerified !== false &&
        typeof widthCm === 'number' &&
        widthCm >= 1 &&
        typeof heightCm === 'number' &&
        heightCm >= 1
    );
  }
  return false;
}

export function buildCalibrationCacheFingerprint(
  calibration?: VisualCalibrationReference | null
): string {
  if (!calibration) return '';
  const normKind = calibration.kind === 'calibration_object' ? 'card' : calibration.kind;
  const parts: string[] = [normKind];
  if (calibration.plateDiameterCm) parts.push(`pd${calibration.plateDiameterCm}`);
  if (calibration.handSpanCm) parts.push(`hs${calibration.handSpanCm}`);
  else if (calibration.handPreset || calibration.handSize) {
    parts.push(`hp${calibration.handPreset || calibration.handSize}`);
  }
  const w = calibration.cardWidthCm ?? calibration.objectWidthCm;
  const h = calibration.cardHeightCm ?? calibration.objectHeightCm;
  if (w && h) {
    const samePlane = Boolean(calibration.samePlaneConfirmed ?? calibration.objectSamePlane);
    parts.push(`cd${w}x${h}:${samePlane ? 1 : 0}`);
  }
  if (calibration.hasSecondAnglePhoto || calibration.hasSecondaryPhoto) parts.push('2img');
  return parts.join('_');
}

export function isMixedOrHomogeneousDish(foodName: string): boolean {
  const norm = normalizeText(foodName);
  return /\b(sopa|caldo|sancocho|guiso|guisado|estofado|batido|smoothie|licuado|merengada|cazuela|crema de|curry|pabellon|paella|arroz con|arroz chino|ceviche|ensalada mixta|bowl mixto|lasaña|lasana|pastel de|empanada rellena|arepa rellena|salsa casera)\b/.test(
    norm
  );
}

export interface PortionEstimationInput {
  foodName: string;
  searchQuery?: string;
  preparationState?: FoodPreparationState | null;
  category?: string;
  modelEstimatedGrams: number;
  modelVolumeMl?: number | null;
  estimatedAreaPct?: number | null;
  estimatedHeightCm?: number | null;
  isMixedDish?: boolean;
  occluded?: boolean;
  calibration?: VisualCalibrationReference | null;
  modelUncertaintyReason?: string | null;
}

export interface PortionEstimationOutput {
  estimatedGrams: number;
  volumeMl: number | null;
  unit: PortionUnit;
  estimationMethod: PortionEstimationMethod;
  plausibleRangeG: [number, number];
  scaleReliable: boolean;
  densityGPerMl: number | null;
  uncertaintyReason: string | null;
  geometryMode: CalibrationGeometryMode;
  hasTrue3DReconstruction: false;
  usesConfigurableReferencePreset: boolean;
  calibrationLimitationEs: string;
}

export function estimatePortionFromGeometryAndDensity(
  input: PortionEstimationInput
): PortionEstimationOutput {
  const safeModelGrams = Math.max(1, Math.min(2500, Math.round(input.modelEstimatedGrams || 100)));
  const densityProfile =
    resolveFoodDensityProfile(input.foodName, input.preparationState, input.category) ??
    (input.searchQuery
      ? resolveFoodDensityProfile(input.searchQuery, input.preparationState, input.category)
      : null);
  const calibration = input.calibration;
  const scaleReliable = isCalibrationScaleReliable(calibration);
  const hasSecondAngle = Boolean(calibration?.hasSecondAnglePhoto || calibration?.hasSecondaryPhoto);
  const mixed = Boolean(input.isMixedDish || isMixedOrHomogeneousDish(input.foodName));
  const occluded = Boolean(input.occluded);

  let estimatedGrams = safeModelGrams;
  let volumeMl: number | null =
    typeof input.modelVolumeMl === 'number' && Number.isFinite(input.modelVolumeMl) && input.modelVolumeMl > 0
      ? Math.round(input.modelVolumeMl)
      : null;
  let estimationMethod: PortionEstimationMethod = 'estimacion_visual_sin_escala';

  const gramsFromModelVolume =
    volumeMl !== null && densityProfile ? convertVolumeMlToGrams(volumeMl, densityProfile) : null;

  const areaPct =
    typeof input.estimatedAreaPct === 'number' &&
    Number.isFinite(input.estimatedAreaPct) &&
    input.estimatedAreaPct >= 2 &&
    input.estimatedAreaPct <= 100
      ? input.estimatedAreaPct
      : null;
  const heightCm =
    typeof input.estimatedHeightCm === 'number' &&
    Number.isFinite(input.estimatedHeightCm) &&
    input.estimatedHeightCm >= 0.2 &&
    input.estimatedHeightCm <= 18
      ? input.estimatedHeightCm
      : null;

  const isCardCalibration =
    calibration?.kind === 'card' || calibration?.kind === 'calibration_object';
  const samePlane = Boolean(calibration?.samePlaneConfirmed ?? calibration?.objectSamePlane);

  if (scaleReliable && calibration?.kind === 'plate' && calibration.plateDiameterCm && areaPct && densityProfile) {
    const innerRadiusCm = (calibration.plateDiameterCm * 0.82) / 2;
    const plateAreaCm2 = Math.PI * innerRadiusCm * innerRadiusCm;
    const foodAreaCm2 = plateAreaCm2 * (areaPct / 100);
    const effectiveHeightCm = heightCm ?? densityProfile.typicalHeightCm;
    const geometricVolumeMl = Math.max(5, Math.round(foodAreaCm2 * effectiveHeightCm * 0.72));
    const geometricGrams = convertVolumeMlToGrams(geometricVolumeMl, densityProfile);

    if (geometricGrams && geometricGrams >= 5 && geometricGrams <= 2500) {
      const weightGeo = hasSecondAngle && heightCm ? 0.65 : 0.45;
      estimatedGrams = Math.max(
        1,
        Math.round(geometricGrams * weightGeo + safeModelGrams * (1 - weightGeo))
      );
      volumeMl = densityProfile.supportsVolumeMl
        ? Math.round(estimatedGrams / densityProfile.densityGPerMl)
        : null;
      estimationMethod =
        hasSecondAngle && heightCm
          ? 'profundidad_doble_foto_densidad'
          : 'escala_calibrada_geometria_densidad';
    } else {
      estimationMethod = 'escala_calibrada_area';
    }
  } else if (scaleReliable && isCardCalibration) {
    if (gramsFromModelVolume && densityProfile) {
      estimatedGrams = Math.max(1, Math.round(gramsFromModelVolume * 0.6 + safeModelGrams * 0.4));
      estimationMethod = hasSecondAngle
        ? 'profundidad_doble_foto_densidad'
        : 'escala_calibrada_geometria_densidad';
    } else {
      estimationMethod = 'escala_calibrada_area';
      if (densityProfile?.supportsVolumeMl && volumeMl === null) {
        volumeMl = Math.round(estimatedGrams / densityProfile.densityGPerMl);
      }
    }
  } else if (calibration?.kind === 'hand' && (calibration.handSpanCm || calibration.handPreset || calibration.handSize)) {
    estimationMethod = 'referencia_mano_aproximada';
    if (gramsFromModelVolume && densityProfile?.isLiquidOrPourable) {
      estimatedGrams = Math.max(1, Math.round(gramsFromModelVolume));
    } else if (densityProfile?.supportsVolumeMl && volumeMl === null) {
      volumeMl = Math.round(estimatedGrams / densityProfile.densityGPerMl);
    }
  } else if (gramsFromModelVolume && densityProfile?.isLiquidOrPourable) {
    estimatedGrams = Math.max(1, Math.round(gramsFromModelVolume));
    estimationMethod = hasSecondAngle
      ? 'profundidad_doble_foto_densidad'
      : 'tabla_porciones_auxiliar';
  } else {
    estimationMethod = 'estimacion_visual_sin_escala';
    if (densityProfile?.supportsVolumeMl && volumeMl === null) {
      volumeMl = Math.round(estimatedGrams / densityProfile.densityGPerMl);
    }
  }

  let uncertaintyMargin = scaleReliable ? (hasSecondAngle ? 0.14 : 0.2) : 0.32;
  if (calibration?.kind === 'hand') uncertaintyMargin = Math.max(uncertaintyMargin, 0.25);
  if (mixed) uncertaintyMargin += 0.08;
  if (occluded) uncertaintyMargin += 0.08;
  if (calibration?.imageQuality && !calibration.imageQuality.ok) uncertaintyMargin += 0.08;
  uncertaintyMargin = Math.min(0.5, uncertaintyMargin);

  const minG = Math.max(1, Math.round(estimatedGrams * (1 - uncertaintyMargin)));
  const maxG = Math.max(minG + 1, Math.round(estimatedGrams * (1 + uncertaintyMargin)));

  const uncertaintyReasons: string[] = [];
  if (input.modelUncertaintyReason?.trim()) {
    uncertaintyReasons.push(input.modelUncertaintyReason.trim());
  }
  if (!scaleReliable) {
    if (isCardCalibration && !samePlane) {
      uncertaintyReasons.push('La tarjeta/objeto de calibración no confirmó estar en el mismo plano que la comida.');
    } else if (calibration?.kind === 'hand') {
      uncertaintyReasons.push('La mano es una referencia secundaria aproximada; para mayor precisión indica el diámetro del plato o usa báscula.');
    } else {
      uncertaintyReasons.push('Sin escala física fiable: indica el tamaño del plato, usa una tarjeta de referencia o pesa la porción.');
    }
  }
  if (!hasSecondAngle && !densityProfile?.isLiquidOrPourable) {
    uncertaintyReasons.push('Una sola toma limita estimar la profundidad/altura real; una segunda foto lateral o a 45° mejora el volumen.');
  }
  if (mixed) {
    uncertaintyReasons.push('Plato mezclado/guiso/batido: pueden existir ingredientes ocultos no visibles; revisa o añade componentes.');
  }
  if (occluded) {
    uncertaintyReasons.push('Parte del alimento está parcialmente oculta o superpuesta en la imagen.');
  }
  if (calibration?.imageQuality && !calibration.imageQuality.ok) {
    uncertaintyReasons.push(
      calibration.imageQuality.warnings[0] || 'Calidad de imagen limitada (luz o nitidez).'
    );
  }

  const unit: PortionUnit =
    densityProfile?.isLiquidOrPourable && volumeMl !== null ? 'ml' : 'g';

  const geometryMode: CalibrationGeometryMode =
    calibration?.kind === 'plate'
      ? 'heuristic_2d_plate_reference'
      : isCardCalibration
      ? 'heuristic_2d_card_reference'
      : calibration?.kind === 'hand'
      ? 'heuristic_2d_hand_reference'
      : 'heuristic_2d_unscaled';

  const usesConfigurableReferencePreset = Boolean(
    (calibration?.kind === 'plate' && calibration.platePreset !== 'personalizado') ||
      calibration?.kind === 'hand'
  );

  const calibrationLimitationEs =
    geometryMode === 'heuristic_2d_plate_reference'
      ? hasSecondAngle
        ? 'Estimación heurística 2D con referencia configurable de plato y segunda vista; mejora la aproximación de altura pero no realiza reconstrucción volumétrica 3D real.'
        : 'Estimación heurística 2D usando diámetro de plato configurable (20/26/30 cm o personalizado), no medición física 3D; confirma el peso con báscula si necesitas precisión estricta.'
      : geometryMode === 'heuristic_2d_card_reference'
      ? 'Estimación heurística 2D escalada mediante objeto de referencia plano; no constituye reconstrucción volumétrica 3D ni sustituye una báscula.'
      : geometryMode === 'heuristic_2d_hand_reference'
      ? 'Referencia secundaria basada en envergadura de mano configurable; ofrece una aproximación orientativa con mayor margen de error.'
      : 'Estimación visual 2D sin escala física calibrada ni reconstrucción 3D; ajusta los gramos manualmente o pesa la porción.';

  return {
    estimatedGrams,
    volumeMl: densityProfile?.supportsVolumeMl ? volumeMl : null,
    unit,
    estimationMethod,
    plausibleRangeG: [minG, maxG],
    scaleReliable,
    densityGPerMl: densityProfile ? densityProfile.densityGPerMl : null,
    uncertaintyReason: uncertaintyReasons.length > 0 ? uncertaintyReasons[0] : null,
    geometryMode,
    hasTrue3DReconstruction: false,
    usesConfigurableReferencePreset,
    calibrationLimitationEs,
  };
}

export interface TechnicalConfidenceInput {
  modelConfidence?: 'alta' | 'media' | 'baja';
  calibration?: VisualCalibrationReference | null;
  hasVerifiedDbMatch?: boolean;
  hasVerifiedMatch?: boolean;
  preparationMatched?: boolean;
  preparationAligned?: boolean;
  preparationAmbiguous?: boolean;
  isMixedDish?: boolean;
  occluded?: boolean;
  densityAvailable?: boolean;
  hasFoodSpecificDensity?: boolean;
  imageQualityOk?: boolean;
  valueOrigin?: FoodValueOrigin;
}

export interface TechnicalConfidenceResult {
  level: 'alta' | 'media' | 'baja';
  confidence: 'alta' | 'media' | 'baja';
  score: number;
  missingCriteria: string[];
  explanation: string;
  uncertaintySummary: string;
}

export function evaluateTechnicalConfidence(
  input: TechnicalConfidenceInput
): TechnicalConfidenceResult {
  const verifiedMatch = Boolean(input.hasVerifiedDbMatch ?? input.hasVerifiedMatch);
  const prepMatched =
    input.preparationMatched !== undefined
      ? input.preparationMatched
      : input.preparationAligned;
  const densityAvailable = Boolean(input.densityAvailable ?? input.hasFoodSpecificDensity);

  if (input.valueOrigin === 'medido' && verifiedMatch) {
    const explanation = 'Peso medido en báscula con referencia nutricional verificada.';
    return {
      level: 'alta',
      confidence: 'alta',
      score: 96,
      missingCriteria: [],
      explanation,
      uncertaintySummary: explanation,
    };
  }

  let score = 50;
  const missingCriteria: string[] = [];
  const scaleReliable = isCalibrationScaleReliable(input.calibration);
  const hasSecondAngle = Boolean(
    input.calibration?.hasSecondAnglePhoto || input.calibration?.hasSecondaryPhoto
  );
  const iq = input.calibration?.imageQuality;
  const imageOk =
    input.imageQualityOk === false
      ? false
      : iq
      ? iq.ok
      : true;

  if (scaleReliable) {
    score += 20;
  } else if (input.calibration?.kind === 'hand') {
    score += 6;
    missingCriteria.push('escala calibrada (la mano es referencia secundaria)');
  } else {
    score -= 18;
    missingCriteria.push('escala física fiable (tamaño de plato o tarjeta en el mismo plano)');
  }

  if (hasSecondAngle) {
    score += 10;
  } else {
    missingCriteria.push('segunda foto a 45°/lateral para profundidad');
  }

  if (!imageOk) {
    score -= 18;
    missingCriteria.push('mejor iluminación o nitidez de la foto');
  } else if (iq && iq.score >= 70) {
    score += 8;
  }

  if (verifiedMatch) {
    score += 14;
  } else {
    score -= 22;
    missingCriteria.push('coincidencia verificada en base nutricional');
  }

  if (prepMatched === false) {
    score -= 14;
    missingCriteria.push('confirmar estado de preparación (crudo vs. cocido)');
  } else if (input.preparationAmbiguous) {
    score -= 8;
    missingCriteria.push('confirmar método de cocción o si es casero/comercial');
  }

  if (densityAvailable) {
    score += 4;
  }
  if (input.isMixedDish) {
    score -= 16;
    missingCriteria.push('ingredientes internos en plato mezclado/guiso/batido');
  }
  if (input.occluded) {
    score -= 15;
    missingCriteria.push('visibilidad completa sin oclusiones');
  }

  if (input.modelConfidence === 'baja') {
    score = Math.min(score, 44);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let level: 'alta' | 'media' | 'baja';
  if (
    score >= 75 &&
    scaleReliable &&
    verifiedMatch &&
    !input.isMixedDish &&
    !input.occluded &&
    prepMatched !== false &&
    imageOk
  ) {
    level = 'alta';
  } else if (score >= 45 && verifiedMatch && !input.occluded) {
    level = 'media';
  } else {
    level = 'baja';
  }

  const explanation =
    level === 'alta'
      ? 'Escala calibrada y coincidencia nutricional verificada.'
      : missingCriteria.length > 0
      ? `Falta: ${missingCriteria.slice(0, 2).join(' y ')}.`
      : 'Estimación orientativa; ajusta gramos o confirma la preparación.';

  return {
    level,
    confidence: level,
    score,
    missingCriteria,
    explanation,
    uncertaintySummary: explanation,
  };
}

export interface DeterministicRawNutrition {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  saturatedFatG: number | null;
  fiberG: number | null;
  sodiumMg: number;
  sugarsG: number;
  micronutrients?: MicronutrientProfile;
}

export function computeRawItemNutrition(
  per100g: Per100gNutrition,
  grams: number
): DeterministicRawNutrition {
  const safeGrams = Number.isFinite(grams) && grams > 0 ? Math.min(5000, grams) : 0;
  const factor = safeGrams / 100;
  const m = per100g.micronutrients;
  const micronutrients: MicronutrientProfile | undefined = m
    ? {
        ironMg: m.ironMg === null || m.ironMg === undefined ? null : m.ironMg * factor,
        calciumMg: m.calciumMg === null || m.calciumMg === undefined ? null : m.calciumMg * factor,
        potassiumMg:
          m.potassiumMg === null || m.potassiumMg === undefined ? null : m.potassiumMg * factor,
        vitaminDMcg:
          m.vitaminDMcg === null || m.vitaminDMcg === undefined ? null : m.vitaminDMcg * factor,
        vitaminCMg:
          m.vitaminCMg === null || m.vitaminCMg === undefined ? null : m.vitaminCMg * factor,
      }
    : undefined;

  return {
    caloriesKcal: Math.max(0, (Number(per100g.caloriesKcal) || 0) * factor),
    proteinG: Math.max(0, (Number(per100g.proteinG) || 0) * factor),
    carbsG: Math.max(0, (Number(per100g.carbsG) || 0) * factor),
    fatG: Math.max(0, (Number(per100g.fatG) || 0) * factor),
    saturatedFatG:
      per100g.saturatedFatG === null || per100g.saturatedFatG === undefined
        ? null
        : Math.max(0, Number(per100g.saturatedFatG) * factor),
    fiberG:
      per100g.fiberG === null || per100g.fiberG === undefined
        ? null
        : Math.max(0, Number(per100g.fiberG) * factor),
    sodiumMg: Math.max(0, (Number(per100g.sodiumMg) || 0) * factor),
    sugarsG: Math.max(0, (Number(per100g.sugarsG) || 0) * factor),
    ...(micronutrients ? { micronutrients } : {}),
  };
}

function roundAtOutput(val: number, decimals: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

export function roundDeterministicNutritionForDisplay(
  raw: DeterministicRawNutrition
): Per100gNutrition {
  const m = raw.micronutrients;
  const roundedMicros: MicronutrientProfile | undefined = m
    ? {
        ironMg: m.ironMg === null ? null : roundAtOutput(m.ironMg, 2),
        calciumMg: m.calciumMg === null ? null : roundAtOutput(m.calciumMg, 1),
        potassiumMg: m.potassiumMg === null ? null : roundAtOutput(m.potassiumMg, 0),
        vitaminDMcg: m.vitaminDMcg === null ? null : roundAtOutput(m.vitaminDMcg, 2),
        vitaminCMg: m.vitaminCMg === null ? null : roundAtOutput(m.vitaminCMg, 1),
      }
    : undefined;
  const hasAnyMicro =
    roundedMicros && Object.values(roundedMicros).some((v) => v !== null);

  return {
    caloriesKcal: roundAtOutput(raw.caloriesKcal, 0),
    proteinG: roundAtOutput(raw.proteinG, 1),
    carbsG: roundAtOutput(raw.carbsG, 1),
    fatG: roundAtOutput(raw.fatG, 1),
    ...(raw.saturatedFatG !== null
      ? { saturatedFatG: roundAtOutput(raw.saturatedFatG, 1) }
      : { saturatedFatG: null }),
    fiberG: raw.fiberG === null ? null : roundAtOutput(raw.fiberG, 1),
    sodiumMg: roundAtOutput(raw.sodiumMg, 0),
    sugarsG: roundAtOutput(raw.sugarsG, 1),
    ...(hasAnyMicro && roundedMicros ? { micronutrients: roundedMicros } : {}),
  };
}

export interface DeterministicMealTotalsResult {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  saturatedFatG: number | null;
  fiberG: number;
  unavailableFiberCount: number;
  hasUnavailableFiber: boolean;
  hasUnavailableSaturatedFat: boolean;
  sodiumMg: number;
  sugarsG: number;
  micronutrients: MicronutrientProfile;
}

export interface DeterministicMealItemInput {
  grams?: number;
  per100gReference?: Per100gNutrition | null;
  caloriesKcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  saturatedFatG?: number | null;
  fiberG?: number | null;
  sodiumMg?: number;
  sugarsG?: number;
  micronutrients?: MicronutrientProfile;
  fallbackValues?: {
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    saturatedFatG?: number | null;
    fiberG: number | null;
    sodiumMg: number;
    sugarsG: number;
    micronutrients?: MicronutrientProfile;
  };
}

export function sumDeterministicMealNutrition(
  items: ReadonlyArray<DeterministicMealItemInput>
): DeterministicMealTotalsResult {
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let saturatedFat = 0;
  let hasAnySaturatedFat = false;
  let hasUnavailableSaturatedFat = false;
  let fiber = 0;
  let unavailableFiberCount = 0;
  let sodium = 0;
  let sugars = 0;

  let iron = 0;
  let hasIron = false;
  let calcium = 0;
  let hasCalcium = false;
  let potassium = 0;
  let hasPotassium = false;
  let vitD = 0;
  let hasVitD = false;
  let vitC = 0;
  let hasVitC = false;

  for (const item of items) {
    const fb = item.fallbackValues;
    const fbSaturated = fb ? fb.saturatedFatG : item.saturatedFatG;
    const fbFiber = fb ? fb.fiberG : item.fiberG;
    const raw: DeterministicRawNutrition =
      item.per100gReference && typeof item.grams === 'number' && item.grams > 0
        ? computeRawItemNutrition(item.per100gReference, item.grams)
        : {
            caloriesKcal: Math.max(0, Number(fb ? fb.caloriesKcal : item.caloriesKcal) || 0),
            proteinG: Math.max(0, Number(fb ? fb.proteinG : item.proteinG) || 0),
            carbsG: Math.max(0, Number(fb ? fb.carbsG : item.carbsG) || 0),
            fatG: Math.max(0, Number(fb ? fb.fatG : item.fatG) || 0),
            saturatedFatG:
              fbSaturated === null || fbSaturated === undefined
                ? null
                : Math.max(0, Number(fbSaturated)),
            fiberG:
              fbFiber === null || fbFiber === undefined
                ? null
                : Math.max(0, Number(fbFiber)),
            sodiumMg: Math.max(0, Number(fb ? fb.sodiumMg : item.sodiumMg) || 0),
            sugarsG: Math.max(0, Number(fb ? fb.sugarsG : item.sugarsG) || 0),
            micronutrients: fb ? fb.micronutrients : item.micronutrients,
          };

    calories += raw.caloriesKcal;
    protein += raw.proteinG;
    carbs += raw.carbsG;
    fat += raw.fatG;

    if (raw.saturatedFatG === null) {
      hasUnavailableSaturatedFat = true;
    } else {
      hasAnySaturatedFat = true;
      saturatedFat += raw.saturatedFatG;
    }

    if (raw.fiberG === null) {
      unavailableFiberCount += 1;
    } else {
      fiber += raw.fiberG;
    }

    sodium += raw.sodiumMg;
    sugars += raw.sugarsG;

    const m = raw.micronutrients;
    if (m) {
      if (m.ironMg !== null && m.ironMg !== undefined) {
        hasIron = true;
        iron += m.ironMg;
      }
      if (m.calciumMg !== null && m.calciumMg !== undefined) {
        hasCalcium = true;
        calcium += m.calciumMg;
      }
      if (m.potassiumMg !== null && m.potassiumMg !== undefined) {
        hasPotassium = true;
        potassium += m.potassiumMg;
      }
      if (m.vitaminDMcg !== null && m.vitaminDMcg !== undefined) {
        hasVitD = true;
        vitD += m.vitaminDMcg;
      }
      if (m.vitaminCMg !== null && m.vitaminCMg !== undefined) {
        hasVitC = true;
        vitC += m.vitaminCMg;
      }
    }
  }

  return {
    caloriesKcal: roundAtOutput(calories, 0),
    proteinG: roundAtOutput(protein, 1),
    carbsG: roundAtOutput(carbs, 1),
    fatG: roundAtOutput(fat, 1),
    saturatedFatG: hasAnySaturatedFat ? roundAtOutput(saturatedFat, 1) : null,
    fiberG: roundAtOutput(fiber, 1),
    unavailableFiberCount,
    hasUnavailableFiber: unavailableFiberCount > 0,
    hasUnavailableSaturatedFat,
    sodiumMg: roundAtOutput(sodium, 0),
    sugarsG: roundAtOutput(sugars, 1),
    micronutrients: {
      ironMg: hasIron ? roundAtOutput(iron, 2) : null,
      calciumMg: hasCalcium ? roundAtOutput(calcium, 1) : null,
      potassiumMg: hasPotassium ? roundAtOutput(potassium, 0) : null,
      vitaminDMcg: hasVitD ? roundAtOutput(vitD, 2) : null,
      vitaminCMg: hasVitC ? roundAtOutput(vitC, 1) : null,
    },
  };
}

export type PortionValidationResult =
  | { valid: true; value: number; numericValue: number }
  | { valid: false; value: null; numericValue: null; error: string };

export function validatePortionInput(
  rawValue: string | number,
  unit: PortionUnit
): PortionValidationResult {
  const str = typeof rawValue === 'number' ? String(rawValue) : String(rawValue ?? '').trim();
  if (!str) {
    return { valid: false, value: null, numericValue: null, error: 'Ingresa una cantidad mayor a 0.' };
  }
  const normalized = str.replace(',', '.');
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return { valid: false, value: null, numericValue: null, error: 'Cantidad inválida; usa solo números.' };
  }
  if (num <= 0) {
    return { valid: false, value: null, numericValue: null, error: 'La cantidad debe ser mayor a 0.' };
  }
  if (unit === 'g' && num > 5000) {
    return { valid: false, value: null, numericValue: null, error: 'Máximo permitido: 5000 g por alimento.' };
  }
  if (unit === 'ml' && num > 5000) {
    return { valid: false, value: null, numericValue: null, error: 'Máximo permitido: 5000 ml por alimento.' };
  }
  if (unit === 'unidad' && num > 50) {
    return { valid: false, value: null, numericValue: null, error: 'Máximo permitido: 50 unidades por alimento.' };
  }
  const rounded = Math.round(num * 100) / 100;
  return { valid: true, value: rounded, numericValue: rounded };
}
