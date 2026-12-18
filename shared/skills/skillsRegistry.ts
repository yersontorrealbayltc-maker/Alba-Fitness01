export type AlbaSkillScope = 'principal' | 'alba-fitness' | 'alba-social' | 'both';

export type AlbaSkillExecutionMode =
  | 'executable_engine'
  | 'design_token_engine'
  | 'guideline_only';

export type AlbaSkillId =
  | 'find-skills'
  | 'profile-optimization'
  | 'nutrition-analyzer'
  | 'rp-training'
  | 'assessment'
  | 'fitness-nutrition'
  | 'frontend-design'
  | 'web-design-guidelines'
  | 'ui-sdk'
  | 'chart-animation'
  | 'motion-design'
  | 'animation-principles'
  | 'remotion-best-practices'
  | 'ai-sdk'
  | 'social-media-setup';

export interface AlbaSkillExecutionContract {
  /** Whether the skill executes deterministic TypeScript logic, exposes runtime design/motion tokens, or acts as architectural/prompt guidance. */
  executionMode: AlbaSkillExecutionMode;
  /** Primary runtime TypeScript module backing the skill (null for pure guideline skills). */
  engineModule: string | null;
  /** Real exported functions or token registries invocable at runtime. */
  invocableFunctions: readonly string[];
  /** Structured inputs required for deterministic execution. */
  requiredInputs: readonly string[];
  /** Structured outputs produced when invoked. */
  producedOutputs: readonly string[];
  /** Existing Alba engines, services, or components wired to this skill. */
  connectedEngines: readonly string[];
  /** Honest architectural note describing real runtime scope. */
  notesEs: string;
}

export interface AlbaSkillDefinition {
  id: AlbaSkillId;
  name: string;
  scope: AlbaSkillScope;
  skillFilePath: string;
  summary: string;
  keywords: readonly string[];
  aiGuideline: string;
  executionContract: AlbaSkillExecutionContract;
}

export const ALBA_SKILLS_REGISTRY: readonly AlbaSkillDefinition[] = [
  {
    id: 'find-skills',
    name: 'Find Skills (Principal)',
    scope: 'principal',
    skillFilePath: '.agents/skills/find-skills/SKILL.md',
    summary:
      'Enrutador principal de capacidades para Alba Fitness y Alba Social que descubre, valida contratos y orquesta las skills exactas según la necesidad.',
    keywords: ['find-skills', 'skill', 'skills', 'enrutar', 'routing', 'capacidades', 'principal'],
    aiGuideline:
      'Clasifica la intención en Alba Fitness o Alba Social y combina solo las 1–3 skills relevantes sin inflar la respuesta.',
    executionContract: {
      executionMode: 'executable_engine',
      engineModule: 'shared/skills/skillOrchestrator.ts',
      invocableFunctions: [
        'findMatchingSkills',
        'buildSkillContextPrompt',
        'orchestrateAlbaSkills',
        'auditSkillsIntegration',
      ],
      requiredInputs: ['query', 'scope?', 'context?'],
      producedOutputs: [
        'matchedSkills',
        'executedSkills',
        'computedResults',
        'skillPromptGuidance',
      ],
      connectedEngines: [
        'shared/skills/skillsRegistry.ts',
        'shared/skills/skillOrchestrator.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Enruta consultas y ejecuta de forma determinista los motores TypeScript correspondientes antes de invocar a Alba Intelligence.',
    },
  },
  {
    id: 'profile-optimization',
    name: 'Profile Optimization',
    scope: 'both',
    skillFilePath: '.agents/skills/profile-optimization/SKILL.md',
    summary:
      'Optimiza el perfil atlético y social: nombre, @usuario, bio clara, avatar/portada, objetivo calibrado y sincronización pública.',
    keywords: [
      'profile-optimization',
      'perfil',
      'profile',
      'bio',
      'username',
      'usuario',
      'avatar',
      'portada',
      'optimizar',
    ],
    aiGuideline:
      'Audita completitud del perfil (identidad, bio, foto/portada, datos antropométricos y consistencia) y devuelve acciones concretas.',
    executionContract: {
      executionMode: 'executable_engine',
      engineModule: 'shared/skills/assessmentAndProfileSkill.ts',
      invocableFunctions: ['evaluateProfileOptimization'],
      requiredInputs: [
        'displayName?',
        'username?',
        'bio?',
        'photoUrl?',
        'coverUrl?',
        'goal?',
        'level?',
        'heightCm?',
        'age?',
        'sex?',
        'weeklyTargetDays?',
        'streakDays?',
      ],
      producedOutputs: ['score', 'tierEs', 'checks', 'nextActionsEs'],
      connectedEngines: [
        'src/components/ProfileSkillsOptimizationCard.tsx',
        'shared/skills/skillOrchestrator.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Motor determinista activo en la tarjeta de diagnóstico de perfil y en el orquestador de Alba Intelligence.',
    },
  },
  {
    id: 'nutrition-analyzer',
    name: 'Nutrition Analyzer',
    scope: 'alba-fitness',
    skillFilePath: '.agents/skills/nutrition-analyzer/SKILL.md',
    summary:
      'Analiza ingesta calórica, proteína por kg, plausibilidad de macros (4P+4C+9G), fibra, grasas mínimas e hidratación.',
    keywords: [
      'nutrition-analyzer',
      'nutricion',
      'nutrition',
      'macros',
      'macro',
      'proteina',
      'calorias',
      'kcal',
      'fibra',
      'comida',
      'scanner',
    ],
    aiGuideline:
      'Verifica coherencia 4P+4C+9G, proteína en g/kg según objetivo, suelo mínimo de grasas (>=0.6 g/kg), fibra (14 g/1000 kcal) e hidratación.',
    executionContract: {
      executionMode: 'executable_engine',
      engineModule: 'shared/skills/nutritionAndFitnessSkill.ts',
      invocableFunctions: ['analyzeNutritionIntake'],
      requiredInputs: [
        'weightKg',
        'goal',
        'targetCalories',
        'actualCalories',
        'proteinGrams',
        'carbsGrams',
        'fatGrams',
        'fiberGrams?',
        'waterLiters?',
      ],
      producedOutputs: [
        'score',
        'status',
        'proteinPerKg',
        'isMacroMathPlausible',
        'calorieDeltaKcal',
        'findingsEs',
        'actionsEs',
      ],
      connectedEngines: [
        'shared/portionEstimationEngine.ts',
        'shared/skills/skillOrchestrator.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Evalúa plausibilidad calórica 4P+4C+9G, proteína por kg y suelo mínimo de grasas con salidas deterministas.',
    },
  },
  {
    id: 'rp-training',
    name: 'RP Training',
    scope: 'alba-fitness',
    skillFilePath: '.agents/skills/rp-training/SKILL.md',
    summary:
      'Volumen semanal adaptativo basado en Renaissance Periodization (MV, MEV, MAV, MRV), progresión de RIR en mesociclo, SFR y descarga autoregulada.',
    keywords: [
      'rp-training',
      'rp',
      'mev',
      'mav',
      'mrv',
      'mv',
      'rir',
      'sfr',
      'mesociclo',
      'volumen',
      'hipertrofia',
      'series',
      'deload',
      'descarga',
    ],
    aiGuideline:
      'Aplica hitos MV/MEV/MAV/MRV calibrados a la respuesta individual (recuperación, rendimiento, estrés articular y RIR), con descarga adaptativa y ejercicios de alto SFR.',
    executionContract: {
      executionMode: 'executable_engine',
      engineModule: 'shared/skills/rpTrainingSkill.ts',
      invocableFunctions: [
        'resolveRpMuscleLandmarks',
        'evaluateMuscleVolumeRP',
        'evaluateWeeklyRoutineVolumeRP',
        'buildRpMesocyclePlan',
      ],
      requiredInputs: [
        'muscleName|routines',
        'weeklySets?',
        'level',
        'individualResponseSignal?',
      ],
      producedOutputs: [
        'landmarks',
        'zone',
        'calibrationMode',
        'recommendedSetDelta',
        'deloadSuggested',
        'recommendedDeloadMultiplier',
        'mesocyclePlan',
      ],
      connectedEngines: [
        'src/trainingEngine/volumeIntensityEngine.ts',
        'src/components/ProfileSkillsOptimizationCard.tsx',
        'shared/skills/skillOrchestrator.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Motor determinista conectado al motor de volumen/intensidad, a la tarjeta de perfil y a Alba Intelligence con calibración individual.',
    },
  },
  {
    id: 'assessment',
    name: 'Athletic Assessment',
    scope: 'alba-fitness',
    skillFilePath: '.agents/skills/assessment/SKILL.md',
    summary:
      'Evaluación inicial y continua de preparación atlética: nivel, adherencia semanal, sueño/recuperación, equipo disponible y seguridad articular.',
    keywords: [
      'assessment',
      'evaluacion',
      'diagnostico',
      'readiness',
      'preparacion',
      'nivel',
      'recuperacion',
      'lesion',
      'onboarding',
    ],
    aiGuideline:
      'Evalúa adherencia, sueño/fatiga, nivel técnico y objetivo antes de recomendar volumen o ejercicios avanzados; nunca emitas diagnósticos médicos.',
    executionContract: {
      executionMode: 'executable_engine',
      engineModule: 'shared/skills/assessmentAndProfileSkill.ts',
      invocableFunctions: ['runAthleticAssessment'],
      requiredInputs: [
        'level',
        'goal',
        'weeklyTargetDays',
        'actualSessionsLast7Days',
        'hasAnthropometrics',
        'sleepHoursAvg?',
        'fatigueLevel1To10?',
        'injuryOrPainNotes?',
      ],
      producedOutputs: [
        'readinessScore',
        'readinessState',
        'adherencePct',
        'recommendedSplitEs',
        'startingVolumeTierEs',
        'safetyFlagsEs',
      ],
      connectedEngines: [
        'src/components/ProfileSkillsOptimizationCard.tsx',
        'shared/skills/skillOrchestrator.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Calcula readiness, adherencia y banderas de seguridad articular antes de prescribir volumen.',
    },
  },
  {
    id: 'fitness-nutrition',
    name: 'Fitness-Nutrition (SKILL.md)',
    scope: 'alba-fitness',
    skillFilePath: '.agents/skills/fitness-nutrition/SKILL.md',
    summary:
      'Sincroniza fases de entrenamiento y alimentación (definición, volumen limpio, mantenimiento, recomposición) con nutrición peri-entreno y descargas.',
    keywords: [
      'fitness-nutrition',
      'definicion',
      'volumen limpio',
      'recomposicion',
      'pre-entreno',
      'post-entreno',
      'peri-entreno',
      'energia',
      'fase',
    ],
    aiGuideline:
      'Alinea déficit/superávit con la fase del mesociclo, prioriza carbohidratos alrededor del entrenamiento y devuelve calorías a mantenimiento en semana de descarga.',
    executionContract: {
      executionMode: 'executable_engine',
      engineModule: 'shared/skills/nutritionAndFitnessSkill.ts',
      invocableFunctions: ['buildFitnessNutritionProtocol'],
      requiredInputs: [
        'weightKg',
        'goal',
        'trainingDaysPerWeek',
        'maintenanceCalories?',
        'isDeloadWeek?',
      ],
      producedOutputs: [
        'phaseLabelEs',
        'targetCalories',
        'proteinGrams',
        'carbsGrams',
        'fatGrams',
        'periWorkoutEs',
        'trainingSyncNoteEs',
      ],
      connectedEngines: [
        'src/components/ProfileSkillsOptimizationCard.tsx',
        'shared/skills/skillOrchestrator.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Sincroniza calorías, proteína y carbohidratos peri-entreno con fases de entrenamiento y descarga.',
    },
  },
  {
    id: 'frontend-design',
    name: 'Frontend Design',
    scope: 'both',
    skillFilePath: '.agents/skills/frontend-design/SKILL.md',
    summary:
      'Constitución visual de Alba Fitness y Alba Social: balance 60-30-10, acento #F04E23 enfocado, metadatos limpios sin píldoras y cifras tabulares.',
    keywords: [
      'frontend-design',
      'frontend',
      'diseno',
      'design',
      'visual',
      'estetica',
      'layout',
      'interfaz',
      'tipografia',
    ],
    aiGuideline:
      'Prioriza legibilidad WCAG AA, jerarquía tipográfica Outfit + Plus Jakarta Sans + JetBrains Mono, cifras tabulares y cero ruido visual.',
    executionContract: {
      executionMode: 'guideline_only',
      engineModule: null,
      invocableFunctions: [],
      requiredInputs: ['query'],
      producedOutputs: ['aiGuideline'],
      connectedEngines: ['src/index.css', 'src/design/tokens.ts'],
      notesEs:
        'Skill normativa de diseño y arquitectura visual; orienta decisiones de UI y prompts sin motor de cálculo propio.',
    },
  },
  {
    id: 'web-design-guidelines',
    name: 'Web Design Guidelines',
    scope: 'both',
    skillFilePath: '.agents/skills/web-design-guidelines/SKILL.md',
    summary:
      'Estándares web y móviles: accesibilidad teclado/ARIA, objetivos táctiles >=44-48px, 100dvh, paridad claro/oscuro y prefers-reduced-motion.',
    keywords: [
      'web-design-guidelines',
      'web design',
      'guidelines',
      'accesibilidad',
      'a11y',
      'responsive',
      'touch',
      'ux',
      'contraste',
    ],
    aiGuideline:
      'Asegura accesibilidad semántica, contraste claro/oscuro mediante variables --alba-*, objetivos táctiles >=48px y soporte de movimiento reducido.',
    executionContract: {
      executionMode: 'design_token_engine',
      engineModule: 'shared/skills/motionAndUiTokens.ts',
      invocableFunctions: ['ALBA_UI_AUDIT_CONSTANTS'],
      requiredInputs: [],
      producedOutputs: [
        'minTouchTargetPx',
        'primaryButtonMinHeightPx',
        'wcagAaNormalTextContrast',
        'routineFeedbackBudgetMs',
      ],
      connectedEngines: ['shared/skills/motionAndUiTokens.ts', 'src/design/tokens.ts'],
      notesEs:
        'Expone umbrales auditables de accesibilidad/táctil y guías de cumplimiento WCAG AA.',
    },
  },
  {
    id: 'ui-sdk',
    name: 'UI SDK',
    scope: 'both',
    skillFilePath: '.agents/skills/ui-sdk/SKILL.md',
    summary:
      'Arquitectura de primitivas reutilizables y tokens de diseño en src/design/tokens.ts y src/components/ui/*.',
    keywords: ['ui-sdk', 'ui', 'componentes', 'design system', 'tokens', 'primitivas', 'sdk'],
    aiGuideline:
      'Construye vistas reutilizando ALBA_TOKENS, ALBA_CLASSES y primitivas de src/components/ui sin colores hex oscuros fijos.',
    executionContract: {
      executionMode: 'design_token_engine',
      engineModule: 'shared/skills/motionAndUiTokens.ts',
      invocableFunctions: ['ALBA_UI_AUDIT_CONSTANTS', 'COMPOSITOR_SAFE_PROPERTIES'],
      requiredInputs: [],
      producedOutputs: ['ALBA_UI_AUDIT_CONSTANTS', 'COMPOSITOR_SAFE_PROPERTIES'],
      connectedEngines: ['src/design/tokens.ts', 'src/components/ui/designSystem.test.tsx'],
      notesEs:
        'Contrato de tokens compartidos y primitivas UI; se verifica mediante tests del design system.',
    },
  },
  {
    id: 'chart-animation',
    name: 'Chart Animation',
    scope: 'alba-fitness',
    skillFilePath: '.agents/skills/chart-animation/SKILL.md',
    summary:
      'Animación fluida de gráficas de progreso y volumen (Recharts/SVG) a 60fps, tooltips tabulares y desactivación automática en reduced-motion.',
    keywords: [
      'chart-animation',
      'chart',
      'grafica',
      'grafico',
      'recharts',
      'analytics',
      'curva',
      'progreso',
    ],
    aiGuideline:
      'Usa duraciones de entrada de 420–550ms ease-out, altura estable de contenedor, unidades explícitas y desactivación instantánea con prefers-reduced-motion.',
    executionContract: {
      executionMode: 'design_token_engine',
      engineModule: 'shared/skills/motionAndUiTokens.ts',
      invocableFunctions: ['ALBA_CHART_ANIMATION', 'getChartAnimationProps'],
      requiredInputs: ['reducedMotion'],
      producedOutputs: ['isAnimationActive', 'animationDuration', 'animationEasing'],
      connectedEngines: ['shared/skills/motionAndUiTokens.ts', 'src/utils/uxAnimationsAndTimer.test.tsx'],
      notesEs:
        'Provee props deterministas para Recharts respetando prefers-reduced-motion.',
    },
  },
  {
    id: 'motion-design',
    name: 'Motion Design',
    scope: 'both',
    skillFilePath: '.agents/skills/motion-design/SKILL.md',
    summary:
      'Sistema de movimiento GPU-only (transform/opacity), feedback rutinario <=200ms y física spring calibrada con motion/react.',
    keywords: [
      'motion-design',
      'motion',
      'transicion',
      'transiciones',
      'spring',
      'microinteraccion',
      'fluidez',
    ],
    aiGuideline:
      'Anima únicamente transform y opacity, mantén interacciones rutinarias <=200ms y colapsa desplazamientos cuando reduced-motion esté activo.',
    executionContract: {
      executionMode: 'design_token_engine',
      engineModule: 'shared/skills/motionAndUiTokens.ts',
      invocableFunctions: [
        'ALBA_MOTION_CURVES',
        'ALBA_MOTION_DURATIONS_MS',
        'ALBA_SPRING_PRESETS',
        'resolveMotionTransition',
      ],
      requiredInputs: ['kind', 'reducedMotion'],
      producedOutputs: ['duration', 'ease'],
      connectedEngines: ['shared/skills/motionAndUiTokens.ts', 'src/components/ui/AlbaMotion.tsx'],
      notesEs:
        'Provee tokens de duración, curvas cubic-bezier, presets spring y resolución reduced-motion.',
    },
  },
  {
    id: 'animation-principles',
    name: 'Animation Principles',
    scope: 'both',
    skillFilePath: '.agents/skills/animation-principles/SKILL.md',
    summary:
      'Principios clásicos de animación aplicados a UI atlética y social: anticipación táctil, staging, follow-through, timing e interrumpibilidad.',
    keywords: [
      'animation-principles',
      'animacion',
      'principios',
      'easing',
      'timing',
      'follow-through',
      'staging',
    ],
    aiGuideline:
      'Aplica curvas de desaceleración limpia, compresión táctil sutil y reserva celebraciones expresivas solo para hitos reales (PR o racha).',
    executionContract: {
      executionMode: 'design_token_engine',
      engineModule: 'shared/skills/motionAndUiTokens.ts',
      invocableFunctions: ['ALBA_MOTION_CURVES', 'ALBA_SPRING_PRESETS', 'resolveMotionTransition'],
      requiredInputs: ['kind', 'reducedMotion'],
      producedOutputs: ['duration', 'ease', 'springPresets'],
      connectedEngines: ['shared/skills/motionAndUiTokens.ts'],
      notesEs:
        'Traduce principios clásicos de timing y staging a presets spring y curvas GPU-safe.',
    },
  },
  {
    id: 'remotion-best-practices',
    name: 'Remotion Best Practices',
    scope: 'both',
    skillFilePath: '.agents/skills/remotion-best-practices/SKILL.md',
    summary:
      'Composición determinista cuadro a cuadro para resúmenes de entrenamiento, reels e historias 9:16, 1:1 y 16:9 con zonas seguras y scrims.',
    keywords: [
      'remotion-best-practices',
      'remotion',
      'video',
      'reel',
      'reels',
      'story',
      'historia',
      'resumen',
      'recap',
      'fps',
    ],
    aiGuideline:
      'Deriva cada animación de forma pura desde (frame, fps) con interpolación clamped, zonas seguras 9:16 y contraste >=4.5:1 sobre medios.',
    executionContract: {
      executionMode: 'design_token_engine',
      engineModule: 'shared/skills/motionAndUiTokens.ts',
      invocableFunctions: [
        'ALBA_REEL_COMPOSITIONS',
        'interpolateFrame',
        'computeRecapSceneTimeline',
      ],
      requiredInputs: ['frame|fps', 'totalSeconds?'],
      producedOutputs: ['compositionSpec', 'interpolatedValue', 'beats'],
      connectedEngines: ['shared/skills/motionAndUiTokens.ts'],
      notesEs:
        'Aporta especificaciones de composición 9:16/1:1/16:9, interpolación clamped y timelines deterministas.',
    },
  },
  {
    id: 'ai-sdk',
    name: 'AI SDK',
    scope: 'alba-fitness',
    skillFilePath: '.agents/skills/ai-sdk/SKILL.md',
    summary:
      'Orquestación servidor-side con @google/genai, modelos actuales aprobados, salida JSON validada, cuotas por usuario y redacción de secretos.',
    keywords: ['ai-sdk', 'ia', 'ai', 'gemini', 'coach ia', 'alba intelligence', 'prompt', 'modelo'],
    aiGuideline:
      'Mantén toda llamada a @google/genai en el servidor tras Auth + cuota, valida esquemas JSON antes de persistir y nunca expongas claves al cliente.',
    executionContract: {
      executionMode: 'guideline_only',
      engineModule: null,
      invocableFunctions: [],
      requiredInputs: ['query'],
      producedOutputs: ['aiGuideline'],
      connectedEngines: [
        'server/geminiService.ts',
        'server/gemini/typesAndConfig.ts',
        'server/gemini/quotaAndGuards.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Guía de infraestructura servidor-side para @google/genai; las salvaguardas reales viven en server/gemini/*.',
    },
  },
  {
    id: 'social-media-setup',
    name: 'Social Media Setup',
    scope: 'alba-social',
    skillFilePath: '.agents/skills/social-media-setup/SKILL.md',
    summary:
      'Configuración integral de presencia en Alba Social: identidad pública, pilares de contenido, historias destacadas, cadencia y preparación de creador.',
    keywords: [
      'social-media-setup',
      'alba social',
      'social',
      'comunidad',
      'creador',
      'publicar',
      'historias',
      'highlights',
      'feed',
      'seguidores',
    ],
    aiGuideline:
      'Estructura el perfil público de Alba Social con 3–4 pilares claros (PRs, técnica, nutrición, constancia), destacados cortos y métricas reales.',
    executionContract: {
      executionMode: 'executable_engine',
      engineModule: 'shared/skills/assessmentAndProfileSkill.ts',
      invocableFunctions: ['evaluateSocialMediaSetup'],
      requiredInputs: [
        'username?',
        'bio?',
        'photoUrl?',
        'coverUrl?',
        'postsCount',
        'highlightsCount',
        'followersCount',
        'hasNotificationsEnabled?',
      ],
      producedOutputs: ['readinessScore', 'stageEs', 'contentPillarsEs', 'checklist'],
      connectedEngines: [
        'src/components/ProfileSkillsOptimizationCard.tsx',
        'shared/skills/skillOrchestrator.ts',
        'server/gemini/intelligenceChatService.ts',
      ],
      notesEs:
        'Motor determinista activo para auditar preparación en Alba Social y sugerir pilares de contenido.',
    },
  },
] as const;

export const ALBA_SKILL_MAP: Readonly<Record<AlbaSkillId, AlbaSkillDefinition>> =
  ALBA_SKILLS_REGISTRY.reduce(
    (acc, skill) => {
      acc[skill.id] = skill;
      return acc;
    },
    {} as Record<AlbaSkillId, AlbaSkillDefinition>
  );

export interface SkillIntegrationAuditEntry {
  id: AlbaSkillId;
  name: string;
  scope: AlbaSkillScope;
  executionMode: AlbaSkillExecutionMode;
  engineModule: string | null;
  invocableFunctions: readonly string[];
  connectedEngines: readonly string[];
  notesEs: string;
}

export interface SkillsIntegrationAuditReport {
  totalSkills: number;
  byExecutionMode: Record<AlbaSkillExecutionMode, AlbaSkillId[]>;
  entries: SkillIntegrationAuditEntry[];
}

/**
 * Produces an honest runtime audit of all 15 registered Alba skills,
 * separating executable engines, design/motion token engines, and guideline-only skills.
 */
export function auditSkillsIntegration(): SkillsIntegrationAuditReport {
  const byExecutionMode: Record<AlbaSkillExecutionMode, AlbaSkillId[]> = {
    executable_engine: [],
    design_token_engine: [],
    guideline_only: [],
  };

  const entries: SkillIntegrationAuditEntry[] = ALBA_SKILLS_REGISTRY.map((skill) => {
    byExecutionMode[skill.executionContract.executionMode].push(skill.id);
    return {
      id: skill.id,
      name: skill.name,
      scope: skill.scope,
      executionMode: skill.executionContract.executionMode,
      engineModule: skill.executionContract.engineModule,
      invocableFunctions: skill.executionContract.invocableFunctions,
      connectedEngines: skill.executionContract.connectedEngines,
      notesEs: skill.executionContract.notesEs,
    };
  });

  return {
    totalSkills: entries.length,
    byExecutionMode,
    entries,
  };
}

function normalizeForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getSkillsByScope(
  scope: 'all' | 'principal' | 'alba-fitness' | 'alba-social'
): AlbaSkillDefinition[] {
  if (scope === 'all') {
    return [...ALBA_SKILLS_REGISTRY];
  }
  if (scope === 'principal') {
    return ALBA_SKILLS_REGISTRY.filter((s) => s.scope === 'principal');
  }
  return ALBA_SKILLS_REGISTRY.filter((s) => s.scope === scope || s.scope === 'both');
}

export interface MatchedSkillResult {
  skill: AlbaSkillDefinition;
  score: number;
  matchedTerms: string[];
}

/**
 * Principal `find-skills` runtime router.
 * Matches Spanish/English user queries to the most relevant Alba Fitness / Alba Social skills.
 */
export function findMatchingSkills(
  query: string,
  options?: {
    scope?: 'all' | 'alba-fitness' | 'alba-social';
    limit?: number;
    includePrincipal?: boolean;
  }
): MatchedSkillResult[] {
  const normalized = normalizeForMatch(query);
  const scope = options?.scope ?? 'all';
  const limit = Math.max(1, Math.min(15, options?.limit ?? 3));
  const includePrincipal = options?.includePrincipal ?? false;

  const candidates = ALBA_SKILLS_REGISTRY.filter((skill) => {
    if (!includePrincipal && skill.scope === 'principal') return false;
    if (scope === 'all') return true;
    return skill.scope === scope || skill.scope === 'both' || skill.scope === 'principal';
  });

  if (!normalized) {
    return candidates.slice(0, limit).map((skill) => ({
      skill,
      score: 1,
      matchedTerms: [],
    }));
  }

  const tokens = normalized.split(' ').filter((t) => t.length >= 2);
  const scored: MatchedSkillResult[] = [];

  for (const skill of candidates) {
    let score = 0;
    const matchedTerms: string[] = [];

    if (normalized.includes(skill.id)) {
      score += 10;
      matchedTerms.push(skill.id);
    }

    for (const kw of skill.keywords) {
      const cleanKw = normalizeForMatch(kw);
      if (!cleanKw) continue;
      if (cleanKw.includes(' ') || cleanKw.includes('-')) {
        if (normalized.includes(cleanKw)) {
          score += 5;
          matchedTerms.push(kw);
        }
      } else if (tokens.includes(cleanKw)) {
        score += 4;
        matchedTerms.push(kw);
      } else if (cleanKw.length >= 4 && normalized.includes(cleanKw)) {
        score += 2;
        matchedTerms.push(kw);
      }
    }

    if (score > 0) {
      scored.push({
        skill,
        score,
        matchedTerms: Array.from(new Set(matchedTerms)),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.skill.id.localeCompare(b.skill.id));
  return scored.slice(0, limit);
}

/**
 * Generates a compact, token-efficient system prompt appendix for Alba Intelligence
 * based on the matched skills for the user's current query.
 */
export function buildSkillContextPrompt(
  query: string,
  scope: 'all' | 'alba-fitness' | 'alba-social' = 'all'
): string {
  const matched = findMatchingSkills(query, { scope, limit: 3 });
  if (matched.length === 0) return '';
  const lines = matched.map(
    ({ skill }) =>
      `- [${skill.id} | ${skill.executionContract.executionMode}] ${skill.aiGuideline}`
  );
  return `Skills activas de Alba (${matched.map((m) => m.skill.id).join(', ')}):\n${lines.join('\n')}`;
}
