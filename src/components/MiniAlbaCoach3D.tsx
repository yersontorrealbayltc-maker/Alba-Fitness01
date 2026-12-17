import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Brain,
  CheckCircle2,
  Compass,
  HeartHandshake,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FEATURES } from '../config/features';
import { AlbaMascot3D } from './AlbaMascot3D';
import {
  buildAthleteContextPayload,
  requestHybridCoachChat,
  type HybridCoachChatResponse,
  type HybridMemorySuggestion,
} from '../services/albaIntelligenceService';
import { applyConfirmedProgramAdaptation } from '../trainingEngine';
import type { AlbaCoachMood } from '../utils/albaMascotPoses';
import { getTopicLabel } from '../utils/albaTopicEngine';
import {
  detectBrowserVoiceSupport,
  speakCoachText,
  startCoachVoiceDictation,
  stopCoachSpeech,
  type CoachVoiceMode,
} from '../utils/coachVoiceAdapter';
import { detectExhaustionOrDiscouragement } from '../utils/sessionIntegrity';
import type {
  AlbaCoachMemory,
  AlbaCoachSuggestedAction,
  AlbaLibraryItemKind,
  AlbaTopicId,
  AlbaTopicShiftInfo,
  AttendanceLog,
  ExerciseLoadType,
  LiftLog,
  NutritionLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';

export interface MiniCoachExternalSignal {
  id: number;
  text: string;
  kind: 'exhaustion' | 'pain_alert' | 'discouragement';
}

interface MiniAlbaCoach3DProps {
  profile: UserProfile;
  routines: WorkoutRoutine[];
  trainingPrograms: TrainingProgramRecord[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weights?: WeightLog[];
  nutritionLogs?: NutritionLog[];
  coachMemory?: AlbaCoachMemory | null;
  activeRoutine?: WorkoutRoutine | null;
  workoutSeconds?: number;
  restSecondsLeft?: number;
  activeWorkoutProgress?: { done: number; total: number; pct: number };
  externalSignal?: MiniCoachExternalSignal | null;
  compactInCockpit?: boolean;
  onUpdateRoutine: (routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onApplyAdaptation?: (
    programId: string,
    updates: {
      status: TrainingProgramRecord['status'];
      currentVersion: number;
      versionsJson: string;
      periodizationJson?: string;
    },
    updatedRoutines: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onOpenWizard?: () => void;
  onOpenAlbaForm?: () => void;
  onGoToProgress?: () => void;
  onOpenNutritionScanner?: () => void;
  onGoToTraining?: () => void;
  onStartActiveRoutine?: (routineId?: string) => void;
  onSaveCoachMemory?: (
    updates: Partial<Omit<AlbaCoachMemory, 'userId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onSaveLibraryItem?: (payload: {
    id?: string;
    kind: AlbaLibraryItemKind;
    title: string;
    topicId?: AlbaTopicId;
    topicLabel?: string;
    summary: string;
    content: string;
    evidenceIds?: string[];
    pinned?: boolean;
  }) => Promise<unknown>;
  onOpenIntelligenceHub?: () => void;
  onRequestCloseCockpit?: () => void;
  heroMode?: boolean;
  heroGreeting?: string;
  heroTodayText?: string;
  heroPhaseText?: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
}

interface MiniChatBubble {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  topicId?: AlbaTopicId;
  topicLabel?: string;
  guidanceMode?: 'exploratory' | 'personalized';
  isSportsRelated?: boolean;
  memoryConsentRequired?: boolean;
  topicShift?: AlbaTopicShiftInfo | null;
  evidenceIds?: string[];
  externalSources?: Array<{ title: string; url: string; publisher: string }>;
  sourceMode?: 'gemini_hybrid' | 'local_deterministic';
  isError?: boolean;
  suggestedActions?: AlbaCoachSuggestedAction[];
  memoryUpdates?: HybridMemorySuggestion;
}

export const MiniAlbaCoach3D: React.FC<MiniAlbaCoach3DProps> = ({
  profile,
  routines,
  trainingPrograms,
  logs,
  liftLogs,
  weights = [],
  nutritionLogs = [],
  coachMemory = null,
  activeRoutine = null,
  workoutSeconds = 0,
  restSecondsLeft = 0,
  activeWorkoutProgress,
  externalSignal = null,
  compactInCockpit = false,
  onUpdateRoutine,
  onApplyAdaptation,
  onOpenWizard,
  onOpenAlbaForm,
  onGoToProgress,
  onOpenNutritionScanner,
  onGoToTraining,
  onStartActiveRoutine,
  onSaveCoachMemory,
  onSaveLibraryItem,
  onOpenIntelligenceHub,
  onRequestCloseCockpit,
  heroMode = false,
  heroGreeting,
  heroTodayText,
  heroPhaseText,
  primaryActionLabel,
  onPrimaryAction,
}) => {
  // Silent / On-Demand mode: stays closed unless user taps it OR expresses exhaustion/pain/discouragement
  const [panelOpen, setPanelOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [messages, setMessages] = useState<MiniChatBubble[]>([]);
  const [activeTopicId, setActiveTopicId] = useState<AlbaTopicId | null>(null);
  const [pausedTopicIds, setPausedTopicIds] = useState<AlbaTopicId[]>([]);
  const [pendingTopicShift, setPendingTopicShift] = useState<AlbaTopicShiftInfo | null>(null);
  const [latestSourceMode, setLatestSourceMode] = useState<'gemini_hybrid' | 'local_deterministic' | null>(null);
  const [latestHonestNotice, setLatestHonestNotice] = useState<string>('');
  const [savedBubbleIds, setSavedBubbleIds] = useState<Record<string, boolean>>({});
  const [phaseTick, setPhaseTick] = useState<0 | 1>(0);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [isSpeakingVoice, setIsSpeakingVoice] = useState(false);
  const [voiceMode, setVoiceMode] = useState<CoachVoiceMode>(() => {
    try {
      const saved = localStorage.getItem('alba_coach_voice_mode');
      return saved === 'acompanamiento' ? 'acompanamiento' : 'silencioso';
    } catch {
      return 'silencioso';
    }
  });
  const [liveVoiceCue, setLiveVoiceCue] = useState<ReturnType<
    typeof detectExhaustionOrDiscouragement
  > | null>(null);
  const [voiceNotice, setVoiceNotice] = useState('');
  const voiceStopRef = useRef<(() => void) | null>(null);
  const lastSignalIdRef = useRef<number>(0);
  const lastLiveCueKeyRef = useRef<string>('');

  const handleToggleVoiceMode = () => {
    const nextMode: CoachVoiceMode =
      voiceMode === 'silencioso' ? 'acompanamiento' : 'silencioso';
    setVoiceMode(nextMode);
    if (nextMode === 'silencioso') {
      stopCoachSpeech();
      setIsSpeakingVoice(false);
    }
    try {
      localStorage.setItem('alba_coach_voice_mode', nextMode);
    } catch {
      // Ignore storage errors
    }
  };

  const speakIfCompanion = (text: string) => {
    if (voiceMode !== 'acompanamiento') return;
    speakCoachText(text, {
      onStart: () => setIsSpeakingVoice(true),
      onEnd: () => setIsSpeakingVoice(false),
      onError: () => setIsSpeakingVoice(false),
    });
  };

  useEffect(() => {
    return () => {
      voiceStopRef.current?.();
      voiceStopRef.current = null;
      stopCoachSpeech();
    };
  }, []);

  const handleToggleVoiceDictation = () => {
    if (isListeningVoice) {
      voiceStopRef.current?.();
      voiceStopRef.current = null;
      setIsListeningVoice(false);
      return;
    }
    const caps = detectBrowserVoiceSupport();
    if (caps.status !== 'ready') {
      setVoiceNotice(caps.honestNotice);
      return;
    }
    setVoiceNotice('');
    setIsListeningVoice(true);
    const stopFn = startCoachVoiceDictation({
      onTranscript: (text, isFinal) => {
        setInputText(text);
        const cue = detectExhaustionOrDiscouragement(text);
        if (cue.detected) {
          setLiveVoiceCue(cue);
          setPanelOpen(true);
          const cueDedupeKey = `${cue.category}:${text.toLowerCase().slice(0, 32)}`;
          if ((isFinal || cue.category === 'pain_alert') && lastLiveCueKeyRef.current !== cueDedupeKey) {
            lastLiveCueKeyRef.current = cueDedupeKey;
            const liveReply =
              cue.category === 'pain_alert'
                ? 'Alerta de seguridad: si sientes dolor o molestia aguda, detén el ejercicio ahora. Respira, revisa postura o confirma si quieres cambiar a una variante más suave.'
                : cue.category === 'exhaustion'
                ? 'Te escucho: si notas fatiga marcada, no hace falta forzar marcas hoy. Podemos alargar el descanso o bajar una serie si tú lo decides.'
                : 'Es normal tener días pesados; prioriza técnica limpia y un bloque realista hoy. Estoy aquí si quieres adaptar el resto de la sesión.';
            setMessages((prev) => [
              ...prev.slice(-6),
              {
                id: `live-cue-${Date.now()}`,
                role: 'assistant',
                content: liveReply,
              },
            ]);
            speakIfCompanion(liveReply);
          }
        }
      },
      onError: (_reason, msg) => {
        setIsListeningVoice(false);
        voiceStopRef.current = null;
        setVoiceNotice(msg);
      },
      onEnd: () => {
        setIsListeningVoice(false);
        voiceStopRef.current = null;
      },
    });
    if (!stopFn) {
      setIsListeningVoice(false);
    } else {
      voiceStopRef.current = stopFn;
    }
  };

  const contextBundle = useMemo(
    () =>
      buildAthleteContextPayload({
        profile,
        logs,
        routines,
        trainingPrograms,
        liftLogs,
        weights,
        nutritionLogs,
        coachMemory,
      }),
    [profile, logs, routines, trainingPrograms, liftLogs, weights, nutritionLogs, coachMemory]
  );

  // Determine Alba 3D companion mood from interaction & workout state
  const coachMood: AlbaCoachMood = useMemo(() => {
    if (isSpeakingVoice) return 'talking';
    if (loading) return 'thinking';
    if ((externalSignal || liveVoiceCue?.detected) && panelOpen) return 'supportive';
    if (isListeningVoice || (inputText.trim().length > 0 && panelOpen)) return 'listening';
    if (restSecondsLeft > 0) return 'resting';
    if (activeWorkoutProgress && activeWorkoutProgress.pct >= 100 && activeWorkoutProgress.total > 0) {
      return 'cheering';
    }
    const lastAssistant = messages[messages.length - 1];
    if (
      lastAssistant?.role === 'assistant' &&
      /excelente|bravo|vamos|tú puedes|tu puedes|buen trabajo|constancia/i.test(lastAssistant.content)
    ) {
      return 'motivation';
    }
    if (panelOpen && messages.length === 0) return 'greeting';
    return 'idle';
  }, [
    isSpeakingVoice,
    loading,
    externalSignal,
    liveVoiceCue,
    panelOpen,
    isListeningVoice,
    inputText,
    restSecondsLeft,
    activeWorkoutProgress,
    messages,
  ]);

  useEffect(() => {
    if (coachMood !== 'cheering') {
      setPhaseTick(0);
      return;
    }
    const timer = setInterval(() => {
      setPhaseTick((p) => (p === 0 ? 1 : 0));
    }, 900);
    return () => clearInterval(timer);
  }, [coachMood]);

  // Trigger ONLY on explicit exhaustion, pain, or discouragement signal
  useEffect(() => {
    if (!externalSignal || externalSignal.id === lastSignalIdRef.current) return;
    lastSignalIdRef.current = externalSignal.id;
    setPanelOpen(true);

    const introMsg =
      externalSignal.kind === 'pain_alert'
        ? 'Noto que reportaste molestia o dolor. Detén el gesto si hay pinchazo agudo. ¿Quieres que revise alternativas más amigables para esa articulación o bajamos carga en la siguiente serie?'
        : 'Escucharte cuando vas fatigado es entrenar con cabeza. No tienes que forzar marcas hoy: podemos ajustar descansos, reducir carga un 10-15% o plantear una variante más ligera si lo confirmas.';

    setMessages((prev) => [
      ...prev.slice(-6),
      {
        id: `support-${externalSignal.id}`,
        role: 'assistant',
        content: introMsg,
      },
    ]);
    speakIfCompanion(introMsg);
  }, [externalSignal]);

  const sendMiniQuery = async (overrideText?: string, isRetry = false) => {
    const query = (overrideText ?? inputText).trim();
    if (query.length < 3 || loading) return;

    const cueCheck = detectExhaustionOrDiscouragement(query);
    setPanelOpen(true);
    setLoading(true);
    setActionNotice('');

    const userMsg: MiniChatBubble = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
    };
    let baseMessages = messages;
    if (isRetry) {
      const reversedIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
      if (reversedIdx !== -1) {
        const lastUserIdx = messages.length - 1 - reversedIdx;
        baseMessages = messages.slice(0, lastUserIdx);
      }
    }
    const nextMsgs = [...baseMessages, userMsg].slice(-8);
    setMessages(nextMsgs);
    if (!overrideText) setInputText('');

    try {
      const contextualPrompt = activeRoutine
        ? `[Contexto sesión en curso: "${activeRoutine.title}", ${Math.floor(
            workoutSeconds / 60
          )} min transcurridos, ${activeWorkoutProgress?.done ?? 0}/${
            activeWorkoutProgress?.total ?? 0
          } series completadas${
            cueCheck.detected ? `, señal de usuario: ${cueCheck.category}` : ''
          }] ${query}`
        : query;

      const res: HybridCoachChatResponse = await requestHybridCoachChat({
        message: contextualPrompt,
        conversationHistory: nextMsgs
          .filter(
            (m) => !(m.role === 'assistant' && (m.isError || m.sourceMode === 'local_deterministic'))
          )
          .map((m) => ({
            role: m.role,
            content: m.content,
          })),
        chatContext: contextBundle.chatContext,
        adaptationsByProgramId: contextBundle.adaptationsByProgramId,
        routines,
        previousTopicId: activeTopicId,
        pausedTopicIds,
      });

      setActiveTopicId(res.detectedTopicId);
      setLatestSourceMode(res.sourceMode);
      setLatestHonestNotice(res.honestNotice);
      setPendingTopicShift(res.topicShift);
      if (res.topicShift) {
        setPausedTopicIds((prev) => prev.filter((id) => id !== res.detectedTopicId));
      }

      setMessages((prev) =>
        [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant' as const,
            content: res.answer,
            topicId: res.detectedTopicId,
            topicLabel: res.detectedTopicLabel,
            guidanceMode: res.guidanceMode,
            isSportsRelated: res.isSportsRelated,
            memoryConsentRequired: res.memoryConsentRequired,
            topicShift: res.topicShift,
            evidenceIds: res.evidenceIds,
            externalSources: res.externalSources,
            sourceMode: res.sourceMode,
            suggestedActions: res.suggestedActions,
            memoryUpdates: res.memoryUpdates,
          },
        ].slice(-8)
      );
      speakIfCompanion(res.answer);
      if (!cueCheck.detected) {
        setLiveVoiceCue(null);
      }
    } catch (err) {
      setMessages((prev) =>
        [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant' as const,
            isError: true,
            content:
              err instanceof Error
                ? err.message
                : 'No pude responder ahora; intenta de nuevo en unos segundos.',
          },
        ].slice(-8)
      );
    } finally {
      setLoading(false);
    }
  };

  // Execute navigation immediately or apply confirmed mutation
  const handleConfirmSuggestedAction = async (
    action: AlbaCoachSuggestedAction,
    bubbleMemory?: HybridMemorySuggestion,
    memoryConsentRequired?: boolean
  ) => {
    if (busyAction) return;
    setBusyAction(true);
    setActionNotice('');
    try {
      const routineId = typeof action.payload?.routineId === 'string' ? action.payload.routineId : '';
      const replacementName =
        typeof action.payload?.replacementName === 'string' ? action.payload.replacementName : '';
      const targetExerciseName =
        typeof action.payload?.targetExerciseName === 'string'
          ? action.payload.targetExerciseName
          : '';
      const replacementMuscleGroup =
        typeof action.payload?.replacementMuscleGroup === 'string'
          ? action.payload.replacementMuscleGroup
          : undefined;
      const replacementLoadType =
        typeof action.payload?.replacementLoadType === 'string'
          ? (action.payload.replacementLoadType as ExerciseLoadType)
          : undefined;
      const replacementRestSeconds =
        typeof action.payload?.replacementRestSeconds === 'number'
          ? action.payload.replacementRestSeconds
          : undefined;
      const replacementCapability =
        typeof action.payload?.replacementCapability === 'string'
          ? action.payload.replacementCapability
          : undefined;

      if (action.type === 'swap_exercise' && routineId) {
        const targetRoutine = routines.find((r) => r.id === routineId);
        if (targetRoutine && replacementName) {
          const targetLower = targetExerciseName.toLowerCase();
          const updatedExercises = targetRoutine.exercises.map((ex) => {
            if (
              ex.name.toLowerCase() === targetLower ||
              (targetLower && ex.name.toLowerCase().includes(targetLower))
            ) {
              return {
                ...ex,
                name: replacementName,
                muscleGroup: replacementMuscleGroup || ex.muscleGroup,
                loadType: replacementLoadType || ex.loadType,
                restSeconds: replacementRestSeconds || ex.restSeconds,
                targetCapability: replacementCapability || ex.targetCapability,
                selectionReason: `Sustitución confirmada con Alba Coach (antes: ${ex.name})`.slice(
                  0,
                  140
                ),
              };
            }
            return ex;
          });
          await onUpdateRoutine({ ...targetRoutine, exercises: updatedExercises });
          setActionNotice(
            `Cambio aplicado con tu confirmación: ahora "${replacementName}".`
          );
        }
      } else if (
        action.type === 'apply_adaptation' &&
        action.payload?.programId &&
        onApplyAdaptation
      ) {
        const prog = trainingPrograms.find((p) => p.id === action.payload?.programId);
        const analysis = prog ? contextBundle.adaptationsByProgramId[prog.id] : undefined;
        if (prog && analysis?.proposal) {
          const applied = applyConfirmedProgramAdaptation({
            program: prog,
            routines,
            proposal: analysis.proposal,
          });
          let existingVersions: unknown[] = [];
          try {
            existingVersions = JSON.parse(prog.versionsJson);
          } catch {
            existingVersions = [];
          }
          let nextPeriodization: string | undefined;
          try {
            const p = JSON.parse(prog.periodizationJson) as Record<string, unknown>;
            nextPeriodization = JSON.stringify({
              ...p,
              mesocyclePhase: applied.nextVersion.phase,
            });
          } catch {
            nextPeriodization = undefined;
          }
          await onApplyAdaptation(
            prog.id,
            {
              status: applied.nextStatus,
              currentVersion: applied.nextVersion.version,
              versionsJson: JSON.stringify([...existingVersions, applied.nextVersion]),
              ...(nextPeriodization ? { periodizationJson: nextPeriodization } : {}),
            },
            applied.updatedRoutines
          );
          setActionNotice(
            `Adaptación confirmada: versión v${applied.nextVersion.version} guardada.`
          );
        }
      } else if (action.type === 'remember_preference') {
        if (memoryConsentRequired) {
          setActionNotice(
            'Por privacidad, Alba no guarda temas íntimos ni médicos sensibles en tu memoria permanente.'
          );
        } else if (bubbleMemory && onSaveCoachMemory) {
          await onSaveCoachMemory(bubbleMemory);
          setActionNotice('Preferencia guardada en la Memoria de Alba.');
        } else {
          setActionNotice('No hubo preferencias nuevas para guardar.');
        }
      } else if (action.type === 'create_program') {
        setPanelOpen(false);
        onRequestCloseCockpit?.();
        onOpenWizard?.();
      } else if (action.type === 'open_alba_form') {
        setPanelOpen(false);
        onOpenAlbaForm?.();
      } else if (action.type === 'open_scanner') {
        setPanelOpen(false);
        onRequestCloseCockpit?.();
        if (onOpenNutritionScanner) {
          onOpenNutritionScanner();
        } else {
          onGoToProgress?.();
        }
      } else if (action.type === 'open_stats' || action.type === 'log_weight') {
        setPanelOpen(false);
        onRequestCloseCockpit?.();
        onGoToProgress?.();
      } else if (action.type === 'open_routines') {
        setPanelOpen(false);
        if (onStartActiveRoutine && routineId) {
          onStartActiveRoutine(routineId);
        } else {
          onRequestCloseCockpit?.();
          onGoToTraining?.();
        }
      }
    } catch {
      setActionNotice('No se pudo aplicar el cambio solicitado.');
    } finally {
      setBusyAction(false);
    }
  };

  const statusLine = activeRoutine
    ? restSecondsLeft > 0
      ? `Descanso ${restSecondsLeft}s · en silencio`
      : `Acompañando serie ${activeWorkoutProgress?.done ?? 0}/${activeWorkoutProgress?.total ?? 0}`
    : trainingPrograms[0]
    ? `${trainingPrograms[0].title} · Silencio activo`
    : 'Listo bajo demanda';

  const showConversationBody = panelOpen || (heroMode && messages.length > 0);

  return (
    <div
      className={`${
        heroMode
          ? 'alba-hero-surface rounded-3xl p-5 sm:p-7 space-y-5 text-white'
          : `rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-[#F5F5F3]/80 dark:bg-[#0D1015] ${
              compactInCockpit ? 'p-2.5' : 'p-3 sm:p-3.5'
            }`
      } transition-all`}
    >
      {heroMode ? (
        <div className="space-y-4">
          {/* Unified Alba Intelligence / Mini Coach 3D Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              {FEATURES.ENABLE_AI_3D_AVATAR && (
                <div className="rounded-2xl ring-1 ring-white/[0.12] bg-white/[0.04] p-0.5 shrink-0">
                  <AlbaMascot3D
                    pose={coachMood}
                    phase={phaseTick}
                    compact
                    ariaLabel="Alba Intelligence Coach 3D"
                    className="w-16 h-16 sm:w-[74px] sm:h-[74px] shrink-0 rounded-[14px]"
                  />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5" />
                  Alba Intelligence · Coach 3D
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate leading-tight">
                  {heroGreeting || `Hola, ${profile.displayName.split(' ')[0] || 'Atleta'}`}
                </h1>
                {heroPhaseText && (
                  <p className="text-xs text-zinc-400 font-mono-num truncate">
                    {heroPhaseText}
                  </p>
                )}
                {heroTodayText && (
                  <p className="text-xs sm:text-sm font-medium text-zinc-200 truncate">
                    {heroTodayText}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleVoiceMode}
                aria-pressed={voiceMode === 'acompanamiento'}
                title={
                  voiceMode === 'acompanamiento'
                    ? 'Modo Acompañamiento activo (Alba lee respuestas en voz alta)'
                    : 'Modo Silencioso activo (sin audio automático)'
                }
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  voiceMode === 'acompanamiento'
                    ? 'border-[#F04E23]/60 bg-[#F04E23]/15 text-[#FF8562]'
                    : 'border-white/[0.14] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.09]'
                }`}
              >
                {voiceMode === 'acompanamiento' ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Acompañamiento</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Silencioso</span>
                  </>
                )}
              </button>
              {onOpenIntelligenceHub && (
                <button
                  type="button"
                  onClick={onOpenIntelligenceHub}
                  className="min-h-[40px] px-3.5 rounded-xl border border-white/[0.14] bg-white/[0.04] text-xs font-semibold text-white hover:bg-white/[0.1] inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#F04E23]" />
                  <span className="hidden sm:inline">Hub IA completo</span>
                  <span className="sm:hidden">Hub IA</span>
                </button>
              )}
            </div>
          </div>

          {/* Primary Today CTA + Quick Program Builder */}
          {onPrimaryAction && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onPrimaryAction}
                className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F04E23] text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#DC4118] active:scale-[0.98] transition-all whitespace-nowrap shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                {primaryActionLabel || 'Iniciar sesión de hoy'}
              </button>
              {onOpenWizard && (
                <button
                  type="button"
                  onClick={onOpenWizard}
                  className="min-h-[46px] sm:min-h-[48px] px-4 py-2 rounded-xl border border-white/[0.14] bg-white/[0.06] text-xs font-semibold text-white hover:bg-white/[0.12] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#F04E23]" />
                  Alba Training
                </button>
              )}
            </div>
          )}

          {/* Always-Ready Quick Question Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMiniQuery();
            }}
            className="flex items-center gap-2 pt-1"
          >
            <input
              type="text"
              maxLength={350}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Pregunta sobre entrenamiento, biomecánica, nutrición o recuperación..."
              aria-label="Pregunta rápida a Alba Intelligence"
              className="flex-1 min-h-[44px] rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:border-[#F04E23] transition-colors"
            />
            <button
              type="button"
              onClick={handleToggleVoiceDictation}
              aria-pressed={isListeningVoice}
              aria-label={isListeningVoice ? 'Detener dictado por voz' : 'Dictar consulta por voz (opcional)'}
              title={isListeningVoice ? 'Detener micrófono' : 'Dictado por voz opcional'}
              className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                isListeningVoice
                  ? 'border-[#F04E23] bg-[#F04E23]/20 text-[#FF8562]'
                  : 'border-white/[0.12] bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1]'
              }`}
            >
              {isListeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="submit"
              disabled={loading || inputText.trim().length < 3}
              aria-label="Enviar consulta a Alba"
              className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-white text-[#0F1115] flex items-center justify-center gap-1.5 text-xs font-bold hover:bg-zinc-200 disabled:opacity-45 shrink-0 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span className="hidden sm:inline">Preguntar</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              aria-expanded={showConversationBody}
              aria-label={showConversationBody ? 'Ocultar chat del coach' : 'Ver sugerencias rápidas'}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-black/[0.12] dark:border-white/[0.12] text-zinc-700 dark:text-zinc-200 flex items-center justify-center hover:bg-black/[0.04] dark:hover:bg-white/[0.04] shrink-0"
            >
              {showConversationBody ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
            </button>
          </form>
          {voiceNotice && (
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {voiceNotice}
            </p>
          )}
        </div>
      ) : (
        /* Compact Non-Invasive Strip (Inside Active Workout Cockpit) */
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {FEATURES.ENABLE_AI_3D_AVATAR && (
              <AlbaMascot3D
                pose={coachMood}
                phase={phaseTick}
                compact
                ariaLabel="Mini Coach 3D Alba Intelligence"
                className={
                  compactInCockpit
                    ? 'w-14 h-14 shrink-0 rounded-xl'
                    : 'w-16 h-16 shrink-0 rounded-xl'
                }
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#111315] dark:text-white truncate">
                  Mini Coach Alba 3D
                </span>
                <button
                  type="button"
                  onClick={handleToggleVoiceMode}
                  aria-pressed={voiceMode === 'acompanamiento'}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-[#F04E23]"
                >
                  {voiceMode === 'acompanamiento' ? (
                    <>
                      <Volume2 className="w-3 h-3 text-[#F04E23]" />
                      Acompañando
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3 h-3 text-[#F04E23]" />
                      Silencio
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {statusLine}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              panelOpen
                ? 'border border-black/[0.12] dark:border-white/[0.12] text-zinc-700 dark:text-zinc-200'
                : 'bg-[#F04E23] text-white hover:bg-[#D94017]'
            }`}
          >
            {panelOpen ? (
              <>
                <X className="w-3.5 h-3.5" />
                Ocultar
              </>
            ) : (
              <>
                <MessageSquare className="w-3.5 h-3.5" />
                Consultar
              </>
            )}
          </button>
        </div>
      )}

      {/* Expandable On-Demand Conversation Drawer */}
      {showConversationBody && (
        <div className="mt-3 pt-3 border-t border-black/[0.08] dark:border-white/[0.08] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <p className="flex items-center gap-1.5">
              <HeartHandshake className="w-3.5 h-3.5 text-[#F04E23] shrink-0" />
              Pregunta con confianza y base científica: deporte, salud, sexualidad, mitos o ciencia.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {activeTopicId && (
                <span className="font-semibold text-[#111315] dark:text-zinc-200">
                  Tema: {getTopicLabel(activeTopicId)}
                </span>
              )}
              {latestSourceMode && (
                <span className="font-mono-num text-xs">
                  {latestSourceMode === 'gemini_hybrid' ? 'Gemini Híbrido' : 'Motor Local'}
                </span>
              )}
              {onOpenIntelligenceHub && (
                <button
                  type="button"
                  onClick={() => {
                    setPanelOpen(false);
                    onOpenIntelligenceHub();
                  }}
                  className="text-xs font-semibold text-[#F04E23] underline"
                >
                  Hub e historial
                </button>
              )}
            </div>
          </div>

          {latestSourceMode === 'local_deterministic' && latestHonestNotice && (
            <div className="flex flex-col gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/[0.08] px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200">
              <span>{latestHonestNotice}</span>
              {(() => {
                const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                if (!lastUser) return null;
                return (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void sendMiniQuery(lastUser.content, true)}
                    className="self-start rounded-md border border-amber-600/40 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-950 transition hover:bg-amber-500/25 disabled:opacity-50 dark:text-amber-100"
                  >
                    Reintentar con Gemini
                  </button>
                );
              })()}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {[
              '¿La masturbación afecta el músculo?',
              '¿Puedo entrenar con gripe o fiebre?',
              '¿Cómo empiezo Front Lever?',
              'Cambiar ejercicio por molestia',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => void sendMiniQuery(prompt)}
                className="min-h-[32px] px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#14171D] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[#F04E23]"
              >
                {prompt}
              </button>
            ))}
          </div>

          {messages.length > 0 && (
            <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
              {messages.map((m, idx) => {
                const prevUserPrompt =
                  messages
                    .slice(0, idx)
                    .reverse()
                    .find((x) => x.role === 'user')?.content || 'Consulta con Mini Coach Alba';
                const isSaved = Boolean(savedBubbleIds[m.id]);

                return (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#F04E23] text-white ml-6'
                        : m.isError
                        ? 'bg-red-500/10 border border-red-500/35 text-red-700 dark:text-red-300 mr-2'
                        : 'bg-white dark:bg-[#14171D] border border-black/[0.07] dark:border-white/[0.07] text-[#111315] dark:text-zinc-100 mr-2'
                    }`}
                  >
                    {m.role === 'assistant' && m.isError && (
                      <p className="mb-0.5 text-xs font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
                        Aviso del servicio IA
                      </p>
                    )}
                    {m.role === 'assistant' && m.topicLabel && (
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-semibold inline-flex items-center gap-1 text-[#F04E23]">
                          <Compass className="w-3 h-3" />
                          {m.topicLabel}
                          {m.guidanceMode === 'exploratory' ? ' · Guía exploratoria' : ''}
                        </span>
                        {onSaveLibraryItem && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onSaveLibraryItem({
                                id: `qa-${m.id}`,
                                kind: 'coach_qa',
                                title: prevUserPrompt.slice(0, 90),
                                topicId: m.topicId || 'general_planning',
                                topicLabel: m.topicLabel || 'Planificación General',
                                summary: m.content.replace(/\s+/g, ' ').slice(0, 180),
                                content: `Pregunta: ${prevUserPrompt}\n\nRespuesta Alba:\n${m.content}`,
                                evidenceIds: m.evidenceIds,
                              });
                              setSavedBubbleIds((prev) => ({ ...prev, [m.id]: true }));
                              setActionNotice('Consulta guardada en tu Biblioteca de Alba.');
                            }}
                            className={`inline-flex items-center gap-1 font-semibold ${
                              isSaved ? 'text-emerald-600 dark:text-emerald-400' : 'hover:text-[#F04E23]'
                            }`}
                          >
                            {isSaved ? (
                              <>
                                <BookmarkCheck className="w-3 h-3" />
                                Guardada
                              </>
                            ) : (
                              <>
                                <Bookmark className="w-3 h-3" />
                                Guardar
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    <p className="whitespace-pre-line">{m.content}</p>

                    {m.externalSources && m.externalSources.filter((s) => /^https:\/\//i.test(s.url)).length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {m.externalSources
                          .filter((s) => /^https:\/\//i.test(s.url))
                          .slice(0, 2)
                          .map((src) => (
                            <a
                              key={src.url}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#F04E23] underline hover:opacity-80"
                            >
                              {src.title}
                            </a>
                          ))}
                      </div>
                    )}

                    {m.suggestedActions && m.suggestedActions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.suggestedActions.map((act, actIdx) => {
                          const isMutation =
                            act.type === 'swap_exercise' ||
                            act.type === 'apply_adaptation' ||
                            act.type === 'remember_preference';
                          return (
                            <button
                              key={`${act.type}-${actIdx}`}
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                void handleConfirmSuggestedAction(
                                  act,
                                  m.memoryUpdates,
                                  m.memoryConsentRequired
                                )
                              }
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#F04E23]/12 border border-[#F04E23]/40 text-[#F04E23] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#F04E23]/20"
                            >
                              <Sparkles className="w-3 h-3" />
                              {isMutation ? `Confirmar: ${act.label}` : act.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {pendingTopicShift && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.08] p-2.5 space-y-2 text-xs">
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                {pendingTopicShift.confirmationPrompt}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    const resumePrompt = pendingTopicShift.suggestedResumePrompt;
                    setPendingTopicShift(null);
                    void sendMiniQuery(resumePrompt);
                  }}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#F04E23] text-white font-semibold inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retomar {pendingTopicShift.previousTopicLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPausedTopicIds((prev) =>
                      prev.includes(pendingTopicShift.previousTopicId)
                        ? prev
                        : [...prev, pendingTopicShift.previousTopicId]
                    );
                    setPendingTopicShift(null);
                    setActionNotice(
                      `Tema "${pendingTopicShift.previousTopicLabel}" en pausa. No se modificó tu rutina.`
                    );
                  }}
                  className="min-h-[32px] px-2.5 rounded-lg border border-black/[0.12] dark:border-white/[0.12] bg-white dark:bg-[#14171D] font-semibold text-zinc-700 dark:text-zinc-200"
                >
                  Dejar en pausa
                </button>
              </div>
            </div>
          )}

          {actionNotice && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {actionNotice}
            </p>
          )}

          {!heroMode && (
            <div className="space-y-1.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMiniQuery();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={350}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Pregunta sobre deporte, salud, sexualidad, mitos, ciencia..."
                  className="flex-1 min-h-[40px] rounded-xl border border-black/[0.12] dark:border-white/[0.12] bg-white dark:bg-[#14171D] px-3 text-xs text-[#111315] dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleToggleVoiceDictation}
                  aria-pressed={isListeningVoice}
                  aria-label={isListeningVoice ? 'Detener dictado' : 'Dictado por voz opcional'}
                  className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center shrink-0 ${
                    isListeningVoice
                      ? 'border-[#F04E23] bg-[#F04E23]/15 text-[#F04E23]'
                      : 'border-black/[0.12] dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {isListeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="submit"
                  disabled={loading || inputText.trim().length < 3}
                  aria-label="Enviar consulta a Mini Coach Alba"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F04E23] text-white flex items-center justify-center hover:bg-[#D94017] disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
              {voiceNotice && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{voiceNotice}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MiniAlbaCoach3D;
