import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ENGINE_DISCIPLINES,
  ENGINE_OBJECTIVES,
  EQUIPMENT_LABELS,
  generateAlbaIntelligenceProgram,
  getEngineDiscipline,
  getMethodologiesForDiscipline,
  getObjectiveById,
  getObjectivesForDiscipline,
  getSportById,
  LIMITATION_LABELS,
  requestTrainingProgramExplanation,
  searchSportsCatalog,
  serializeProgramToRecord,
  SKILL_MODALITY_LABELS,
  SKILLS_CATALOG,
  SPORT_FAMILIES,
  type EngineDisciplineId,
  type EquipmentCategoryId,
  type GymnasticsApparatusId,
  type InitialCapacityAssessment,
  type JointLimitationFlag,
  type PeriodizationModelId,
  type ProgramGenerationRequest,
  type SkillEvaluationStage,
  type SkillSelfEvaluation,
  type SportFamilyId,
  type ValidatedAiProposalResult,
} from '../trainingEngine';
import { requestHybridCoachPlan } from '../services/albaIntelligenceService';
import { tryGenerateOwnerPilotGymProgram } from '../trainingEngine/unifiedEngine';
import { Pilot4WeekPreviewBanner } from './routines/Pilot4WeekPreviewBanner';
import {
  type FitnessLevel,
  type LiftMuscleGroup,
  LIFT_MUSCLE_GROUPS,
  type TrainingProgramRecord,
  type UserProfile,
  type WorkoutRoutine,
} from '../types';

interface AlbaTrainingWizardModalProps {
  profile: UserProfile;
  isOwner?: boolean;
  latestWeightKg?: number;
  onClose: () => void;
  onSwitchToConversational?: () => void;
  onSaveProgram: (
    programRecord: Omit<TrainingProgramRecord, 'createdAt' | 'updatedAt'>,
    routinesToSave: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
}

const APPARATUS_OPTIONS: Array<{ id: GymnasticsApparatusId; label: string }> = [
  { id: 'suelo', label: 'Suelo' },
  { id: 'anillas', label: 'Anillas' },
  { id: 'barra_fija', label: 'Barra fija' },
  { id: 'barras_paralelas', label: 'Barras paralelas' },
  { id: 'potro', label: 'Potro / Caballo con arcos' },
];

const SKILL_STAGE_OPTIONS: Array<{ id: SkillEvaluationStage; label: string }> = [
  { id: 'not_started', label: 'Sin iniciar / Preparando base' },
  { id: 'foundation', label: 'Base técnica (Lean / Active Hang / Pared)' },
  { id: 'tuck', label: 'Tuck' },
  { id: 'adv_tuck', label: 'Advanced Tuck' },
  { id: 'straddle_half', label: 'Straddle / One Leg' },
  { id: 'full', label: 'Full / Consolidado' },
];

const PERIODIZATION_OPTIONS: Array<{ id: PeriodizationModelId; label: string; hint: string }> = [
  { id: 'undulating', label: 'Ondulante (DUP / semanal)', hint: 'Alterna fuerza e hipertrofia o tensión/volumen' },
  { id: 'linear', label: 'Lineal progresiva', hint: 'Acumula base antes de intensificar carga' },
  { id: 'block', label: 'Por bloques', hint: 'Acumulación -> Intensificación -> Realización' },
  { id: 'conjugated', label: 'Conjugada / Concurrente', hint: 'Combina cualidades complementarias en microciclo' },
  { id: 'skill_specific', label: 'Específica por habilidad', hint: 'Prioridad neural fresca + preparación tendinosa' },
];

export const AlbaTrainingWizardModal: React.FC<AlbaTrainingWizardModalProps> = ({
  profile,
  isOwner = false,
  latestWeightKg,
  onClose,
  onSwitchToConversational,
  onSaveProgram,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Step 1: Discipline & sub-track
  const [disciplineId, setDisciplineId] = useState<EngineDisciplineId>(
    profile.goal === 'strength'
      ? 'strength'
      : profile.goal === 'endurance'
      ? 'endurance'
      : profile.goal === 'fat_loss'
      ? 'conditioning'
      : 'hypertrophy'
  );
  const [subTrack, setSubTrack] = useState<string>('');
  const [apparatusFocus, setApparatusFocus] = useState<GymnasticsApparatusId[]>(['suelo', 'anillas']);

  // Step 2: Objective, secondary objectives (max 2), methodology, periodization, schedule
  const [programTitle, setProgramTitle] = useState('');
  const [objectiveId, setObjectiveId] = useState('hyp_general');
  const [secondaryObjectiveIds, setSecondaryObjectiveIds] = useState<string[]>([]);
  const [perSkillEvaluations, setPerSkillEvaluations] = useState<
    Record<string, SkillSelfEvaluation>
  >({});
  const [methodologyId, setMethodologyId] = useState('upper_lower');
  const [periodizationModel, setPeriodizationModel] = useState<PeriodizationModelId>('undulating');
  const initialProfileDaysPerWeek =
    typeof profile.weeklyTargetDays === 'number' &&
    Number.isFinite(profile.weeklyTargetDays) &&
    profile.weeklyTargetDays >= 1
      ? Math.max(1, Math.min(7, Math.round(profile.weeklyTargetDays)))
      : null;
  const [daysPerWeek, setDaysPerWeek] = useState<number | null>(initialProfileDaysPerWeek);
  const [sessionDurationMin, setSessionDurationMin] = useState<number>(60);
  const [sportId, setSportId] = useState<string>('futbol');
  const [sportQuery, setSportQuery] = useState('');
  const [sportFamilyFilter, setSportFamilyFilter] = useState<SportFamilyId | 'all'>('all');

  // Step 3: Equipment, surfaces, limitations
  const [equipment, setEquipment] = useState<EquipmentCategoryId[]>(['gym', 'barra_fija', 'paralelas', 'suelo']);
  const [limitations, setLimitations] = useState<JointLimitationFlag[]>([]);
  const [priorityMuscles, setPriorityMuscles] = useState<LiftMuscleGroup[]>([]);
  const [avoidedText, setAvoidedText] = useState('');

  // Step 4: Initial Capacity Assessment
  const [selfReportedLevel, setSelfReportedLevel] = useState<FitnessLevel>(profile.level || 'intermediate');
  const [yearsTraining, setYearsTraining] = useState<number>(profile.level === 'advanced' ? 4 : profile.level === 'intermediate' ? 2 : 0.5);
  const [bodyweightKg, setBodyweightKg] = useState<number>(latestWeightKg || 72);
  const [squat1RmKg, setSquat1RmKg] = useState<number>(0);
  const [bench1RmKg, setBench1RmKg] = useState<number>(0);
  const [deadlift1RmKg, setDeadlift1RmKg] = useState<number>(0);

  const [maxStrictPullUps, setMaxStrictPullUps] = useState<number>(8);
  const [maxStrictPushUps, setMaxStrictPushUps] = useState<number>(22);
  const [maxStrictDips, setMaxStrictDips] = useState<number>(10);
  const [hollowBodySeconds, setHollowBodySeconds] = useState<number>(35);
  const [lSitHoldSeconds, setLSitHoldSeconds] = useState<number>(12);
  const [plancheLeanSeconds, setPlancheLeanSeconds] = useState<number>(20);
  const [tuckPlancheSeconds, setTuckPlancheSeconds] = useState<number>(0);
  const [advTuckPlancheSeconds, setAdvTuckPlancheSeconds] = useState<number>(0);
  const [straddlePlancheSeconds, setStraddlePlancheSeconds] = useState<number>(0);
  const [tuckFrontLeverSeconds, setTuckFrontLeverSeconds] = useState<number>(0);
  const [advTuckFrontLeverSeconds, setAdvTuckFrontLeverSeconds] = useState<number>(0);
  const [straddleFrontLeverSeconds, setStraddleFrontLeverSeconds] = useState<number>(0);
  const [wallHandstandSeconds, setWallHandstandSeconds] = useState<number>(20);
  const [freestandingHandstandSeconds, setFreestandingHandstandSeconds] = useState<number>(0);
  const [ringSupportHoldSeconds, setRingSupportHoldSeconds] = useState<number>(20);
  const [weightedPullUpMaxAddedKg, setWeightedPullUpMaxAddedKg] = useState<number>(10);
  const [weightedDipMaxAddedKg, setWeightedDipMaxAddedKg] = useState<number>(15);
  const [wristComfortScore, setWristComfortScore] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [shoulderFlexionScore, setShoulderFlexionScore] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [pikeCompressionScore, setPikeCompressionScore] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [fatigueStatus, setFatigueStatus] = useState<'fresh' | 'normal' | 'fatigued'>('normal');

  // Step 5: AI Explanation & Saving state
  const [aiText, setAiText] = useState('');
  const [aiMetaNote, setAiMetaNote] = useState('');
  const [explainingAi, setExplainingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const selectedDiscipline = useMemo(() => getEngineDiscipline(disciplineId), [disciplineId]);

  const filteredSports = useMemo(
    () => searchSportsCatalog(sportQuery, sportFamilyFilter),
    [sportQuery, sportFamilyFilter]
  );

  const selectedSport = useMemo(
    () => (disciplineId === 'sports' || objectiveId === 'spt_sport_specific' ? getSportById(sportId) : undefined),
    [disciplineId, objectiveId, sportId]
  );

  useEffect(() => {
    const subs = selectedDiscipline.supportsSubTracks;
    const nextSub = subs && subs.length > 0 ? subs[0].id : '';
    setSubTrack(nextSub);
    setPeriodizationModel(selectedDiscipline.defaultPeriodization);
    setSessionDurationMin(selectedDiscipline.defaultSessionMinutes);
  }, [selectedDiscipline]);

  const availableObjectives = useMemo(
    () => getObjectivesForDiscipline(disciplineId, subTrack || undefined),
    [disciplineId, subTrack]
  );

  const availableMethodologies = useMemo(
    () => getMethodologiesForDiscipline(disciplineId),
    [disciplineId]
  );

  useEffect(() => {
    if (availableObjectives.length > 0 && !availableObjectives.some((o) => o.id === objectiveId)) {
      const nextPrimary = availableObjectives[0];
      setObjectiveId(nextPrimary.id);
      setSecondaryObjectiveIds((prev) => prev.filter((id) => id !== nextPrimary.id));
      setPeriodizationModel(nextPrimary.recommendedPeriodization);
    }
  }, [availableObjectives, objectiveId]);

  const secondaryObjectiveOptions = useMemo(() => {
    const combined = [
      ...availableObjectives,
      ...ENGINE_OBJECTIVES.filter(
        (o) =>
          o.id === 'cal_skill_planche' ||
          o.id === 'cal_skill_front_lever' ||
          o.id === 'cal_skill_handstand' ||
          o.id === 'cal_skill_dynamics' ||
          o.id === 'cal_bas_general_strength'
      ),
    ];
    const seen = new Set<string>();
    return combined.filter((o) => {
      if (o.id === objectiveId || seen.has(o.id)) return false;
      seen.add(o.id);
      return true;
    });
  }, [availableObjectives, objectiveId]);

  const activeSkillObjectives = useMemo(() => {
    const ids = Array.from(new Set([objectiveId, ...secondaryObjectiveIds]));
    return ids
      .map((id) => getObjectiveById(id))
      .filter((o): o is NonNullable<typeof o> => Boolean(o && o.targetSkillId));
  }, [objectiveId, secondaryObjectiveIds]);

  useEffect(() => {
    if (availableMethodologies.length > 0 && !availableMethodologies.some((m) => m.id === methodologyId)) {
      setMethodologyId(availableMethodologies[0].id);
    }
  }, [availableMethodologies, methodologyId]);

  // Keep equipment sensible defaults when switching to calisthenics/gymnastics if user never touched
  const handleSelectDiscipline = (id: EngineDisciplineId) => {
    setDisciplineId(id);
    setAiText('');
    setAiMetaNote('');
    if (id === 'calisthenics') {
      setEquipment(['barra_fija', 'paralelas', 'suelo', 'anillas', 'bandas_elasticas']);
    } else if (id === 'weighted_calisthenics') {
      setEquipment(['barra_fija', 'paralelas', 'cinturon_lastre', 'gym']);
    } else if (id === 'gymnastics') {
      setEquipment(['suelo', 'anillas', 'barra_fija', 'barras_paralelas', 'bandas_elasticas']);
    } else if (id === 'hypertrophy' || id === 'strength') {
      setEquipment(['gym', 'barra_fija', 'paralelas', 'suelo']);
    } else if (id === 'sports') {
      setEquipment(['gym', 'suelo', 'bodyweight', 'bandas_elasticas']);
      const sp = getSportById(sportId || 'futbol');
      if (sp) {
        setDaysPerWeek(sp.plantillaMicrociclo.recommendedDays);
        setSessionDurationMin(sp.plantillaMicrociclo.sessionMinutes);
      }
    }
  };

  const toggleEquipment = (id: EquipmentCategoryId) => {
    setEquipment((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id]
    );
  };

  const toggleLimitation = (id: JointLimitationFlag) => {
    setLimitations((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const togglePriorityMuscle = (m: LiftMuscleGroup) => {
    setPriorityMuscles((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : prev.length < 3 ? [...prev, m] : prev
    );
  };

  const toggleSecondaryObjective = (secId: string) => {
    if (secId === objectiveId) return;
    setSecondaryObjectiveIds((prev) => {
      if (prev.includes(secId)) return prev.filter((id) => id !== secId);
      if (prev.length >= 2) return [prev[1], secId];
      return [...prev, secId];
    });
  };

  const updateSkillEval = (
    objId: string,
    skillId: string,
    patch: Partial<SkillSelfEvaluation>
  ) => {
    setPerSkillEvaluations((prev) => {
      const current = prev[objId] || {
        objectiveId: objId,
        skillId,
        level: 'foundation' as SkillEvaluationStage,
      };
      return {
        ...prev,
        [objId]: {
          ...current,
          objectiveId: objId,
          skillId,
          ...patch,
        },
      };
    });
  };

  const toggleApparatus = (a: GymnasticsApparatusId) => {
    setApparatusFocus((prev) =>
      prev.includes(a) ? (prev.length > 1 ? prev.filter((x) => x !== a) : prev) : [...prev, a]
    );
  };

  const assessment: InitialCapacityAssessment = useMemo(
    () => ({
      selfReportedLevel,
      yearsTraining,
      bodyweightKg,
      ...(squat1RmKg > 0 ? { squat1RmKg } : {}),
      ...(bench1RmKg > 0 ? { bench1RmKg } : {}),
      ...(deadlift1RmKg > 0 ? { deadlift1RmKg } : {}),
      maxStrictPullUps,
      maxStrictPushUps,
      maxStrictDips,
      lSitHoldSeconds,
      hollowBodySeconds,
      plancheLeanSeconds,
      tuckPlancheSeconds,
      advTuckPlancheSeconds,
      straddlePlancheSeconds,
      tuckFrontLeverSeconds,
      advTuckFrontLeverSeconds,
      straddleFrontLeverSeconds,
      wallHandstandSeconds,
      freestandingHandstandSeconds,
      ringSupportHoldSeconds,
      weightedPullUpMaxAddedKg,
      weightedDipMaxAddedKg,
      wristComfortScore,
      shoulderFlexionScore,
      pikeCompressionScore,
      limitations,
      priorityMuscles,
      avoidedExerciseNames: avoidedText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      fatigueStatus,
      ...(Object.keys(perSkillEvaluations).length > 0 ? { perSkillEvaluations } : {}),
    }),
    [
      selfReportedLevel,
      yearsTraining,
      bodyweightKg,
      squat1RmKg,
      bench1RmKg,
      deadlift1RmKg,
      maxStrictPullUps,
      maxStrictPushUps,
      maxStrictDips,
      lSitHoldSeconds,
      hollowBodySeconds,
      plancheLeanSeconds,
      tuckPlancheSeconds,
      advTuckPlancheSeconds,
      straddlePlancheSeconds,
      tuckFrontLeverSeconds,
      advTuckFrontLeverSeconds,
      straddleFrontLeverSeconds,
      wallHandstandSeconds,
      freestandingHandstandSeconds,
      ringSupportHoldSeconds,
      weightedPullUpMaxAddedKg,
      weightedDipMaxAddedKg,
      wristComfortScore,
      shoulderFlexionScore,
      pikeCompressionScore,
      limitations,
      priorityMuscles,
      avoidedText,
      fatigueStatus,
      perSkillEvaluations,
    ]
  );

  const requestPayload: ProgramGenerationRequest = useMemo(
    () => ({
      userId: profile.uid,
      programTitle: programTitle.trim() || undefined,
      disciplineId,
      subTrack: subTrack || undefined,
      objectiveId,
      ...(secondaryObjectiveIds.length > 0 ? { secondaryObjectiveIds } : {}),
      ...((disciplineId === 'sports' || objectiveId === 'spt_sport_specific') && sportId
        ? { sportId }
        : {}),
      ...(objectiveId === 'hyp_specialization' && priorityMuscles.length === 1
        ? { targetMuscleFocus: priorityMuscles[0] }
        : {}),
      methodologyId,
      periodizationModel,
      daysPerWeek: daysPerWeek ?? 1,
      sessionDurationMin,
      equipment,
      ...(disciplineId === 'gymnastics' ? { apparatusFocus } : {}),
      assessment,
    }),
    [
      profile.uid,
      programTitle,
      disciplineId,
      subTrack,
      objectiveId,
      secondaryObjectiveIds,
      sportId,
      priorityMuscles,
      methodologyId,
      periodizationModel,
      daysPerWeek,
      sessionDurationMin,
      equipment,
      apparatusFocus,
      assessment,
    ]
  );

  const [aiOptimizedProposal, setAiOptimizedProposal] = useState<ValidatedAiProposalResult | null>(
    null
  );

  const pilotResult = useMemo(
    () => tryGenerateOwnerPilotGymProgram(requestPayload, isOwner),
    [requestPayload, isOwner]
  );

  const deterministicProgram = useMemo(
    () => (pilotResult ? pilotResult.program : generateAlbaIntelligenceProgram(requestPayload)),
    [pilotResult, requestPayload]
  );

  const generatedProgram = aiOptimizedProposal?.program || deterministicProgram;

  const handleRequestAiExplanation = async () => {
    if (explainingAi || daysPerWeek === null) return;
    setExplainingAi(true);
    try {
      const hybridRes = await requestHybridCoachPlan({
        userId: profile.uid,
        goalText: `Diseñar programa de ${getEngineDiscipline(disciplineId).label} (${objectiveId}) con metodología ${methodologyId}, ${daysPerWeek} días/semana (${sessionDurationMin} min).`,
        conversationHistory: [],
        knownContext: {
          displayName: profile.displayName,
          goalLabel: objectiveId,
          level: profile.level,
          weeklyTargetDays: daysPerWeek,
          bodyweightKg: typeof assessment.bodyweightKg === 'number' ? assessment.bodyweightKg : null,
          recentLiftsSummary: [],
          activeProgramsSummary: [],
          coachMemory: null,
          equipmentOverride: equipment,
          apparatusFocus: disciplineId === 'gymnastics' ? apparatusFocus : undefined,
          assessmentOverride: assessment,
        },
      });
      if (
        hybridRes.status === 'ready' &&
        hybridRes.validatedProposal &&
        !hybridRes.validatedProposal.program.blocked
      ) {
        setAiOptimizedProposal(hybridRes.validatedProposal);
        setAiText(hybridRes.assistantMessage);
        setAiMetaNote(
          `${hybridRes.honestNotice} (${hybridRes.modelUsed})`
        );
      } else {
        const res = await requestTrainingProgramExplanation(deterministicProgram);
        setAiText(res.explanation);
        setAiMetaNote(res.honestStatusNote);
      }
    } catch {
      const res = await requestTrainingProgramExplanation(deterministicProgram);
      setAiText(res.explanation);
      setAiMetaNote(res.honestStatusNote);
    } finally {
      setExplainingAi(false);
    }
  };

  const handleSave = async () => {
    if (saving || generatedProgram.blocked || generatedProgram.sessions.length === 0) return;
    setSaveError('');
    setSaving(true);
    try {
      const record = serializeProgramToRecord(
        profile.uid,
        requestPayload,
        generatedProgram,
        aiText || undefined
      );
      const routinesToSave = generatedProgram.sessions.map((s) => s.routine);
      await onSaveProgram(record, routinesToSave);
      onClose();
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar el programa en Firestore. Verifica tu conexión.'
      );
    } finally {
      setSaving(false);
    }
  };

  const showStrength1Rm = disciplineId === 'hypertrophy' || disciplineId === 'strength';
  const showCalisthenicsBasics =
    disciplineId === 'calisthenics' ||
    disciplineId === 'weighted_calisthenics' ||
    disciplineId === 'gymnastics' ||
    activeSkillObjectives.length > 0;
  const showWeightedLoads = disciplineId === 'weighted_calisthenics';
  const showSkillIsometrics =
    (disciplineId === 'calisthenics' && subTrack === 'skills') ||
    disciplineId === 'gymnastics' ||
    activeSkillObjectives.length > 0;
  const showMobilityScores = disciplineId === 'mobility' || showSkillIsometrics;
  const showWristComfort = showCalisthenicsBasics || showSkillIsometrics;

  const handleFieldFocus = (e: React.FocusEvent<HTMLElement>) => {
    e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Alba Intelligence Training Engine"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 md:backdrop-blur-sm p-0 md:p-4"
    >
      <div className="w-full max-w-3xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3 md:hidden" />

        {/* Modal Header */}
        <div className="px-5 sm:px-6 pt-4 pb-3 border-b border-[var(--alba-hairline)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--alba-ink-muted)]">
              Alba Intelligence Training · Paso {step} de 5
            </p>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[var(--alba-ink)] truncate">
              {step === 1 && '01. Disciplina deportiva'}
              {step === 2 && '02. Objetivo, metodología y microciclo'}
              {step === 3 && '03. Equipamiento, superficies y limitaciones'}
              {step === 4 && '04. Evaluación de capacidad real'}
              {step === 5 && '05. Plan periodizado y sesiones diferenciadas'}
            </h2>
            {onSwitchToConversational && (
              <button
                type="button"
                onClick={onSwitchToConversational}
                className="mt-1 text-xs font-semibold text-[#F04E23] hover:underline"
              >
                ¿Prefieres diseñarlo conversando con Alba?
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar planificador"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-[var(--alba-surface-subtle)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Navigation Segmented Strip */}
        <div className="px-5 sm:px-6 py-2.5 bg-[var(--alba-surface-subtle)] border-b border-[var(--alba-hairline)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              [1, 'Disciplina'],
              [2, 'Objetivo'],
              [3, 'Entorno'],
              [4, 'Capacidad'],
              [5, 'Programa'],
            ] as const
          ).map(([idx, label]) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                step === idx
                  ? 'bg-[var(--alba-ink)] text-[var(--alba-surface)]'
                  : 'text-[var(--alba-ink-muted)] hover:text-[#111315] dark:hover:text-white'
              }`}
            >
              {idx}. {label}
            </button>
          ))}
        </div>

        {/* Scrollable Step Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 pb-24 sm:pb-6 space-y-5">
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ENGINE_DISCIPLINES.map((disc) => {
                  const active = disc.id === disciplineId;
                  return (
                    <button
                      key={disc.id}
                      type="button"
                      onClick={() => handleSelectDiscipline(disc.id)}
                      className={`text-left p-4 rounded-2xl border transition-colors min-h-[84px] ${
                        active
                          ? 'border-[#F04E23] bg-[#F04E23]/[0.07]'
                          : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 hover:border-[var(--alba-hairline-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[var(--alba-ink)]">
                          {disc.label}
                        </span>
                        {active && <CheckCircle2 className="w-4 h-4 text-[#F04E23] shrink-0" />}
                      </div>
                      <p className="mt-1 text-xs text-[var(--alba-ink-muted)] leading-relaxed">
                        {disc.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>

              {selectedDiscipline.supportsSubTracks && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--alba-hairline)]">
                  <p className="text-xs font-semibold text-[var(--alba-ink)]">
                    Especialidad dentro de {selectedDiscipline.label}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedDiscipline.supportsSubTracks.map((st) => {
                      const active = subTrack === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setSubTrack(st.id)}
                          className={`text-left p-3.5 rounded-xl border min-h-[60px] transition-colors ${
                            active
                              ? 'border-[#F04E23] bg-[#F04E23]/10'
                              : 'border-[var(--alba-hairline)]'
                          }`}
                        >
                          <p className="text-xs font-bold text-[var(--alba-ink)]">{st.label}</p>
                          <p className="text-xs text-[var(--alba-ink-muted)] mt-0.5">
                            {st.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {disciplineId === 'gymnastics' && (
                <div className="space-y-2 pt-2 border-t border-[var(--alba-hairline)]">
                  <p className="text-xs font-semibold text-[var(--alba-ink)]">
                    Aparatos priorizados
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {APPARATUS_OPTIONS.map((app) => {
                      const active = apparatusFocus.includes(app.id);
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => toggleApparatus(app.id)}
                          className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#F04E23] bg-[#F04E23] text-white'
                              : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                          }`}
                        >
                          {app.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {disciplineId === 'sports' && (
                <div className="rounded-2xl border border-[#F04E23]/30 bg-[var(--alba-surface-subtle)]/70 p-4 space-y-3">
                  <div>
                    <p className="text-xs font-extrabold text-[var(--alba-ink)]">
                      Deporte objetivo (36 olímpicos LA28 + 14 familias)
                    </p>
                    <p className="text-xs text-[var(--alba-ink-muted)]">
                      El motor adapta ejercicios a capacidades dominantes y prevención de lesiones frecuentes.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="search"
                      aria-label="Buscar deporte objetivo"
                      value={sportQuery}
                      onChange={(e) => setSportQuery(e.target.value)}
                      placeholder="Buscar deporte (ej. fútbol, voleibol, maratón...)"
                      className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs"
                    />
                    <select
                      aria-label="Filtrar familia deportiva"
                      value={sportFamilyFilter}
                      onChange={(e) =>
                        setSportFamilyFilter(e.target.value as SportFamilyId | 'all')
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
                    >
                      <option value="all">Todas las familias (54 deportes)</option>
                      {SPORT_FAMILIES.map((fam) => (
                        <option key={fam.id} value={fam.id}>
                          {fam.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
                    {filteredSports.map((sp) => {
                      const active = sportId === sp.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            setSportId(sp.id);
                            setDaysPerWeek(sp.plantillaMicrociclo.recommendedDays);
                            setSessionDurationMin(sp.plantillaMicrociclo.sessionMinutes);
                          }}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-[#F04E23] bg-[#F04E23]/12'
                              : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[var(--alba-ink)]">
                              {sp.nombre}
                            </span>
                            {sp.isOlympicLA28 && (
                              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-[#F04E23]/15 text-[#F04E23]">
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
                  {selectedSport && (
                    <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-3 text-xs space-y-1">
                      <p className="font-bold text-[var(--alba-ink)]">
                        {selectedSport.nombre} · {selectedSport.familia}
                      </p>
                      <p className="text-[var(--alba-ink-secondary)]">
                        <strong>Capacidades:</strong> {selectedSport.capacidadesDominantes.join(', ')}
                      </p>
                      <p className="text-[var(--alba-ink-secondary)]">
                        <strong>Prevención:</strong> {selectedSport.lesionesFrecuentes.join(', ')}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1.5">
                  Nombre personalizado del programa (opcional)
                </label>
                <input
                  type="text"
                  maxLength={90}
                  value={programTitle}
                  onFocus={handleFieldFocus}
                  onChange={(e) => setProgramTitle(e.target.value)}
                  placeholder={`Ej. Bloque ${selectedDiscipline.label}`}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                  Objetivo principal dentro de {selectedDiscipline.label}
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {availableObjectives.map((obj) => {
                    const active = objectiveId === obj.id;
                    return (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => {
                          setObjectiveId(obj.id);
                          setSecondaryObjectiveIds((prev) => prev.filter((id) => id !== obj.id));
                          setPeriodizationModel(obj.recommendedPeriodization);
                        }}
                        className={`text-left p-3.5 rounded-xl border min-h-[54px] transition-colors ${
                          active
                            ? 'border-[#F04E23] bg-[#F04E23]/[0.08]'
                            : 'border-[var(--alba-hairline)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold text-[var(--alba-ink)]">
                            {obj.label}
                          </span>
                          <span className="text-xs font-mono-num text-zinc-500 shrink-0">
                            {obj.recommendedDaysRange[0]}–{obj.recommendedDaysRange[1]}d/sem
                          </span>
                        </div>
                        <p className="text-xs text-[var(--alba-ink-muted)] mt-0.5">
                          {obj.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--alba-hairline)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                    Objetivos secundarios opcionales (máx. 2 · reparto automático de volumen)
                  </p>
                  <span className="font-mono-num text-xs font-bold text-[#F04E23]">
                    {secondaryObjectiveIds.length === 0
                      ? '100% principal'
                      : secondaryObjectiveIds.length === 1
                      ? '60% principal · 40% secundario'
                      : '50% principal · 25% · 25%'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {secondaryObjectiveOptions.map((secObj) => {
                    const active = secondaryObjectiveIds.includes(secObj.id);
                    return (
                      <button
                        key={secObj.id}
                        type="button"
                        onClick={() => toggleSecondaryObjective(secObj.id)}
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#F04E23] bg-[#F04E23] text-white'
                            : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                        }`}
                      >
                        {secObj.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--alba-hairline)]">
                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1.5">
                    Metodología / Split semanal
                  </label>
                  <select
                    value={methodologyId}
                    onChange={(e) => setMethodologyId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm"
                  >
                    {availableMethodologies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} ({m.minDays}–{m.maxDays}d)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1.5">
                    Modelo de periodización
                  </label>
                  <select
                    value={periodizationModel}
                    onChange={(e) => setPeriodizationModel(e.target.value as PeriodizationModelId)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm"
                  >
                    {PERIODIZATION_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1.5">
                    Días por semana ({daysPerWeek !== null ? `${daysPerWeek}` : 'sin definir'})
                  </label>
                  <div className="grid grid-cols-7 gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDaysPerWeek(d)}
                        className={`min-h-[40px] rounded-xl font-mono-num text-xs font-bold border transition-colors ${
                          daysPerWeek === d
                            ? 'bg-[#F04E23] text-white border-[#F04E23]'
                            : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] border-[var(--alba-hairline)] hover:border-[var(--alba-hairline-strong)]'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  {daysPerWeek === null && (
                    <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                      Selecciona cuántos días entrenarás por semana para continuar.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1.5">
                    Duración disponible por sesión ({sessionDurationMin} min)
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={120}
                    step={5}
                    value={sessionDurationMin}
                    onChange={(e) => setSessionDurationMin(Number(e.target.value))}
                    className="w-full accent-[#F04E23]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                  Equipamiento, implementos y superficies disponibles
                </p>
                <div className="flex flex-wrap gap-2">
                  {(Object.entries(EQUIPMENT_LABELS) as [EquipmentCategoryId, string][]).map(
                    ([eqId, eqLabel]) => {
                      const active = equipment.includes(eqId);
                      return (
                        <button
                          key={eqId}
                          type="button"
                          onClick={() => toggleEquipment(eqId)}
                          className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#F04E23] bg-[#F04E23] text-white'
                              : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                          }`}
                        >
                          {eqLabel}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--alba-hairline)]">
                <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                  Limitaciones articulares o molestias actuales (excluye movimientos de alto estrés directo)
                </p>
                <div className="flex flex-wrap gap-2">
                  {(Object.entries(LIMITATION_LABELS) as [JointLimitationFlag, string][]).map(
                    ([limId, limLabel]) => {
                      const active = limitations.includes(limId);
                      return (
                        <button
                          key={limId}
                          type="button"
                          onClick={() => toggleLimitation(limId)}
                          className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                          }`}
                        >
                          {limLabel}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {(disciplineId === 'hypertrophy' || disciplineId === 'strength') && (
                <div className="space-y-2 pt-2 border-t border-[var(--alba-hairline)]">
                  <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                    Grupos musculares prioritarios (máx. 3)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {LIFT_MUSCLE_GROUPS.map((mg) => {
                      const active = priorityMuscles.includes(mg);
                      return (
                        <button
                          key={mg}
                          type="button"
                          onClick={() => togglePriorityMuscle(mg)}
                          className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[var(--alba-ink)] bg-[var(--alba-ink)] text-[var(--alba-surface)]'
                              : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                          }`}
                        >
                          {mg}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1.5">
                  Ejercicios que prefieres evitar (separados por coma)
                </label>
                <input
                  type="text"
                  value={avoidedText}
                  onFocus={handleFieldFocus}
                  onChange={(e) => setAvoidedText(e.target.value)}
                  placeholder="Ej. Sentadilla trasera, Fondos profundos"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-xs sm:text-sm"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <p className="text-xs text-[var(--alba-ink-muted)]">
                El motor no asigna un nivel solo por años entrenando: contrasta tus marcas reales y tolerancia articular antes de dosificar cargas o habilidades.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nivel percibido</label>
                  <select
                    value={selfReportedLevel}
                    onFocus={handleFieldFocus}
                    onChange={(e) => setSelfReportedLevel(e.target.value as FitnessLevel)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                  >
                    <option value="beginner">Principiante</option>
                    <option value="intermediate">Intermedio</option>
                    <option value="advanced">Avanzado</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Peso corporal (kg)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={35}
                    max={220}
                    value={bodyweightKg}
                    onFocus={handleFieldFocus}
                    onChange={(e) => setBodyweightKg(Math.max(35, Number(e.target.value) || 70))}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Estado de fatiga actual</label>
                  <select
                    value={fatigueStatus}
                    onFocus={handleFieldFocus}
                    onChange={(e) =>
                      setFatigueStatus(e.target.value as 'fresh' | 'normal' | 'fatigued')
                    }
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                  >
                    <option value="fresh">Fresco / alta disponibilidad</option>
                    <option value="normal">Normal</option>
                    <option value="fatigued">Fatigado (iniciar con descarga)</option>
                  </select>
                </div>
              </div>

              {showStrength1Rm && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--alba-hairline)]">
                  <div>
                    <label className="block text-xs font-semibold mb-1">1RM Sentadilla (kg, opc.)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={400}
                      value={squat1RmKg}
                      onFocus={handleFieldFocus}
                      onChange={(e) => setSquat1RmKg(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">1RM Banca (kg, opc.)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={300}
                      value={bench1RmKg}
                      onFocus={handleFieldFocus}
                      onChange={(e) => setBench1RmKg(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">1RM Peso Muerto (kg, opc.)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={450}
                      value={deadlift1RmKg}
                      onFocus={handleFieldFocus}
                      onChange={(e) => setDeadlift1RmKg(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                </div>
              )}

              {showCalisthenicsBasics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--alba-hairline)]">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Dominadas estrictas</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={60}
                      value={maxStrictPullUps}
                      onFocus={handleFieldFocus}
                      onChange={(e) => setMaxStrictPullUps(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  {!showWeightedLoads && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">Flexiones estrictas</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={150}
                        value={maxStrictPushUps}
                        onFocus={handleFieldFocus}
                        onChange={(e) => setMaxStrictPushUps(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold mb-1">Fondos paralelas</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={80}
                      value={maxStrictDips}
                      onFocus={handleFieldFocus}
                      onChange={(e) => setMaxStrictDips(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  {!showWeightedLoads && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">Hollow body (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={180}
                        value={hollowBodySeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => setHollowBodySeconds(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                  )}
                </div>
              )}

              {showWeightedLoads && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--alba-hairline)]">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Lastre máx. dominada (+kg)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={120}
                      value={weightedPullUpMaxAddedKg}
                      onFocus={handleFieldFocus}
                      onChange={(e) =>
                        setWeightedPullUpMaxAddedKg(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Lastre máx. fondo (+kg)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={150}
                      value={weightedDipMaxAddedKg}
                      onFocus={handleFieldFocus}
                      onChange={(e) =>
                        setWeightedDipMaxAddedKg(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    />
                  </div>
                </div>
              )}

              {activeSkillObjectives.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[var(--alba-hairline)]">
                  <div>
                    <p className="text-xs font-bold text-[var(--alba-ink)]">
                      Pre-evaluación individual de cada habilidad (nivel actual y molestias)
                    </p>
                    <p className="text-xs text-[var(--alba-ink-muted)]">
                      Cada habilidad se evalúa por separado para asignar isométricos, negativas, dinámicos y fuerza accesoria sin rellenos.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {activeSkillObjectives.map((obj) => {
                      const skillDef = SKILLS_CATALOG.find((s) => s.id === obj.targetSkillId);
                      const evalItem = perSkillEvaluations[obj.id] || {
                        objectiveId: obj.id,
                        skillId: obj.targetSkillId,
                        level: 'foundation' as SkillEvaluationStage,
                      };
                      return (
                        <div
                          key={obj.id}
                          className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[var(--alba-ink)]">
                              {obj.shortLabel}
                            </span>
                            {skillDef && (
                              <span className="text-xs text-[var(--alba-ink-muted)]">
                                {skillDef.progressionSteps.length} progresiones · isométricos, negativas, dinámicos y accesorios
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-xs font-semibold mb-1">
                                Fase actual en {obj.shortLabel}
                              </label>
                              <select
                                aria-label={`Nivel actual en ${obj.shortLabel}`}
                                value={evalItem.level}
                                onFocus={handleFieldFocus}
                                onChange={(e) =>
                                  updateSkillEval(obj.id, obj.targetSkillId || '', {
                                    level: e.target.value as SkillEvaluationStage,
                                  })
                                }
                                className="w-full min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-semibold"
                              >
                                {SKILL_STAGE_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold mb-1">
                                Aguante limpio (s)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={120}
                                aria-label={`Segundos actuales en ${obj.shortLabel}`}
                                value={evalItem.holdSeconds ?? 0}
                                onFocus={handleFieldFocus}
                                onChange={(e) =>
                                  updateSkillEval(obj.id, obj.targetSkillId || '', {
                                    holdSeconds: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-mono-num"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold mb-1">
                                Dolor en esta habilidad
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSkillEval(obj.id, obj.targetSkillId || '', {
                                    hasPain: !evalItem.hasPain,
                                  })
                                }
                                className={`w-full min-h-[40px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                                  evalItem.hasPain
                                    ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                    : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                                }`}
                              >
                                {evalItem.hasPain ? 'Con molestia (proteger)' : 'Sin dolor'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {showSkillIsometrics && (
                <div className="space-y-3 pt-2 border-t border-[var(--alba-hairline)]">
                  <p className="text-xs font-semibold text-[var(--alba-ink)]">
                    Prerrequisitos isométricos y control técnico
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Planche Lean (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        value={plancheLeanSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => setPlancheLeanSeconds(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Tuck Planche (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        value={tuckPlancheSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => setTuckPlancheSeconds(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Adv/Straddle Planche (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        value={advTuckPlancheSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setAdvTuckPlancheSeconds(v);
                          setStraddlePlancheSeconds(v >= 10 ? Math.floor(v * 0.6) : 0);
                        }}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Tuck Front Lever (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        value={tuckFrontLeverSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => setTuckFrontLeverSeconds(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Adv/Straddle FL (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        value={advTuckFrontLeverSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setAdvTuckFrontLeverSeconds(v);
                          setStraddleFrontLeverSeconds(v >= 10 ? Math.floor(v * 0.5) : 0);
                        }}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">L-Sit (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        value={lSitHoldSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => setLSitHoldSeconds(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Pino pared (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={180}
                        value={wallHandstandSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) => setWallHandstandSeconds(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Pino libre (s)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        value={freestandingHandstandSeconds}
                        onFocus={handleFieldFocus}
                        onChange={(e) =>
                          setFreestandingHandstandSeconds(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    {disciplineId === 'gymnastics' && (
                      <div>
                        <label className="block text-xs font-semibold mb-1">Soporte anillas (s)</label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={180}
                          value={ringSupportHoldSeconds}
                          onFocus={handleFieldFocus}
                          onChange={(e) => setRingSupportHoldSeconds(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--alba-hairline)]">
                <div>
                  <label className="block text-xs font-semibold mb-1">Años de práctica</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={40}
                    step={0.5}
                    value={yearsTraining}
                    onFocus={handleFieldFocus}
                    onChange={(e) => setYearsTraining(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                  />
                </div>
                {showWristComfort && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">Confort muñeca (1–5)</label>
                    <select
                      value={wristComfortScore}
                      onFocus={handleFieldFocus}
                      onChange={(e) => setWristComfortScore(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                    >
                      <option value={1}>1 - Molestia aguda</option>
                      <option value={2}>2 - Sensible</option>
                      <option value={3}>3 - Moderada</option>
                      <option value={4}>4 - Buena</option>
                      <option value={5}>5 - Sólida</option>
                    </select>
                  </div>
                )}
                {showMobilityScores && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Flexión hombro (1–5)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={5}
                        value={shoulderFlexionScore}
                        onFocus={handleFieldFocus}
                        onChange={(e) =>
                          setShoulderFlexionScore(
                            Math.max(1, Math.min(5, Number(e.target.value) || 3)) as 1 | 2 | 3 | 4 | 5
                          )
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Compresión pica (1–5)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={5}
                        value={pikeCompressionScore}
                        onFocus={handleFieldFocus}
                        onChange={(e) =>
                          setPikeCompressionScore(
                            Math.max(1, Math.min(5, Number(e.target.value) || 3)) as 1 | 2 | 3 | 4 | 5
                          )
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              {/* Validation & Prerequisite Gate Summary */}
              {generatedProgram.validationIssues.length > 0 && (
                <div className="space-y-2">
                  {generatedProgram.validationIssues.map((issue) => (
                    <div
                      key={issue.code}
                      className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                        issue.severity === 'error'
                          ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      <p className="font-bold flex items-center gap-1.5">
                        {issue.severity === 'error' ? (
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                        )}
                        {issue.title}
                      </p>
                      <p>{issue.message}</p>
                      <p className="font-semibold">Solución: {issue.suggestedResolution}</p>
                    </div>
                  ))}
                </div>
              )}

              {generatedProgram.sportDefinition && (
                <div className="p-3.5 rounded-2xl border border-[#F04E23]/30 bg-[#F04E23]/[0.06] text-xs space-y-1">
                  <p className="font-bold text-[var(--alba-ink)]">
                    Deporte seleccionado: {generatedProgram.sportDefinition.nombre} · {generatedProgram.sportDefinition.familia}
                  </p>
                </div>
              )}

              {(generatedProgram.highRiskExercisesPresent ||
                generatedProgram.validationIssues.some(
                  (v) => v.code === 'HIGH_RISK_SUPERVISION_REQUIRED'
                )) && (
                <div
                  role="note"
                  className="p-3.5 rounded-2xl border border-red-500/40 bg-red-500/10 text-xs text-red-800 dark:text-red-200 space-y-1"
                >
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Ejercicios de riesgo: nivel mínimo y supervisión recomendada
                  </p>
                  <p>
                    Algunos movimientos olímpicos, gimnásticos avanzados o pliométricos intensos requieren base previa y aprendizaje con un entrenador cualificado.
                  </p>
                </div>
              )}

              {pilotResult && !aiOptimizedProposal && (
                <Pilot4WeekPreviewBanner block={pilotResult.block} />
              )}

              {/* Evaluated Capacity + Skill Prerequisite Result */}
              <div className="p-4 rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 space-y-2">
                <p className="text-xs text-[var(--alba-ink-muted)]">
                  Evaluación objetiva · Nivel asignado:{' '}
                  <strong className="text-[var(--alba-ink)] uppercase">
                    {generatedProgram.capacityEvaluation.evaluatedLevel}
                  </strong>{' '}
                  {generatedProgram.capacityEvaluation.downgradedFromSelfReport &&
                    '· Ajustado por métricas reales'}
                </p>
                <p className="text-xs text-[var(--alba-ink-secondary)]">
                  {generatedProgram.capacityEvaluation.reasons.join(' ')}
                </p>
                {generatedProgram.objectiveAllocations &&
                  generatedProgram.objectiveAllocations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--alba-hairline)] text-xs space-y-1">
                      <p className="font-bold text-[var(--alba-ink)]">
                        Reparto de volumen entre objetivos
                      </p>
                      <p className="font-mono-num font-semibold text-[#F04E23]">
                        {generatedProgram.objectiveAllocations
                          .map((a) => `${a.shortLabel} (${a.sharePct}%)`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                {generatedProgram.skillEvaluations &&
                  generatedProgram.skillEvaluations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-2 text-xs">
                      <p className="font-bold text-[var(--alba-ink)]">
                        Evaluación por habilidad y criterios para avanzar
                      </p>
                      {generatedProgram.skillEvaluations.map((ev) => (
                        <div
                          key={ev.objectiveId}
                          className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)]/70 p-3 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[var(--alba-ink)]">
                              {ev.shortLabel} · {ev.assignedStepName || ev.evaluatedStageLabel}
                            </span>
                            <span className="text-xs font-medium text-[#F04E23]">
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
                              Criterio para avanzar: {ev.advancementCriteria.join(' ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                {generatedProgram.prerequisiteCheck.missingPrerequisites.length > 0 && (
                  <div className="pt-2 border-t border-[var(--alba-hairline)] text-xs space-y-1">
                    <p className="font-bold text-[#F04E23]">
                      {generatedProgram.prerequisiteCheck.assignedPhaseLabel}
                    </p>
                    <p className="text-[var(--alba-ink-muted)]">
                      Prerrequisitos pendientes: {generatedProgram.prerequisiteCheck.missingPrerequisites.join(' · ')}
                    </p>
                  </div>
                )}
              </div>

              {generatedProgram.coverageGaps && generatedProgram.coverageGaps.length > 0 && (
                <div
                  role="status"
                  className="p-3.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200 space-y-1"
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

              {/* Periodization 9 Fields Compact Summary */}
              <div className="p-4 rounded-2xl border border-[var(--alba-hairline)] space-y-2 text-xs">
                <p className="font-display text-sm font-bold text-[var(--alba-ink)]">
                  Periodización · {generatedProgram.periodization.modelLabel}
                </p>
                <p className="text-[var(--alba-ink-muted)]">
                  {generatedProgram.periodization.macrocycleLabel} ·{' '}
                  {generatedProgram.periodization.durationWeeks} semanas ·{' '}
                  {generatedProgram.periodization.microcycleStructure}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <span className="font-semibold text-zinc-500">Objetivo del bloque:</span>{' '}
                    <span className="text-[#111315] dark:text-zinc-200">
                      {generatedProgram.periodization.blockGoal}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-zinc-500">Distribución de intensidad:</span>{' '}
                    <span className="text-[#111315] dark:text-zinc-200">
                      {generatedProgram.periodization.intensityDistribution}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-zinc-500">Progresión planificada:</span>{' '}
                    <span className="text-[#111315] dark:text-zinc-200">
                      {generatedProgram.periodization.plannedProgression}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-zinc-500">Criterio de descarga:</span>{' '}
                    <span className="text-[#111315] dark:text-zinc-200">
                      {generatedProgram.periodization.deloadCriteria}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sessions Preview */}
              {!generatedProgram.blocked && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                    Sesiones semanales diferenciadas ({generatedProgram.sessions.length})
                  </p>
                  <div className="space-y-2.5">
                    {generatedProgram.sessions.map((s) => (
                      <div
                        key={s.routine.id}
                        className="p-3.5 rounded-2xl border border-[var(--alba-hairline)] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-[var(--alba-ink)]">
                            {s.routine.title}
                          </h4>
                          <span className="text-xs font-mono-num text-zinc-500">
                            {s.routine.scheduledDays.join(', ').toUpperCase()} · {s.routine.estimatedMinutes} min · Fatiga {s.fatigueCategory}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--alba-ink-muted)]">{s.sessionPurpose}</p>
                        <ul className="pt-1 divide-y divide-[var(--alba-hairline)]">
                          {s.routine.exercises.map((ex) => (
                            <li key={ex.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <span className="block font-medium text-[#111315] dark:text-zinc-200">
                                  {ex.name}
                                </span>
                                {ex.targetCapability && (
                                  <span className="block text-xs font-medium text-[#F04E23]">
                                    Sirve para: {ex.targetCapability}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono-num text-zinc-500 shrink-0">
                                {ex.sets}×{ex.reps}
                                {ex.weightKg > 0 ? ` · ${ex.weightKg}kg` : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Explanation Drawer */}
              <div className="p-4 rounded-2xl border border-[var(--alba-hairline)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--alba-ink)]">
                    <BookOpen className="w-4 h-4 text-[#F04E23]" />
                    {aiOptimizedProposal
                      ? 'Plan revisado por Gemini + Motor Alba'
                      : 'Explicación científica y optimización con Gemini'}
                  </div>
                  <div className="flex items-center gap-2">
                    {aiOptimizedProposal && (
                      <button
                        type="button"
                        onClick={() => {
                          setAiOptimizedProposal(null);
                          setAiMetaNote('Restaurada la selección determinística base.');
                        }}
                        className="min-h-[38px] px-2.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink-secondary)]"
                      >
                        Usar base local
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={explainingAi || deterministicProgram.blocked}
                      onClick={() => void handleRequestAiExplanation()}
                      className="min-h-[38px] px-3 rounded-xl border border-[#F04E23]/40 text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5 hover:bg-[#F04E23]/10 disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {explainingAi ? 'Optimizando con Gemini...' : 'Optimizar y fundamentar con IA'}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[var(--alba-ink-secondary)] whitespace-pre-line leading-relaxed">
                  {aiText || generatedProgram.deterministicExplanation}
                </p>
                {aiMetaNote && (
                  <p className="text-xs text-[var(--alba-ink-muted)]">{aiMetaNote}</p>
                )}
                <div
                  role="note"
                  className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 p-3 text-xs text-[var(--alba-ink-secondary)] leading-relaxed"
                >
                  <strong className="text-[var(--alba-ink)]">Aviso de salud: </strong>
                  {generatedProgram.safetyDisclaimer}
                </div>
              </div>

              {saveError && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {saveError}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/70 flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4 | 5)}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Anterior
            </button>
          ) : (
            <div />
          )}

          {step < 5 ? (
            <button
              type="button"
              disabled={step === 2 && daysPerWeek === null}
              onClick={() => setStep((prev) => Math.min(5, prev + 1) as 1 | 2 | 3 | 4 | 5)}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-surface)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              Siguiente
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={
                saving ||
                daysPerWeek === null ||
                generatedProgram.blocked ||
                generatedProgram.sessions.length === 0
              }
              onClick={() => void handleSave()}
              className="min-h-[46px] px-5 rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-semibold hover:bg-[#D94017] disabled:opacity-50"
            >
              {saving ? 'Guardando programa...' : 'Guardar programa y generar rutinas'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
