import React from 'react';
import { SlidersHorizontal, Sparkles, X } from 'lucide-react';

interface CreatePlanChooserModalProps {
  open: boolean;
  onClose: () => void;
  onChooseAi: () => void;
  onChooseManual: () => void;
}

export const CreatePlanChooserModal: React.FC<CreatePlanChooserModalProps> = ({
  open,
  onClose,
  onChooseAi,
  onChooseManual,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-plan-chooser-title"
      data-testid="create-plan-chooser-modal"
      className="alba-backdrop-enter fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-3 sm:p-4"
    >
      <div className="alba-modal-enter w-full max-w-md rounded-[var(--alba-radius-lg)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] shadow-[var(--alba-shadow-card)] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="create-plan-chooser-title"
              className="font-display text-lg font-extrabold text-[var(--alba-ink)]"
            >
              Crear plan
            </h2>
            <p className="text-xs text-[var(--alba-ink-secondary)]">
              Elige cómo quieres armar tu próximo plan de entrenamiento.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar selector de creación"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            data-testid="create-plan-option-ai"
            onClick={() => {
              onClose();
              onChooseAi();
            }}
            className="w-full min-h-[64px] p-4 rounded-[var(--alba-radius-md)] bg-[var(--alba-accent)] text-white text-left flex items-start gap-3 transition-opacity duration-200 hover:opacity-95"
          >
            <Sparkles className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="block text-sm font-bold">Que Alba lo haga</span>
              <span className="block text-xs opacity-90">
                Objetivos y prioridad, deporte y nivel, días, tiempo, equipo, dolor o lesiones, revisión y guardado.
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="create-plan-option-manual"
            onClick={() => {
              onClose();
              onChooseManual();
            }}
            className="w-full min-h-[64px] p-4 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] text-left flex items-start gap-3 transition-colors duration-200 hover:border-[var(--alba-accent)]"
          >
            <SlidersHorizontal className="w-5 h-5 text-[var(--alba-accent)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="block text-sm font-bold text-[var(--alba-ink)]">Hacerlo yo</span>
              <span className="block text-xs text-[var(--alba-ink-secondary)]">
                Constructor manual con ejercicios, series, reps, RIR, descansos y análisis de equilibrio.
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
