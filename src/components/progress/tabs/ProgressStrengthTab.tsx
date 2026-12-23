import React, { useMemo } from 'react';
import { Activity, Award, BarChart3, Dumbbell, Flame, TrendingUp } from 'lucide-react';
import type {
  AttendanceLog,
  BiologicalSex,
  LiftLog,
  WorkoutRoutine,
} from '../../../types';
import { getTodayKey, isCountableLiftLog, normalizeExerciseKey } from '../../../utils/fitnessUtils';
import {
  computeCalisthenicsSkillProgress,
  computeFilteredExerciseProgress,
  computeWeeklyMuscleZoneMap,
  computeWeeklyTrainingLoad,
} from '../../../utils/progressAnalyticsEngine';
import { evaluateStrengthRanks } from '../../../utils/strengthRanksEngine';
import {
  CompactMetricCard,
  MiniBarsSvg,
  MiniProgressBar,
  MiniSparklineSvg,
} from '../CompactMetricCard';
import {
  isDateKeyWithinPeriod,
  type ProgressGlobalPeriod,
  type ProgressSheetRequest,
} from '../progressTypes';
import { analyzeAthleteLongitudinalProgress } from '../../../progressEngine';

export interface ProgressStrengthTabProps {
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
  latestWeightKg?: number;
  sex?: BiologicalSex;
  globalPeriod: ProgressGlobalPeriod;
  onOpenSheet: (req: ProgressSheetRequest) => void;
}

export const ProgressStrengthTab: React.FC<ProgressStrengthTabProps> = React.memo(
  ({ logs, liftLogs, routines, latestWeightKg, sex, globalPeriod, onOpenSheet }) => {
    const todayKey = getTodayKey();
    const countableLifts = useMemo(() => liftLogs.filter(isCountableLiftLog), [liftLogs]);

    // 1. Primary Exercise 1RM preview
    const topExerciseName = useMemo(() => {
      const counts = new Map<string, { name: string; count: number; lastDate: string }>();
      for (const l of countableLifts) {
        const key = normalizeExerciseKey(l.exerciseName);
        if (!key) continue;
        const prev = counts.get(key);
        if (!prev) {
          counts.set(key, { name: l.exerciseName.trim(), count: 1, lastDate: l.dateKey });
        } else {
          prev.count += 1;
          if (l.dateKey > prev.lastDate) prev.lastDate = l.dateKey;
        }
      }
      const sorted = Array.from(counts.values()).sort(
        (a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate)
      );
      return sorted[0]?.name || routines[0]?.exercises?.[0]?.name || '';
    }, [countableLifts, routines]);

    const exerciseRange = globalPeriod === '90d' ? '3m' : '4w';
    const exerciseProgress = useMemo(
      () =>
        computeFilteredExerciseProgress({
          exerciseName: topExerciseName,
          liftLogs,
          metric: 'estimated1RmKg',
          rangePreset: exerciseRange,
          bodyweightKg: latestWeightKg,
        }),
      [topExerciseName, liftLogs, exerciseRange, latestWeightKg]
    );

    // 2. Muscle Volume Map preview
    const muscleWindow: 7 | 28 = globalPeriod === '7d' ? 7 : 28;
    const muscleMap = useMemo(
      () => computeWeeklyMuscleZoneMap(liftLogs, muscleWindow),
      [liftLogs, muscleWindow]
    );

    // 3. Weekly Load preview
    const loadWeeks = globalPeriod === '7d' ? 4 : globalPeriod === '90d' ? 12 : 6;
    const weeklyLoad = useMemo(
      () => computeWeeklyTrainingLoad(logs, liftLogs, loadWeeks),
      [logs, liftLogs, loadWeeks]
    );

    // 4. Alba Strength Levels preview
    const referenceBw =
      typeof latestWeightKg === 'number' && Number.isFinite(latestWeightKg) && latestWeightKg >= 35
        ? latestWeightKg
        : 72;
    const strengthRanks = useMemo(
      () => evaluateStrengthRanks(liftLogs, referenceBw, sex),
      [liftLogs, referenceBw, sex]
    );

    // 5. Calisthenics Skills preview
    const skillsProgress = useMemo(
      () => computeCalisthenicsSkillProgress(liftLogs),
      [liftLogs]
    );

    const longitudinalAnalysis = useMemo(
      () =>
        analyzeAthleteLongitudinalProgress({
          logs,
          liftLogs,
          routines,
        }),
      [logs, liftLogs, routines]
    );

    // 6. Period lift logbook & distribution preview
    const periodLifts = useMemo(
      () => countableLifts.filter((l) => isDateKeyWithinPeriod(l.dateKey, globalPeriod, todayKey)),
      [countableLifts, globalPeriod, todayKey]
    );

    const groupCounts = useMemo(() => {
      const map = new Map<string, number>();
      for (const l of periodLifts) {
        map.set(l.muscleGroup, (map.get(l.muscleGroup) || 0) + 1);
      }
      return Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([, count]) => ({ value: count, color: '#F04E23' }));
    }, [periodLifts]);

    const activeSkill = skillsProgress.skills.find((s) => s.sessionsCount > 0) || null;
    const evaluatedGroupsCount = Object.values(strengthRanks.muscleRanks).filter(
      (g) => g.bestEstimated1RmKg > 0
    ).length;

    return (
      <div
        data-testid="progress-tab-panel-fuerza"
        className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
      >
        <CompactMetricCard
          testId="compact-card-exercise-1rm"
          kicker="Curva 1RM · Epley"
          icon={<TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Progreso por ejercicio y 1RM"
          accentValue={exerciseProgress.bestEstimated1RmKg > 0}
          value={
            exerciseProgress.bestEstimated1RmKg > 0
              ? `${exerciseProgress.bestEstimated1RmKg.toFixed(1)} kg`
              : 'Sin cargas'
          }
          helper={
            topExerciseName
              ? `${topExerciseName} · ${exerciseProgress.points.length} reg.`
              : 'Registra series para ver tu curva'
          }
          miniVisual={
            <MiniSparklineSvg
              values={exerciseProgress.points.map((p) => p.value)}
              stroke="#F04E23"
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'exercise-1rm',
              title: 'Progreso por ejercicio y 1RM',
              subtitle: `Curva temporal y filtros (${globalPeriod})`,
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-muscle-map"
          kicker={`Mapa muscular · ${muscleWindow}d`}
          icon={<Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Volumen semanal por músculo"
          value={
            muscleMap.hasData
              ? `${muscleMap.totalEffectiveSets} series/sem`
              : 'Sin series'
          }
          helper={
            muscleMap.hasData
              ? `${muscleMap.zoneCounts.optima} en zona óptima · ${muscleMap.zoneCounts.alta} alta`
              : 'Toca para ver el mapa corporal SVG'
          }
          miniVisual={
            <MiniBarsSvg
              values={muscleMap.muscleGroupBars.map((b) => ({
                value: b.weeklySets,
                color: b.colorHex,
              }))}
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'muscle-map',
              title: 'Volumen semanal por músculo',
              subtitle: 'Mapa corporal SVG Alba y zonas de estímulo',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-weekly-load"
          kicker={`Carga RPE × min · ${loadWeeks} sem`}
          icon={<BarChart3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Carga semanal vs. promedio"
          value={
            weeklyLoad.currentWeekLoad > 0
              ? `${weeklyLoad.currentWeekLoad.toLocaleString('es-ES')} UA`
              : 'Sin RPE'
          }
          helper={
            weeklyLoad.averageLoad > 0
              ? `Media reciente: ${weeklyLoad.averageLoad.toLocaleString('es-ES')} UA`
              : 'Califica RPE o sensación post-entreno'
          }
          miniVisual={
            <MiniBarsSvg
              values={weeklyLoad.buckets.map((b) => ({
                value: b.loadUnits,
                color:
                  b.status === 'alta'
                    ? '#F04E23'
                    : b.status === 'optima'
                    ? '#10B981'
                    : '#38BDF8',
              }))}
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'weekly-load',
              title: 'Carga semanal de entrenamiento',
              subtitle: 'Comparativa de carga interna RPE × minutos',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-strength-levels"
          kicker="Fuerza relativa"
          icon={<Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Niveles de fuerza Alba"
          value={
            evaluatedGroupsCount > 0 ? strengthRanks.overallRank.label : 'Sin evaluar'
          }
          helper={
            evaluatedGroupsCount > 0
              ? `${evaluatedGroupsCount} de 6 grupos evaluados`
              : 'Registra tus básicos para desbloquear rango'
          }
          miniVisual={
            <MiniProgressBar
              percent={
                evaluatedGroupsCount > 0 ? Math.round((evaluatedGroupsCount / 6) * 100) : 0
              }
              color="#F04E23"
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'strength-levels',
              title: 'Niveles de fuerza Alba',
              subtitle: 'Rangos relativos por grupo muscular',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-calisthenics-skills"
          kicker="Calistenia y skills"
          icon={<Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Habilidades de calistenia"
          value={
            activeSkill
              ? activeSkill.metricMode === 'hold' && activeSkill.bestHoldSeconds > 0
                ? `${activeSkill.bestHoldSeconds} s`
                : activeSkill.bestReps > 0
                ? `${activeSkill.bestReps} reps`
                : activeSkill.currentStageLabel
              : 'Sin skills'
          }
          helper={
            activeSkill
              ? `${activeSkill.name} · ${skillsProgress.trackedCount} activas`
              : 'Registra dominadas, fondos, pino o muscle-up'
          }
          miniVisual={
            <MiniBarsSvg
              values={skillsProgress.skills.slice(0, 5).map((s) => ({
                value: s.sessionsCount,
                color: s.sessionsCount > 0 ? '#10B981' : '#52525B',
              }))}
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'calisthenics-skills',
              title: 'Habilidades de calistenia',
              subtitle: 'Progresiones isométricas, lastradas y dinámicas',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-lift-logbook"
          kicker={`Bitácora y distribución (${globalPeriod})`}
          icon={<Dumbbell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Marcas, dominios y distribución"
          value={
            periodLifts.length > 0
              ? `${periodLifts.length} ${periodLifts.length === 1 ? 'marca' : 'marcas'}`
              : 'Sin marcas'
          }
          helper={`${countableLifts.length} en total · Abrir bitácora y multi-dominio`}
          miniVisual={<MiniBarsSvg values={groupCounts} defaultColor="#F04E23" />}
          onOpenDetail={() =>
            onOpenSheet({
              id: 'lift-logbook-analytics',
              title: 'Bitácora de cargas y distribución',
              subtitle: 'Analítica multi-dominio, distribución y registro de marcas',
            })
          }
        />

        {longitudinalAnalysis.exercises.length > 0 && (
          <section
            aria-label="Clasificación longitudinal de ejercicios"
            data-testid="progress-strength-longitudinal-card"
            className="sm:col-span-2 rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#F04E23]">
                Diagnóstico longitudinal por ejercicio (observado vs tendencia)
              </p>
              <span className="text-xs font-mono-num text-[var(--alba-ink-muted)]">
                Estado global: {longitudinalAnalysis.overallStateLabel}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {longitudinalAnalysis.exercises.slice(0, 4).map((ex) => (
                <div
                  key={ex.exerciseName}
                  className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[var(--alba-ink)] truncate">{ex.exerciseName}</strong>
                    <span className="font-mono-num text-[#F04E23] shrink-0">
                      {ex.observedRecent1RM > 0 ? `1RM ${ex.observedRecent1RM} kg` : `${ex.sessionsCount} ses.`}
                    </span>
                  </div>
                  <p className="font-semibold text-[var(--alba-ink-secondary)]">
                    {ex.stateLabel} · confianza {ex.confidence}
                  </p>
                  <p className="text-[var(--alba-ink-muted)]">
                    {ex.projected4Session1RM !== null
                      ? `Proyección orientativa (+4 ses.): ~${ex.projected4Session1RM} kg (no observado)`
                      : ex.explanation}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }
);
