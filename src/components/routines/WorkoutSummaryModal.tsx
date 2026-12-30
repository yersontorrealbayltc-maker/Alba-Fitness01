import React, { useMemo, useState } from 'react';
import {
  Check,
  MessageSquare,
  Share2,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { WeightUnit, WorkoutRoutine } from '../../types';
import { formatWeightUnit } from '../../utils/i18n';
import {
  DoubleProgressionSuggestion,
  InstantPrResult,
} from '../../utils/progressiveOverloadEngine';

export interface SessionAchievedPr {
  exerciseName: string;
  pr: InstantPrResult;
}

export interface WorkoutSummaryModalProps {
  routine: WorkoutRoutine;
  elapsedMinutes: number;
  completedSetsCount: number;
  totalSetsCount: number;
  totalVolumeKg: number;
  achievedPrs: SessionAchievedPr[];
  suggestions: DoubleProgressionSuggestion[];
  weightUnit?: WeightUnit;
  onUpdateRoutineTitle?: (newTitle: string) => Promise<void>;
  onApplyProgression?: (
    accepted: Array<{ exerciseId: string; weightKg: number; reps: string }>
  ) => Promise<void>;
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
  onClose: () => void;
}

export const WorkoutSummaryModal: React.FC<WorkoutSummaryModalProps> = ({
  routine,
  elapsedMinutes,
  completedSetsCount,
  totalSetsCount,
  totalVolumeKg,
  achievedPrs,
  suggestions,
  weightUnit = 'kg',
  onUpdateRoutineTitle,
  onApplyProgression,
  onShareToCommunity,
  onShareToChat,
  onClose,
}) => {
  const [editableTitle, setEditableTitle] = useState(routine.title);
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleSaved, setTitleSaved] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const s of suggestions) {
      if (s.readyToProgress) map[s.exerciseId] = true;
    }
    return map;
  });
  const [customWeights, setCustomWeights] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const s of suggestions) {
      map[s.exerciseId] = s.suggestedWeightKg;
    }
    return map;
  });
  const [applyingProgression, setApplyingProgression] = useState(false);
  const [progressionApplied, setProgressionApplied] = useState(false);

  // Explicit per-field privacy toggles for Alba Social (user decides 100% what gets shared)
  const [shareIncludeDuration, setShareIncludeDuration] = useState(true);
  const [shareIncludeExercises, setShareIncludeExercises] = useState(true);
  const [shareIncludeVolume, setShareIncludeVolume] = useState(false);
  const [shareIncludePrs, setShareIncludePrs] = useState(achievedPrs.length > 0);
  const [shareIncludeProgression, setShareIncludeProgression] = useState(true);

  const shareSummaryText = useMemo(() => {
    const title = editableTitle || routine.title;
    const headerParts: string[] = [`Completé "${title}"`];
    if (shareIncludeDuration) {
      headerParts.push(`en ${elapsedMinutes} min`);
    }
    const metaParts: string[] = [`${completedSetsCount}/${totalSetsCount} series`];
    if (shareIncludeVolume && totalVolumeKg > 0) {
      metaParts.push(`${formatWeightUnit(totalVolumeKg, weightUnit, 0)} movidos`);
    }

    const exerciseNames = routine.exercises
      .slice(0, 4)
      .map((ex) => ex.name)
      .join(', ');
    const moreCount = Math.max(0, routine.exercises.length - 4);
    const exercisesLine =
      shareIncludeExercises && exerciseNames
        ? `\nEjercicios: ${exerciseNames}${moreCount > 0 ? ` (+${moreCount} más)` : ''}.`
        : '';
    const prDetails =
      shareIncludePrs && achievedPrs.length > 0
        ? `\nPRs hoy: ${achievedPrs
            .slice(0, 3)
            .map((item) => `${item.exerciseName} (${item.pr.valueLabel} ${item.pr.deltaLabel})`)
            .join(' · ')}.`
        : '';
    const readyProgressions = suggestions.filter((s) => s.readyToProgress).length;
    const progressLine =
      shareIncludeProgression && readyProgressions > 0
        ? `\nProgreso: ${readyProgressions} ejercicio${readyProgressions === 1 ? '' : 's'} listo${readyProgressions === 1 ? '' : 's'} para progresar.`
        : '';

    return `${headerParts.join(' ')} · ${metaParts.join(' · ')}.${exercisesLine}${prDetails}${progressLine}`;
  }, [
    achievedPrs,
    completedSetsCount,
    editableTitle,
    elapsedMinutes,
    routine.exercises,
    routine.title,
    shareIncludeDuration,
    shareIncludeExercises,
    shareIncludeProgression,
    shareIncludePrs,
    shareIncludeVolume,
    suggestions,
    totalSetsCount,
    totalVolumeKg,
    weightUnit,
  ]);

  const handleSaveTitle = async () => {
    const trimmed = editableTitle.trim();
    if (!trimmed || trimmed === routine.title || !onUpdateRoutineTitle) return;
    setSavingTitle(true);
    try {
      await onUpdateRoutineTitle(trimmed);
      setTitleSaved(true);
    } finally {
      setSavingTitle(false);
    }
  };

  const handleApplyProgression = async () => {
    if (!onApplyProgression || applyingProgression) return;
    const accepted = suggestions
      .filter((s) => selectedIds[s.exerciseId])
      .map((s) => ({
        exerciseId: s.exerciseId,
        weightKg: customWeights[s.exerciseId] ?? s.suggestedWeightKg,
        reps: s.suggestedReps,
      }));
    if (accepted.length === 0) return;
    setApplyingProgression(true);
    try {
      await onApplyProgression(accepted);
      setProgressionApplied(true);
    } finally {
      setApplyingProgression(false);
    }
  };

  const selectedCount = suggestions.filter((s) => selectedIds[s.exerciseId]).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 md:backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Resumen de entrenamiento"
    >
      <div className="w-full max-w-xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline-strong)] p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
        <div className="w-10 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto md:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              Sesión completada
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={editableTitle}
                onChange={(e) => {
                  setEditableTitle(e.target.value);
                  setTitleSaved(false);
                }}
                maxLength={80}
                aria-label="Título de la sesión"
                className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 font-display text-base sm:text-lg font-extrabold text-[var(--alba-ink)]"
              />
              {onUpdateRoutineTitle && editableTitle.trim() !== routine.title && (
                <button
                  type="button"
                  disabled={savingTitle}
                  onClick={() => void handleSaveTitle()}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-bold shrink-0"
                >
                  {savingTitle ? '...' : 'Guardar'}
                </button>
              )}
            </div>
            {titleSaved && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Nombre actualizado en tu rutina.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resumen"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Duración</p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {elapsedMinutes} min
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Series</p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {completedSetsCount}/{totalSetsCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Tonelaje</p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-ink)]">
              {formatWeightUnit(totalVolumeKg, weightUnit, 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-accent)]/10 border border-[var(--alba-accent)]/25 p-3">
            <p className="text-xs text-[var(--alba-accent)] font-semibold">Récords</p>
            <p className="font-mono-num text-lg font-extrabold text-[var(--alba-accent)]">
              {achievedPrs.length} PR
            </p>
          </div>
        </div>

        {/* Achieved Instant PRs */}
        {achievedPrs.length > 0 && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] p-4 space-y-2">
            <p className="text-xs font-extrabold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5">
              <Trophy className="w-4 h-4" />
              Récords personales superados hoy
            </p>
            <div className="space-y-1.5">
              {achievedPrs.map((item, idx) => (
                <div
                  key={`${item.exerciseName}-${idx}`}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[var(--alba-ink)] truncate">
                    {item.exerciseName}
                  </span>
                  <span className="font-mono-num font-bold text-amber-700 dark:text-amber-300 shrink-0">
                    {item.pr.valueLabel} ({item.pr.deltaLabel})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Double Progression Suggestions */}
        {suggestions.length > 0 && (
          <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[var(--alba-accent)]" />
                Doble Progresión para tu próxima sesión
              </p>
              <Sparkles className="w-4 h-4 text-[var(--alba-accent)]" />
            </div>
            <div className="space-y-2">
              {suggestions.map((s) => {
                const checked = Boolean(selectedIds[s.exerciseId]);
                const targetWeight = customWeights[s.exerciseId] ?? s.suggestedWeightKg;
                return (
                  <div
                    key={s.exerciseId}
                    className="rounded-xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedIds((prev) => ({
                              ...prev,
                              [s.exerciseId]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 accent-[var(--alba-accent)]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--alba-ink)] truncate">
                            {s.exerciseName}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {s.reason}
                          </p>
                        </div>
                      </label>

                      {s.suggestedWeightKg > 0 && (
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={500}
                            aria-label={`Nuevo peso sugerido para ${s.exerciseName}`}
                            value={targetWeight}
                            onChange={(e) =>
                              setCustomWeights((prev) => ({
                                ...prev,
                                [s.exerciseId]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-16 min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-transparent text-center text-xs font-mono-num font-bold"
                          />
                          <span className="text-xs text-zinc-500">kg</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {onApplyProgression && (
              <button
                type="button"
                disabled={selectedCount === 0 || applyingProgression || progressionApplied}
                onClick={() => void handleApplyProgression()}
                className="w-full min-h-[44px] rounded-xl bg-[var(--alba-accent)] text-white text-xs font-extrabold disabled:opacity-50 hover:bg-[var(--alba-accent-hover)] transition-colors"
              >
                {progressionApplied
                  ? 'Progresión aplicada a la rutina'
                  : applyingProgression
                  ? 'Actualizando rutina...'
                  : `Aplicar a rutina (${selectedCount})`}
              </button>
            )}
          </div>
        )}

        {/* Smart Athletic Card Preview + Explicit Privacy Controls for Alba Social */}
        {onShareToCommunity && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-2">
              <p className="text-xs font-bold text-[var(--alba-ink)]">
                Elige exactamente qué compartir (nada se publica en automático)
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareIncludeDuration}
                    onChange={(e) => setShareIncludeDuration(e.target.checked)}
                    className="accent-[var(--alba-accent)]"
                  />
                  <span>Duración</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareIncludeExercises}
                    onChange={(e) => setShareIncludeExercises(e.target.checked)}
                    className="accent-[var(--alba-accent)]"
                  />
                  <span>Ejercicios</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareIncludeVolume}
                    onChange={(e) => setShareIncludeVolume(e.target.checked)}
                    className="accent-[var(--alba-accent)]"
                  />
                  <span>Tonelaje ({formatWeightUnit(totalVolumeKg, weightUnit, 0)})</span>
                </label>
                {achievedPrs.length > 0 && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareIncludePrs}
                      onChange={(e) => setShareIncludePrs(e.target.checked)}
                      className="accent-[var(--alba-accent)]"
                    />
                    <span>PRs ({achievedPrs.length})</span>
                  </label>
                )}
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareIncludeProgression}
                    onChange={(e) => setShareIncludeProgression(e.target.checked)}
                    className="accent-[var(--alba-accent)]"
                  />
                  <span>Progresión</span>
                </label>
              </div>
            </div>

            <div className="alba-hero-surface rounded-2xl p-4 text-white space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--alba-accent)]">
                  Vista previa · Tarjeta Alba Social
                </p>
                <span className="font-mono-num text-xs text-zinc-400">
                  {shareIncludeDuration ? `${elapsedMinutes} min · ` : ''}
                  {completedSetsCount}/{totalSetsCount} series
                </span>
              </div>
              <p className="font-display text-base font-bold text-white truncate">
                {editableTitle || routine.title}
              </p>
              {shareIncludeExercises && (
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {routine.exercises
                    .slice(0, 3)
                    .map((e) => e.name)
                    .join(' · ')}
                  {routine.exercises.length > 3 ? ` (+${routine.exercises.length - 3})` : ''}
                </p>
              )}
              {(shareIncludeVolume || (shareIncludePrs && achievedPrs.length > 0)) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-white/10 text-xs font-mono-num text-zinc-300">
                  {shareIncludeVolume && (
                    <span>{formatWeightUnit(totalVolumeKg, weightUnit, 0)} volumen</span>
                  )}
                  {shareIncludePrs && achievedPrs.length > 0 && (
                    <span className="text-amber-300 font-semibold">
                      {achievedPrs.length} PR{achievedPrs.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Share & Finish */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--alba-hairline)]">
          <div className="flex flex-wrap items-center gap-2">
            {onShareToCommunity && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShareToCommunity(shareSummaryText);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--alba-accent-hover)] transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                Compartir en Alba Social
              </button>
            )}
            {onShareToChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShareToChat(shareSummaryText);
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[var(--alba-accent)]" />
                Enviar por chat
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-extrabold"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
};
