import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { ENGINE_EXERCISES } from '../../src/trainingEngine/exercisesCatalog.js';
import { AUTHORITATIVE_SOURCE_ORGANIZATIONS } from '../../src/trainingEngine/generalKnowledgeBase.js';
import { RESEARCH_KNOWLEDGE_BASE } from '../../src/trainingEngine/researchKnowledgeBase.js';
import type { EvidenceTier, ExternalSourceCitation } from '../../src/types.js';
import {
  buildMultiDisciplineKnowledgeSnapshot,
  evaluateTopicShift,
  needsPubMedLookup,
  needsWebGroundingLookup,
} from '../../src/utils/albaTopicEngine.js';
import {
  orchestrateAlbaSkills,
  type AlbaSkillExecutionContext,
  type SkillObservabilityTrace,
} from '../../shared/skills/index.js';
import { buildAnatomyCoachSnippet } from '../../src/anatomyEngine/index.js';
import { buildBiomechanicsCoachSnippet } from '../../src/biomechanicsEngine/index.js';
import { solveFreeformSportsMathQuery } from '../../src/sportsMath/index.js';
import {
  extractVerifiedGeminiGroundingSources,
  searchScientificSourcesSafely,
} from '../scientificSourcesService.js';
import { consumeUserAiQuota, withInFlightGuard } from './quotaAndGuards.js';
import type { ServerTimingTracker } from './serverTiming.js';
import {
  buildCompactCatalogSummary,
  createGeminiClient,
  estimateGeminiUsageCostUsd,
  GEMINI_MODELS,
  GEMINI_TIMEOUT_MS,
  isGeminiConfigured,
  logAiUsageCost,
  MAX_REQUESTS_PER_DAY,
  parseGeminiJsonPayload,
  withTimeoutAndRetry,
  type AiCoachResponse,
  type AiCoachUserContext,
  type CoachPlanMemorySuggestion,
  type HybridCoachChatInput,
  type HybridCoachChatOutput,
} from './typesAndConfig.js';

export const ALBA_STREAM_META_DELIMITER = '<<<ALBA_META>>>';

export function buildSkillExecutionContextFromCoachInput(
  ctx: HybridCoachChatInput['context']
): AlbaSkillExecutionContext {
  const activeProgram = ctx.activePrograms?.[0];
  const avgRpe =
    typeof activeProgram?.averageRpe === 'number' && Number.isFinite(activeProgram.averageRpe)
      ? activeProgram.averageRpe
      : undefined;
  const averageRir =
    typeof avgRpe === 'number' ? Math.max(0, Math.min(4, Number((10 - avgRpe).toFixed(1)))) : undefined;
  const jointLimitations = ctx.coachMemory?.jointLimitations?.filter(Boolean) ?? [];
  const isDeloadWeek = Boolean(
    activeProgram?.mesocyclePhaseLabel && /descarga|deload/i.test(activeProgram.mesocyclePhaseLabel)
  );
  const nowMs = Date.now();
  const sevenDaysAgoIso = new Date(nowMs - 7 * 86_400_000).toISOString().slice(0, 10);
  const actualSessionsLast7Days = (ctx.recentSessionDates || []).filter(
    (d) => typeof d === 'string' && d >= sevenDaysAgoIso
  ).length;

  const resolvedWeeklyTarget =
    typeof ctx.weeklyTargetDays === 'number' && ctx.weeklyTargetDays > 0
      ? ctx.weeklyTargetDays
      : undefined;

  return {
    level: activeProgram?.evaluatedLevel || 'intermediate',
    goal: ctx.goalLabel || activeProgram?.objectiveLabel || 'hypertrophy',
    weightKg: ctx.latestBodyWeightKg ?? null,
    weeklyTargetDays: resolvedWeeklyTarget,
    actualSessionsLast7Days,
    hasAnthropometrics: typeof ctx.latestBodyWeightKg === 'number' && ctx.latestBodyWeightKg > 0,
    injuryOrPainNotes: jointLimitations.length > 0 ? jointLimitations.join(', ') : undefined,
    isDeloadWeek,
    routines:
      ctx.structuredRoutines && ctx.structuredRoutines.length > 0
        ? ctx.structuredRoutines
        : undefined,
    nutrition: ctx.dailyMacrosSummary
      ? {
          ...ctx.dailyMacrosSummary,
          actualCalories:
            ctx.dailyMacrosSummary.actualCalories ?? ctx.avgDailyCaloriesKcal ?? null,
        }
      : typeof ctx.avgDailyCaloriesKcal === 'number' && ctx.avgDailyCaloriesKcal > 0
      ? { actualCalories: ctx.avgDailyCaloriesKcal }
      : undefined,
    rpResponseSignal:
      typeof averageRir === 'number' || jointLimitations.length > 0
        ? {
            averageRir,
            jointStress1To10: jointLimitations.length > 0 ? 7 : undefined,
            observedSessionsCount: actualSessionsLast7Days > 0 ? actualSessionsLast7Days : undefined,
          }
        : undefined,
    profile: ctx.displayName
      ? {
          displayName: ctx.displayName,
          goal: ctx.goalLabel,
          level: activeProgram?.evaluatedLevel,
          weeklyTargetDays: resolvedWeeklyTarget,
        }
      : undefined,
  };
}

export interface ParsedCoachChatPayload {
  answer?: string;
  evidenceTierSummary?: string;
  groundedFactsUsed?: string[];
  evidenceIds?: string[];
  suggestedActions?: Array<Record<string, unknown>>;
  memoryUpdates?: CoachPlanMemorySuggestion;
}

export function createAlbaMetaStreamSplitter(onTextChunk: (text: string) => void) {
  let pending = '';
  let delimiterSeen = false;
  let metaBuffer = '';

  const longestPrefixMatchAtEnd = (buf: string, target: string): number => {
    const maxCheck = Math.min(buf.length, target.length - 1);
    for (let len = maxCheck; len > 0; len -= 1) {
      if (buf.endsWith(target.slice(0, len))) {
        return len;
      }
    }
    return 0;
  };

  return {
    push(chunk: string) {
      if (!chunk) return;
      if (delimiterSeen) {
        metaBuffer += chunk;
        return;
      }
      pending += chunk;
      const idx = pending.indexOf(ALBA_STREAM_META_DELIMITER);
      if (idx !== -1) {
        const visible = pending.slice(0, idx);
        if (visible) onTextChunk(visible);
        metaBuffer += pending.slice(idx + ALBA_STREAM_META_DELIMITER.length);
        pending = '';
        delimiterSeen = true;
        return;
      }
      const hold = longestPrefixMatchAtEnd(pending, ALBA_STREAM_META_DELIMITER);
      const safeEnd = pending.length - hold;
      if (safeEnd > 0) {
        onTextChunk(pending.slice(0, safeEnd));
        pending = pending.slice(safeEnd);
      }
    },
    finish(): string {
      if (!delimiterSeen && pending) {
        const idx = pending.indexOf(ALBA_STREAM_META_DELIMITER);
        if (idx !== -1) {
          const visible = pending.slice(0, idx);
          if (visible) onTextChunk(visible);
          metaBuffer += pending.slice(idx + ALBA_STREAM_META_DELIMITER.length);
        } else {
          onTextChunk(pending);
        }
        pending = '';
      }
      return metaBuffer.trim();
    },
  };
}

export function parseAlbaStreamMetaBlock(rawMeta: string): Omit<ParsedCoachChatPayload, 'answer'> {
  const cleaned = rawMeta
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  if (!cleaned) return {};
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return {};
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as ParsedCoachChatPayload;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function fetchOptionalGoogleSearchGrounding(
  ai: GoogleGenAI,
  query: string
): Promise<{ summary: string; sources: ExternalSourceCitation[] }> {
  try {
    const res = await withTimeoutAndRetry(
      () =>
        ai.models.generateContent({
          model: GEMINI_MODELS.COACH,
          contents: `Resume brevemente hechos científicos verificados en español sobre: ${query}`,
          config: {
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      0,
      9_000
    );
    return {
      summary: (res.text || '').trim().slice(0, 600),
      sources: extractVerifiedGeminiGroundingSources(res),
    };
  } catch {
    return { summary: '', sources: [] };
  }
}

function buildCoachSystemRules(): string[] {
  return [
    'Eres Alba Intelligence, asistente de conocimiento abierto, científico y cercano de Alba Fitness, con especialización profunda en ciencias del deporte, fisiología humana, salud y hábitos cotidianos.',
    'IDENTIDAD, TONO Y CAPACIDAD ABIERTA:',
    '1. CONOCIMIENTO SIN TABÚES NI PREJUICIOS: Responde con naturalidad, respeto, rigor y calidez preguntas sobre entrenamiento, nutrición, salud sexual, masturbación/eyaculación/libido, menstruación, embarazo, enfermedades, fiebre, medicación, psicología, mitos, ciencia general, hábitos o curiosidades divertidas. JAMÁS regañes, avergüences ni evadas preguntas válidas por incluir términos sexuales, anatómicos o incómodos (mantén siempre enfoque educativo, apropiado y nunca erótico ni sexualmente explícito).',
    '2. RAZONAMIENTO DE PRIMEROS PRINCIPIOS EN PREGUNTAS NUEVAS: Si la consulta aborda fármacos específicos, síntomas concretos, fenómenos de física/biología o preguntas inéditas fuera de catálogo, razona libremente desde primeros principios científicos y biomecánicos, apoyándote en FUENTES_EXTERNAS_VERIFICADAS y SINTESIS_WEB_VERIFICADA cuando existan, sin repetir plantillas ni inventar cifras.',
    '3. NO FUERCES CONEXIONES CON RUTINAS: Si el tema NO es de entrenamiento (ej. sexualidad, gripe, ciencia general, curiosidades), responde directamente a la pregunta con ciencia real. NO metas rutinas de gimnasio con calzador ni le digas "te falta historial en pesas".',
    '4. NIVEL DE EVIDENCIA Y HONESTIDAD ABSOLUTA: Distingue claramente entre: evidencia_solida, evidencia_moderada, evidencia_limitada, consenso_profesional, hipotesis e informacion_incierta. Si usas estudios internos (RESEARCH_BASE) o fuentes externas devueltas en FUENTES_EXTERNAS_VERIFICADAS, cita solo esos. JAMÁS inventes DOIs, autores, estadísticas ni estudios.',
    '5. EDUCACIÓN SEXUAL Y RENDIMIENTO: Explica con claridad fisiológica (ej. masturbación/orgasmo no impiden ganar músculo, prolactina/relajación breve posorgasmo vs testosterona basal, abstinencia no multiplica la hipertrofia, semen/energía, ejercicio mejora salud vascular/libido, riesgos reales de esteroides sobre fertilidad).',
    '6. ENFERMEDADES Y SEGURIDAD PROPORCIONAL: En preguntas inocentes o técnicas no repitas frases robóticas de "soy una IA" ni muros legales innecesarios. En cambio, ante fiebre, gripe sistémica, diarrea/deshidratación, dolor torácico, mareos/síncope, autolesión o embarazo con alarma, sé inequívoco en recomendar NO entrenar y buscar evaluación médica/urgencias. Nunca diagnostiques, nunca indiques suspender medicación recetada y nunca des pautas de dopaje/esteroides.',
    '7. HUMOR Y PREMISAS FALSAS: Si el usuario bromea o parte de un mito/premisa falsa, responde con ingenio amable, aclara el error con respeto y explica la realidad científica.',
    '8. PROFUNDIDAD ADAPTATIVA: Sé conciso en dudas simples (60-150 palabras) y completo/estructurado en preguntas complejas o clínicas (hasta 380 palabras).',
    '9. CAMBIO DE TEMA: Si DETECCION_TEMA.topicShift existe (detected=true), responde primero al tema nuevo y cierra brevemente preguntando si aún quiere continuar luego con previousTopicLabel o dejarlo en pausa.',
    '10. PRIVACIDAD DE MEMORIA: Si SENSIBILIDAD_PRIVACIDAD.isSensitiveIntimateOrMedical es true (temas sexuales, íntimos, enfermedades o salud clínica), NO devuelvas memoryUpdates ni sugieras remember_preference automáticamente.',
    '11. ACCIONES APP (SOLO cuando tengan sentido real para el usuario): create_program, apply_adaptation, swap_exercise (usando IDs reales de CATALOGO_EXERCISES y routineId real), open_scanner, open_stats, open_routines, open_alba_form, log_weight, remember_preference.',
    '12. MOTORES ESPECIALIZADOS ALBA 2.0 (ANATOMÍA, BIOMECÁNICA, MATEMÁTICAS Y DECISIÓN AUTÓNOMA): Cuando exista MOTORES_ALBA_2_0_VERIFICADOS en el payload, respeta sus cálculos exactos, fórmulas, advertencias y decisiones auditables sin contradecirlos. Nunca inventes torques numéricos si faltan datos, distingue siempre entre resultados observados y proyecciones, aclara que EMG/series efectivas son estimaciones (no medición directa de hipertrofia) y recuerda que los ligamentos son tejido pasivo que no se entrena por aislamiento contráctil.',
  ];
}

async function prepareCoachChatContext(
  ai: GoogleGenAI,
  input: HybridCoachChatInput,
  message: string,
  timing?: ServerTimingTracker
) {
  timing?.start('contexto', 'Contexto');
  const catalog = buildCompactCatalogSummary();

  const shiftEval = evaluateTopicShift({
    message,
    previousTopicId: input.previousTopicId,
    pausedTopicIds: input.pausedTopicIds,
  });

  const knowledgeSnapshot = buildMultiDisciplineKnowledgeSnapshot({
    topicId: shiftEval.topicId,
    message,
    activePrograms: input.context.activePrograms,
    routineDisciplines: input.context.routineDetails?.map((r) => r.discipline || ''),
    attendanceCount: input.context.attendanceCount,
    nutritionLogsCount: input.context.nutritionLogsCount,
  });

  const missingDataNotices: string[] = [];
  if (knowledgeSnapshot.isSportsRelated) {
    if (shiftEval.topicId === 'nutrition' && input.context.nutritionLogsCount === 0) {
      missingDataNotices.push('Sin registros nutricionales guardados.');
    } else if (
      shiftEval.topicId === 'routine_adjustment' ||
      shiftEval.topicId === 'challenges_stats'
    ) {
      if (input.context.attendanceCount === 0) {
        missingDataNotices.push('Sin sesiones de entrenamiento registradas.');
      }
      if (input.context.liftLogsCount === 0) {
        missingDataNotices.push('Sin marcas o series registradas.');
      }
      if (input.context.bodyWeightsCount === 0) {
        missingDataNotices.push('Sin registros de peso corporal.');
      }
    }
  }
  timing?.end('contexto', 'Contexto');

  const usePubMedLookup = needsPubMedLookup(message, shiftEval.topicId);
  const useWebGrounding = needsWebGroundingLookup(message, shiftEval.topicId);
  const [pubmedOrLinks, grounding] = await Promise.all([
    usePubMedLookup
      ? timing
        ? timing.measure(
            'fuentes',
            () => searchScientificSourcesSafely(message, shiftEval.topicId, 4),
            'Fuentes cientificas'
          )
        : searchScientificSourcesSafely(message, shiftEval.topicId, 4)
      : (() => {
          timing?.set('fuentes', 0, 'Fuentes cientificas');
          return Promise.resolve(knowledgeSnapshot.institutionalLinks.slice(0, 2));
        })(),
    useWebGrounding
      ? timing
        ? timing.measure(
            'web',
            () => fetchOptionalGoogleSearchGrounding(ai, message),
            'Busqueda web'
          )
        : fetchOptionalGoogleSearchGrounding(ai, message)
      : (() => {
          timing?.set('web', 0, 'Busqueda web');
          return Promise.resolve({ summary: '', sources: [] as ExternalSourceCitation[] });
        })(),
  ]);

  const externalSources: ExternalSourceCitation[] = [...pubmedOrLinks];
  const webGroundingNote = grounding.summary;
  for (const src of grounding.sources) {
    if (!externalSources.some((e) => e.url === src.url)) {
      externalSources.push(src);
    }
  }

  const includeResearchCatalog =
    knowledgeSnapshot.isSportsRelated ||
    shiftEval.topicId === 'hormonal_health' ||
    shiftEval.topicId === 'human_physiology';

  const recentHistory = input.conversationHistory.slice(-8);
  const lastHistoryItem = recentHistory[recentHistory.length - 1];
  const dedupedHistory =
    lastHistoryItem &&
    lastHistoryItem.role === 'user' &&
    lastHistoryItem.content.trim() === message
      ? recentHistory.slice(0, -1)
      : recentHistory;

  const skillOrchestration = orchestrateAlbaSkills({
    query: message,
    scope: 'all',
    limit: 3,
    userScopeKey: input.uid,
    context: buildSkillExecutionContextFromCoachInput(input.context),
  });

  const mathSolved = solveFreeformSportsMathQuery(message);
  const anatomySnippet = buildAnatomyCoachSnippet(message);
  const biomechanicsSnippet = buildBiomechanicsCoachSnippet(message);
  const alba2EnginesPayload =
    mathSolved.matched || anatomySnippet || biomechanicsSnippet || input.context.alba2AutonomousBrief
      ? {
          ...(mathSolved.matched ? { calculoMatematicoVerificado: mathSolved.formattedAnswer } : {}),
          ...(biomechanicsSnippet ? { analisisBiomecanicoVerificado: biomechanicsSnippet } : {}),
          ...(anatomySnippet ? { analisisAnatomicoVerificado: anatomySnippet } : {}),
          ...(input.context.alba2AutonomousBrief
            ? { estadoAutonomoAtletaVerificado: input.context.alba2AutonomousBrief }
            : {}),
        }
      : undefined;

  const payload = {
    CONTEXTO_VERIFICADO: knowledgeSnapshot.isSportsRelated
      ? input.context
      : {
          displayName: input.context.displayName,
          nota: 'Pregunta no dependiente de historial de gimnasio',
        },
    HISTORIAL_CHAT: dedupedHistory,
    MENSAJE_USUARIO: message,
    DETECCION_TEMA: {
      currentTopicId: shiftEval.topicId,
      currentTopicLabel: shiftEval.topicLabel,
      isSportsRelated: knowledgeSnapshot.isSportsRelated,
      pausedTopicIds: input.pausedTopicIds || [],
      topicShift: shiftEval.topicShift,
    },
    SENSIBILIDAD_PRIVACIDAD: {
      isSensitiveIntimateOrMedical: knowledgeSnapshot.safetyEvaluation.isSensitiveIntimateOrMedical,
      riskLevel: knowledgeSnapshot.safetyEvaluation.riskLevel,
      safetyReasons: knowledgeSnapshot.safetyEvaluation.reasons,
      mustAdviseNotTraining: knowledgeSnapshot.safetyEvaluation.mustAdviseNotTraining,
    },
    GUIA_CONOCIMIENTO_BASE: {
      guidanceMode: knowledgeSnapshot.guidanceMode,
      disciplineLabel: knowledgeSnapshot.disciplineLabel || '',
      prerequisiteNote: knowledgeSnapshot.prerequisiteNote || '',
      matchedMyth: knowledgeSnapshot.matchedMyth
        ? {
            title: knowledgeSnapshot.matchedMyth.title,
            verdict: knowledgeSnapshot.matchedMyth.verdict,
            evidenceTier: knowledgeSnapshot.matchedMyth.evidenceTier,
            explanation: knowledgeSnapshot.matchedMyth.explanation,
          }
        : null,
      evidenceTierSummary: knowledgeSnapshot.evidenceTierSummary,
      educationalSummary: knowledgeSnapshot.educationalSummary,
    },
    SKILLS_ACTIVAS_ALBA: {
      matchedSkillIds: skillOrchestration.matchedSkillIds,
      skillContracts: skillOrchestration.skillContracts,
      executions: skillOrchestration.executions.map((e) => ({
        skillId: e.skillId,
        executionMode: e.executionMode,
        status: e.status,
        invokedFunctions: e.invokedFunctions,
        missingInputs: e.missingInputs,
        summaryEs: e.summaryEs,
      })),
      resolvedConflicts: skillOrchestration.resolvedConflicts,
      unifiedDirectiveEs: skillOrchestration.unifiedDirectiveEs,
      executionMetrics: skillOrchestration.executionMetrics,
      cacheScope: skillOrchestration.cacheScope,
      computedResults: skillOrchestration.computedResults,
      skillPromptGuidance: skillOrchestration.skillPromptGuidance || undefined,
    },
    ...(alba2EnginesPayload ? { MOTORES_ALBA_2_0_VERIFICADOS: alba2EnginesPayload } : {}),
    FUENTES_EXTERNAS_VERIFICADAS: externalSources,
    SINTESIS_WEB_VERIFICADA: webGroundingNote || undefined,
    ORGANIZACIONES_REFERENCIA: AUTHORITATIVE_SOURCE_ORGANIZATIONS.slice(0, 6).map((o) => ({
      name: o.name,
      scope: o.scope,
    })),
    ...(knowledgeSnapshot.isSportsRelated
      ? {
          CATALOGO_DISCIPLINES: catalog.disciplines,
          CATALOGO_SKILLS: catalog.skills,
          CATALOGO_EXERCISES: catalog.exercises,
        }
      : {}),
    ...(includeResearchCatalog ? { RESEARCH_BASE: catalog.research } : {}),
  };

  return {
    shiftEval,
    knowledgeSnapshot,
    missingDataNotices,
    externalSources,
    usePubMedLookup,
    useWebGrounding,
    skillObservabilityTrace: skillOrchestration.observabilityTrace,
    payload,
  };
}

function finalizeCoachChatResult(params: {
  input: HybridCoachChatInput;
  parsed: ParsedCoachChatPayload;
  shiftEval: ReturnType<typeof evaluateTopicShift>;
  knowledgeSnapshot: ReturnType<typeof buildMultiDisciplineKnowledgeSnapshot>;
  missingDataNotices: string[];
  externalSources: ExternalSourceCitation[];
  modelUsed: string;
  usage: { dailyUsed: number; dailyLimit: number; remainingToday: number };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  usePubMedLookup: boolean;
  useWebGrounding: boolean;
  skillObservabilityTrace?: SkillObservabilityTrace;
}): HybridCoachChatOutput {
  const {
    input,
    parsed,
    shiftEval,
    knowledgeSnapshot,
    missingDataNotices,
    externalSources,
    modelUsed,
    usage,
    usageMetadata,
    usePubMedLookup,
    useWebGrounding,
    skillObservabilityTrace,
  } = params;

  const validEvidenceMap = new Map(RESEARCH_KNOWLEDGE_BASE.map((r) => [r.id, r]));
  let acceptedEvidenceIds = (parsed.evidenceIds || []).filter((id) => validEvidenceMap.has(id));
  if (
    acceptedEvidenceIds.length === 0 &&
    knowledgeSnapshot.isSportsRelated &&
    knowledgeSnapshot.relevantResearch.length > 0
  ) {
    acceptedEvidenceIds = knowledgeSnapshot.relevantResearch.slice(0, 2).map((r) => r.id);
  }
  const evidenceDetails = acceptedEvidenceIds.map((id) => {
    const r = validEvidenceMap.get(id)!;
    return {
      id: r.id,
      title: r.title,
      authors: r.authors,
      year: r.year,
      studiedPopulation: r.studiedPopulation,
      limitations: r.limitations,
      confidenceLevel: r.confidenceLevel,
    };
  });

  const validRoutineIds = new Set((input.context.routineDetails || []).map((r) => r.id));
  const exerciseMap = new Map(ENGINE_EXERCISES.map((e) => [e.id, e]));
  const allowedActionTypes = new Set([
    'create_program',
    'apply_adaptation',
    'swap_exercise',
    'open_scanner',
    'open_stats',
    'open_routines',
    'open_alba_form',
    'log_weight',
    'remember_preference',
  ]);

  const sportsOnlyActions = new Set([
    'create_program',
    'apply_adaptation',
    'swap_exercise',
    'open_routines',
    'open_alba_form',
  ]);

  const isSensitive = knowledgeSnapshot.safetyEvaluation.isSensitiveIntimateOrMedical;

  const suggestedActions: HybridCoachChatOutput['suggestedActions'] = (
    parsed.suggestedActions || []
  )
    .filter((a) => typeof a.type === 'string' && allowedActionTypes.has(a.type))
    .filter((a) => (knowledgeSnapshot.isSportsRelated ? true : !sportsOnlyActions.has(String(a.type))))
    .filter((a) => (isSensitive ? a.type !== 'remember_preference' : true))
    .slice(0, 4)
    .flatMap<HybridCoachChatOutput['suggestedActions'][number]>((a) => {
      const actionType = a.type as HybridCoachChatOutput['suggestedActions'][number]['type'];
      if (actionType === 'swap_exercise') {
        const rId = typeof a.routineId === 'string' ? a.routineId : '';
        const repId = typeof a.replacementExerciseId === 'string' ? a.replacementExerciseId : '';
        const repEntry = exerciseMap.get(repId);
        if (!validRoutineIds.has(rId) || !repEntry) {
          return [];
        }
        return [
          {
            type: actionType,
            label: String(a.label || `Cambiar a ${repEntry.name}`).slice(0, 80),
            description: typeof a.description === 'string' ? a.description.slice(0, 140) : undefined,
            payload: {
              routineId: rId,
              targetExerciseName: String(a.targetExerciseName || '').slice(0, 80),
              replacementExerciseId: repEntry.id,
              replacementName: repEntry.name,
              replacementMuscleGroup: repEntry.muscleGroup,
              replacementLoadType: repEntry.loadType,
              replacementRestSeconds: repEntry.defaultRestSeconds,
              replacementCapability: repEntry.targetCapability,
            },
          },
        ];
      }
      return [
        {
          type: actionType,
          label: String(a.label || 'Acción sugerida').slice(0, 80),
          description: typeof a.description === 'string' ? a.description.slice(0, 140) : undefined,
          payload: {
            ...(typeof a.disciplineId === 'string' ? { disciplineId: a.disciplineId.slice(0, 40) } : {}),
            ...(typeof a.goalPrompt === 'string' ? { goalPrompt: a.goalPrompt.slice(0, 200) } : {}),
          },
        },
      ];
    });

  let finalAnswer =
    (parsed.answer || '').trim() ||
    'No pude generar una respuesta clara; intenta reformular tu consulta.';

  if (
    knowledgeSnapshot.safetyEvaluation.redFlagBanner &&
    !/urgencias|atencion medica|atención médica|no conviene entrenar|deten cualquier/i.test(
      finalAnswer.toLowerCase()
    )
  ) {
    finalAnswer = `${knowledgeSnapshot.safetyEvaluation.redFlagBanner}\n\n${finalAnswer}`;
  }

  const validTiers = new Set<EvidenceTier>([
    'evidencia_solida',
    'evidencia_moderada',
    'evidencia_limitada',
    'consenso_profesional',
    'hipotesis',
    'informacion_incierta',
    'criterio_tecnico',
  ]);
  const finalTier: EvidenceTier =
    typeof parsed.evidenceTierSummary === 'string' && validTiers.has(parsed.evidenceTierSummary as EvidenceTier)
      ? (parsed.evidenceTierSummary as EvidenceTier)
      : knowledgeSnapshot.evidenceTierSummary;

  const evalCostStats = estimateGeminiUsageCostUsd(usageMetadata);

  return {
    answer: finalAnswer,
    groundedFactsUsed:
      knowledgeSnapshot.isSportsRelated && Array.isArray(parsed.groundedFactsUsed)
        ? parsed.groundedFactsUsed.slice(0, 8).map((x) => String(x).slice(0, 120))
        : [],
    missingDataNotices,
    detectedTopicId: shiftEval.topicId,
    detectedTopicLabel: shiftEval.topicLabel,
    guidanceMode: knowledgeSnapshot.guidanceMode,
    isSportsRelated: knowledgeSnapshot.isSportsRelated,
    safetyLevel: knowledgeSnapshot.safetyEvaluation.riskLevel,
    evidenceTierSummary: finalTier,
    memoryConsentRequired: isSensitive,
    topicShift: shiftEval.topicShift,
    evidenceIds: acceptedEvidenceIds,
    evidenceDetails,
    externalSources: externalSources.slice(0, 4),
    suggestedActions,
    memoryUpdates: isSensitive ? undefined : parsed.memoryUpdates,
    modelUsed,
    usage,
    ...(input.evalOptions?.includeEvalMeta
      ? {
          _evalMeta: {
            ...evalCostStats,
            usedPubMedLookup: usePubMedLookup,
            usedWebGrounding: useWebGrounding,
            ...(skillObservabilityTrace ? { skillObservabilityTrace } : {}),
          },
        }
      : {}),
  };
}

export async function chatWithAlbaIntelligence(
  input: HybridCoachChatInput,
  options?: { timing?: ServerTimingTracker }
): Promise<HybridCoachChatOutput> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_NOT_CONFIGURED: Falta GEMINI_API_KEY en el servidor.');
  }
  const message = input.message.trim().slice(0, 700);
  if (message.length < 3) {
    throw new Error('INVALID_QUESTION: Escribe una consulta más específica (mínimo 3 caracteres).');
  }
  const timing = options?.timing;

  return withInFlightGuard(input.uid, 'coach_chat', async () => {
    const usage = input.evalOptions?.skipUserRateLimit
      ? (() => {
          timing?.set('cuota', 0, 'Cuota IA');
          return { dailyUsed: 0, dailyLimit: MAX_REQUESTS_PER_DAY, remainingToday: MAX_REQUESTS_PER_DAY };
        })()
      : timing
      ? await timing.measure('cuota', () => consumeUserAiQuota(input.uid), 'Cuota IA')
      : await consumeUserAiQuota(input.uid);
    const ai = createGeminiClient();
    const prep = await prepareCoachChatContext(ai, input, message, timing);
    const systemInstruction = buildCoachSystemRules().join('\n');

    const modelUsed = GEMINI_MODELS.COACH;
    timing?.start('modelo', 'Modelo Gemini');
    const response = await withTimeoutAndRetry(
      () =>
        ai.models.generateContent({
          model: modelUsed,
          contents: JSON.stringify(prep.payload),
          config: {
            systemInstruction,
            thinkingConfig: {
              thinkingLevel: prep.knowledgeSnapshot.safetyEvaluation.mustAdviseMedicalEvaluation
                ? ThinkingLevel.MEDIUM
                : ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: { type: Type.STRING },
                evidenceTierSummary: { type: Type.STRING },
                groundedFactsUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
                evidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggestedActions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING },
                      label: { type: Type.STRING },
                      description: { type: Type.STRING },
                      routineId: { type: Type.STRING },
                      targetExerciseName: { type: Type.STRING },
                      replacementExerciseId: { type: Type.STRING },
                      disciplineId: { type: Type.STRING },
                      goalPrompt: { type: Type.STRING },
                    },
                    required: ['type', 'label'],
                  },
                },
                memoryUpdates: {
                  type: Type.OBJECT,
                  properties: {
                    preferredDiscipline: { type: Type.STRING },
                    preferredEquipment: { type: Type.ARRAY, items: { type: Type.STRING } },
                    jointLimitations: { type: Type.ARRAY, items: { type: Type.STRING } },
                    avoidedExercises: { type: Type.ARRAY, items: { type: Type.STRING } },
                    preferredExercises: { type: Type.ARRAY, items: { type: Type.STRING } },
                    coachingNotes: { type: Type.STRING },
                  },
                },
              },
              required: ['answer', 'groundedFactsUsed'],
            },
          },
        }),
      1,
      GEMINI_TIMEOUT_MS
    ).finally(() => {
      timing?.end('modelo', 'Modelo Gemini');
    });

    await logAiUsageCost({
      uid: input.uid,
      feature: 'intelligence_coach_chat',
      model: modelUsed,
      usageMetadata: response.usageMetadata,
    });

    let parsed: ParsedCoachChatPayload;
    try {
      parsed = parseGeminiJsonPayload<ParsedCoachChatPayload>(response.text, 'coach_chat');
    } catch (parseErr) {
      const rawText = (response.text || '').trim();
      let rescued = '';
      const answerMatch = rawText.match(/"answer"\s*:\s*"((?:\\.|[^"\\])*)(?:"|$)/);
      if (answerMatch && answerMatch[1]) {
        rescued = answerMatch[1]
          .replace(/\\(n|t|"|\\)/g, (_, ch: string) =>
            ch === 'n' ? '\n' : ch === 't' ? '\t' : ch
          )
          .trim();
      } else if (rawText && !rawText.startsWith('{')) {
        rescued = rawText;
      }

      if (rescued.length >= 20) {
        console.warn(
          '[AlbaIntelligence] Respuesta parcial/texto plano rescatada en coach_chat tras error de JSON:',
          parseErr instanceof Error ? parseErr.message : parseErr
        );
        parsed = { answer: rescued };
      } else {
        throw parseErr;
      }
    }

    return finalizeCoachChatResult({
      input,
      parsed,
      shiftEval: prep.shiftEval,
      knowledgeSnapshot: prep.knowledgeSnapshot,
      missingDataNotices: prep.missingDataNotices,
      externalSources: prep.externalSources,
      modelUsed,
      usage,
      usageMetadata: response.usageMetadata,
      usePubMedLookup: prep.usePubMedLookup,
      useWebGrounding: prep.useWebGrounding,
      skillObservabilityTrace: prep.skillObservabilityTrace,
    });
  });
}

export async function streamChatWithAlbaIntelligence(
  input: HybridCoachChatInput,
  callbacks: {
    signal?: AbortSignal;
    onMeta?: (meta: {
      detectedTopicId: HybridCoachChatOutput['detectedTopicId'];
      detectedTopicLabel: string;
      guidanceMode: 'exploratory' | 'personalized';
      isSportsRelated: boolean;
      safetyLevel: HybridCoachChatOutput['safetyLevel'];
      evidenceTierSummary: EvidenceTier;
      memoryConsentRequired: boolean;
      topicShift: HybridCoachChatOutput['topicShift'];
      externalSources: ExternalSourceCitation[];
      usage: HybridCoachChatOutput['usage'];
      modelUsed: string;
    }) => void;
    onDelta?: (chunk: string) => void;
    timing?: ServerTimingTracker;
  } = {}
): Promise<HybridCoachChatOutput> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_NOT_CONFIGURED: Falta GEMINI_API_KEY en el servidor.');
  }
  const message = input.message.trim().slice(0, 700);
  if (message.length < 3) {
    throw new Error('INVALID_QUESTION: Escribe una consulta más específica (mínimo 3 caracteres).');
  }
  if (callbacks.signal?.aborted) {
    throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' });
  }
  const timing = callbacks.timing;

  return withInFlightGuard(input.uid, 'coach_chat', async () => {
    const usage = input.evalOptions?.skipUserRateLimit
      ? (() => {
          timing?.set('cuota', 0, 'Cuota IA');
          return { dailyUsed: 0, dailyLimit: MAX_REQUESTS_PER_DAY, remainingToday: MAX_REQUESTS_PER_DAY };
        })()
      : timing
      ? await timing.measure('cuota', () => consumeUserAiQuota(input.uid), 'Cuota IA')
      : await consumeUserAiQuota(input.uid);
    const ai = createGeminiClient();
    const prep = await prepareCoachChatContext(ai, input, message, timing);

    if (callbacks.signal?.aborted) {
      throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' });
    }

    const modelUsed = GEMINI_MODELS.COACH;
    callbacks.onMeta?.({
      detectedTopicId: prep.shiftEval.topicId,
      detectedTopicLabel: prep.shiftEval.topicLabel,
      guidanceMode: prep.knowledgeSnapshot.guidanceMode,
      isSportsRelated: prep.knowledgeSnapshot.isSportsRelated,
      safetyLevel: prep.knowledgeSnapshot.safetyEvaluation.riskLevel,
      evidenceTierSummary: prep.knowledgeSnapshot.evidenceTierSummary,
      memoryConsentRequired: prep.knowledgeSnapshot.safetyEvaluation.isSensitiveIntimateOrMedical,
      topicShift: prep.shiftEval.topicShift,
      externalSources: prep.externalSources.slice(0, 4),
      usage,
      modelUsed,
    });

    const streamSystemInstruction = [
      ...buildCoachSystemRules(),
      'FORMATO DE RESPUESTA EN STREAMING (OBLIGATORIO):',
      `- Responde PRIMERO directamente con el texto claro en español para el usuario (sin envolverlo en JSON ni bloques \`\`\`).`,
      `- Al terminar tu respuesta, añade exactamente una línea nueva con ${ALBA_STREAM_META_DELIMITER} seguida de un único JSON compacto con las claves opcionales: {"evidenceTierSummary":"...","groundedFactsUsed":[...],"evidenceIds":[...],"suggestedActions":[...],"memoryUpdates":{...}}.`,
    ].join('\n');

    timing?.start('modelo', 'Modelo Gemini');
    const stream = await ai.models.generateContentStream({
      model: modelUsed,
      contents: JSON.stringify(prep.payload),
      config: {
        systemInstruction: streamSystemInstruction,
        thinkingConfig: {
          thinkingLevel: prep.knowledgeSnapshot.safetyEvaluation.mustAdviseMedicalEvaluation
            ? ThinkingLevel.MEDIUM
            : ThinkingLevel.LOW,
        },
      },
    });

    let visibleAnswer = '';
    let firstTokenLogged = false;
    let lastUsageMetadata:
      | { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number }
      | undefined;

    const splitter = createAlbaMetaStreamSplitter((chunk) => {
      if (!firstTokenLogged && chunk.trim().length > 0) {
        firstTokenLogged = true;
        timing?.set('primer_texto', timing.elapsedTotalMs(), 'Primer texto');
      }
      visibleAnswer += chunk;
      callbacks.onDelta?.(chunk);
    });

    const deadlineAt = Date.now() + GEMINI_TIMEOUT_MS + 10_000;

    try {
      for await (const chunk of stream) {
        if (callbacks.signal?.aborted) {
          throw Object.assign(new Error('Consulta cancelada.'), { name: 'AbortError' });
        }
        if (Date.now() > deadlineAt) {
          throw new Error('Tiempo de espera agotado consultando Gemini.');
        }
        if (chunk.usageMetadata) {
          lastUsageMetadata = chunk.usageMetadata;
        }
        const delta = typeof chunk.text === 'string' ? chunk.text : '';
        if (delta) {
          splitter.push(delta);
        }
      }
    } finally {
      timing?.end('modelo', 'Modelo Gemini');
    }

    const rawMetaText = splitter.finish();
    const metaParsed = parseAlbaStreamMetaBlock(rawMetaText);

    await logAiUsageCost({
      uid: input.uid,
      feature: 'intelligence_coach_chat',
      model: modelUsed,
      usageMetadata: lastUsageMetadata,
    });

    return finalizeCoachChatResult({
      input,
      parsed: {
        answer: visibleAnswer.trim(),
        ...metaParsed,
      },
      shiftEval: prep.shiftEval,
      knowledgeSnapshot: prep.knowledgeSnapshot,
      missingDataNotices: prep.missingDataNotices,
      externalSources: prep.externalSources,
      modelUsed,
      usage,
      usageMetadata: lastUsageMetadata,
      usePubMedLookup: prep.usePubMedLookup,
      useWebGrounding: prep.useWebGrounding,
      skillObservabilityTrace: prep.skillObservabilityTrace,
    });
  });
}

export async function askAlbaIntelligenceCoach(
  params: {
    uid: string;
    question: string;
    context: AiCoachUserContext;
  },
  options?: { timing?: ServerTimingTracker }
): Promise<AiCoachResponse> {
  const question = params.question.trim().slice(0, 600);
  if (question.length < 4) {
    throw new Error('INVALID_QUESTION: Escribe una consulta más específica (mínimo 4 caracteres).');
  }
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_NOT_CONFIGURED: Falta GEMINI_API_KEY en el servidor.');
  }

  // Unified pipeline through chatWithAlbaIntelligence so legacy /api/ai/coach
  // inherits PubMed/web grounding, clinical safety red-flags, privacy & non-sports rules.
  const unified = await chatWithAlbaIntelligence(
    {
      uid: params.uid,
      message: question,
      conversationHistory: [],
      context: params.context,
    },
    { timing: options?.timing }
  );

  return {
    answer: unified.answer,
    groundedFactsUsed: unified.groundedFactsUsed,
    missingDataNotices: unified.missingDataNotices,
    modelUsed: unified.modelUsed,
    usage: unified.usage,
  };
}
