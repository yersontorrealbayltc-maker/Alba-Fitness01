import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarClock, Check, Copy, Loader2, X } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button, Card } from '../ui';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { MealSlotType, NutritionLog } from '../../types';
import type { PreviousDayCopySummary } from '../../utils/quickFoodLogger';

const SLOT_LABELS: Record<MealSlotType, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  cena: 'Cena',
  snack: 'Snack / Post-entreno',
};

interface CopyMealModalProps {
  mode: 'meal' | 'previous_day';
  logs: readonly NutritionLog[];
  previousDaySummary: PreviousDayCopySummary | null;
  defaultTargetSlot: MealSlotType;
  todayDateKey: string;
  copying: boolean;
  onClose: () => void;
  onConfirmCopyMeal: (sourceLog: NutritionLog, targetSlot: MealSlotType) => Promise<void>;
  onStageCopyMeal: (sourceLog: NutritionLog, targetSlot: MealSlotType) => void;
  onConfirmCopyPreviousDay: (summary: PreviousDayCopySummary) => Promise<void>;
}

export const CopyMealModal: React.FC<CopyMealModalProps> = ({
  mode,
  logs,
  previousDaySummary,
  defaultTargetSlot,
  todayDateKey,
  copying,
  onClose,
  onConfirmCopyMeal,
  onStageCopyMeal,
  onConfirmCopyPreviousDay,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [selectedMealId, setSelectedMealId] = useState<string>(logs[0]?.id || '');
  const [targetSlot, setTargetSlot] = useState<MealSlotType>(defaultTargetSlot);

  useEffect(() => {
    if (!logs.some((l) => l.id === selectedMealId) && logs[0]) {
      setSelectedMealId(logs[0].id);
    }
  }, [logs, selectedMealId]);

  const selectedMeal = logs.find((l) => l.id === selectedMealId) || logs[0] || null;

  return (
    <motion.div
      data-testid="copy-meal-preview-modal"
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? { duration: 0.01 } : { duration: 0.2 }}
    >
      <Card
        padding="md"
        className="border-[#F04E23]/35 bg-[var(--alba-surface)] space-y-4 shadow-md"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-2`}>
              {mode === 'previous_day' ? (
                <>
                  <CalendarClock className="w-4 h-4 text-[#F04E23] shrink-0" />
                  Vista previa: Copiar día anterior a hoy ({todayDateKey})
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#F04E23] shrink-0" />
                  Vista previa: Copiar comida a hoy ({todayDateKey})
                </>
              )}
            </h4>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Revisa los alimentos y macros antes de confirmar. Nada se guarda hasta que pulses confirmar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista previa de copia"
            className="min-h-[48px] min-w-[48px] rounded-xl text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'previous_day' ? (
          previousDaySummary ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] p-3 flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  Origen: {previousDaySummary.isYesterday ? 'Ayer' : 'Último día registrado'} ({previousDaySummary.sourceDateKey}) ·{' '}
                  {previousDaySummary.entries.length}{' '}
                  {previousDaySummary.entries.length === 1 ? 'comida' : 'comidas'}
                </span>
                <span className="text-xs font-mono-num font-bold text-[#F04E23]">
                  {previousDaySummary.totals.caloriesKcal} kcal · P {previousDaySummary.totals.proteinG}g · C{' '}
                  {previousDaySummary.totals.carbsG}g · G {previousDaySummary.totals.fatG}g
                </span>
              </div>

              <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {previousDaySummary.entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-xl border border-[var(--alba-hairline)] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                        {SLOT_LABELS[entry.mealSlot]} · {entry.dishTitle}
                      </p>
                      <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
                        {entry.items.map((it) => `${it.name} (${it.grams}g)`).join(', ')}
                      </p>
                    </div>
                    <span className="text-xs font-mono-num font-semibold text-[var(--alba-ink)] shrink-0">
                      {Math.round(entry.totalCalories)} kcal
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--alba-hairline)]">
                <Button variant="secondary" onClick={onClose} className="min-h-[48px]">
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  disabled={copying}
                  onClick={() => void onConfirmCopyPreviousDay(previousDaySummary)}
                  leftIcon={copying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  className="min-h-[48px]"
                >
                  Confirmar y copiar día
                </Button>
              </div>
            </div>
          ) : (
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              No hay comidas registradas en días anteriores para copiar.
            </p>
          )
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="copy-meal-source-select"
                  className={`block text-xs font-semibold ${ALBA_CLASSES.textSecondary} mb-1`}
                >
                  Comida a copiar
                </label>
                <select
                  id="copy-meal-source-select"
                  value={selectedMeal?.id || ''}
                  onChange={(e) => setSelectedMealId(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
                >
                  {logs.slice(0, 20).map((log) => (
                    <option key={log.id} value={log.id}>
                      {log.dateKey} · {SLOT_LABELS[log.mealSlot]} — {log.dishTitle} ({Math.round(log.totalCalories)} kcal)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="copy-meal-target-slot"
                  className={`block text-xs font-semibold ${ALBA_CLASSES.textSecondary} mb-1`}
                >
                  Copiar en la franja de hoy
                </label>
                <select
                  id="copy-meal-target-slot"
                  value={targetSlot}
                  onChange={(e) => setTargetSlot(e.target.value as MealSlotType)}
                  className="w-full min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
                >
                  {Object.entries(SLOT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedMeal && (
              <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                    {selectedMeal.dishTitle}
                  </p>
                  <span className="text-xs font-mono-num font-bold text-[#F04E23]">
                    {Math.round(selectedMeal.totalCalories)} kcal · P {Math.round(selectedMeal.totalProteinG)}g · C{' '}
                    {Math.round(selectedMeal.totalCarbsG)}g · G {Math.round(selectedMeal.totalFatG)}g
                  </span>
                </div>
                <ul className="space-y-1 text-xs text-[var(--alba-ink-secondary)]">
                  {selectedMeal.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{item.name}</span>
                      <span className="font-mono-num shrink-0">
                        {item.grams} g · {Math.round(item.caloriesKcal)} kcal
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--alba-hairline)]">
              <Button variant="secondary" onClick={onClose} className="min-h-[48px]">
                Cancelar
              </Button>
              {selectedMeal && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => onStageCopyMeal(selectedMeal, targetSlot)}
                    className="min-h-[48px]"
                  >
                    Editar antes de guardar
                  </Button>
                  <Button
                    variant="primary"
                    disabled={copying}
                    onClick={() => void onConfirmCopyMeal(selectedMeal, targetSlot)}
                    leftIcon={copying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    className="min-h-[48px]"
                  >
                    Confirmar y copiar comida
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Card>
    </motion.div>
  );
};
