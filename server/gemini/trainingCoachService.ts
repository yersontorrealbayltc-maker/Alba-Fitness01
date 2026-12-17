import { Type } from '@google/genai';
import {
  validateAndBuildAiProgramProposal,
  type AiProposedPlanPayload,
  type ValidatedAiProposalResult,
} from '../../src/trainingEngine/aiProgramProposalValidator.js';
import { RESEARCH_KNOWLEDGE_BASE } from '../../src/trainingEngine/researchKnowledgeBase.js';
import type {
  AdaptationProposal,
  EquipmentCategoryId,
  InitialCapacityAssessment,
  JointLimitationFlag,
  MesocyclePhaseId,
} from '../../src/trainingEngine/types.js';
import { consumeUserAiQuota, withInFlightGuard } from './quotaAndGuards.js';
import type { ServerTimingTracker } from './serverTiming.js';
import {
  buildCompactCatalogSummary,
  createGeminiClient,
  GEMINI_MODELS,
  isGeminiConfigured,
  logAiUsageCost,
  parseGeminiJsonPayload,
  withTimeoutAndRetry,
  type CoachMissingQuestion,
  type CoachPlanMemorySuggestion,
  type HybridCoachAdaptInput,
  type HybridCoachAdaptOutput,
  type HybridCoachPlanInput,
  type HybridCoachPlanOutput,
  type TrainingExplainInput,
} from './typesAndConfig.js';

export async function explainTrainingProgramWithGemini(
  input: TrainingExplainInput,
  options?: { timing?: ServerTimingTracker }
): Promise<{
  explanation: string;
  modelUsed: string;
  usage: { dailyUsed: number; dailyLimit: number; remainingToday: number };
}> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_NOT_CONFIGURED: Falta GEMINI_API_KEY en el servidor.');
  }
  const timing = options?.timing;

  const usage = timing
    ? await timing.measure('cuota', () => consumeUserAiQuota(input.uid), 'Cuota IA')
    : await consumeUserAiQuota(input.uid);
  const ai = createGeminiClient();

  timing?.start('contexto', 'Contexto');
  const systemInstruction = [
    'Eres el especialista en metodología deportiva y ciencia aplicada de Alba Intelligence Training Engine.',
    'REGLAS ESTRICTAS DE VERACIDAD Y SEGURIDAD:',
    '1. Analiza las prescripciones validadas del programa y explica por qué el sistema eligió esta estructura, periodización y nivel evaluado.',
    '2. Puedes sugerir ajustes concretos de carga, RPE o sustituciones compatibles si el historial o las molestias articulares lo aconsejan, usando solo movimientos seguros del catálogo.',
    '3. Si missingPrerequisites no está vacío, explica con claridad y respeto qué prerrequisitos faltan y por qué se asignó la fase puente.',
    '4. Cita ÚNICAMENTE los estudios/criterios incluidos en evidenceSummaries, respetando su confidenceLevel y sus limitations (especialmente si es criterio_tecnico o evidencia_limitada). JAMÁS inventes DOIs, autores ni cifras.',
    '5. Nunca prometas prevención absoluta de lesiones ni emitas diagnóstico médico.',
    '6. Responde en español claro, estructurado y conciso (máximo 260 palabras).',
  ].join('\n');

  timing?.start('fuentes', 'Fuentes cientificas');
  const evidenceSummaries = input.evidenceSummaries.slice(0, 6);
  timing?.end('fuentes', 'Fuentes cientificas');

  const safePayload = {
    programTitle: input.programTitle,
    disciplineId: input.disciplineId,
    subTrack: input.subTrack || '',
    objectiveLabel: input.objectiveLabel,
    methodologyLabel: input.methodologyLabel,
    evaluatedLevel: input.evaluatedLevel,
    periodization: input.periodization,
    prerequisiteSummary: input.prerequisiteSummary,
    missingPrerequisites: input.missingPrerequisites,
    sessions: input.sessions.slice(0, 7),
    evidenceSummaries,
  };
  timing?.end('contexto', 'Contexto');

  timing?.start('modelo', 'Modelo Gemini');
  const response = await withTimeoutAndRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODELS.COACH,
      contents: `PROGRAMA_DETERMINISTICO_VERIFICADO:\n${JSON.stringify(safePayload, null, 2)}`,
      config: { systemInstruction },
    })
  ).finally(() => {
    timing?.end('modelo', 'Modelo Gemini');
  });

  await logAiUsageCost({
    uid: input.uid,
    feature: 'intelligence_training_explain',
    model: GEMINI_MODELS.COACH,
    usageMetadata: response.usageMetadata,
  });

  const explanation = (response.text || '').trim();
  if (!explanation) {
    throw new Error('Gemini devolvió una explicación vacía.');
  }

  return {
    explanation,
    modelUsed: GEMINI_MODELS.COACH,
    usage,
  };
}

function buildSafeAssessmentFromContext(
  known: HybridCoachPlanInput['knownContext'],
  aiMemory?: CoachPlanMemorySuggestion
): {
  assessment: InitialCapacityAssessment;
  equipment: EquipmentCategoryId[];
} {
  const override = known.assessmentOverride || {};
  const mem = known.coachMemory || {};
  const validLevel =
    override.selfReportedLevel === 'beginner' ||
    override.selfReportedLevel === 'intermediate' ||
    override.selfReportedLevel === 'advanced'
      ? override.selfReportedLevel
      : known.level === 'advanced' || known.level === 'intermediate'
      ? known.level
      : 'beginner';

  const mergedLimitations = Array.from(
    new Set([
      ...(override.limitations || []),
      ...(mem.jointLimitations || []),
      ...(aiMemory?.jointLimitations || []),
    ])
  ) as JointLimitationFlag[];

  const mergedEquipment = Array.from(
    new Set([
      ...(known.equipmentOverride || []),
      ...(mem.preferredEquipment || []),
      ...(aiMemory?.preferredEquipment || []),
    ])
  ) as EquipmentCategoryId[];

  const assessment: InitialCapacityAssessment = {
    selfReportedLevel: validLevel,
    yearsTraining: typeof override.yearsTraining === 'number' ? override.yearsTraining : 1,
    bodyweightKg:
      typeof override.bodyweightKg === 'number'
        ? override.bodyweightKg
        : typeof known.bodyweightKg === 'number'
        ? known.bodyweightKg
        : 72,
    squat1RmKg: override.squat1RmKg,
    bench1RmKg: override.bench1RmKg,
    deadlift1RmKg: override.deadlift1RmKg,
    maxStrictPullUps: typeof override.maxStrictPullUps === 'number' ? override.maxStrictPullUps : 5,
    maxStrictPushUps: typeof override.maxStrictPushUps === 'number' ? override.maxStrictPushUps : 15,
    maxStrictDips: typeof override.maxStrictDips === 'number' ? override.maxStrictDips : 6,
    lSitHoldSeconds: typeof override.lSitHoldSeconds === 'number' ? override.lSitHoldSeconds : 8,
    hollowBodySeconds: typeof override.hollowBodySeconds === 'number' ? override.hollowBodySeconds : 25,
    plancheLeanSeconds: typeof override.plancheLeanSeconds === 'number' ? override.plancheLeanSeconds : 15,
    tuckPlancheSeconds: typeof override.tuckPlancheSeconds === 'number' ? override.tuckPlancheSeconds : 0,
    advTuckPlancheSeconds: typeof override.advTuckPlancheSeconds === 'number' ? override.advTuckPlancheSeconds : 0,
    straddlePlancheSeconds: typeof override.straddlePlancheSeconds === 'number' ? override.straddlePlancheSeconds : 0,
    tuckFrontLeverSeconds: typeof override.tuckFrontLeverSeconds === 'number' ? override.tuckFrontLeverSeconds : 0,
    advTuckFrontLeverSeconds: typeof override.advTuckFrontLeverSeconds === 'number' ? override.advTuckFrontLeverSeconds : 0,
    straddleFrontLeverSeconds: typeof override.straddleFrontLeverSeconds === 'number' ? override.straddleFrontLeverSeconds : 0,
    wallHandstandSeconds: typeof override.wallHandstandSeconds === 'number' ? override.wallHandstandSeconds : 15,
    freestandingHandstandSeconds: typeof override.freestandingHandstandSeconds === 'number' ? override.freestandingHandstandSeconds : 0,
    ringSupportHoldSeconds: typeof override.ringSupportHoldSeconds === 'number' ? override.ringSupportHoldSeconds : 10,
    weightedPullUpMaxAddedKg: typeof override.weightedPullUpMaxAddedKg === 'number' ? override.weightedPullUpMaxAddedKg : 0,
    weightedDipMaxAddedKg: typeof override.weightedDipMaxAddedKg === 'number' ? override.weightedDipMaxAddedKg : 0,
    wristComfortScore: override.wristComfortScore || 4,
    shoulderFlexionScore: override.shoulderFlexionScore || 4,
    pikeCompressionScore: override.pikeCompressionScore || 3,
    limitations: mergedLimitations,
    priorityMuscles: override.priorityMuscles,
    preferredExerciseNames: Array.from(
      new Set([...(override.preferredExerciseNames || []), ...(mem.preferredExercises || [])])
    ),
    avoidedExerciseNames: Array.from(
      new Set([
        ...(override.avoidedExerciseNames || []),
        ...(mem.avoidedExercises || []),
        ...(aiMemory?.avoidedExercises || []),
      ])
    ),
    fatigueStatus: override.fatigueStatus || 'normal',
  };

  return {
    assessment,
    equipment: mergedEquipment.length > 0 ? mergedEquipment : ['gym', 'bodyweight', 'suelo'],
  };
}

export async function planTrainingProgramWithGemini(
  input: HybridCoachPlanInput,
  options?: { timing?: ServerTimingTracker }
): Promise<HybridCoachPlanOutput> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_NOT_CONFIGURED: Falta GEMINI_API_KEY en el servidor.');
  }
  const goalText = input.goalText.trim().slice(0, 700);
  if (goalText.length < 4) {
    throw new Error('INVALID_QUESTION: Describe brevemente qué quieres entrenar o lograr.');
  }
  const timing = options?.timing;

  return withInFlightGuard(input.uid, 'coach_plan', async () => {
    const usage = timing
      ? await timing.measure('cuota', () => consumeUserAiQuota(input.uid), 'Cuota IA')
      : await consumeUserAiQuota(input.uid);
    const ai = createGeminiClient();
    timing?.start('fuentes', 'Fuentes y catalogo');
    const catalog = buildCompactCatalogSummary();
    timing?.end('fuentes', 'Fuentes y catalogo');

    timing?.start('contexto', 'Contexto');

    const systemInstruction = [
      'Eres Alba Intelligence, arquitecto jefe de programación deportiva de Alba Fitness.',
      'Tu rol es diseñar programas reales junto al motor de reglas determinísticas:',
      '1. Analiza la intención del atleta, su historial, nivel y memoria guardada en CONTEXTO_ATLETA.',
      '2. Si faltan datos CRÍTICOS y específicos de la disciplina elegida (por ejemplo: disponibilidad semanal/equipamiento cuando no se conoce, marcas de dominadas/fondos para calistenia/lastre, o molestias articulares), responde con status="needs_info" y hasta 3 preguntas cortas en missingQuestions.',
      '   - REGLA DE CONDICIONALIDAD: NUNCA pidas 1RM de sentadilla/banca si quiere calistenia o movilidad, ni pidas Planche/Front Lever si quiere hipertrofia/gimnasio. Tampoco preguntes datos ya presentes en CONTEXTO_ATLETA.',
      '   - Si ya tienes suficiente contexto (meta, días aproximados o equipo deducible, o tras 1 ronda de respuestas del usuario), responde directamente status="ready" con proposedPlan completo.',
      '3. Cuando respondas status="ready":',
      '   - Elige EXCLUSIVAMENTE disciplineId, objectiveId, methodologyId y exerciseId EXACTOS del CATALOGO_OFICIAL.',
      '   - NUNCA inventes IDs de ejercicios ni estudios.',
      '   - Respeta estrictamente el equipamiento y limitaciones articulares del usuario.',
      '   - Diferencia los estímulos entre los días de la semana (cero días clonados idénticos).',
      '   - Cita únicamente evidenceIds válidos de CATALOGO_OFICIAL.research.',
      '4. No emitas diagnóstico médico.',
    ].join('\n');

    const promptPayload = {
      CONTEXTO_ATLETA: input.knownContext,
      HISTORIAL_CONVERSACION: input.conversationHistory.slice(-6),
      SOLICITUD_ACTUAL: goalText,
      CATALOGO_OFICIAL: catalog,
    };
    timing?.end('contexto', 'Contexto');

    timing?.start('modelo', 'Modelo Gemini');
    const response = await withTimeoutAndRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODELS.COACH,
        contents: JSON.stringify(promptPayload),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: { type: Type.STRING },
              assistantMessage: { type: Type.STRING },
              missingQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    fieldType: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['id', 'prompt', 'fieldType', 'options'],
                },
              },
              proposedPlan: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  disciplineId: { type: Type.STRING },
                  subTrack: { type: Type.STRING },
                  objectiveId: { type: Type.STRING },
                  methodologyId: { type: Type.STRING },
                  periodizationModel: { type: Type.STRING },
                  daysPerWeek: { type: Type.NUMBER },
                  sessionDurationMin: { type: Type.NUMBER },
                  evidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  coachReasoning: { type: Type.STRING },
                  sessions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        dayRoleLabel: { type: Type.STRING },
                        sessionPurpose: { type: Type.STRING },
                        fatigueCategory: { type: Type.STRING },
                        exercises: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              exerciseId: { type: Type.STRING },
                              sets: { type: Type.NUMBER },
                              reps: { type: Type.STRING },
                              holdSeconds: { type: Type.NUMBER },
                              addedLoadKg: { type: Type.NUMBER },
                              weightKg: { type: Type.NUMBER },
                              restSeconds: { type: Type.NUMBER },
                              targetRpe: { type: Type.NUMBER },
                              targetRir: { type: Type.NUMBER },
                              rationale: { type: Type.STRING },
                            },
                            required: ['exerciseId'],
                          },
                        },
                      },
                      required: ['title', 'exercises'],
                    },
                  },
                },
                required: ['disciplineId', 'objectiveId', 'methodologyId', 'daysPerWeek', 'sessionDurationMin', 'sessions'],
              },
              memorySuggestions: {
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
            required: ['status', 'assistantMessage'],
          },
        },
      })
    ).finally(() => {
      timing?.end('modelo', 'Modelo Gemini');
    });

    await logAiUsageCost({
      uid: input.uid,
      feature: 'intelligence_coach_plan',
      model: GEMINI_MODELS.COACH,
      usageMetadata: response.usageMetadata,
    });

    const parsed = parseGeminiJsonPayload<{
      status?: string;
      assistantMessage?: string;
      missingQuestions?: CoachMissingQuestion[];
      proposedPlan?: AiProposedPlanPayload;
      memorySuggestions?: CoachPlanMemorySuggestion;
    }>(response.text, 'coach_plan');

    const status = parsed.status === 'ready' && parsed.proposedPlan ? 'ready' : 'needs_info';
    const assistantMessage =
      (parsed.assistantMessage || '').trim() ||
      (status === 'ready'
        ? 'He preparado una propuesta personalizada y validada para tu objetivo.'
        : 'Necesito confirmar un par de datos específicos antes de cerrar tu plan.');

    const missingQuestions = Array.isArray(parsed.missingQuestions)
      ? parsed.missingQuestions.slice(0, 3).map((q, idx) => ({
          id: String(q.id || `q_${idx}`).slice(0, 40),
          prompt: String(q.prompt || '').slice(0, 180),
          fieldType:
            q.fieldType === 'number' || q.fieldType === 'equipment' || q.fieldType === 'limitations'
              ? q.fieldType
              : ('choice' as const),
          options: Array.isArray(q.options) ? q.options.slice(0, 6).map((o) => String(o).slice(0, 60)) : [],
        }))
      : [];

    let validatedProposal: ValidatedAiProposalResult | undefined;
    if (status === 'ready' && parsed.proposedPlan) {
      const { assessment, equipment } = buildSafeAssessmentFromContext(
        input.knownContext,
        parsed.memorySuggestions
      );
      validatedProposal = validateAndBuildAiProgramProposal({
        userId: input.uid,
        proposal: parsed.proposedPlan,
        assessment,
        equipment,
        apparatusFocus: input.knownContext.apparatusFocus,
        bodyweightKg: input.knownContext.bodyweightKg || assessment.bodyweightKg,
      });
    }

    return {
      status,
      assistantMessage,
      missingQuestions,
      validatedProposal,
      memorySuggestions: parsed.memorySuggestions,
      modelUsed: GEMINI_MODELS.COACH,
      usage,
    };
  });
}

const VALID_ADAPTATION_KINDS = new Set<AdaptationProposal['kind']>([
  'deload',
  'progress_load',
  'reduce_volume',
  'adjust_frequency',
  'regression_bridge',
]);

const VALID_MESOCYCLE_PHASES = new Set<MesocyclePhaseId>([
  'adaptacion',
  'acumulacion',
  'intensificacion',
  'pico',
  'descarga',
]);

export async function adaptTrainingProgramWithGemini(
  input: HybridCoachAdaptInput,
  options?: { timing?: ServerTimingTracker }
): Promise<HybridCoachAdaptOutput> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_NOT_CONFIGURED: Falta GEMINI_API_KEY en el servidor.');
  }
  if (!input.program?.id || !input.program?.title) {
    throw new Error('INVALID_PROGRAM: Faltan datos válidos del programa a evaluar.');
  }
  const timing = options?.timing;

  return withInFlightGuard(input.uid, 'coach_adapt', async () => {
    const usage = timing
      ? await timing.measure('cuota', () => consumeUserAiQuota(input.uid), 'Cuota IA')
      : await consumeUserAiQuota(input.uid);
    const ai = createGeminiClient();
    timing?.start('fuentes', 'Fuentes cientificas');
    const validEvidenceMap = new Map(RESEARCH_KNOWLEDGE_BASE.map((r) => [r.id, r]));
    const researchBasePayload = RESEARCH_KNOWLEDGE_BASE.map((r) => ({
      id: r.id,
      title: r.title,
      authors: r.authors,
      year: r.year,
      discipline: r.discipline,
      confidenceLevel: r.confidenceLevel,
      limitations: r.limitations,
    }));
    timing?.end('fuentes', 'Fuentes cientificas');

    timing?.start('contexto', 'Contexto');

    const systemInstruction = [
      'Eres Alba Intelligence, director técnico y científico del deporte en Alba Fitness.',
      'Evalúas si un programa de entrenamiento requiere adaptación real basándote EXCLUSIVAMENTE en sesiones válidas y registros reales.',
      'REGLAS INQUEBRANTABLES:',
      '1. NO CAMBIES LA PLANIFICACIÓN SIN JUSTIFICACIÓN SÓLIDA: Si hay menos de 3 sesiones válidas/marcas consistentes, si no existen señales sostenidas (caída >=2 sesiones, fatiga repetida, estancamiento claro o progresión consolidada) o si las métricas están estables, responde STRICTAMENTE justified=false y proposedKind="none".',
      '2. Fases válidas del mesociclo (targetPhase): adaptacion, acumulacion, intensificacion, pico, descarga.',
      '3. Tipos de ajuste válidos (proposedKind): "none", "deload", "progress_load", "reduce_volume", "adjust_frequency", "regression_bridge".',
      '4. Cita ÚNICAMENTE evidenceIds reales de RESEARCH_BASE.',
      '5. Explica con claridad y rigor científico en español por qué se mantiene igual o por qué sí se justifica el cambio, sin inventar métricas.',
    ].join('\n');

    const promptPayload = {
      PROGRAMA_ACTUAL: input.program,
      SESIONES_PROGRAMADAS: input.sessionsSummary.slice(0, 7),
      SENALES_MOTOR_DETERMINISTICO: {
        signals: input.deterministicSignals,
        deterministicProposal: input.deterministicProposal,
      },
      REGISTROS_VALIDOS_RECIENTES: {
        validSessionsCount: input.recentValidSessionsCount,
        lifts: input.recentValidLiftLogs.slice(-18),
      },
      NOTA_ATLETA: (input.userNote || '').slice(0, 300),
      RESEARCH_BASE: researchBasePayload,
    };
    timing?.end('contexto', 'Contexto');

    timing?.start('modelo', 'Modelo Gemini');
    const response = await withTimeoutAndRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODELS.COACH,
        contents: JSON.stringify(promptPayload),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              justified: { type: Type.BOOLEAN },
              assistantMessage: { type: Type.STRING },
              rationale: { type: Type.STRING },
              proposedKind: { type: Type.STRING },
              targetPhase: { type: Type.STRING },
              proposedChangesSummary: { type: Type.STRING },
              evidenceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['justified', 'assistantMessage', 'rationale', 'proposedKind', 'targetPhase'],
          },
        },
      })
    ).finally(() => {
      timing?.end('modelo', 'Modelo Gemini');
    });

    await logAiUsageCost({
      uid: input.uid,
      feature: 'intelligence_coach_adapt',
      model: GEMINI_MODELS.COACH,
      usageMetadata: response.usageMetadata,
    });

    const parsed = parseGeminiJsonPayload<{
      justified?: boolean;
      assistantMessage?: string;
      rationale?: string;
      proposedKind?: string;
      targetPhase?: string;
      proposedChangesSummary?: string;
      evidenceIds?: string[];
    }>(response.text, 'coach_adapt');

    // Deterministic guardrail: require real logged evidence or explicit deterministic signal before allowing mutation
    const hasObjectiveEvidence =
      input.deterministicProposal !== null ||
      input.deterministicSignals.length > 0 ||
      (input.recentValidSessionsCount >= 3 && input.recentValidLiftLogs.length >= 3);

    const rawKind = (parsed.proposedKind || 'none') as AdaptationProposal['kind'] | 'none';
    const isValidKind = rawKind !== 'none' && VALID_ADAPTATION_KINDS.has(rawKind);
    const justified = Boolean(parsed.justified && isValidKind && hasObjectiveEvidence);

    const targetPhase: MesocyclePhaseId = VALID_MESOCYCLE_PHASES.has(
      parsed.targetPhase as MesocyclePhaseId
    )
      ? (parsed.targetPhase as MesocyclePhaseId)
      : rawKind === 'deload'
      ? 'descarga'
      : input.program.mesocyclePhase || 'acumulacion';

    const acceptedEvidenceIds = (parsed.evidenceIds || []).filter((id) => validEvidenceMap.has(id));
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

    const assistantMessage =
      (parsed.assistantMessage || '').trim() ||
      (justified
        ? 'Ajuste justificado según tus señales acumuladas en sesiones válidas.'
        : 'No se justifica modificar el programa actual todavía; mantén la progresión planificada.');

    const rationale =
      (parsed.rationale || '').trim() ||
      (!hasObjectiveEvidence
        ? 'Sin al menos 3 sesiones válidas o señales sostenidas de fatiga/estancamiento/progresión, Alba protege la continuidad de tu plan.'
        : assistantMessage);

    const proposedChangesSummary =
      (parsed.proposedChangesSummary || '').trim() ||
      (justified
        ? input.deterministicProposal?.proposedChangesSummary ||
          `Ajuste de fase hacia ${targetPhase} creando una nueva versión confirmada.`
        : 'Sin cambios propuestos.');

    const validatedProposal: AdaptationProposal | null =
      justified && isValidKind
        ? {
            id: `prop-ai-${Date.now().toString(36)}`,
            kind: rawKind,
            title:
              rawKind === 'deload'
                ? 'Descarga controlada validada con Alba Intelligence'
                : rawKind === 'progress_load'
                ? 'Progresión justificada validada con Alba Intelligence'
                : rawKind === 'reduce_volume'
                ? 'Ajuste de volumen para superar meseta'
                : rawKind === 'regression_bridge'
                ? 'Puente técnico / regresión segura'
                : 'Reajuste de frecuencia semanal',
            rationale,
            requiresUserConfirmation: true,
            proposedChangesSummary,
            targetPhase,
            signals: input.deterministicSignals,
          }
        : null;

    return {
      justified,
      assistantMessage,
      rationale,
      proposedKind: justified ? rawKind : 'none',
      targetPhase,
      proposedChangesSummary,
      evidenceIds: acceptedEvidenceIds,
      evidenceDetails,
      validatedProposal,
      modelUsed: GEMINI_MODELS.COACH,
      usage,
    };
  });
}
