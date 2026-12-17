import React, { useEffect, useMemo, useState } from 'react';
import { Cloud, Droplets, Info, Minus, Thermometer } from 'lucide-react';
import { AttendanceLog, WorkoutRoutine } from '../types';
import { formatReadableDateEs, getTodayKey } from '../utils/fitnessUtils';
import { computeHydrationProgress } from '../utils/nutritionPlanner';
import {
  HYDRATION_SYNC_EVENT,
  getWaterStorageKey,
  readStoredWaterMl,
  saveHydrationLog,
  subscribeHydrationLogs,
} from '../services/progressTelemetryService';

interface HydrationGuideCardProps {
  logs: AttendanceLog[];
  routines: WorkoutRoutine[];
  latestWeightKg?: number;
  userId?: string;
}

type SessionIntensity = 'baja' | 'moderada' | 'alta';
type AmbientClimate = 'templado' | 'caluroso';

function formatVolume(ml: number): string {
  if (ml >= 1000) {
    return `${(ml / 1000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')} L`;
  }
  return `${ml} ml`;
}

export const HydrationGuideCard: React.FC<HydrationGuideCardProps> = React.memo(({
  logs,
  routines,
  latestWeightKg,
  userId = '',
}) => {
  const latestLog = logs[0] || null;
  const fallbackDuration = routines[0]?.estimatedMinutes || 45;

  const [selectedSource, setSelectedSource] = useState<string>(
    latestLog ? `log:${latestLog.dateKey}` : 'custom'
  );
  const [customMinutesInput, setCustomMinutesInput] = useState<string>(
    String(latestLog ? latestLog.durationMinutes : fallbackDuration)
  );
  const [bodyWeightInput, setBodyWeightInput] = useState<string>(
    String(latestWeightKg && latestWeightKg >= 35 ? Math.round(latestWeightKg) : 70)
  );
  const [intensity, setIntensity] = useState<SessionIntensity>('moderada');
  const [climate, setClimate] = useState<AmbientClimate>('templado');
  const [manualSourceChosen, setManualSourceChosen] = useState(false);
  const [customEdited, setCustomEdited] = useState(false);
  const todayKey = getTodayKey();
  const [loggedWaterMl, setLoggedWaterMl] = useState<number>(() =>
    readStoredWaterMl(userId, todayKey)
  );
  const [cloudSynced, setCloudSynced] = useState(false);

  useEffect(() => {
    setLoggedWaterMl(readStoredWaterMl(userId, todayKey));
  }, [userId, todayKey]);

  useEffect(() => {
    if (!userId) return;
    const unsub = subscribeHydrationLogs(
      userId,
      (cloudLogs) => {
        setCloudSynced(true);
        const todayEntry = cloudLogs.find((item) => item.dateKey === todayKey);
        if (todayEntry) {
          setLoggedWaterMl(todayEntry.waterMl);
        }
      },
      () => {
        setCloudSynced(false);
      },
      14
    );
    return () => unsub();
  }, [userId, todayKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; dateKey?: string; ml?: number }>).detail;
      if (detail && detail.dateKey === todayKey && (!detail.userId || detail.userId === userId)) {
        if (typeof detail.ml === 'number') {
          setLoggedWaterMl(Math.max(0, Math.min(12000, Math.round(detail.ml))));
          return;
        }
      }
      setLoggedWaterMl(readStoredWaterMl(userId, todayKey));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === getWaterStorageKey(userId, todayKey)) {
        setLoggedWaterMl(readStoredWaterMl(userId, todayKey));
      }
    };
    window.addEventListener(HYDRATION_SYNC_EVENT, onSync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(HYDRATION_SYNC_EVENT, onSync);
      window.removeEventListener('storage', onStorage);
    };
  }, [userId, todayKey]);

  useEffect(() => {
    if (latestWeightKg && latestWeightKg >= 35) {
      setBodyWeightInput(String(Math.round(latestWeightKg)));
    }
  }, [latestWeightKg]);

  useEffect(() => {
    if (manualSourceChosen) {
      if (selectedSource.startsWith('log:')) {
        const key = selectedSource.replace('log:', '');
        const exists = logs.some((l) => l.dateKey === key);
        if (!exists && latestLog) {
          setSelectedSource(`log:${latestLog.dateKey}`);
          setCustomMinutesInput(String(latestLog.durationMinutes));
          setManualSourceChosen(false);
        }
      } else if (selectedSource.startsWith('routine:')) {
        const id = selectedSource.replace('routine:', '');
        const exists = routines.some((r) => r.id === id);
        if (!exists) {
          setSelectedSource(latestLog ? `log:${latestLog.dateKey}` : 'custom');
          setManualSourceChosen(false);
        }
      }
      return;
    }

    if (latestLog) {
      setSelectedSource(`log:${latestLog.dateKey}`);
      setCustomMinutesInput(String(latestLog.durationMinutes));
    } else if (!customEdited) {
      setSelectedSource('custom');
      setCustomMinutesInput(String(fallbackDuration));
    }
  }, [
    latestLog,
    fallbackDuration,
    logs,
    routines,
    selectedSource,
    manualSourceChosen,
    customEdited,
  ]);

  const activeDuration = useMemo(() => {
    if (selectedSource.startsWith('log:')) {
      const dateKey = selectedSource.replace('log:', '');
      const found = logs.find((l) => l.dateKey === dateKey);
      if (found) return found.durationMinutes;
    }
    if (selectedSource.startsWith('routine:')) {
      const id = selectedSource.replace('routine:', '');
      const found = routines.find((r) => r.id === id);
      if (found) return found.estimatedMinutes;
    }
    const parsedCustom = Number(customMinutesInput);
    const safeCustom =
      Number.isFinite(parsedCustom) && parsedCustom > 0 ? Math.round(parsedCustom) : 45;
    return Math.max(10, Math.min(300, safeCustom));
  }, [selectedSource, logs, routines, customMinutesInput]);

  const activeBodyWeight = useMemo(() => {
    const parsed = Number(bodyWeightInput);
    if (!Number.isFinite(parsed) || parsed < 35) return 70;
    return Math.min(200, Math.round(parsed));
  }, [bodyWeightInput]);

  const activeLabel = useMemo(() => {
    if (selectedSource.startsWith('log:')) {
      const dateKey = selectedSource.replace('log:', '');
      const found = logs.find((l) => l.dateKey === dateKey);
      if (found) {
        return `Sesión: ${found.routineName} · ${formatReadableDateEs(found.dateKey)}`;
      }
    }
    if (selectedSource.startsWith('routine:')) {
      const id = selectedSource.replace('routine:', '');
      const found = routines.find((r) => r.id === id);
      if (found) {
        return `Rutina: ${found.title}`;
      }
    }
    return latestLog ? 'Duración personalizada' : 'Estimación inicial de sesión';
  }, [selectedSource, logs, routines, latestLog]);

  const hydration = useMemo(() => {
    // Baseline daily intake: 30-35 ml/kg (+400 ml if hot climate)
    const dailyMinMl = Math.round((activeBodyWeight * 30) / 50) * 50;
    const dailyMaxMl =
      Math.round(((activeBodyWeight * 35 + (climate === 'caluroso' ? 400 : 0)) / 50)) * 50;

    // Session intake scaled by weight, intensity, climate & duration
    const mlPerMinBase = intensity === 'alta' ? 13 : intensity === 'moderada' ? 10 : 7;
    const heatFactor = climate === 'caluroso' ? 1.2 : 1;
    const weightFactor = Math.max(0.8, Math.min(1.35, activeBodyWeight / 70));

    const duringMl = Math.max(
      200,
      Math.round((activeDuration * mlPerMinBase * heatFactor * weightFactor) / 50) * 50
    );
    const intervals = Math.max(1, Math.round(activeDuration / 15));
    const sipMl = Math.max(80, Math.round(duringMl / intervals / 10) * 10);
    const preMl = Math.round((activeBodyWeight * 5) / 50) * 50; // ~5 ml/kg 2h pre
    const postMl = Math.max(250, Math.round((duringMl * 0.6) / 50) * 50);
    const sessionTotalMl = preMl + duringMl + postMl;

    return {
      dailyMinMl,
      dailyMaxMl,
      duringMl,
      sipMl,
      preMl,
      postMl,
      sessionTotalMl,
    };
  }, [activeBodyWeight, activeDuration, intensity, climate]);

  const updateLoggedWater = (deltaMl: number) => {
    setLoggedWaterMl((prev) => {
      const next = Math.max(0, Math.min(12000, prev + deltaMl));
      if (userId) {
        saveHydrationLog(userId, {
          dateKey: todayKey,
          waterMl: next,
          targetMl: hydration.dailyMaxMl,
          climate,
        }).catch(() => {
          // Local cache is already written optimistically inside saveHydrationLog
        });
      } else if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getWaterStorageKey(userId, todayKey), String(next));
          window.dispatchEvent(
            new CustomEvent(HYDRATION_SYNC_EVENT, {
              detail: { userId, dateKey: todayKey, ml: next },
            })
          );
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const dailyWaterProgress = useMemo(
    () => computeHydrationProgress(loggedWaterMl, hydration.dailyMaxMl / 1000),
    [loggedWaterMl, hydration.dailyMaxMl]
  );

  return (
    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
        <div className="flex items-start gap-4 min-w-0">
          <div
            aria-hidden="true"
            className="w-14 h-14 rounded-full bg-[#14B88A] text-white flex items-center justify-center shrink-0 shadow-[0_8px_20px_-8px_rgba(20,184,138,0.65)]"
          >
            <Droplets className="w-7 h-7 fill-current" />
          </div>
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-sm font-bold text-[var(--alba-ink)]">
                Guía de Hidratación
              </p>
              <span className="text-xs font-medium text-[var(--alba-ink-muted)] inline-flex items-center gap-1">
                {cloudSynced && <Cloud className="w-3.5 h-3.5 text-[#14B88A]" aria-hidden="true" />}
                {cloudSynced ? 'Sincronizado en tu cuenta' : 'Sugerido hoy'}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--alba-ink)] font-mono-num tracking-tight leading-none">
                {formatVolume(hydration.dailyMaxMl)}
              </h2>
              <span className="text-xs font-mono-num font-semibold text-[#14B88A]">
                {formatVolume(hydration.duringMl)} en sesión · ~{hydration.sipMl} ml / 15 min
              </span>
            </div>
            <p className="text-xs text-[var(--alba-ink-muted)] truncate">
              {activeLabel} · {activeDuration} min · Base {formatVolume(hydration.dailyMinMl)}–{formatVolume(hydration.dailyMaxMl)}/día
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--alba-ink-muted)] font-mono-num">
              <span>Pre-entreno: {hydration.preMl} ml</span>
              <span aria-hidden="true">·</span>
              <span>Intra: {formatVolume(hydration.duringMl)}</span>
              <span aria-hidden="true">·</span>
              <span>Post: {hydration.postMl} ml</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[var(--alba-ink)]">
                Ventana sesión: {formatVolume(hydration.sessionTotalMl)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 shrink-0">
          <select
            aria-label="Seleccionar sesión o rutina para calcular hidratación"
            value={selectedSource}
            onChange={(e) => {
              const val = e.target.value;
              setManualSourceChosen(true);
              setSelectedSource(val);
              if (val.startsWith('log:')) {
                const found = logs.find((l) => `log:${l.dateKey}` === val);
                if (found) setCustomMinutesInput(String(found.durationMinutes));
              } else if (val.startsWith('routine:')) {
                const found = routines.find((r) => `routine:${r.id}` === val);
                if (found) setCustomMinutesInput(String(found.estimatedMinutes));
              }
            }}
            className="min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--alba-ink)] max-w-xs"
          >
            {logs.slice(0, 6).map((l) => (
              <option key={`log:${l.dateKey}`} value={`log:${l.dateKey}`}>
                Sesión {l.dateKey}: {l.routineName} ({l.durationMinutes} min)
              </option>
            ))}
            {routines.map((r) => (
              <option key={`routine:${r.id}`} value={`routine:${r.id}`}>
                Rutina: {r.title} ({r.estimatedMinutes} min)
              </option>
            ))}
            <option value="custom">Duración personalizada</option>
          </select>

          {selectedSource === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={10}
                max={300}
                aria-label="Minutos de sesión"
                value={customMinutesInput}
                onChange={(e) => {
                  setManualSourceChosen(true);
                  setCustomEdited(true);
                  setCustomMinutesInput(e.target.value);
                }}
                className="w-20 min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-mono-num text-[var(--alba-ink)]"
              />
              <span className="text-xs text-[var(--alba-ink-muted)]">min</span>
            </div>
          )}
        </div>
      </div>

      {/* Synced Daily Water Log */}
      <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--alba-ink)]">
              Agua registrada hoy
            </span>
            <span className="font-mono-num font-bold text-[#14B88A]">
              {formatVolume(dailyWaterProgress.loggedMl)} / {formatVolume(dailyWaterProgress.targetMl)} ({dailyWaterProgress.pct}%)
            </span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-[var(--alba-ring-track)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#14B88A] transition-all duration-300"
              style={{ width: `${dailyWaterProgress.pct}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => updateLoggedWater(-250)}
            disabled={loggedWaterMl <= 0}
            aria-label="Restar 250 ml de agua hoy"
            className="min-h-[48px] min-w-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] inline-flex items-center justify-center disabled:opacity-40"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => updateLoggedWater(250)}
            className="min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] bg-[#14B88A]/15 text-[#0F8A68] dark:text-[#34D399] font-mono-num font-semibold hover:bg-[#14B88A]/25 transition-colors"
          >
            +250 ml
          </button>
          <button
            type="button"
            onClick={() => updateLoggedWater(500)}
            className="min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] bg-[#14B88A] text-white font-mono-num font-semibold hover:bg-[#0FA47A] transition-colors"
          >
            +500 ml
          </button>
        </div>
      </div>

      {/* Individual Parameters Row */}
      <div className="pt-3 border-t border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5">
            <span className="text-zinc-500 dark:text-zinc-400">Peso (kg):</span>
            <input
              type="number"
              min={35}
              max={200}
              value={bodyWeightInput}
              onChange={(e) => setBodyWeightInput(e.target.value)}
              className="w-16 min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 font-mono-num text-xs text-[var(--alba-ink)]"
            />
          </label>

          <label className="inline-flex items-center gap-1.5">
            <span className="text-zinc-500 dark:text-zinc-400">Sudoración:</span>
            <select
              value={intensity}
              onChange={(e) => setIntensity(e.target.value as SessionIntensity)}
              className="min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs text-[var(--alba-ink)]"
            >
              <option value="baja">Baja</option>
              <option value="moderada">Moderada</option>
              <option value="alta">Alta</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setClimate((c) => (c === 'templado' ? 'caluroso' : 'templado'))}
            className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
              climate === 'caluroso'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-[var(--alba-hairline-strong)] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5" />
            {climate === 'caluroso' ? 'Ambiente caluroso (+20%)' : 'Ambiente templado'}
          </button>
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
          <Info className="w-3.5 h-3.5 shrink-0" />
          Referencia general orientativa (30–35 ml/kg/día); ajusta según sed real y recomendación clínica.
        </p>
      </div>
    </section>
  );
});
