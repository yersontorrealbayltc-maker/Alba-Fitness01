import {
  ALBA_SKILL_MAP,
  auditSkillsIntegration,
  findMatchingSkills,
  type AlbaSkillExecutionMode,
  type AlbaSkillId,
  type MatchedSkillResult,
  type SkillsIntegrationAuditReport,
} from './skillsRegistry.js';
import {
  buildRpMesocyclePlan,
  evaluateMuscleVolumeRP,
  evaluateWeeklyRoutineVolumeRP,
  type RoutineVolumeInput,
  type RpExperienceLevel,
  type RpIndividualResponseSignal,
  type RpMesocycleWeek,
  type RpVolumeEvaluation,
} from './rpTrainingSkill.js';
import {
  analyzeNutritionIntake,
  buildFitnessNutritionProtocol,
  type DeloadNutritionPolicy,
  type FitnessGoalKey,
  type FitnessNutritionProtocol,
  type NutritionAnalysisReport,
} from './nutritionAndFitnessSkill.js';
import {
  evaluateProfileOptimization,
  evaluateSocialMediaSetup,
  runAthleticAssessment,
  type AthleticAssessmentReport,
  type ProfileOptimizationInput,
  type ProfileOptimizationReport,
  type SocialMediaSetupInput,
  type SocialMediaSetupReport,
} from './assessmentAndProfileSkill.js';
import {
  ALBA_CHART_ANIMATION,
  ALBA_MOTION_CURVES,
  ALBA_MOTION_DURATIONS_MS,
  ALBA_REEL_COMPOSITIONS,
  ALBA_SPRING_PRESETS,
  ALBA_UI_AUDIT_CONSTANTS,
  COMPOSITOR_SAFE_PROPERTIES,
  computeRecapSceneTimeline,
  getChartAnimationProps,
} from './motionAndUiTokens.js';
import {
  buildSkillObservabilityTrace,
  computeDeterministicContextFingerprint,
  hashOpaqueUserScope,
  ORCHESTRATOR_ENGINE_VERSION,
  type SkillObservabilityTrace,
} from './skillObservability.js';

export interface AlbaSkillExecutionContext {
  level?: RpExperienceLevel | string;
  goal?: FitnessGoalKey | string;
  weightKg?: number | null;
  weeklyTargetDays?: number;
  actualSessionsLast7Days?: number;
  sleepHoursAvg?: number;
  fatigueLevel1To10?: number;
  hasAnthropometrics?: boolean;
  injuryOrPainNotes?: string;
  isDeloadWeek?: boolean;
  maintenanceCalories?: number;
  nutrition?: {
    targetCalories?: number;
    actualCalories?: number | null;
    proteinGrams?: number;
    carbsGrams?: number;
    fatGrams?: number;
    fiberGrams?: number;
    waterLiters?: number;
  };
  routines?: readonly RoutineVolumeInput[];
  muscleVolumeOverride?: {
    muscleName: string;
    weeklySets: number;
  };
  rpResponseSignal?: RpIndividualResponseSignal;
  profile?: ProfileOptimizationInput;
  social?: SocialMediaSetupInput;
  reducedMotion?: boolean;
}

export interface OrchestratedSkillExecution {
  skillId: AlbaSkillId;
  executionMode: AlbaSkillExecutionMode;
  status: 'executed' | 'missing_inputs' | 'guideline_only';
  invokedFunctions: string[];
  missingInputs: string[];
  summaryEs: string;
  data?: Record<string, unknown>;
}

export interface SkillConflictResolution {
  id:
    | 'rp_deload_vs_caloric_deficit'
    | 'rp_deload_gentle_deficit_preserved'
    | 'assessment_recovery_vs_volume_increase'
    | 'nutrition_math_mismatch_vs_protocol_targets';
  between: [AlbaSkillId, AlbaSkillId];
  winner: AlbaSkillId;
  reasonEs: string;
  resolutionEs: string;
}

export interface SkillOrchestrationMetrics {
  elapsedMs: number;
  executedEnginesCount: number;
  deduplicatedCallsCount: number;
  conflictCount: number;
  promptCharsEstimate: number;
}

export interface SkillOrchestrationCacheScope {
  isolatedPerRequest: true;
  engineVersion: string;
  userScopeHash: string;
  contextFingerprint: string;
}

export interface SkillOrchestrationResult {
  matchedSkillIds: AlbaSkillId[];
  matchedSkills: MatchedSkillResult[];
  executions: OrchestratedSkillExecution[];
  resolvedConflicts: SkillConflictResolution[];
  unifiedDirectiveEs: string;
  executionMetrics: SkillOrchestrationMetrics;
  cacheScope: SkillOrchestrationCacheScope;
  observabilityTrace: SkillObservabilityTrace;
  computedResults: {
    rpVolume?: RpVolumeEvaluation[];
    rpMesocycle?: RpMesocycleWeek[];
    nutritionAnalysis?: NutritionAnalysisReport;
    fitnessNutritionProtocol?: FitnessNutritionProtocol;
    athleticAssessment?: AthleticAssessmentReport;
    profileOptimization?: ProfileOptimizationReport;
    socialMediaSetup?: SocialMediaSetupReport;
    designTokens?: Record<string, unknown>;
  };
  skillContracts: Array<{
    id: AlbaSkillId;
    executionMode: AlbaSkillExecutionMode;
    engineModule: string | null;
  }>;
  skillPromptGuidance: string;
}

/**
 * Execution priority order: safety/readiness first, then volume/load, then nutrition, then social/UI.
 * Guarantees deterministic evaluation order regardless of keyword score ties.
 */
const SKILL_EXECUTION_PRIORITY: Readonly<Record<AlbaSkillId, number>> = {
  assessment: 10,
  'rp-training': 20,
  'nutrition-analyzer': 30,
  'fitness-nutrition': 40,
  'profile-optimization': 50,
  'social-media-setup': 60,
  'chart-animation': 70,
  'motion-design': 75,
  'animation-principles': 80,
  'remotion-best-practices': 85,
  'ui-sdk': 90,
  'web-design-guidelines': 95,
  'frontend-design': 100,
  'ai-sdk': 105,
  'find-skills': 110,
};

export function normalizeRpLevel(raw?: string): RpExperienceLevel {
  const clean = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/avanz|advanced|elite|compet/.test(clean)) return 'advanced';
  if (/princ|novat|begin|inici/.test(clean)) return 'beginner';
  return 'intermediate';
}

export function normalizeFitnessGoal(raw?: string): FitnessGoalKey {
  const clean = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/defin|perd|bajar|cut|fat|grasa|recomp/.test(clean)) return 'fat_loss';
  if (/fuerz|strength|power|1rm/.test(clean)) return 'strength';
  if (/resist|endur|cardio|maraton|running/.test(clean)) return 'endurance';
  return 'hypertrophy';
}

/**
 * Contextual policy deciding whether a fat-loss user on a deload week should move to
 * full maintenance (0%) or retain a gentle deficit (-8% with high protein).
 * Never applies maintenance indiscriminately when the user is well-recovered on a scheduled deload.
 */
function resolveContextualDeloadNutritionPolicy(params: {
  goal: FitnessGoalKey;
  ctx: AlbaSkillExecutionContext;
  rpRequestedDeload: boolean;
  readinessState?: AthleticAssessmentReport['readinessState'];
}): DeloadNutritionPolicy {
  if (params.goal !== 'fat_loss') return 'maintenance';

  const sig = params.ctx.rpResponseSignal;
  const hasHighFatigueOrInjury =
    params.rpRequestedDeload ||
    params.readinessState === 'recovery_needed' ||
    Boolean(params.ctx.injuryOrPainNotes?.trim()) ||
    (typeof sig?.recoveryScore1To5 === 'number' && sig.recoveryScore1To5 <= 2) ||
    (typeof sig?.jointStress1To10 === 'number' && sig.jointStress1To10 >= 7) ||
    (typeof params.ctx.fatigueLevel1To10 === 'number' && params.ctx.fatigueLevel1To10 >= 7) ||
    sig?.performanceTrend === 'declining';

  if (hasHighFatigueOrInjury) {
    return 'maintenance';
  }

  const explicitlyRecovered =
    (typeof sig?.recoveryScore1To5 === 'number' && sig.recoveryScore1To5 >= 4) ||
    (typeof params.ctx.fatigueLevel1To10 === 'number' && params.ctx.fatigueLevel1To10 <= 5) ||
    params.readinessState === 'optimal';

  return explicitlyRecovered ? 'gentle_deficit' : 'maintenance';
}

/**
 * Real Skill Router + Context Manager for Alba Fitness & Alba Social.
 * - Routes queries to 1-3 matching skills (deduplicated & prioritized).
 * - Scopes per-request memoization by engineVersion + userScopeHash + contextFingerprint
 *   so no user or stale edited meal/routine can ever collide.
 * - Resolves cross-skill contradictions contextually and emits a PII-free observability trace.
 */
export function orchestrateAlbaSkills(params: {
  query: string;
  scope?: 'all' | 'alba-fitness' | 'alba-social';
  limit?: number;
  userScopeKey?: string;
  context?: AlbaSkillExecutionContext;
}): SkillOrchestrationResult {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rawMatched = findMatchingSkills(params.query, {
    scope: params.scope ?? 'all',
    limit: params.limit ?? 3,
  });

  // Deduplicate matched skills and sort in deterministic safety-first execution order
  const seenMatchedIds = new Set<AlbaSkillId>();
  const matchedSkills: MatchedSkillResult[] = [];
  for (const m of rawMatched) {
    if (seenMatchedIds.has(m.skill.id)) continue;
    seenMatchedIds.add(m.skill.id);
    matchedSkills.push(m);
  }
  const orderedForExecution = [...matchedSkills].sort(
    (a, b) => SKILL_EXECUTION_PRIORITY[a.skill.id] - SKILL_EXECUTION_PRIORITY[b.skill.id]
  );

  const ctx = params.context ?? {};
  const level = normalizeRpLevel(ctx.level);
  const goal = normalizeFitnessGoal(ctx.goal);
  const userScopeHash = hashOpaqueUserScope(params.userScopeKey);
  const contextFingerprint = computeDeterministicContextFingerprint(ctx);
  const cacheKeyPrefix = `${ORCHESTRATOR_ENGINE_VERSION}:${userScopeHash}:${contextFingerprint}`;

  const executions: OrchestratedSkillExecution[] = [];
  const computedResults: SkillOrchestrationResult['computedResults'] = {};
  const resolvedConflicts: SkillConflictResolution[] = [];

  // Per-request isolated memoization cache scoped by engineVersion + userScopeHash + contextFingerprint
  let deduplicatedCallsCount = 0;
  let executedEnginesCount = 0;
  const engineCache = new Map<string, unknown>();

  const runCachedEngine = <T,>(operationKey: string, computeFn: () => T): T => {
    const scopedKey = `${cacheKeyPrefix}:${operationKey}`;
    if (engineCache.has(scopedKey)) {
      deduplicatedCallsCount += 1;
      return engineCache.get(scopedKey) as T;
    }
    executedEnginesCount += 1;
    const result = computeFn();
    engineCache.set(scopedKey, result);
    return result;
  };

  for (const { skill } of orderedForExecution) {
    const mode = skill.executionContract.executionMode;

    if (skill.id === 'assessment') {
      const report = runCachedEngine('assessment:runAthleticAssessment', () =>
        runAthleticAssessment({
          level,
          goal,
          weeklyTargetDays: ctx.weeklyTargetDays ?? 4,
          actualSessionsLast7Days: ctx.actualSessionsLast7Days ?? 0,
          sleepHoursAvg: ctx.sleepHoursAvg,
          fatigueLevel1To10: ctx.fatigueLevel1To10,
          hasAnthropometrics: Boolean(ctx.hasAnthropometrics ?? (ctx.weightKg && ctx.weightKg > 0)),
          injuryOrPainNotes: ctx.injuryOrPainNotes,
        })
      );
      computedResults.athleticAssessment = report;
      executions.push({
        skillId: skill.id,
        executionMode: mode,
        status: 'executed',
        invokedFunctions: ['runAthleticAssessment'],
        missingInputs:
          typeof ctx.sleepHoursAvg !== 'number' || typeof ctx.fatigueLevel1To10 !== 'number'
            ? ['sleepHoursAvg?', 'fatigueLevel1To10?']
            : [],
        summaryEs: `Athletic Assessment: readiness ${report.readinessScore}/100 (${report.readinessState}), adherencia ${report.adherencePct}%, split sugerido "${report.recommendedSplitEs}"${report.safetyFlagsEs.length > 0 ? `, alertas=${report.safetyFlagsEs.length}` : ''}.`,
        data: {
          readinessScore: report.readinessScore,
          readinessState: report.readinessState,
          adherencePct: report.adherencePct,
        },
      });
      continue;
    }

    if (skill.id === 'rp-training') {
      const invoked: string[] = [];
      const missing: string[] = [];
      let rpVolume: RpVolumeEvaluation[] | undefined;

      if (ctx.routines && ctx.routines.length > 0) {
        rpVolume = runCachedEngine('rp:evaluateWeeklyRoutineVolumeRP', () =>
          evaluateWeeklyRoutineVolumeRP(ctx.routines!, level, ctx.rpResponseSignal)
        );
        invoked.push('evaluateWeeklyRoutineVolumeRP');
      } else if (ctx.muscleVolumeOverride) {
        rpVolume = runCachedEngine('rp:evaluateMuscleVolumeRP', () => [
          evaluateMuscleVolumeRP(
            ctx.muscleVolumeOverride!.muscleName,
            ctx.muscleVolumeOverride!.weeklySets,
            level,
            ctx.rpResponseSignal
          ),
        ]);
        invoked.push('evaluateMuscleVolumeRP');
      } else {
        missing.push('routines (con muscleGroup y sets)');
      }

      const mesocycle = runCachedEngine('rp:buildRpMesocyclePlan', () =>
        buildRpMesocyclePlan(4, level, ctx.rpResponseSignal)
      );
      invoked.push('buildRpMesocyclePlan');
      computedResults.rpMesocycle = mesocycle;
      if (rpVolume && rpVolume.length > 0) {
        computedResults.rpVolume = rpVolume;
      }

      const deloadWeek = mesocycle[mesocycle.length - 1];
      const deloadPct = Math.round((deloadWeek?.volumeMultiplier ?? 0.5) * 100);
      const topEvaluations = (rpVolume || [])
        .slice(0, 3)
        .map(
          (ev) =>
            `${ev.labelEs}: ${ev.weeklySets} series (${ev.zone}, MEV=${ev.landmarks.mev}, MAV=${ev.landmarks.mavMin}-${ev.landmarks.mavMax}, MRV=${ev.landmarks.mrv}, modo=${ev.calibrationMode}, muestra=${ev.sampleConfidence})`
        );

      executions.push({
        skillId: skill.id,
        executionMode: mode,
        status: 'executed',
        invokedFunctions: invoked,
        missingInputs: missing,
        summaryEs:
          topEvaluations.length > 0
            ? `RP Volumen (${level}): ${topEvaluations.join(' | ')}. Ratio descarga programada: ${deloadPct}% (${deloadWeek?.targetRir ?? '4 RIR'}).`
            : `Mesociclo RP base (${level}): 4 semanas acumulación + semana de descarga programada al ${deloadPct}% (${deloadWeek?.targetRir ?? '4 RIR'}). Faltan series por músculo para auditar MEV/MRV exactos.`,
        data: {
          level,
          calibrationMode:
            rpVolume?.[0]?.calibrationMode ??
            (ctx.rpResponseSignal ? 'individual_response_calibrated' : 'baseline_level_estimate'),
          sampleConfidence: rpVolume?.[0]?.sampleConfidence ?? 'insufficient_data',
          evaluatedMusclesCount: rpVolume?.length ?? 0,
          deloadMultiplier: deloadWeek?.volumeMultiplier ?? 0.5,
        },
      });
      continue;
    }

    if (skill.id === 'nutrition-analyzer') {
      const weight = typeof ctx.weightKg === 'number' && ctx.weightKg > 0 ? ctx.weightKg : null;
      const nut = ctx.nutrition;
      const hasCalories = typeof nut?.actualCalories === 'number' && nut.actualCalories > 0;
      const hasMacros =
        typeof nut?.proteinGrams === 'number' &&
        typeof nut?.carbsGrams === 'number' &&
        typeof nut?.fatGrams === 'number';

      if (weight && hasCalories && hasMacros) {
        const rpRequestedDeload = Boolean(computedResults.rpVolume?.some((v) => v.deloadSuggested));
        const effectiveIsDeload = Boolean(ctx.isDeloadWeek) || rpRequestedDeload;
        const deloadPolicy = resolveContextualDeloadNutritionPolicy({
          goal,
          ctx,
          rpRequestedDeload,
          readinessState: computedResults.athleticAssessment?.readinessState,
        });
        const protocolCacheKey = `nutrition:protocol:${weight}:${goal}:${ctx.weeklyTargetDays ?? 4}:${effectiveIsDeload}:${deloadPolicy}`;
        const targetCalories =
          nut?.targetCalories ??
          runCachedEngine(protocolCacheKey, () =>
            buildFitnessNutritionProtocol({
              weightKg: weight,
              goal,
              trainingDaysPerWeek: ctx.weeklyTargetDays ?? 4,
              maintenanceCalories: ctx.maintenanceCalories,
              isDeloadWeek: effectiveIsDeload,
              deloadNutritionPolicy: deloadPolicy,
            })
          ).targetCalories;

        const report = runCachedEngine('nutrition:analyzeNutritionIntake', () =>
          analyzeNutritionIntake({
            weightKg: weight,
            goal,
            targetCalories,
            actualCalories: nut.actualCalories as number,
            proteinGrams: nut.proteinGrams as number,
            carbsGrams: nut.carbsGrams as number,
            fatGrams: nut.fatGrams as number,
            fiberGrams: nut.fiberGrams,
            waterLiters: nut.waterLiters,
          })
        );
        computedResults.nutritionAnalysis = report;
        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'executed',
          invokedFunctions: ['analyzeNutritionIntake'],
          missingInputs: [],
          summaryEs: `Nutrition Analyzer: score ${report.score}/100 (${report.status}), proteína ${report.proteinPerKg} g/kg (meta ${report.recommendedProteinRangeG[0]}–${report.recommendedProteinRangeG[1]} g), plausibilidad 4P+4C+9G=${report.isMacroMathPlausible ? 'OK' : `desfase ${report.caloriePlausibilityDiffPct}%`}, delta calórico ${report.calorieDeltaKcal >= 0 ? '+' : ''}${report.calorieDeltaKcal} kcal.`,
          data: {
            score: report.score,
            status: report.status,
            proteinPerKg: report.proteinPerKg,
            isMacroMathPlausible: report.isMacroMathPlausible,
          },
        });
      } else {
        const missing: string[] = [];
        if (!weight) missing.push('weightKg');
        if (!hasCalories) missing.push('nutrition.actualCalories');
        if (!hasMacros) missing.push('nutrition.proteinGrams/carbsGrams/fatGrams');
        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'missing_inputs',
          invokedFunctions: [],
          missingInputs: missing,
          summaryEs: `Nutrition Analyzer listo pero faltan datos exactos (${missing.join(', ')}) para ejecutar auditoría 4P+4C+9G.`,
        });
      }
      continue;
    }

    if (skill.id === 'fitness-nutrition') {
      const weight = typeof ctx.weightKg === 'number' && ctx.weightKg > 0 ? ctx.weightKg : null;
      if (weight) {
        const rpRequestedDeload = Boolean(computedResults.rpVolume?.some((v) => v.deloadSuggested));
        const effectiveIsDeload = Boolean(ctx.isDeloadWeek) || rpRequestedDeload;
        const deloadPolicy = resolveContextualDeloadNutritionPolicy({
          goal,
          ctx,
          rpRequestedDeload,
          readinessState: computedResults.athleticAssessment?.readinessState,
        });
        const protocolCacheKey = `nutrition:protocol:${weight}:${goal}:${ctx.weeklyTargetDays ?? 4}:${effectiveIsDeload}:${deloadPolicy}`;
        const protocol = runCachedEngine(protocolCacheKey, () =>
          buildFitnessNutritionProtocol({
            weightKg: weight,
            goal,
            trainingDaysPerWeek: ctx.weeklyTargetDays ?? 4,
            maintenanceCalories: ctx.maintenanceCalories,
            isDeloadWeek: effectiveIsDeload,
            deloadNutritionPolicy: deloadPolicy,
          })
        );
        computedResults.fitnessNutritionProtocol = protocol;

        if (effectiveIsDeload && goal === 'fat_loss') {
          if (deloadPolicy === 'maintenance' && rpRequestedDeload && !ctx.isDeloadWeek) {
            resolvedConflicts.push({
              id: 'rp_deload_vs_caloric_deficit',
              between: ['rp-training', 'fitness-nutrition'],
              winner: 'rp-training',
              reasonEs:
                'El motor RP detectó fatiga acumulada / superación de MRV que requiere descarga mientras el objetivo nutricional seguía en déficit (-18%).',
              resolutionEs:
                'Dado el nivel de fatiga/estrés reportado, se ajustó Fitness-Nutrition a calorías de mantenimiento (0% déficit) durante la descarga para proteger masa muscular y recuperación.',
            });
          } else if (deloadPolicy === 'gentle_deficit') {
            resolvedConflicts.push({
              id: 'rp_deload_gentle_deficit_preserved',
              between: ['rp-training', 'fitness-nutrition'],
              winner: 'fitness-nutrition',
              reasonEs:
                'Descarga programada en fase de definición con buena recuperación y sin lesión ni fatiga severa.',
              resolutionEs:
                'En lugar de anular por completo el déficit, se aplicó un déficit suave contextual (-8% kcal con 2.2 g/kg de proteína) para respetar el objetivo sin comprometer la recuperación.',
            });
          }
        }

        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'executed',
          invokedFunctions: ['buildFitnessNutritionProtocol'],
          missingInputs: [],
          summaryEs: `Fitness-Nutrition (${protocol.phaseLabelEs}): ${protocol.targetCalories} kcal/día · P ${protocol.proteinGrams} g · C ${protocol.carbsGrams} g · G ${protocol.fatGrams} g · Fibra ${protocol.fiberGrams} g · Agua ${protocol.hydrationLiters} L.`,
          data: {
            targetCalories: protocol.targetCalories,
            proteinGrams: protocol.proteinGrams,
            carbsGrams: protocol.carbsGrams,
            fatGrams: protocol.fatGrams,
            deloadPolicyApplied: protocol.deloadPolicyApplied,
          },
        });
      } else {
        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'missing_inputs',
          invokedFunctions: [],
          missingInputs: ['weightKg'],
          summaryEs:
            'Fitness-Nutrition requiere peso corporal registrado para calcular objetivo energético y macros peri-entreno.',
        });
      }
      continue;
    }

    if (skill.id === 'profile-optimization') {
      if (ctx.profile) {
        const report = runCachedEngine('profile:evaluateProfileOptimization', () =>
          evaluateProfileOptimization(ctx.profile!)
        );
        computedResults.profileOptimization = report;
        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'executed',
          invokedFunctions: ['evaluateProfileOptimization'],
          missingInputs: [],
          summaryEs: `Profile Optimization: ${report.score}/100 (${report.tierEs}). Acciones pendientes: ${report.nextActionsEs.length}.`,
          data: { score: report.score, tierEs: report.tierEs },
        });
      } else {
        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'missing_inputs',
          invokedFunctions: [],
          missingInputs: ['profile'],
          summaryEs:
            'Profile Optimization requiere campos de perfil (nombre, @usuario, bio, foto/portada y datos atléticos).',
        });
      }
      continue;
    }

    if (skill.id === 'social-media-setup') {
      if (ctx.social) {
        const report = runCachedEngine('social:evaluateSocialMediaSetup', () =>
          evaluateSocialMediaSetup(ctx.social!)
        );
        computedResults.socialMediaSetup = report;
        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'executed',
          invokedFunctions: ['evaluateSocialMediaSetup'],
          missingInputs: [],
          summaryEs: `Social Media Setup: ${report.readinessScore}/100 (${report.stageEs}).`,
          data: { readinessScore: report.readinessScore, stageEs: report.stageEs },
        });
      } else {
        executions.push({
          skillId: skill.id,
          executionMode: mode,
          status: 'missing_inputs',
          invokedFunctions: [],
          missingInputs: ['social'],
          summaryEs:
            'Social Media Setup requiere métricas de Alba Social (postsCount, highlightsCount, followersCount).',
        });
      }
      continue;
    }

    if (mode === 'design_token_engine') {
      const reducedMotion = Boolean(ctx.reducedMotion);
      let tokenPayload: Record<string, unknown> = {};
      const invoked: string[] = [];

      if (skill.id === 'chart-animation') {
        tokenPayload = runCachedEngine(`tokens:chart:${reducedMotion}`, () => ({
          chartAnimation: ALBA_CHART_ANIMATION,
          resolvedProps: getChartAnimationProps(reducedMotion),
        }));
        invoked.push('getChartAnimationProps');
      } else if (skill.id === 'remotion-best-practices') {
        tokenPayload = runCachedEngine('tokens:remotion', () => ({
          compositions: ALBA_REEL_COMPOSITIONS,
          defaultRecapTimeline: computeRecapSceneTimeline(30, 6),
        }));
        invoked.push('computeRecapSceneTimeline');
      } else if (skill.id === 'motion-design' || skill.id === 'animation-principles') {
        tokenPayload = runCachedEngine('tokens:motion', () => ({
          durationsMs: ALBA_MOTION_DURATIONS_MS,
          curves: ALBA_MOTION_CURVES,
          springs: ALBA_SPRING_PRESETS,
          compositorSafeProperties: COMPOSITOR_SAFE_PROPERTIES,
        }));
        invoked.push('ALBA_MOTION_DURATIONS_MS', 'ALBA_SPRING_PRESETS');
      } else {
        tokenPayload = runCachedEngine('tokens:ui', () => ({
          uiAuditConstants: ALBA_UI_AUDIT_CONSTANTS,
          compositorSafeProperties: COMPOSITOR_SAFE_PROPERTIES,
        }));
        invoked.push('ALBA_UI_AUDIT_CONSTANTS');
      }

      computedResults.designTokens = {
        ...(computedResults.designTokens || {}),
        [skill.id]: tokenPayload,
      };
      executions.push({
        skillId: skill.id,
        executionMode: mode,
        status: 'executed',
        invokedFunctions: invoked,
        missingInputs: [],
        summaryEs: `Tokens deterministas activos para ${skill.id} (${invoked.join(', ')}).`,
        data: tokenPayload,
      });
      continue;
    }

    executions.push({
      skillId: skill.id,
      executionMode: mode,
      status: 'guideline_only',
      invokedFunctions: [],
      missingInputs: [],
      summaryEs: `Guía normativa aplicada (${skill.id}): ${skill.aiGuideline}`,
    });
  }

  // Post-execution cross-skill conflict resolution
  if (
    computedResults.athleticAssessment &&
    computedResults.rpVolume &&
    (computedResults.athleticAssessment.readinessState === 'recovery_needed' ||
      computedResults.athleticAssessment.safetyFlagsEs.length > 0)
  ) {
    const pushingVolume = computedResults.rpVolume.filter((ev) => ev.recommendedSetDelta > 0);
    if (pushingVolume.length > 0) {
      computedResults.rpVolume = computedResults.rpVolume.map((ev) =>
        ev.recommendedSetDelta > 0
          ? {
              ...ev,
              recommendedSetDelta: 0,
              guidanceEs: `${ev.guidanceEs} [Ajustado por Assessment: pausar incremento de series hasta recuperar readiness/seguridad articular].`,
            }
          : ev
      );
      resolvedConflicts.push({
        id: 'assessment_recovery_vs_volume_increase',
        between: ['assessment', 'rp-training'],
        winner: 'assessment',
        reasonEs: `Athletic Assessment reportó readiness="${computedResults.athleticAssessment.readinessState}" o alertas articulares (${computedResults.athleticAssessment.safetyFlagsEs.length}) mientras RP sugería subir series.`,
        resolutionEs:
          'Se bloqueó el incremento de volumen semanal (+0 series) priorizando recuperación, sueño y rangos indoloros antes de progresar.',
      });
    }
  }

  if (
    computedResults.nutritionAnalysis &&
    !computedResults.nutritionAnalysis.isMacroMathPlausible &&
    computedResults.fitnessNutritionProtocol
  ) {
    resolvedConflicts.push({
      id: 'nutrition_math_mismatch_vs_protocol_targets',
      between: ['nutrition-analyzer', 'fitness-nutrition'],
      winner: 'nutrition-analyzer',
      reasonEs: `Los registros diarios tienen un desfase del ${computedResults.nutritionAnalysis.caloriePlausibilityDiffPct}% entre calorías y la suma 4P+4C+9G.`,
      resolutionEs:
        'Antes de recortar o subir más calorías del protocolo, corregir el registro de porciones/etiquetas para evitar decisiones sobre datos inconsistentes.',
    });
  }

  const matchedSkillIds = matchedSkills.map((m) => m.skill.id);
  const skillContracts = matchedSkills.map(({ skill }) => ({
    id: skill.id,
    executionMode: skill.executionContract.executionMode,
    engineModule: skill.executionContract.engineModule,
  }));

  const unifiedDirectiveEs =
    resolvedConflicts.length > 0
      ? `Prioridad resuelta (${resolvedConflicts.length} conflicto(s)): ${resolvedConflicts.map((c) => c.resolutionEs).join(' ')}`
      : executions.some((e) => e.status === 'missing_inputs')
      ? 'Usa únicamente los datos deterministas disponibles y pide los campos faltantes antes de calcular cifras que no estén verificadas.'
      : 'Todos los motores deterministas coinciden sin contradicciones; basa tu respuesta estrictamente en los valores calculados.';

  const guidanceLines: string[] = [];
  if (matchedSkills.length > 0) {
    guidanceLines.push(`Skills activas de Alba (${matchedSkillIds.join(', ')}):`);
    for (const exec of executions) {
      const def = ALBA_SKILL_MAP[exec.skillId];
      guidanceLines.push(`- [${exec.skillId} | ${exec.executionMode}] ${def.aiGuideline}`);
      if (exec.status === 'executed') {
        guidanceLines.push(`  [DATO COMPUTADO DETERMINISTA] ${exec.summaryEs}`);
      } else if (exec.status === 'missing_inputs') {
        guidanceLines.push(`  [DATOS FALTANTES] ${exec.summaryEs}`);
      }
    }
    if (resolvedConflicts.length > 0) {
      guidanceLines.push('[RESOLUCION DE CONFLICTOS ENTRE MOTORES]');
      for (const c of resolvedConflicts) {
        guidanceLines.push(`- (${c.between.join(' vs ')} -> prioridad ${c.winner}): ${c.resolutionEs}`);
      }
    }
    guidanceLines.push(`[DIRECTIVA UNIFICADA] ${unifiedDirectiveEs}`);
  }

  const skillPromptGuidance = guidanceLines.join('\n');
  const finishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const executionMetrics: SkillOrchestrationMetrics = {
    elapsedMs: Number(Math.max(0, finishedAt - startedAt).toFixed(3)),
    executedEnginesCount,
    deduplicatedCallsCount,
    conflictCount: resolvedConflicts.length,
    promptCharsEstimate: skillPromptGuidance.length,
  };

  const cacheScope: SkillOrchestrationCacheScope = {
    isolatedPerRequest: true,
    engineVersion: ORCHESTRATOR_ENGINE_VERSION,
    userScopeHash,
    contextFingerprint,
  };

  const observabilityTrace = buildSkillObservabilityTrace({
    engineVersion: ORCHESTRATOR_ENGINE_VERSION,
    userScopeHash,
    contextFingerprint,
    matchedSkillIds,
    executions,
    resolvedConflicts,
    metrics: executionMetrics,
  });

  return {
    matchedSkillIds,
    matchedSkills,
    executions,
    resolvedConflicts,
    unifiedDirectiveEs,
    executionMetrics,
    cacheScope,
    observabilityTrace,
    computedResults,
    skillContracts,
    skillPromptGuidance,
  };
}

export {
  auditSkillsIntegration,
  ORCHESTRATOR_ENGINE_VERSION,
  type SkillsIntegrationAuditReport,
  type SkillObservabilityTrace,
};
