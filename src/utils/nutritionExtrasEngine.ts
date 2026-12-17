import type { BiologicalSex, FoodNutritionItem } from '../types';
import { roundNutritionValue, type MicronutrientProfile } from '../../shared/nutritionShared';

// ---------- 1. Key Micronutrients Summary (USDA / Label data; never invent missing data) ----------

export type KeyMicronutrientKey =
  | 'ironMg'
  | 'calciumMg'
  | 'potassiumMg'
  | 'vitaminDMcg'
  | 'vitaminCMg';

export interface DailyMicronutrientItem {
  key: KeyMicronutrientKey;
  label: string;
  unit: string;
  total: number | null;
  hasData: boolean;
  orientativeTarget: number;
  pct: number | null;
  displayValue: string;
  targetLabel: string;
}

export interface DailyMicronutrientsSummary {
  items: DailyMicronutrientItem[];
  itemsWithAnyMicroData: number;
  totalFoodItemsCount: number;
  disclaimer: string;
}

export const MICRONUTRIENTS_DISCLAIMER =
  'Metas diarias orientativas basadas en referencias generales para adultos; los valores provienen de USDA FoodData Central o etiquetas escaneadas cuando están disponibles.';

export function getOrientativeMicronutrientTargets(
  sex?: BiologicalSex
): Record<KeyMicronutrientKey, number> {
  return {
    ironMg: sex === 'female' ? 18 : sex === 'male' ? 8 : 12,
    calciumMg: 1000,
    potassiumMg: sex === 'male' ? 3400 : sex === 'female' ? 2600 : 3000,
    vitaminDMcg: 15,
    vitaminCMg: sex === 'male' ? 90 : sex === 'female' ? 75 : 85,
  };
}

const MICRONUTRIENT_META: ReadonlyArray<{
  key: KeyMicronutrientKey;
  label: string;
  unit: string;
  decimals: number;
}> = [
  { key: 'ironMg', label: 'Hierro', unit: 'mg', decimals: 1 },
  { key: 'calciumMg', label: 'Calcio', unit: 'mg', decimals: 0 },
  { key: 'potassiumMg', label: 'Potasio', unit: 'mg', decimals: 0 },
  { key: 'vitaminDMcg', label: 'Vitamina D', unit: 'µg', decimals: 1 },
  { key: 'vitaminCMg', label: 'Vitamina C', unit: 'mg', decimals: 1 },
];

export function computeDailyMicronutrientsSummary(
  foodItems: readonly FoodNutritionItem[],
  sex?: BiologicalSex
): DailyMicronutrientsSummary {
  const targets = getOrientativeMicronutrientTargets(sex);

  const sums: Record<KeyMicronutrientKey, number> = {
    ironMg: 0,
    calciumMg: 0,
    potassiumMg: 0,
    vitaminDMcg: 0,
    vitaminCMg: 0,
  };
  const counts: Record<KeyMicronutrientKey, number> = {
    ironMg: 0,
    calciumMg: 0,
    potassiumMg: 0,
    vitaminDMcg: 0,
    vitaminCMg: 0,
  };

  let itemsWithAnyMicroData = 0;

  for (const food of foodItems) {
    const m: MicronutrientProfile | undefined = food.micronutrients;
    if (!m) continue;
    let foundOnItem = false;
    for (const meta of MICRONUTRIENT_META) {
      const val = m[meta.key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        sums[meta.key] += Math.max(0, val);
        counts[meta.key] += 1;
        foundOnItem = true;
      }
    }
    if (foundOnItem) itemsWithAnyMicroData += 1;
  }

  const items: DailyMicronutrientItem[] = MICRONUTRIENT_META.map((meta) => {
    const hasData = counts[meta.key] > 0;
    const target = targets[meta.key];
    const total = hasData ? roundNutritionValue(sums[meta.key], meta.decimals) : null;
    const pct =
      total === null ? null : Math.min(100, Math.round((total / Math.max(1, target)) * 100));

    return {
      key: meta.key,
      label: meta.label,
      unit: meta.unit,
      total,
      hasData,
      orientativeTarget: target,
      pct,
      displayValue: total === null ? 'Dato no disponible' : `${total} ${meta.unit}`,
      targetLabel: `Meta orientativa: ${target} ${meta.unit}`,
    };
  });

  return {
    items,
    itemsWithAnyMicroData,
    totalFoodItemsCount: foodItems.length,
    disclaimer: MICRONUTRIENTS_DISCLAIMER,
  };
}

// ---------- 2. Optional Supplements Log (Creatine, Protein Powder) ----------

export type BuiltInSupplementId = 'creatina' | 'proteina_polvo';

export interface SupplementItemState {
  id: string;
  name: string;
  enabled: boolean;
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM
  takenDates: string[];
}

export interface SupplementsTrackerState {
  items: SupplementItemState[];
}

export const SUPPLEMENTS_DISCLAIMER =
  'Registro opcional de hábitos personales; no recomienda ni prescribe dosis médicas. Consulta a un profesional de la salud ante cualquier duda.';

export const DEFAULT_SUPPLEMENTS_STATE: SupplementsTrackerState = {
  items: [
    {
      id: 'creatina',
      name: 'Creatina',
      enabled: false,
      reminderEnabled: true,
      reminderTime: '09:00',
      takenDates: [],
    },
    {
      id: 'proteina_polvo',
      name: 'Proteína en polvo',
      enabled: false,
      reminderEnabled: true,
      reminderTime: '18:30',
      takenDates: [],
    },
  ],
};

function getSupplementsStorageKey(userId: string): string {
  return `alba_supplements_v1_${userId || 'local'}`;
}

export function readSupplementsState(userId: string): SupplementsTrackerState {
  if (typeof window === 'undefined') return DEFAULT_SUPPLEMENTS_STATE;
  try {
    const raw = window.localStorage.getItem(getSupplementsStorageKey(userId));
    if (!raw) return DEFAULT_SUPPLEMENTS_STATE;
    const parsed = JSON.parse(raw) as Partial<SupplementsTrackerState>;
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
      return DEFAULT_SUPPLEMENTS_STATE;
    }
    return {
      items: parsed.items.map((item) => ({
        id: String(item.id || ''),
        name: String(item.name || 'Suplemento').slice(0, 60),
        enabled: Boolean(item.enabled),
        reminderEnabled: Boolean(item.reminderEnabled),
        reminderTime:
          typeof item.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(item.reminderTime)
            ? item.reminderTime
            : '09:00',
        takenDates: Array.isArray(item.takenDates)
          ? item.takenDates.filter((d): d is string => typeof d === 'string').slice(-60)
          : [],
      })),
    };
  } catch {
    return DEFAULT_SUPPLEMENTS_STATE;
  }
}

export function saveSupplementsState(
  userId: string,
  state: SupplementsTrackerState
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getSupplementsStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleSupplementEnabled(
  state: SupplementsTrackerState,
  supplementId: string
): SupplementsTrackerState {
  return {
    items: state.items.map((item) =>
      item.id === supplementId ? { ...item, enabled: !item.enabled } : item
    ),
  };
}

export function toggleSupplementTakenOnDate(
  state: SupplementsTrackerState,
  supplementId: string,
  dateKey: string
): SupplementsTrackerState {
  return {
    items: state.items.map((item) => {
      if (item.id !== supplementId) return item;
      const already = item.takenDates.includes(dateKey);
      const nextDates = already
        ? item.takenDates.filter((d) => d !== dateKey)
        : [...item.takenDates, dateKey].slice(-60);
      return { ...item, takenDates: nextDates };
    }),
  };
}

export function updateSupplementReminder(
  state: SupplementsTrackerState,
  supplementId: string,
  updates: { reminderEnabled?: boolean; reminderTime?: string }
): SupplementsTrackerState {
  return {
    items: state.items.map((item) => {
      if (item.id !== supplementId) return item;
      return {
        ...item,
        ...(typeof updates.reminderEnabled === 'boolean'
          ? { reminderEnabled: updates.reminderEnabled }
          : {}),
        ...(updates.reminderTime && /^\d{2}:\d{2}$/.test(updates.reminderTime)
          ? { reminderTime: updates.reminderTime }
          : {}),
      };
    }),
  };
}

export function isSupplementReminderDue(
  item: SupplementItemState,
  todayKey: string,
  now: Date = new Date()
): boolean {
  if (!item.enabled || !item.reminderEnabled) return false;
  if (item.takenDates.includes(todayKey)) return false;
  const [hStr, mStr] = item.reminderTime.split(':');
  const remMinutes = Number(hStr) * 60 + Number(mStr);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return Number.isFinite(remMinutes) && nowMinutes >= remMinutes;
}

// ---------- 3. Optional Intermittent Fasting Timer (OFF by default) ----------

export type FastingProtocolId = '12:12' | '14:10' | '16:8';

export const FASTING_PROTOCOL_HOURS: Record<FastingProtocolId, number> = {
  '12:12': 12,
  '14:10': 14,
  '16:8': 16,
};

export interface IntermittentFastingState {
  /** Desactivado por defecto según requisito de seguridad. */
  enabled: boolean;
  protocol: FastingProtocolId;
  activeFastStartedAtMs: number | null;
  completedFastsCount: number;
}

export const FASTING_HEALTH_DISCLAIMER =
  'Herramienta opcional desactivada por defecto. Consulta a un profesional de la salud antes de practicar ayuno intermitente si tienes alguna condición médica, diabetes, embarazo, lactancia, antecedentes de trastornos alimentarios o tomas medicación.';

export const DEFAULT_FASTING_STATE: IntermittentFastingState = {
  enabled: false,
  protocol: '16:8',
  activeFastStartedAtMs: null,
  completedFastsCount: 0,
};

function getFastingStorageKey(userId: string): string {
  return `alba_intermittent_fasting_v1_${userId || 'local'}`;
}

export function readFastingState(userId: string): IntermittentFastingState {
  if (typeof window === 'undefined') return DEFAULT_FASTING_STATE;
  try {
    const raw = window.localStorage.getItem(getFastingStorageKey(userId));
    if (!raw) return DEFAULT_FASTING_STATE;
    const parsed = JSON.parse(raw) as Partial<IntermittentFastingState>;
    const protocol: FastingProtocolId =
      parsed.protocol === '12:12' || parsed.protocol === '14:10' || parsed.protocol === '16:8'
        ? parsed.protocol
        : '16:8';
    return {
      enabled: Boolean(parsed.enabled),
      protocol,
      activeFastStartedAtMs:
        typeof parsed.activeFastStartedAtMs === 'number' &&
        Number.isFinite(parsed.activeFastStartedAtMs)
          ? parsed.activeFastStartedAtMs
          : null,
      completedFastsCount: Math.max(0, Math.round(Number(parsed.completedFastsCount) || 0)),
    };
  } catch {
    return DEFAULT_FASTING_STATE;
  }
}

export function saveFastingState(
  userId: string,
  state: IntermittentFastingState
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getFastingStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatDurationHhMm(ms: number): string {
  const safeSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export interface FastingTimerSnapshot {
  isRunning: boolean;
  targetHours: number;
  elapsedMs: number;
  remainingMs: number;
  progressPct: number;
  isGoalReached: boolean;
  elapsedLabel: string;
  remainingLabel: string;
}

export function computeFastingTimerSnapshot(
  state: IntermittentFastingState,
  nowMs: number = Date.now()
): FastingTimerSnapshot {
  const targetHours = FASTING_PROTOCOL_HOURS[state.protocol];
  const targetMs = targetHours * 3600 * 1000;

  if (!state.enabled || state.activeFastStartedAtMs === null) {
    return {
      isRunning: false,
      targetHours,
      elapsedMs: 0,
      remainingMs: targetMs,
      progressPct: 0,
      isGoalReached: false,
      elapsedLabel: '0h 00m',
      remainingLabel: `${targetHours}h 00m`,
    };
  }

  const elapsedMs = Math.max(0, nowMs - state.activeFastStartedAtMs);
  const remainingMs = Math.max(0, targetMs - elapsedMs);
  const progressPct = Math.min(100, Math.round((elapsedMs / Math.max(1, targetMs)) * 100));

  return {
    isRunning: true,
    targetHours,
    elapsedMs,
    remainingMs,
    progressPct,
    isGoalReached: elapsedMs >= targetMs,
    elapsedLabel: formatDurationHhMm(elapsedMs),
    remainingLabel: formatDurationHhMm(remainingMs),
  };
}
