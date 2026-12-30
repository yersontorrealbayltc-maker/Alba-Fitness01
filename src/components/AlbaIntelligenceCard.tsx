import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  buildAthleteContextPayload,
  requestHybridCoachChat,
  type HybridCoachChatResponse,
} from '../services/albaIntelligenceService';
import type {
  AlbaCoachMemory,
  AlbaCoachSuggestedAction,
  AttendanceLog,
  LiftLog,
  NutritionLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';

interface AlbaIntelligenceCardProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  routines: WorkoutRoutine[];
  trainingPrograms?: TrainingProgramRecord[];
  liftLogs?: LiftLog[];
  weights?: WeightLog[];
  nutritionLogs?: NutritionLog[];
  coachMemory?: AlbaCoachMemory | null;
  onOpenAiCoach?: () => void;
  onGoToTraining?: () => void;
  onGoToProgress?: () => void;
  onOpenNutritionScanner?: () => void;
}

const QUICK_PROMPTS = [
  '¿Cómo ajusto mi entrenamiento de esta semana según mi asistencia reciente?',
  '¿Estoy cubriendo suficiente energía y proteína según mis comidas registradas?',
  '¿Cuándo conviene bajar carga o programar descarga?',
];

export const AlbaIntelligenceCard: React.FC<AlbaIntelligenceCardProps> = ({
  profile,
  logs,
  routines,
  trainingPrograms = [],
  liftLogs = [],
  weights = [],
  nutritionLogs = [],
  coachMemory = null,
  onOpenAiCoach,
  onGoToTraining,
  onGoToProgress,
  onOpenNutritionScanner,
}) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [response, setResponse] = useState<HybridCoachChatResponse | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  const handleSubmit = async (customPrompt?: string) => {
    const text = (customPrompt ?? prompt).trim();
    if (!text || loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg('');
    try {
      const res = await requestHybridCoachChat({
        message: text,
        conversationHistory: [],
        chatContext: contextBundle.chatContext,
        adaptationsByProgramId: contextBundle.adaptationsByProgramId,
        routines,
        signal: controller.signal,
      });
      setResponse(res);
      if (!customPrompt) {
        setPrompt('');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('Consulta cancelada.');
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No pudimos consultar a Alba Intelligence en este momento.'
        );
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const handleSuggestedAction = (action: AlbaCoachSuggestedAction) => {
    if (action.type === 'open_scanner') {
      if (onOpenNutritionScanner) {
        onOpenNutritionScanner();
      } else {
        onGoToProgress?.();
      }
      return;
    }
    if (action.type === 'open_stats' || action.type === 'log_weight') {
      onGoToProgress?.();
      return;
    }
    onGoToTraining?.();
  };

  return (
    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[var(--alba-hairline)]">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5" />
            Alba Intelligence
          </p>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)] tracking-tight">
            Consultoría contextual de entrenamiento
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Analiza tu asistencia, volumen, nutrición y recuperación en tiempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {typeof response?.usage?.remainingToday === 'number' && (
            <span className="text-xs font-mono-num text-zinc-500 dark:text-zinc-400">
              Restantes hoy: {response.usage.remainingToday}
            </span>
          )}
          {(onOpenAiCoach || onGoToTraining) && (
            <button
              type="button"
              data-testid="alba-card-open-hub-btn"
              onClick={onOpenAiCoach ?? onGoToTraining}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[#F04E23]/50 hover:text-[#F04E23] transition-colors whitespace-nowrap"
            >
              Abrir Hub IA
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Consultas rápidas sugeridas
        </p>
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] rounded-2xl border border-[var(--alba-hairline)] overflow-hidden">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => {
                setPrompt(q);
                void handleSubmit(q);
              }}
              className="w-full text-left text-xs font-medium px-4 py-3 bg-transparent hover:bg-black/[0.025] dark:hover:bg-white/[0.03] text-zinc-700 dark:text-zinc-300 flex items-center justify-between gap-3 transition-colors disabled:opacity-50 group"
            >
              <span className="leading-snug">{q}</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#F04E23] shrink-0 transition-colors" />
            </button>
          ))}
        </div>
      </div>

      {/* Command Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          maxLength={600}
          value={prompt}
          onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Pregunta sobre tus rutinas, progreso o recuperación..."
          className="flex-1 min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[#F5F5F3] dark:bg-[#080A0D] px-4 text-xs sm:text-sm text-[var(--alba-ink)] placeholder:text-zinc-400 focus:border-[#F04E23] transition-colors"
        />
        <div className="flex items-center gap-2 shrink-0">
          {loading && (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="min-h-[46px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1"
            >
              <XCircle className="w-4 h-4" />
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={loading || prompt.trim().length < 3}
            className="min-h-[46px] px-5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:border-[var(--alba-accent)] active:scale-[0.98] transition-all duration-150 disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {loading ? 'Analizando...' : 'Consultar'}
          </button>
        </div>
      </form>

      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-[var(--alba-status-danger)]">{errorMsg}</p>
      )}

      {response && (
        <div className="pt-4 border-t border-[var(--alba-hairline)] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-semibold text-[#0F1115] dark:text-zinc-200">
              {response.sourceMode === 'gemini_hybrid'
                ? 'Gemini Híbrido · Validación Determinística'
                : 'Motor Determinístico Local'}
            </span>
          </div>
          {response.sourceMode === 'local_deterministic' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              {response.honestNotice}
            </div>
          )}
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#F04E23] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#0F1115] dark:text-zinc-100 leading-relaxed whitespace-pre-line">
              {response.answer}
            </p>
          </div>

          {response.groundedFactsUsed.length > 0 && (
            <p className="text-xs font-mono-num text-zinc-500 dark:text-zinc-400">
              Datos usados: {response.groundedFactsUsed.join(' · ')}
            </p>
          )}

          {response.suggestedActions.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {response.suggestedActions.map((act, idx) => (
                <button
                  key={`${act.type}-${idx}`}
                  type="button"
                  onClick={() => handleSuggestedAction(act)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#F04E23]/10 border border-[#F04E23]/30 text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5 hover:bg-[#F04E23] hover:text-white transition-colors"
                >
                  <span>{act.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          )}

          {response.missingDataNotices.length > 0 && (
            <div className="rounded-xl bg-amber-500/[0.08] border border-amber-500/25 p-3 space-y-1">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Datos faltantes para mayor precisión
              </p>
              <ul className="list-disc pl-4 text-xs text-amber-800 dark:text-amber-200 space-y-0.5">
                {response.missingDataNotices.map((warn) => (
                  <li key={warn}>{warn}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-zinc-500 dark:text-zinc-400 inline-flex items-start gap-1.5 leading-relaxed pt-1">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
        Orientación informativa basada exclusivamente en tus registros guardados. No constituye consejo médico ni diagnóstico clínico.
      </p>
    </section>
  );
};
