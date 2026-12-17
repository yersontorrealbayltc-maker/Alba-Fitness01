import type { IntervalConfig, LiftLog } from '../types.js';

export type SessionIntegrityStatus =
  | 'exploratory_test'
  | 'incomplete'
  | 'review'
  | 'verified';

export function normalizeSessionIntegrityStatus(raw?: string | null): SessionIntegrityStatus {
  if (raw === 'exploratory_test' || raw === 'exploration_test') return 'exploratory_test';
  if (raw === 'incomplete') return 'incomplete';
  if (raw === 'review') return 'review';
  return 'verified';
}

export interface SessionExerciseDescriptor {
  sets?: number;
  restSeconds?: number;
  holdSeconds?: number;
  reps?: string;
}

export interface SessionIntegrityInput {
  elapsedSeconds: number;
  completedSetsCount: number;
  totalPlannedSets: number;
  exerciseCount: number;
  setCheckTimestampsMs: number[];
  usedTimerOrHold?: boolean;
  hasIntervalConfig?: boolean;
  intervalConfig?: IntervalConfig | null;
  exercises?: SessionExerciseDescriptor[];
  plannedIsometricSecondsTotal?: number;
  plannedRestSecondsTotal?: number;
  isShortMobilityOrRecovery?: boolean;
}

export interface SessionIntegrityResult {
  status: SessionIntegrityStatus;
  shouldPersist: boolean;
  requiresReviewConfirmation?: boolean;
  reasonCode:
    | 'valid_session'
    | 'incomplete_session'
    | 'mixed_pacing_or_duration_discrepancy'
    | 'too_short_total_duration'
    | 'rapid_set_tapping'
    | 'no_meaningful_activity';
  title: string;
  explanation: string;
  metrics: {
    elapsedSeconds: number;
    completedSetsCount: number;
    totalPlannedSets: number;
    completionRatio: number;
    averageSetIntervalSec: number | null;
    minRequiredSeconds: number;
    expectedExecutedSeconds: number;
    minConsolidatedSeconds: number;
  };
}

function estimateSessionStructureSeconds(input: SessionIntegrityInput): {
  totalPlannedSets: number;
  expectedFullSeconds: number;
  expectedExecutedSeconds: number;
  minPlausibleSeconds: number;
  minConsolidatedSeconds: number;
} {
  const exerciseList: SessionExerciseDescriptor[] =
    input.exercises && input.exercises.length > 0
      ? input.exercises
      : Array.from({ length: Math.max(1, Math.round(input.exerciseCount || 1)) }, (_, idx) => {
          const count = Math.max(1, Math.round(input.exerciseCount || 1));
          const setsBase = Math.max(1, Math.round((input.totalPlannedSets || count) / count));
          return {
            sets: idx === 0 && input.totalPlannedSets ? Math.max(1, input.totalPlannedSets - setsBase * (count - 1)) : setsBase,
            restSeconds: input.isShortMobilityOrRecovery ? 30 : 60,
            holdSeconds: 0,
          };
        });

  let plannedSetsSum = 0;
  let plannedWorkSec = 0;
  let plannedRestSec = 0;
  let plannedIsoSec = 0;

  for (const ex of exerciseList) {
    const sets = Math.max(1, Math.round(ex.sets || 1));
    const holdSec = Math.max(0, Math.round(ex.holdSeconds || 0));
    const restSec = Math.max(0, Math.min(240, Math.round(ex.restSeconds ?? (input.isShortMobilityOrRecovery ? 25 : 60))));
    plannedSetsSum += sets;
    if (holdSec > 0) {
      plannedIsoSec += sets * holdSec;
      plannedWorkSec += sets * holdSec;
    } else {
      plannedWorkSec += sets * (input.isShortMobilityOrRecovery ? 18 : 16);
    }
    plannedRestSec += Math.max(0, sets - 1) * restSec;
  }

  if (typeof input.plannedIsometricSecondsTotal === 'number' && input.plannedIsometricSecondsTotal > 0) {
    plannedIsoSec = Math.round(input.plannedIsometricSecondsTotal);
    plannedWorkSec = Math.max(plannedWorkSec, plannedIsoSec);
  }
  if (typeof input.plannedRestSecondsTotal === 'number' && input.plannedRestSecondsTotal >= 0) {
    plannedRestSec = Math.round(input.plannedRestSecondsTotal);
  }

  const transitionSeconds = Math.max(0, exerciseList.length - 1) * 35;
  const totalPlannedSets = Math.max(1, input.totalPlannedSets || plannedSetsSum);

  let expectedFullSeconds = plannedWorkSec + Math.round(plannedRestSec * 0.7) + transitionSeconds;
  if (input.intervalConfig && input.intervalConfig.rounds > 0) {
    const ivTotal =
      input.intervalConfig.rounds *
      (Math.max(5, input.intervalConfig.workSeconds) + Math.max(0, input.intervalConfig.restSeconds));
    expectedFullSeconds = Math.max(expectedFullSeconds, ivTotal);
  } else if (input.hasIntervalConfig) {
    expectedFullSeconds = Math.max(expectedFullSeconds, totalPlannedSets * 45);
  }

  const completedSets = Math.max(0, Math.round(input.completedSetsCount || 0));
  const executedRatio =
    completedSets > 0 ? Math.min(1, completedSets / totalPlannedSets) : Math.min(1, 1 / totalPlannedSets);

  const expectedExecutedSeconds = Math.max(
    45,
    Math.round(
      plannedIsoSec > 0 && completedSets > 0
        ? Math.max(
            plannedIsoSec * executedRatio + Math.round(plannedRestSec * executedRatio * 0.5),
            expectedFullSeconds * executedRatio
          )
        : expectedFullSeconds * executedRatio
    )
  );

  const baseFloor =
    input.isShortMobilityOrRecovery || (exerciseList.length === 1 && totalPlannedSets <= 2) ? 45 : 90;

  const isoFloor =
    plannedIsoSec > 0 && completedSets > 0
      ? Math.round(plannedIsoSec * executedRatio * 0.65)
      : 0;

  const minPlausibleSeconds = Math.max(
    baseFloor,
    isoFloor,
    Math.min(240, Math.round(expectedExecutedSeconds * 0.25 + completedSets * 10))
  );

  const minConsolidatedSeconds = Math.max(
    minPlausibleSeconds,
    Math.round(expectedExecutedSeconds * 0.45),
    plannedIsoSec > 0 && completedSets > 0 ? Math.round(plannedIsoSec * executedRatio) : 0
  );

  return {
    totalPlannedSets,
    expectedFullSeconds,
    expectedExecutedSeconds,
    minPlausibleSeconds,
    minConsolidatedSeconds,
  };
}

/**
 * Evaluates workout session integrity dynamically from real exercise count,
 * total sets, programmed rest/isometrics, elapsed seconds, and tapping cadence.
 * Escalates cleanly across 4 tiers:
 * - exploratory_test: rapid UI testing / burst tapping (does NOT count to stats, PRs, streaks)
 * - incomplete: real session stopped before finishing planned work (persists completed work honestly)
 * - review: mixed signals or duration/pacing discrepancy requiring confirmation
 * - verified: duration and execution pacing consistent with session structure
 */
export function evaluateWorkoutSessionIntegrity(
  input: SessionIntegrityInput
): SessionIntegrityResult {
  const elapsedSeconds = Math.max(0, Math.round(input.elapsedSeconds || 0));
  const completedSetsCount = Math.max(0, Math.round(input.completedSetsCount || 0));

  const structure = estimateSessionStructureSeconds(input);
  const completionRatio =
    structure.totalPlannedSets > 0
      ? Math.min(1, Math.round((completedSetsCount / structure.totalPlannedSets) * 100) / 100)
      : 0;

  const sortedTs = [...(input.setCheckTimestampsMs || [])]
    .filter((t) => Number.isFinite(t) && t > 0)
    .sort((a, b) => a - b);

  const deltasSec: number[] = [];
  for (let i = 1; i < sortedTs.length; i++) {
    const delta = (sortedTs[i] - sortedTs[i - 1]) / 1000;
    if (delta >= 0) deltasSec.push(delta);
  }

  const averageSetIntervalSec =
    deltasSec.length > 0
      ? Math.round((deltasSec.reduce((a, b) => a + b, 0) / deltasSec.length) * 10) / 10
      : null;

  const rapidBurstDeltas = deltasSec.filter((d) => d < 4).length;
  const burstRatio = deltasSec.length > 0 ? rapidBurstDeltas / deltasSec.length : 0;

  const metrics = {
    elapsedSeconds,
    completedSetsCount,
    totalPlannedSets: structure.totalPlannedSets,
    completionRatio,
    averageSetIntervalSec,
    minRequiredSeconds: structure.minPlausibleSeconds,
    expectedExecutedSeconds: structure.expectedExecutedSeconds,
    minConsolidatedSeconds: structure.minConsolidatedSeconds,
  };

  // 1. Zero completed sets and no active timer/hold below plausible floor
  if (completedSetsCount === 0 && !input.usedTimerOrHold && elapsedSeconds < structure.minPlausibleSeconds) {
    return {
      status: 'exploratory_test',
      shouldPersist: false,
      reasonCode: 'no_meaningful_activity',
      title: 'Exploración / prueba rápida detectada',
      explanation: `La sesión duró ${elapsedSeconds}s sin series completadas ni temporizador activo (mínimo estimado para esta rutina: ${structure.minPlausibleSeconds}s). No sumará a estadísticas válidas, récords ni rachas.`,
      metrics,
    };
  }

  // 2. Duration far below plausible content floor
  if (elapsedSeconds < structure.minPlausibleSeconds) {
    return {
      status: 'exploratory_test',
      shouldPersist: false,
      reasonCode: 'too_short_total_duration',
      title: 'Exploración / prueba rápida detectada',
      explanation: `Transcurrieron solo ${elapsedSeconds}s para ${completedSetsCount} series registradas (se esperaban al menos ${structure.minPlausibleSeconds}s según tus ejercicios, descansos e isometrías). No sumará a estadísticas válidas, récords ni rachas.`,
      metrics,
    };
  }

  // 3. Burst set tapping without timer/hold (e.g., tapping sets in <6s avg or >=75% <4s burst)
  if (
    completedSetsCount >= 3 &&
    !input.usedTimerOrHold &&
    averageSetIntervalSec !== null &&
    (averageSetIntervalSec < 6 || (deltasSec.length >= 3 && burstRatio >= 0.75 && averageSetIntervalSec < 9))
  ) {
    return {
      status: 'exploratory_test',
      shouldPersist: false,
      reasonCode: 'rapid_set_tapping',
      title: 'Marcado en ráfaga (exploración / prueba rápida)',
      explanation: `Marcaste ${completedSetsCount} series con un ritmo medio de ${averageSetIntervalSec}s sin pausas ni temporizador. No se guardará en asistencia ni alterará tus récords o racha real.`,
      metrics,
    };
  }

  // 4. Incomplete session: real work & plausible pacing, closed before 70% completion (when >=3 sets planned)
  const isClearlyIncomplete =
    (structure.totalPlannedSets >= 3 && completionRatio < 0.7) ||
    (completedSetsCount === 0 && Boolean(input.usedTimerOrHold));

  if (isClearlyIncomplete) {
    return {
      status: 'incomplete',
      shouldPersist: true,
      reasonCode: 'incomplete_session',
      title: `Sesión incompleta (${completedSetsCount}/${structure.totalPlannedSets} series)`,
      explanation: `Completaste ${completedSetsCount} de ${structure.totalPlannedSets} series previstas en ${Math.max(1, Math.round(elapsedSeconds / 60))} min. Se guardará únicamente el trabajo realmente marcado, etiquetado como sesión incompleta.`,
      metrics,
    };
  }

  // 5. Review / doubtful: mixed signals (faster than expected content duration or rushed interval without timer)
  const hasDurationDiscrepancy = elapsedSeconds < structure.minConsolidatedSeconds;
  const hasRushedCadence =
    completedSetsCount >= 3 &&
    !input.usedTimerOrHold &&
    averageSetIntervalSec !== null &&
    averageSetIntervalSec < 14;

  if (hasDurationDiscrepancy || hasRushedCadence) {
    return {
      status: 'review',
      shouldPersist: true,
      requiresReviewConfirmation: true,
      reasonCode: 'mixed_pacing_or_duration_discrepancy',
      title: 'Sesión en revisión (señales mixtas)',
      explanation: hasDurationDiscrepancy
        ? `Registraste ${completedSetsCount}/${structure.totalPlannedSets} series en ${elapsedSeconds}s, por debajo del tiempo habitual esperado (${structure.minConsolidatedSeconds}s considerando descansos/isometrías). Confirma si deseas guardarla marcada «En revisión» o continuar entrenando.`
        : `El intervalo promedio entre series fue de ${averageSetIntervalSec}s sin usar temporizador para los descansos programados. Confirma si deseas guardarla marcada «En revisión» o seguir entrenando.`,
      metrics,
    };
  }

  // 6. Verified session
  return {
    status: 'verified',
    shouldPersist: true,
    reasonCode: 'valid_session',
    title: 'Sesión verificada',
    explanation: 'Duración, pausas y volumen coherentes con la estructura real de la rutina.',
    metrics,
  };
}

export function isDuplicateLiftLogForSession(
  candidate: {
    exerciseName: string;
    dateKey: string;
    sets: number;
    reps: number;
    weightKg: number;
    routineTitle: string;
  },
  existingLiftLogs: LiftLog[]
): boolean {
  const normName = candidate.exerciseName.trim().toLowerCase();
  const expectedNotePrefix = `desde rutina "${candidate.routineTitle.trim().toLowerCase()}"`;
  return existingLiftLogs.some((log) => {
    if (log.dateKey !== candidate.dateKey) return false;
    if (log.exerciseName.trim().toLowerCase() !== normName) return false;
    const noteMatch = (log.notes || '').trim().toLowerCase().includes(expectedNotePrefix);
    if (!noteMatch) return false;
    return (
      log.sets === candidate.sets &&
      log.reps === candidate.reps &&
      Math.abs((log.weightKg || 0) - (candidate.weightKg || 0)) < 0.05
    );
  });
}

export interface DiscouragementDetectionResult {
  detected: boolean;
  category: 'exhaustion' | 'pain_alert' | 'discouragement' | 'none';
  matchedCue?: string;
}

const PAIN_PATTERNS: RegExp[] = [
  /\bme duele\b/i,
  /\bdolor agudo\b/i,
  /\bpunzante\b/i,
  /\bmolestia fuerte\b/i,
  /\bme lesion[ée]\b/i,
  /\btir[óo]n\b/i,
];

const DISCOURAGEMENT_PATTERNS: RegExp[] = [
  /\bya no puedo\b/i,
  /\bno puedo m[áa]s\b/i,
  /\bno doy m[áa]s\b/i,
  /\bme rindo\b/i,
  /\bdejarlo\b/i,
  /\bno sirvo\b/i,
  /\bme pesa demasiado\b/i,
  /\bme pesa mucho\b/i,
];

const EXHAUSTION_PATTERNS: RegExp[] = [
  /\bestoy (?:muy )?cansad[oa]\b/i,
  /\bestoy agotad[oa]\b/i,
  /\bestoy reventad[oa]\b/i,
  /\bestoy fundid[oa]\b/i,
  /\bsin energ[íi]a\b/i,
  /\bfatigad[oa]\b/i,
  /\bmuy pesado\b/i,
];

const CLAUSE_BREAK_RE =
  /[.,;:!?()\n]|\b(?:pero|aunque|sino|porque|pues|mientras|cuando|y)\b/gi;

const NEGATION_PREFIX_RE =
  /(?:^|[\s"'¿¡])(?:ya\s+no|no|sin|tampoco|nunca|jam[áa]s|para\s+nada|nada\s+de|nada|cero|ni)(?:\s+(?:me|te|se|nos|le|les|lo|la|estoy|estaba|est[áa]s?|es|era|son|tengo|ten[íi]a|siento|sent[íi]a|siente|noto|nota|hay|hubo|queda|qued[óo]|voy\s+a|va\s+a|quiero|pienso|sigo|creo\s+que|parece(?:\s+que)?|sentirme|sentirse|estar|tener|ning[úu]n[oa]?|nada(?:\s+de)?|un|una|algo\s+de|tan|muy|que)){0,4}\s*$/i;

function isCueNegatedInClause(text: string, matchIndex: number): boolean {
  const before = text.slice(0, Math.max(0, matchIndex));
  let lastBreakEnd = 0;
  CLAUSE_BREAK_RE.lastIndex = 0;
  let sepMatch: RegExpExecArray | null;
  while ((sepMatch = CLAUSE_BREAK_RE.exec(before)) !== null) {
    lastBreakEnd = sepMatch.index + sepMatch[0].length;
  }
  const clauseBefore = before.slice(lastBreakEnd);
  return NEGATION_PREFIX_RE.test(clauseBefore);
}

function findFirstNonNegatedCue(
  text: string,
  patterns: RegExp[]
): string | null {
  for (const re of patterns) {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const globalRe = new RegExp(re.source, flags);
    for (const match of text.matchAll(globalRe)) {
      const idx = match.index ?? 0;
      if (!isCueNegatedInClause(text, idx)) {
        return match[0];
      }
    }
  }
  return null;
}

/**
 * Detects explicit user expressions of exhaustion, discouragement, or joint pain
 * so the silent Mini Coach 3D only activates proactively when empathy/safety matters.
 */
export function detectExhaustionOrDiscouragement(
  text: string
): DiscouragementDetectionResult {
  const clean = (text || '').trim();
  if (clean.length < 3) {
    return { detected: false, category: 'none' };
  }

  const painCue = findFirstNonNegatedCue(clean, PAIN_PATTERNS);
  if (painCue) {
    return { detected: true, category: 'pain_alert', matchedCue: painCue };
  }

  const discouragementCue = findFirstNonNegatedCue(clean, DISCOURAGEMENT_PATTERNS);
  if (discouragementCue) {
    return {
      detected: true,
      category: 'discouragement',
      matchedCue: discouragementCue,
    };
  }

  const exhaustionCue = findFirstNonNegatedCue(clean, EXHAUSTION_PATTERNS);
  if (exhaustionCue) {
    return {
      detected: true,
      category: 'exhaustion',
      matchedCue: exhaustionCue,
    };
  }

  return { detected: false, category: 'none' };
}
