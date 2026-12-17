import React, { useMemo } from 'react';
import { Activity, Ruler, Scale, Utensils } from 'lucide-react';
import type {
  NutritionLog,
  UserAppPreferences,
  UserProfile,
  WeightLog,
} from '../../../types';
import { getTodayKey } from '../../../utils/fitnessUtils';
import { formatWeightUnit } from '../../../utils/i18n';
import { computeDailyNutritionTotals } from '../../../utils/nutritionPlanner';
import { computeSmoothedWeightAndGoal } from '../../../utils/progressAnalyticsEngine';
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

export interface ProgressBodyTabProps {
  profile: UserProfile;
  weights: WeightLog[];
  nutritionLogs: NutritionLog[];
  userAppPrefs?: UserAppPreferences;
  globalPeriod: ProgressGlobalPeriod;
  onOpenSheet: (req: ProgressSheetRequest) => void;
}

function getBmiCategoryLabel(bmi: number): string {
  if (bmi < 18.5) return 'Bajo peso';
  if (bmi < 25) return 'Peso normal';
  if (bmi < 30) return 'Sobrepeso';
  return 'Obesidad';
}

export const ProgressBodyTab: React.FC<ProgressBodyTabProps> = React.memo(
  ({ profile, weights, nutritionLogs, userAppPrefs, globalPeriod, onOpenSheet }) => {
    const todayKey = getTodayKey();
    const weightUnit = userAppPrefs?.weightUnit || 'kg';

    const weightSummary = useMemo(
      () =>
        computeSmoothedWeightAndGoal({
          weights,
          targetWeightKg: userAppPrefs?.targetWeightKg,
        }),
      [weights, userAppPrefs?.targetWeightKg]
    );

    const periodWeightPoints = useMemo(
      () =>
        weightSummary.points.filter((p) =>
          isDateKeyWithinPeriod(p.dateKey, globalPeriod, todayKey)
        ),
      [weightSummary.points, globalPeriod, todayKey]
    );

    const sparklinePoints =
      periodWeightPoints.length >= 2
        ? periodWeightPoints.map((p) => p.smoothedWeightKg)
        : weightSummary.points.slice(-10).map((p) => p.smoothedWeightKg);

    const latestWeightKg = weightSummary.latestRawKg;
    const bmiValue = useMemo(() => {
      if (!profile.heightCm || !latestWeightKg || profile.heightCm <= 0) return null;
      const hm = profile.heightCm / 100;
      return latestWeightKg / (hm * hm);
    }, [profile.heightCm, latestWeightKg]);

    const todayNutrition = useMemo(
      () => nutritionLogs.filter((n) => n.dateKey === todayKey),
      [nutritionLogs, todayKey]
    );
    const todayTotals = useMemo(
      () => computeDailyNutritionTotals(todayNutrition),
      [todayNutrition]
    );

    const periodNutritionDays = useMemo(() => {
      const days = new Set<string>();
      for (const n of nutritionLogs) {
        if (isDateKeyWithinPeriod(n.dateKey, globalPeriod, todayKey)) {
          days.add(n.dateKey);
        }
      }
      return days.size;
    }, [nutritionLogs, globalPeriod, todayKey]);

    return (
      <div
        data-testid="progress-tab-panel-cuerpo"
        className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
      >
        <CompactMetricCard
          testId="compact-card-body-weight"
          kicker={`Tendencia EWMA (${globalPeriod})`}
          icon={<Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Peso corporal y meta"
          accentValue={latestWeightKg !== null}
          value={
            latestWeightKg !== null ? formatWeightUnit(latestWeightKg, weightUnit) : 'Sin pesajes'
          }
          helper={
            weightSummary.weeklyRateKg !== null
              ? `Ritmo ${weightSummary.weeklyRateKg > 0 ? '+' : ''}${weightSummary.weeklyRateKg.toFixed(2)} kg/sem · ${weights.length} reg.`
              : userAppPrefs?.targetWeightKg
              ? `Meta ${formatWeightUnit(userAppPrefs.targetWeightKg, weightUnit)}`
              : 'Registra pesajes para ver tendencia suavizada'
          }
          miniVisual={<MiniSparklineSvg values={sparklinePoints} stroke="#F04E23" />}
          onOpenDetail={() =>
            onOpenSheet({
              id: 'body-weight',
              title: 'Peso corporal y meta (EWMA)',
              subtitle: 'Tendencia suavizada, meta personal e historial de pesajes',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-body-measurements"
          kicker="Antropometría y fotos"
          icon={<Ruler className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Medidas corporales y progreso visual"
          value={
            profile.heightCm ? `${profile.heightCm} cm` : 'Sin medidas'
          }
          helper="Cintura, perímetros y comparativa de fotos privadas"
          miniVisual={
            <MiniBarsSvg
              values={[
                { value: profile.heightCm ? 72 : 20, color: '#38BDF8' },
                { value: latestWeightKg ? 85 : 20, color: '#F04E23' },
                { value: periodNutritionDays > 0 ? 64 : 20, color: '#10B981' },
              ]}
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'body-measurements',
              title: 'Medidas corporales y fotos',
              subtitle: 'Registro de perímetros y comparativa visual privada',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-bmi"
          kicker="Composición base"
          icon={<Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="IMC y estatura"
          value={bmiValue !== null ? bmiValue.toFixed(1) : 'Sin dato'}
          helper={
            bmiValue !== null
              ? `${getBmiCategoryLabel(bmiValue)} · ${profile.heightCm} cm`
              : 'Registra estatura y peso para calcular IMC'
          }
          miniVisual={
            <MiniProgressBar
              percent={
                bmiValue !== null
                  ? Math.min(100, Math.max(8, Math.round(((bmiValue - 15) / 20) * 100)))
                  : 0
              }
              color={
                bmiValue !== null && bmiValue >= 18.5 && bmiValue < 25 ? '#10B981' : '#F04E23'
              }
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'bmi-height',
              title: 'IMC y estatura',
              subtitle: 'Índice de masa corporal y actualización de estatura',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-nutrition-macros"
          kicker={`Nutrición (${globalPeriod})`}
          icon={<Utensils className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Calorías y macros diarios"
          value={
            todayNutrition.length > 0
              ? `${Math.round(todayTotals.caloriesKcal)} kcal`
              : 'Sin comidas hoy'
          }
          helper={
            todayNutrition.length > 0
              ? `P ${Math.round(todayTotals.proteinG)}g · C ${Math.round(todayTotals.carbsG)}g · G ${Math.round(todayTotals.fatG)}g`
              : `${periodNutritionDays} ${periodNutritionDays === 1 ? 'día registrado' : 'días registrados'} en ${globalPeriod}`
          }
          miniVisual={
            <MiniBarsSvg
              values={[
                { value: todayTotals.proteinG, color: '#F04E23' },
                { value: todayTotals.carbsG, color: '#38BDF8' },
                { value: todayTotals.fatG, color: '#EAB308' },
              ]}
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'nutrition-macros',
              title: 'Calorías y macros',
              subtitle: 'Cálculo orientativo según edad, sexo, peso y objetivo',
            })
          }
        />
      </div>
    );
  }
);
