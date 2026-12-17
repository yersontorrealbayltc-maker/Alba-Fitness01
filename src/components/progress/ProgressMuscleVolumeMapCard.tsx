import React, { useEffect, useMemo, useState } from 'react';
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
import { Activity, ArrowUpRight } from 'lucide-react';
import type { LiftLog } from '../../types';
import { MuscleMapSvg } from '../routines/MuscleMapSvg';
import type { MuscleRegionId } from '../../utils/routineBuilderUtils';
import {
  computeWeeklyMuscleZoneMap,
  VOLUME_ZONE_META,
  type MuscleVolumeZone,
} from '../../utils/progressAnalyticsEngine';
import type { ProgressGlobalPeriod } from './progressTypes';

interface ProgressMuscleVolumeMapCardProps {
  liftLogs: LiftLog[];
  reducedMotion?: boolean;
  globalPeriod?: ProgressGlobalPeriod;
  onGoToTraining?: () => void;
}

function mapGlobalPeriodToMuscleWindow(period?: ProgressGlobalPeriod): 7 | 14 | 28 {
  if (period === '7d') return 7;
  if (period === '30d' || period === '90d') return 28;
  return 7;
}

const WINDOW_OPTIONS: Array<{ days: 7 | 14 | 28; label: string }> = [
  { days: 7, label: '7 días' },
  { days: 14, label: '14 días' },
  { days: 28, label: '28 días' },
];

const ZONE_ORDER: MuscleVolumeZone[] = ['sin_estimulo', 'baja', 'optima', 'alta'];

export const ProgressMuscleVolumeMapCard: React.FC<ProgressMuscleVolumeMapCardProps> = React.memo(
  ({ liftLogs, reducedMotion = false, globalPeriod, onGoToTraining }) => {
    const [windowDays, setWindowDays] = useState<7 | 14 | 28>(() =>
      mapGlobalPeriodToMuscleWindow(globalPeriod)
    );
    const [selectedRegion, setSelectedRegion] = useState<MuscleRegionId | null>(null);

    useEffect(() => {
      if (globalPeriod) {
        setWindowDays(mapGlobalPeriodToMuscleWindow(globalPeriod));
      }
    }, [globalPeriod]);

    const mapData = useMemo(
      () => computeWeeklyMuscleZoneMap(liftLogs, windowDays),
      [liftLogs, windowDays]
    );

    const activeRegionDetail = useMemo(() => {
      if (selectedRegion && mapData.regionById[selectedRegion]) {
        return mapData.regionById[selectedRegion];
      }
      return mapData.regions.find((r) => r.weeklyEffectiveSets > 0) || mapData.regions[0];
    }, [selectedRegion, mapData]);

    const activePrimaryList = useMemo(
      () => mapData.regions.filter((r) => r.weeklyEffectiveSets > 0).map((r) => r.regionId),
      [mapData.regions]
    );

    return (
      <section
        data-chart-type="svg-muscle-map-and-bars"
        aria-labelledby="progress-muscle-map-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F04E23]">
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Mapa corporal SVG Alba + Barras de volumen semanal</span>
            </div>
            <h2
              id="progress-muscle-map-heading"
              className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
            >
              Volumen semanal por músculo y zonas de estímulo
            </h2>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Series efectivas semanales (músculo principal × 1, secundario × 0.5). Toca cualquier región para inspeccionar detalle y ejercicios.
            </p>
          </div>

          <div
            role="group"
            aria-label="Ventana de tiempo para el mapa muscular"
            className="flex items-center gap-1.5 shrink-0"
          >
            {WINDOW_OPTIONS.map((opt) => {
              const active = windowDays === opt.days;
              return (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setWindowDays(opt.days)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[#F04E23] text-white border-[#F04E23]'
                      : 'bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] text-[var(--alba-ink-muted)] border-[var(--alba-hairline)] hover:text-[var(--alba-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Accessible Color + Text Zone Legend */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {ZONE_ORDER.map((zoneKey) => {
            const meta = VOLUME_ZONE_META[zoneKey];
            return (
              <div
                key={zoneKey}
                className="flex items-center justify-between gap-2 rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-3 h-3 rounded-sm shrink-0 border border-white/15"
                    style={{ backgroundColor: meta.colorHex }}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--alba-ink)] truncate">{meta.label}</p>
                    <p className="text-[11px] text-[var(--alba-ink-muted)] font-mono-num">
                      {meta.rangeText}
                    </p>
                  </div>
                </div>
                <span className="font-mono-num font-bold text-[var(--alba-ink)] shrink-0">
                  {mapData.zoneCounts[zoneKey]}
                </span>
              </div>
            );
          })}
        </div>

        {mapData.hasData ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Interactive Alba SVG Body Map */}
            <div className="lg:col-span-6 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--alba-ink)]">
                  Vista frontal y posterior
                </span>
                <span className="font-mono-num text-[var(--alba-ink-muted)]">
                  {mapData.totalEffectiveSets} series directas/sem
                </span>
              </div>

              <div className="flex justify-center py-1">
                <MuscleMapSvg
                  primaryMuscles={activePrimaryList}
                  muscleColors={mapData.muscleColors}
                  viewMode="both"
                  size="lg"
                  interactive
                  selectedMuscle={activeRegionDetail?.regionId || null}
                  onSelectMuscle={(id) => setSelectedRegion(id)}
                  className="max-w-[300px] w-full"
                />
              </div>

              {activeRegionDetail && (
                <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[var(--alba-ink)]">
                      {activeRegionDetail.label}
                    </span>
                    <span
                      className="font-semibold font-mono-num"
                      style={{
                        color:
                          activeRegionDetail.zone === 'sin_estimulo'
                            ? '#8E95A2'
                            : activeRegionDetail.colorHex,
                      }}
                    >
                      {activeRegionDetail.zoneLabel} · {activeRegionDetail.weeklyEffectiveSets} series/sem
                    </span>
                  </div>
                  <p className="text-[var(--alba-ink-muted)] font-mono-num">
                    Directas: {activeRegionDetail.primarySets} · Secundarias (×0.5):{' '}
                    {activeRegionDetail.secondarySets}
                  </p>
                  <p className="text-[var(--alba-ink-muted)]">
                    {activeRegionDetail.exercises.length > 0
                      ? `Ejercicios: ${activeRegionDetail.exercises.join(', ')}`
                      : 'Sin series registradas para esta región en la ventana elegida.'}
                  </p>
                </div>
              )}
            </div>

            {/* Complementary Bar Chart per Muscle Group */}
            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--alba-ink)]">
                    Series semanales por grupo muscular
                  </span>
                  <span className="text-[var(--alba-ink-muted)] font-mono-num">
                    Referencia óptima: 6–18
                  </span>
                </div>

                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={mapData.muscleGroupBars}
                      margin={{ top: 10, right: 10, left: -12, bottom: 2 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148,163,184,0.18)"
                      />
                      <XAxis
                        dataKey="group"
                        tick={{ fontSize: 12, fill: '#8E95A2' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 12, fill: '#8E95A2' }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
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
                        formatter={(value) => [`${Number(value ?? 0)} series/sem`, 'Volumen']}
                      />
                      <ReferenceLine
                        y={6}
                        stroke="#10B981"
                        strokeDasharray="4 4"
                        strokeOpacity={0.65}
                      />
                      <ReferenceLine
                        y={18}
                        stroke="#F04E23"
                        strokeDasharray="4 4"
                        strokeOpacity={0.65}
                      />
                      <Bar
                        dataKey="weeklySets"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                        isAnimationActive={!reducedMotion}
                      >
                        {mapData.muscleGroupBars.map((entry) => (
                          <Cell key={entry.group} fill={entry.colorHex} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quick Region Selector List for Keyboard & Screen Reader Users */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {mapData.regions.slice(0, 6).map((reg) => {
                  const selected = activeRegionDetail?.regionId === reg.regionId;
                  return (
                    <button
                      key={reg.regionId}
                      type="button"
                      onClick={() => setSelectedRegion(reg.regionId)}
                      className={`min-h-[44px] px-3 py-2 rounded-[var(--alba-radius-sm)] border text-left transition-colors ${
                        selected
                          ? 'border-[#F04E23] bg-[#F04E23]/10'
                          : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] hover:border-[var(--alba-hairline-strong)]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[var(--alba-ink)] truncate">
                        {reg.label}
                      </p>
                      <p className="text-xs font-mono-num text-[var(--alba-ink-muted)]">
                        {reg.weeklyEffectiveSets} s/sem · {VOLUME_ZONE_META[reg.zone].shortLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] p-5">
            <div className="md:col-span-5 flex justify-center">
              <MuscleMapSvg
                primaryMuscles={[]}
                viewMode="both"
                size="md"
                className="max-w-[210px] w-full opacity-80"
              />
            </div>
            <div className="md:col-span-7 space-y-3 text-center md:text-left">
              <p className="text-sm font-semibold text-[var(--alba-ink)]">
                Sin series registradas en los últimos {windowDays} días
              </p>
              <p className="text-xs text-[var(--alba-ink-muted)]">
                Cuando registres tus ejercicios en Entrenamiento, cada músculo se iluminará en su zona real (baja, óptima o alta) junto con sus barras semanales.
              </p>
              {onGoToTraining && (
                <button
                  type="button"
                  onClick={onGoToTraining}
                  className="min-h-[44px] px-4 rounded-[var(--alba-radius-sm)] bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Ir a Entrenamiento</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }
);
