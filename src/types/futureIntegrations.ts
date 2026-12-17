/**
 * Contratos preparados para futuras integraciones en Alba Fitness.
 * Ninguno de estos contratos genera lecturas de sensores ni datos ficticios:
 * mientras el usuario no conecte un dispositivo o importe un archivo real,
 * las vistas muestran estados vacíos honestos con acciones claras.
 */

export type WearableProviderId =
  | 'apple_health'
  | 'google_health_connect'
  | 'garmin'
  | 'oura'
  | 'whoop';

export interface WearableProviderDescriptor {
  id: WearableProviderId;
  name: string;
  category: 'reloj' | 'anillo' | 'plataforma';
  supportedMetrics: Array<'sueño' | 'frecuencia_cardiaca' | 'hrv' | 'pasos'>;
  connectionStatus: 'not_connected' | 'planned';
}

export interface WearableRecoverySample {
  provider: WearableProviderId;
  dateKey: string;
  restingHeartRateBpm?: number;
  hrvMs?: number;
  sleepMinutes?: number;
  steps?: number;
  syncedAtIso: string;
}

export type ExternalHistorySource = 'strong_csv' | 'hevy_csv';

export interface ExternalWorkoutImportRow {
  dateKey: string;
  workoutName: string;
  exerciseName: string;
  setOrder: number;
  weightKg: number;
  reps: number;
  rpe?: number;
  source: ExternalHistorySource;
}

export interface ExternalHistoryImportPreview {
  source: ExternalHistorySource | 'unknown';
  detectedHeaders: string[];
  parsedRowsCount: number;
  uniqueSessionsCount: number;
  uniqueExercisesCount: number;
  sampleRows: ExternalWorkoutImportRow[];
  warnings: string[];
}

export type KeyMicronutrientId =
  | 'sodium_mg'
  | 'iron_mg'
  | 'vitamin_d_mcg'
  | 'calcium_mg'
  | 'magnesium_mg'
  | 'potassium_mg'
  | 'omega3_g';

export interface MicronutrientSummaryItem {
  id: KeyMicronutrientId;
  label: string;
  unit: 'mg' | 'mcg' | 'g';
  /** Valor real registrado hoy, o null si no existe medición real en los registros. */
  loggedValue: number | null;
  referenceNote: string;
  status: 'measured' | 'untracked';
}

export const FUTURE_WEARABLE_PROVIDERS: ReadonlyArray<WearableProviderDescriptor> = [
  {
    id: 'apple_health',
    name: 'Apple Health',
    category: 'plataforma',
    supportedMetrics: ['sueño', 'frecuencia_cardiaca', 'hrv', 'pasos'],
    connectionStatus: 'planned',
  },
  {
    id: 'google_health_connect',
    name: 'Health Connect',
    category: 'plataforma',
    supportedMetrics: ['sueño', 'frecuencia_cardiaca', 'hrv', 'pasos'],
    connectionStatus: 'planned',
  },
  {
    id: 'garmin',
    name: 'Garmin',
    category: 'reloj',
    supportedMetrics: ['sueño', 'frecuencia_cardiaca', 'hrv', 'pasos'],
    connectionStatus: 'planned',
  },
  {
    id: 'oura',
    name: 'Oura Ring',
    category: 'anillo',
    supportedMetrics: ['sueño', 'frecuencia_cardiaca', 'hrv'],
    connectionStatus: 'planned',
  },
  {
    id: 'whoop',
    name: 'WHOOP',
    category: 'reloj',
    supportedMetrics: ['sueño', 'frecuencia_cardiaca', 'hrv'],
    connectionStatus: 'planned',
  },
];

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Valida y previsualiza encabezados y filas de archivos CSV exportados desde Strong o Hevy
 * sin modificar el historial del usuario hasta que una futura importación completa sea confirmada.
 */
export function inspectExternalHistoryCsv(rawCsv: string): ExternalHistoryImportPreview {
  const lines = rawCsv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      source: 'unknown',
      detectedHeaders: [],
      parsedRowsCount: 0,
      uniqueSessionsCount: 0,
      uniqueExercisesCount: 0,
      sampleRows: [],
      warnings: ['El archivo CSV está vacío.'],
    };
  }

  const headers = splitCsvLine(lines[0]);
  const lowerHeaders = headers.map((h) => h.toLowerCase());

  const isHevy =
    lowerHeaders.includes('exercise_title') &&
    (lowerHeaders.includes('start_time') || lowerHeaders.includes('weight_kg'));
  const isStrong =
    lowerHeaders.includes('exercise name') &&
    lowerHeaders.includes('workout name') &&
    lowerHeaders.includes('date');

  const source: ExternalHistorySource | 'unknown' = isHevy
    ? 'hevy_csv'
    : isStrong
    ? 'strong_csv'
    : 'unknown';

  if (source === 'unknown') {
    return {
      source,
      detectedHeaders: headers.slice(0, 12),
      parsedRowsCount: 0,
      uniqueSessionsCount: 0,
      uniqueExercisesCount: 0,
      sampleRows: [],
      warnings: [
        'Formato no reconocido. Selecciona un archivo exportado en CSV desde Strong o Hevy.',
      ],
    };
  }

  const findIdx = (candidates: string[]) =>
    lowerHeaders.findIndex((h) => candidates.includes(h));

  const dateIdx = findIdx(['date', 'start_time']);
  const workoutIdx = findIdx(['workout name', 'title']);
  const exerciseIdx = findIdx(['exercise name', 'exercise_title']);
  const setIdx = findIdx(['set order', 'set_index']);
  const weightIdx = findIdx(['weight', 'weight_kg', 'weight (kg)']);
  const repsIdx = findIdx(['reps']);
  const rpeIdx = findIdx(['rpe']);

  const rows: ExternalWorkoutImportRow[] = [];
  const sessions = new Set<string>();
  const exercises = new Set<string>();

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const exerciseName = (exerciseIdx >= 0 ? cols[exerciseIdx] : '') || '';
    if (!exerciseName) continue;
    const rawDate = (dateIdx >= 0 ? cols[dateIdx] : '') || '';
    const dateMatch = rawDate.match(/\d{4}-\d{2}-\d{2}/);
    const dateKey = dateMatch ? dateMatch[0] : '';
    const workoutName = (workoutIdx >= 0 ? cols[workoutIdx] : '') || 'Sesión importada';
    const weightKg = Math.max(0, Number(weightIdx >= 0 ? cols[weightIdx] : 0) || 0);
    const reps = Math.max(0, Math.round(Number(repsIdx >= 0 ? cols[repsIdx] : 0) || 0));
    const setOrder = Math.max(1, Math.round(Number(setIdx >= 0 ? cols[setIdx] : i) || i));
    const rpeVal = rpeIdx >= 0 ? Number(cols[rpeIdx]) : Number.NaN;

    if (dateKey) sessions.add(`${dateKey}:${workoutName}`);
    exercises.add(exerciseName.toLowerCase());

    rows.push({
      dateKey,
      workoutName,
      exerciseName,
      setOrder,
      weightKg,
      reps,
      rpe: Number.isFinite(rpeVal) && rpeVal >= 1 && rpeVal <= 10 ? rpeVal : undefined,
      source,
    });
  }

  return {
    source,
    detectedHeaders: headers.slice(0, 14),
    parsedRowsCount: rows.length,
    uniqueSessionsCount: sessions.size,
    uniqueExercisesCount: exercises.size,
    sampleRows: rows.slice(0, 5),
    warnings:
      rows.length === 0
        ? ['Se detectaron los encabezados pero no se encontraron series válidas.']
        : [],
  };
}
