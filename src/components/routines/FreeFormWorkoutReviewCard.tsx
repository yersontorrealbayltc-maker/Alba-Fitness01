import React from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Trash2 } from 'lucide-react';
import {
  FREE_FORM_FORMAT_LABELS,
  recomputeFreeFormWorkoutDraft,
  type FreeFormExerciseEntry,
  type FreeFormWeightScope,
  type FreeFormWeightUnit,
  type FreeFormWorkoutDraft,
  type FreeFormWorkoutFormat,
} from '../../trainingEngine/freeFormWorkoutParser';
import type { JointLoadZone } from '../../trainingEngine/unifiedEngine/types';
import {
  ATHLETE_MARK_TIER_LABELS,
  type AthletePerformanceMark,
  type AthleteProfileEngineGuidance,
} from '../../trainingEngine/athletePerformanceProfile';
import type { WorkoutRoutine } from '../../types';

interface FreeFormWorkoutReviewCardProps {
  draft: FreeFormWorkoutDraft;
  modalityLabel?: string;
  proposedMarks?: AthletePerformanceMark[];
  engineGuidance?: AthleteProfileEngineGuidance;
  todayPlannedRoutine?: WorkoutRoutine | null;
  saving?: boolean;
  savedSuccess?: boolean;
  saveError?: string;
  onChangeDraft: (next: FreeFormWorkoutDraft) => void;
  onConfirmOutlierMark?: (markId: string) => void;
  onSave: () => void;
  onDismiss: () => void;
}

const ZONE_LABELS: Record<JointLoadZone, string> = {
  hombro: 'Hombro',
  codo: 'Codo',
  muneca: 'Muñeca',
  rodilla: 'Rodilla',
  espalda_baja: 'Espalda baja',
};

export const FreeFormWorkoutReviewCard: React.FC<FreeFormWorkoutReviewCardProps> = ({
  draft,
  modalityLabel,
  proposedMarks = [],
  engineGuidance,
  todayPlannedRoutine,
  saving = false,
  savedSuccess = false,
  saveError = '',
  onChangeDraft,
  onConfirmOutlierMark,
  onSave,
  onDismiss,
}) => {
  const updateDraft = (patch: Partial<FreeFormWorkoutDraft>) => {
    const merged: FreeFormWorkoutDraft = {
      ...draft,
      ...patch,
      isDuplicateOfToday: false,
      duplicateReason: null,
    };
    onChangeDraft(recomputeFreeFormWorkoutDraft(merged, todayPlannedRoutine));
  };

  const updateExercise = (exId: string, patch: Partial<FreeFormExerciseEntry>) => {
    const nextExercises = draft.exercises.map((ex) =>
      ex.id === exId ? { ...ex, ...patch } : ex
    );
    updateDraft({ exercises: nextExercises });
  };

  const removeExercise = (exId: string) => {
    const nextExercises = draft.exercises.filter((ex) => ex.id !== exId);
    updateDraft({ exercises: nextExercises });
  };

  const handleAnswerClarification = (
    kind: 'format' | 'weight_scope' | 'incomplete_round',
    value: string,
    targetExerciseId?: string
  ) => {
    if (kind === 'format') {
      updateDraft({ format: value as FreeFormWorkoutFormat });
    } else if (kind === 'weight_scope' && targetExerciseId) {
      updateExercise(targetExerciseId, { weightScope: value as FreeFormWeightScope });
    } else if (kind === 'incomplete_round') {
      updateDraft({ hasIncompleteRound: false, incompleteRoundNote: '' });
    }
  };

  const hasBlockingClarifications = draft.clarifications.some(
    (q) => q.kind === 'format' || q.kind === 'weight_scope'
  );
  const hasUnconfirmedOutlier = proposedMarks.some(
    (m) => m.requiresOutlierConfirmation && !m.confirmedByUser
  );
  const canSave =
    !saving &&
    !savedSuccess &&
    !draft.isDuplicateOfToday &&
    !hasBlockingClarifications &&
    !hasUnconfirmedOutlier &&
    draft.exercises.length > 0 &&
    ((draft.durationMinutes ?? 0) > 0 || proposedMarks.length > 0);

  const activeMuscles = Object.entries(draft.loadEstimate.muscleLoad).filter(
    ([, val]) => val > 0
  );
  const activeZones = (Object.entries(draft.loadEstimate.zoneLoad) as Array<[JointLoadZone, number]>).filter(
    ([, val]) => val > 0
  );

  return (
    <section
      aria-label="Tarjeta editable de entrenamiento libre"
      className="rounded-[var(--alba-radius-lg)] border border-[var(--alba-accent)] bg-[var(--alba-surface)] p-4 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--alba-radius-sm)] bg-[var(--alba-accent)] text-white text-xs font-bold">
              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
              Entrenamiento libre
            </span>
            <span className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
              Sustituye hoy · No marca la rutina planificada
            </span>
          </div>
          <p className="text-xs text-[var(--alba-ink-muted)]">
            Revisa y edita antes de guardar. Los totales se calculan por código y no se deducen récords ni 1RM de circuitos.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[44px] px-3 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-[var(--alba-ink-secondary)]"
        >
          Descartar
        </button>
      </div>

      {/* Aviso de mensaje repetido / duplicado */}
      {draft.isDuplicateOfToday && draft.duplicateReason && (
        <div
          role="alert"
          className="rounded-[var(--alba-radius-md)] border border-[var(--alba-warning)] bg-[var(--alba-surface-subtle)] p-3 flex items-start gap-2 text-xs text-[var(--alba-warning)]"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{draft.duplicateReason}</span>
        </div>
      )}

      {/* Preguntas mínimas solo si cambian el registro */}
      {draft.clarifications.length > 0 && (
        <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-accent)] bg-[var(--alba-surface-subtle)] p-3 space-y-3">
          <p className="text-xs font-bold text-[var(--alba-ink)]">
            Confirma solo lo necesario antes de guardar:
          </p>
          {draft.clarifications.map((q) => (
            <div key={q.id} className="space-y-2">
              <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">{q.prompt}</p>
              <div className="flex flex-wrap gap-2">
                {q.options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleAnswerClarification(q.kind, opt.value, q.targetExerciseId)}
                    className="min-h-[44px] px-3 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] transition-colors duration-200"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Datos generales editables */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--alba-ink-secondary)]">Formato</span>
          <select
            aria-label="Formato del entrenamiento"
            value={draft.format}
            onChange={(e) => updateDraft({ format: e.target.value as FreeFormWorkoutFormat })}
            className="w-full min-h-[44px] rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
          >
            {(Object.keys(FREE_FORM_FORMAT_LABELS) as FreeFormWorkoutFormat[]).map((fmt) => (
              <option key={fmt} value={fmt}>
                {FREE_FORM_FORMAT_LABELS[fmt]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--alba-ink-secondary)]">Duración (min)</span>
          <input
            type="number"
            min={1}
            max={240}
            aria-label="Duración en minutos"
            value={draft.durationMinutes ?? ''}
            onChange={(e) =>
              updateDraft({
                durationMinutes: e.target.value ? Math.max(1, Number(e.target.value)) : null,
              })
            }
            className="w-full min-h-[44px] rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--alba-ink-secondary)]">Rondas completas</span>
          <input
            type="number"
            min={1}
            max={100}
            aria-label="Rondas completas"
            value={draft.completedRounds}
            onChange={(e) =>
              updateDraft({ completedRounds: Math.max(1, Number(e.target.value) || 1) })
            }
            className="w-full min-h-[44px] rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
          />
        </label>
      </div>

      {draft.incompleteRoundNote && (
        <p className="text-xs text-[var(--alba-ink-secondary)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] rounded-[var(--alba-radius-sm)] px-3 py-2">
          {draft.incompleteRoundNote}
        </p>
      )}

      {/* Ejercicios editables con totales calculados por código */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[var(--alba-ink)]">
            Ejercicios ({draft.totals.totalExercises}) · Total: {draft.totals.totalReps} reps
          </p>
          {draft.totals.estimatedTonnageKg !== null && (
            <span className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
              Volumen con carga: {draft.totals.estimatedTonnageKg} kg
            </span>
          )}
        </div>

        <div className="space-y-2">
          {draft.exercises.map((ex) => (
            <div
              key={ex.id}
              className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--alba-ink)] truncate">{ex.name}</p>
                  <p className="text-xs text-[var(--alba-ink-muted)]">
                    {ex.muscleGroup} · {ex.validatedInCatalog ? 'Validado en catálogo' : 'Ejercicio libre'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono-num font-bold text-[var(--alba-accent)]">
                    {ex.totalReps} reps
                  </span>
                  <button
                    type="button"
                    aria-label={`Quitar ${ex.name}`}
                    onClick={() => removeExercise(ex.id)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-[var(--alba-ink-muted)]">Reps/ronda</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    aria-label={`Reps por ronda de ${ex.name}`}
                    value={ex.repsPerRound}
                    onChange={(e) =>
                      updateExercise(ex.id, { repsPerRound: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-semibold text-[var(--alba-ink)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--alba-ink-muted)]">Extra parcial</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    aria-label={`Reps extra parcial de ${ex.name}`}
                    value={ex.extraPartialReps}
                    onChange={(e) =>
                      updateExercise(ex.id, {
                        extraPartialReps: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-semibold text-[var(--alba-ink)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--alba-ink-muted)]">Peso</span>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min={0}
                      max={500}
                      aria-label={`Peso de ${ex.name}`}
                      value={ex.weightValue ?? ''}
                      placeholder="0"
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        updateExercise(ex.id, {
                          weightValue: val,
                          weightScope:
                            val && val > 0
                              ? ex.weightScope === 'bodyweight'
                                ? 'total'
                                : ex.weightScope
                              : 'bodyweight',
                        });
                      }}
                      className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2 text-xs font-semibold text-[var(--alba-ink)]"
                    />
                    <select
                      aria-label={`Unidad de peso de ${ex.name}`}
                      value={ex.weightUnit}
                      onChange={(e) =>
                        updateExercise(ex.id, { weightUnit: e.target.value as FreeFormWeightUnit })
                      }
                      className="min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-1.5 text-xs font-semibold text-[var(--alba-ink)]"
                    >
                      <option value="lb">lb</option>
                      <option value="kg">kg</option>
                    </select>
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--alba-ink-muted)]">Tipo carga</span>
                  <select
                    aria-label={`Alcance del peso de ${ex.name}`}
                    value={ex.weightScope}
                    onChange={(e) =>
                      updateExercise(ex.id, { weightScope: e.target.value as FreeFormWeightScope })
                    }
                    className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2 text-xs font-semibold text-[var(--alba-ink)]"
                  >
                    <option value="bodyweight">Sin peso</option>
                    <option value="total">En total</option>
                    <option value="per_dumbbell">Por mancuerna</option>
                    <option value="ambiguous">Por confirmar</option>
                  </select>
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Esfuerzo (RPE 1-10) y Dolor (0-10) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--alba-ink-secondary)]">Esfuerzo (RPE 1–10)</span>
          <select
            aria-label="Esfuerzo RPE 1 a 10"
            value={draft.rpe1To10 ?? ''}
            onChange={(e) =>
              updateDraft({ rpe1To10: e.target.value ? Number(e.target.value) : null })
            }
            className="w-full min-h-[44px] rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
          >
            <option value="">Selecciona RPE...</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
              <option key={v} value={String(v)}>
                RPE {v}/10
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--alba-ink-secondary)]">Dolor (0–10)</span>
          <select
            aria-label="Nivel de dolor 0 a 10"
            value={String(draft.painScore0To10)}
            onChange={(e) => updateDraft({ painScore0To10: Number(e.target.value) })}
            className="w-full min-h-[44px] rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
          >
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
              <option key={v} value={String(v)}>
                {v === 0 ? '0/10 · Sin dolor' : v <= 3 ? `${v}/10 · Molestia leve` : `${v}/10 · Dolor alto`}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--alba-ink-secondary)]">Zona de dolor (opcional)</span>
          <select
            aria-label="Zona de dolor"
            value={draft.painZone}
            onChange={(e) => updateDraft({ painZone: e.target.value as JointLoadZone | '' })}
            className="w-full min-h-[44px] rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
          >
            <option value="">Ninguna</option>
            {(Object.keys(ZONE_LABELS) as JointLoadZone[]).map((z) => (
              <option key={z} value={z}>
                {ZONE_LABELS[z]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {draft.painScore0To10 > 3 && (
        <p role="alert" className="text-xs font-semibold text-[var(--alba-warning)]">
          Dolor &gt;3/10 reportado: evita cargar esa zona en los próximos días y consulta a un profesional si persiste.
        </p>
      )}

      {/* Estimación orientativa de carga por músculo y zona */}
      <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-1.5 text-xs">
        <p className="font-bold text-[var(--alba-ink)]">Carga orientativa por músculo y zona</p>
        <p className="text-[var(--alba-ink-muted)]">{draft.loadEstimate.disclaimer}</p>
        {activeMuscles.length > 0 && (
          <p className="text-[var(--alba-ink-secondary)]">
            <strong className="text-[var(--alba-ink)]">Músculos:</strong>{' '}
            {activeMuscles.map(([m, v]) => `${m} (~${v} eq)`).join(' · ')}
          </p>
        )}
        {activeZones.length > 0 && (
          <p className="text-[var(--alba-ink-secondary)]">
            <strong className="text-[var(--alba-ink)]">Zonas articulares:</strong>{' '}
            {activeZones.map(([z, v]) => `${ZONE_LABELS[z]} (~${v})`).join(' · ')}
          </p>
        )}
      </div>

      {/* Comparación con la rutina pendiente + propuesta de 2 días */}
      <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-2 text-xs">
        <p className="font-bold text-[var(--alba-ink)]">
          {draft.planComparison.plannedRoutineTitle
            ? `Comparación con tu rutina pendiente: ${draft.planComparison.plannedRoutineTitle}`
            : 'Propuesta de ajuste para los próximos 2 días'}
        </p>
        {draft.planComparison.coveredMuscles.length > 0 && (
          <p className="text-[var(--alba-ink-secondary)]">
            <strong className="text-[var(--alba-ink)]">Cubierto hoy:</strong>{' '}
            {draft.planComparison.coveredMuscles.join(', ')}
          </p>
        )}
        {draft.planComparison.missingMuscles.length > 0 && (
          <p className="text-[var(--alba-ink-secondary)]">
            <strong className="text-[var(--alba-ink)]">Pendiente / faltante:</strong>{' '}
            {draft.planComparison.missingMuscles.join(', ')}
          </p>
        )}
        <ul className="list-disc pl-4 space-y-1 text-[var(--alba-ink-secondary)]">
          {draft.planComparison.nextTwoDaysProposal.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <p className="text-[var(--alba-ink-muted)]">
          {draft.planComparison.requiresConfirmationNotice}
        </p>
      </div>

      {proposedMarks.length > 0 && (
        <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-[var(--alba-ink)]">
              Marcas a actualizar en tu perfil ({proposedMarks.length})
            </p>
            {modalityLabel && (
              <span className="font-semibold text-[var(--alba-accent)]">{modalityLabel}</span>
            )}
          </div>
          <div className="space-y-2">
            {proposedMarks.map((mark) => (
              <div
                key={mark.id}
                className="rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-2.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold text-[var(--alba-ink)]">
                    {ATHLETE_MARK_TIER_LABELS[mark.tier]}
                  </span>
                  <span className="text-[var(--alba-ink-muted)]">
                    {mark.dateKey} ·{' '}
                    {mark.captureSource === 'declarada_por_atleta'
                      ? 'Declarada por atleta'
                      : 'Registrada en sesión'}
                  </span>
                </div>
                <p className="text-[var(--alba-ink-secondary)]">{mark.label}</p>
                {mark.requiresOutlierConfirmation && !mark.confirmedByUser && (
                  <div
                    role="alert"
                    className="rounded-[var(--alba-radius-sm)] border border-[var(--alba-warning)] bg-[var(--alba-surface-subtle)] p-2 space-y-2"
                  >
                    <p className="font-semibold text-[var(--alba-warning)]">
                      {mark.outlierWarning ||
                        'Esta cifra supera ampliamente tu historial. Confirma antes de guardarla.'}
                    </p>
                    {onConfirmOutlierMark && (
                      <button
                        type="button"
                        onClick={() => onConfirmOutlierMark(mark.id)}
                        className="min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-bold"
                      >
                        Confirmar cifra real
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {engineGuidance && engineGuidance.adjustments.length > 0 && (
        <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-1.5 text-xs">
          <p className="font-bold text-[var(--alba-ink)]">
            Cómo usará el motor estos datos en tus próximos entrenamientos
          </p>
          <ul className="list-disc pl-4 space-y-1 text-[var(--alba-ink-secondary)]">
            {engineGuidance.adjustments.map((adj, idx) => (
              <li key={idx}>
                <strong className="text-[var(--alba-ink)]">{adj.summary}</strong>{' '}
                <span className="text-[var(--alba-ink-muted)]">{adj.dataUsedExplanation}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {saveError && (
        <p role="alert" className="text-xs font-semibold text-[var(--alba-error)]">
          {saveError}
        </p>
      )}

      {savedSuccess ? (
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--alba-success)]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Entrenamiento libre guardado en tu historial. Tu rutina planificada de hoy no se marcó como completada.
          </span>
        </div>
      ) : (
        <button
          type="button"
          disabled={!canSave}
          onClick={onSave}
          className="w-full min-h-[44px] px-4 rounded-[var(--alba-radius-md)] bg-[var(--alba-accent)] text-white text-xs font-bold transition-colors duration-200 disabled:opacity-50"
        >
          {saving
            ? 'Guardando entrenamiento libre...'
            : hasBlockingClarifications
              ? 'Responde las aclaraciones arriba para guardar'
              : hasUnconfirmedOutlier
                ? 'Confirma la cifra inusual arriba para guardar'
                : 'Guardar entrenamiento libre (sustituye hoy)'}
        </button>
      )}
    </section>
  );
};
