import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Cloud, Droplets, Minus } from 'lucide-react';
import type { HydrationLog } from '../../types';
import { getTodayKey, MONTH_NAMES_ES, parseDateKey, toDateKey } from '../../utils/fitnessUtils';

interface CloudHydrationProgressCardProps {
  hydrationLogs: HydrationLog[];
  latestWeightKg?: number;
  onUpdateTodayWater: (waterMl: number, targetMl: number) => Promise<void>;
  reducedMotion?: boolean;
}

function formatMl(ml: number): string {
  if (ml >= 1000) {
    return `${(ml / 1000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')} L`;
  }
  return `${ml} ml`;
}

export const CloudHydrationProgressCard: React.FC<CloudHydrationProgressCardProps> = React.memo(
  ({ hydrationLogs, latestWeightKg, onUpdateTodayWater, reducedMotion = false }) => {
    const todayKey = getTodayKey();
    const defaultTargetMl = useMemo(() => {
      const bw =
        typeof latestWeightKg === 'number' && latestWeightKg >= 35 && latestWeightKg <= 200
          ? latestWeightKg
          : 70;
      return Math.round((bw * 35) / 50) * 50;
    }, [latestWeightKg]);

    const todayLog = useMemo(
      () => hydrationLogs.find((h) => h.dateKey === todayKey) || null,
      [hydrationLogs, todayKey]
    );

    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const todayWaterMl = todayLog?.waterMl ?? 0;
    const todayTargetMl = todayLog?.targetMl ?? defaultTargetMl;
    const todayPct = Math.min(100, Math.round((todayWaterMl / Math.max(500, todayTargetMl)) * 100));

    const last7Days = useMemo(() => {
      const byDate = new Map(hydrationLogs.map((h) => [h.dateKey, h]));
      const todayDate = parseDateKey(todayKey);
      const rows: Array<{
        dateKey: string;
        shortLabel: string;
        waterMl: number;
        targetMl: number;
        reached: boolean;
      }> = [];

      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(
          todayDate.getFullYear(),
          todayDate.getMonth(),
          todayDate.getDate() - i,
          12,
          0,
          0
        );
        const dk = toDateKey(d);
        const found = byDate.get(dk);
        const mon = MONTH_NAMES_ES[d.getMonth()]?.slice(0, 3).toLowerCase() || '';
        const target = found?.targetMl || defaultTargetMl;
        const ml = found?.waterMl || 0;
        rows.push({
          dateKey: dk,
          shortLabel: i === 0 ? 'Hoy' : `${d.getDate()} ${mon}`,
          waterMl: ml,
          targetMl: target,
          reached: ml >= target,
        });
      }
      return rows;
    }, [hydrationLogs, todayKey, defaultTargetMl]);

    const loggedDays7d = last7Days.filter((d) => d.waterMl > 0);
    const avg7dMl =
      loggedDays7d.length > 0
        ? Math.round(loggedDays7d.reduce((s, d) => s + d.waterMl, 0) / loggedDays7d.length)
        : null;

    const handleAdjust = async (deltaMl: number) => {
      setErrorMsg(null);
      const nextMl = Math.max(0, Math.min(12000, todayWaterMl + deltaMl));
      setSaving(true);
      try {
        await onUpdateTodayWater(nextMl, todayTargetMl);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No pudimos sincronizar tu hidratación en la nube.'
        );
      } finally {
        setSaving(false);
      }
    };

    return (
      <section
        data-chart-type="goal-bar-and-mini-bars"
        aria-labelledby="progress-hydration-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#14B88A]">
              <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Meta diaria + Barras 7 días · Sincronizado en nube</span>
            </div>
            <h2
              id="progress-hydration-heading"
              className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
            >
              Hidratación sincronizada en tu cuenta
            </h2>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Tus vasos de agua se guardan en Firestore para sincronizarse entre dispositivos y aparecer en tu reporte mensual.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14B88A] shrink-0">
            <Cloud className="w-4 h-4" aria-hidden="true" />
            <span>Nube activa</span>
          </div>
        </div>

        {/* Today Progress Bar + Quick Actions */}
        <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--alba-ink)]">Hoy ({todayKey})</span>
              <span className="font-mono-num font-bold text-[#14B88A]">
                {formatMl(todayWaterMl)} / {formatMl(todayTargetMl)} ({todayPct}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--alba-ring-track)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#14B88A] transition-all duration-300"
                style={{ width: `${todayPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--alba-ink-muted)] font-mono-num">
              <span>
                Media 7 días: {avg7dMl !== null ? formatMl(avg7dMl) : 'Sin registros previos'}
              </span>
              <span>{loggedDays7d.length} / 7 días registrados</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleAdjust(-250)}
              disabled={saving || todayWaterMl <= 0}
              aria-label="Restar 250 ml de agua hoy"
              className="min-h-[44px] min-w-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] inline-flex items-center justify-center disabled:opacity-40"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleAdjust(250)}
              disabled={saving}
              className="min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] bg-[#14B88A]/15 text-[#14B88A] font-mono-num text-xs font-bold hover:bg-[#14B88A]/25 transition-colors disabled:opacity-50"
            >
              +250 ml
            </button>
            <button
              type="button"
              onClick={() => handleAdjust(500)}
              disabled={saving}
              className="min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] bg-[#14B88A] text-white font-mono-num text-xs font-bold hover:bg-[#0FA47A] transition-colors disabled:opacity-50"
            >
              +500 ml
            </button>
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-amber-500">
            {errorMsg}
          </p>
        )}

        {/* 7-Day Mini Bar Chart */}
        <div className="h-[175px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={last7Days}
              margin={{ top: 10, right: 8, left: -12, bottom: 2 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(148,163,184,0.16)"
              />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 12, fill: '#8E95A2' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: '#8E95A2' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${Math.round(v / 100) / 10}L`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  backgroundColor: '#13161B',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F4F6F9',
                }}
                formatter={(val) => [formatMl(Number(val ?? 0)), 'Agua registrada']}
              />
              <ReferenceLine
                y={todayTargetMl}
                stroke="#14B88A"
                strokeDasharray="4 4"
                strokeOpacity={0.7}
              />
              <Bar
                dataKey="waterMl"
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
                isAnimationActive={!reducedMotion}
              >
                {last7Days.map((entry) => (
                  <Cell
                    key={entry.dateKey}
                    fill={
                      entry.waterMl === 0
                        ? 'rgba(130, 138, 150, 0.28)'
                        : entry.reached
                        ? '#14B88A'
                        : '#38BDF8'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    );
  }
);
