import { SCHEMA_BOUNDS, type ExerciseItem } from '../types.js';

export type TrainingTechniqueId =
  | 'straight'
  | 'superset'
  | 'circuit'
  | 'drop_set'
  | 'rest_pause'
  | 'myo_reps'
  | 'cluster';

export type TechniqueGroupTag = 'A' | 'B' | 'C';

export type PeriodizationPresetId =
  | 'acumulacion'
  | 'intensificacion'
  | 'realizacion'
  | 'descarga';

export interface ParsedExerciseMethodology {
  technique: TrainingTechniqueId;
  groupTag?: TechniqueGroupTag;
  microRestSeconds?: number;
  tempo?: string;
  cleanNotes: string;
}

export interface TempoBreakdown {
  raw: string;
  eccentricSec: number;
  bottomPauseSec: number;
  concentricSec: number;
  topPauseSec: number;
  secondsPerRep: number;
}

export interface DynamicRestResolution {
  restSeconds: number;
  isMicroRest: boolean;
  label: string;
  nextPartnerExerciseName?: string;
}

export const TRAINING_TECHNIQUE_SPECS: Record<
  TrainingTechniqueId,
  {
    id: TrainingTechniqueId;
    label: string;
    shortTag: string;
    defaultMicroRestSeconds?: number;
    usesGroup: boolean;
    summary: string;
  }
> = {
  straight: {
    id: 'straight',
    label: 'Series tradicionales',
    shortTag: '',
    usesGroup: false,
    summary: 'Descanso completo entre cada serie objetivo.',
  },
  superset: {
    id: 'superset',
    label: 'Superserie',
    shortTag: 'SS',
    defaultMicroRestSeconds: 10,
    usesGroup: true,
    summary: 'Transición rápida (10s) al siguiente ejercicio del grupo y descanso completo al cerrar.',
  },
  circuit: {
    id: 'circuit',
    label: 'Circuito metabólico',
    shortTag: 'CIRC',
    defaultMicroRestSeconds: 15,
    usesGroup: true,
    summary: 'Rotación continua por estaciones del grupo con descanso al completar la vuelta.',
  },
  drop_set: {
    id: 'drop_set',
    label: 'Drop Set (descendente)',
    shortTag: 'DROP',
    defaultMicroRestSeconds: 10,
    usesGroup: false,
    summary: 'Reduce la carga ~20% entre bajadas con micro-pausa de 10s.',
  },
  rest_pause: {
    id: 'rest_pause',
    label: 'Rest-Pause',
    shortTag: 'RP',
    defaultMicroRestSeconds: 15,
    usesGroup: false,
    summary: 'Serie principal seguida de mini-series tras 15s de pausa.',
  },
  myo_reps: {
    id: 'myo_reps',
    label: 'Myo-Reps',
    shortTag: 'MYO',
    defaultMicroRestSeconds: 15,
    usesGroup: false,
    summary: 'Serie de activación + bloques cortos de 3-5 reps con 15s de pausa.',
  },
  cluster: {
    id: 'cluster',
    label: 'Cluster Sets',
    shortTag: 'CLUS',
    defaultMicroRestSeconds: 20,
    usesGroup: false,
    summary: 'Bloques pesados divididos por 20s intra-serie para sostener potencia.',
  },
};

export const PERIODIZATION_PRESETS: Record<
  PeriodizationPresetId,
  {
    label: string;
    targetRpe: number;
    targetRir: number;
    restMultiplier: number;
    repsSuggestion: string;
    setsDelta: number;
    summary: string;
  }
> = {
  acumulacion: {
    label: 'Acumulación (Volumen)',
    targetRpe: 7.5,
    targetRir: 2,
    restMultiplier: 1.0,
    repsSuggestion: '8-12',
    setsDelta: 0,
    summary: 'Volumen moderado-alto con 2 RIR para construir base técnica y masa muscular.',
  },
  intensificacion: {
    label: 'Intensificación (Carga)',
    targetRpe: 8.5,
    targetRir: 1,
    restMultiplier: 1.25,
    repsSuggestion: '5-7',
    setsDelta: 0,
    summary: 'Mayor carga mecánica y descansos ampliados (+25%) con 1-2 RIR.',
  },
  realizacion: {
    label: 'Realización (Pico / Fuerza)',
    targetRpe: 9.0,
    targetRir: 1,
    restMultiplier: 1.4,
    repsSuggestion: '2-4',
    setsDelta: 0,
    summary: 'Alta intensidad neural, bajas repeticiones y recuperación completa.',
  },
  descarga: {
    label: 'Descarga (Deload)',
    targetRpe: 6.0,
    targetRir: 4,
    restMultiplier: 0.85,
    repsSuggestion: '6-8',
    setsDelta: -1,
    summary: 'Reduce series (-1) y esfuerzo (RPE 6 / RIR 4) para disipar fatiga acumulada.',
  },
};

const TAG_REGEX = /^\[([A-Z]+)(?::([A-C]))?(?::(\d+)s)?\]\s*/i;
const TEMPO_REGEX = /\bTempo\s+(\d-\d-\d-\d)\b|\b(\d-\d-\d-\d)\b/i;

export function parseTempoTuple(raw?: string): TempoBreakdown | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d)-(\d)-(\d)-(\d)$/);
  if (!match) return null;
  const eccentricSec = Number(match[1]);
  const bottomPauseSec = Number(match[2]);
  const concentricSec = Number(match[3]);
  const topPauseSec = Number(match[4]);
  const secondsPerRep = eccentricSec + bottomPauseSec + concentricSec + topPauseSec;
  return {
    raw: match[0],
    eccentricSec,
    bottomPauseSec,
    concentricSec,
    topPauseSec,
    secondsPerRep,
  };
}

export function estimateSetTimeUnderTensionSeconds(
  tempo: TempoBreakdown | null,
  repsExpr: string
): number | null {
  if (!tempo || tempo.secondsPerRep <= 0) return null;
  const m = (repsExpr || '').match(/\d+/);
  if (!m) return null;
  const reps = Math.max(1, Number(m[0]) || 1);
  return reps * tempo.secondsPerRep;
}

export function parseExerciseMethodologyMeta(
  tempoOrNotes?: string
): ParsedExerciseMethodology {
  let working = (tempoOrNotes || '').trim();
  let technique: TrainingTechniqueId = 'straight';
  let groupTag: TechniqueGroupTag | undefined;
  let microRestSeconds: number | undefined;

  const tagMatch = working.match(TAG_REGEX);
  if (tagMatch) {
    const code = tagMatch[1].toUpperCase();
    const grp = tagMatch[2]?.toUpperCase() as TechniqueGroupTag | undefined;
    const sec = tagMatch[3] ? Number(tagMatch[3]) : undefined;

    if (code === 'SS') technique = 'superset';
    else if (code === 'CIRC') technique = 'circuit';
    else if (code === 'DROP') technique = 'drop_set';
    else if (code === 'RP') technique = 'rest_pause';
    else if (code === 'MYO') technique = 'myo_reps';
    else if (code === 'CLUS') technique = 'cluster';

    if (grp && (grp === 'A' || grp === 'B' || grp === 'C')) {
      groupTag = grp;
    }
    if (sec && Number.isFinite(sec) && sec > 0) {
      microRestSeconds = sec;
    } else {
      microRestSeconds = TRAINING_TECHNIQUE_SPECS[technique].defaultMicroRestSeconds;
    }

    working = working.slice(tagMatch[0].length).trim();
  }

  let tempo: string | undefined;
  const tempoMatch = working.match(TEMPO_REGEX);
  if (tempoMatch) {
    tempo = tempoMatch[1] || tempoMatch[2];
    working = working
      .replace(tempoMatch[0], '')
      .replace(/^[\s·|-]+|[\s·|-]+$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  return {
    technique,
    ...(groupTag ? { groupTag } : {}),
    ...(microRestSeconds !== undefined ? { microRestSeconds } : {}),
    ...(tempo ? { tempo } : {}),
    cleanNotes: working,
  };
}

export function encodeExerciseMethodologyMeta(params: {
  technique: TrainingTechniqueId;
  groupTag?: TechniqueGroupTag;
  microRestSeconds?: number;
  tempo?: string;
  cleanNotes?: string;
}): string {
  const parts: string[] = [];
  const spec = TRAINING_TECHNIQUE_SPECS[params.technique];

  if (params.technique !== 'straight' && spec.shortTag) {
    if (spec.usesGroup) {
      parts.push(`[${spec.shortTag}:${params.groupTag || 'A'}]`);
    } else {
      const sec = params.microRestSeconds ?? spec.defaultMicroRestSeconds;
      parts.push(sec ? `[${spec.shortTag}:${sec}s]` : `[${spec.shortTag}]`);
    }
  }

  const parsedTempo = parseTempoTuple(params.tempo);
  const bodyParts: string[] = [];
  if (parsedTempo) {
    bodyParts.push(`Tempo ${parsedTempo.raw}`);
  }
  const trimmedNotes = (params.cleanNotes || '').trim();
  if (trimmedNotes) {
    bodyParts.push(trimmedNotes);
  }

  const prefix = parts.length > 0 ? `${parts.join('')} ` : '';
  const combined = `${prefix}${bodyParts.join(' · ')}`.trim();
  return combined.slice(0, SCHEMA_BOUNDS.MAX_TEMPO_NOTES);
}

export function syncRpeAndRir(params: {
  edited: 'rpe' | 'rir';
  rawValue: string;
}): { targetRpeInput: string; targetRirInput: string } {
  const cleaned = params.rawValue.trim();
  if (!cleaned) {
    return { targetRpeInput: '', targetRirInput: '' };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return params.edited === 'rpe'
      ? { targetRpeInput: cleaned, targetRirInput: '' }
      : { targetRpeInput: '', targetRirInput: cleaned };
  }

  if (params.edited === 'rpe') {
    const rpe = Math.max(5, Math.min(10, Math.round(num * 2) / 2));
    const rir = Math.max(0, Math.min(5, Math.round(10 - rpe)));
    return { targetRpeInput: String(rpe), targetRirInput: String(rir) };
  }

  const rir = Math.max(0, Math.min(5, Math.round(num)));
  const rpe = Math.max(5, Math.min(10, 10 - rir));
  return { targetRpeInput: String(rpe), targetRirInput: String(rir) };
}

export function computeDropSetLoads(
  baseWeightKg: number,
  drops = 3,
  dropStepRatio = 0.2
): number[] {
  const safeBase = Math.max(0, Number(baseWeightKg) || 0);
  if (safeBase === 0) return Array.from({ length: Math.max(1, drops) }, () => 0);
  const count = Math.max(2, Math.min(5, Math.round(drops)));
  const loads: number[] = [];
  let current = safeBase;
  for (let i = 0; i < count; i += 1) {
    loads.push(Math.round(current * 2) / 2);
    current = Math.max(0, current * (1 - dropStepRatio));
  }
  return loads;
}

export function resolveDynamicRestPlan(params: {
  exercises: Pick<ExerciseItem, 'id' | 'name' | 'sets' | 'restSeconds' | 'tempoOrNotes'>[];
  exerciseIndex: number;
  setIndex: number;
  totalSetsForExercise: number;
}): DynamicRestResolution {
  const { exercises, exerciseIndex, setIndex, totalSetsForExercise } = params;
  const ex = exercises[exerciseIndex];
  if (!ex) {
    return { restSeconds: 60, isMicroRest: false, label: 'Descanso entre series' };
  }

  const meta = parseExerciseMethodologyMeta(ex.tempoOrNotes);
  const fullRest = Math.max(0, Number(ex.restSeconds) || 0);

  if (meta.technique === 'superset' || meta.technique === 'circuit') {
    const myGroup = meta.groupTag || 'A';
    const nextEx = exercises[exerciseIndex + 1];
    const nextMeta = nextEx ? parseExerciseMethodologyMeta(nextEx.tempoOrNotes) : null;
    const isGroupedWithNext =
      Boolean(nextEx && nextMeta) &&
      nextMeta!.technique === meta.technique &&
      (nextMeta!.groupTag || 'A') === myGroup;

    if (isGroupedWithNext && nextEx) {
      const micro = meta.microRestSeconds ?? (meta.technique === 'superset' ? 10 : 15);
      return {
        restSeconds: micro,
        isMicroRest: true,
        label: `Transición ${meta.technique === 'superset' ? 'Superserie' : 'Circuito'} ${myGroup} → ${nextEx.name}`,
        nextPartnerExerciseName: nextEx.name,
      };
    }

    return {
      restSeconds: fullRest,
      isMicroRest: false,
      label: `Descanso completo (fin bloque ${myGroup})`,
    };
  }

  const isIntraSet = setIndex < Math.max(1, totalSetsForExercise) - 1;
  if (
    isIntraSet &&
    (meta.technique === 'drop_set' ||
      meta.technique === 'rest_pause' ||
      meta.technique === 'myo_reps' ||
      meta.technique === 'cluster')
  ) {
    const micro =
      meta.microRestSeconds ??
      TRAINING_TECHNIQUE_SPECS[meta.technique].defaultMicroRestSeconds ??
      15;
    return {
      restSeconds: micro,
      isMicroRest: true,
      label: `Micro-pausa ${TRAINING_TECHNIQUE_SPECS[meta.technique].label}`,
    };
  }

  return {
    restSeconds: fullRest,
    isMicroRest: false,
    label: 'Descanso entre series',
  };
}

export function applyPeriodizationPresetToDrafts<
  T extends {
    setsInput: string;
    reps: string;
    restInput: string;
    targetRpeInput: string;
    targetRirInput: string;
    holdSecondsInput?: string;
    distanceMetersInput?: string;
  },
>(drafts: T[], presetId: PeriodizationPresetId): T[] {
  const preset = PERIODIZATION_PRESETS[presetId];
  return drafts.map((d) => {
    const baseSets = Math.max(1, Math.round(Number(d.setsInput) || 3));
    const nextSets = Math.max(1, Math.min(20, baseSets + preset.setsDelta));
    const baseRest = Math.max(15, Math.round(Number(d.restInput) || 60));
    const nextRest = Math.max(15, Math.min(600, Math.round((baseRest * preset.restMultiplier) / 5) * 5));
    const isIsometricOrDistance = Boolean(d.holdSecondsInput || d.distanceMetersInput);
    return {
      ...d,
      setsInput: String(nextSets),
      reps: isIsometricOrDistance ? d.reps : preset.repsSuggestion,
      restInput: String(nextRest),
      targetRpeInput: String(preset.targetRpe),
      targetRirInput: String(preset.targetRir),
    };
  });
}
