import React, { useMemo } from 'react';
import { Award, Download, FileText, Trophy } from 'lucide-react';
import type {
  AttendanceLog,
  LiftLog,
  NutritionLog,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../../../types';
import { getTodayKey, isCountableAttendanceLog } from '../../../utils/fitnessUtils';
import {
  CompactMetricCard,
  MiniBarsSvg,
  MiniProgressBar,
} from '../CompactMetricCard';
import {
  isDateKeyWithinPeriod,
  type ProgressGlobalPeriod,
  type ProgressSheetRequest,
} from '../progressTypes';

export interface ProgressAchievementsTabProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  liftLogs: LiftLog[];
  nutritionLogs: NutritionLog[];
  routines: WorkoutRoutine[];
  globalPeriod: ProgressGlobalPeriod;
  onOpenSheet: (req: ProgressSheetRequest) => void;
}

export const ProgressAchievementsTab: React.FC<ProgressAchievementsTabProps> = React.memo(
  ({
    profile,
    logs,
    weights,
    liftLogs,
    nutritionLogs,
    routines,
    globalPeriod,
    onOpenSheet,
  }) => {
    const todayKey = getTodayKey();
    const currentMonthPrefix = todayKey.slice(0, 7);
    const validLogs = useMemo(() => logs.filter(isCountableAttendanceLog), [logs]);

    const periodSessions = useMemo(
      () => validLogs.filter((l) => isDateKeyWithinPeriod(l.dateKey, globalPeriod, todayKey)),
      [validLogs, globalPeriod, todayKey]
    );

    const monthSessionsCount = useMemo(
      () => validLogs.filter((l) => l.dateKey.startsWith(currentMonthPrefix)).length,
      [validLogs, currentMonthPrefix]
    );

    const weeklyTarget =
      typeof profile.weeklyTargetDays === 'number' &&
      Number.isFinite(profile.weeklyTargetDays) &&
      profile.weeklyTargetDays >= 1
        ? Math.min(7, Math.round(profile.weeklyTargetDays))
        : null;
    const monthlyTargetEstimate = weeklyTarget !== null ? weeklyTarget * 4 : null;
    const monthPct =
      monthlyTargetEstimate !== null
        ? Math.min(100, Math.round((monthSessionsCount / monthlyTargetEstimate) * 100))
        : 0;

    const totalRecords =
      logs.length + weights.length + liftLogs.length + nutritionLogs.length + routines.length;

    // Simple visual progression reflecting real session milestones
    const milestoneTarget = validLogs.length < 10 ? 10 : validLogs.length < 30 ? 30 : 100;
    const milestonePct = Math.min(100, Math.round((validLogs.length / milestoneTarget) * 100));

    return (
      <div
        data-testid="progress-tab-panel-logros"
        className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
      >
        <CompactMetricCard
          testId="compact-card-challenges"
          kicker={`Desafíos (${globalPeriod})`}
          icon={<Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Desafíos activos"
          accentValue={periodSessions.length > 0}
          value={
            periodSessions.length > 0
              ? `${periodSessions.length} ${periodSessions.length === 1 ? 'sesión' : 'sesiones'}`
              : 'Sin actividad'
          }
          helper="Retos de asistencia, cargas y hábitos nutricionales"
          miniVisual={<MiniProgressBar percent={monthPct} color="#F04E23" />}
          onOpenDetail={() =>
            onOpenSheet({
              id: 'challenges',
              title: 'Desafíos activos',
              subtitle: 'Progreso real en tus retos deportivos',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-achievements"
          kicker="Insignias y hitos"
          icon={<Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Logros desbloqueados"
          value={`${validLogs.length} ${validLogs.length === 1 ? 'entreno' : 'entrenos'}`}
          helper={`Próximo hito de sesiones: ${milestoneTarget}`}
          miniVisual={<MiniProgressBar percent={milestonePct} color="#10B981" />}
          onOpenDetail={() =>
            onOpenSheet({
              id: 'achievements',
              title: 'Logros e insignias',
              subtitle: 'Reconocimientos basados en tu constancia real',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-monthly-report"
          kicker="Reporte mensual"
          icon={<FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Informe mensual PDF"
          value={
            monthSessionsCount > 0
              ? `${monthSessionsCount} ${monthSessionsCount === 1 ? 'sesión' : 'sesiones'}`
              : 'Mes sin sesiones'
          }
          helper="Incluye hidratación en la nube, sueño, peso y asistencias"
          miniVisual={
            <MiniBarsSvg
              values={[
                { value: monthSessionsCount, color: '#F04E23' },
                { value: weights.length, color: '#38BDF8' },
                { value: routines.length, color: '#10B981' },
              ]}
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'monthly-report',
              title: 'Informe mensual',
              subtitle: 'Resumen descargable de tu evolución del mes',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-data-portability"
          kicker="Portabilidad"
          icon={<Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Respaldo CSV / JSON"
          value={`${totalRecords} registros`}
          helper="Descarga tu historial real de entrenamientos y nutrición"
          miniVisual={
            <MiniBarsSvg
              values={[
                { value: logs.length, color: '#F04E23' },
                { value: liftLogs.length, color: '#10B981' },
                { value: weights.length, color: '#38BDF8' },
                { value: nutritionLogs.length, color: '#EAB308' },
              ]}
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'data-portability',
              title: 'Respaldo y exportación de progreso',
              subtitle: 'Descarga tus datos personales en CSV o JSON',
            })
          }
        />
      </div>
    );
  }
);
