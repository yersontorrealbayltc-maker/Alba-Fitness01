import { GoogleGenAI } from '@google/genai';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from '../firebaseAdmin.js';
import type { ValidatedAiProposalResult } from '../../src/trainingEngine/aiProgramProposalValidator.js';
import { ENGINE_DISCIPLINES } from '../../src/trainingEngine/disciplines.js';
import { ENGINE_EXERCISES } from '../../src/trainingEngine/exercisesCatalog.js';
import { ENGINE_OBJECTIVES, METHODOLOGY_SPLITS } from '../../src/trainingEngine/objectives.js';
import { RESEARCH_KNOWLEDGE_BASE } from '../../src/trainingEngine/researchKnowledgeBase.js';
import { SKILLS_CATALOG } from '../../src/trainingEngine/skillsCatalog.js';
import type {
  AdaptationProposal,
  AdaptationSignal,
  EquipmentCategoryId,
  GymnasticsApparatusId,
  InitialCapacityAssessment,
  MesocyclePhaseId,
} from '../../src/trainingEngine/types.js';
import type {
  AlbaTopicId,
  AlbaTopicShiftInfo,
  EvidenceTier,
  ExternalSourceCitation,
  TopicRiskLevel,
} from '../../src/types.js';
import type {
  CookingMethod,
  PreparationContext,
} from '../../shared/nutritionShared.js';
import type {
  CalibrationGeometryMode,
  FoodPreparationState,
  FoodSpatialBox,
  PortionEstimationMethod,
  PortionUnit,
} from '../../shared/portionEstimationEngine.js';
import type { SkillObservabilityTrace } from '../../shared/skills/skillObservability.js';

export const GEMINI_MODELS = {
  FOOD_VISION: 'gemini-4-hydrogen',
  HEALTH_PROBE: 'gemini-4-hydrogen',
  COACH: 'gemini-4-hydrogen',
} as const;

export const GEMINI_AUTO_FALLBACK_ENABLED = false as const;

export const GEMINI_TIMEOUT_MS = 28_000;
export const FOOD_VISION_TIMEOUT_MS = 12_000;
export const FOOD_VISION_TEMPERATURE = 0.1;
export const FOOD_VISION_MAX_ITEMS = 12;
export const GEMINI_SHORT_RETRY_DELAYS_MS = [500, 1500] as const;
export const RATE_WINDOW_MS = 60_000;
export const MAX_REQUESTS_PER_MINUTE = 6;
export const MAX_REQUESTS_PER_DAY = 40;
const ESTIMATED_COST_PER_1K_INPUT_USD = 0.00015;
const ESTIMATED_COST_PER_1K_OUTPUT_USD = 0.0006;

export interface AiCoachUserContext {
  displayName?: string;
  goalLabel?: string;
  attendanceCount: number;
  recentSessionDates: string[];
  weeklyTargetDays?: number | null;
  liftLogsCount: number;
  topLifts: Array<{ exerciseName: string; weightKg: number; reps: number; dateKey: string }>;
  routinesCount: number;
  routineNames: string[];
  bodyWeightsCount: number;
  latestBodyWeightKg?: number | null;
  nutritionLogsCount: number;
  avgDailyCaloriesKcal?: number | null;
}

/**
 * Sanitizes incoming weeklyTargetDays strictly without inventing a default (like 4)
 * when the profile has not defined a weekly frequency target.
 */
export function normalizeIncomingWeeklyTargetDays(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.min(7, Math.round(parsed));
}

export interface AiCoachResponse {
  answer: string;
  groundedFactsUsed: string[];
  missingDataNotices: string[];
  modelUsed: string;
  usage: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

export interface GeminiAnalyzedIngredient {
  name: string;
  searchQuery: string;
  estimatedGrams: number;
  confidence: 'alta' | 'media' | 'baja';
  cookingMethod?: CookingMethod | null;
  preparationState?: FoodPreparationState | null;
  preparationContext?: PreparationContext | null;
  preparationAmbiguous?: boolean;
  volumeMl?: number | null;
  unit?: PortionUnit;
  estimatedAreaPct?: number | null;
  estimatedHeightCm?: number | null;
  estimationMethod?: PortionEstimationMethod;
  plausibleRangeG?: [number, number];
  uncertaintyReason?: string | null;
  densityGPerMl?: number | null;
  isMixedDish?: boolean;
  occluded?: boolean;
  spatialBox?: FoodSpatialBox | null;
  spatialRegion?: string | null;
  geometryMode?: CalibrationGeometryMode;
  hasTrue3DReconstruction?: false;
  calibrationLimitationEs?: string;
  hasVisualEstimate?: boolean;
  visualEstimate: {
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    saturatedFatG?: number | null;
    fiberG: number;
    sodiumMg: number;
    sugarsG: number;
  };
}

export interface GeminiFoodAnalysisResult {
  status?: 'ok' | 'degraded';
  degradedReason?:
    | 'timeout'
    | 'cuota'
    | 'json_invalido'
    | 'vacio'
    | 'bloqueado'
    | 'red'
    | 'imagen_invalida'
    | 'configuracion';
  userMessage?: string;
  cached?: boolean;
  imageHash?: string;
  attempts?: number;
  quotaExhaustedKind?: 'daily' | 'minute';
  dishTitle: string;
  modelUsed: string;
  items: GeminiAnalyzedIngredient[];
  notes: string;
  usage: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
    unlimited?: boolean;
    resetsAtIso?: string;
  };
}

export interface GeminiListedModelSummary {
  id: string;
  rawName: string;
  displayName: string;
  supportedActions: string[];
  supportsGenerateContent: boolean;
}

export type StructuredJsonSupportStatus = 'not_tested' | 'supported' | 'incompatible';

export interface GeminiDiagnosticCapabilities {
  modelListed: boolean;
  generateContentDeclared: boolean;
  generateContentTested: boolean;
  generateContentSucceeded: boolean;
  structuredJsonTested: boolean;
  structuredJsonSupported: StructuredJsonSupportStatus;
}

export interface TrainingExplainInput {
  uid: string;
  programTitle: string;
  disciplineId: string;
  subTrack?: string;
  objectiveLabel: string;
  methodologyLabel: string;
  evaluatedLevel: string;
  periodization: Record<string, unknown>;
  prerequisiteSummary: string;
  missingPrerequisites: string[];
  sessions: Array<{ title: string; dayRoleLabel: string; exercises: string[] }>;
  evidenceSummaries: Array<{
    title: string;
    authors: string;
    year: number;
    confidenceLevel: string;
    limitations: string;
  }>;
}

export interface CoachMissingQuestion {
  id: string;
  prompt: string;
  fieldType: 'choice' | 'number' | 'equipment' | 'limitations';
  options: string[];
}

export interface CoachPlanMemorySuggestion {
  preferredDiscipline?: string;
  preferredEquipment?: string[];
  jointLimitations?: string[];
  avoidedExercises?: string[];
  preferredExercises?: string[];
  coachingNotes?: string;
}

export interface HybridCoachPlanInput {
  uid: string;
  goalText: string;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  knownContext: {
    displayName?: string;
    goalLabel?: string;
    level?: string;
    weeklyTargetDays?: number;
    bodyweightKg?: number | null;
    recentLiftsSummary?: string[];
    activeProgramsSummary?: string[];
    coachMemory?: {
      preferredDiscipline?: string;
      preferredEquipment?: string[];
      jointLimitations?: string[];
      preferredExercises?: string[];
      avoidedExercises?: string[];
      weeklyDaysPreference?: number;
      sessionMinutesPreference?: number;
      coachingNotes?: string;
    } | null;
    assessmentOverride?: Partial<InitialCapacityAssessment>;
    equipmentOverride?: EquipmentCategoryId[];
    apparatusFocus?: GymnasticsApparatusId[];
  };
}

export interface HybridCoachPlanOutput {
  status: 'needs_info' | 'ready';
  assistantMessage: string;
  missingQuestions: CoachMissingQuestion[];
  validatedProposal?: ValidatedAiProposalResult;
  memorySuggestions?: CoachPlanMemorySuggestion;
  modelUsed: string;
  usage: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

export interface HybridCoachChatInput {
  uid: string;
  message: string;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  previousTopicId?: AlbaTopicId | null;
  pausedTopicIds?: AlbaTopicId[];
  evalOptions?: {
    skipUserRateLimit?: boolean;
    includeEvalMeta?: boolean;
  };
  context: AiCoachUserContext & {
    activePrograms?: Array<{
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
    routineDetails?: Array<{
      id: string;
      title: string;
      discipline?: string;
      scheduledDays: string[];
      exercises: string[];
    }>;
    structuredRoutines?: Array<{
      id?: string;
      title?: string;
      scheduledDays?: string[];
      exercises: Array<{ muscleGroup?: string; sets: number }>;
    }>;
    dailyMacrosSummary?: {
      targetCalories?: number;
      actualCalories?: number | null;
      proteinGrams?: number;
      carbsGrams?: number;
      fatGrams?: number;
      fiberGrams?: number;
      waterLiters?: number;
    };
    alba2AutonomousBrief?: string;
    coachMemory?: {
      preferredDiscipline?: string;
      preferredEquipment?: string[];
      jointLimitations?: string[];
      preferredExercises?: string[];
      avoidedExercises?: string[];
      coachingNotes?: string;
    } | null;
  };
}

export interface HybridCoachChatOutput {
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
  evidenceDetails: Array<{
    id: string;
    title: string;
    authors: string;
    year: number;
    studiedPopulation: string;
    limitations: string;
    confidenceLevel: string;
  }>;
  externalSources: ExternalSourceCitation[];
  suggestedActions: Array<{
    type:
      | 'create_program'
      | 'apply_adaptation'
      | 'swap_exercise'
      | 'open_scanner'
      | 'open_stats'
      | 'open_routines'
      | 'open_alba_form'
      | 'log_weight'
      | 'remember_preference';
    label: string;
    description?: string;
    payload?: Record<string, unknown>;
  }>;
  memoryUpdates?: CoachPlanMemorySuggestion;
  modelUsed: string;
  usage: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
  _evalMeta?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    usedPubMedLookup: boolean;
    usedWebGrounding: boolean;
    skillObservabilityTrace?: SkillObservabilityTrace;
  };
}

export interface HybridCoachAdaptInput {
  uid: string;
  program: {
    id: string;
    title: string;
    disciplineId: string;
    objectiveLabel: string;
    methodologyLabel: string;
    evaluatedLevel: string;
    status: string;
    currentVersion: number;
    daysPerWeek: number;
    mesocyclePhase?: MesocyclePhaseId;
    mesocyclePhaseLabel?: string;
    adherencePct?: number | null;
    averageRpe?: number | null;
  };
  sessionsSummary: Array<{
    title: string;
    scheduledDays: string[];
    exercises: Array<{ name: string; sets: number; reps: string; weightKg: number }>;
  }>;
  deterministicSignals: AdaptationSignal[];
  deterministicProposal: AdaptationProposal | null;
  recentValidSessionsCount: number;
  recentValidLiftLogs: Array<{
    exerciseName: string;
    weightKg: number;
    reps: number;
    sets: number;
    rpe?: number;
    durationSeconds?: number;
    dateKey: string;
  }>;
  userNote?: string;
}

export interface HybridCoachAdaptOutput {
  justified: boolean;
  assistantMessage: string;
  rationale: string;
  proposedKind: AdaptationProposal['kind'] | 'none';
  targetPhase: MesocyclePhaseId;
  proposedChangesSummary: string;
  evidenceIds: string[];
  evidenceDetails: Array<{
    id: string;
    title: string;
    authors: string;
    year: number;
    studiedPopulation: string;
    limitations: string;
    confidenceLevel: string;
  }>;
  validatedProposal: AdaptationProposal | null;
  modelUsed: string;
  usage: {
    dailyUsed: number;
    dailyLimit: number;
    remainingToday: number;
  };
}

export type GeminiErrorCategory =
  | 'not_configured'
  | 'auth'
  | 'quota'
  | 'unavailable'
  | 'timeout'
  | 'model_not_found'
  | 'bad_request'
  | 'unknown';

export function sanitizeSecretFreeError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Error desconocido de Gemini.');
  return raw
    .replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/AIza[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/sk_(?:test|live)_[0-9A-Za-z_-]+/g, '[REDACTED_STRIPE_KEY]')
    .replace(/whsec_[0-9A-Za-z_-]+/g, '[REDACTED_WEBHOOK_SECRET]')
    .replace(/([?&](?:key|api_key|apikey|token|secret|password|auth)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\r?\n\s+at\s+[\s\S]*/g, '')
    .trim()
    .slice(0, 260);
}

export function getGeminiApiKey(): string {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY' || raw.length < 16) {
    return '';
  }
  return raw;
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey().length > 0;
}

export function estimateGeminiUsageCostUsd(
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number }
): {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
} {
  const inputTokens = Number(usageMetadata?.promptTokenCount) || 0;
  const outputTokens = Number(usageMetadata?.candidatesTokenCount) || 0;
  const totalTokens = Number(usageMetadata?.totalTokenCount) || inputTokens + outputTokens;
  const estimatedCostUsd = Number(
    (
      (inputTokens / 1000) * ESTIMATED_COST_PER_1K_INPUT_USD +
      (outputTokens / 1000) * ESTIMATED_COST_PER_1K_OUTPUT_USD
    ).toFixed(6)
  );
  return { inputTokens, outputTokens, totalTokens, estimatedCostUsd };
}

export async function logAiUsageCost(params: {
  uid: string;
  feature:
    | 'food_vision'
    | 'intelligence_coach'
    | 'intelligence_training_explain'
    | 'intelligence_coach_plan'
    | 'intelligence_coach_chat'
    | 'intelligence_coach_adapt';
  model: string;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
}): Promise<void> {
  const { inputTokens, outputTokens, totalTokens, estimatedCostUsd } = estimateGeminiUsageCostUsd(
    params.usageMetadata
  );

  const adminDb = getAdminFirestore();
  if (!adminDb) return;
  try {
    await adminDb.collection('aiUsageLogs').add({
      uid: params.uid,
      feature: params.feature,
      model: params.model,
      inputTokens,
      outputTokens,
      totalTokens,
      estimatedCostUsd,
      createdAtMs: Date.now(),
      createdAt: Timestamp.now(),
    });
  } catch {
    // Non-blocking audit log
  }
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_NOT_CONFIGURED: Falta GEMINI_API_KEY en el servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function classifyGeminiError(err: unknown): {
  category: GeminiErrorCategory;
  retryable: boolean;
  safeMessage: string;
} {
  const safeMessage = sanitizeSecretFreeError(err);
  if (/GEMINI_NOT_CONFIGURED|Falta GEMINI_API_KEY/i.test(safeMessage)) {
    return { category: 'not_configured', retryable: false, safeMessage };
  }
  if (
    /\b401\b|\b403\b|API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED/i.test(
      safeMessage
    )
  ) {
    return { category: 'auth', retryable: false, safeMessage };
  }
  // Account-level local rate-limits are non-retryable, whereas transient upstream 429 is retryable
  if (/RATE_LIMIT_MINUTE|RATE_LIMIT_DAILY|IN_FLIGHT_DUPLICATE/i.test(safeMessage)) {
    return { category: 'quota', retryable: false, safeMessage };
  }
  if (/\b429\b|RESOURCE_EXHAUSTED|TOO_MANY_REQUESTS|QUOTA/i.test(safeMessage)) {
    return { category: 'quota', retryable: true, safeMessage };
  }
  if (
    /Tiempo de espera agotado|DEADLINE_EXCEEDED|ETIMEDOUT|ESOCKETTIMEDOUT|\b504\b|timeout|AbortError/i.test(
      safeMessage
    )
  ) {
    return { category: 'timeout', retryable: true, safeMessage };
  }
  if (/\b503\b|\b502\b|\b500\b|UNAVAILABLE|OVERLOADED|high demand|INTERNAL/i.test(safeMessage)) {
    return { category: 'unavailable', retryable: true, safeMessage };
  }
  if (/\b404\b|NOT_FOUND|model.*not found/i.test(safeMessage)) {
    return { category: 'model_not_found', retryable: false, safeMessage };
  }
  if (/\b400\b|INVALID_ARGUMENT/i.test(safeMessage)) {
    return { category: 'bad_request', retryable: false, safeMessage };
  }
  if (
    /ECONNRESET|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|fetch failed|socket hang up|network/i.test(
      safeMessage
    )
  ) {
    return { category: 'unavailable', retryable: true, safeMessage };
  }
  return { category: 'unknown', retryable: false, safeMessage };
}

export interface RetryOptions {
  retryDelaysMs?: readonly number[];
  maxTimeoutRetries?: number;
}

export async function withTimeoutAndRetry<T>(
  fn: (attempt: number) => Promise<T>,
  maxRetries = 1,
  timeoutMs = GEMINI_TIMEOUT_MS,
  options?: RetryOptions
): Promise<T> {
  const retryDelaysMs = options?.retryDelaysMs ?? GEMINI_SHORT_RETRY_DELAYS_MS;
  const maxTimeoutRetries = options?.maxTimeoutRetries ?? 1;
  let attempt = 0;
  let timeoutRetriesUsed = 0;
  let lastError: unknown;

  while (attempt <= maxRetries) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await Promise.race([
          fn(attempt),
          new Promise<never>((_, reject) => {
            controller.signal.addEventListener('abort', () =>
              reject(new Error('Tiempo de espera agotado consultando Gemini.'))
            );
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiError(err);
      const isTimeout = classified.category === 'timeout';
      if (isTimeout) {
        if (timeoutRetriesUsed >= maxTimeoutRetries || attempt >= maxRetries) {
          throw new Error(classified.safeMessage);
        }
        timeoutRetriesUsed += 1;
      } else if (!classified.retryable || attempt >= maxRetries) {
        throw new Error(classified.safeMessage);
      }

      const delayMs =
        retryDelaysMs[Math.min(attempt, retryDelaysMs.length - 1)] ?? 500 * (attempt + 1);
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      attempt += 1;
    }
  }
  throw new Error(sanitizeSecretFreeError(lastError));
}

export function parseGeminiJsonPayload<T>(rawText: string | undefined, contextLabel: string): T {
  const cleaned = (rawText || '').trim();
  if (!cleaned) {
    throw new Error(`GEMINI_INVALID_JSON: Gemini devolvió una respuesta vacía en ${contextLabel}.`);
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(
      `GEMINI_INVALID_JSON: La respuesta estructurada de Gemini en ${contextLabel} no tuvo formato JSON válido.`
    );
  }
}

export function clampNum(val: unknown, min: number, max: number, decimals = 1): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : 0;
  const clamped = Math.min(max, Math.max(min, num));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

export function buildCompactCatalogSummary() {
  return {
    disciplines: ENGINE_DISCIPLINES.map((d) => ({
      id: d.id,
      label: d.label,
      subTracks: d.supportsSubTracks?.map((s) => s.id) || [],
    })),
    objectives: ENGINE_OBJECTIVES.map((o) => ({
      id: o.id,
      disciplineId: o.disciplineId,
      subTrack: o.subTrack || '',
      label: o.shortLabel,
      targetSkillId: o.targetSkillId || '',
    })),
    methodologies: METHODOLOGY_SPLITS.map((m) => ({
      id: m.id,
      label: m.label,
      disciplines: m.disciplines,
      minDays: m.minDays,
      maxDays: m.maxDays,
    })),
    skills: SKILLS_CATALOG.map((s) => ({
      id: s.id,
      name: s.name,
      discipline: s.discipline,
      difficultyTier: s.difficultyTier,
      prerequisiteThresholds: s.prerequisiteThresholds,
      jointDemands: s.jointDemands,
      steps: s.progressionSteps.map((p) => p.name),
    })),
    exercises: ENGINE_EXERCISES.map((ex) => ({
      id: ex.id,
      name: ex.name,
      muscle: ex.muscleGroup,
      disciplines: ex.disciplines,
      equip: ex.equipmentRequired,
      loadType: ex.loadType,
      difficulty: ex.difficulty,
      jointStress: ex.jointStress,
      skillId: ex.skillId || '',
    })),
    research: RESEARCH_KNOWLEDGE_BASE.map((r) => ({
      id: r.id,
      title: r.title,
      authors: r.authors,
      year: r.year,
      confidenceLevel: r.confidenceLevel,
      discipline: r.discipline,
      limitations: r.limitations,
    })),
  };
}
