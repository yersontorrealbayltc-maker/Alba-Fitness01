import type {
  AlbaCoachMemory,
  AttendanceLog,
  LiftLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types.js';
import {
  buildAnatomyCoachSnippet,
  getAnatomyCoverageReport,
} from '../anatomyEngine/index.js';
import { buildBiomechanicsCoachSnippet } from '../biomechanicsEngine/index.js';
import { solveFreeformSportsMathQuery } from '../sportsMath/index.js';
import {
  findProgressionLadder,
  generateAutonomousTrainingBrief,
  type AutonomousTrainingBrief,
  type CalendarInstanceOverride,
  type MissedSessionReason,
} from './index.js';

export type AlbaOrchestratorIntent =
  | 'safety_pain'
  | 'missed_session_reschedule'
  | 'sports_math'
  | 'variant_comparison'
  | 'biomechanics'
  | 'anatomy'
  | 'progress_8w'
  | 'one_rm'
  | 'fatigue'
  | 'weekly_sets'
  | 'phase'
  | 'progression_readiness'
  | 'autonomous_brief';

export interface AlbaOrchestratedResponse {
  intent: AlbaOrchestratorIntent;
  deterministicAnswer: string;
  promptContextBlock: string;
  brief: AutonomousTrainingBrief;
  confidence: 'alta' | 'media' | 'baja';
  usedEngines: string[];
}

function normalize(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function inferMissReasonFromQuestion(q: string): MissedSessionReason {
  if (/(enferm|fiebre|gripe|resfriado|malestar|virus)/.test(q)) return 'illness';
  if (/(dolor|lesion|molest|pinchazo|contractura)/.test(q)) return 'pain_or_injury';
  if (/(descanso voluntario|quise descansar|me tome libre)/.test(q)) return 'voluntary_rest';
  if (/(trabajo|viaje|ocupad|sin tiempo|no pude|falte|perdi)/.test(q)) return 'busy';
  return 'unknown';
}

export function buildCompactEngineContextForPrompt(brief: AutonomousTrainingBrief): string {
  const {
    canonicalTruth,
    calendar,
    reschedulePlan,
    longitudinal,
    periodization,
    primaryRecommendation,
    safetyAlerts,
    conflictsResolved,
  } = brief;

  const topExercises = longitudinal.exercises
    .slice(0, 5)
    .map(
      (e) =>
        `${e.exerciseName}: ${e.sessionsCount} sesiones, 1RM reciente ${e.observedRecent1RM} kg (mejor ${e.observedBest1RM} kg), estado=${e.stateLabel}, delta=${e.observedDeltaPct}%`
    )
    .join(' | ');

  const weightedMuscles = canonicalTruth.muscleVolumeModel.last7Days
    .slice(0, 6)
    .map(
      (m) =>
        `${m.muscleOrGroup}:${m.directSets} directas/${m.totalWeightedSets} ponderadas`
    )
    .join(', ');

  const programLine = canonicalTruth.activeProgram
    ? `${canonicalTruth.activeProgram.title} (v${canonicalTruth.programVersion}, ${canonicalTruth.activeProgram.disciplineId}, ${canonicalTruth.activeProgram.daysPerWeek} d/sem)`
    : 'ningún programa activo guardado';

  const goalLine = canonicalTruth.profile.goal
    ? canonicalTruth.profile.goal
    : 'NO DEFINIDO EN PERFIL (prohibido asumir hipertrofia o fuerza por defecto)';

  const lines = [
    `=== MOTORES DETERMINISTAS VERIFICADOS DE ALBA ${brief.engineVersion} (FUENTE DE VERDAD ÚNICA, NO CONTRADECIR) ===`,
    `Objetivo del perfil: ${goalLine} | Nivel: ${canonicalTruth.profile.level ?? 'no definido'} | Programa activo: ${programLine}.`,
    `Calendario de hoy (${calendar.referenceDateKey}, ${calendar.timeZone}): ${calendar.todayResolution.reason}`,
    `Semana actual (${calendar.weekStartDateKey}–${calendar.weekEndDateKey}): ${calendar.completedCount} completadas, ${calendar.plannedRemainingCount} pendientes, ${calendar.missedCount} omitidas, ${calendar.rescheduledCount} reprogramadas.`,
    reschedulePlan.hasMissedSessions && reschedulePlan.recommendedOption
      ? `Replanificación sugerida (requiere confirmación): ${reschedulePlan.recommendedOption.label} — ${reschedulePlan.recommendedOption.whatMoves} ${reschedulePlan.recommendedOption.whatStays}`
      : 'Replanificación de microciclo: calendario al día, sin omisiones pendientes.',
    `Estado longitudinal global: ${longitudinal.overallStateLabel} (confianza: ${longitudinal.confidence}).`,
    `Resumen observado 8 semanas: ${longitudinal.observedSummary}`,
    `Ventanas reales: 7d=${canonicalTruth.timeWindows.d7.sessionsCount} ses/${canonicalTruth.timeWindows.d7.totalSets} series | 28d=${canonicalTruth.timeWindows.d28.sessionsCount} ses | 56d=${canonicalTruth.timeWindows.d56.sessionsCount} ses | 84d=${canonicalTruth.timeWindows.d84.sessionsCount} ses.`,
    `Tendencia proyectada (separada de lo observado): ${longitudinal.projectedTrendNote}`,
    `ACWR (EWMA 7d/28d): ${longitudinal.acwr.ratio ?? 'datos insuficientes'} (${longitudinal.acwr.status}).`,
    `Volumen últimos 7 días (estimación ponderada configurable 1.0/0.5/0.25): ${weightedMuscles || 'sin registros esta semana'}.`,
    `Fase actual: ${periodization.currentPhase} | Fase recomendada: ${periodization.recommendedPhase} (${periodization.phaseLabel}).`,
    `Motivo de fase: ${periodization.transitionReason}`,
    `Decisión principal auditable: [${primaryRecommendation.actionLabel}] (${primaryRecommendation.autonomyTier}) -> ${primaryRecommendation.proposedChange} | Regla: ${primaryRecommendation.ruleApplied}.`,
    `Ejercicios con historial cronológico real: ${topExercises || 'sin registros suficientes'}.`,
    conflictsResolved.length > 0
      ? `Conflictos resueltos automáticamente (seguridad/fatiga prevalecen): ${conflictsResolved.map((c) => c.reason).join(' | ')}`
      : 'Conflictos entre motores: ninguno.',
    brief.missingData.length > 0
      ? `Datos faltantes declarados: ${brief.missingData.join(' ')}`
      : 'Integridad de datos: perfil e historial completos (cero registros sintéticos).',
    safetyAlerts.length > 0
      ? `ALERTAS DE SEGURIDAD ACTIVAS: ${safetyAlerts.join(' ')}`
      : 'Alertas de seguridad agudas: ninguna.',
    'REGLAS OBLIGATORIAS DE RIGOR: 1) No inventes datos ni torques numéricos faltantes; si faltan datos o falta el objetivo del perfil, dilo explícitamente. 2) No confundas EMG ni series ponderadas estimadas con medición directa de hipertrofia. 3) Los ligamentos no se entrenan como músculos contráctiles. 4) Ante dolor agudo, nunca diagnostiques lesiones; recomienda pausar y acudir a profesional sanitario. 5) Nunca dupliques volumen ni sobrescribas sesiones históricas al reprogramar.',
  ];

  return lines.join('\n');
}

/**
 * Orchestrates Canonical Truth, Microcycle Calendar, Rescheduler, Anatomy, Biomechanics,
 * Sports Math, Progress, and Autonomous Decision engines for ANY user question,
 * ensuring identical truth between Gemini Hybrid and Local Deterministic modes.
 */
export function orchestrateAlbaIntelligenceQuery(input: {
  question: string;
  uid?: string;
  profile?: Partial<UserProfile> | null;
  trainingPrograms?: TrainingProgramRecord[];
  routines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weightLogs?: WeightLog[];
  coachMemory?: AlbaCoachMemory | null;
  weeklyTargetDays?: number;
  referenceDateKey?: string;
  timeZone?: string;
  calendarOverrides?: CalendarInstanceOverride[];
  restDayCodes?: string[];
  reportedMissReason?: MissedSessionReason;
  remainingAvailableDaysThisWeek?: number;
}): AlbaOrchestratedResponse {
  const q = normalize(input.question);
  const inferredMissReason =
    input.reportedMissReason ?? inferMissReasonFromQuestion(q);

  const brief = generateAutonomousTrainingBrief({
    ...input,
    reportedMissReason: inferredMissReason,
  });

  const basePromptContext = buildCompactEngineContextForPrompt(brief);
  const usedEngines = ['canonicalAthleteTruth', 'calendarRescheduler', 'progressEngine', 'coachDecisionEngine'];

  // 1. Acute pain / injury safety check (absolute priority)
  if (
    /(pinchazo|dolor agudo|lesion|me duele|chasquido|inflamacion|esguince|rotura|tendinitis|tendinopatia)/.test(
      q
    )
  ) {
    const anatomyTissue = buildAnatomyCoachSnippet(input.question);
    usedEngines.push('anatomyEngine');
    const answer = [
      'Prioridad de seguridad clínica y diferenciación de tejidos:',
      '• Si hay dolor agudo, pinchazo súbito, inflamación, bloqueo o pérdida de fuerza, detén el ejercicio inmediatamente y acude a un médico o fisioterapeuta deportivo. Alba Intelligence no diagnostica lesiones.',
      anatomyTissue ? `\n${anatomyTissue}` : '',
      '\n• Ajuste inmediato recomendado en tu plan: suspende la carga sobre la zona sintomática y evita forzar rangos dolorosos hasta valoración. Si había una sesión atrasada esta semana, no se intenta recuperar hasta que estés libre de síntomas.',
    ]
      .filter(Boolean)
      .join('\n');

    return {
      intent: 'safety_pain',
      deterministicAnswer: answer,
      promptContextBlock: `${basePromptContext}\n\n${answer}`,
      brief,
      confidence: 'alta',
      usedEngines,
    };
  }

  // 2. Missed-session / microcycle rescheduling query
  if (
    /(falte|no pude entrenar|perdi la sesion|sesion perdida|sesion atrasada|reprogramar|replanificar|mover mi sesion|me salte|no entrene ayer|hoy me toca|que me toca hoy)/.test(
      q
    )
  ) {
    const { calendar, reschedulePlan } = brief;
    const lines: string[] = [
      `Estado real de tu calendario (${calendar.referenceDateKey}):`,
      `• ${calendar.todayResolution.reason}`,
    ];

    if (reschedulePlan.hasMissedSessions && reschedulePlan.recommendedOption) {
      const rec = reschedulePlan.recommendedOption;
      lines.push(
        `• Sesiones omitidas detectadas esta semana: ${reschedulePlan.missedInstances.map((m) => `${m.routineTitle} (${m.dateKey})`).join(', ')}.`,
        `• Opción recomendada (${rec.label}): ${rec.explanation}`,
        `• Qué se mueve: ${rec.whatMoves}`,
        `• Qué se mantiene: ${rec.whatStays}`,
        `• Qué se combina o descarta: ${rec.whatCombinesOrDrops}`,
        '• Garantía de seguridad: no se duplica volumen semanal, no se alteran registros históricos y el ajuste requiere tu confirmación en Entrenamiento > Hoy.'
      );
      if (reschedulePlan.insufficientDataNotice) {
        lines.push(`• Nota de datos: ${reschedulePlan.insufficientDataNotice}`);
      }
    } else {
      lines.push(
        '• No detecto sesiones omitidas pendientes en tu microciclo actual. Si hoy no puedes entrenar, puedes confirmar el ajuste desde Entrenamiento > Hoy para replanificar sin duplicar carga.'
      );
    }

    const ans = lines.join('\n');
    return {
      intent: 'missed_session_reschedule',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: 'alta',
      usedEngines,
    };
  }

  // 3. Sports Math & General Math freeform solver
  const mathSolution = solveFreeformSportsMathQuery(input.question);
  if (mathSolution.matched) {
    usedEngines.push('sportsMath');
    return {
      intent: 'sports_math',
      deterministicAnswer: mathSolution.formattedAnswer,
      promptContextBlock: `${basePromptContext}\n\nCálculo verificado por sportsMath:\n${mathSolution.formattedAnswer}`,
      brief,
      confidence: 'alta',
      usedEngines,
    };
  }

  // 4. Variant comparison & Biomechanics
  if (
    /(compar|vs|versus|diferencia biomecanica|biomecanica|palanca|torque|brazo de momento|perfil de resistencia|barra alta|barra baja|convencional.*sumo|paralelas.*anillas|prona.*supina|mancuerna.*polea)/.test(
      q
    )
  ) {
    const bioSnippet = buildBiomechanicsCoachSnippet(input.question);
    const anatSnippet = buildAnatomyCoachSnippet(input.question);
    if (bioSnippet) {
      usedEngines.push('biomechanicsEngine');
      if (anatSnippet) usedEngines.push('anatomyEngine');
      const combined = anatSnippet ? `${bioSnippet}\n\n${anatSnippet}` : bioSnippet;
      return {
        intent: /(compar|vs|versus|diferencia)/.test(q) ? 'variant_comparison' : 'biomechanics',
        deterministicAnswer: combined,
        promptContextBlock: `${basePromptContext}\n\nAnálisis biomecánico verificado:\n${combined}`,
        brief,
        confidence: 'alta',
        usedEngines,
      };
    }
  }

  // 5. Anatomy queries (muscles, bones, joints, tendons, ligaments, coverage)
  if (
    /(anatomia|musculo|musculos|agonista|antagonista|sinergista|estabilizador|tendon|ligamento|articulacion|hueso|insercion|origen|inervacion|cobertura anatomica)/.test(
      q
    )
  ) {
    usedEngines.push('anatomyEngine');
    if (/cobertura|cuantos musculos|cuantas estructuras/.test(q)) {
      const report = getAnatomyCoverageReport();
      const ans = [
        'Auditoría verificable del Motor Anatómico de Alba:',
        `• Estructuras totales validadas: ${report.validatedStructuresCount}/${report.totalStructures} (${report.validatedPct}%).`,
        `• Músculos: ${report.musclesCount} (${report.superficialMusclesCount} superficiales y ${report.deepMusclesCount} profundos) cubriendo ${report.coveredRegions.length}/16 regiones (${report.regionCoveragePct}%).`,
        `• Huesos: ${report.bonesCount} | Articulaciones: ${report.jointsCount} | Tendones: ${report.tendonsCount} | Ligamentos: ${report.ligamentsCount}.`,
        `• Referencias rotas: ${report.brokenReferences.length} | IDs duplicados: ${report.duplicateIds.length}.`,
      ].join('\n');
      return {
        intent: 'anatomy',
        deterministicAnswer: ans,
        promptContextBlock: `${basePromptContext}\n\n${ans}`,
        brief,
        confidence: 'alta',
        usedEngines,
      };
    }
    const anatSnippet = buildAnatomyCoachSnippet(input.question);
    if (anatSnippet) {
      return {
        intent: 'anatomy',
        deterministicAnswer: anatSnippet,
        promptContextBlock: `${basePromptContext}\n\nAnálisis anatómico verificado:\n${anatSnippet}`,
        brief,
        confidence: 'alta',
        usedEngines,
      };
    }
  }

  // 6. Athlete 8-week progress question
  if (/(8 semanas|ultimas semanas|como voy|progreso|evolucion|estancado|estancamiento)/.test(q)) {
    const { longitudinal, canonicalTruth } = brief;
    const topExLines =
      longitudinal.exercises.length > 0
        ? longitudinal.exercises
            .slice(0, 4)
            .map(
              (e) =>
                `• ${e.exerciseName}: ${e.stateLabel} (${e.sessionsCount} sesiones, 1RM reciente ${e.observedRecent1RM} kg, cambio observado ${e.observedDeltaPct >= 0 ? '+' : ''}${e.observedDeltaPct}%).`
            )
            .join('\n')
        : '• Datos insuficientes por ejercicio: aún no hay levantamientos registrados.';

    const ans = [
      `Evaluación longitudinal real (últimas 8 semanas — confianza ${longitudinal.confidence}):`,
      `• ${longitudinal.observedSummary}`,
      `• Ventanas observadas: 7d (${canonicalTruth.timeWindows.d7.sessionsCount} ses, ${canonicalTruth.timeWindows.d7.totalSets} series) | 28d (${canonicalTruth.timeWindows.d28.sessionsCount} ses) | 56d (${canonicalTruth.timeWindows.d56.sessionsCount} ses).`,
      topExLines,
      `• ${longitudinal.projectedTrendNote}`,
      `• Acción recomendada (${brief.primaryRecommendation.actionLabel}): ${brief.primaryRecommendation.proposedChange}`,
    ].join('\n');

    return {
      intent: 'progress_8w',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: longitudinal.confidence,
      usedEngines,
    };
  }

  // 7. Athlete 1RM query from real history
  if (/(mi 1rm|cual es mi rm|1rm actual|fuerza maxima|mi marca)/.test(q)) {
    const matchedEx = brief.longitudinal.exercises.find((e) =>
      q.includes(normalize(e.exerciseName))
    );
    const list = matchedEx ? [matchedEx] : brief.longitudinal.exercises.slice(0, 4);
    if (list.length === 0) {
      const ans =
        'Datos insuficientes para calcular tu 1RM actual desde tu historial: todavía no tienes series registradas con peso y repeticiones. Puedes indicarme una marca como "1RM con 80 kg x 6 reps" o registrar tu primera sesión.';
      return {
        intent: 'one_rm',
        deterministicAnswer: ans,
        promptContextBlock: `${basePromptContext}\n\n${ans}`,
        brief,
        confidence: 'baja',
        usedEngines,
      };
    }
    const ans = [
      '1RM estimado desde tus registros reales (modelo auto-seleccionado Brzycki/Epley/Lombardi según rango de repeticiones):',
      ...list.map(
        (e) =>
          `• ${e.exerciseName}: 1RM reciente estimado ${e.observedRecent1RM} kg (mejor histórico ${e.observedBest1RM} kg, última marca ${e.observedLatestWeightKg} kg × ${e.observedLatestReps} reps el ${e.lastObservedDate}).`
      ),
      '• Limitación: es una estimación matemática para dosificar porcentajes (80–85%), no un máximo levantado en competición.',
    ].join('\n');
    return {
      intent: 'one_rm',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: 'alta',
      usedEngines,
    };
  }

  // 8. Fatigue / Deload question
  if (/(fatiga|descarga|deload|cansado|recuperacion|sobreentren)/.test(q)) {
    const { longitudinal, periodization } = brief;
    const ans = [
      `Evaluación de fatiga y recuperación (confianza ${longitudinal.confidence}):`,
      `• Sesiones fatigadas en 8 semanas: ${longitudinal.window8Weeks.fatiguedSessionsCount} de ${longitudinal.window8Weeks.sessionsCount} (${longitudinal.window8Weeks.fatigueRatioPct}%).`,
      `• Relación carga aguda/crónica (EWMA ACWR 7d/28d): ${longitudinal.acwr.ratio ?? 'datos insuficientes'} (${longitudinal.acwr.status.replace(/_/g, ' ')}).`,
      `• Veredicto del motor de periodización: ${periodization.recommendedPhase === 'descarga' ? 'Sí conviene una semana de descarga controlada.' : 'No hay señal de sobrecarga crítica para descarga obligatoria ahora.'} ${periodization.transitionReason}`,
      `• Pauta práctica: ${periodization.weeklyVolumeGuideline}`,
    ].join('\n');
    return {
      intent: 'fatigue',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: longitudinal.confidence,
      usedEngines,
    };
  }

  // 9. Weekly sets per muscle group (direct + configurable weighted model)
  if (/(series semanales|series llevo|cuantas series|volumen semanal|grupo muscular)/.test(q)) {
    const currentEntries = Object.entries(brief.longitudinal.current7dSetsByMuscle);
    const avgEntries = Object.entries(brief.longitudinal.window8Weeks.weeklySetsAverageByMuscle);
    const weighted7d = brief.canonicalTruth.muscleVolumeModel.last7Days.slice(0, 6);
    const ans =
      currentEntries.length === 0 && avgEntries.length === 0
        ? 'Datos insuficientes: no hay series registradas en tus últimos 7 días ni en las últimas 8 semanas. Registra tus ejercicios en una sesión para calcular tu volumen por grupo muscular.'
        : [
            'Volumen real por grupo muscular (observado):',
            `• Últimos 7 días (series directas por grupo): ${currentEntries.length > 0 ? currentEntries.map(([m, s]) => `${m}: ${s} series`).join(', ') : '0 series registradas todavía esta semana'}.`,
            weighted7d.length > 0
              ? `• Estimación anatómica ponderada 7d (agonista 1.0 / sinergista 0.5 / estabilizador 0.25): ${weighted7d.map((w) => `${w.muscleOrGroup}: ${w.totalWeightedSets} (${w.directSets} directas)`).join(', ')}.`
              : '',
            `• Promedio semanal (8 semanas): ${avgEntries.map(([m, s]) => `${m}: ${s} series/sem`).join(', ') || 'sin promedio aún'}.`,
            `• Aclaración metodológica: ${brief.canonicalTruth.muscleVolumeModel.coefficients.note}`,
          ]
            .filter(Boolean)
            .join('\n');
    return {
      intent: 'weekly_sets',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: currentEntries.length > 0 ? 'alta' : 'baja',
      usedEngines,
    };
  }

  // 10. Training phase question
  if (/(en que fase|fase del ciclo|periodizacion|mesociclo|macrociclo)/.test(q)) {
    const { periodization } = brief;
    const ans = [
      'Estado de periodización actual:',
      `• Fase vigente: ${periodization.currentPhase} | Fase recomendada: ${periodization.phaseLabel}.`,
      `• Fundamento con tus datos: ${periodization.transitionReason}`,
      `• Zona de esfuerzo objetivo: ${periodization.targetRirBand}.`,
      `• Guía de volumen: ${periodization.weeklyVolumeGuideline}`,
      `• Siguiente hito: ${periodization.nextMilestone}`,
    ].join('\n');
    return {
      intent: 'phase',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: brief.longitudinal.confidence,
      usedEngines,
    };
  }

  // 11. Progression readiness question
  if (
    /(listo para|subir peso|subir carga|avanzar|progresion|siguiente nivel|straddle|front lever|planche|muscle.?up|lastrad)/.test(
      q
    )
  ) {
    const ladder = findProgressionLadder(input.question);
    const matchingEx = brief.longitudinal.exercises.find((e) =>
      q.includes(normalize(e.exerciseName))
    );
    const decision = matchingEx
      ? brief.decisions.find((d) => d.targetExercise === matchingEx.exerciseName) ||
        brief.primaryRecommendation
      : brief.primaryRecommendation;

    const lines = [
      'Evaluación objetiva de preparación para progresar:',
      matchingEx
        ? `• Historial observado en ${matchingEx.exerciseName}: ${matchingEx.sessionsCount} sesiones, estado "${matchingEx.stateLabel}", última marca ${matchingEx.observedLatestWeightKg} kg × ${matchingEx.observedLatestReps} reps${matchingEx.observedLatestHoldSeconds > 0 ? ` / ${matchingEx.observedLatestHoldSeconds} s` : ''}.`
        : '• No hay registros directos de ese ejercicio exacto en tu historial; uso tus métricas generales y criterios objetivos de la escalera técnica.',
      decision
        ? `• Decisión del motor autónomo (${decision.actionLabel} — confianza ${decision.confidence}): ${decision.proposedChange} (${decision.justification})`
        : '',
    ];

    if (brief.conflictsResolved.length > 0) {
      lines.push(`• Resolución de prioridades: ${brief.conflictsResolved[0].reason}`);
    }

    if (ladder) {
      lines.push(`• Escalera técnica (${ladder.title}):`);
      for (const step of ladder.steps.slice(0, 4)) {
        lines.push(`  ${step.level}. ${step.name} — Criterio de avance: ${step.advanceCriteria}`);
      }
    }

    const ans = lines.filter(Boolean).join('\n');
    return {
      intent: 'progression_readiness',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: matchingEx ? matchingEx.confidence : 'media',
      usedEngines,
    };
  }

  // 12. Default autonomous coaching brief
  const ans = [
    `Diagnóstico integrado Alba Intelligence ${brief.engineVersion} (fase: ${brief.periodization.phaseLabel}):`,
    `• ${brief.longitudinal.observedSummary}`,
    `• Calendario hoy: ${brief.calendar.todayResolution.reason}`,
    `• Decisión principal (${brief.primaryRecommendation.actionLabel}): ${brief.primaryRecommendation.proposedChange}`,
    `• Justificación auditable: ${brief.primaryRecommendation.justification}`,
    `• Próximo hito: ${brief.nextProgressionMilestone}`,
  ].join('\n');

  return {
    intent: 'autonomous_brief',
    deterministicAnswer: ans,
    promptContextBlock: `${basePromptContext}\n\n${ans}`,
    brief,
    confidence: brief.longitudinal.confidence,
    usedEngines,
  };
}
