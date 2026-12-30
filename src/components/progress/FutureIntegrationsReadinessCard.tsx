import React, { useMemo } from 'react';
import { Pill } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import type { NutritionLog } from '../../types';
import { computeKeyMicronutrientsSummary } from '../../utils/progressAnalyticsEngine';

interface FutureIntegrationsReadinessCardProps {
  nutritionLogs: NutritionLog[];
}

export const FutureIntegrationsReadinessCard: React.FC<FutureIntegrationsReadinessCardProps> =
  React.memo(({ nutritionLogs }) => {
    const micronutrients = useMemo(
      () => computeKeyMicronutrientsSummary(nutritionLogs),
      [nutritionLogs]
    );

    return (
      <section
        data-chart-type="readiness-contracts"
        aria-labelledby="progress-integrations-heading"
        className={`${ALBA_CLASSES.surfaceCard} p-5 sm:p-6 space-y-4`}
      >
        <div className="space-y-1">
          <p className={`text-xs font-semibold ${ALBA_CLASSES.textAccent}`}>
            Datos reales registrados · Sin simulaciones
          </p>
          <h2
            id="progress-integrations-heading"
            className={`font-display text-lg sm:text-xl font-bold ${ALBA_CLASSES.textPrimary}`}
          >
            Micronutrientes clave (hoy)
          </h2>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Solo mostramos métricas respaldadas por tus registros reales de nutrición. Las integraciones externas de relojes y CSV se activarán cuando cuenten con sincronización real.
          </p>
        </div>

        <div className={`${ALBA_CLASSES.surfaceSubtle} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Pill className={`w-4 h-4 ${ALBA_CLASSES.textAccent}`} aria-hidden="true" />
              <h3 className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                Resumen de hoy
              </h3>
            </div>
            <span className={`text-xs ${ALBA_CLASSES.textMuted}`}>Sin ceros falsos</span>
          </div>

          <div className={`${ALBA_CLASSES.hairlineDivider} text-xs`}>
            {micronutrients.map((item) => (
              <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>{item.label}</p>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
                    {item.referenceNote}
                  </p>
                </div>
                <span
                  className={`font-mono-num font-bold shrink-0 ${
                    item.status === 'measured'
                      ? 'text-emerald-500'
                      : ALBA_CLASSES.textMuted
                  }`}
                >
                  {item.loggedValue !== null ? `${item.loggedValue} ${item.unit}` : 'Sin registro'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  });
