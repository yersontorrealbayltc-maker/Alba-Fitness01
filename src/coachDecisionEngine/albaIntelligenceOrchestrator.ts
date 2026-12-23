import type { AttendanceLog, LiftLog, UserProfile, WeightLog, WorkoutRoutine } from '../types.js';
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
} from './index.js';

export type AlbaOrchestratorIntent =
  | 'safety_pain'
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

export function buildCompactEngineContextForPrompt(brief: AutonomousTrainingBrief): string {
  const { longitudinal, periodization, primaryRecommendation, safetyAlerts } = brief;
  const topExercises = longitudinal.exercises
    .slice(0, 5)
    .map(
      (e) =>
        `${e.exerciseName}: ${e.sessionsCount} sesiones, 1RM reciente ${e.observedRecent1RM} kg (mejor ${e.observedBest1RM} kg), estado=${e.stateLabel}, delta=${e.observedDeltaPct}%`
    )
    .join(' | ');

  const weeklySets = Object.entries(longitudinal.current7dSetsByMuscle)
    .map(([mg, s]) => `${mg}:${s}`)
    .join(', ');

  return [
    '=== MOTORES DETERMINISTAS VERIFICADOS DE ALBA 2.0 (FUENTE DE VERDAD, NO CONTRADECIR) ===',
    `Estado longitudinal global: ${longitudinal.overallStateLabel} (confianza: ${longitudinal.confidence}).`,
    `Resumen observado 8 semanas: ${longitudinal.observedSummary}`,
    `Tendencia proyectada (separada de lo observado): ${longitudinal.projectedTrendNote}`,
    `ACWR (EWMA 7d/28d): ${longitudinal.acwr.ratio ?? 'datos insuficientes'} (${longitudinal.acwr.status}).`,
    `Series últimos 7 días por grupo muscular: ${weeklySets || 'sin registros esta semana'}.`,
    `Fase actual: ${periodization.currentPhase} | Fase recomendada: ${periodization.recommendedPhase} (${periodization.phaseLabel}).`,
    `Motivo de fase: ${periodization.transitionReason}`,
    `Decisión principal auditable: [${primaryRecommendation.actionLabel}] (${primaryRecommendation.autonomyTier}) -> ${primaryRecommendation.proposedChange} | Regla: ${primaryRecommendation.ruleApplied}.`,
    `Ejercicios con historial: ${topExercises || 'sin registros suficientes'}.`,
    safetyAlerts.length > 0 ? `ALERTAS DE SEGURIDAD ACTIVAS: ${safetyAlerts.join(' ')}` : 'Alertas de seguridad agudas: ninguna.',
    'REGLAS OBLIGATORIAS DE RIGOR: 1) No inventes datos ni torques numéricos faltantes; si faltan datos, dilo explícitamente. 2) No confundas EMG/series estimadas con medición directa de hipertrofia. 3) Los ligamentos no se entrenan como músculos contráctiles. 4) Ante dolor agudo, nunca diagnostiques lesiones; recomienda pausar y acudir a profesional sanitario.',
  ].join('\n');
}

/**
 * Orchestrates Anatomy, Biomechanics, Sports Math, Progress, and Autonomous Decision engines
 * for ANY user question, ensuring identical truth between Gemini Hybrid and Local Deterministic modes.
 */
export function orchestrateAlbaIntelligenceQuery(input: {
  question: string;
  profile?: Partial<UserProfile> | null;
  routines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weightLogs?: WeightLog[];
  weeklyTargetDays?: number;
}): AlbaOrchestratedResponse {
  const brief = generateAutonomousTrainingBrief(input);
  const q = normalize(input.question);
  const basePromptContext = buildCompactEngineContextForPrompt(brief);
  const usedEngines = ['progressEngine', 'coachDecisionEngine'];

  // 1. Acute pain / injury safety check
  if (/(pinchazo|dolor agudo|lesion|me duele|chasquido|inflamacion|esguince|rotura|tendinitis|tendinopatia)/.test(q)) {
    const anatomyTissue = buildAnatomyCoachSnippet(input.question);
    usedEngines.push('anatomyEngine');
    const answer = [
      'Prioridad de seguridad clínica y diferenciación de tejidos:',
      '• Si hay dolor agudo, pinchazo súbito, inflamación, bloqueo o pérdida de fuerza, detén el ejercicio inmediatamente y acude a un médico o fisioterapeuta deportivo. Alba Intelligence no diagnostica lesiones.',
      anatomyTissue ? `\n${anatomyTissue}` : '',
      `\n• Ajuste inmediato recomendado en tu plan: suspende la carga sobre la zona sintomática y evita forzar rangos dolorosos hasta valoración.`,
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

  // 2. Sports Math & General Math freeform solver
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

  // 3. Variant comparison & Biomechanics
  if (/(compar|vs|versus|diferencia biomecanica|biomecanica|palanca|torque|brazo de momento|perfil de resistencia|barra alta|barra baja|convencional.*sumo|paralelas.*anillas|prona.*supina|mancuerna.*polea)/.test(q)) {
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

  // 4. Anatomy queries (muscles, bones, joints, tendons, ligaments, coverage)
  if (/(anatomia|musculo|musculos|agonista|antagonista|sinergista|estabilizador|tendon|ligamento|articulacion|hueso|insercion|origen|inervacion|cobertura anatomica)/.test(q)) {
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

  // 5. Athlete 8-week progress question
  if (/(8 semanas|ultimas semanas|como voy|progreso|evolucion|estancado|estancamiento)/.test(q)) {
    const { longitudinal } = brief;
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

  // 6. Athlete 1RM query from real history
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

  // 7. Fatigue / Deload question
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

  // 8. Weekly sets per muscle group
  if (/(series semanales|series llevo|cuantas series|volumen semanal|grupo muscular)/.test(q)) {
    const currentEntries = Object.entries(brief.longitudinal.current7dSetsByMuscle);
    const avgEntries = Object.entries(brief.longitudinal.window8Weeks.weeklySetsAverageByMuscle);
    const ans =
      currentEntries.length === 0 && avgEntries.length === 0
        ? 'Datos insuficientes: no hay series registradas en tus últimos 7 días ni en las últimas 8 semanas. Registra tus ejercicios en una sesión para calcular tu volumen por grupo muscular.'
        : [
            'Volumen real por grupo muscular (observado):',
            `• Últimos 7 días: ${currentEntries.length > 0 ? currentEntries.map(([m, s]) => `${m}: ${s} series`).join(', ') : '0 series registradas todavía esta semana'}.`,
            `• Promedio semanal (8 semanas): ${avgEntries.map(([m, s]) => `${m}: ${s} series/sem`).join(', ') || 'sin promedio aún'}.`,
            `• Series efectivas estimadas totales en 8 semanas: ${brief.longitudinal.window8Weeks.estimatedEffectiveSetsTotal} (estimación basada en proximidad al fallo, no medida directa de hipertrofia).`,
          ].join('\n');
    return {
      intent: 'weekly_sets',
      deterministicAnswer: ans,
      promptContextBlock: `${basePromptContext}\n\n${ans}`,
      brief,
      confidence: currentEntries.length > 0 ? 'alta' : 'baja',
      usedEngines,
    };
  }

  // 9. Training phase question
  if (/(en que fase|fase del ciclo|periodizacion|mesociclo|macrociclo)/.test(q)) {
    const { periodization } = brief;
    const ans = [
      `Estado de periodización actual:`,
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

  // 10. Progression readiness question (e.g. "¿estoy listo para subir peso / avanzar a straddle / dominadas lastradas?")
  if (/(listo para|subir peso|subir carga|avanzar|progresion|siguiente nivel|straddle|front lever|planche|muscle.?up|lastrad)/.test(q)) {
    const ladder = findProgressionLadder(input.question);
    const matchingEx = brief.longitudinal.exercises.find((e) =>
      q.includes(normalize(e.exerciseName))
    );
    const decision = matchingEx
      ? brief.decisions.find((d) => d.targetExercise === matchingEx.exerciseName)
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

  // 11. Default autonomous coaching brief
  const ans = [
    `Diagnóstico integrado Alba Intelligence 2.0 (fase: ${brief.periodization.phaseLabel}):`,
    `• ${brief.longitudinal.observedSummary}`,
    `• Decisión principal (${brief.primaryRecommendation.actionLabel}): ${brief.primaryRecommendation.proposedChange}`,
    `• Justificación auditable: ${brief.primaryRecommendation.justification}`,
    `• Siguiente sesión (${brief.nextSession.routineTitle}): ${brief.nextSession.sessionObjective}.`,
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
