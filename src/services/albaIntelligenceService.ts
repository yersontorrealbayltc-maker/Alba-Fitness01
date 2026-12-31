import { auth } from '../firebase';
import { createAiPerfTracker } from '../utils/perf';
import {
  analyzeProgramAdaptation,
  ENGINE_EXERCISES,
  findExerciseSubstitutes,
  generateAlbaIntelligenceProgram,
  getMethodologiesForDiscipline,
  getObjectivesForDiscipline,
  type AdaptationAnalysisResult,
  type AdaptationProposal,
  type EngineDisciplineId,
  type EquipmentCategoryId,
  type GymnasticsApparatusId,
  type InitialCapacityAssessment,
  type JointLimitationFlag,
  type MesocyclePhaseId,
  type ValidatedAiProposalResult,
} from '../trainingEngine';
import type {
  AlbaCoachMemory,
  AlbaCoachSuggestedAction,
  AlbaTopicId,
  AlbaTopicShiftInfo,
  AttendanceLog,
  EvidenceTier,
  ExternalSourceCitation,
  LiftLog,
  NutritionLog,
  TopicRiskLevel,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import {
  buildMultiDisciplineKnowledgeSnapshot,
  evaluateTopicShift,
  stripWorkoutContextPrefix,
} from '../utils/albaTopicEngine';
import {
  getTodayKey,
  GOAL_LABELS,
  isCountableAttendanceLog,
  isCountableLiftLog,
} from '../utils/fitnessUtils';
import {
  findLocalQuickAnswer,
  LOCAL_NO_KNOWLEDGE_ANSWER,
} from '../utils/albaLocalQuickKnowledge';
import {
  buildCompactEngineContextForPrompt,
  orchestrateAlbaIntelligenceQuery,
} from '../coachDecisionEngine/albaIntelligenceOrchestrator';
import {
  generateAutonomousTrainingBrief,
  loadCalendarOverrides,
} from '../coachDecisionEngine/index';
import { buildAnatomyCoachSnippet } from '../anatomyEngine/index';
import { buildBiomechanicsCoachSnippet } from '../biomechanicsEngine/index';
import {
  readLocalFreeFormWorkouts,
  summarizeRecentFreeFormWorkoutsForContext,
} from '../utils/freeFormWorkoutStorage';
import {
  computeAthleteProfileEngineAdjustments,
  readAthletePerformanceMarks,
} from '../trainingEngine/athletePerformanceProfile';
import { solveFreeformSportsMathQuery } from '../sportsMath/index';

export interface HybridCoachQuestion {
  id: string;
  prompt: string;
  fieldType: 'choice' | 'number' | 'equipment' | 'limitations';
  options: string[];
}

export interface HybridMemorySuggestion {
  preferredDiscipline?: string;
  preferredEquipment?: string[];
  jointLimitations?: string[];
  avoidedExercises?: string[];
  preferredExercises?: string[];
  coachingNotes?: string;
}

export type AlbaDegradedReason =
  | 'gemini_not_configured'
  | 'offline'
  | 'auth_required'
  | 'email_verification_required'
  | 'gemini_upstream_error'
  | 'network_error'
  | 'invalid_response'
  | 'timeout';

const CLIENT_CHAT_TIMEOUT_MS = 55_000;

export class AlbaUserActionError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'AlbaUserActionError';
    this.statusCode = statusCode;
  }
}

export function buildDegradedHonestNotice(
  reason: AlbaDegradedReason,
  scope: 'chat' | 'plan' | 'adapt',
  detail?: string
): string {
  const scopePrefix =
    scope === 'plan'
      ? 'Planificador local determinístico'
      : scope === 'adapt'
      ? 'Evaluación de adaptación local determinística'
      : 'Motor determinístico local';
  const cleanDetail = detail ? ` (${detail.slice(0, 120)})` : '';

  switch (reason) {
    case 'gemini_not_configured':
      return `${scopePrefix}: GEMINI_API_KEY no está configurada en el servidor. Respuesta basada exclusivamente en el motor científico y reglas locales.`;
    case 'offline':
      return `${scopePrefix}: estás sin conexión a internet. No se consultó a Gemini; respuesta generada localmente.`;
    case 'auth_required':
      return `${scopePrefix}: inicia sesión activa para consultar Gemini en servidor. Mostrando respuesta local verificada.`;
    case 'email_verification_required':
      return `${scopePrefix}: verifica tu correo electrónico para activar llamadas a Gemini en servidor. Mostrando respuesta local.`;
    case 'gemini_upstream_error':
      return `${scopePrefix}: Gemini devolvió un error temporal en el servidor${cleanDetail}. Mostrando respaldo local sin inventar datos.`;
    case 'network_error':
      return `${scopePrefix}: no pudimos conectar con el servidor de Gemini${cleanDetail}. Mostrando respaldo local sin inventar datos.`;
    case 'invalid_response':
      return `${scopePrefix}: el servidor respondió algo que no es una respuesta válida de Alba Intelligence${cleanDetail}. Mostrando respaldo local sin inventar datos.`;
    case 'timeout':
      return `${scopePrefix}: Gemini tardó demasiado en responder${cleanDetail}. Mostrando respaldo local sin inventar datos.`;
  }
}

function classifyHttpDegradedFallback(
  status: number,
  data: { configured?: boolean; reason?: string; error?: string }
): { reason: AlbaDegradedReason; detail?: string } {
  if (status === 503 || data.configured === false || data.reason === 'gemini_not_configured') {
    return { reason: 'gemini_not_configured', detail: data.error };
  }
  if (status === 401 || status === 403) {
    if (data.error && /verificar/i.test(data.error)) {
      return { reason: 'email_verification_required', detail: data.error };
    }
    return { reason: 'auth_required', detail: data.error };
  }
  return {
    reason: 'gemini_upstream_error',
    detail: data.error || `HTTP ${status}`,
  };
}

export interface HybridCoachPlanResponse {
  status: 'needs_info' | 'ready';
  assistantMessage: string;
  missingQuestions: HybridCoachQuestion[];
  validatedProposal?: ValidatedAiProposalResult;
  memorySuggestions?: HybridMemorySuggestion;
  sourceMode: 'gemini_hybrid' | 'local_deterministic';
  degradedReason?: AlbaDegradedReason;
  degradedDetail?: string;
  modelUsed: string;
  honestNotice: string;
  usage?: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

export interface HybridEvidenceDetail {
  id: string;
  title: string;
  authors: string;
  year: number;
  studiedPopulation: string;
  limitations: string;
  confidenceLevel: string;
}

export interface HybridCoachChatResponse {
  answer: string;
  groundedFactsUsed: string[];
  missingDataNotices: string[];
  detectedTopicId: AlbaTopicId;
  detectedTopicLabel: string;
  guidanceMode: 'exploratory' | 'personalized';
  isSportsRelated: boolean;
  safetyLevel: TopicRiskLevel;
  evidenceTierSummary: EvidenceTier;
  memoryConsentRequired: boolean;
  topicShift: AlbaTopicShiftInfo | null;
  evidenceIds: string[];
  evidenceDetails: HybridEvidenceDetail[];
  externalSources: ExternalSourceCitation[];
  suggestedActions: AlbaCoachSuggestedAction[];
  memoryUpdates?: HybridMemorySuggestion;
  sourceMode: 'gemini_hybrid' | 'local_deterministic';
  degradedReason?: AlbaDegradedReason;
  degradedDetail?: string;
  modelUsed: string;
  honestNotice: string;
  usage?: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

export interface AthleteContextBundle {
  knownContext: {
    displayName: string;
    goalLabel: string;
    level: string;
    weeklyTargetDays: number | null;
    bodyweightKg: number | null;
    recentLiftsSummary: string[];
    activeProgramsSummary: string[];
    coachMemory: AlbaCoachMemory | null;
  };
  chatContext: {
    displayName: string;
    goalLabel: string;
    attendanceCount: number;
    recentSessionDates: string[];
    weeklyTargetDays: number | null;
    liftLogsCount: number;
    topLifts: Array<{
      exerciseName: string;
      weightKg: number;
      reps: number;
      dateKey: string;
    }>;
    chronologicalRecentLifts?: Array<{
      exerciseName: string;
      muscleGroup: string;
      weightKg: number;
      addedLoadKg?: number;
      sets: number;
      reps: number;
      durationSeconds?: number;
      rpe?: number;
      rir?: number;
      dateKey: string;
    }>;
    routinesCount: number;
    routineNames: string[];
    bodyWeightsCount: number;
    latestBodyWeightKg: number | null;
    nutritionLogsCount: number;
    avgDailyCaloriesKcal: number | null;
    todayMealsCount: number;
    todayCaloriesKcal: number;
    todayProteinG: number;
    activePrograms: Array<{
      id: string;
      title: string;
      disciplineId: string;
      objectiveLabel: string;
      methodologyLabel: string;
      evaluatedLevel: string;
      status: string;
      currentVersion: number;
      mesocyclePhaseLabel?: string;
      adherencePct?: number | null;
      averageRpe?: number | null;
      adaptationSignalSummary?: string;
    }>;
    routineDetails: Array<{
      id: string;
      title: string;
      discipline?: string;
      scheduledDays: string[];
      exercises: string[];
    }>;
    coachMemory: AlbaCoachMemory | null;
    alba2AutonomousBrief?: string;
  };
  canonicalSourceData: {
    profile: UserProfile;
    trainingPrograms: TrainingProgramRecord[];
    logs: AttendanceLog[];
    liftLogs: LiftLog[];
    weights: WeightLog[];
    coachMemory: AlbaCoachMemory | null;
  };
  adaptationsByProgramId: Record<string, AdaptationAnalysisResult>;
}

export function buildAthleteContextPayload(params: {
  profile: UserProfile;
  logs: AttendanceLog[];
  routines: WorkoutRoutine[];
  trainingPrograms: TrainingProgramRecord[];
  liftLogs: LiftLog[];
  weights: WeightLog[];
  nutritionLogs: NutritionLog[];
  coachMemory: AlbaCoachMemory | null;
}): AthleteContextBundle {
  const {
    profile,
    logs,
    routines,
    trainingPrograms,
    liftLogs,
    weights,
    nutritionLogs,
    coachMemory,
  } = params;

  const validAttendanceLogs = logs.filter(isCountableAttendanceLog);
  const validLiftLogs = liftLogs.filter(isCountableLiftLog);

  const recentSessionDates = validAttendanceLogs
    .slice()
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 14)
    .map((l) => l.dateKey);

  const chronologicalRecentLifts = validLiftLogs
    .slice()
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 32)
    .map((l) => ({
      exerciseName: l.exerciseName,
      muscleGroup: l.muscleGroup,
      weightKg: l.weightKg,
      ...(typeof l.addedLoadKg === 'number' ? { addedLoadKg: l.addedLoadKg } : {}),
      sets: l.sets,
      reps: l.reps,
      ...(typeof l.durationSeconds === 'number' ? { durationSeconds: l.durationSeconds } : {}),
      ...(typeof l.rpe === 'number' ? { rpe: l.rpe } : {}),
      ...(typeof l.rir === 'number' ? { rir: l.rir } : {}),
      dateKey: l.dateKey,
    }));

  // Keep topLifts strictly backward-compatible while preserving chronologicalRecentLifts as primary timeline
  const topLifts = chronologicalRecentLifts.slice(0, 8).map((l) => ({
    exerciseName: l.exerciseName,
    weightKg: l.weightKg,
    reps: l.reps,
    dateKey: l.dateKey,
  }));

  const latestBodyWeightKg =
    weights.length > 0
      ? weights.reduce((best, cur) =>
          cur.dateKey.localeCompare(best.dateKey) > 0 ? cur : best
        ).weightKg
      : null;

  const avgDailyCaloriesKcal =
    nutritionLogs.length > 0
      ? Math.round(
          nutritionLogs.reduce((acc, n) => acc + (n.totalCalories || 0), 0) /
            Math.max(1, new Set(nutritionLogs.map((n) => n.dateKey)).size)
        )
      : null;

  const todayKey = getTodayKey();
  const todayMeals = nutritionLogs.filter((n) => n.dateKey === todayKey);
  const todayMealsCount = todayMeals.length;
  const todayCaloriesKcal = Math.round(
    todayMeals.reduce((acc, n) => acc + (n.totalCalories || 0), 0)
  );
  const todayProteinG = Math.round(
    todayMeals.reduce((acc, n) => acc + (n.totalProteinG || 0), 0)
  );

  const adaptationsByProgramId: Record<string, AdaptationAnalysisResult> = {};
  const activePrograms = trainingPrograms.slice(0, 5).map((prog) => {
    const adaptation = analyzeProgramAdaptation({
      program: prog,
      routines,
      liftLogs,
      attendanceLogs: logs,
    });
    adaptationsByProgramId[prog.id] = adaptation;
    const signalSummary =
      adaptation.proposal?.title ||
      adaptation.signals[0]?.title ||
      adaptation.honestyNotice;

    return {
      id: prog.id,
      title: prog.title,
      disciplineId: prog.disciplineId,
      objectiveLabel: prog.objectiveLabel,
      methodologyLabel: prog.methodologyLabel,
      evaluatedLevel: prog.evaluatedLevel,
      status: prog.status,
      currentVersion: prog.currentVersion,
      ...(adaptation.mesocycle
        ? {
            mesocyclePhaseLabel: adaptation.mesocycle.phaseLabel,
            adherencePct: adaptation.mesocycle.adherencePct,
            averageRpe: adaptation.mesocycle.averageRpe,
          }
        : {}),
      adaptationSignalSummary: signalSummary.slice(0, 160),
    };
  });

  return {
    knownContext: {
      displayName: profile.displayName,
      goalLabel: GOAL_LABELS[profile.goal],
      level: profile.level,
      weeklyTargetDays:
        typeof profile.weeklyTargetDays === 'number' && profile.weeklyTargetDays > 0
          ? profile.weeklyTargetDays
          : null,
      bodyweightKg: latestBodyWeightKg,
      recentLiftsSummary: topLifts.map(
        (l) => `${l.exerciseName}: ${l.weightKg}kg x ${l.reps} (${l.dateKey})`
      ),
      activeProgramsSummary: activePrograms.map(
        (p) => `${p.title} [${p.disciplineId}, v${p.currentVersion}, ${p.status}]`
      ),
      coachMemory,
    },
    chatContext: {
      displayName: profile.displayName,
      goalLabel: GOAL_LABELS[profile.goal],
      attendanceCount: validAttendanceLogs.length,
      recentSessionDates,
      weeklyTargetDays:
        typeof profile.weeklyTargetDays === 'number' && profile.weeklyTargetDays > 0
          ? profile.weeklyTargetDays
          : null,
      liftLogsCount: validLiftLogs.length,
      topLifts,
      chronologicalRecentLifts,
      routinesCount: routines.length,
      routineNames: routines.slice(0, 10).map((r) => r.title),
      bodyWeightsCount: weights.length,
      latestBodyWeightKg,
      nutritionLogsCount: nutritionLogs.length,
      avgDailyCaloriesKcal,
      todayMealsCount,
      todayCaloriesKcal,
      todayProteinG,
      activePrograms,
      routineDetails: routines.slice(0, 10).map((r) => ({
        id: r.id,
        title: r.title,
        discipline: r.discipline,
        scheduledDays: r.scheduledDays,
        exercises: r.exercises.slice(0, 10).map((e) => e.name),
      })),
      coachMemory,
      alba2AutonomousBrief: (() => {
        const baseBrief = buildCompactEngineContextForPrompt(
          generateAutonomousTrainingBrief({
            uid: profile.uid,
            profile,
            trainingPrograms,
            routines,
            logs: validAttendanceLogs,
            liftLogs: validLiftLogs,
            weightLogs: weights,
            coachMemory,
            weeklyTargetDays: profile.weeklyTargetDays || undefined,
            calendarOverrides: loadCalendarOverrides(profile.uid),
          })
        );
        const recentFreeSummaries = summarizeRecentFreeFormWorkoutsForContext(
          readLocalFreeFormWorkouts(profile.uid),
          3
        );
        const athleteMarks = readAthletePerformanceMarks(profile.uid);
        const guidance = computeAthleteProfileEngineAdjustments(athleteMarks, todayKey);
        const parts: string[] = [baseBrief];
        if (recentFreeSummaries.length > 0) {
          parts.push(
            `Entrenamientos libres recientes (sin deducción de 1RM/PR):\n- ${recentFreeSummaries.join('\n- ')}`
          );
        }
        if (guidance.adjustments.length > 0) {
          parts.push(
            `Ajustes sugeridos desde perfil de marcas del atleta:\n- ${guidance.adjustments
              .map((a) => `${a.summary} (${a.dataUsedExplanation})`)
              .join('\n- ')}`
          );
        }
        return parts.join('\n');
      })(),
    },
    canonicalSourceData: {
      profile,
      trainingPrograms,
      logs: validAttendanceLogs,
      liftLogs: validLiftLogs,
      weights,
      coachMemory,
    },
    adaptationsByProgramId,
  };
}

function inferLocalDisciplineAndTrack(text: string, fallbackDiscipline?: string): {
  disciplineId: EngineDisciplineId;
  subTrack?: string;
} {
  const t = text.toLowerCase();
  if (/anilla|gimnasia|carusso|carmona|aparato|potro|barra fija/.test(t)) {
    return { disciplineId: 'gymnastics', subTrack: 'aparatos' };
  }
  if (/lastre|weighted|cinturon|cinturón/.test(t)) {
    return { disciplineId: 'weighted_calisthenics' };
  }
  if (/planche|front lever|back lever|handstand|pino|l-sit|human flag|skill|habilidad/.test(t)) {
    return { disciplineId: 'calisthenics', subTrack: 'skills' };
  }
  if (/calistenia|dominada|fondo|peso corporal/.test(t)) {
    return { disciplineId: 'calisthenics', subTrack: 'basica' };
  }
  if (/powerlifting|fuerza maxima|fuerza máxima|1rm|sentadilla|peso muerto/.test(t)) {
    return { disciplineId: 'strength' };
  }
  if (/movilidad|flexibilidad|estiram|rango articular/.test(t)) {
    return { disciplineId: 'mobility' };
  }
  if (/hiit|quema|acondicion|metabolic|metabólic|grasa/.test(t)) {
    return { disciplineId: 'conditioning' };
  }
  if (/resistencia|correr|cardio|5k|10k|aerob|aerób/.test(t)) {
    return { disciplineId: 'endurance' };
  }
  if (/potencia|velocidad|salto|pliometr|explosiv/.test(t)) {
    return { disciplineId: 'speed_power' };
  }
  if (/futbol|fútbol|basket|tenis|deporte|combate/.test(t)) {
    return { disciplineId: 'sports' };
  }
  if (/hipertrofia|masa|muscul|volumen|estetica|estética|gimnasio/.test(t)) {
    return { disciplineId: 'hypertrophy' };
  }
  if (
    fallbackDiscipline &&
    [
      'hypertrophy',
      'strength',
      'calisthenics',
      'weighted_calisthenics',
      'gymnastics',
      'mobility',
      'conditioning',
      'endurance',
      'speed_power',
      'sports',
    ].includes(fallbackDiscipline)
  ) {
    return { disciplineId: fallbackDiscipline as EngineDisciplineId };
  }
  return { disciplineId: 'hypertrophy' };
}

function inferEquipmentFromConversation(
  combinedText: string,
  disciplineId: EngineDisciplineId,
  memoryEquipment?: string[]
): EquipmentCategoryId[] {
  const t = combinedText.toLowerCase();
  const inferred = new Set<EquipmentCategoryId>(
    (memoryEquipment || []).filter(Boolean) as EquipmentCategoryId[]
  );
  if (/gimnasio|mancuerna|polea|maquina|máquina|barra olimp/.test(t)) inferred.add('gym');
  if (/casa|mancuernas en casa/.test(t)) inferred.add('home_dumbbells');
  if (/anillas/.test(t)) inferred.add('anillas');
  if (/paralelas/.test(t)) inferred.add('paralelas');
  if (/barra|dominadas|parque/.test(t)) inferred.add('barra_fija');
  if (/banda|liga/.test(t)) inferred.add('bandas_elasticas');
  if (/cinturon|lastre/.test(t)) inferred.add('cinturon_lastre');
  if (/sin equipo|solo cuerpo|suelo/.test(t)) {
    inferred.add('bodyweight');
    inferred.add('suelo');
  }

  if (inferred.size > 0) return Array.from(inferred);
  if (disciplineId === 'calisthenics') return ['barra_fija', 'paralelas', 'suelo', 'bodyweight'];
  if (disciplineId === 'weighted_calisthenics')
    return ['barra_fija', 'paralelas', 'cinturon_lastre', 'gym'];
  if (disciplineId === 'gymnastics') return ['suelo', 'anillas', 'barra_fija'];
  if (disciplineId === 'mobility') return ['suelo', 'bandas_elasticas', 'bodyweight'];
  return ['gym', 'bodyweight', 'suelo'];
}

function inferLimitationsFromConversation(
  combinedText: string,
  memoryLimitations?: string[]
): JointLimitationFlag[] {
  const t = combinedText.toLowerCase();
  const found = new Set<JointLimitationFlag>(
    (memoryLimitations || []).filter(Boolean) as JointLimitationFlag[]
  );
  if (/muñeca|muneca/.test(t)) found.add('wrist_pain');
  if (/codo|tendinitis|epitrocle|epicondil/.test(t)) found.add('elbow_tendonitis');
  if (/hombro|manguito/.test(t)) found.add('shoulder_impingement');
  if (/lumbar|espalda baja/.test(t)) found.add('lower_back');
  if (/rodilla/.test(t)) found.add('knee_pain');
  if (/tobillo/.test(t)) found.add('ankle_mobility');
  return Array.from(found);
}

function inferDaysPerWeek(combinedText: string, fallbackDays: number): number {
  const match = combinedText.match(/\b([2-6])\s*(?:d[ií]as|dias|veces|sesiones)/i);
  if (match) {
    const n = Number(match[1]);
    if (n >= 2 && n <= 6) return n;
  }
  return Math.max(2, Math.min(6, fallbackDays || 4));
}

export type HybridCoachPlanKnownContext = AthleteContextBundle['knownContext'] & {
  assessmentOverride?: Partial<InitialCapacityAssessment>;
  equipmentOverride?: EquipmentCategoryId[];
  apparatusFocus?: GymnasticsApparatusId[];
};

function buildDeterministicLocalPlan(params: {
  userId: string;
  goalText: string;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  knownContext: HybridCoachPlanKnownContext;
  degradedReason?: AlbaDegradedReason;
  degradedDetail?: string;
}): HybridCoachPlanResponse {
  const effectiveReason: AlbaDegradedReason = params.degradedReason || 'gemini_not_configured';
  const honestNotice = buildDegradedHonestNotice(effectiveReason, 'plan', params.degradedDetail);
  const combinedText = [
    ...params.conversationHistory.map((m) => m.content),
    params.goalText,
  ].join(' \n ');

  const { disciplineId, subTrack } = inferLocalDisciplineAndTrack(
    combinedText,
    params.knownContext.coachMemory?.preferredDiscipline
  );

  // Ask strictly conditional clarifying questions only on the initial vague prompt
  const hasConversationRounds = params.conversationHistory.length >= 2;
  const mentionsDays = /\b[2-6]\s*(?:d[ií]as|dias|veces|sesiones)/i.test(combinedText);
  const mentionsEquipment =
    /gimnasio|casa|mancuerna|barra|anillas|paralelas|suelo|sin equipo|parque|lastre/i.test(
      combinedText
    ) ||
    Boolean(params.knownContext.coachMemory?.preferredEquipment?.length) ||
    Boolean(params.knownContext.equipmentOverride?.length);

  if (!hasConversationRounds && (!mentionsDays || !mentionsEquipment)) {
    const questions: HybridCoachQuestion[] = [];
    if (!mentionsDays) {
      questions.push({
        id: 'days',
        prompt: '¿Cuántos días por semana puedes entrenar de forma constante?',
        fieldType: 'choice',
        options: ['3 días/semana', '4 días/semana', '5 días/semana'],
      });
    }
    if (!mentionsEquipment) {
      questions.push({
        id: 'equipment',
        prompt: '¿Qué equipamiento tienes disponible principalmente?',
        fieldType: 'equipment',
        options:
          disciplineId === 'calisthenics' || disciplineId === 'gymnastics'
            ? ['Barra y paralelas / parque', 'Anillas y suelo', 'Solo peso corporal y suelo']
            : ['Gimnasio completo', 'Mancuernas en casa', 'Barra y peso corporal'],
      });
    }
    if (
      (disciplineId === 'calisthenics' || disciplineId === 'weighted_calisthenics') &&
      !/dominad|pull.?up|fondo|dip/i.test(combinedText)
    ) {
      questions.push({
        id: 'baseline_calisthenics',
        prompt: '¿Aproximadamente cuántas dominadas y fondos estrictos haces hoy?',
        fieldType: 'choice',
        options: ['0-3 dominadas / 0-5 fondos', '4-7 dominadas / 6-11 fondos', '8+ dominadas / 12+ fondos'],
      });
    }

    return {
      status: 'needs_info',
      assistantMessage:
        'Para ajustar el volumen, equipamiento y progresiones seguras a tu contexto real, confírmame estos puntos:',
      missingQuestions: questions.slice(0, 3),
      sourceMode: 'local_deterministic',
      degradedReason: effectiveReason,
      ...(params.degradedDetail ? { degradedDetail: params.degradedDetail } : {}),
      modelUsed: 'deterministic_engine',
      honestNotice,
    };
  }

  const equipment =
    params.knownContext.equipmentOverride && params.knownContext.equipmentOverride.length > 0
      ? params.knownContext.equipmentOverride
      : inferEquipmentFromConversation(
          combinedText,
          disciplineId,
          params.knownContext.coachMemory?.preferredEquipment
        );
  const limitations = inferLimitationsFromConversation(
    combinedText,
    params.knownContext.coachMemory?.jointLimitations
  );
  const daysPerWeek = inferDaysPerWeek(
    combinedText,
    params.knownContext.coachMemory?.weeklyDaysPreference ||
      params.knownContext.weeklyTargetDays ||
      3
  );

  // Extract baseline pullups/dips if user selected in conversation
  let maxStrictPullUps = params.knownContext.level === 'advanced' ? 12 : params.knownContext.level === 'intermediate' ? 7 : 3;
  let maxStrictDips = params.knownContext.level === 'advanced' ? 16 : params.knownContext.level === 'intermediate' ? 9 : 4;
  if (/0-3 dominad/i.test(combinedText)) {
    maxStrictPullUps = 2;
    maxStrictDips = 4;
  } else if (/4-7 dominad/i.test(combinedText)) {
    maxStrictPullUps = 6;
    maxStrictDips = 9;
  } else if (/8\+ dominad/i.test(combinedText)) {
    maxStrictPullUps = 10;
    maxStrictDips = 14;
  }

  const objectives = getObjectivesForDiscipline(disciplineId, subTrack);
  let chosenObj = objectives[0];
  const lower = combinedText.toLowerCase();
  for (const candidate of objectives) {
    if (
      (/planche/.test(lower) && candidate.id.includes('planche')) ||
      (/front lever/.test(lower) && candidate.id.includes('front_lever')) ||
      (/handstand|pino/.test(lower) && candidate.id.includes('handstand')) ||
      (/anillas/.test(lower) && candidate.id.includes('anillas'))
    ) {
      chosenObj = candidate;
      break;
    }
  }

  const methodologies = getMethodologiesForDiscipline(disciplineId);
  const chosenMeth =
    methodologies.find((m) => daysPerWeek >= m.minDays && daysPerWeek <= m.maxDays) ||
    methodologies[0];

  const assessment: InitialCapacityAssessment = {
    selfReportedLevel:
      params.knownContext.level === 'advanced' || params.knownContext.level === 'intermediate'
        ? params.knownContext.level
        : 'beginner',
    bodyweightKg: params.knownContext.bodyweightKg || 72,
    maxStrictPullUps,
    maxStrictPushUps: maxStrictPullUps * 2 + 6,
    maxStrictDips,
    lSitHoldSeconds: maxStrictPullUps >= 8 ? 15 : 8,
    hollowBodySeconds: 30,
    plancheLeanSeconds: 15,
    tuckPlancheSeconds: 0,
    advTuckPlancheSeconds: 0,
    straddlePlancheSeconds: 0,
    tuckFrontLeverSeconds: 0,
    advTuckFrontLeverSeconds: 0,
    straddleFrontLeverSeconds: 0,
    wallHandstandSeconds: 15,
    freestandingHandstandSeconds: 0,
    ringSupportHoldSeconds: 15,
    weightedPullUpMaxAddedKg: 0,
    weightedDipMaxAddedKg: 0,
    wristComfortScore: limitations.includes('wrist_pain') ? 2 : 4,
    shoulderFlexionScore: limitations.includes('shoulder_impingement') ? 2 : 4,
    pikeCompressionScore: 3,
    limitations,
    preferredExerciseNames: params.knownContext.coachMemory?.preferredExercises || [],
    avoidedExerciseNames: params.knownContext.coachMemory?.avoidedExercises || [],
    fatigueStatus: /fatigad|cansad|descarga/.test(lower) ? 'fatigued' : 'normal',
    ...(params.knownContext.assessmentOverride || {}),
  };

  const program = generateAlbaIntelligenceProgram({
    userId: params.userId,
    disciplineId,
    subTrack,
    objectiveId: chosenObj.id,
    methodologyId: chosenMeth.id,
    daysPerWeek,
    sessionDurationMin: params.knownContext.coachMemory?.sessionMinutesPreference || 60,
    equipment,
    ...(params.knownContext.apparatusFocus?.length
      ? { apparatusFocus: params.knownContext.apparatusFocus }
      : {}),
    assessment,
  });

  const validatedProposal: ValidatedAiProposalResult = {
    valid: !program.blocked && program.sessions.length > 0,
    blocked: program.blocked,
    program,
    repairsApplied: program.validationIssues.map((v) => v.title),
    rejectedExerciseIds: [],
    acceptedEvidenceIds: program.evidenceUsed.map((e) => e.id),
  };

  return {
    status: 'ready',
    assistantMessage: `Programa armado mediante nuestro motor determinístico local (${program.title}) con ${program.sessions.length} sesiones diferenciadas y periodización ${program.periodization.modelLabel}.`,
    missingQuestions: [],
    validatedProposal,
    memorySuggestions: {
      preferredDiscipline: disciplineId,
      preferredEquipment: equipment,
      jointLimitations: limitations,
    },
    sourceMode: 'local_deterministic',
    degradedReason: effectiveReason,
    ...(params.degradedDetail ? { degradedDetail: params.degradedDetail } : {}),
    modelUsed: 'deterministic_engine',
    honestNotice,
  };
}

export function buildDeterministicLocalChat(params: {
  message: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  chatContext: AthleteContextBundle['chatContext'];
  canonicalSourceData?: AthleteContextBundle['canonicalSourceData'];
  adaptationsByProgramId: Record<string, AdaptationAnalysisResult>;
  routines: WorkoutRoutine[];
  previousTopicId?: AlbaTopicId | null;
  pausedTopicIds?: AlbaTopicId[];
  degradedReason?: AlbaDegradedReason;
  degradedDetail?: string;
}): HybridCoachChatResponse {
  const effectiveReason: AlbaDegradedReason = params.degradedReason || 'gemini_not_configured';
  const honestNotice = buildDegradedHonestNotice(effectiveReason, 'chat', params.degradedDetail);
  const { message, chatContext, adaptationsByProgramId, routines } = params;
  const cleanMessage = stripWorkoutContextPrefix(message);
  const lower = cleanMessage.toLowerCase();
  const quickAnswer = findLocalQuickAnswer({
    message: cleanMessage,
    conversationHistory: params.conversationHistory,
  });

  const shiftEval = evaluateTopicShift({
    message,
    previousTopicId: params.previousTopicId,
    pausedTopicIds: params.pausedTopicIds,
  });

  const knowledgeSnapshot = buildMultiDisciplineKnowledgeSnapshot({
    topicId: shiftEval.topicId,
    message,
    activePrograms: chatContext.activePrograms,
    routineDisciplines: chatContext.routineDetails?.map((r) => r.discipline || ''),
    attendanceCount: chatContext.attendanceCount,
    nutritionLogsCount: chatContext.nutritionLogsCount,
  });

  const missingDataNotices: string[] = [];
  if (knowledgeSnapshot.isSportsRelated) {
    if (shiftEval.topicId === 'nutrition' && chatContext.nutritionLogsCount === 0) {
      missingDataNotices.push('Sin registros nutricionales guardados.');
    } else if (
      shiftEval.topicId === 'routine_adjustment' ||
      shiftEval.topicId === 'challenges_stats'
    ) {
      if (chatContext.attendanceCount === 0) missingDataNotices.push('Sin sesiones de entrenamiento registradas.');
      if (chatContext.liftLogsCount === 0) missingDataNotices.push('Sin marcas o series registradas.');
      if (chatContext.bodyWeightsCount === 0) missingDataNotices.push('Sin registros de peso corporal.');
    }
  }

  const weeklyTargetLabel =
    typeof chatContext.weeklyTargetDays === 'number' && chatContext.weeklyTargetDays > 0
      ? `meta ${chatContext.weeklyTargetDays} d/sem`
      : 'meta semanal no configurada';

  const groundedFactsUsed = knowledgeSnapshot.isSportsRelated
    ? [
        `${chatContext.attendanceCount} sesiones registradas (${weeklyTargetLabel})`,
        `${chatContext.liftLogsCount} marcas/series registradas`,
        `${chatContext.routinesCount} rutinas`,
        `${chatContext.nutritionLogsCount} comidas registradas`,
      ]
    : [];

  const suggestedActions: AlbaCoachSuggestedAction[] = [];
  const answerParts: string[] = [];

  if (knowledgeSnapshot.safetyEvaluation.redFlagBanner) {
    answerParts.push(knowledgeSnapshot.safetyEvaluation.redFlagBanner);
  }

  // 0. Alba Intelligence 2.0 deterministic engines (Sports Math, Biomechanics, Variant Comparison, Anatomy, Longitudinal 8w/1RM/Fatigue/Phase)
  if (knowledgeSnapshot.isSportsRelated) {
    const mathSolved = solveFreeformSportsMathQuery(cleanMessage);
    if (mathSolved.matched) {
      answerParts.push(mathSolved.formattedAnswer);
      groundedFactsUsed.push(`Cálculo determinista (${mathSolved.category})`);
    } else if (
      /(compar|vs|versus|diferencia biomecanica|biomecanica|palanca|torque|brazo de momento|perfil de resistencia|barra alta|barra baja|convencional.*sumo|paralelas.*anillas|prona.*supina|mancuerna.*polea)/.test(
        lower
      )
    ) {
      const bioSnippet = buildBiomechanicsCoachSnippet(cleanMessage);
      if (bioSnippet) {
        answerParts.push(bioSnippet);
        groundedFactsUsed.push('Motor Biomecánico Alba 2.0');
      }
    } else if (
      /(anatomia|musculos trabaja|agonista|antagonista|sinergista|estabilizador|tendon|ligamento|articulacion|insercion|origen|inervacion|cobertura anatomica)/.test(
        lower
      )
    ) {
      const anatSnippet = buildAnatomyCoachSnippet(cleanMessage);
      if (anatSnippet) {
        answerParts.push(anatSnippet);
        groundedFactsUsed.push('Motor Anatómico Alba 2.0');
      }
    } else if (
      /(8 semanas|ultimas semanas|mi 1rm|cual es mi rm|series semanales|cuantas series|en que fase|fase del ciclo|estoy fatigado|necesito descarga|listo para subir|listo para avanzar|progresion|falte|no pude entrenar|perdi la sesion|sesion atrasada|reprogramar|replanificar|que me toca hoy)/.test(
        lower
      )
    ) {
      // STRICT RULE: Pass ONLY real canonical records and real profile (NEVER fabricate synthetic AttendanceLog/LiftLog!)
      const source = params.canonicalSourceData;
      const orchestrated = orchestrateAlbaIntelligenceQuery({
        question: cleanMessage,
        uid: source?.profile?.uid,
        profile: source?.profile ?? null,
        trainingPrograms: source?.trainingPrograms ?? [],
        routines,
        logs: source?.logs ?? [],
        liftLogs: source?.liftLogs ?? [],
        weightLogs: source?.weights ?? [],
        coachMemory: source?.coachMemory ?? chatContext.coachMemory,
        weeklyTargetDays: source?.profile?.weeklyTargetDays ?? (chatContext.weeklyTargetDays || undefined),
      });
      if (orchestrated.deterministicAnswer) {
        answerParts.push(orchestrated.deterministicAnswer);
        groundedFactsUsed.push(`Motor Autónomo Alba ${orchestrated.brief.engineVersion} (${orchestrated.intent})`);
        if (orchestrated.brief.missingData.length > 0 && !source) {
          missingDataNotices.push('Se requiere el historial completo real del perfil para un análisis personalizado profundo.');
        }
      }
    }
  }

  // 1. Exercise swap in existing routine ONLY if user asks inside a sports/training context
  if (
    knowledgeSnapshot.isSportsRelated &&
    /cambiar|sustituir|molest|dolor|reemplaz/.test(lower) &&
    routines.length > 0 &&
    !knowledgeSnapshot.safetyEvaluation.mustAdviseNotTraining
  ) {
    const routineWithMatch =
      routines.find((r) =>
        r.exercises.some((ex) => lower.includes(ex.name.toLowerCase().split(' ')[0]))
      ) || routines[0];
    const targetEx =
      routineWithMatch.exercises.find((ex) =>
        lower.includes(ex.name.toLowerCase().split(' ')[0])
      ) || routineWithMatch.exercises[0];

    if (targetEx) {
      const lims = [...(chatContext.coachMemory?.jointLimitations || [])] as JointLimitationFlag[];
      if (/muñeca|muneca/.test(lower) && !lims.includes('wrist_pain')) lims.push('wrist_pain');
      if (/hombro/.test(lower) && !lims.includes('shoulder_impingement')) lims.push('shoulder_impingement');
      if (/lumbar|espalda baja/.test(lower) && !lims.includes('lower_back')) lims.push('lower_back');
      if (/rodilla/.test(lower) && !lims.includes('knee_pain')) lims.push('knee_pain');

      const subs = findExerciseSubstitutes({
        exerciseName: targetEx.name,
        muscleGroup: targetEx.muscleGroup,
        equipment: (chatContext.coachMemory?.preferredEquipment?.length
          ? chatContext.coachMemory.preferredEquipment
          : ['gym', 'bodyweight', 'suelo']) as EquipmentCategoryId[],
        limitations: lims,
      });

      if (subs.length > 0) {
        const rep = subs[0];
        answerParts.push(
          `En tu rutina "${routineWithMatch.title}", puedes sustituir "${targetEx.name}" por "${rep.name}" para proteger la articulación manteniendo el patrón de movimiento (${rep.movementPattern}).`
        );
        suggestedActions.push({
          type: 'swap_exercise',
          label: `Sustituir por ${rep.name}`,
          description: `En rutina "${routineWithMatch.title}"`,
          payload: {
            routineId: routineWithMatch.id,
            targetExerciseName: targetEx.name,
            replacementExerciseId: rep.id,
            replacementName: rep.name,
            replacementMuscleGroup: rep.muscleGroup,
            replacementLoadType: rep.loadType,
            replacementRestSeconds: rep.defaultRestSeconds,
            replacementCapability: rep.targetCapability,
          },
        });
      }
    }
  }

  const isNutritionTopic =
    shiftEval.topicId === 'nutrition' ||
    (knowledgeSnapshot.isSportsRelated &&
      !knowledgeSnapshot.matchedMyth &&
      shiftEval.topicId !== 'supplementation' &&
      /\b(calorias|macros|mi nutricion|comida de hoy|escaner|food scanner)\b/.test(lower));

  const isStatsTopic =
    shiftEval.topicId === 'challenges_stats' ||
    (knowledgeSnapshot.isSportsRelated &&
      !knowledgeSnapshot.matchedMyth &&
      /\b(mis estadisticas|mi progreso|mi peso|imc|mi asistencia|mi racha)\b/.test(lower));

  const isRoutineTopic =
    shiftEval.topicId === 'routine_adjustment' ||
    (knowledgeSnapshot.isSportsRelated &&
      /\b(mi rutina|rutina actual|adaptar carga|descarga esta semana|mesociclo|mi programa)\b/.test(lower));

  if (isNutritionTopic) {
    if (chatContext.todayMealsCount > 0) {
      answerParts.push(
        `Hoy llevas ${chatContext.todayMealsCount} comida(s) registrada(s): ${chatContext.todayCaloriesKcal} kcal y ${chatContext.todayProteinG} g de proteína (promedio histórico: ${chatContext.avgDailyCaloriesKcal ?? chatContext.todayCaloriesKcal} kcal/día). Puedes escanear o añadir el resto de tus comidas en Alba Food Scanner.`
      );
    } else if (chatContext.nutritionLogsCount > 0) {
      answerParts.push(
        `Tienes ${chatContext.nutritionLogsCount} comida(s) en tu historial (promedio ${chatContext.avgDailyCaloriesKcal ?? 0} kcal/día), pero hoy todavía no registras ninguna. Abre Alba Food Scanner para escanear o sumar tus platos de hoy.`
      );
    } else {
      answerParts.push(
        'Orientación nutricional: aún no tienes comidas registradas hoy; registra tus platos con Alba Food Scanner si quieres ajustar calorías y proteína a tu objetivo real.'
      );
    }
    suggestedActions.push({
      type: 'open_scanner',
      label: 'Ir a Alba Food Scanner',
      description: 'Escanea un plato con IA, código de barras o busca alimentos.',
    });
  }

  if (isStatsTopic) {
    answerParts.push(
      `Resumen actual verificado: ${chatContext.attendanceCount} sesiones acumuladas (${weeklyTargetLabel}), ${chatContext.liftLogsCount} marcas guardadas${
        chatContext.latestBodyWeightKg ? ` y último peso corporal de ${chatContext.latestBodyWeightKg} kg` : ''
      }.`
    );
    suggestedActions.push({
      type: 'open_stats',
      label: 'Ver estadísticas',
      description: 'Consulta calendario de asistencia, marcas, peso corporal e IMC.',
    });
  }

  const activeProg = chatContext.activePrograms[0];
  const activeAdaptation = activeProg ? adaptationsByProgramId[activeProg.id] : undefined;

  if (isRoutineTopic) {
    suggestedActions.push({
      type: 'open_routines',
      label: routines.length > 0 ? 'Ver mi rutina' : 'Ir a Entrenamiento',
      description: routines[0]
        ? `Abrir rutina "${routines[0].title}"`
        : 'Crea o configura tu rutina de entrenamiento.',
      ...(routines[0] ? { payload: { routineId: routines[0].id } } : {}),
    });

    if (activeProg && activeAdaptation) {
      if (activeAdaptation.proposal) {
        answerParts.push(
          `Tu programa "${activeProg.title}" (v${activeProg.currentVersion}) tiene una propuesta activa basada en ${activeAdaptation.analyzedSessionsCount} sesiones y ${activeAdaptation.analyzedLiftLogsCount} marcas: ${activeAdaptation.proposal.title}. ${activeAdaptation.proposal.rationale}`
        );
        suggestedActions.push({
          type: 'apply_adaptation',
          label: `Aplicar v${activeProg.currentVersion + 1}: ${activeAdaptation.proposal.title.slice(0, 42)}`,
          description: activeAdaptation.proposal.proposedChangesSummary,
          payload: { programId: activeProg.id },
        });
      } else {
        const mesoNote = activeProg.mesocyclePhaseLabel
          ? ` Mesociclo actual: ${activeProg.mesocyclePhaseLabel} (adherencia 14d: ${activeProg.adherencePct ?? 0}%).`
          : '';
        answerParts.push(
          `Estado de "${activeProg.title}": ${activeAdaptation.honestyNotice}${mesoNote}`
        );
      }
    } else if (chatContext.activePrograms.length === 0) {
      answerParts.push(
        `Actualmente tienes ${chatContext.routinesCount} rutinas creadas y ningún programa periodizado activo en Alba Intelligence.`
      );
      suggestedActions.push({
        type: 'create_program',
        label: 'Crear programa inteligente personalizado',
        description: 'Te haré 2-3 preguntas rápidas para diseñarlo.',
        payload: { goalPrompt: 'Quiero crear un nuevo programa adaptado a mi nivel y equipo' },
      });
    }
  }

  // Open-knowledge & cross-domain answer (myths, sexual education, illness, science, sports disciplines, curiosities)
  if (
    !isNutritionTopic &&
    !isStatsTopic &&
    (!isRoutineTopic || answerParts.length === 0 || Boolean(quickAnswer))
  ) {
    if (quickAnswer && !knowledgeSnapshot.matchedMyth) {
      answerParts.push(quickAnswer.answer);
    } else if (shiftEval.topicId === 'general_unclassified') {
      answerParts.push(LOCAL_NO_KNOWLEDGE_ANSWER);
    } else if (knowledgeSnapshot.isSportsRelated && !knowledgeSnapshot.matchedMyth) {
      const modePrefix =
        knowledgeSnapshot.guidanceMode === 'personalized'
          ? `[Guía personalizada · ${knowledgeSnapshot.topicLabel}]`
          : `[Orientación exploratoria · ${knowledgeSnapshot.topicLabel}]`;
      answerParts.push(`${modePrefix} ${knowledgeSnapshot.educationalSummary}`);
    } else {
      answerParts.push(knowledgeSnapshot.educationalSummary);
    }

    if (knowledgeSnapshot.prerequisiteNote) {
      answerParts.push(knowledgeSnapshot.prerequisiteNote);
    }

    if (knowledgeSnapshot.matchingExercises.length > 0) {
      const exList = knowledgeSnapshot.matchingExercises
        .map((e) => `${e.name} (${e.muscleGroup})`)
        .join(', ');
      answerParts.push(`Ejercicios de referencia en el catálogo Alba: ${exList}.`);
    }

    if (
      knowledgeSnapshot.isSportsRelated &&
      knowledgeSnapshot.guidanceMode === 'exploratory' &&
      !knowledgeSnapshot.matchedMyth &&
      knowledgeSnapshot.suggestedGoalPrompt &&
      knowledgeSnapshot.suggestedDisciplineId
    ) {
      suggestedActions.push({
        type: 'create_program',
        label: `Explorar plan de ${knowledgeSnapshot.disciplineLabel || knowledgeSnapshot.topicLabel}`,
        description: 'Solo si quieres generar un programa nuevo; no cambia tu rutina actual.',
        payload: {
          disciplineId: knowledgeSnapshot.suggestedDisciplineId,
          goalPrompt: knowledgeSnapshot.suggestedGoalPrompt,
        },
      });
    }
  }

  if (
    knowledgeSnapshot.isSportsRelated &&
    (shiftEval.topicId === 'exercise_technique' || /alba form|video tecnico|correccion tecnica/.test(lower))
  ) {
    suggestedActions.push({
      type: 'open_alba_form',
      label: 'Abrir Alba Form (análisis técnico)',
    });
  }

  if (shiftEval.topicShift) {
    answerParts.push(shiftEval.topicShift.confirmationPrompt);
  }

  // Proportional safety/medical note: ONLY when clinical/medical/illness/injury risk applies
  if (
    knowledgeSnapshot.safetyEvaluation.mustAdviseMedicalEvaluation &&
    !knowledgeSnapshot.safetyEvaluation.redFlagBanner
  ) {
    answerParts.push(
      'Nota de salud: esta explicación es educativa y orientativa; si los síntomas persisten, empeoran o tomas medicación pautada, consúltalo con un profesional sanitario.'
    );
  }

  const relevantResearch = knowledgeSnapshot.relevantResearch.slice(0, 2);

  return {
    answer: answerParts.join('\n\n'),
    groundedFactsUsed,
    missingDataNotices,
    detectedTopicId: shiftEval.topicId,
    detectedTopicLabel: shiftEval.topicLabel,
    guidanceMode: knowledgeSnapshot.guidanceMode,
    isSportsRelated: knowledgeSnapshot.isSportsRelated,
    safetyLevel: knowledgeSnapshot.safetyEvaluation.riskLevel,
    evidenceTierSummary: quickAnswer ? quickAnswer.evidenceTier : knowledgeSnapshot.evidenceTierSummary,
    memoryConsentRequired: knowledgeSnapshot.safetyEvaluation.isSensitiveIntimateOrMedical,
    topicShift: shiftEval.topicShift,
    evidenceIds: relevantResearch.map((r) => r.id),
    evidenceDetails: relevantResearch.map((r) => ({
      id: r.id,
      title: r.title,
      authors: r.authors,
      year: r.year,
      studiedPopulation: r.studiedPopulation,
      limitations: r.limitations,
      confidenceLevel: r.confidenceLevel,
    })),
    externalSources: knowledgeSnapshot.institutionalLinks,
    suggestedActions: suggestedActions.slice(0, 4),
    sourceMode: 'local_deterministic',
    degradedReason: effectiveReason,
    ...(params.degradedDetail ? { degradedDetail: params.degradedDetail } : {}),
    modelUsed: 'deterministic_engine',
    honestNotice,
  };
}

export async function requestHybridCoachPlan(params: {
  userId: string;
  goalText: string;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  knownContext: HybridCoachPlanKnownContext;
  signal?: AbortSignal;
}): Promise<HybridCoachPlanResponse> {
  const user = auth.currentUser;
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  if (!isOnline) {
    return buildDeterministicLocalPlan({ ...params, degradedReason: 'offline' });
  }
  if (!user) {
    return buildDeterministicLocalPlan({ ...params, degradedReason: 'auth_required' });
  }

  const perf = createAiPerfTracker('/api/ai/coach-plan');
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/ai/coach-plan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        goalText: params.goalText,
        conversationHistory: params.conversationHistory.slice(-8),
        knownContext: params.knownContext,
      }),
      signal: params.signal,
    });
    const serverTiming = res.headers?.get?.('Server-Timing') || null;
    perf.attachServerTiming(serverTiming);

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      configured?: boolean;
      reason?: string;
      error?: string;
      status?: 'needs_info' | 'ready';
      assistantMessage?: string;
      missingQuestions?: HybridCoachQuestion[];
      validatedProposal?: ValidatedAiProposalResult;
      memorySuggestions?: HybridMemorySuggestion;
      modelUsed?: string;
      usage?: { dailyUsed: number; dailyLimit: number; remainingToday: number };
    };

    if (res.status === 400 || res.status === 429) {
      perf.finish({ meta: { ok: false, status: res.status }, recordFirstTextIfMissing: false });
      throw new AlbaUserActionError(
        data.error || 'Solicitud rechazada o cuota alcanzada.',
        res.status
      );
    }

    if (!res.ok || !data.ok) {
      perf.finish({ meta: { ok: false, fallback: true } });
      const classified = classifyHttpDegradedFallback(res.status, data);
      return buildDeterministicLocalPlan({
        ...params,
        degradedReason: classified.reason,
        degradedDetail: classified.detail,
      });
    }

    perf.finish({ meta: { ok: true } });
    return {
      status: data.status === 'ready' && data.validatedProposal ? 'ready' : 'needs_info',
      assistantMessage:
        data.assistantMessage || 'Propuesta revisada y validada con el motor determinístico.',
      missingQuestions: data.missingQuestions || [],
      validatedProposal: data.validatedProposal,
      memorySuggestions: data.memorySuggestions,
      sourceMode: 'gemini_hybrid',
      modelUsed: data.modelUsed || 'gemini-4-hydrogen',
      honestNotice:
        'Diseño híbrido: Gemini + validación determinística estricta (catálogo, equipo y prerrequisitos).',
      usage: data.usage,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof AlbaUserActionError) {
      throw err;
    }
    return buildDeterministicLocalPlan({
      ...params,
      degradedReason: 'network_error',
      degradedDetail: err instanceof Error ? err.message : undefined,
    });
  }
}

export async function requestHybridCoachChat(params: {
  message: string;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  chatContext: AthleteContextBundle['chatContext'];
  canonicalSourceData?: AthleteContextBundle['canonicalSourceData'];
  adaptationsByProgramId: Record<string, AdaptationAnalysisResult>;
  routines: WorkoutRoutine[];
  previousTopicId?: AlbaTopicId | null;
  pausedTopicIds?: AlbaTopicId[];
  signal?: AbortSignal;
}): Promise<HybridCoachChatResponse> {
  const user = auth.currentUser;
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  if (!isOnline) {
    return buildDeterministicLocalChat({ ...params, degradedReason: 'offline' });
  }
  if (!user) {
    return buildDeterministicLocalChat({ ...params, degradedReason: 'auth_required' });
  }

  const localShiftFallback = evaluateTopicShift({
    message: params.message,
    previousTopicId: params.previousTopicId,
    pausedTopicIds: params.pausedTopicIds,
  });
  const localKnowledgeFallback = buildMultiDisciplineKnowledgeSnapshot({
    topicId: localShiftFallback.topicId,
    message: params.message,
    activePrograms: params.chatContext.activePrograms,
    routineDisciplines: params.chatContext.routineDetails?.map((r) => r.discipline || ''),
    attendanceCount: params.chatContext.attendanceCount,
    nutritionLogsCount: params.chatContext.nutritionLogsCount,
  });

  const requestBody = JSON.stringify({
    message: params.message,
    conversationHistory: params.conversationHistory.slice(-8),
    previousTopicId: params.previousTopicId || null,
    pausedTopicIds: params.pausedTopicIds || [],
    context: params.chatContext,
  });

  type CoachChatHttpPayload = {
    ok?: boolean;
    configured?: boolean;
    reason?: string;
    error?: string;
    answer?: string;
    groundedFactsUsed?: string[];
    missingDataNotices?: string[];
    detectedTopicId?: AlbaTopicId;
    detectedTopicLabel?: string;
    guidanceMode?: 'exploratory' | 'personalized';
    isSportsRelated?: boolean;
    safetyLevel?: TopicRiskLevel;
    evidenceTierSummary?: EvidenceTier;
    memoryConsentRequired?: boolean;
    topicShift?: AlbaTopicShiftInfo | null;
    evidenceIds?: string[];
    evidenceDetails?: HybridEvidenceDetail[];
    externalSources?: ExternalSourceCitation[];
    suggestedActions?: AlbaCoachSuggestedAction[];
    memoryUpdates?: HybridMemorySuggestion;
    modelUsed?: string;
    usage?: { dailyUsed: number; dailyLimit: number; remainingToday: number };
  };

  let failure: { reason: AlbaDegradedReason; detail?: string } = {
    reason: 'network_error',
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    if (params.signal?.aborted) {
      throw new DOMException('Consulta cancelada.', 'AbortError');
    }

    const attemptController = new AbortController();
    const timeoutId = setTimeout(() => attemptController.abort(), CLIENT_CHAT_TIMEOUT_MS);
    const onParentAbort = () => attemptController.abort();
    params.signal?.addEventListener('abort', onParentAbort, { once: true });

    let shouldRetry = false;

    const attemptPerf = createAiPerfTracker('/api/ai/coach-chat');
    try {
      const token = await user.getIdToken(attempt > 0);
      const res = await fetch('/api/ai/coach-chat', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: requestBody,
        signal: attemptController.signal,
      });
      attemptPerf.attachServerTiming(res.headers?.get?.('Server-Timing') || null);

      const rawBody = await res.text();
      let data: CoachChatHttpPayload | null = null;
      if (rawBody) {
        try {
          data = JSON.parse(rawBody) as CoachChatHttpPayload;
        } catch {
          data = null;
        }
      }

      if (res.status === 400 || res.status === 429) {
        attemptPerf.finish({ meta: { ok: false, status: res.status }, recordFirstTextIfMissing: false });
        throw new AlbaUserActionError(
          data?.error || 'No se pudo procesar tu consulta o alcanzaste tu límite.',
          res.status
        );
      }

      if (!data) {
        const contentType = res.headers.get('content-type') || '';
        console.warn('[AlbaIntelligence] Respuesta no JSON de /api/ai/coach-chat', {
          status: res.status,
          contentType,
          bodyStart: rawBody.slice(0, 160),
        });
        failure = {
          reason: 'invalid_response',
          detail: `HTTP ${res.status}, ${contentType.split(';')[0] || 'sin content-type'}, ${
            rawBody ? 'cuerpo no JSON' : 'cuerpo vacío'
          }`,
        };
        shouldRetry = true;
      } else if (!res.ok || !data.ok || !data.answer) {
        failure = classifyHttpDegradedFallback(res.status, data);
        shouldRetry =
          (res.status === 502 ||
            res.status === 503 ||
            res.status === 504 ||
            (res.ok && Boolean(data.ok) && !data.answer)) &&
          !(res.status === 503 && data.configured === false);
      } else {
        attemptPerf.finish({ meta: { ok: true, mode: 'json' } });
        const memoryConsentRequired = Boolean(
          data.memoryConsentRequired ??
            localKnowledgeFallback.safetyEvaluation.isSensitiveIntimateOrMedical
        );

        return {
          answer: data.answer,
          groundedFactsUsed: data.groundedFactsUsed || [],
          missingDataNotices: data.missingDataNotices || [],
          detectedTopicId: data.detectedTopicId || localShiftFallback.topicId,
          detectedTopicLabel: data.detectedTopicLabel || localShiftFallback.topicLabel,
          guidanceMode: data.guidanceMode || localKnowledgeFallback.guidanceMode,
          isSportsRelated: data.isSportsRelated ?? localKnowledgeFallback.isSportsRelated,
          safetyLevel: data.safetyLevel || localKnowledgeFallback.safetyEvaluation.riskLevel,
          evidenceTierSummary:
            data.evidenceTierSummary || localKnowledgeFallback.evidenceTierSummary,
          memoryConsentRequired,
          topicShift: data.topicShift !== undefined ? data.topicShift : localShiftFallback.topicShift,
          evidenceIds: data.evidenceIds || [],
          evidenceDetails: data.evidenceDetails || [],
          externalSources: Array.isArray(data.externalSources)
            ? data.externalSources
            : localKnowledgeFallback.institutionalLinks,
          suggestedActions: memoryConsentRequired
            ? (data.suggestedActions || []).filter((a) => a.type !== 'remember_preference')
            : data.suggestedActions || [],
          memoryUpdates: memoryConsentRequired ? undefined : data.memoryUpdates,
          sourceMode: 'gemini_hybrid',
          modelUsed: data.modelUsed || 'gemini-4-hydrogen',
          honestNotice:
            'Gemini Híbrido activo (conocimiento abierto + catálogo científico y fuentes verificadas).',
          usage: data.usage,
        };
      }
    } catch (err) {
      if (err instanceof AlbaUserActionError) {
        throw err;
      }
      if (params.signal?.aborted) {
        throw new DOMException('Consulta cancelada.', 'AbortError');
      }
      if ((err instanceof DOMException && err.name === 'AbortError') || attemptController.signal.aborted) {
        failure = { reason: 'timeout', detail: 'sin respuesta tras 55 s' };
      } else {
        failure = {
          reason: 'network_error',
          detail: err instanceof Error ? err.message : undefined,
        };
      }
      shouldRetry = true;
    } finally {
      clearTimeout(timeoutId);
      params.signal?.removeEventListener('abort', onParentAbort);
    }

    if (!shouldRetry || attempt > 0) {
      break;
    }

    await new Promise<void>((resolve, reject) => {
      if (params.signal?.aborted) {
        reject(new DOMException('Consulta cancelada.', 'AbortError'));
        return;
      }
      let pauseTimer: ReturnType<typeof setTimeout>;
      const onPauseAbort = () => {
        clearTimeout(pauseTimer);
        reject(new DOMException('Consulta cancelada.', 'AbortError'));
      };
      pauseTimer = setTimeout(() => {
        params.signal?.removeEventListener('abort', onPauseAbort);
        resolve();
      }, 900);
      params.signal?.addEventListener('abort', onPauseAbort, { once: true });
    });
  }

  return buildDeterministicLocalChat({
    ...params,
    degradedReason: failure.reason,
    degradedDetail: failure.detail,
  });
}

export async function requestHybridCoachChatStream(params: {
  message: string;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  chatContext: AthleteContextBundle['chatContext'];
  canonicalSourceData?: AthleteContextBundle['canonicalSourceData'];
  adaptationsByProgramId: Record<string, AdaptationAnalysisResult>;
  routines: WorkoutRoutine[];
  previousTopicId?: AlbaTopicId | null;
  pausedTopicIds?: AlbaTopicId[];
  signal?: AbortSignal;
  onMeta?: (meta: {
    detectedTopicId: AlbaTopicId;
    detectedTopicLabel: string;
    guidanceMode: 'exploratory' | 'personalized';
    isSportsRelated: boolean;
    safetyLevel: TopicRiskLevel;
    evidenceTierSummary: EvidenceTier;
    memoryConsentRequired: boolean;
    topicShift: AlbaTopicShiftInfo | null;
    externalSources: ExternalSourceCitation[];
    usage?: { dailyUsed: number; dailyLimit: number; remainingToday: number };
    modelUsed?: string;
  }) => void;
  onDelta?: (delta: string, accumulated: string) => void;
}): Promise<HybridCoachChatResponse> {
  const user = auth.currentUser;
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  if (!isOnline) {
    return buildDeterministicLocalChat({ ...params, degradedReason: 'offline' });
  }
  if (!user) {
    return buildDeterministicLocalChat({ ...params, degradedReason: 'auth_required' });
  }
  if (params.signal?.aborted) {
    throw new DOMException('Consulta cancelada.', 'AbortError');
  }

  const localShiftFallback = evaluateTopicShift({
    message: params.message,
    previousTopicId: params.previousTopicId,
    pausedTopicIds: params.pausedTopicIds,
  });
  const localKnowledgeFallback = buildMultiDisciplineKnowledgeSnapshot({
    topicId: localShiftFallback.topicId,
    message: params.message,
    activePrograms: params.chatContext.activePrograms,
    routineDisciplines: params.chatContext.routineDetails?.map((r) => r.discipline || ''),
    attendanceCount: params.chatContext.attendanceCount,
    nutritionLogsCount: params.chatContext.nutritionLogsCount,
  });

  const requestBody = JSON.stringify({
    message: params.message,
    conversationHistory: params.conversationHistory.slice(-8),
    previousTopicId: params.previousTopicId || null,
    pausedTopicIds: params.pausedTopicIds || [],
    context: params.chatContext,
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_CHAT_TIMEOUT_MS + 10_000);
  const onParentAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onParentAbort, { once: true });

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const streamPerf = createAiPerfTracker('/api/ai/coach-chat-stream');

  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/ai/coach-chat-stream', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        Accept: 'text/event-stream, application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: requestBody,
      signal: controller.signal,
    });

    streamPerf.attachServerTiming(res.headers?.get?.('Server-Timing') || null);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (!contentType.includes('text/event-stream')) {
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        configured?: boolean;
        reason?: string;
        error?: string;
      };
      if (res.status === 400 || res.status === 429) {
        streamPerf.finish({ meta: { ok: false, status: res.status }, recordFirstTextIfMissing: false });
        throw new AlbaUserActionError(
          data.error || 'No se pudo procesar tu consulta o alcanzaste tu límite.',
          res.status
        );
      }
      if (res.status === 503 || res.status === 401 || res.status === 403) {
        streamPerf.finish({ meta: { ok: false, fallback: true } });
        const classified = classifyHttpDegradedFallback(res.status, data);
        return buildDeterministicLocalChat({
          ...params,
          degradedReason: classified.reason,
          degradedDetail: classified.detail,
        });
      }
      // Fallback transparently to non-streaming /api/ai/coach-chat if proxy/endpoint isn't SSE
      return await requestHybridCoachChat(params);
    }

    if (!res.body) {
      return await requestHybridCoachChat(params);
    }

    reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';
    let accumulatedText = '';
    let donePayload: (Partial<HybridCoachChatResponse> & { ok?: boolean; serverTiming?: Record<string, number> }) | null = null;
    let streamError: { statusCode?: number; error?: string } | null = null;

    const processFrame = (rawFrame: string) => {
      const lines = rawFrame.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (!line || line.startsWith(':')) continue;
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) return;
      const rawData = dataLines.join('\n');
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawData) as Record<string, unknown>;
      } catch {
        return;
      }

      if (eventName === 'meta') {
        params.onMeta?.(parsed as Parameters<NonNullable<typeof params.onMeta>>[0]);
      } else if (eventName === 'delta') {
        const chunk = typeof parsed.text === 'string' ? parsed.text : '';
        if (chunk) {
          if (accumulatedText.trim().length === 0 && chunk.trim().length > 0) {
            streamPerf.markFirstText({ meta: { mode: 'stream' } });
          }
          accumulatedText += chunk;
          params.onDelta?.(chunk, accumulatedText);
        }
      } else if (eventName === 'done') {
        donePayload = parsed as Partial<HybridCoachChatResponse> & {
          ok?: boolean;
          serverTiming?: Record<string, number>;
        };
        if (donePayload.serverTiming && typeof donePayload.serverTiming === 'object') {
          streamPerf.attachServerTiming(donePayload.serverTiming);
        }
      } else if (eventName === 'error') {
        if (parsed.serverTiming && typeof parsed.serverTiming === 'object') {
          streamPerf.attachServerTiming(parsed.serverTiming as Record<string, number>);
        }
        streamError = {
          statusCode: typeof parsed.statusCode === 'number' ? parsed.statusCode : 502,
          error: typeof parsed.error === 'string' ? parsed.error : 'Error en streaming',
        };
      }
    };

    while (true) {
      if (params.signal?.aborted) {
        await reader.cancel().catch(() => undefined);
        throw new DOMException('Consulta cancelada.', 'AbortError');
      }
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      let separatorIdx = sseBuffer.search(/\r?\n\r?\n/);
      while (separatorIdx !== -1) {
        const frame = sseBuffer.slice(0, separatorIdx);
        const matchLen = sseBuffer.slice(separatorIdx).startsWith('\r\n\r\n') ? 4 : 2;
        sseBuffer = sseBuffer.slice(separatorIdx + matchLen);
        processFrame(frame);
        separatorIdx = sseBuffer.search(/\r?\n\r?\n/);
      }
    }

    if (sseBuffer.trim()) {
      processFrame(sseBuffer);
    }

    if (streamError) {
      const se = streamError as { statusCode?: number; error?: string };
      if (se.statusCode === 400 || se.statusCode === 429) {
        throw new AlbaUserActionError(
          se.error || 'No se pudo procesar tu consulta o alcanzaste tu límite.',
          se.statusCode
        );
      }
      if (accumulatedText.trim().length >= 25) {
        return {
          answer: accumulatedText.trim(),
          groundedFactsUsed: [],
          missingDataNotices: [],
          detectedTopicId: localShiftFallback.topicId,
          detectedTopicLabel: localShiftFallback.topicLabel,
          guidanceMode: localKnowledgeFallback.guidanceMode,
          isSportsRelated: localKnowledgeFallback.isSportsRelated,
          safetyLevel: localKnowledgeFallback.safetyEvaluation.riskLevel,
          evidenceTierSummary: localKnowledgeFallback.evidenceTierSummary,
          memoryConsentRequired: localKnowledgeFallback.safetyEvaluation.isSensitiveIntimateOrMedical,
          topicShift: localShiftFallback.topicShift,
          evidenceIds: [],
          evidenceDetails: [],
          externalSources: localKnowledgeFallback.institutionalLinks,
          suggestedActions: [],
          sourceMode: 'gemini_hybrid',
          modelUsed: 'gemini-4-hydrogen',
          honestNotice: 'Gemini Híbrido (respuesta parcial recibida en streaming).',
        };
      }
      return buildDeterministicLocalChat({
        ...params,
        degradedReason: 'gemini_upstream_error',
        degradedDetail: se.error,
      });
    }

    if (!donePayload) {
      if (accumulatedText.trim().length >= 20) {
        donePayload = { ok: true, answer: accumulatedText.trim() };
      } else {
        return await requestHybridCoachChat(params);
      }
    }

    const finalData = donePayload as Partial<HybridCoachChatResponse> & { ok?: boolean };
    const finalAnswer = (finalData.answer || accumulatedText).trim();
    if (!finalAnswer) {
      return await requestHybridCoachChat(params);
    }

    const memoryConsentRequired = Boolean(
      finalData.memoryConsentRequired ??
        localKnowledgeFallback.safetyEvaluation.isSensitiveIntimateOrMedical
    );

    streamPerf.finish({ meta: { ok: true, mode: 'stream' } });

    return {
      answer: finalAnswer,
      groundedFactsUsed: finalData.groundedFactsUsed || [],
      missingDataNotices: finalData.missingDataNotices || [],
      detectedTopicId: finalData.detectedTopicId || localShiftFallback.topicId,
      detectedTopicLabel: finalData.detectedTopicLabel || localShiftFallback.topicLabel,
      guidanceMode: finalData.guidanceMode || localKnowledgeFallback.guidanceMode,
      isSportsRelated: finalData.isSportsRelated ?? localKnowledgeFallback.isSportsRelated,
      safetyLevel: finalData.safetyLevel || localKnowledgeFallback.safetyEvaluation.riskLevel,
      evidenceTierSummary:
        finalData.evidenceTierSummary || localKnowledgeFallback.evidenceTierSummary,
      memoryConsentRequired,
      topicShift: finalData.topicShift !== undefined ? finalData.topicShift : localShiftFallback.topicShift,
      evidenceIds: finalData.evidenceIds || [],
      evidenceDetails: finalData.evidenceDetails || [],
      externalSources: Array.isArray(finalData.externalSources)
        ? finalData.externalSources
        : localKnowledgeFallback.institutionalLinks,
      suggestedActions: memoryConsentRequired
        ? (finalData.suggestedActions || []).filter((a) => a.type !== 'remember_preference')
        : finalData.suggestedActions || [],
      memoryUpdates: memoryConsentRequired ? undefined : finalData.memoryUpdates,
      sourceMode: 'gemini_hybrid',
      modelUsed: finalData.modelUsed || 'gemini-4-hydrogen',
      honestNotice:
        'Gemini Híbrido activo en tiempo real (streaming + catálogo científico y fuentes verificadas).',
      usage: finalData.usage,
    };
  } catch (err) {
    if (err instanceof AlbaUserActionError) {
      throw err;
    }
    if (params.signal?.aborted) {
      if (reader) {
        await reader.cancel().catch(() => undefined);
      }
      throw new DOMException('Consulta cancelada.', 'AbortError');
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      return buildDeterministicLocalChat({
        ...params,
        degradedReason: 'timeout',
        degradedDetail: 'sin respuesta tras 65 s',
      });
    }
    return buildDeterministicLocalChat({
      ...params,
      degradedReason: 'network_error',
      degradedDetail: err instanceof Error ? err.message : undefined,
    });
  } finally {
    clearTimeout(timeoutId);
    params.signal?.removeEventListener('abort', onParentAbort);
  }
}

export function lookupCatalogExerciseById(exerciseId: string) {
  return ENGINE_EXERCISES.find((e) => e.id === exerciseId) || null;
}

export interface HybridProgramAdaptationResponse {
  justified: boolean;
  assistantMessage: string;
  rationale: string;
  proposedKind: AdaptationProposal['kind'] | 'none';
  targetPhase: MesocyclePhaseId;
  proposedChangesSummary: string;
  evidenceIds: string[];
  evidenceDetails: HybridEvidenceDetail[];
  validatedProposal: AdaptationProposal | null;
  sourceMode: 'gemini_hybrid' | 'local_deterministic';
  degradedReason?: AlbaDegradedReason;
  degradedDetail?: string;
  modelUsed: string;
  honestNotice: string;
  usage?: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

function buildDeterministicLocalAdaptationResponse(params: {
  analysis: AdaptationAnalysisResult;
  program: TrainingProgramRecord;
  degradedReason?: AlbaDegradedReason;
  degradedDetail?: string;
}): HybridProgramAdaptationResponse {
  const effectiveReason: AlbaDegradedReason = params.degradedReason || 'gemini_not_configured';
  const proposal = params.analysis.proposal;
  const targetPhase: MesocyclePhaseId =
    proposal?.kind === 'deload'
      ? 'descarga'
      : proposal?.targetPhase || params.analysis.mesocycle?.phase || 'acumulacion';

  return {
    justified: Boolean(proposal),
    assistantMessage: proposal
      ? `Motor determinístico: ${proposal.title}`
      : 'Plan estable: tus registros actuales no justifican modificar la programación.',
    rationale: proposal ? proposal.rationale : params.analysis.honestyNotice,
    proposedKind: proposal ? proposal.kind : 'none',
    targetPhase,
    proposedChangesSummary: proposal ? proposal.proposedChangesSummary : 'Sin cambios propuestos.',
    evidenceIds: [],
    evidenceDetails: [],
    validatedProposal: proposal,
    sourceMode: 'local_deterministic',
    degradedReason: effectiveReason,
    ...(params.degradedDetail ? { degradedDetail: params.degradedDetail } : {}),
    modelUsed: 'deterministic-adaptation-engine',
    honestNotice: buildDegradedHonestNotice(effectiveReason, 'adapt', params.degradedDetail),
  };
}

export async function requestHybridProgramAdaptation(params: {
  program: TrainingProgramRecord;
  routines: WorkoutRoutine[];
  liftLogs: LiftLog[];
  attendanceLogs: AttendanceLog[];
  analysis: AdaptationAnalysisResult;
  userNote?: string;
  signal?: AbortSignal;
}): Promise<HybridProgramAdaptationResponse> {
  const user = auth.currentUser;
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!isOnline) {
    return buildDeterministicLocalAdaptationResponse({
      analysis: params.analysis,
      program: params.program,
      degradedReason: 'offline',
    });
  }
  if (!user) {
    return buildDeterministicLocalAdaptationResponse({
      analysis: params.analysis,
      program: params.program,
      degradedReason: 'auth_required',
    });
  }

  const validSessionsCount = params.attendanceLogs.filter(isCountableAttendanceLog).length;
  const validLifts = params.liftLogs
    .filter(isCountableLiftLog)
    .slice(-18)
    .map((l) => ({
      exerciseName: l.exerciseName,
      weightKg: l.weightKg,
      reps: l.reps,
      sets: l.sets,
      ...(typeof l.rpe === 'number' ? { rpe: l.rpe } : {}),
      ...(typeof l.durationSeconds === 'number' ? { durationSeconds: l.durationSeconds } : {}),
      dateKey: l.dateKey,
    }));

  const programRoutines = params.routines
    .filter((r) => r.programId === params.program.id)
    .slice(0, 7)
    .map((r) => ({
      title: r.title,
      scheduledDays: r.scheduledDays,
      exercises: r.exercises.slice(0, 10).map((e) => ({
        name: e.name,
        sets: e.sets,
        reps: e.reps,
        weightKg: e.weightKg,
      })),
    }));

  const adaptPerf = createAiPerfTracker('/api/ai/coach-adapt');
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/ai/coach-adapt', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        program: {
          id: params.program.id,
          title: params.program.title,
          disciplineId: params.program.disciplineId,
          objectiveLabel: params.program.objectiveLabel,
          methodologyLabel: params.program.methodologyLabel,
          evaluatedLevel: params.program.evaluatedLevel,
          status: params.program.status,
          currentVersion: params.program.currentVersion,
          daysPerWeek: params.program.daysPerWeek,
          mesocyclePhase: params.analysis.mesocycle?.phase,
          mesocyclePhaseLabel: params.analysis.mesocycle?.phaseLabel,
          adherencePct: params.analysis.mesocycle?.adherencePct,
          averageRpe: params.analysis.mesocycle?.averageRpe,
        },
        sessionsSummary: programRoutines,
        deterministicSignals: params.analysis.signals,
        deterministicProposal: params.analysis.proposal,
        recentValidSessionsCount: validSessionsCount,
        recentValidLiftLogs: validLifts,
        userNote: params.userNote,
      }),
      signal: params.signal,
    });
    adaptPerf.attachServerTiming(res.headers?.get?.('Server-Timing') || null);

    const data = (await res.json().catch(() => ({}))) as Partial<HybridProgramAdaptationResponse> & {
      ok?: boolean;
      configured?: boolean;
      reason?: string;
      error?: string;
    };

    if (res.status === 400 || res.status === 429) {
      adaptPerf.finish({ meta: { ok: false, status: res.status }, recordFirstTextIfMissing: false });
      throw new AlbaUserActionError(
        data.error || 'No se pudo evaluar la adaptación en este momento.',
        res.status
      );
    }

    if (!res.ok || !data.ok) {
      adaptPerf.finish({ meta: { ok: false, fallback: true } });
      const classified = classifyHttpDegradedFallback(res.status, data);
      return buildDeterministicLocalAdaptationResponse({
        analysis: params.analysis,
        program: params.program,
        degradedReason: classified.reason,
        degradedDetail: classified.detail,
      });
    }

    adaptPerf.finish({ meta: { ok: true } });
    return {
      justified: Boolean(data.justified && data.validatedProposal),
      assistantMessage: data.assistantMessage || 'Evaluación completada.',
      rationale: data.rationale || 'Evaluado con el historial válido del programa.',
      proposedKind: data.proposedKind || 'none',
      targetPhase: data.targetPhase || params.analysis.mesocycle?.phase || 'acumulacion',
      proposedChangesSummary: data.proposedChangesSummary || 'Sin cambios propuestos.',
      evidenceIds: data.evidenceIds || [],
      evidenceDetails: data.evidenceDetails || [],
      validatedProposal: data.validatedProposal || null,
      sourceMode: 'gemini_hybrid',
      modelUsed: data.modelUsed || 'gemini-4-hydrogen',
      honestNotice:
        'Evaluación híbrida: Gemini + validación determinística estricta (nunca modifica el plan sin justificación real).',
      usage: data.usage,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof AlbaUserActionError) {
      throw err;
    }
    return buildDeterministicLocalAdaptationResponse({
      analysis: params.analysis,
      program: params.program,
      degradedReason: 'network_error',
      degradedDetail: err instanceof Error ? err.message : undefined,
    });
  }
}

