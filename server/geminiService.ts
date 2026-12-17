export {
  classifyGeminiError,
  estimateGeminiUsageCostUsd,
  FOOD_VISION_MAX_ITEMS,
  FOOD_VISION_TEMPERATURE,
  FOOD_VISION_TIMEOUT_MS,
  GEMINI_AUTO_FALLBACK_ENABLED,
  GEMINI_MODELS,
  GEMINI_SHORT_RETRY_DELAYS_MS,
  getGeminiApiKey,
  isGeminiConfigured,
  parseGeminiJsonPayload,
  sanitizeSecretFreeError,
  withTimeoutAndRetry,
  type AiCoachResponse,
  type AiCoachUserContext,
  type CoachMissingQuestion,
  type CoachPlanMemorySuggestion,
  type GeminiAnalyzedIngredient,
  type GeminiDiagnosticCapabilities,
  type GeminiErrorCategory,
  type GeminiFoodAnalysisResult,
  type GeminiListedModelSummary,
  type HybridCoachAdaptInput,
  type HybridCoachAdaptOutput,
  type HybridCoachChatInput,
  type HybridCoachChatOutput,
  type HybridCoachPlanInput,
  type HybridCoachPlanOutput,
  type RetryOptions,
  type StructuredJsonSupportStatus,
  type TrainingExplainInput,
} from './gemini/typesAndConfig.js';

export {
  checkUserAiQuotaAvailable,
  computeImageHash,
  consumeUserAiQuota,
  getActiveUserLockCount,
  getNextUtcMidnightIso,
  getUserAiQuotaStatus,
  IMAGE_DEDUPE_WINDOW_MS,
  refundUserAiQuota,
  resetImageDeduplicationForTests,
  withImageDeduplicationGuard,
} from './gemini/quotaAndGuards.js';

export {
  diagnoseGeminiModelSetup,
  listAvailableGeminiModels,
  verifyGeminiConnection,
} from './gemini/diagnosticsService.js';

export {
  analyzeFoodImageWithGemini,
  clearFoodVisionCacheForTests,
  FOOD_VISION_CACHE_TTL_MS,
  getFoodVisionCacheSize,
  validateAndNormalizeGeminiFoodPayload,
  type AnalyzeFoodImageOptions,
} from './gemini/foodVisionService.js';

export {
  FOOD_VISION_FAILURE_CAUSES,
  FOOD_VISION_FAILURE_LABELS,
  getDailyFoodVisionFailureStats,
  recordFoodVisionFailure,
  resetFoodVisionTelemetryForTests,
  type DailyFoodVisionFailureBucket,
  type FoodVisionFailureCause,
  type FoodVisionFailureStatsPayload,
} from './gemini/foodVisionTelemetry.js';

export {
  adaptTrainingProgramWithGemini,
  explainTrainingProgramWithGemini,
  planTrainingProgramWithGemini,
} from './gemini/trainingCoachService.js';

export {
  askAlbaIntelligenceCoach,
  chatWithAlbaIntelligence,
  createAlbaMetaStreamSplitter,
  parseAlbaStreamMetaBlock,
  streamChatWithAlbaIntelligence,
} from './gemini/intelligenceChatService.js';

export {
  createServerTimingTracker,
  ServerTimingTracker,
  type ServerTimingEntry,
} from './gemini/serverTiming.js';
