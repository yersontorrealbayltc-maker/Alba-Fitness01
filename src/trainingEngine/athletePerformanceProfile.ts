import type { JointLoadZone } from './unifiedEngine/types.js';

export type WorkoutModality =
  | 'pesas'
  | 'circuito'
  | 'calistenia'
  | 'carrera'
  | 'ciclismo'
  | 'natacion'
  | 'deporte'
  | 'partido'
  | 'movilidad';

export type AthleteMarkTier = 'demonstrated' | 'training' | 'estimate';

export type AthleteMarkCaptureSource = 'declarada_por_atleta' | 'registrada_en_sesion';

export type AthleteMarkOrigin =
  | 'chat_alba_intelligence'
  | 'sesion_en_vivo'
  | 'manual';

export type AthleteMarkMetricKind =
  | 'max_reps'
  | 'max_weight_kg'
  | 'max_hold_seconds'
  | 'distance_time'
  | 'circuit_rounds'
  | 'session_volume_reps'
  | 'pace_min_per_km'
  | 'match_duration_min'
  | 'mobility_duration_min'
  | 'estimated_1rm_or_load';

export interface AthletePerformanceMark {
  id: string;
  userId: string;
  tier: AthleteMarkTier;
  modality: WorkoutModality;
  metricKind: AthleteMarkMetricKind;
  exerciseOrActivity: string;
  label: string;
  value: number;
  unit: string;
  secondaryValue?: number;
  secondaryUnit?: string;
  /** Only training marks with the exact same comparisonKey can be compared against each other. */
  comparisonKey: string;
  dateKey: string;
  origin: AthleteMarkOrigin;
  captureSource: AthleteMarkCaptureSource;
  /** Estimates are ALWAYS explicitly labeled and NEVER presented as records. */
  isEstimate: boolean;
  isRecord: boolean;
  estimateLabel?: string;
  fingerprint: string;
  requiresOutlierConfirmation?: boolean;
  outlierWarning?: string;
  confirmedByUser?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OutlierCheckResult {
  isOutlier: boolean;
  previousBestValue: number | null;
  warning: string | null;
}

export interface EngineAdjustmentFromProfile {
  target: 'volumen' | 'ejercicios' | 'progresion' | 'recuperacion';
  summary: string;
  dataUsedExplanation: string;
  sourceMarkId: string;
  sourceTier: AthleteMarkTier;
  sourceDateKey: string;
}

export interface AthleteProfileEngineGuidance {
  volumeMultiplierSuggestion: number;
  avoidHighImpactLowerNext24h: boolean;
  unlockedProgressions: string[];
  adjustments: EngineAdjustmentFromProfile[];
}

export const WORKOUT_MODALITY_LABELS: Record<WorkoutModality, string> = {
  pesas: 'Pesas',
  circuito: 'Circuito (AMRAP / EMOM / For Time)',
  calistenia: 'Calistenia',
  carrera: 'Carrera',
  ciclismo: 'Ciclismo',
  natacion: 'Natación',
  deporte: 'Práctica deportiva',
  partido: 'Partido / Competición',
  movilidad: 'Movilidad / Recuperación',
};

export const ATHLETE_MARK_TIER_LABELS: Record<AthleteMarkTier, string> = {
  demonstrated: 'Marca demostrada',
  training: 'Marca de entrenamiento',
  estimate: 'Estimación (no es récord)',
};

const MAX_STORED_MARKS = 150;

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function buildMarkFingerprint(params: {
  dateKey: string;
  tier: AthleteMarkTier;
  metricKind: AthleteMarkMetricKind;
  comparisonKey: string;
  value: number;
  secondaryValue?: number;
}): string {
  return `${params.dateKey}::${params.tier}::${params.metricKind}::${params.comparisonKey}::${params.value}::${params.secondaryValue ?? ''}`;
}

/**
 * Checks if a candidate mark is drastically above the athlete's recorded history
 * so the UI asks for explicit confirmation before saving (prevents typos/dictation jumps).
 */
export function checkMarkOutlierAgainstHistory(
  candidate: Pick<
    AthletePerformanceMark,
    'tier' | 'metricKind' | 'comparisonKey' | 'value' | 'unit' | 'exerciseOrActivity'
  >,
  history: AthletePerformanceMark[]
): OutlierCheckResult {
  const comparable = history.filter(
    (m) =>
      m.metricKind === candidate.metricKind &&
      m.comparisonKey === candidate.comparisonKey &&
      m.value > 0
  );
  if (comparable.length === 0) {
    return { isOutlier: false, previousBestValue: null, warning: null };
  }

  // For pace (min/km), lower is faster/better
  if (candidate.metricKind === 'pace_min_per_km') {
    const bestPace = Math.min(...comparable.map((m) => m.value));
    if (candidate.value < bestPace * 0.75) {
      return {
        isOutlier: true,
        previousBestValue: bestPace,
        warning: `Tu ritmo reportado (${candidate.value} ${candidate.unit}) es más de 25% más rápido que tu mejor marca previa (${bestPace} ${candidate.unit}). Confirma si es correcto antes de guardarlo.`,
      };
    }
    return { isOutlier: false, previousBestValue: bestPace, warning: null };
  }

  const prevMax = Math.max(...comparable.map((m) => m.value));
  // Flag if > 35% jump AND meaningful absolute delta
  const jumpRatio = candidate.value / prevMax;
  const significantAbsJump =
    candidate.metricKind === 'max_reps'
      ? candidate.value - prevMax >= 5
      : candidate.metricKind === 'max_weight_kg'
        ? candidate.value - prevMax >= 15
        : candidate.value - prevMax >= 3;

  if (jumpRatio > 1.35 && significantAbsJump) {
    return {
      isOutlier: true,
      previousBestValue: prevMax,
      warning: `Esta cifra en ${candidate.exerciseOrActivity} (${candidate.value} ${candidate.unit}) supera en más de 35% tu mejor registro previo (${prevMax} ${candidate.unit}). Confirma antes de guardarla.`,
    };
  }

  return { isOutlier: false, previousBestValue: prevMax, warning: null };
}

/**
 * Compares two training marks ONLY if they share the exact same format/comparisonKey.
 */
export function compareTrainingMarksSameFormat(
  current: AthletePerformanceMark,
  history: AthletePerformanceMark[]
): {
  comparableCount: number;
  previousSameFormat: AthletePerformanceMark | null;
  delta: number | null;
  summary: string;
} {
  if (current.tier !== 'training') {
    return {
      comparableCount: 0,
      previousSameFormat: null,
      delta: null,
      summary: 'Solo las marcas de entrenamiento se comparan por formato equivalente.',
    };
  }

  const sameFormat = history
    .filter(
      (m) =>
        m.id !== current.id &&
        m.tier === 'training' &&
        m.metricKind === current.metricKind &&
        m.comparisonKey === current.comparisonKey
    )
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  if (sameFormat.length === 0) {
    return {
      comparableCount: 0,
      previousSameFormat: null,
      delta: null,
      summary: 'Primera marca registrada en este formato exacto (no se compara con formatos distintos).',
    };
  }

  const prev = sameFormat[0];
  const delta = Math.round((current.value - prev.value) * 100) / 100;
  const sign = delta > 0 ? '+' : '';
  return {
    comparableCount: sameFormat.length,
    previousSameFormat: prev,
    delta,
    summary: `Comparado con el mismo formato del ${prev.dateKey}: ${sign}${delta} ${current.unit} (${prev.value} → ${current.value} ${current.unit}).`,
  };
}

export function getAthleteMarksStorageKey(uid: string): string {
  return `alba_athlete_performance_marks_${uid}`;
}

export function readAthletePerformanceMarks(uid: string): AthletePerformanceMark[] {
  if (!uid || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(getAthleteMarksStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is AthletePerformanceMark =>
          Boolean(m && typeof m === 'object' && m.id && m.tier && m.dateKey && m.fingerprint)
      )
      .map((m) =>
        // Enforce invariant: estimates are NEVER records
        m.tier === 'estimate'
          ? {
              ...m,
              isEstimate: true,
              isRecord: false,
              estimateLabel: m.estimateLabel || 'Estimación (no es récord)',
            }
          : m
      )
      .slice(0, MAX_STORED_MARKS);
  } catch {
    return [];
  }
}

function persistAthleteMarks(uid: string, marks: AthletePerformanceMark[]): void {
  if (!uid || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      getAthleteMarksStorageKey(uid),
      JSON.stringify(marks.slice(0, MAX_STORED_MARKS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function saveAthletePerformanceMarks(
  uid: string,
  incoming: AthletePerformanceMark[],
  options?: { allowUnconfirmedOutliers?: boolean }
): {
  saved: AthletePerformanceMark[];
  skippedDuplicates: AthletePerformanceMark[];
  pendingOutlierConfirmation: AthletePerformanceMark[];
  allMarks: AthletePerformanceMark[];
} {
  const existing = readAthletePerformanceMarks(uid);
  const existingFingerprints = new Set(existing.map((m) => m.fingerprint));

  const saved: AthletePerformanceMark[] = [];
  const skippedDuplicates: AthletePerformanceMark[] = [];
  const pendingOutlierConfirmation: AthletePerformanceMark[] = [];

  for (const rawMark of incoming) {
    // Enforce estimate invariant
    const mark: AthletePerformanceMark =
      rawMark.tier === 'estimate'
        ? {
            ...rawMark,
            isEstimate: true,
            isRecord: false,
            estimateLabel: rawMark.estimateLabel || 'Estimación (no es récord)',
          }
        : rawMark;

    if (existingFingerprints.has(mark.fingerprint)) {
      skippedDuplicates.push(mark);
      continue;
    }

    const outlier = checkMarkOutlierAgainstHistory(mark, [...existing, ...saved]);
    if (outlier.isOutlier && !mark.confirmedByUser && !options?.allowUnconfirmedOutliers) {
      pendingOutlierConfirmation.push({
        ...mark,
        requiresOutlierConfirmation: true,
        outlierWarning: outlier.warning || undefined,
      });
      continue;
    }

    existingFingerprints.add(mark.fingerprint);
    saved.push({
      ...mark,
      requiresOutlierConfirmation: false,
      outlierWarning: outlier.isOutlier ? outlier.warning || undefined : undefined,
    });
  }

  const allMarks = [...saved, ...existing].slice(0, MAX_STORED_MARKS);
  if (saved.length > 0) {
    persistAthleteMarks(uid, allMarks);
  }
  return { saved, skippedDuplicates, pendingOutlierConfirmation, allMarks };
}

export function updateAthletePerformanceMark(
  uid: string,
  markId: string,
  patch: Partial<Pick<AthletePerformanceMark, 'value' | 'unit' | 'label' | 'dateKey' | 'exerciseOrActivity' | 'confirmedByUser'>>
): AthletePerformanceMark[] {
  const existing = readAthletePerformanceMarks(uid);
  const next = existing.map((m) => {
    if (m.id !== markId) return m;
    const updatedValue = typeof patch.value === 'number' && Number.isFinite(patch.value) ? patch.value : m.value;
    const updatedDateKey = patch.dateKey || m.dateKey;
    const updatedLabel = patch.label !== undefined ? patch.label : m.label;
    const updatedActivity = patch.exerciseOrActivity || m.exerciseOrActivity;
    const updatedUnit = patch.unit || m.unit;
    const updatedFingerprint = buildMarkFingerprint({
      dateKey: updatedDateKey,
      tier: m.tier,
      metricKind: m.metricKind,
      comparisonKey: m.comparisonKey,
      value: updatedValue,
      secondaryValue: m.secondaryValue,
    });
    return {
      ...m,
      value: updatedValue,
      unit: updatedUnit,
      label: updatedLabel,
      dateKey: updatedDateKey,
      exerciseOrActivity: updatedActivity,
      confirmedByUser: patch.confirmedByUser ?? m.confirmedByUser,
      fingerprint: updatedFingerprint,
      updatedAtIso: new Date().toISOString(),
    };
  });
  persistAthleteMarks(uid, next);
  return next;
}

export function deleteAthletePerformanceMark(uid: string, markId: string): AthletePerformanceMark[] {
  const existing = readAthletePerformanceMarks(uid);
  const next = existing.filter((m) => m.id !== markId);
  persistAthleteMarks(uid, next);
  return next;
}

function daysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const a = Date.parse(`${olderKey}T12:00:00Z`);
  const b = Date.parse(`${newerKey}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

/**
 * Translates the 3-tier athlete performance marks into concrete volume, exercise,
 * and progression adjustments for the training engine, always explaining WHICH exact
 * mark and date drove each adjustment.
 */
export function computeAthleteProfileEngineAdjustments(
  marks: AthletePerformanceMark[],
  todayKey: string = new Date().toISOString().slice(0, 10)
): AthleteProfileEngineGuidance {
  let volumeMultiplierSuggestion = 1.0;
  let avoidHighImpactLowerNext24h = false;
  const unlockedProgressions: string[] = [];
  const adjustments: EngineAdjustmentFromProfile[] = [];

  const sorted = [...marks].sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  // 1. Demonstrated marks -> unlock exercises & progressions
  const bestPullups = sorted.find(
    (m) =>
      m.tier === 'demonstrated' &&
      m.metricKind === 'max_reps' &&
      normalizeKey(m.exerciseOrActivity).includes('dominad')
  );
  if (bestPullups && bestPullups.value >= 12) {
    unlockedProgressions.push('Dominadas lastradas / progresión avanzada de tracción');
    adjustments.push({
      target: 'ejercicios',
      summary:
        bestPullups.value >= 15
          ? 'Progresar a dominadas lastradas o variantes de tracción avanzada (sin usar dominadas asistidas).'
          : 'Subir a dominadas estrictas con carga progresiva.',
      dataUsedExplanation: `Dato usado: marca demostrada de ${bestPullups.value} ${bestPullups.unit} en ${bestPullups.exerciseOrActivity} (${bestPullups.dateKey}, ${bestPullups.captureSource === 'declarada_por_atleta' ? 'declarada por el atleta' : 'registrada en sesión'}).`,
      sourceMarkId: bestPullups.id,
      sourceTier: bestPullups.tier,
      sourceDateKey: bestPullups.dateKey,
    });
  }

  const bestDips = sorted.find(
    (m) =>
      m.tier === 'demonstrated' &&
      m.metricKind === 'max_reps' &&
      normalizeKey(m.exerciseOrActivity).includes('fondo')
  );
  if (bestDips && bestDips.value >= 15) {
    unlockedProgressions.push('Fondos lastrados / empuje avanzado');
    adjustments.push({
      target: 'progresion',
      summary: 'Añadir lastre progresivo en fondos o variantes de mayor palanca.',
      dataUsedExplanation: `Dato usado: marca demostrada de ${bestDips.value} ${bestDips.unit} en ${bestDips.exerciseOrActivity} (${bestDips.dateKey}).`,
      sourceMarkId: bestDips.id,
      sourceTier: bestDips.tier,
      sourceDateKey: bestDips.dateKey,
    });
  }

  // 2. Recent match / competition (last 2 days) -> protect legs & cut volume
  const recentMatch = sorted.find(
    (m) =>
      m.modality === 'partido' &&
      daysBetweenDateKeys(m.dateKey, todayKey) >= 0 &&
      daysBetweenDateKeys(m.dateKey, todayKey) <= 2
  );
  if (recentMatch) {
    volumeMultiplierSuggestion = Math.min(volumeMultiplierSuggestion, 0.75);
    avoidHighImpactLowerNext24h = true;
    adjustments.push({
      target: 'volumen',
      summary:
        'Reducir ~25% el volumen de pierna y evitar saltos fuertes o sentadilla máxima durante 24–48 h.',
      dataUsedExplanation: `Dato usado: partido registrado (${recentMatch.exerciseOrActivity}, ${recentMatch.value} ${recentMatch.unit}) el ${recentMatch.dateKey}.`,
      sourceMarkId: recentMatch.id,
      sourceTier: recentMatch.tier,
      sourceDateKey: recentMatch.dateKey,
    });
  }

  // 3. Recent long run / endurance (>= 8 km in last 2 days) -> protect knees & lower body
  const recentRun = sorted.find(
    (m) =>
      m.modality === 'carrera' &&
      m.metricKind === 'distance_time' &&
      m.value >= 8 &&
      daysBetweenDateKeys(m.dateKey, todayKey) >= 0 &&
      daysBetweenDateKeys(m.dateKey, todayKey) <= 2
  );
  if (recentRun) {
    volumeMultiplierSuggestion = Math.min(volumeMultiplierSuggestion, 0.85);
    avoidHighImpactLowerNext24h = true;
    adjustments.push({
      target: 'recuperacion',
      summary:
        'Bajar volumen de pierna (~15%) y evitar pliometría pesada las próximas 24–48 h tras la carrera larga.',
      dataUsedExplanation: `Dato usado: marca de carrera de ${recentRun.value} ${recentRun.unit}${
        recentRun.secondaryValue ? ` en ${recentRun.secondaryValue} ${recentRun.secondaryUnit || 'min'}` : ''
      } el ${recentRun.dateKey}.`,
      sourceMarkId: recentRun.id,
      sourceTier: recentRun.tier,
      sourceDateKey: recentRun.dateKey,
    });
  }

  // 4. Recent high-volume circuit (last 2 days) -> adjust upper/metabolic volume
  const recentCircuit = sorted.find(
    (m) =>
      m.modality === 'circuito' &&
      m.metricKind === 'session_volume_reps' &&
      m.value >= 250 &&
      daysBetweenDateKeys(m.dateKey, todayKey) >= 0 &&
      daysBetweenDateKeys(m.dateKey, todayKey) <= 2
  );
  if (recentCircuit) {
    volumeMultiplierSuggestion = Math.min(volumeMultiplierSuggestion, 0.85);
    adjustments.push({
      target: 'volumen',
      summary:
        'Ajustar -15% el volumen accesorio en los próximos 1–2 días para absorber el alto volumen del circuito (sin usar el circuito para subir 1RM).',
      dataUsedExplanation: `Dato usado: marca de entrenamiento en circuito (${recentCircuit.value} ${recentCircuit.unit}, ${recentCircuit.label}) el ${recentCircuit.dateKey}.`,
      sourceMarkId: recentCircuit.id,
      sourceTier: recentCircuit.tier,
      sourceDateKey: recentCircuit.dateKey,
    });
  }

  return {
    volumeMultiplierSuggestion,
    avoidHighImpactLowerNext24h,
    unlockedProgressions,
    adjustments,
  };
}

export function buildZoneStressForModality(
  modality: WorkoutModality,
  durationMinutes: number
): Partial<Record<JointLoadZone, number>> {
  const factor = Math.max(0.5, Math.min(2.5, durationMinutes / 45));
  switch (modality) {
    case 'carrera':
      return { rodilla: Math.round(4.5 * factor * 10) / 10, espalda_baja: Math.round(2.0 * factor * 10) / 10 };
    case 'ciclismo':
      return { rodilla: Math.round(3.5 * factor * 10) / 10, espalda_baja: Math.round(2.2 * factor * 10) / 10 };
    case 'natacion':
      return { hombro: Math.round(4.0 * factor * 10) / 10, codo: Math.round(1.5 * factor * 10) / 10 };
    case 'partido':
      return {
        rodilla: Math.round(5.0 * factor * 10) / 10,
        espalda_baja: Math.round(3.0 * factor * 10) / 10,
        hombro: Math.round(1.5 * factor * 10) / 10,
      };
    case 'deporte':
      return {
        rodilla: Math.round(3.5 * factor * 10) / 10,
        hombro: Math.round(2.5 * factor * 10) / 10,
        espalda_baja: Math.round(2.0 * factor * 10) / 10,
      };
    case 'movilidad':
      return { hombro: 0.4, rodilla: 0.4, espalda_baja: 0.4 };
    default:
      return {};
  }
}
