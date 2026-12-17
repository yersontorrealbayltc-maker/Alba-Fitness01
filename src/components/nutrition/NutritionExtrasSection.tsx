import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Clock,
  FlaskConical,
  Pill,
  Play,
  Square,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button, Card } from '../ui';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { BiologicalSex, FoodNutritionItem } from '../../types';
import {
  computeDailyMicronutrientsSummary,
  computeFastingTimerSnapshot,
  FASTING_HEALTH_DISCLAIMER,
  FASTING_PROTOCOL_HOURS,
  isSupplementReminderDue,
  readFastingState,
  readSupplementsState,
  saveFastingState,
  saveSupplementsState,
  SUPPLEMENTS_DISCLAIMER,
  toggleSupplementEnabled,
  toggleSupplementTakenOnDate,
  updateSupplementReminder,
  type FastingProtocolId,
  type IntermittentFastingState,
  type SupplementsTrackerState,
} from '../../utils/nutritionExtrasEngine';

export interface NutritionExtrasSectionProps {
  userId: string;
  dateKey: string;
  todayFoodItems: FoodNutritionItem[];
  sex?: BiologicalSex;
  referenceDate?: Date;
}

const FASTING_PROTOCOLS: readonly FastingProtocolId[] = ['12:12', '14:10', '16:8'];

export const NutritionExtrasSection: React.FC<NutritionExtrasSectionProps> = ({
  userId,
  dateKey,
  todayFoodItems,
  sex,
  referenceDate,
}) => {
  const reducedMotion = useReducedMotionPreference();

  const [supplements, setSupplements] = useState<SupplementsTrackerState>(() =>
    readSupplementsState(userId)
  );
  const [fasting, setFasting] = useState<IntermittentFastingState>(() =>
    readFastingState(userId)
  );
  const [nowMs, setNowMs] = useState<number>(() =>
    referenceDate ? referenceDate.getTime() : Date.now()
  );

  useEffect(() => {
    setSupplements(readSupplementsState(userId));
    setFasting(readFastingState(userId));
  }, [userId]);

  useEffect(() => {
    if (!fasting.enabled || fasting.activeFastStartedAtMs === null) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [fasting.enabled, fasting.activeFastStartedAtMs]);

  const micronutrients = useMemo(
    () => computeDailyMicronutrientsSummary(todayFoodItems, sex),
    [todayFoodItems, sex]
  );

  const fastingSnapshot = useMemo(
    () => computeFastingTimerSnapshot(fasting, nowMs),
    [fasting, nowMs]
  );

  const updateSupplements = (
    updater: (prev: SupplementsTrackerState) => SupplementsTrackerState
  ) => {
    setSupplements((prev) => {
      const next = updater(prev);
      saveSupplementsState(userId, next);
      return next;
    });
  };

  const updateFasting = (
    updater: (prev: IntermittentFastingState) => IntermittentFastingState
  ) => {
    setFasting((prev) => {
      const next = updater(prev);
      saveFastingState(userId, next);
      return next;
    });
  };

  const nowForReminder = referenceDate ?? new Date(nowMs);

  return (
    <div className="space-y-5" data-testid="nutrition-extras-section">
      {/* 1. Key Micronutrients of the Day (USDA / label data when available) */}
      <Card padding="lg" className="space-y-4" data-testid="daily-micronutrients-card">
        <div className="space-y-1">
          <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
            <FlaskConical className="w-4 h-4 text-[#F04E23] shrink-0" />
            <span>Detalle del día · Micronutrientes clave</span>
          </p>
          <h4 className={`font-display text-base sm:text-lg font-extrabold ${ALBA_CLASSES.textPrimary}`}>
            Hierro, calcio, potasio, vitamina D y vitamina C
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {micronutrients.items.map((micro) => (
            <div
              key={micro.key}
              data-testid={`micro-item-${micro.key}`}
              data-has-data={micro.hasData ? 'true' : 'false'}
              className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-1.5 min-w-0"
            >
              <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>{micro.label}</p>
              <p
                className={`text-xs sm:text-sm font-mono-num font-extrabold ${
                  micro.hasData ? 'text-[#F04E23]' : ALBA_CLASSES.textMuted
                }`}
              >
                {micro.displayValue}
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>{micro.targetLabel}</p>
              <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full w-full origin-left rounded-full ${
                    micro.hasData ? 'bg-emerald-500' : 'bg-transparent'
                  } ${reducedMotion ? '' : 'transition-transform duration-500 ease-out'}`}
                  style={{ transform: `scaleX(${micro.pct !== null ? micro.pct / 100 : 0})` }}
                />
              </div>
            </div>
          ))}
        </div>

        <p className={`text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
          {micronutrients.disclaimer}
        </p>
      </Card>

      {/* 2. Optional Supplements Log (Creatine & Protein Powder) */}
      <Card padding="lg" className="space-y-4" data-testid="optional-supplements-card">
        <div className="space-y-1">
          <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
            <Pill className="w-4 h-4 text-[#F04E23] shrink-0" />
            <span>Suplementos (opcional)</span>
          </p>
          <h4 className={`font-display text-base sm:text-lg font-extrabold ${ALBA_CLASSES.textPrimary}`}>
            Registro de constancia y recordatorio
          </h4>
        </div>

        <div className="space-y-3">
          {supplements.items.map((supp) => {
            const takenToday = supp.takenDates.includes(dateKey);
            const reminderDue = isSupplementReminderDue(supp, dateKey, nowForReminder);

            return (
              <div
                key={supp.id}
                data-testid={`supplement-row-${supp.id}`}
                className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>{supp.name}</p>
                    <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                      {supp.enabled
                        ? takenToday
                          ? 'Registrado hoy'
                          : reminderDue
                          ? `Recordatorio pendiente (${supp.reminderTime})`
                          : `Recordatorio diario a las ${supp.reminderTime}`
                        : 'Desactivado (opcional)'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={supp.enabled}
                      data-testid={`supplement-toggle-${supp.id}`}
                      onClick={() =>
                        updateSupplements((prev) => toggleSupplementEnabled(prev, supp.id))
                      }
                      className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] border text-xs font-semibold transition-colors motion-reduce:transition-none ${
                        supp.enabled
                          ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                          : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)]'
                      }`}
                    >
                      {supp.enabled ? 'Activo' : 'Activar'}
                    </button>

                    {supp.enabled && (
                      <Button
                        variant={takenToday ? 'secondary' : 'primary'}
                        leftIcon={takenToday ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : undefined}
                        data-testid={`supplement-taken-${supp.id}`}
                        onClick={() =>
                          updateSupplements((prev) =>
                            toggleSupplementTakenOnDate(prev, supp.id, dateKey)
                          )
                        }
                      >
                        {takenToday ? 'Tomado hoy' : 'Marcar hoy'}
                      </Button>
                    )}
                  </div>
                </div>

                {supp.enabled && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--alba-hairline)]">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--alba-ink)]">
                      <Bell className="w-4 h-4 text-[#F04E23] shrink-0" />
                      <span>Hora de recordatorio</span>
                      <input
                        type="time"
                        value={supp.reminderTime}
                        aria-label={`Hora de recordatorio para ${supp.name}`}
                        data-testid={`supplement-time-${supp.id}`}
                        onChange={(e) =>
                          updateSupplements((prev) =>
                            updateSupplementReminder(prev, supp.id, {
                              reminderEnabled: true,
                              reminderTime: e.target.value,
                            })
                          )
                        }
                        className="min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-mono-num text-[var(--alba-ink)]"
                      />
                    </label>
                    {reminderDue && (
                      <span
                        data-testid={`supplement-reminder-due-${supp.id}`}
                        className="text-xs font-bold text-amber-700 dark:text-amber-300"
                      >
                        Pendiente hoy
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <p className={`text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
          {SUPPLEMENTS_DISCLAIMER}
        </p>
      </Card>

      {/* 3. Optional Intermittent Fasting Timer (OFF by default) */}
      <Card padding="lg" className="space-y-4" data-testid="intermittent-fasting-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              <Clock className="w-4 h-4 text-[#F04E23] shrink-0" />
              <span>Ayuno intermitente (opcional)</span>
            </p>
            <h4 className={`font-display text-base sm:text-lg font-extrabold ${ALBA_CLASSES.textPrimary}`}>
              Temporizador de ventana de ayuno
            </h4>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={fasting.enabled}
            data-testid="fasting-enabled-switch"
            onClick={() =>
              updateFasting((prev) => ({
                ...prev,
                enabled: !prev.enabled,
                activeFastStartedAtMs: !prev.enabled ? prev.activeFastStartedAtMs : null,
              }))
            }
            className={`min-h-[48px] px-4 rounded-[var(--alba-radius-sm)] border text-xs font-bold shrink-0 transition-colors motion-reduce:transition-none ${
              fasting.enabled
                ? 'border-[#F04E23] bg-[#F04E23] text-white'
                : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)]'
            }`}
          >
            {fasting.enabled ? 'Activado' : 'Desactivado'}
          </button>
        </div>

        {/* Mandatory health disclaimer */}
        <div
          data-testid="fasting-health-disclaimer"
          className="rounded-[var(--alba-radius-sm)] border border-amber-500/35 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <p>{FASTING_HEALTH_DISCLAIMER}</p>
        </div>

        {fasting.enabled && (
          <div className="space-y-4 pt-1" data-testid="fasting-timer-controls">
            {/* Protocol Selector */}
            <div className="space-y-1.5">
              <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                Ventana de referencia
              </p>
              <div className="grid grid-cols-3 gap-2">
                {FASTING_PROTOCOLS.map((proto) => (
                  <button
                    key={proto}
                    type="button"
                    aria-pressed={fasting.protocol === proto}
                    data-testid={`fasting-protocol-${proto}`}
                    onClick={() =>
                      updateFasting((prev) => ({ ...prev, protocol: proto }))
                    }
                    className={`min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] border text-xs font-mono-num font-bold transition-colors motion-reduce:transition-none ${
                      fasting.protocol === proto
                        ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                        : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)]'
                    }`}
                  >
                    {proto} ({FASTING_PROTOCOL_HOURS[proto]}h)
                  </button>
                ))}
              </div>
            </div>

            {/* Timer Display + Progress Bar */}
            <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono-num">
                <div>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Tiempo transcurrido</p>
                  <p
                    data-testid="fasting-elapsed-label"
                    className={`font-display text-2xl font-extrabold ${ALBA_CLASSES.textPrimary}`}
                  >
                    {fastingSnapshot.elapsedLabel}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                    {fastingSnapshot.isGoalReached ? 'Objetivo alcanzado' : 'Restante'}
                  </p>
                  <p className="text-sm font-bold text-[#F04E23]">
                    {fastingSnapshot.isGoalReached
                      ? `${fastingSnapshot.targetHours}h completadas`
                      : fastingSnapshot.remainingLabel}
                  </p>
                </div>
              </div>

              <div className="h-2 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full w-full origin-left rounded-full ${
                    fastingSnapshot.isGoalReached ? 'bg-emerald-500' : 'bg-[#F04E23]'
                  } ${reducedMotion ? '' : 'transition-transform duration-500 ease-out'}`}
                  style={{ transform: `scaleX(${fastingSnapshot.progressPct / 100})` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                  Ayunos completados: <strong className="font-mono-num">{fasting.completedFastsCount}</strong>
                </span>
                {!fastingSnapshot.isRunning ? (
                  <Button
                    variant="primary"
                    leftIcon={<Play className="w-4 h-4" />}
                    data-testid="fasting-start-btn"
                    onClick={() => {
                      const startedAt = Date.now();
                      setNowMs(startedAt);
                      updateFasting((prev) => ({
                        ...prev,
                        activeFastStartedAtMs: startedAt,
                      }));
                    }}
                  >
                    Iniciar ayuno
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    leftIcon={<Square className="w-4 h-4" />}
                    data-testid="fasting-stop-btn"
                    onClick={() =>
                      updateFasting((prev) => ({
                        ...prev,
                        activeFastStartedAtMs: null,
                        completedFastsCount: prev.completedFastsCount + 1,
                      }))
                    }
                  >
                    Finalizar ayuno
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
