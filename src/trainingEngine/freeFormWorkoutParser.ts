import type { AttendanceLog, LiftMuscleGroup, WorkoutRoutine } from '../types.js';
import { ENGINE_EXERCISES } from './exercisesCatalog.js';
import type { JointLoadZone } from './unifiedEngine/types.js';

export type FreeFormWorkoutFormat =
  | 'amrap'
  | 'emom'
  | 'for_time'
  | 'circuito'
  | 'libre'
  | 'ambiguo';

export type FreeFormWeightUnit = 'kg' | 'lb';

export type FreeFormWeightScope =
  | 'bodyweight'
  | 'total'
  | 'per_dumbbell'
  | 'ambiguous';

export interface FreeFormExerciseEntry {
  id: string;
  rawText: string;
  catalogExerciseId: string | null;
  name: string;
  muscleGroup: LiftMuscleGroup;
  validatedInCatalog: boolean;
  repsPerRound: number;
  extraPartialReps: number;
  weightValue: number | null;
  weightUnit: FreeFormWeightUnit;
  weightScope: FreeFormWeightScope;
  totalReps: number;
  effectiveLoadKg: number | null;
}

export interface FreeFormClarificationQuestion {
  id: string;
  kind: 'format' | 'weight_scope' | 'incomplete_round';
  targetExerciseId?: string;
  prompt: string;
  options: Array<{ label: string; value: string }>;
}

export interface FreeFormWorkoutTotals {
  totalExercises: number;
  completedRounds: number;
  totalReps: number;
  estimatedTonnageKg: number | null;
  hasAmbiguousWeight: boolean;
}

export interface FreeFormLoadEstimate {
  disclaimer: string;
  muscleLoad: Record<LiftMuscleGroup, number>;
  zoneLoad: Record<JointLoadZone, number>;
  highStressZones: JointLoadZone[];
}

export interface FreeFormPlanComparison {
  plannedRoutineId: string | null;
  plannedRoutineTitle: string | null;
  coveredMuscles: LiftMuscleGroup[];
  missingMuscles: LiftMuscleGroup[];
  coveredExercises: string[];
  missingExercises: string[];
  nextTwoDaysProposal: string[];
  requiresConfirmationNotice: string;
}

export interface FreeFormWorkoutRecord {
  id: string;
  userId: string;
  dateKey: string;
  createdAtIso: string;
  fingerprint: string;
  format: FreeFormWorkoutFormat;
  formatLabel: string;
  durationMinutes: number;
  completedRounds: number;
  hasIncompleteRound: boolean;
  incompleteRoundNote?: string;
  exercises: FreeFormExerciseEntry[];
  totals: FreeFormWorkoutTotals;
  rpe1To10: number | null;
  painScore0To10: number;
  painZone?: JointLoadZone | '';
  replacesTodayPlannedRoutine: true;
  allow1RmOrPrDeduction: false;
  loadEstimate: FreeFormLoadEstimate;
  planComparison: FreeFormPlanComparison;
  rawMessage: string;
}

export interface FreeFormWorkoutDraft {
  rawMessage: string;
  dateKey: string;
  fingerprint: string;
  format: FreeFormWorkoutFormat;
  rawFormatToken: string | null;
  durationMinutes: number | null;
  completedRounds: number;
  hasIncompleteRound: boolean;
  incompleteRoundNote: string;
  exercises: FreeFormExerciseEntry[];
  totals: FreeFormWorkoutTotals;
  clarifications: FreeFormClarificationQuestion[];
  rpe1To10: number | null;
  painScore0To10: number;
  painZone: JointLoadZone | '';
  replacesTodayPlannedRoutine: true;
  allow1RmOrPrDeduction: false;
  isDuplicateOfToday: boolean;
  duplicateReason: string | null;
  loadEstimate: FreeFormLoadEstimate;
  planComparison: FreeFormPlanComparison;
}

const LB_TO_KG = 0.45359237;

export const FREE_FORM_FORMAT_LABELS: Record<FreeFormWorkoutFormat, string> = {
  amrap: 'AMRAP',
  emom: 'EMOM',
  for_time: 'For Time',
  circuito: 'Circuito',
  libre: 'Entrenamiento libre',
  ambiguo: 'Formato por confirmar',
};

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

interface CatalogAliasRule {
  patterns: RegExp[];
  catalogId: string;
  fallbackName: string;
  muscleGroup: LiftMuscleGroup;
  zones: Partial<Record<JointLoadZone, number>>;
}

const CATALOG_ALIAS_RULES: CatalogAliasRule[] = [
  {
    patterns: [/\bfondos?\b/, /\bdips?\b/, /\bfondo en paralelas\b/],
    catalogId: 'ex-parallel-dips',
    fallbackName: 'Fondos en paralelas',
    muscleGroup: 'Pecho',
    zones: { hombro: 1.0, codo: 0.9, muneca: 0.5 },
  },
  {
    patterns: [/\bdominad[ao]s?\b/, /\bdomiandas?\b/, /\bpull\s*-?\s*ups?\b/, /\bbarras?\b/],
    catalogId: 'ex-strict-pullup',
    fallbackName: 'Dominada estricta',
    muscleGroup: 'Espalda',
    zones: { hombro: 0.8, codo: 0.9, muneca: 0.4 },
  },
  {
    patterns: [/\bflex[cs]?iones?\b/, /\blagartijas?\b/, /\bpush\s*-?\s*ups?\b/, /\bpechadas?\b/],
    catalogId: 'ex-strict-pushup',
    fallbackName: 'Flexiones',
    muscleGroup: 'Pecho',
    zones: { hombro: 0.7, codo: 0.6, muneca: 0.5 },
  },
  {
    patterns: [/\babdomi[an]+les?\b/, /\babs\b/, /\bcrunches?\b/, /\bsit\s*-?\s*ups?\b/, /\bplancha\b/],
    catalogId: 'lib-plancha-frontal',
    fallbackName: 'Abdominales / Core',
    muscleGroup: 'Core',
    zones: { espalda_baja: 0.35 },
  },
  {
    patterns: [
      /\b[vb]uelos?\s+laterales?\b/,
      /\belevaciones?\s+laterales?\b/,
      /\blateral\s+raises?\b/,
    ],
    catalogId: 'ex-lateral-raise',
    fallbackName: 'Elevaciones laterales',
    muscleGroup: 'Hombros',
    zones: { hombro: 0.95 },
  },
  {
    patterns: [/\bsentadi(?:ll|y)as?\b/, /\bsquats?\b/, /\bgoblet\b/],
    catalogId: 'ex-goblet-squat',
    fallbackName: 'Sentadilla',
    muscleGroup: 'Piernas',
    zones: { rodilla: 1.0, espalda_baja: 0.65 },
  },
  {
    patterns: [/\bpeso\s+muerto\b/, /\bdeadlift\b/],
    catalogId: 'lib-peso-muerto-convencional',
    fallbackName: 'Peso muerto',
    muscleGroup: 'Piernas',
    zones: { espalda_baja: 1.1, rodilla: 0.5 },
  },
  {
    patterns: [/\bpress\s+(?:de\s+)?banca\b/, /\bbench\b/],
    catalogId: 'ex-bench-barbell',
    fallbackName: 'Press de banca',
    muscleGroup: 'Pecho',
    zones: { hombro: 0.9, codo: 0.7, muneca: 0.4 },
  },
  {
    patterns: [/\bremo\b/, /\brows?\b/],
    catalogId: 'ex-db-row',
    fallbackName: 'Remo',
    muscleGroup: 'Espalda',
    zones: { hombro: 0.6, codo: 0.7, espalda_baja: 0.5 },
  },
  {
    patterns: [/\bcurls?\b/, /\bb[ií]ceps?\b/],
    catalogId: 'ex-biceps-curl',
    fallbackName: 'Curl de bíceps',
    muscleGroup: 'Brazos',
    zones: { codo: 0.8, muneca: 0.3 },
  },
  {
    patterns: [/\bzancadas?\b/, /\blunges?\b/, /\bb[uú]lgaras?\b/],
    catalogId: 'ex-bulgarian-split',
    fallbackName: 'Zancadas / Búlgaras',
    muscleGroup: 'Piernas',
    zones: { rodilla: 0.9, espalda_baja: 0.4 },
  },
  {
    patterns: [/\bburpees?\b/],
    catalogId: 'ex-pushup',
    fallbackName: 'Burpees',
    muscleGroup: 'Full Body',
    zones: { hombro: 0.7, rodilla: 0.8, muneca: 0.5 },
  },
];

const ENGINE_EXERCISE_BY_ID = new Map(ENGINE_EXERCISES.map((ex) => [ex.id, ex]));

function matchExerciseAgainstCatalog(rawFragment: string): {
  catalogExerciseId: string | null;
  name: string;
  muscleGroup: LiftMuscleGroup;
  validatedInCatalog: boolean;
} {
  const norm = normalizeText(rawFragment);
  for (const rule of CATALOG_ALIAS_RULES) {
    if (rule.patterns.some((rx) => rx.test(norm))) {
      const cat = ENGINE_EXERCISE_BY_ID.get(rule.catalogId);
      return {
        catalogExerciseId: cat ? cat.id : rule.catalogId,
        name: cat ? cat.name : rule.fallbackName,
        muscleGroup: cat ? cat.muscleGroup : rule.muscleGroup,
        validatedInCatalog: Boolean(cat),
      };
    }
  }

  // Fuzzy fallback against ENGINE_EXERCISES names
  const words = norm.split(' ').filter((w) => w.length >= 4);
  if (words.length > 0) {
    let best: { id: string; name: string; muscleGroup: LiftMuscleGroup; score: number } | null = null;
    for (const ex of ENGINE_EXERCISES) {
      const exNorm = normalizeText(ex.name);
      let score = 0;
      for (const w of words) {
        if (exNorm.includes(w)) score += 1;
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { id: ex.id, name: ex.name, muscleGroup: ex.muscleGroup, score };
      }
    }
    if (best && best.score >= 1) {
      return {
        catalogExerciseId: best.id,
        name: best.name,
        muscleGroup: best.muscleGroup,
        validatedInCatalog: true,
      };
    }
  }

  // Never invent a catalog ID when unknown
  const cleanedName = rawFragment
    .replace(/\b(?:con\s+)?(?:mancuernas?|barra|pesa|pesas|kettlebell|disco|discos)\b.*$/i, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:lb|lbs|libras?|livras?|kg|kilos?)\b.*$/i, '')
    .trim();
  return {
    catalogExerciseId: null,
    name: cleanedName ? cleanedName.charAt(0).toUpperCase() + cleanedName.slice(1) : 'Ejercicio libre',
    muscleGroup: 'Full Body',
    validatedInCatalog: false,
  };
}

function getZonesForExercise(ex: FreeFormExerciseEntry): Partial<Record<JointLoadZone, number>> {
  const norm = normalizeText(`${ex.rawText} ${ex.name}`);
  for (const rule of CATALOG_ALIAS_RULES) {
    if (rule.catalogId === ex.catalogExerciseId || rule.patterns.some((rx) => rx.test(norm))) {
      return rule.zones;
    }
  }
  switch (ex.muscleGroup) {
    case 'Pecho':
      return { hombro: 0.8, codo: 0.7 };
    case 'Espalda':
      return { hombro: 0.6, codo: 0.7, espalda_baja: 0.4 };
    case 'Hombros':
      return { hombro: 0.9 };
    case 'Piernas':
      return { rodilla: 0.9, espalda_baja: 0.5 };
    case 'Brazos':
      return { codo: 0.8, muneca: 0.3 };
    case 'Core':
      return { espalda_baja: 0.35 };
    default:
      return { hombro: 0.5, rodilla: 0.5 };
  }
}

export function isFreeFormWorkoutMessage(text: string): boolean {
  const norm = normalizeText(text);
  if (norm.length < 10) return false;
  const hasPastAction =
    /\b(hice|entrene|complete|termine|acabe|no entrene mi rutina|sustitui|cambie mi rutina|hoy hice)\b/.test(
      norm
    );
  const hasWorkoutStructure =
    /\b(rondas?|amrap|emom|for time|circuito|ant|vueltas?|minutos?|min)\b/.test(norm) &&
    /\b\d+\s+(fondos?|dominad[ao]s?|domiandas?|flex[cs]?iones?|lagartijas?|abdomi[an]+les?|[vb]uelos?|elevaciones?|sentadi(?:ll|y)as?|burpees?|zancadas?|remos?|curls?|press|peso muerto)\b/.test(
      norm
    );
  const hasMultipleExerciseNumbers =
    (norm.match(/\b\d+\s+[a-záéíóúñ]{4,}/g) || []).length >= 2;
  return (hasPastAction && (hasWorkoutStructure || hasMultipleExerciseNumbers)) || hasWorkoutStructure;
}

export function isCircuitOrFreeFormNote(notes?: string | null): boolean {
  if (!notes) return false;
  const norm = normalizeText(notes);
  return (
    norm.includes('[no_1rm_circuit]') ||
    norm.includes('[entrenamiento libre') ||
    norm.includes('sin deduccion de 1rm')
  );
}

function detectFormat(norm: string): {
  format: FreeFormWorkoutFormat;
  rawFormatToken: string | null;
} {
  if (/\bamrap\b/.test(norm)) return { format: 'amrap', rawFormatToken: 'AMRAP' };
  if (/\bem[oó]m\b|\bemon\b/.test(norm)) return { format: 'emom', rawFormatToken: 'EMOM' };
  if (/\bfor\s*time\b|\bpor tiempo\b/.test(norm)) return { format: 'for_time', rawFormatToken: 'For Time' };
  if (/\bcircuito\b|\bwod\b/.test(norm)) return { format: 'circuito', rawFormatToken: 'Circuito' };
  // Common dictation error: "un Ant de 25 minutos" instead of "un AMRAP de 25 minutos"
  const ambigMatch = norm.match(/\bhice\s+(?:un|una)\s+([a-z]{2,12})\s+(?:de\s+\d+\s*(?:minutos?|min))/i);
  if (ambigMatch) {
    const token = ambigMatch[1];
    if (!['circuito', 'entreno', 'entrenamiento', 'bloque', 'trabajo'].includes(token)) {
      return { format: 'ambiguo', rawFormatToken: token.charAt(0).toUpperCase() + token.slice(1) };
    }
  }
  if (/\bant\b/.test(norm)) {
    return { format: 'ambiguo', rawFormatToken: 'Ant' };
  }
  return { format: 'libre', rawFormatToken: null };
}

function parseDurationMinutes(norm: string): number | null {
  const m = norm.match(/\b(\d{1,3})\s*(?:minutos?|mins?|min\b|')/);
  if (!m) return null;
  const val = Number(m[1]);
  return Number.isFinite(val) && val > 0 && val <= 240 ? val : null;
}

function parseRoundsInfo(norm: string): {
  completedRounds: number;
  hasIncompleteRound: boolean;
  incompleteRoundNote: string;
} {
  // e.g. "4 rondas y media" / "4.5 rondas" / "4 rondas + 6 fondos" / "4 rondas incompletas"
  const halfMatch = norm.match(/\b(\d{1,2})\s*(?:rondas?|vueltas?)\s+y\s+media\b/);
  if (halfMatch) {
    return {
      completedRounds: Math.max(1, Number(halfMatch[1])),
      hasIncompleteRound: true,
      incompleteRoundNote: 'Ronda adicional incompleta (media ronda reportada)',
    };
  }

  const decimalMatch = norm.match(/\b(\d{1,2})[.,](\d)\s*(?:rondas?|vueltas?)\b/);
  if (decimalMatch) {
    return {
      completedRounds: Math.max(1, Number(decimalMatch[1])),
      hasIncompleteRound: Number(decimalMatch[2]) > 0,
      incompleteRoundNote: `Ronda parcial reportada (${decimalMatch[1]}.${decimalMatch[2]} rondas)`,
    };
  }

  const plusMatch = norm.match(/\b(\d{1,2})\s*(?:rondas?|vueltas?)\s*(?:\+|mas|y\s+me\s+quede|incomplet)/);
  if (plusMatch) {
    return {
      completedRounds: Math.max(1, Number(plusMatch[1])),
      hasIncompleteRound: true,
      incompleteRoundNote: 'Ronda parcial adicional detectada',
    };
  }

  const exactMatch = norm.match(/\b(\d{1,2})\s*(?:rondas?|vueltas?)\b/);
  if (exactMatch) {
    return {
      completedRounds: Math.max(1, Number(exactMatch[1])),
      hasIncompleteRound: /\bincomplet[ao]s?\b|\bmedia ronda\b|\bno termine la ultima\b/.test(norm),
      incompleteRoundNote: /\bincomplet[ao]s?\b|\bmedia ronda\b|\bno termine la ultima\b/.test(norm)
        ? 'Ronda final incompleta mencionada'
        : '',
    };
  }

  return { completedRounds: 1, hasIncompleteRound: false, incompleteRoundNote: '' };
}

function parseExercisesFromText(
  rawMessage: string,
  completedRounds: number
): { exercises: FreeFormExerciseEntry[]; extraPartialNote: string } {
  const norm = normalizeText(rawMessage);

  // Isolate the exercise list after "rondas de ..." if present
  let exerciseSegment = norm;
  let extraPartialSegment = '';

  const afterRondasDe = norm.match(/\b\d+(?:[.,]\d)?\s*(?:rondas?|vueltas?)(?:\s+y\s+media)?\s+de\s+(.+)$/);
  if (afterRondasDe) {
    exerciseSegment = afterRondasDe[1];
  } else {
    const afterMinutes = norm.match(/\b\d+\s*(?:minutos?|min)\s*[,:\-]\s*(.+)$/);
    if (afterMinutes) exerciseSegment = afterMinutes[1];
  }

  // Split out trailing partial round clause like "+ 6 fondos y 3 dominadas" or "y en la ultima solo 6 fondos"
  const partialSplit = exerciseSegment.match(
    /^(.+?)(?:\s*\+\s*|\s+y\s+en\s+la\s+ultima(?:\s+ronda)?\s+(?:solo\s+)?|\s+mas\s+)(\d+\s+.+)$/
  );
  if (partialSplit) {
    exerciseSegment = partialSplit[1];
    extraPartialSegment = partialSplit[2];
  }

  // Split items by commas or " y " (but keep "con ..." attached to its exercise)
  const rawChunks = exerciseSegment
    .split(/\s*,\s*|\s+y\s+(?=\d+\s+)/)
    .map((c) => c.trim())
    .filter((c) => /^\d+\s+/.test(c));

  const exercises: FreeFormExerciseEntry[] = [];
  rawChunks.forEach((chunk, idx) => {
    const m = chunk.match(/^(\d{1,3})\s+(.+)$/);
    if (!m) return;
    const repsPerRound = Math.max(1, Number(m[1]));
    const body = m[2].trim();

    // Parse optional weight
    let weightValue: number | null = null;
    let weightUnit: FreeFormWeightUnit = 'lb';
    let weightScope: FreeFormWeightScope = 'bodyweight';

    const weightMatch = body.match(
      /(\d+(?:[.,]\d+)?)\s*(lb|lbs|libras?|livras?|kg|kilos?)\b(.*)$/i
    );
    if (weightMatch) {
      weightValue = Number(weightMatch[1].replace(',', '.'));
      weightUnit = /kg|kilo/i.test(weightMatch[2]) ? 'kg' : 'lb';
      const trailing = `${body} ${weightMatch[3] || ''}`;
      if (/\b(cada una|por mancuerna|c\/u|cada lado|por lado|cada brazo|por brazo)\b/i.test(trailing)) {
        weightScope = 'per_dumbbell';
      } else if (/\b(en total|totales|total|con barra|barra de)\b/i.test(trailing)) {
        weightScope = 'total';
      } else {
        weightScope = 'ambiguous';
      }
    }

    const match = matchExerciseAgainstCatalog(body);
    const effectiveLoadKg = computeEffectiveLoadKg(weightValue, weightUnit, weightScope);

    exercises.push({
      id: `ff-ex-${idx + 1}`,
      rawText: chunk,
      catalogExerciseId: match.catalogExerciseId,
      name: match.name,
      muscleGroup: match.muscleGroup,
      validatedInCatalog: match.validatedInCatalog,
      repsPerRound,
      extraPartialReps: 0,
      weightValue,
      weightUnit,
      weightScope,
      totalReps: repsPerRound * completedRounds,
      effectiveLoadKg,
    });
  });

  // Apply extra partial round reps if present (e.g. "+ 6 fondos y 3 dominadas")
  let extraPartialNote = '';
  if (extraPartialSegment && exercises.length > 0) {
    const partialChunks = extraPartialSegment
      .split(/\s*,\s*|\s+y\s+(?=\d+\s+)/)
      .map((c) => c.trim())
      .filter((c) => /^\d+\s+/.test(c));
    const appliedNotes: string[] = [];
    for (const pChunk of partialChunks) {
      const pm = pChunk.match(/^(\d{1,3})\s+(.+)$/);
      if (!pm) continue;
      const extraReps = Number(pm[1]);
      const pMatch = matchExerciseAgainstCatalog(pm[2]);
      const target = exercises.find(
        (ex) =>
          (pMatch.catalogExerciseId && ex.catalogExerciseId === pMatch.catalogExerciseId) ||
          normalizeText(ex.name) === normalizeText(pMatch.name)
      );
      if (target) {
        target.extraPartialReps += extraReps;
        target.totalReps = target.repsPerRound * completedRounds + target.extraPartialReps;
        appliedNotes.push(`+${extraReps} ${target.name}`);
      }
    }
    if (appliedNotes.length > 0) {
      extraPartialNote = `Ronda parcial: ${appliedNotes.join(', ')}`;
    }
  }

  return { exercises, extraPartialNote };
}

export function computeEffectiveLoadKg(
  weightValue: number | null,
  weightUnit: FreeFormWeightUnit,
  weightScope: FreeFormWeightScope
): number | null {
  if (weightValue === null || !Number.isFinite(weightValue) || weightValue <= 0) return null;
  if (weightScope === 'bodyweight' || weightScope === 'ambiguous') return null;
  const totalInUnit = weightScope === 'per_dumbbell' ? weightValue * 2 : weightValue;
  const kg = weightUnit === 'lb' ? totalInUnit * LB_TO_KG : totalInUnit;
  return round1(kg);
}

export function computeFreeFormWorkoutTotals(
  exercises: FreeFormExerciseEntry[],
  completedRounds: number
): FreeFormWorkoutTotals {
  let totalReps = 0;
  let tonnageKg = 0;
  let hasWeightedExercise = false;
  let hasAmbiguousWeight = false;

  for (const ex of exercises) {
    const reps = Math.max(0, Math.round(ex.repsPerRound * completedRounds + (ex.extraPartialReps || 0)));
    totalReps += reps;
    if (ex.weightValue && ex.weightValue > 0) {
      hasWeightedExercise = true;
      if (ex.weightScope === 'ambiguous') {
        hasAmbiguousWeight = true;
      } else {
        const effKg = computeEffectiveLoadKg(ex.weightValue, ex.weightUnit, ex.weightScope);
        if (effKg !== null) {
          tonnageKg += effKg * reps;
        }
      }
    }
  }

  return {
    totalExercises: exercises.length,
    completedRounds,
    totalReps,
    estimatedTonnageKg:
      hasWeightedExercise && !hasAmbiguousWeight ? Math.round(tonnageKg) : null,
    hasAmbiguousWeight,
  };
}

export function estimateFreeFormLoad(
  exercises: FreeFormExerciseEntry[],
  rpe1To10: number | null
): FreeFormLoadEstimate {
  const muscleLoad: Record<LiftMuscleGroup, number> = {
    Pecho: 0,
    Espalda: 0,
    Hombros: 0,
    Piernas: 0,
    Brazos: 0,
    Core: 0,
    'Full Body': 0,
  };
  const zoneLoad: Record<JointLoadZone, number> = {
    hombro: 0,
    codo: 0,
    muneca: 0,
    rodilla: 0,
    espalda_baja: 0,
  };

  const rpeFactor = rpe1To10 ? Math.max(0.6, Math.min(1.25, rpe1To10 / 8)) : 1.0;

  for (const ex of exercises) {
    // Orientative equivalent-sets estimate from circuit reps (approx 20-25 circuit reps ≈ 1 hard set equivalent)
    const equivSets = round1((ex.totalReps / 22) * rpeFactor);
    muscleLoad[ex.muscleGroup] = round1((muscleLoad[ex.muscleGroup] || 0) + equivSets);

    // Secondary synergists for dips/pushups/pullups
    if (ex.catalogExerciseId === 'ex-parallel-dips' || ex.catalogExerciseId === 'ex-strict-pushup') {
      muscleLoad.Brazos = round1(muscleLoad.Brazos + equivSets * 0.4);
      muscleLoad.Hombros = round1(muscleLoad.Hombros + equivSets * 0.35);
    } else if (ex.catalogExerciseId === 'ex-strict-pullup') {
      muscleLoad.Brazos = round1(muscleLoad.Brazos + equivSets * 0.45);
    }

    const zones = getZonesForExercise(ex);
    for (const [z, weight] of Object.entries(zones) as Array<[JointLoadZone, number]>) {
      zoneLoad[z] = round1(zoneLoad[z] + equivSets * weight);
    }
  }

  const highStressZones = (Object.keys(zoneLoad) as JointLoadZone[]).filter(
    (z) => zoneLoad[z] >= 6
  );

  return {
    disclaimer:
      'Estimación orientativa de carga por músculo y zona (equivalente aproximado en series de circuito). No sustituye una evaluación clínica ni deduce 1RM.',
    muscleLoad,
    zoneLoad,
    highStressZones,
  };
}

export function compareFreeFormWithPlannedRoutine(
  exercises: FreeFormExerciseEntry[],
  loadEstimate: FreeFormLoadEstimate,
  plannedRoutine: WorkoutRoutine | null | undefined,
  rpe1To10: number | null,
  painScore0To10: number
): FreeFormPlanComparison {
  const trainedMuscles = new Set<LiftMuscleGroup>();
  for (const [muscle, val] of Object.entries(loadEstimate.muscleLoad) as Array<
    [LiftMuscleGroup, number]
  >) {
    if (val >= 1.5) trainedMuscles.add(muscle);
  }
  for (const ex of exercises) {
    if (ex.totalReps > 0) trainedMuscles.add(ex.muscleGroup);
  }

  if (!plannedRoutine) {
    const highZonesText =
      loadEstimate.highStressZones.length > 0
        ? `Zonas con mayor carga hoy: ${loadEstimate.highStressZones.join(', ')}.`
        : 'Carga articular repartida.';
    return {
      plannedRoutineId: null,
      plannedRoutineTitle: null,
      coveredMuscles: Array.from(trainedMuscles),
      missingMuscles: [],
      coveredExercises: exercises.map((e) => e.name),
      missingExercises: [],
      nextTwoDaysProposal: [
        `Día +1: Prioriza grupos no cargados hoy o movilidad/técnica ligera. ${highZonesText}`,
        painScore0To10 > 3
          ? 'Día +2: Evita ejercicios que reproduzcan la molestia (>3/10) y consulta con un profesional si persiste.'
          : 'Día +2: Retoma tu progresión planificada normal si el descanso fue bueno.',
      ],
      requiresConfirmationNotice:
        'Propuesta orientativa: no cambiamos tu plan ni marcamos ninguna rutina planificada como completada sin tu confirmación.',
    };
  }

  const plannedMuscles = Array.from(
    new Set(plannedRoutine.exercises.map((e) => e.muscleGroup as LiftMuscleGroup))
  );
  const coveredMuscles = plannedMuscles.filter((m) => trainedMuscles.has(m));
  const missingMuscles = plannedMuscles.filter((m) => !trainedMuscles.has(m));

  const freeNamesNorm = exercises.map((e) => normalizeText(e.name));
  const coveredExercises: string[] = [];
  const missingExercises: string[] = [];
  for (const ex of plannedRoutine.exercises) {
    const exNorm = normalizeText(ex.name);
    const matched =
      freeNamesNorm.some((fn) => fn.includes(exNorm) || exNorm.includes(fn)) ||
      trainedMuscles.has(ex.muscleGroup as LiftMuscleGroup);
    if (matched) coveredExercises.push(ex.name);
    else missingExercises.push(ex.name);
  }

  const nextTwoDaysProposal: string[] = [];
  if (loadEstimate.highStressZones.includes('hombro') || loadEstimate.highStressZones.includes('codo')) {
    nextTwoDaysProposal.push(
      'Día +1: Evita empuje pesado o trabajo intenso de hombro/codo (alta carga acumulada hoy); prioriza pierna pesada, cadena posterior o descanso activo.'
    );
  } else if (missingMuscles.length > 0) {
    nextTwoDaysProposal.push(
      `Día +1: Cubre lo pendiente de "${plannedRoutine.title}" enfocado en ${missingMuscles.join(', ')}.`
    );
  } else {
    nextTwoDaysProposal.push(
      'Día +1: Descanso activo o sesión técnica ligera para absorber el volumen metabólico de hoy.'
    );
  }

  if (painScore0To10 > 3) {
    nextTwoDaysProposal.push(
      'Día +2: Reduce volumen (-20% a -30%) en la zona con molestia (>3/10) y consulta a un profesional si persiste.'
    );
  } else if ((rpe1To10 ?? 0) >= 9) {
    nextTwoDaysProposal.push(
      'Día +2: Retoma tus básicos planificados manteniendo carga (RIR 2–3) por el esfuerzo alto (RPE ≥9) de hoy.'
    );
  } else {
    nextTwoDaysProposal.push(
      missingMuscles.length > 0
        ? `Día +2: Retoma la rotación normal integrando un bloque corto para ${missingMuscles.join(', ')}.`
        : 'Día +2: Retoma tu siguiente sesión planificada con normalidad.'
    );
  }

  return {
    plannedRoutineId: plannedRoutine.id,
    plannedRoutineTitle: plannedRoutine.title,
    coveredMuscles,
    missingMuscles,
    coveredExercises,
    missingExercises,
    nextTwoDaysProposal,
    requiresConfirmationNotice:
      'Propuesta para los próximos 2 días: no modificamos tu plan ni marcamos tu rutina de hoy como completada sin tu confirmación.',
  };
}

export function buildFreeFormClarifications(
  format: FreeFormWorkoutFormat,
  rawFormatToken: string | null,
  exercises: FreeFormExerciseEntry[],
  hasIncompleteRound: boolean
): FreeFormClarificationQuestion[] {
  const questions: FreeFormClarificationQuestion[] = [];

  if (format === 'ambiguo') {
    const tokenLabel = rawFormatToken || 'el formato';
    questions.push({
      id: 'clarify-format',
      kind: 'format',
      prompt: `¿Qué significa «${tokenLabel}»? (No queremos asumirlo si fue un error de dictado)`,
      options: [
        { label: 'AMRAP', value: 'amrap' },
        { label: 'EMOM', value: 'emom' },
        { label: 'For Time', value: 'for_time' },
        { label: 'Circuito libre', value: 'circuito' },
      ],
    });
  }

  for (const ex of exercises) {
    if (ex.weightValue && ex.weightValue > 0 && ex.weightScope === 'ambiguous') {
      const unitLabel = ex.weightUnit;
      const totalKg = round1(ex.weightUnit === 'lb' ? ex.weightValue * LB_TO_KG : ex.weightValue);
      const pairKg = round1(totalKg * 2);
      questions.push({
        id: `clarify-weight-${ex.id}`,
        kind: 'weight_scope',
        targetExerciseId: ex.id,
        prompt: `En ${ex.name} (${ex.weightValue} ${unitLabel}): ¿ese peso es en total o por mancuerna?`,
        options: [
          {
            label: `${ex.weightValue} ${unitLabel} en total (${totalKg} kg)`,
            value: 'total',
          },
          {
            label: `${ex.weightValue} ${unitLabel} por mancuerna (${ex.weightValue * 2} ${unitLabel} / ${pairKg} kg total)`,
            value: 'per_dumbbell',
          },
        ],
      });
    }
  }

  if (hasIncompleteRound && exercises.every((e) => e.extraPartialReps === 0)) {
    questions.push({
      id: 'clarify-incomplete-round',
      kind: 'incomplete_round',
      prompt:
        'Mencionaste una ronda incompleta: puedes editar las reps extra en cada ejercicio o dejar solo las rondas completas.',
      options: [
        { label: 'Contar solo rondas completas', value: 'keep_completed_only' },
      ],
    });
  }

  return questions;
}

export function computeFreeFormFingerprint(params: {
  dateKey: string;
  durationMinutes: number | null;
  completedRounds: number;
  exercises: FreeFormExerciseEntry[];
}): string {
  const exSig = params.exercises
    .map(
      (e) =>
        `${normalizeText(e.catalogExerciseId || e.name)}:${e.repsPerRound}+${e.extraPartialReps}:${e.weightValue ?? 0}${e.weightUnit}`
    )
    .sort()
    .join('|');
  return `${params.dateKey}::${params.durationMinutes ?? 0}m::${params.completedRounds}r::${exSig}`;
}

export function recomputeFreeFormWorkoutDraft(
  draft: FreeFormWorkoutDraft,
  todayPlannedRoutine?: WorkoutRoutine | null
): FreeFormWorkoutDraft {
  const updatedExercises = draft.exercises.map((ex) => {
    const totalReps = Math.max(
      0,
      Math.round(ex.repsPerRound * draft.completedRounds + (ex.extraPartialReps || 0))
    );
    const effectiveLoadKg = computeEffectiveLoadKg(
      ex.weightValue,
      ex.weightUnit,
      ex.weightScope
    );
    return {
      ...ex,
      totalReps,
      effectiveLoadKg,
    };
  });

  const totals = computeFreeFormWorkoutTotals(updatedExercises, draft.completedRounds);
  const clarifications = buildFreeFormClarifications(
    draft.format,
    draft.rawFormatToken,
    updatedExercises,
    draft.hasIncompleteRound
  );
  const loadEstimate = estimateFreeFormLoad(updatedExercises, draft.rpe1To10);
  const planComparison = compareFreeFormWithPlannedRoutine(
    updatedExercises,
    loadEstimate,
    todayPlannedRoutine,
    draft.rpe1To10,
    draft.painScore0To10
  );
  const fingerprint = computeFreeFormFingerprint({
    dateKey: draft.dateKey,
    durationMinutes: draft.durationMinutes,
    completedRounds: draft.completedRounds,
    exercises: updatedExercises,
  });

  return {
    ...draft,
    fingerprint,
    exercises: updatedExercises,
    totals,
    clarifications,
    loadEstimate,
    planComparison,
  };
}

export function parseFreeFormWorkoutMessage(params: {
  message: string;
  dateKey?: string;
  todayPlannedRoutine?: WorkoutRoutine | null;
  existingAttendanceLogs?: AttendanceLog[];
  existingFreeWorkouts?: FreeFormWorkoutRecord[];
}): FreeFormWorkoutDraft {
  const dateKey = params.dateKey || new Date().toISOString().slice(0, 10);
  const norm = normalizeText(params.message);
  const { format, rawFormatToken } = detectFormat(norm);
  const durationMinutes = parseDurationMinutes(norm);
  const roundsInfo = parseRoundsInfo(norm);
  const { exercises, extraPartialNote } = parseExercisesFromText(
    params.message,
    roundsInfo.completedRounds
  );

  const initialDraft: FreeFormWorkoutDraft = {
    rawMessage: params.message,
    dateKey,
    fingerprint: '',
    format,
    rawFormatToken,
    durationMinutes,
    completedRounds: roundsInfo.completedRounds,
    hasIncompleteRound: roundsInfo.hasIncompleteRound || Boolean(extraPartialNote),
    incompleteRoundNote: extraPartialNote || roundsInfo.incompleteRoundNote,
    exercises,
    totals: {
      totalExercises: exercises.length,
      completedRounds: roundsInfo.completedRounds,
      totalReps: 0,
      estimatedTonnageKg: null,
      hasAmbiguousWeight: false,
    },
    clarifications: [],
    rpe1To10: null,
    painScore0To10: 0,
    painZone: '',
    replacesTodayPlannedRoutine: true,
    allow1RmOrPrDeduction: false,
    isDuplicateOfToday: false,
    duplicateReason: null,
    loadEstimate: {
      disclaimer: '',
      muscleLoad: {
        Pecho: 0,
        Espalda: 0,
        Hombros: 0,
        Piernas: 0,
        Brazos: 0,
        Core: 0,
        'Full Body': 0,
      },
      zoneLoad: { hombro: 0, codo: 0, muneca: 0, rodilla: 0, espalda_baja: 0 },
      highStressZones: [],
    },
    planComparison: {
      plannedRoutineId: null,
      plannedRoutineTitle: null,
      coveredMuscles: [],
      missingMuscles: [],
      coveredExercises: [],
      missingExercises: [],
      nextTwoDaysProposal: [],
      requiresConfirmationNotice: '',
    },
  };

  const computed = recomputeFreeFormWorkoutDraft(initialDraft, params.todayPlannedRoutine);

  // Duplicate detection against already saved free-form workouts or attendance logs today
  const dupFree = (params.existingFreeWorkouts || []).find(
    (w) => w.dateKey === dateKey && w.fingerprint === computed.fingerprint
  );
  const dupAtt = (params.existingAttendanceLogs || []).find(
    (a) =>
      a.dateKey === dateKey &&
      Boolean(a.routineId?.startsWith('free-workout-')) &&
      (a.notes || '').includes(computed.fingerprint.slice(0, 24))
  );

  if (dupFree || dupAtt) {
    return {
      ...computed,
      isDuplicateOfToday: true,
      duplicateReason:
        'Ya registraste este mismo entrenamiento libre hoy. Edita los datos si fue una segunda sesión distinta o evita duplicarlo.',
    };
  }

  return computed;
}

export function buildFreeFormAttendancePayload(draft: FreeFormWorkoutDraft): {
  routineId: string;
  routineName: string;
  durationMinutes: number;
  notes: string;
  feeling: '';
} {
  const formatLabel = FREE_FORM_FORMAT_LABELS[draft.format];
  const duration = Math.max(5, Math.min(240, Math.round(draft.durationMinutes || 25)));
  const exSummary = draft.exercises
    .map((e) => {
      const weightText =
        e.weightValue && e.weightValue > 0
          ? ` (${e.weightValue} ${e.weightUnit}${e.weightScope === 'per_dumbbell' ? ' c/u' : ' total'})`
          : '';
      return `${e.name}: ${e.totalReps} reps${weightText}`;
    })
    .join(', ');
  const rpeText = draft.rpe1To10 ? `RPE ${draft.rpe1To10}/10` : 'RPE sin indicar';
  const painText =
    draft.painScore0To10 > 0
      ? `Dolor ${draft.painScore0To10}/10${draft.painZone ? ` (${draft.painZone})` : ''}`
      : 'Dolor 0/10';

  const shortHash = draft.fingerprint.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'libre';

  return {
    // Distinct routineId so today's planned routine is NEVER marked completed!
    routineId: `free-workout-${shortHash}`,
    routineName: `Entrenamiento libre · ${formatLabel} (${duration} min)`,
    durationMinutes: duration,
    notes: `[Entrenamiento libre · Sustituye hoy] [NO_1RM_CIRCUIT] ${draft.completedRounds} rondas${
      draft.hasIncompleteRound ? ' (+ parcial)' : ''
    } · ${draft.totals.totalReps} reps totales · ${rpeText} · ${painText} · ${exSummary} · [fp:${draft.fingerprint.slice(0, 24)}]`.slice(
      0,
      490
    ),
    feeling: '',
  };
}
