import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AlbaCoachMemory,
  AttendanceLog,
  CustomExerciseRecord,
  FitnessLevel,
  LiftLog,
  LiftMuscleGroup,
  NutritionLog,
  RoutineFolder,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../types';
import {
  buildAthleteContextPayload,
  requestHybridCoachPlan,
} from '../../services/albaIntelligenceService';
import {
  generateAlbaIntelligenceProgram,
  getMethodologiesForDiscipline,
  getObjectiveById,
  getObjectivesForDiscipline,
  getSportById,
  requestTrainingProgramExplanation,
  searchSportsCatalog,
  serializeProgramToRecord,
  SKILL_MODALITY_LABELS,
  SKILLS_CATALOG,
  SPORT_FAMILIES,
  type EngineDisciplineId,
  type EquipmentCategoryId,
  type GeneratedTrainingProgram,
  type JointLimitationFlag,
  type PeriodizationModelId,
  type ProgramGenerationRequest,
  type SkillEvaluationStage,
  type SkillSelfEvaluation,
  type SportFamilyId,
} from '../../trainingEngine';
import { METHODOLOGY_OPTIONS } from '../../utils/routineBuilderUtils';
import {
  tryGenerateOwnerPilotGymProgram,
  type PilotGym4WeekBlock,
} from '../../trainingEngine/unifiedEngine';
import { Pilot4WeekPreviewBanner } from './Pilot4WeekPreviewBanner';
import { RoutineEditorModal } from './RoutineEditorModal';

export interface AiRoutineWizardModalProps {
  profile: UserProfile;
  isOwner?: boolean;
  latestWeightKg?: number;
  logs?: AttendanceLog[];
  routines?: WorkoutRoutine[];
  trainingPrograms?: TrainingProgramRecord[];
  liftLogs?: LiftLog[];
  weights?: WeightLog[];
  nutritionLogs?: NutritionLog[];
  coachMemory?: AlbaCoachMemory | null;
  folders: RoutineFolder[];
  customExercises: CustomExerciseRecord[];
  onSaveCustomExercise: (
    payload: Omit<CustomExerciseRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ) => Promise<CustomExerciseRecord>;
  onSaveRoutine: (
    routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onSaveTrainingProgram?: (
    programRecord: Omit<TrainingProgramRecord, 'createdAt' | 'updatedAt'>,
    routinesToSave: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onClose: () => void;
}

const TOTAL_STEPS = 8;

const GOAL_CHOICES: Array<{
  id: string;
  label: string;
  desc: string;
  discipline: EngineDisciplineId;
  objectiveId: string;
  focus: WorkoutRoutine['focus'];
}> = [
  {
    id: 'hypertrophy',
    label: 'Hipertrofia y masa muscular',
    desc: 'Estética, volumen efectivo por grupo y simetría.',
    discipline: 'hypertrophy',
    objectiveId: 'hyp_general',
    focus: 'hypertrophy',
  },
  {
    id: 'strength',
    label: 'Fuerza máxima',
    desc: 'Progresión en básicos pesados y eficiencia neuromuscular.',
    discipline: 'strength',
    objectiveId: 'str_maximal',
    focus: 'strength',
  },
  {
    id: 'recomp',
    label: 'Recomposición y pérdida de grasa',
    desc: 'Mantener músculo con alta densidad metabólica.',
    discipline: 'hypertrophy',
    objectiveId: 'hyp_recomp',
    focus: 'fullbody',
  },
  {
    id: 'calisthenics',
    label: 'Calistenia y control corporal',
    desc: 'Dominadas, fondos, core y progresiones progresivas.',
    discipline: 'calisthenics',
    objectiveId: 'cal_bas_general_strength',
    focus: 'strength',
  },
  {
    id: 'cal_skill_planche',
    label: 'Planche (Skills calistenia)',
    desc: 'Isométricos, negativas, dinámicos y fuerza escapular específica.',
    discipline: 'calisthenics',
    objectiveId: 'cal_skill_planche',
    focus: 'strength',
  },
  {
    id: 'cal_skill_front_lever',
    label: 'Front Lever (Skills calistenia)',
    desc: 'Progresiones estáticas, raises, remos y excéntricas de tracción.',
    discipline: 'calisthenics',
    objectiveId: 'cal_skill_front_lever',
    focus: 'strength',
  },
  {
    id: 'cal_skill_handstand',
    label: 'Handstand / Pino (Skills)',
    desc: 'Alineación invertida, equilibrio, entradas y HSPU.',
    discipline: 'calisthenics',
    objectiveId: 'cal_skill_handstand',
    focus: 'mobility',
  },
  {
    id: 'conditioning',
    label: 'Resistencia y acondicionamiento',
    desc: 'Capacidad cardiovascular, energía y trabajo continuo.',
    discipline: 'conditioning',
    objectiveId: 'cond_hiit_vo2',
    focus: 'cardio',
  },
  {
    id: 'sport_specific',
    label: 'Preparación física por deporte (LA28 / Disciplinas)',
    desc: 'Capacidades dominantes, prevención de lesiones frecuentes y microciclo específico.',
    discipline: 'sports',
    objectiveId: 'spt_sport_specific',
    focus: 'fullbody',
  },
];

const SECONDARY_OBJECTIVE_CHOICES: Array<{ id: string; label: string }> = [
  { id: 'cal_skill_planche', label: 'Planche' },
  { id: 'cal_skill_front_lever', label: 'Front Lever' },
  { id: 'cal_skill_handstand', label: 'Handstand' },
  { id: 'cal_skill_dynamics', label: 'Muscle Up y Dinámicos' },
  { id: 'cal_bas_general_strength', label: 'Fuerza básica calistenia' },
  { id: 'hyp_general', label: 'Hipertrofia general' },
  { id: 'str_maximal', label: 'Fuerza máxima' },
  { id: 'cond_hiit_vo2', label: 'Acondicionamiento HIIT' },
];

const SKILL_STAGE_OPTIONS: Array<{ id: SkillEvaluationStage; label: string }> = [
  { id: 'not_started', label: 'Sin iniciar / Preparando base' },
  { id: 'foundation', label: 'Base técnica (Lean / Active Hang / Pared)' },
  { id: 'tuck', label: 'Tuck' },
  { id: 'adv_tuck', label: 'Advanced Tuck' },
  { id: 'straddle_half', label: 'Straddle / One Leg' },
  { id: 'full', label: 'Full / Consolidado' },
];

const EQUIPMENT_CHOICES: Array<{
  id: EquipmentCategoryId;
  label: string;
}> = [
  { id: 'gym', label: 'Gimnasio completo (barras, poleas, máquinas)' },
  { id: 'home_dumbbells', label: 'Mancuernas en casa' },
  { id: 'barra_fija', label: 'Barra fija de dominadas' },
  { id: 'paralelas', label: 'Paralelas / Fondos' },
  { id: 'anillas', label: 'Anillas gimnásticas' },
  { id: 'bodyweight', label: 'Solo peso corporal y suelo' },
];

const LIMITATION_CHOICES: Array<{
  id: JointLimitationFlag;
  label: string;
}> = [
  { id: 'shoulder_impingement', label: 'Hombro sensible' },
  { id: 'wrist_pain', label: 'Molestia en muñeca' },
  { id: 'lower_back', label: 'Zona lumbar sensible' },
  { id: 'knee_pain', label: 'Rodilla sensible' },
  { id: 'elbow_tendonitis', label: 'Codo / epicondilitis' },
  { id: 'ankle_mobility', label: 'Rigidez de tobillo' },
];

const MUSCLE_PRIORITY_KEYS = [
  { key: 'pecho', label: 'Pecho', mapped: 'Pecho' as LiftMuscleGroup },
  { key: 'espalda', label: 'Espalda', mapped: 'Espalda' as LiftMuscleGroup },
  { key: 'hombros', label: 'Hombros', mapped: 'Hombros' as LiftMuscleGroup },
  { key: 'brazos', label: 'Brazos', mapped: 'Brazos' as LiftMuscleGroup },
  { key: 'piernas', label: 'Piernas', mapped: 'Piernas' as LiftMuscleGroup },
  { key: 'gluteos', label: 'Glúteos', mapped: 'Piernas' as LiftMuscleGroup },
  { key: 'abdomen', label: 'Abdomen', mapped: 'Core' as LiftMuscleGroup },
] as const;

type MuscleSliderKey = (typeof MUSCLE_PRIORITY_KEYS)[number]['key'];

export const AiRoutineWizardModal: React.FC<AiRoutineWizardModalProps> = ({
  profile,
  isOwner = false,
  latestWeightKg,
  logs = [],
  routines = [],
  trainingPrograms = [],
  liftLogs = [],
  weights = [],
  nutritionLogs = [],
  coachMemory = null,
  folders,
  customExercises,
  onSaveCustomExercise,
  onSaveRoutine,
  onSaveTrainingProgram,
  onClose,
}) => {
  const [step, setStep] = useState<number>(1);
  const [goalChoiceId, setGoalChoiceId] = useState<string>(
    profile.goal === 'strength'
      ? 'strength'
      : profile.goal === 'fat_loss'
      ? 'recomp'
      : profile.goal === 'endurance'
      ? 'conditioning'
      : 'hypertrophy'
  );
  const [secondaryObjectiveIds, setSecondaryObjectiveIds] = useState<string[]>([]);
  const [perSkillEvaluations, setPerSkillEvaluations] = useState<
    Record<string, SkillSelfEvaluation>
  >({});
  const [level, setLevel] = useState<FitnessLevel>(profile.level || 'intermediate');
  const [yearsTrainingInput, setYearsTrainingInput] = useState<string>('');
  const [pullUpsInput, setPullUpsInput] = useState<string>('');
  const [pushUpsInput, setPushUpsInput] = useState<string>('');
  const [dipsInput, setDipsInput] = useState<string>('');
  const [daysPerWeek, setDaysPerWeek] = useState<number>(
    Math.max(2, Math.min(6, profile.weeklyTargetDays || 4))
  );
  const [sessionMinutes, setSessionMinutes] = useState<number>(60);
  const [equipment, setEquipment] = useState<EquipmentCategoryId[]>([
    'gym',
    'barra_fija',
    'paralelas',
    'suelo',
    'bodyweight',
  ]);
  const [limitations, setLimitations] = useState<JointLimitationFlag[]>([]);

  // Extract strictly real athlete metrics from recorded history (never invented)
  const realMetrics = useMemo(() => {
    const resolvedWeightKg =
      typeof latestWeightKg === 'number' && latestWeightKg > 0
        ? latestWeightKg
        : weights.length > 0 && Number(weights[0].weightKg) > 0
        ? Number(weights[0].weightKg)
        : undefined;

    const estimateBest1Rm = (pattern: RegExp): number | undefined => {
      let best = 0;
      for (const l of liftLogs) {
        if (!pattern.test(l.exerciseName || '')) continue;
        const w = Number(l.weightKg) || 0;
        const r = Math.max(1, Number(l.reps) || 1);
        if (w <= 0) continue;
        const e1rm = r === 1 ? w : Math.round(w * (1 + r / 30));
        if (e1rm > best) best = e1rm;
      }
      return best > 0 ? best : undefined;
    };

    const bestBodyweightReps = (pattern: RegExp): number | undefined => {
      let best = 0;
      for (const l of liftLogs) {
        if (!pattern.test(l.exerciseName || '')) continue;
        const r = Number(l.reps) || 0;
        if (r > best) best = r;
      }
      return best > 0 ? best : undefined;
    };

    return {
      bodyweightKg: resolvedWeightKg,
      squat1RmKg: estimateBest1Rm(/\b(sentadilla|squat)\b/i),
      bench1RmKg: estimateBest1Rm(/\b(press de banca|bench press)\b/i),
      deadlift1RmKg: estimateBest1Rm(/\b(peso muerto|deadlift)\b/i),
      loggedPullUps: bestBodyweightReps(/\b(dominada|pull[- ]?up)\b/i),
      loggedPushUps: bestBodyweightReps(/\b(flexi[oó]n|push[- ]?up)\b/i),
      loggedDips: bestBodyweightReps(/\b(fondo|dip)\b/i),
      attendanceCount: logs.length,
      liftLogsCount: liftLogs.length,
    };
  }, [latestWeightKg, weights, liftLogs, logs.length]);
  const [musclePriorities, setMusclePriorities] = useState<Record<MuscleSliderKey, number>>({
    pecho: 3,
    espalda: 3,
    hombros: 3,
    brazos: 3,
    piernas: 3,
    gluteos: 3,
    abdomen: 3,
  });
  const [methodologyChoice, setMethodologyChoice] = useState<string>('auto');
  const [periodizationChoice, setPeriodizationChoice] = useState<PeriodizationModelId | 'auto'>('auto');
  const [selectedSportId, setSelectedSportId] = useState<string>('futbol');
  const [sportQuery, setSportQuery] = useState<string>('');
  const [sportFamilyFilter, setSportFamilyFilter] = useState<SportFamilyId | 'all'>('all');
  const [targetMuscleFocus, setTargetMuscleFocus] = useState<LiftMuscleGroup | ''>('');

  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState('');
  const [generatedProgram, setGeneratedProgram] = useState<GeneratedTrainingProgram | null>(null);
  const [pilotBlock, setPilotBlock] = useState<PilotGym4WeekBlock | null>(null);
  const [generatedRequest, setGeneratedRequest] = useState<ProgramGenerationRequest | null>(null);
  const [selectedSessionIndex, setSelectedSessionIndex] = useState(0);
  const [sourceLabel, setSourceLabel] = useState('');
  const [aiNotes, setAiNotes] = useState('');
  const [savingAll, setSavingAll] = useState(false);

  const filteredSports = useMemo(
    () => searchSportsCatalog(sportQuery, sportFamilyFilter),
    [sportQuery, sportFamilyFilter]
  );

  const activeSport = useMemo(
    () => (goalChoiceId === 'sport_specific' ? getSportById(selectedSportId) : undefined),
    [goalChoiceId, selectedSportId]
  );

  const selectedGoal = useMemo(
    () => GOAL_CHOICES.find((g) => g.id === goalChoiceId) || GOAL_CHOICES[0],
    [goalChoiceId]
  );

  const activeSkillObjectives = useMemo(() => {
    const ids = Array.from(new Set([selectedGoal.objectiveId, ...secondaryObjectiveIds]));
    return ids
      .map((id) => getObjectiveById(id))
      .filter((o): o is NonNullable<typeof o> => Boolean(o && o.targetSkillId));
  }, [selectedGoal.objectiveId, secondaryObjectiveIds]);

  const prioritizedMuscleGroups = useMemo(() => {
    const scored = MUSCLE_PRIORITY_KEYS.filter((m) => musclePriorities[m.key] >= 4)
      .sort((a, b) => musclePriorities[b.key] - musclePriorities[a.key]);
    const unique = Array.from(new Set(scored.map((m) => m.mapped)));
    return unique.slice(0, 3);
  }, [musclePriorities]);

  const topSliderNames = useMemo(
    () =>
      MUSCLE_PRIORITY_KEYS.filter((m) => musclePriorities[m.key] >= 4)
        .sort((a, b) => musclePriorities[b.key] - musclePriorities[a.key])
        .map((m) => `${m.label} (${musclePriorities[m.key]}/5)`),
    [musclePriorities]
  );

  const whyReasons = useMemo(() => {
    if (!generatedProgram) return [];
    const reasons: string[] = [];
    reasons.push(
      `Enfocada en ${selectedGoal.label.toLowerCase()} para nivel ${
        level === 'beginner' ? 'principiante' : level === 'advanced' ? 'avanzado' : 'intermedio'
      }, evitando sobrecarga innecesaria.`
    );
    if (topSliderNames.length > 0) {
      reasons.push(
        `Volumen priorizado en tus zonas clave: ${topSliderNames.slice(0, 3).join(', ')}.`
      );
    } else {
      reasons.push(
        `Distribución muscular equilibrada entre empuje, tracción, piernas y zona media.`
      );
    }
    if (limitations.length > 0) {
      const names = LIMITATION_CHOICES.filter((l) => limitations.includes(l.id))
        .map((l) => l.label.toLowerCase())
        .join(', ');
      reasons.push(`Selección articular segura filtrando estrés sobre: ${names}.`);
    } else {
      reasons.push(
        `Sesiones calibradas a ~${sessionMinutes} min en ${daysPerWeek} días/semana con descansos reales.`
      );
    }
    reasons.push(
      `Estructura ${generatedProgram.methodologyLabel} validada contra catálogo oficial y equipo seleccionado.`
    );
    return reasons.slice(0, 4);
  }, [
    generatedProgram,
    selectedGoal.label,
    level,
    topSliderNames,
    limitations,
    sessionMinutes,
    daysPerWeek,
  ]);

  const toggleSecondaryObjective = (objectiveId: string) => {
    if (objectiveId === selectedGoal.objectiveId) return;
    setSecondaryObjectiveIds((prev) => {
      if (prev.includes(objectiveId)) {
        return prev.filter((id) => id !== objectiveId);
      }
      if (prev.length >= 2) {
        return [prev[1], objectiveId];
      }
      return [...prev, objectiveId];
    });
  };

  const updateSkillEval = (objectiveId: string, skillId: string, patch: Partial<SkillSelfEvaluation>) => {
    setPerSkillEvaluations((prev) => {
      const current = prev[objectiveId] || {
        objectiveId,
        skillId,
        level: 'foundation' as SkillEvaluationStage,
      };
      return {
        ...prev,
        [objectiveId]: {
          ...current,
          objectiveId,
          skillId,
          ...patch,
        },
      };
    });
  };

  const toggleEquipment = (id: EquipmentCategoryId) => {
    setEquipment((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const toggleLimitation = (id: JointLimitationFlag) => {
    setLimitations((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setGenerationError('');

    try {
      const disciplineId = selectedGoal.discipline;
      const objectives = getObjectivesForDiscipline(disciplineId);
      const chosenObjective =
        getObjectiveById(selectedGoal.objectiveId) ||
        (goalChoiceId === 'recomp'
          ? objectives.find((o) => o.id.includes('recomp')) || objectives[0]
          : objectives[0]);
      const methodologies = getMethodologiesForDiscipline(disciplineId);
      const chosenMethod =
        methodologyChoice !== 'auto'
          ? methodologies.find((m) => m.id === methodologyChoice) ||
            methodologies.find((m) => daysPerWeek >= m.minDays && daysPerWeek <= m.maxDays) ||
            methodologies[0]
          : methodologies.find((m) => daysPerWeek >= m.minDays && daysPerWeek <= m.maxDays) ||
            methodologies[0];

      const effectiveMethodologyId =
        methodologyChoice !== 'auto' ? methodologyChoice : chosenMethod.id;

      const resolvedSkillEvals: Record<string, SkillSelfEvaluation> = { ...perSkillEvaluations };
      for (const obj of activeSkillObjectives) {
        if (!resolvedSkillEvals[obj.id]) {
          resolvedSkillEvals[obj.id] = {
            objectiveId: obj.id,
            skillId: obj.targetSkillId,
            level: level === 'advanced' ? 'adv_tuck' : level === 'intermediate' ? 'tuck' : 'foundation',
          };
        }
      }

      const parsedYears =
        yearsTrainingInput.trim() !== '' && Number.isFinite(Number(yearsTrainingInput))
          ? Math.max(0, Number(yearsTrainingInput))
          : undefined;
      const parsedPullUps =
        pullUpsInput.trim() !== '' && Number.isFinite(Number(pullUpsInput))
          ? Math.max(0, Math.round(Number(pullUpsInput)))
          : realMetrics.loggedPullUps;
      const parsedPushUps =
        pushUpsInput.trim() !== '' && Number.isFinite(Number(pushUpsInput))
          ? Math.max(0, Math.round(Number(pushUpsInput)))
          : realMetrics.loggedPushUps;
      const parsedDips =
        dipsInput.trim() !== '' && Number.isFinite(Number(dipsInput))
          ? Math.max(0, Math.round(Number(dipsInput)))
          : realMetrics.loggedDips;

      const assessment = {
        selfReportedLevel: level,
        ...(parsedYears !== undefined ? { yearsTraining: parsedYears } : {}),
        ...(realMetrics.bodyweightKg !== undefined
          ? { bodyweightKg: realMetrics.bodyweightKg }
          : {}),
        ...(realMetrics.squat1RmKg !== undefined ? { squat1RmKg: realMetrics.squat1RmKg } : {}),
        ...(realMetrics.bench1RmKg !== undefined ? { bench1RmKg: realMetrics.bench1RmKg } : {}),
        ...(realMetrics.deadlift1RmKg !== undefined
          ? { deadlift1RmKg: realMetrics.deadlift1RmKg }
          : {}),
        maxStrictPullUps: parsedPullUps ?? 0,
        maxStrictPushUps: parsedPushUps ?? 0,
        maxStrictDips: parsedDips ?? 0,
        lSitHoldSeconds: 0,
        hollowBodySeconds: 0,
        plancheLeanSeconds: 0,
        tuckPlancheSeconds: 0,
        advTuckPlancheSeconds: 0,
        straddlePlancheSeconds: 0,
        tuckFrontLeverSeconds: 0,
        advTuckFrontLeverSeconds: 0,
        straddleFrontLeverSeconds: 0,
        wallHandstandSeconds: 0,
        freestandingHandstandSeconds: 0,
        ringSupportHoldSeconds: 0,
        weightedPullUpMaxAddedKg: 0,
        weightedDipMaxAddedKg: 0,
        wristComfortScore: limitations.includes('wrist_pain') ? (2 as const) : (4 as const),
        shoulderFlexionScore: limitations.includes('shoulder_impingement')
          ? (2 as const)
          : (4 as const),
        pikeCompressionScore: 3 as const,
        limitations,
        priorityMuscles: prioritizedMuscleGroups,
        preferredExerciseNames: [],
        avoidedExerciseNames: [],
        fatigueStatus: 'normal' as const,
        ...(Object.keys(resolvedSkillEvals).length > 0
          ? { perSkillEvaluations: resolvedSkillEvals }
          : {}),
      };

      const effectiveObjectiveId =
        goalChoiceId === 'hypertrophy' && targetMuscleFocus
          ? 'hyp_specialization'
          : chosenObjective.id;

      const req: ProgramGenerationRequest = {
        userId: profile.uid,
        disciplineId,
        ...(chosenObjective.subTrack ? { subTrack: chosenObjective.subTrack } : {}),
        objectiveId: effectiveObjectiveId,
        ...(secondaryObjectiveIds.length > 0 ? { secondaryObjectiveIds } : {}),
        ...(goalChoiceId === 'sport_specific' && selectedSportId
          ? { sportId: selectedSportId }
          : {}),
        ...(goalChoiceId === 'hypertrophy' && targetMuscleFocus
          ? { targetMuscleFocus }
          : {}),
        methodologyId: chosenMethod.id,
        ...(periodizationChoice !== 'auto' ? { periodizationModel: periodizationChoice } : {}),
        daysPerWeek,
        sessionDurationMin: sessionMinutes,
        equipment,
        assessment,
      };

      const contextBundle = buildAthleteContextPayload({
        profile,
        logs,
        routines,
        trainingPrograms,
        liftLogs,
        weights,
        nutritionLogs,
        coachMemory,
      });

      const promptSummary = `Diseña una rutina de ${selectedGoal.label}${
        activeSport ? ` (${activeSport.nombre})` : ''
      }${targetMuscleFocus ? ` con enfoque en ${targetMuscleFocus}` : ''}${
        secondaryObjectiveIds.length > 0
          ? ` + secundarios (${secondaryObjectiveIds.join(', ')})`
          : ''
      } para nivel ${level}, ${daysPerWeek} días/semana, ${sessionMinutes} minutos por sesión, equipo: ${equipment.join(', ')}, metodología preferida: ${effectiveMethodologyId}, prioridades musculares: ${
        topSliderNames.length > 0 ? topSliderNames.join(', ') : 'equilibrado'
      }${limitations.length > 0 ? `, molestias: ${limitations.join(', ')}` : ''}.`;

      let finalProgram: GeneratedTrainingProgram | null = null;
      let usedSource = 'Motor científico Alba';

      const pilotResult = tryGenerateOwnerPilotGymProgram(req, isOwner);
      if (pilotResult) {
        finalProgram = pilotResult.program;
        usedSource = 'Piloto · Motor Gym General (4 semanas)';
        setPilotBlock(pilotResult.block);
      } else {
        setPilotBlock(null);

        const useDirectMultiSkillEngine =
          secondaryObjectiveIds.length > 0 ||
          activeSkillObjectives.length > 0 ||
          goalChoiceId === 'sport_specific' ||
          Boolean(targetMuscleFocus);

        if (!useDirectMultiSkillEngine) {
          try {
            const hybrid = await requestHybridCoachPlan({
              userId: profile.uid,
              goalText: promptSummary,
              conversationHistory: [{ role: 'user', content: promptSummary }],
              knownContext: {
                ...contextBundle.knownContext,
                level,
                weeklyTargetDays: daysPerWeek,
                equipmentOverride: equipment,
                assessmentOverride: assessment,
              },
            });

            if (
              hybrid.status === 'ready' &&
              hybrid.validatedProposal &&
              hybrid.validatedProposal.valid &&
              !hybrid.validatedProposal.blocked &&
              hybrid.validatedProposal.program.sessions.length > 0
            ) {
              finalProgram = hybrid.validatedProposal.program;
              usedSource =
                hybrid.sourceMode === 'gemini_hybrid'
                  ? 'Alba IA Híbrida + Validación estricta'
                  : 'Motor determinístico Alba';
            }
          } catch {
            // Fallback to direct deterministic validation below
          }
        }

        if (!finalProgram || finalProgram.blocked || finalProgram.sessions.length === 0) {
          finalProgram = generateAlbaIntelligenceProgram(req);
          usedSource = 'Motor determinístico Alba';
        }
      }

      if (finalProgram.blocked || finalProgram.sessions.length === 0) {
        setGenerationError(
          finalProgram.validationIssues[0]?.message ||
            'No pudimos generar una rutina válida con esa combinación. Prueba ajustando días o equipo.'
        );
        return;
      }

      // Enrich routines with FASE 1 optional metadata (level, methodologyId)
      const enrichedProgram: GeneratedTrainingProgram = {
        ...finalProgram,
        sessions: finalProgram.sessions.map((s) => ({
          ...s,
          routine: {
            ...s.routine,
            level,
            methodologyId: effectiveMethodologyId,
            focus: selectedGoal.focus,
          },
        })),
      };

      setGeneratedProgram(enrichedProgram);
      setGeneratedRequest(req);
      setSelectedSessionIndex(0);
      setSourceLabel(usedSource);
      setStep(TOTAL_STEPS + 1);

      void requestTrainingProgramExplanation(enrichedProgram)
        .then((res) => {
          setAiNotes(res.explanation);
        })
        .catch(() => {
          // Optional enrichment
        });
    } catch (err) {
      setGenerationError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al generar la propuesta. Intenta nuevamente.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveFullProgram = async () => {
    if (!generatedProgram || !generatedRequest || savingAll) return;
    setSavingAll(true);
    setGenerationError('');
    try {
      const routinesToSave = generatedProgram.sessions.map((s) => s.routine);
      if (onSaveTrainingProgram) {
        const record = serializeProgramToRecord(
          profile.uid,
          generatedRequest,
          generatedProgram,
          aiNotes || whyReasons.join(' ')
        );
        await onSaveTrainingProgram(record, routinesToSave);
      } else {
        for (const r of routinesToSave) {
          await onSaveRoutine(r, true);
        }
      }
      onClose();
    } catch (err) {
      setGenerationError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar el programa completo.'
      );
    } finally {
      setSavingAll(false);
    }
  };

  const progressPct =
    step > TOTAL_STEPS ? 100 : Math.round((step / TOTAL_STEPS) * 100);

  const previewRoutine =
    generatedProgram?.sessions[selectedSessionIndex]?.routine || null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Asistente Alba de rutina personalizada con IA"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !generating && !savingAll) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3 md:hidden" />

        {/* Header + Progress Bar */}
        <div className="px-5 pt-4 pb-3 border-b border-[var(--alba-hairline)] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--alba-accent)] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {step <= TOTAL_STEPS
                  ? `Asistente Alba IA · Paso ${step} de ${TOTAL_STEPS}`
                  : 'Vista previa de tu rutina personalizada'}
              </p>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[var(--alba-ink)] truncate">
                Rutina personalizada con IA
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar asistente IA"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[var(--alba-accent)] transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Step Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-3">
                <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                  ¿Cuál es tu objetivo principal ahora mismo?
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {GOAL_CHOICES.map((g) => {
                    const active = goalChoiceId === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGoalChoiceId(g.id);
                          setSecondaryObjectiveIds((prev) =>
                            prev.filter((secId) => secId !== g.objectiveId)
                          );
                          if (g.id !== 'hypertrophy') {
                            setTargetMuscleFocus('');
                          }
                          if (g.id === 'sport_specific') {
                            const sp = getSportById(selectedSportId || 'futbol');
                            if (sp) {
                              setDaysPerWeek(sp.plantillaMicrociclo.recommendedDays);
                              setSessionMinutes(sp.plantillaMicrociclo.sessionMinutes);
                            }
                          }
                        }}
                        className={`min-h-[74px] rounded-2xl border p-4 text-left transition-colors ${
                          active
                            ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10'
                            : 'border-[var(--alba-hairline-strong)] hover:border-[var(--alba-accent)]/40'
                        }`}
                      >
                        <p className="font-display text-sm font-bold text-[var(--alba-ink)]">
                          {g.label}
                        </p>
                        <p className="mt-1 text-xs text-[var(--alba-ink-muted)]">
                          {g.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {goalChoiceId === 'hypertrophy' && (
                  <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-2">
                    <p className="text-xs font-bold text-[var(--alba-ink)]">
                      Enfoque muscular específico (opcional)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ['', 'Equilibrado'],
                          ['Pecho', 'Especialización Pecho'],
                          ['Espalda', 'Especialización Espalda'],
                          ['Hombros', 'Especialización Hombros'],
                          ['Brazos', 'Especialización Brazos'],
                          ['Piernas', 'Especialización Piernas'],
                          ['Core', 'Core'],
                        ] as const
                      ).map(([muscleKey, label]) => {
                        const active = targetMuscleFocus === muscleKey;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => setTargetMuscleFocus(muscleKey)}
                            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                              active
                                ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)] text-white'
                                : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {goalChoiceId === 'sport_specific' && (
                  <div className="rounded-2xl border border-[var(--alba-accent)]/30 bg-[var(--alba-surface-subtle)]/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[var(--alba-ink)]">
                          Selecciona tu deporte (36 olímpicos LA28 + 14 familias)
                        </p>
                        <p className="text-xs text-[var(--alba-ink-muted)]">
                          El motor adapta los ejercicios a sus capacidades dominantes y prevención de lesiones frecuentes.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="search"
                        aria-label="Buscar deporte objetivo"
                        value={sportQuery}
                        onChange={(e) => setSportQuery(e.target.value)}
                        placeholder="Buscar deporte (ej. fútbol, voleibol, maratón, boxeo...)"
                        className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs"
                      />
                      <select
                        aria-label="Filtrar por familia de deporte"
                        value={sportFamilyFilter}
                        onChange={(e) =>
                          setSportFamilyFilter(e.target.value as SportFamilyId | 'all')
                        }
                        className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
                      >
                        <option value="all">Todas las familias (54 deportes)</option>
                        {SPORT_FAMILIES.map((fam) => (
                          <option key={fam.id} value={fam.id}>
                            {fam.nombre}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
                      {filteredSports.map((sp) => {
                        const active = selectedSportId === sp.id;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => {
                              setSelectedSportId(sp.id);
                              setDaysPerWeek(sp.plantillaMicrociclo.recommendedDays);
                              setSessionMinutes(sp.plantillaMicrociclo.sessionMinutes);
                            }}
                            className={`rounded-xl border p-3 text-left transition-colors ${
                              active
                                ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/12'
                                : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[var(--alba-ink)]">
                                {sp.nombre}
                              </span>
                              {sp.isOlympicLA28 && (
                                <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-[var(--alba-accent)]/15 text-[var(--alba-accent)] shrink-0">
                                  LA28
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--alba-ink-muted)]">
                              {sp.familia}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {activeSport && (
                      <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-3 text-xs space-y-1">
                        <p className="font-bold text-[var(--alba-ink)]">
                          {activeSport.nombre} · {activeSport.familia}
                        </p>
                        <p className="text-[var(--alba-ink-secondary)]">
                          <strong>Capacidades:</strong> {activeSport.capacidadesDominantes.join(', ')}
                        </p>
                        <p className="text-[var(--alba-ink-secondary)]">
                          <strong>Prevención prioritaria:</strong> {activeSport.lesionesFrecuentes.join(', ')}
                        </p>
                        <p className="text-[var(--alba-ink-muted)]">
                          <strong>Microciclo sugerido:</strong> {activeSport.plantillaMicrociclo.recommendedDays} días · {activeSport.plantillaMicrociclo.sessionMinutes} min ({activeSport.plantillaMicrociclo.enfoqueSemanal})
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--alba-ink)]">
                      Objetivos secundarios opcionales (máx. 2)
                    </p>
                    <p className="text-xs text-[var(--alba-ink-muted)]">
                      Combina por ejemplo Planche + Front Lever; el volumen semanal se reparte sin relleno.
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[var(--alba-accent)]">
                    {secondaryObjectiveIds.length === 0
                      ? 'Reparto: 100% principal'
                      : secondaryObjectiveIds.length === 1
                      ? 'Reparto: 60% principal · 40% secundario'
                      : 'Reparto: 50% principal · 25% · 25%'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SECONDARY_OBJECTIVE_CHOICES.filter(
                    (choice) => choice.id !== selectedGoal.objectiveId
                  ).map((choice) => {
                    const active = secondaryObjectiveIds.includes(choice.id);
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => toggleSecondaryObjective(choice.id)}
                        className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)] text-white'
                            : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                        }`}
                      >
                        {choice.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-3">
                <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                  ¿Cuál es tu nivel actual de entrenamiento?
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        id: 'beginner' as const,
                        title: 'Principiante',
                        desc: 'Menos de 6–9 meses constante. Prioriza técnica y progresión lineal.',
                      },
                      {
                        id: 'intermediate' as const,
                        title: 'Intermedio',
                        desc: '1–3 años entrenando. Volumen moderado-alto y técnicas controladas.',
                      },
                      {
                        id: 'advanced' as const,
                        title: 'Avanzado',
                        desc: 'Más de 3 años. Alta tolerancia al volumen e intensificación.',
                      },
                    ] as const
                  ).map((item) => {
                    const active = level === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLevel(item.id)}
                        className={`min-h-[96px] rounded-2xl border p-4 text-left transition-colors ${
                          active
                            ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10'
                            : 'border-[var(--alba-hairline-strong)] hover:border-[var(--alba-accent)]/40'
                        }`}
                      >
                        <p className="font-display text-base font-extrabold text-[var(--alba-ink)]">
                          {item.title}
                        </p>
                        <p className="mt-1.5 text-xs text-[var(--alba-ink-muted)] leading-relaxed">
                          {item.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Real Athlete Data Transparency & Optional Benchmarks (Never Fabricated) */}
              <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-display text-sm font-bold text-[var(--alba-ink)]">
                      Datos reales conectados y evaluación opcional
                    </h4>
                    <p className="text-xs text-[var(--alba-ink-muted)]">
                      Alba usa tu historial real y nunca inventa marcas faltantes. Si desconoces un dato, déjalo vacío para evaluar luego.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-2.5">
                    <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">Peso corporal</p>
                    <p className="font-mono-num font-bold text-[var(--alba-ink)] mt-0.5">
                      {realMetrics.bodyweightKg ? `${realMetrics.bodyweightKg} kg` : 'Sin registro'}
                    </p>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {realMetrics.bodyweightKg ? 'Origen: Registrado' : 'Desconocido · opcional'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-2.5">
                    <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">Historial real</p>
                    <p className="font-mono-num font-bold text-[var(--alba-ink)] mt-0.5">
                      {realMetrics.attendanceCount} ses. · {realMetrics.liftLogsCount} marcas
                    </p>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {realMetrics.liftLogsCount > 0 ? 'Origen: Registrado' : 'Sin historial previo'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-2.5">
                    <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">Nivel base</p>
                    <p className="font-bold text-[var(--alba-ink)] mt-0.5 capitalize">
                      {level === 'beginner' ? 'Principiante' : level === 'advanced' ? 'Avanzado' : 'Intermedio'}
                    </p>
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mt-0.5">
                      Origen: Declarado
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-2.5">
                    <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">Básicos / 1RM</p>
                    <p className="font-mono-num font-bold text-[var(--alba-ink)] mt-0.5 truncate">
                      {realMetrics.bench1RmKg
                        ? `Banca e1RM: ${realMetrics.bench1RmKg} kg`
                        : realMetrics.squat1RmKg
                        ? `Sentadilla e1RM: ${realMetrics.squat1RmKg} kg`
                        : 'Sin evaluar'}
                    </p>
                    <p className="text-xs font-semibold text-[var(--alba-ink-muted)] mt-0.5">
                      {realMetrics.bench1RmKg || realMetrics.squat1RmKg
                        ? 'Origen: Registrado'
                        : 'Se calibra al entrenar'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                      Años entrenando
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step="0.5"
                      aria-label="Años entrenando (opcional)"
                      placeholder="Sin dato"
                      value={yearsTrainingInput}
                      onChange={(e) => setYearsTrainingInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                      Dominadas máx.
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      aria-label="Dominadas máximas estrictas (opcional)"
                      placeholder={
                        realMetrics.loggedPullUps ? `${realMetrics.loggedPullUps} (registro)` : 'Sin dato'
                      }
                      value={pullUpsInput}
                      onChange={(e) => setPullUpsInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                      Flexiones máx.
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={150}
                      aria-label="Flexiones máximas estrictas (opcional)"
                      placeholder={
                        realMetrics.loggedPushUps ? `${realMetrics.loggedPushUps} (registro)` : 'Sin dato'
                      }
                      value={pushUpsInput}
                      onChange={(e) => setPushUpsInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                      Fondos máx.
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      aria-label="Fondos máximos estrictos (opcional)"
                      placeholder={
                        realMetrics.loggedDips ? `${realMetrics.loggedDips} (registro)` : 'Sin dato'
                      }
                      value={dipsInput}
                      onChange={(e) => setDipsInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-mono-num"
                    />
                  </div>
                </div>
              </div>

              {activeSkillObjectives.length > 0 && (
                <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-3">
                  <div>
                    <h4 className="font-display text-sm font-extrabold text-[var(--alba-ink)]">
                      Evaluación previa por habilidad seleccionada
                    </h4>
                    <p className="text-xs text-[var(--alba-ink-muted)]">
                      Calibramos isométricos, negativas, dinámicos y fuerza accesoria según tu punto real de partida.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {activeSkillObjectives.map((obj) => {
                      const skillDef = SKILLS_CATALOG.find((s) => s.id === obj.targetSkillId);
                      const currentEval = perSkillEvaluations[obj.id] || {
                        objectiveId: obj.id,
                        skillId: obj.targetSkillId,
                        level: 'foundation' as SkillEvaluationStage,
                      };
                      return (
                        <div
                          key={obj.id}
                          className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 p-4 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[var(--alba-ink)]">
                              {obj.shortLabel}
                            </span>
                            {skillDef && (
                              <span className="text-xs font-medium text-[var(--alba-ink-muted)]">
                                {skillDef.progressionSteps.length} progresiones y criterios
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                                Fase actual en {obj.shortLabel}
                              </label>
                              <select
                                aria-label={`Nivel actual en ${obj.shortLabel}`}
                                value={currentEval.level}
                                onChange={(e) =>
                                  updateSkillEval(obj.id, obj.targetSkillId || '', {
                                    level: e.target.value as SkillEvaluationStage,
                                  })
                                }
                                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-semibold"
                              >
                                {SKILL_STAGE_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                                Mejor aguante actual (segundos)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={120}
                                aria-label={`Segundos actuales en ${obj.shortLabel}`}
                                value={currentEval.holdSeconds ?? 0}
                                onChange={(e) =>
                                  updateSkillEval(obj.id, obj.targetSkillId || '', {
                                    holdSeconds: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-mono-num"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2">
                <p className="text-xs font-bold text-[var(--alba-ink)]">
                  ¿Tienes dolor o molestias articulares actualmente?
                </p>
                <div className="flex flex-wrap gap-2">
                  {LIMITATION_CHOICES.map((lim) => {
                    const active = limitations.includes(lim.id);
                    return (
                      <button
                        key={lim.id}
                        type="button"
                        onClick={() => toggleLimitation(lim.id)}
                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                            : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                        }`}
                      >
                        {lim.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                ¿Cuántos días por semana quieres entrenar?
              </h3>
              <div className="grid grid-cols-5 gap-2.5">
                {[2, 3, 4, 5, 6].map((days) => {
                  const active = daysPerWeek === days;
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setDaysPerWeek(days)}
                      className={`min-h-[68px] rounded-2xl border font-mono-num text-base font-extrabold transition-colors ${
                        active
                          ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)] text-white'
                          : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink)] hover:border-[var(--alba-accent)]/40'
                      }`}
                    >
                      {days}d
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                ¿Cuánto tiempo tienes por sesión?
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[30, 45, 60, 75, 90].map((mins) => {
                  const active = sessionMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSessionMinutes(mins)}
                      className={`min-h-[60px] rounded-2xl border font-mono-num text-sm font-extrabold transition-colors ${
                        active
                          ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)] text-white'
                          : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink)] hover:border-[var(--alba-accent)]/40'
                      }`}
                    >
                      {mins} min
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                ¿Qué equipamiento tienes disponible?
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {EQUIPMENT_CHOICES.map((eq) => {
                  const active = equipment.includes(eq.id);
                  return (
                    <button
                      key={eq.id}
                      type="button"
                      onClick={() => toggleEquipment(eq.id)}
                      className={`min-h-[52px] rounded-2xl border px-4 py-3 text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10 text-[var(--alba-ink)]'
                          : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                      }`}
                    >
                      <span>{eq.label}</span>
                      {active && <CheckCircle2 className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                ¿Tienes alguna molestia o lesión a cuidar?
              </h3>
              <p className="text-xs text-[var(--alba-ink-muted)]">
                Si no tienes molestias, avanza directamente al siguiente paso.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {LIMITATION_CHOICES.map((lim) => {
                  const active = limitations.includes(lim.id);
                  return (
                    <button
                      key={lim.id}
                      type="button"
                      onClick={() => toggleLimitation(lim.id)}
                      className={`min-h-[48px] rounded-2xl border px-4 py-2.5 text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'border-amber-500 bg-amber-500/12 text-amber-800 dark:text-amber-200'
                          : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                      }`}
                    >
                      <span>{lim.label}</span>
                      {active && <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                Ajusta tus 7 prioridades musculares
              </h3>
              <p className="text-xs text-[var(--alba-ink-muted)]">
                1 = mantenimiento · 3 = equilibrado · 5 = máxima prioridad semanal
              </p>
              <div className="space-y-3">
                {MUSCLE_PRIORITY_KEYS.map((item) => {
                  const val = musclePriorities[item.key];
                  return (
                    <div
                      key={item.key}
                      className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 px-4 py-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-[var(--alba-ink)]">{item.label}</span>
                        <span className="font-mono-num text-[var(--alba-accent)]">{val} / 5</span>
                      </div>
                      <input
                        type="range"
                        aria-label={`Prioridad muscular ${item.label}`}
                        min={1}
                        max={5}
                        step={1}
                        value={val}
                        onChange={(e) =>
                          setMusclePriorities((prev) => ({
                            ...prev,
                            [item.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[var(--alba-accent)]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                ¿Prefieres alguna metodología de entrenamiento?
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMethodologyChoice('auto')}
                  className={`sm:col-span-2 min-h-[56px] rounded-2xl border p-4 text-left transition-colors ${
                    methodologyChoice === 'auto'
                      ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10'
                      : 'border-[var(--alba-hairline-strong)]'
                  }`}
                >
                  <p className="font-display text-sm font-extrabold text-[var(--alba-ink)]">
                    Decide Alba (recomendado)
                  </p>
                  <p className="text-xs text-[var(--alba-ink-muted)]">
                    Elige automáticamente la distribución óptima para {daysPerWeek} días y {sessionMinutes} min.
                  </p>
                </button>

                {METHODOLOGY_OPTIONS.map((m) => {
                  const active = methodologyChoice === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethodologyChoice(m.id)}
                      className={`min-h-[48px] rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold transition-colors ${
                        active
                          ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10 text-[var(--alba-ink)]'
                          : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2.5">
                <div>
                  <p className="text-xs font-extrabold text-[var(--alba-ink)]">
                    Capa 3 · Modelo de periodización (progresión semana a semana)
                  </p>
                  <p className="text-xs text-[var(--alba-ink-muted)]">
                    Independiente de la división semanal: controla acumulación, intensificación y descargas.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      ['auto', 'Automática según disciplina y nivel'],
                      ['linear', 'Lineal progresiva'],
                      ['undulating', 'Ondulante diaria (DUP)'],
                      ['weekly_undulating', 'Ondulante semanal (WUP)'],
                      ['block', 'Por bloques (Acumulación -> Intensificación)'],
                      ['autoregulated', 'Autorregulada por RIR/RPE'],
                      ['skill_specific', 'Técnica por habilidades y tejidos'],
                    ] as const
                  ).map(([id, label]) => {
                    const active = periodizationChoice === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPeriodizationChoice(id)}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10 text-[var(--alba-ink)]'
                            : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {generationError && (
                <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">
                  {generationError}
                </p>
              )}
            </div>
          )}

          {step > TOTAL_STEPS && generatedProgram && previewRoutine && (
            <div className="space-y-4">
              {pilotBlock && <Pilot4WeekPreviewBanner block={pilotBlock} />}

              {/* Why this routine? */}
              <section className="rounded-2xl border border-[var(--alba-accent)]/30 bg-[var(--alba-accent)]/[0.06] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-extrabold text-[var(--alba-ink)]">
                    ¿Por qué esta rutina?
                  </h3>
                  <span className="text-xs font-semibold text-[var(--alba-ink-muted)]">
                    {sourceLabel}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-[var(--alba-ink-secondary)]">
                  {whyReasons.map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--alba-accent)] shrink-0 mt-0.5" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>

                {generatedProgram.periodization.threeLayers && (
                  <div className="pt-2 border-t border-[var(--alba-hairline)] grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)]/80 p-2.5">
                      <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">
                        1. División semanal
                      </p>
                      <p className="font-bold text-[var(--alba-ink)] mt-0.5">
                        {generatedProgram.periodization.threeLayers.weeklySplit.label}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)]/80 p-2.5">
                      <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">
                        2. Ejecución
                      </p>
                      <p className="font-bold text-[var(--alba-ink)] mt-0.5">
                        {generatedProgram.periodization.threeLayers.executionMethodology.label}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)]/80 p-2.5">
                      <p className="text-xs font-semibold text-[var(--alba-ink-muted)]">
                        3. Periodización ({generatedProgram.periodization.durationWeeks} sem.)
                      </p>
                      <p className="font-bold text-[var(--alba-ink)] mt-0.5">
                        {generatedProgram.periodization.threeLayers.periodizationModel.label}
                      </p>
                    </div>
                  </div>
                )}

                {generatedProgram.periodization.weeklySchedule &&
                  generatedProgram.periodization.weeklySchedule.length > 0 && (
                    <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-2">
                      <p className="text-xs font-bold text-[var(--alba-ink)]">
                        Plan semanal ejecutable ({generatedProgram.periodization.durationWeeks} semanas)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {generatedProgram.periodization.weeklySchedule.map((wk) => (
                          <div
                            key={wk.weekNumber}
                            className={`rounded-xl border p-2.5 text-xs ${
                              wk.isDeload
                                ? 'border-emerald-500/35 bg-emerald-500/10'
                                : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)]/80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono-num font-extrabold text-[var(--alba-ink)]">
                                Sem {wk.weekNumber}
                              </span>
                              <span className="font-mono-num text-xs font-semibold text-[var(--alba-accent)]">
                                Vol {Math.round(wk.volumeMultiplier * 100)}% · RPE {wk.targetRpeRange}
                              </span>
                            </div>
                            <p className="font-semibold text-[var(--alba-ink)] mt-0.5">
                              {wk.phaseLabel}
                            </p>
                            <p className="text-xs text-[var(--alba-ink-secondary)] mt-0.5 leading-snug">
                              {wk.focusNote}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {generatedProgram.objectiveAllocations &&
                  generatedProgram.objectiveAllocations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-1.5">
                      <p className="text-xs font-bold text-[var(--alba-ink)]">
                        Reparto semanal por objetivo
                      </p>
                      <p className="font-mono-num text-xs font-semibold text-[var(--alba-accent)]">
                        {generatedProgram.objectiveAllocations
                          .map((a) => `${a.shortLabel} (${a.sharePct}%)`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                {generatedProgram.skillEvaluations &&
                  generatedProgram.skillEvaluations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-2">
                      <p className="text-xs font-bold text-[var(--alba-ink)]">
                        Evaluación por habilidad y criterios para avanzar
                      </p>
                      <div className="space-y-2">
                        {generatedProgram.skillEvaluations.map((ev) => (
                          <div
                            key={ev.objectiveId}
                            className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)]/80 p-3 space-y-1 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[var(--alba-ink)]">
                                {ev.shortLabel} · {ev.assignedStepName || ev.evaluatedStageLabel}
                              </span>
                              <span className="text-xs font-medium text-[var(--alba-accent)]">
                                {ev.modalityCoverage
                                  .map((m) => SKILL_MODALITY_LABELS[m])
                                  .join(' · ')}
                              </span>
                            </div>
                            {ev.painWarning && (
                              <p className="text-amber-700 dark:text-amber-300 font-semibold">
                                {ev.painWarning}
                              </p>
                            )}
                            {ev.advancementCriteria.length > 0 && (
                              <p className="text-[var(--alba-ink-secondary)]">
                                Criterio de avance: {ev.advancementCriteria.join(' ')}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {generatedProgram.sportDefinition && (
                  <div className="pt-2 border-t border-[var(--alba-hairline)] text-xs space-y-1">
                    <p className="font-bold text-[var(--alba-ink)]">
                      Preparación deportiva: {generatedProgram.sportDefinition.nombre} ({generatedProgram.sportDefinition.familia})
                    </p>
                  </div>
                )}

                {(generatedProgram.highRiskExercisesPresent ||
                  generatedProgram.validationIssues.some(
                    (v) => v.code === 'HIGH_RISK_SUPERVISION_REQUIRED'
                  )) && (
                  <div
                    role="note"
                    className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-800 dark:text-red-200 space-y-1"
                  >
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Supervisión recomendada para ejercicios de riesgo
                    </p>
                    <p>
                      Esta rutina incluye movimientos técnicos o balísticos complejos que exigen nivel mínimo y aprendizaje con supervisión presencial de un entrenador cualificado.
                    </p>
                  </div>
                )}

                {generatedProgram.coverageGaps && generatedProgram.coverageGaps.length > 0 && (
                  <div
                    role="status"
                    className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-1 text-xs text-amber-900 dark:text-amber-200"
                  >
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Sin relleno: ejercicios o modalidades faltantes
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {generatedProgram.coverageGaps.map((gap, i) => (
                        <li key={i}>{gap}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div
                  role="note"
                  className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)]/80 p-3 text-xs text-[var(--alba-ink-secondary)] leading-relaxed"
                >
                  <strong className="text-[var(--alba-ink)]">Aviso de salud: </strong>
                  {generatedProgram.safetyDisclaimer}
                </div>

                {generatedProgram.sessions.length > 1 && (
                  <div className="pt-2 border-t border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {generatedProgram.sessions.map((s, idx) => (
                        <button
                          key={s.routine.id}
                          type="button"
                          onClick={() => setSelectedSessionIndex(idx)}
                          className={`min-h-[44px] px-3 rounded-xl text-xs font-bold transition-colors ${
                            selectedSessionIndex === idx
                              ? 'bg-[var(--alba-accent)] text-white'
                              : 'bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] border border-[var(--alba-hairline-strong)]'
                          }`}
                        >
                          Día {idx + 1}: {s.routine.title}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={savingAll}
                      onClick={() => void handleSaveFullProgram()}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-extrabold hover:opacity-90 disabled:opacity-50"
                    >
                      {savingAll
                        ? 'Guardando programa...'
                        : `Guardar programa (${generatedProgram.sessions.length} sesiones)`}
                    </button>
                  </div>
                )}
              </section>

              {generationError && (
                <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">
                  {generationError}
                </p>
              )}

              {/* Embedded Live Routine Editor for Preview & Adjustments */}
              <div className="rounded-2xl border border-[var(--alba-hairline)] overflow-hidden bg-[var(--alba-surface)]">
                <RoutineEditorModal
                  key={`${previewRoutine.id}-${selectedSessionIndex}`}
                  uid={profile.uid}
                  initialRoutine={previewRoutine}
                  isNew={true}
                  defaultLevel={level}
                  folders={folders}
                  customExercises={customExercises}
                  embedded
                  saveLabel="Guardar esta rutina"
                  onSaveCustomExercise={onSaveCustomExercise}
                  onSave={onSaveRoutine}
                  onClose={onClose}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-5 py-3.5 border-t border-[var(--alba-hairline)] bg-[var(--alba-surface)] flex items-center justify-between gap-2 shrink-0">
          {step <= TOTAL_STEPS ? (
            <>
              <button
                type="button"
                disabled={step === 1 || generating}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <ArrowLeft className="w-4 h-4" />
                Anterior
              </button>

              {step < TOTAL_STEPS ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--alba-accent)] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-[var(--alba-accent-hover)]"
                >
                  Siguiente
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerate()}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--alba-accent)] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-[var(--alba-accent-hover)] disabled:opacity-60"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Diseñando rutina...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Generar mi rutina
                    </>
                  )}
                </button>
              )}
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <button
                type="button"
                disabled={generating || savingAll}
                onClick={() => setStep(1)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-4 h-4 text-[var(--alba-accent)]" />
                Ajustar respuestas
              </button>

              <button
                type="button"
                disabled={generating || savingAll}
                onClick={() => void handleGenerate()}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-bold inline-flex items-center gap-1.5"
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 text-[var(--alba-accent)]" />
                )}
                Regenerar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
