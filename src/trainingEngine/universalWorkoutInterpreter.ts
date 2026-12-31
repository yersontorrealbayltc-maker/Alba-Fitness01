import type { AttendanceLog, LiftMuscleGroup, WorkoutRoutine } from '../types.js';
import {
  buildMarkFingerprint,
  buildZoneStressForModality,
  checkMarkOutlierAgainstHistory,
  computeAthleteProfileEngineAdjustments,
  WORKOUT_MODALITY_LABELS,
  type AthleteMarkCaptureSource,
  type AthleteMarkOrigin,
  type AthletePerformanceMark,
  type AthleteProfileEngineGuidance,
  type WorkoutModality,
} from './athletePerformanceProfile.js';
import {
  FREE_FORM_FORMAT_LABELS,
  isFreeFormWorkoutMessage,
  parseFreeFormWorkoutMessage,
  type FreeFormWorkoutDraft,
  type FreeFormWorkoutRecord,
} from './freeFormWorkoutParser.js';
import type { JointLoadZone } from './unifiedEngine/types.js';

export interface UniversalWorkoutInterpretation {
  modality: WorkoutModality;
  modalityLabel: string;
  activityTitle: string;
  distanceKm: number | null;
  paceMinPerKm: number | null;
  holdSeconds: number | null;
  freeFormDraft: FreeFormWorkoutDraft;
  proposedMarks: AthletePerformanceMark[];
  hasPendingOutlierConfirmation: boolean;
  engineGuidance: AthleteProfileEngineGuidance;
}

const LB_TO_KG = 0.45359237;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSlug(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseDurationMinutesExtended(norm: string): number | null {
  // e.g. "1 hora 20 min" or "1h 15m"
  const hMin = norm.match(/\b(\d{1,2})\s*(?:horas?|h)\s*(?:y\s*)?(\d{1,2})?\s*(?:minutos?|mins?|min|m)?\b/);
  if (hMin && /\b(?:horas?|h)\b/.test(hMin[0])) {
    const hrs = Number(hMin[1]);
    const mins = hMin[2] ? Number(hMin[2]) : 0;
    const total = hrs * 60 + mins;
    if (total > 0 && total <= 360) return total;
  }
  // e.g. "en 22:30" (mm:ss)
  const mmss = norm.match(/\ben\s+(\d{1,3}):(\d{2})\b/);
  if (mmss) {
    const m = Number(mmss[1]);
    const s = Number(mmss[2]);
    if (m > 0 && s < 60) return round2(m + s / 60);
  }
  // e.g. "48 minutos", "90 min"
  const m = norm.match(/\b(\d{1,3})\s*(?:minutos?|mins?|min\b|')/);
  if (m) {
    const val = Number(m[1]);
    if (val > 0 && val <= 360) return val;
  }
  return null;
}

function parseDistanceKm(norm: string): number | null {
  const kmMatch = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(?:km|kilometros?)\b/);
  if (kmMatch) {
    const val = Number(kmMatch[1].replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? round2(val) : null;
  }
  const mMatch = norm.match(/\b(\d{3,5})\s*(?:m\b|metros?)\b/);
  if (mMatch) {
    const meters = Number(mMatch[1]);
    return Number.isFinite(meters) && meters > 0 ? round2(meters / 1000) : null;
  }
  return null;
}

function parseHoldSeconds(norm: string): number | null {
  const m = norm.match(/\b(\d{1,3})\s*(?:segundos?|seg\b|s\b)/);
  if (!m) return null;
  const val = Number(m[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function detectWorkoutModality(text: string): WorkoutModality {
  const norm = normalizeText(text);

  if (/\b(partido|torneo|competencia|competicion|juego oficial)\b/.test(norm)) {
    return 'partido';
  }
  if (/\b(amrap|emom|emon|for time|por tiempo|circuito|wod|rondas?|vueltas?|\bant\b)\b/.test(norm)) {
    return 'circuito';
  }
  if (/\b(corri|carrera|trote|running|maraton|media maraton|fondo corriendo)\b/.test(norm)) {
    return 'carrera';
  }
  if (/\b(bici|bicicleta|ciclismo|rode|spinning|rodillo)\b/.test(norm)) {
    return 'ciclismo';
  }
  if (/\b(nade|natacion|piscina|alberca|largos)\b/.test(norm)) {
    return 'natacion';
  }
  if (/\b(movilidad|estiramientos?|stretching|yoga|foam roller|descarga activa)\b/.test(norm)) {
    return 'movilidad';
  }
  if (
    /\b(futbol|basquet|baloncesto|beisbol|tenis|padel|voleibol|boxeo|mma|artes marciales|natacion|atletismo|rugby)\b/.test(
      norm
    )
  ) {
    return 'deporte';
  }
  if (
    /\b(dominad[ao]s?|fondos?|flexiones?|muscle\s*up|planche|front lever|handstand|pino|l-?sit|anillas|calistenia)\b/.test(
      norm
    )
  ) {
    return 'calistenia';
  }
  return 'pesas';
}

export function isUniversalWorkoutMessage(text: string): boolean {
  if (isFreeFormWorkoutMessage(text)) return true;
  const norm = normalizeText(text);
  if (norm.length < 10) return false;

  const hasPastVerb =
    /\b(hice|entrene|corri|nade|rode|jugue|saque|complete|termine|aguante|logre|fui a|tuve un partido|partido de)\b/.test(
      norm
    );
  const hasActivitySignal =
    /\b(km|kilometros?|metros?|minutos?|min\b|horas?|partido|movilidad|yoga|bici|bicicleta|natacion|basquet|futbol|beisbol|tenis|padel|dominad[ao]s?|fondos?|flexiones?|sentadi(?:ll|y)as?|press|peso muerto|planche|front lever|seguidas?|seguidos?|rondas?|amrap|emom|for time|\d+\s*x\s*\d+)\b/.test(
      norm
    );
  return hasPastVerb && hasActivitySignal;
}

function detectSportName(norm: string): string {
  const sports: Array<[RegExp, string]> = [
    [/\bfutbol\b/, 'Fútbol'],
    [/\bbasquet\b|\bbaloncesto\b/, 'Básquet'],
    [/\bbeisbol\b/, 'Béisbol'],
    [/\btenis\b/, 'Tenis'],
    [/\bpadel\b/, 'Pádel'],
    [/\bvoleibol\b/, 'Voleibol'],
    [/\bboxeo\b/, 'Boxeo'],
    [/\bmma\b/, 'MMA'],
    [/\brugby\b/, 'Rugby'],
  ];
  for (const [rx, label] of sports) {
    if (rx.test(norm)) return label;
  }
  return 'Deporte';
}

function createMark(params: {
  userId: string;
  tier: AthletePerformanceMark['tier'];
  modality: WorkoutModality;
  metricKind: AthletePerformanceMark['metricKind'];
  exerciseOrActivity: string;
  label: string;
  value: number;
  unit: string;
  secondaryValue?: number;
  secondaryUnit?: string;
  comparisonKey: string;
  dateKey: string;
  origin: AthleteMarkOrigin;
  captureSource: AthleteMarkCaptureSource;
  existingMarks: AthletePerformanceMark[];
  idx: number;
}): AthletePerformanceMark {
  const nowIso = new Date().toISOString();
  const isEstimate = params.tier === 'estimate';
  const fingerprint = buildMarkFingerprint({
    dateKey: params.dateKey,
    tier: params.tier,
    metricKind: params.metricKind,
    comparisonKey: params.comparisonKey,
    value: params.value,
    secondaryValue: params.secondaryValue,
  });

  const baseMark: AthletePerformanceMark = {
    id: `mark-${params.dateKey}-${params.idx}-${normalizeSlug(params.comparisonKey).slice(0, 16)}`,
    userId: params.userId,
    tier: params.tier,
    modality: params.modality,
    metricKind: params.metricKind,
    exerciseOrActivity: params.exerciseOrActivity,
    label: params.label,
    value: params.value,
    unit: params.unit,
    ...(params.secondaryValue !== undefined ? { secondaryValue: params.secondaryValue } : {}),
    ...(params.secondaryUnit ? { secondaryUnit: params.secondaryUnit } : {}),
    comparisonKey: params.comparisonKey,
    dateKey: params.dateKey,
    origin: params.origin,
    captureSource: params.captureSource,
    isEstimate,
    isRecord: params.tier === 'demonstrated',
    ...(isEstimate ? { estimateLabel: 'Estimación (no es récord)' } : {}),
    fingerprint,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const outlier = checkMarkOutlierAgainstHistory(baseMark, params.existingMarks);
  if (outlier.isOutlier) {
    baseMark.requiresOutlierConfirmation = true;
    baseMark.outlierWarning = outlier.warning || undefined;
    baseMark.confirmedByUser = false;
  }

  return baseMark;
}

export function interpretUniversalWorkout(params: {
  message: string;
  userId: string;
  dateKey?: string;
  todayPlannedRoutine?: WorkoutRoutine | null;
  existingAttendanceLogs?: AttendanceLog[];
  existingFreeWorkouts?: FreeFormWorkoutRecord[];
  existingMarks?: AthletePerformanceMark[];
  captureSource?: AthleteMarkCaptureSource;
  origin?: AthleteMarkOrigin;
}): UniversalWorkoutInterpretation {
  const dateKey = params.dateKey || new Date().toISOString().slice(0, 10);
  const norm = normalizeText(params.message);
  const modality = detectWorkoutModality(params.message);
  const origin: AthleteMarkOrigin = params.origin || 'chat_alba_intelligence';
  const captureSource: AthleteMarkCaptureSource = params.captureSource || 'declarada_por_atleta';
  const existingMarks = params.existingMarks || [];

  const durationMinutes = parseDurationMinutesExtended(norm);
  const distanceKm = parseDistanceKm(norm);
  const holdSeconds = parseHoldSeconds(norm);
  const paceMinPerKm =
    distanceKm && durationMinutes && distanceKm > 0
      ? round2(durationMinutes / distanceKm)
      : null;

  // Base free-form draft (handles circuits, exercises, duplicates, clarifications, plan comparison)
  const freeFormDraft = parseFreeFormWorkoutMessage({
    message: params.message,
    dateKey,
    todayPlannedRoutine: params.todayPlannedRoutine,
    existingAttendanceLogs: params.existingAttendanceLogs,
    existingFreeWorkouts: params.existingFreeWorkouts,
  });

  if (durationMinutes && !freeFormDraft.durationMinutes) {
    freeFormDraft.durationMinutes = Math.round(durationMinutes);
  }

  const proposedMarks: AthletePerformanceMark[] = [];
  let markIdx = 1;
  let activityTitle = WORKOUT_MODALITY_LABELS[modality];

  // --- MODALITY 1: CIRCUITOS (AMRAP / EMOM / For Time / Circuito) ---
  if (modality === 'circuito') {
    const fmtLabel = FREE_FORM_FORMAT_LABELS[freeFormDraft.format];
    const dur = freeFormDraft.durationMinutes || 20;
    activityTitle = `${fmtLabel} (${dur} min)`;
    const exSignature = freeFormDraft.exercises
      .map((e) => normalizeSlug(e.catalogExerciseId || e.name))
      .sort()
      .join('+');
    const compKey = `${freeFormDraft.format}:${dur}m:${exSignature || 'circuito'}`;

    // Nivel 2: Marcas de entrenamiento (solo comparables con el mismo formato)
    if (freeFormDraft.completedRounds >= 1) {
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'training',
          modality,
          metricKind: 'circuit_rounds',
          exerciseOrActivity: `${fmtLabel} ${dur} min`,
          label: `${freeFormDraft.completedRounds} rondas en ${dur} min (${fmtLabel})`,
          value: freeFormDraft.completedRounds,
          unit: 'rondas',
          secondaryValue: dur,
          secondaryUnit: 'min',
          comparisonKey: compKey,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    }
    if (freeFormDraft.totals.totalReps > 0) {
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'training',
          modality,
          metricKind: 'session_volume_reps',
          exerciseOrActivity: `${fmtLabel} ${dur} min`,
          label: `Volumen total del circuito: ${freeFormDraft.totals.totalReps} reps`,
          value: freeFormDraft.totals.totalReps,
          unit: 'reps',
          comparisonKey: compKey,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    }
    // Nivel 3: Estimación orientativa (NUNCA 1RM ni récord)
    const totalZoneLoad = Object.values(freeFormDraft.loadEstimate.zoneLoad).reduce(
      (a, b) => a + b,
      0
    );
    if (totalZoneLoad > 0) {
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'estimate',
          modality,
          metricKind: 'estimated_1rm_or_load',
          exerciseOrActivity: `${fmtLabel} ${dur} min`,
          label: `Carga orientativa acumulada del circuito (~${round2(totalZoneLoad)} u. orientativas)`,
          value: round2(totalZoneLoad),
          unit: 'u. carga',
          comparisonKey: `est:${compKey}`,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    }
  }

  // --- MODALITY 2: CARRERA / CICLISMO / NATACIÓN ---
  else if (modality === 'carrera' || modality === 'ciclismo' || modality === 'natacion') {
    const labelBase = WORKOUT_MODALITY_LABELS[modality];
    const dur = durationMinutes || 30;
    activityTitle = distanceKm ? `${labelBase} · ${distanceKm} km` : `${labelBase} (${dur} min)`;
    const distBucket = distanceKm ? `${distanceKm}km` : `${Math.round(dur)}m`;
    const compKey = `${modality}:${distBucket}`;

    // Ensure freeFormDraft has a valid exercise entry so it can be edited/saved
    if (freeFormDraft.exercises.length === 0) {
      const muscleGroup: LiftMuscleGroup = modality === 'natacion' ? 'Espalda' : 'Piernas';
      freeFormDraft.exercises = [
        {
          id: `ff-${modality}-1`,
          rawText: params.message,
          catalogExerciseId: null,
          name: activityTitle,
          muscleGroup,
          validatedInCatalog: false,
          repsPerRound: 1,
          extraPartialReps: 0,
          weightValue: null,
          weightUnit: 'kg',
          weightScope: 'bodyweight',
          totalReps: 1,
          effectiveLoadKg: null,
        },
      ];
      freeFormDraft.totals.totalExercises = 1;
      freeFormDraft.totals.totalReps = 1;
    }

    // Apply modality zone stress
    const modZones = buildZoneStressForModality(modality, dur);
    for (const [z, val] of Object.entries(modZones) as Array<[JointLoadZone, number]>) {
      freeFormDraft.loadEstimate.zoneLoad[z] = Math.max(freeFormDraft.loadEstimate.zoneLoad[z], val);
    }

    // Nivel 1: Marca demostrada (distancia + tiempo claramente declarados)
    if (distanceKm && durationMinutes) {
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'demonstrated',
          modality,
          metricKind: 'distance_time',
          exerciseOrActivity: `${labelBase} ${distanceKm} km`,
          label: `${distanceKm} km en ${durationMinutes} min`,
          value: distanceKm,
          unit: 'km',
          secondaryValue: durationMinutes,
          secondaryUnit: 'min',
          comparisonKey: compKey,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    }
    // Nivel 2: Marca de entrenamiento (ritmo min/km, solo comparable con mismo formato/distancia)
    if (paceMinPerKm) {
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'training',
          modality,
          metricKind: 'pace_min_per_km',
          exerciseOrActivity: `${labelBase} ${distanceKm} km`,
          label: `Ritmo medio: ${paceMinPerKm} min/km (${distanceKm} km)`,
          value: paceMinPerKm,
          unit: 'min/km',
          comparisonKey: compKey,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    }
  }

  // --- MODALITY 3: PARTIDO / DEPORTE / MOVILIDAD ---
  else if (modality === 'partido' || modality === 'deporte' || modality === 'movilidad') {
    const sportName = modality === 'movilidad' ? 'Movilidad' : detectSportName(norm);
    const dur = durationMinutes || (modality === 'partido' ? 60 : 30);
    activityTitle =
      modality === 'partido'
        ? `Partido de ${sportName} (${dur} min)`
        : modality === 'deporte'
          ? `Práctica de ${sportName} (${dur} min)`
          : `Movilidad (${dur} min)`;

    if (freeFormDraft.exercises.length === 0) {
      freeFormDraft.exercises = [
        {
          id: `ff-${modality}-1`,
          rawText: params.message,
          catalogExerciseId: null,
          name: activityTitle,
          muscleGroup: modality === 'movilidad' ? 'Full Body' : 'Piernas',
          validatedInCatalog: false,
          repsPerRound: 1,
          extraPartialReps: 0,
          weightValue: null,
          weightUnit: 'kg',
          weightScope: 'bodyweight',
          totalReps: 1,
          effectiveLoadKg: null,
        },
      ];
      freeFormDraft.totals.totalExercises = 1;
      freeFormDraft.totals.totalReps = 1;
    }

    const modZones = buildZoneStressForModality(modality, dur);
    for (const [z, val] of Object.entries(modZones) as Array<[JointLoadZone, number]>) {
      freeFormDraft.loadEstimate.zoneLoad[z] = Math.max(freeFormDraft.loadEstimate.zoneLoad[z], val);
    }
    freeFormDraft.loadEstimate.highStressZones = (
      Object.keys(freeFormDraft.loadEstimate.zoneLoad) as JointLoadZone[]
    ).filter((z) => freeFormDraft.loadEstimate.zoneLoad[z] >= 5);

    // Nivel 2: Marca de entrenamiento (duración del partido / deporte / movilidad)
    proposedMarks.push(
      createMark({
        userId: params.userId,
        tier: 'training',
        modality,
        metricKind: modality === 'movilidad' ? 'mobility_duration_min' : 'match_duration_min',
        exerciseOrActivity: activityTitle,
        label: `${activityTitle}`,
        value: Math.round(dur),
        unit: 'min',
        comparisonKey: `${modality}:${normalizeSlug(sportName)}`,
        dateKey,
        origin,
        captureSource,
        existingMarks,
        idx: markIdx++,
      })
    );
  }

  // --- MODALITY 4: CALISTENIA & PESAS (máximos reales, series continuas, aguantes, 4x6 con X kg) ---
  else {
    // A) Continuous max reps clearly declared (e.g. "hice 18 dominadas seguidas")
    const maxRepsMatch = norm.match(
      /\b(\d{1,3})\s+(dominad[ao]s?|fondos?|flexiones?|muscle\s*ups?|sentadi(?:ll|y)as?)\s+(?:seguidas?|seguidos?|sin parar|al fallo|maximas?|maximos?|estrictas?)\b/
    );
    if (maxRepsMatch) {
      const reps = Number(maxRepsMatch[1]);
      const exWord = maxRepsMatch[2];
      const exLabel = exWord.startsWith('dominad')
        ? 'Dominadas estrictas'
        : exWord.startsWith('fondo')
          ? 'Fondos en paralelas'
          : exWord.startsWith('flexion')
            ? 'Flexiones'
            : exWord.startsWith('sentad')
              ? 'Sentadilla'
              : exWord;
      activityTitle = `${reps} ${exLabel.toLowerCase()} seguidas`;

      if (freeFormDraft.exercises.length === 0) {
        freeFormDraft.exercises = [
          {
            id: 'ff-max-1',
            rawText: params.message,
            catalogExerciseId: exLabel.includes('Dominad') ? 'ex-strict-pullup' : null,
            name: exLabel,
            muscleGroup: exLabel.includes('Dominad') ? 'Espalda' : 'Pecho',
            validatedInCatalog: exLabel.includes('Dominad'),
            repsPerRound: reps,
            extraPartialReps: 0,
            weightValue: null,
            weightUnit: 'kg',
            weightScope: 'bodyweight',
            totalReps: reps,
            effectiveLoadKg: null,
          },
        ];
        freeFormDraft.totals.totalExercises = 1;
        freeFormDraft.totals.totalReps = reps;
      }

      // Nivel 1: Marca demostrada
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'demonstrated',
          modality,
          metricKind: 'max_reps',
          exerciseOrActivity: exLabel,
          label: `${reps} ${exLabel.toLowerCase()} seguidas (marca demostrada)`,
          value: reps,
          unit: 'reps',
          comparisonKey: `max_reps:${normalizeSlug(exLabel)}`,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    }

    // B) Continuous isometric hold (e.g. "aguanté 12 segundos en tuck planche")
    if (holdSeconds && /\b(planche|front lever|handstand|pino|l-?sit|plancha|hollow)\b/.test(norm)) {
      const skillMatch = norm.match(
        /\b((?:tuck|adv(?:anced)?\s+tuck|straddle|half\s*lay|full)?\s*(?:planche|front lever|handstand|l-?sit|plancha))\b/
      );
      const skillName = skillMatch ? skillMatch[1].trim() : 'Isométrico calistenia';
      activityTitle = `${skillName} · ${holdSeconds} s`;
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'demonstrated',
          modality: 'calistenia',
          metricKind: 'max_hold_seconds',
          exerciseOrActivity: skillName,
          label: `${holdSeconds} s continuos en ${skillName}`,
          value: holdSeconds,
          unit: 's',
          comparisonKey: `hold:${normalizeSlug(skillName)}`,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    }

    // C) Weights sets x reps @ load (e.g. "press banca 4x6 con 100 kg" or "120 kg x 1 en press banca")
    const setsRepsWeight = norm.match(
      /\b(\d{1,2})\s*x\s*(\d{1,2})\b.*?\b(\d+(?:[.,]\d+)?)\s*(kg|kilos?|lb|lbs|libras?)\b/
    );
    const singleMaxMatch = norm.match(
      /\b(\d+(?:[.,]\d+)?)\s*(kg|kilos?|lb|lbs|libras?)\s*(?:x\s*1\b|1rm\b|maximo\b|pr\b)/
    );
    const liftName = /\bbanca\b|\bbench\b/.test(norm)
      ? 'Press de banca'
      : /\bsentadi(?:ll|y)a\b|\bsquat\b/.test(norm)
        ? 'Sentadilla'
        : /\bpeso muerto\b|\bdeadlift\b/.test(norm)
          ? 'Peso muerto'
          : 'Ejercicio de fuerza';

    if (singleMaxMatch) {
      const rawVal = Number(singleMaxMatch[1].replace(',', '.'));
      const kg = /lb|libra/i.test(singleMaxMatch[2]) ? round2(rawVal * LB_TO_KG) : rawVal;
      activityTitle = `${liftName} · ${kg} kg × 1`;
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'demonstrated',
          modality: 'pesas',
          metricKind: 'max_weight_kg',
          exerciseOrActivity: liftName,
          label: `1RM demostrado en ${liftName}: ${kg} kg`,
          value: kg,
          unit: 'kg',
          comparisonKey: `1rm:${normalizeSlug(liftName)}`,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );
    } else if (setsRepsWeight) {
      const sets = Number(setsRepsWeight[1]);
      const reps = Number(setsRepsWeight[2]);
      const rawVal = Number(setsRepsWeight[3].replace(',', '.'));
      const kg = /lb|libra/i.test(setsRepsWeight[4]) ? round2(rawVal * LB_TO_KG) : rawVal;
      activityTitle = `${liftName} · ${sets}×${reps} con ${kg} kg`;

      // Nivel 2: Marca de entrenamiento (peso usado en sesión)
      proposedMarks.push(
        createMark({
          userId: params.userId,
          tier: 'training',
          modality: 'pesas',
          metricKind: 'max_weight_kg',
          exerciseOrActivity: liftName,
          label: `${sets}×${reps} con ${kg} kg en ${liftName}`,
          value: kg,
          unit: 'kg',
          secondaryValue: reps,
          secondaryUnit: 'reps',
          comparisonKey: `pesas:${normalizeSlug(liftName)}:${sets}x${reps}`,
          dateKey,
          origin,
          captureSource,
          existingMarks,
          idx: markIdx++,
        })
      );

      // Nivel 3: Estimación Epley (SOLO para pesas con 2..10 reps, rotulada y NUNCA como récord)
      if (reps >= 2 && reps <= 10) {
        const est1Rm = Math.round(kg * (1 + reps / 30));
        proposedMarks.push(
          createMark({
            userId: params.userId,
            tier: 'estimate',
            modality: 'pesas',
            metricKind: 'estimated_1rm_or_load',
            exerciseOrActivity: liftName,
            label: `1RM estimado en ${liftName}: ~${est1Rm} kg (estimación, no es récord)`,
            value: est1Rm,
            unit: 'kg',
            comparisonKey: `est_1rm:${normalizeSlug(liftName)}`,
            dateKey,
            origin,
            captureSource,
            existingMarks,
            idx: markIdx++,
          })
        );
      }
    }
  }

  const hasPendingOutlierConfirmation = proposedMarks.some((m) => m.requiresOutlierConfirmation);
  const engineGuidance = computeAthleteProfileEngineAdjustments(
    [...existingMarks, ...proposedMarks],
    dateKey
  );

  return {
    modality,
    modalityLabel: WORKOUT_MODALITY_LABELS[modality],
    activityTitle,
    distanceKm,
    paceMinPerKm,
    holdSeconds,
    freeFormDraft,
    proposedMarks,
    hasPendingOutlierConfirmation,
    engineGuidance,
  };
}
