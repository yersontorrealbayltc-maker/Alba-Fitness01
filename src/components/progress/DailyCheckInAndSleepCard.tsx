import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Moon, Sparkles } from 'lucide-react';
import type { AttendanceLog, DailyCheckInLog, LiftLog } from '../../types';
import { getTodayKey } from '../../utils/fitnessUtils';
import { computeWellnessPerformanceSeries } from '../../utils/progressAnalyticsEngine';
import type { SaveDailyCheckInInput } from '../../services/progressTelemetryService';
import type { ProgressGlobalPeriod } from './progressTypes';

interface DailyCheckInAndSleepCardProps {
  checkIns: DailyCheckInLog[];
  attendanceLogs: AttendanceLog[];
  liftLogs: LiftLog[];
  onSaveCheckIn: (input: SaveDailyCheckInInput) => Promise<void>;
  reducedMotion?: boolean;
  globalPeriod?: ProgressGlobalPeriod;
}

const SCALE_LEVELS = [1, 2, 3, 4, 5] as const;

interface ScaleSelectorProps {
  label: string;
  lowLabel: string;
  highLabel: string;
  value: number;
  onChange: (val: number) => void;
}

const ScaleSelector: React.FC<ScaleSelectorProps> = ({
  label,
  lowLabel,
  highLabel,
  value,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="font-semibold text-[var(--alba-ink)]">{label}</span>
      <span className="font-mono-num text-[var(--alba-ink-muted)]">{value}/5</span>
    </div>
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-5 gap-1.5"
    >
      {SCALE_LEVELS.map((lvl) => {
        const active = value === lvl;
        return (
          <button
            key={lvl}
            type="button"
            onClick={() => onChange(lvl)}
            aria-pressed={active}
            aria-label={`${label}: ${lvl} de 5`}
            className={`min-h-[44px] rounded-[var(--alba-radius-sm)] text-xs font-mono-num font-bold border transition-colors ${
              active
                ? 'bg-[#F04E23] text-white border-[#F04E23]'
                : 'bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] border-[var(--alba-hairline)] hover:border-[var(--alba-hairline-strong)]'
            }`}
          >
            {lvl}
          </button>
        );
      })}
    </div>
    <div className="flex items-center justify-between text-[11px] text-[var(--alba-ink-muted)]">
      <span>{lowLabel}</span>
      <span>{highLabel}</span>
    </div>
  </div>
);

export const DailyCheckInAndSleepCard: React.FC<DailyCheckInAndSleepCardProps> = React.memo(
  ({
    checkIns,
    attendanceLogs,
    liftLogs,
    onSaveCheckIn,
    reducedMotion = false,
    globalPeriod,
  }) => {
    const todayKey = getTodayKey();
    const todayCheckIn = useMemo(
      () => checkIns.find((c) => c.dateKey === todayKey) || null,
      [checkIns, todayKey]
    );

    const [energy, setEnergy] = useState<number>(todayCheckIn?.energy ?? 4);
    const [sleepQuality, setSleepQuality] = useState<number>(todayCheckIn?.sleepQuality ?? 4);
    const [soreness, setSoreness] = useState<number>(todayCheckIn?.soreness ?? 2);
    const [stress, setStress] = useState<number>(todayCheckIn?.stress ?? 2);
    const [sleepHoursInput, setSleepHoursInput] = useState<string>(
      todayCheckIn?.sleepHours !== undefined ? String(todayCheckIn.sleepHours) : ''
    );
    const [notes, setNotes] = useState<string>(todayCheckIn?.notes ?? '');
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
    const [windowDays, setWindowDays] = useState<14 | 28>(() =>
      globalPeriod === '7d' ? 14 : globalPeriod ? 28 : 14
    );

    useEffect(() => {
      if (globalPeriod) {
        setWindowDays(globalPeriod === '7d' ? 14 : 28);
      }
    }, [globalPeriod]);

    useEffect(() => {
      if (!todayCheckIn) return;
      setEnergy(todayCheckIn.energy);
      setSleepQuality(todayCheckIn.sleepQuality);
      setSoreness(todayCheckIn.soreness);
      setStress(todayCheckIn.stress);
      setSleepHoursInput(
        todayCheckIn.sleepHours !== undefined ? String(todayCheckIn.sleepHours) : ''
      );
      setNotes(todayCheckIn.notes ?? '');
    }, [todayCheckIn]);

    const summary = useMemo(
      () => computeWellnessPerformanceSeries(checkIns, attendanceLogs, liftLogs, windowDays),
      [checkIns, attendanceLogs, liftLogs, windowDays]
    );

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFeedback(null);
      setSaving(true);
      try {
        const parsedSleep =
          sleepHoursInput.trim() !== '' ? Number(sleepHoursInput.replace(',', '.')) : null;
        if (
          parsedSleep !== null &&
          (!Number.isFinite(parsedSleep) || parsedSleep < 0 || parsedSleep > 16)
        ) {
          setFeedback({ type: 'err', text: 'Indica horas de sueño entre 0 y 16 h (o déjalo vacío).' });
          setSaving(false);
          return;
        }
        await onSaveCheckIn({
          dateKey: todayKey,
          energy,
          sleepQuality,
          sleepHours: parsedSleep,
          soreness,
          stress,
          notes: notes.trim() || undefined,
        });
        setFeedback({ type: 'ok', text: 'Chequeo de hoy guardado en tu cuenta.' });
      } catch (err) {
        setFeedback({
          type: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'No pudimos guardar tu chequeo diario. Inténtalo de nuevo.',
        });
      } finally {
        setSaving(false);
      }
    };

    const hasSeries = summary.series.length > 0;

    return (
      <section
        data-chart-type="checkin-and-dual-curve"
        aria-labelledby="progress-checkin-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F04E23]">
              <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Chequeo diario 30 s + Curva sueño/energía vs. rendimiento</span>
            </div>
            <h2
              id="progress-checkin-heading"
              className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
            >
              Recuperación, sueño manual y rendimiento
            </h2>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Funciona sin reloj inteligente ni sensores externos: registra cómo llegas hoy y cruza tu descanso con tus entrenamientos reales.
            </p>
          </div>

          <div
            role="group"
            aria-label="Ventana de chequeo diario"
            className="flex items-center gap-1.5 shrink-0"
          >
            {([14, 28] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                aria-pressed={windowDays === days}
                className={`min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold border transition-colors ${
                  windowDays === days
                    ? 'bg-[var(--alba-ink)] text-[var(--alba-surface)] border-[var(--alba-ink)]'
                    : 'bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] text-[var(--alba-ink-muted)] border-[var(--alba-hairline)]'
                }`}
              >
                {days} días
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 30-Second Daily Check-In Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                Chequeo de hoy ({todayKey})
              </h3>
              {todayCheckIn && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Registrado
                </span>
              )}
            </div>

            <div className="space-y-3.5">
              <ScaleSelector
                label="Energía"
                lowLabel="Muy baja"
                highLabel="A tope"
                value={energy}
                onChange={setEnergy}
              />
              <ScaleSelector
                label="Calidad de sueño"
                lowLabel="Mala"
                highLabel="Reparadora"
                value={sleepQuality}
                onChange={setSleepQuality}
              />
              <ScaleSelector
                label="Dolor / agujetas"
                lowLabel="Sin dolor"
                highLabel="Muy cargado"
                value={soreness}
                onChange={setSoreness}
              />
              <ScaleSelector
                label="Estrés diario"
                lowLabel="Bajo"
                highLabel="Alto"
                value={stress}
                onChange={setStress}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block text-xs">
                <span className="font-semibold text-[var(--alba-ink)]">
                  Horas de sueño (manual)
                </span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={16}
                  placeholder="Ej. 7.5"
                  aria-label="Horas de sueño manuales"
                  value={sleepHoursInput}
                  onChange={(e) => setSleepHoursInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 font-mono-num text-xs text-[var(--alba-ink)]"
                />
              </label>

              <label className="space-y-1 block text-xs">
                <span className="font-semibold text-[var(--alba-ink)]">Nota rápida</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Opcional"
                  aria-label="Nota rápida del chequeo diario"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs text-[var(--alba-ink)]"
                />
              </label>
            </div>

            {feedback && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  feedback.type === 'ok' ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] rounded-[var(--alba-radius-sm)] bg-[#F04E23] hover:bg-[#D93D16] text-white text-xs font-bold transition-colors disabled:opacity-50"
            >
              {saving
                ? 'Guardando chequeo...'
                : todayCheckIn
                ? 'Actualizar chequeo de hoy'
                : 'Guardar chequeo (30 s)'}
            </button>
          </form>

          {/* Dual Curve: Energy/Sleep vs Performance */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3">
                <p className="text-[var(--alba-ink-muted)]">Energía media</p>
                <p className="mt-1 text-base font-extrabold font-mono-num text-[var(--alba-ink)]">
                  {summary.avgEnergy !== null ? `${summary.avgEnergy}/5` : 'Sin dato'}
                </p>
              </div>
              <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3">
                <p className="text-[var(--alba-ink-muted)]">Sueño medio</p>
                <p className="mt-1 text-base font-extrabold font-mono-num text-[var(--alba-ink)]">
                  {summary.avgSleepHours !== null ? `${summary.avgSleepHours} h` : 'Sin dato'}
                </p>
              </div>
              <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3">
                <p className="text-[var(--alba-ink-muted)]">Dolor medio</p>
                <p className="mt-1 text-base font-extrabold font-mono-num text-[var(--alba-ink)]">
                  {summary.avgSoreness !== null ? `${summary.avgSoreness}/5` : 'Sin dato'}
                </p>
              </div>
              <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3">
                <p className="text-[var(--alba-ink-muted)]">Días cruzados</p>
                <p className="mt-1 text-base font-extrabold font-mono-num text-[#F04E23]">
                  {summary.pairedTrainingDays}
                </p>
              </div>
            </div>

            {hasSeries ? (
              <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--alba-ink)]">
                    Energía (1–5) vs. Rendimiento en sesión (1–5)
                  </span>
                  <div className="flex items-center gap-3 text-[var(--alba-ink-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
                      Energía
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                      Sueño
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F04E23]" aria-hidden="true" />
                      Rendimiento
                    </span>
                  </div>
                </div>

                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={summary.series}
                      margin={{ top: 8, right: 10, left: -16, bottom: 2 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148,163,184,0.18)"
                      />
                      <XAxis
                        dataKey="shortLabel"
                        tick={{ fontSize: 12, fill: '#8E95A2' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[1, 5]}
                        ticks={[1, 2, 3, 4, 5]}
                        tick={{ fontSize: 12, fill: '#8E95A2' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#13161B',
                          borderColor: 'rgba(255,255,255,0.12)',
                          borderRadius: '12px',
                          fontSize: '12px',
                          color: '#F4F6F9',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="energy"
                        name="Energía"
                        stroke="#38BDF8"
                        strokeWidth={2}
                        connectNulls
                        dot={{ r: 3.5 }}
                        isAnimationActive={!reducedMotion}
                      />
                      <Line
                        type="monotone"
                        dataKey="sleepQuality"
                        name="Calidad sueño"
                        stroke="#10B981"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        connectNulls
                        dot={{ r: 3 }}
                        isAnimationActive={!reducedMotion}
                      />
                      <Line
                        type="monotone"
                        dataKey="performanceScore"
                        name="Rendimiento"
                        stroke="#F04E23"
                        strokeWidth={2.5}
                        connectNulls
                        dot={{ r: 4 }}
                        isAnimationActive={!reducedMotion}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] p-5 text-xs text-[var(--alba-ink-muted)] space-y-1.5">
                <p className="text-sm font-semibold text-[var(--alba-ink)]">
                  Aún no hay chequeos registrados en los últimos {windowDays} días
                </p>
                <p>
                  Guarda tu primer chequeo rápido a la izquierda. No necesitas reloj ni banda: con 3 días combinados de chequeo y entreno verás cómo tu descanso impacta tu rendimiento.
                </p>
              </div>
            )}

            <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] px-4 py-3 flex items-start gap-2.5 text-xs">
              <Sparkles className="w-4 h-4 text-[#F04E23] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-[var(--alba-ink-secondary)]">{summary.insightText}</p>
            </div>
          </div>
        </div>
      </section>
    );
  }
);
