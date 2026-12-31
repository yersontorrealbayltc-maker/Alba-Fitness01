import React, { useState } from 'react';
import { Award, Edit3, Trash2 } from 'lucide-react';
import {
  ATHLETE_MARK_TIER_LABELS,
  type AthleteMarkTier,
  type AthletePerformanceMark,
} from '../../trainingEngine/athletePerformanceProfile';

interface AthletePerformanceMarksPanelProps {
  marks: AthletePerformanceMark[];
  onUpdateMark: (markId: string, patch: { value: number; label: string }) => void;
  onDeleteMark: (markId: string) => void;
}

const TIER_ORDER: AthleteMarkTier[] = ['demonstrated', 'training', 'estimate'];

export const AthletePerformanceMarksPanel: React.FC<AthletePerformanceMarksPanelProps> = ({
  marks,
  onUpdateMark,
  onDeleteMark,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState<string>('');
  const [draftLabel, setDraftLabel] = useState<string>('');

  if (marks.length === 0) return null;

  const startEdit = (mark: AthletePerformanceMark) => {
    setEditingId(mark.id);
    setDraftValue(String(mark.value));
    setDraftLabel(mark.label);
  };

  const commitEdit = (mark: AthletePerformanceMark) => {
    const parsed = Number(draftValue);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onUpdateMark(mark.id, {
      value: parsed,
      label: draftLabel.trim() || mark.label,
    });
    setEditingId(null);
  };

  return (
    <section
      aria-label="Perfil de marcas del atleta en tres niveles"
      className="rounded-[var(--alba-radius-lg)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <Award className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
        <h3 className="text-sm font-bold text-[var(--alba-ink)]">
          Perfil de marcas del atleta ({marks.length})
        </h3>
      </div>

      {TIER_ORDER.map((tier) => {
        const tierMarks = marks.filter((m) => m.tier === tier);
        if (tierMarks.length === 0) return null;
        return (
          <div key={tier} className="space-y-2">
            <p className="text-xs font-bold text-[var(--alba-ink-secondary)]">
              {ATHLETE_MARK_TIER_LABELS[tier]} ({tierMarks.length})
            </p>
            <div className="space-y-2">
              {tierMarks.map((mark) => {
                const isEditing = editingId === mark.id;
                return (
                  <div
                    key={mark.id}
                    className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="number"
                            aria-label={`Editar valor de ${mark.exerciseOrActivity}`}
                            value={draftValue}
                            onChange={(e) => setDraftValue(e.target.value)}
                            className="min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
                          />
                          <input
                            type="text"
                            aria-label={`Editar etiqueta de ${mark.exerciseOrActivity}`}
                            value={draftLabel}
                            onChange={(e) => setDraftLabel(e.target.value)}
                            className="min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => commitEdit(mark)}
                            className="min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] bg-[var(--alba-accent)] text-white text-xs font-bold"
                          >
                            Guardar cambio
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink-secondary)]"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-bold text-[var(--alba-ink)]">
                            {mark.label}
                          </p>
                          <p className="text-xs text-[var(--alba-ink-muted)]">
                            {mark.dateKey} ·{' '}
                            {mark.captureSource === 'declarada_por_atleta'
                              ? 'Declarada por atleta'
                              : 'Registrada en sesión'}
                            {mark.isEstimate ? ' · Estimación (no es récord)' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Editar marca ${mark.label}`}
                            onClick={() => startEdit(mark)}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Borrar marca ${mark.label}`}
                            onClick={() => onDeleteMark(mark.id)}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
};
