import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Pill, Watch } from 'lucide-react';
import type { NutritionLog } from '../../types';
import {
  FUTURE_WEARABLE_PROVIDERS,
  inspectExternalHistoryCsv,
  type ExternalHistoryImportPreview,
} from '../../types/futureIntegrations';
import { computeKeyMicronutrientsSummary } from '../../utils/progressAnalyticsEngine';

interface FutureIntegrationsReadinessCardProps {
  nutritionLogs: NutritionLog[];
}

export const FutureIntegrationsReadinessCard: React.FC<FutureIntegrationsReadinessCardProps> =
  React.memo(({ nutritionLogs }) => {
    const [csvText, setCsvText] = useState('');
    const [preview, setPreview] = useState<ExternalHistoryImportPreview | null>(null);

    const micronutrients = useMemo(
      () => computeKeyMicronutrientsSummary(nutritionLogs),
      [nutritionLogs]
    );

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        setCsvText(text.slice(0, 60000));
        setPreview(inspectExternalHistoryCsv(text));
      };
      reader.readAsText(file);
    };

    const handleInspectText = () => {
      if (!csvText.trim()) return;
      setPreview(inspectExternalHistoryCsv(csvText));
    };

    return (
      <section
        data-chart-type="readiness-contracts"
        aria-labelledby="progress-integrations-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-6"
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#F04E23]">
            Ecosistema extensible · Datos honestos sin lecturas inventadas
          </p>
          <h2
            id="progress-integrations-heading"
            className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
          >
            Relojes/anillos, importador CSV y micronutrientes clave
          </h2>
          <p className="text-xs text-[var(--alba-ink-muted)]">
            Arquitectura preparada para conectar fuentes externas cuando estén habilitadas. Mientras no exista una medición real, mostramos el estado vacío transparente.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. Wearables & Rings */}
          <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Watch className="w-4 h-4 text-[#F04E23]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                  Relojes y anillos
                </h3>
              </div>
              <span className="text-xs text-[var(--alba-ink-muted)]">0 vinculados</span>
            </div>

            <div className="divide-y divide-[var(--alba-hairline)] text-xs">
              {FUTURE_WEARABLE_PROVIDERS.map((provider) => (
                <div key={provider.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--alba-ink)]">{provider.name}</p>
                    <p className="text-[11px] text-[var(--alba-ink-muted)] truncate">
                      {provider.supportedMetrics.join(' · ')}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--alba-ink-muted)] shrink-0">
                    Próximamente
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Strong / Hevy CSV Preview Inspector */}
          <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#F04E23]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                Importar historial (Strong / Hevy CSV)
              </h3>
            </div>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Previsualiza un archivo CSV exportado desde Strong o Hevy para validar columnas y ejercicios detectados (solo lectura previa).
            </p>

            <label className="block">
              <span className="sr-only">Subir archivo CSV de Strong o Hevy</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="block w-full text-xs text-[var(--alba-ink-muted)] file:mr-3 file:min-h-[44px] file:px-3 file:rounded-[var(--alba-radius-sm)] file:border file:border-[var(--alba-hairline-strong)] file:bg-[var(--alba-surface)] dark:file:bg-[#13161B] file:text-xs file:font-semibold file:text-[var(--alba-ink)]"
              />
            </label>

            <textarea
              rows={3}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="O pega aquí las primeras líneas de tu CSV (Date, Exercise Name, Weight, Reps...)"
              aria-label="Pegar contenido CSV de Strong o Hevy"
              className="w-full rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] p-2.5 text-xs font-mono-num text-[var(--alba-ink)]"
            />

            <button
              type="button"
              onClick={handleInspectText}
              disabled={!csvText.trim()}
              className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23] transition-colors disabled:opacity-40"
            >
              Validar formato CSV
            </button>

            {preview && (
              <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-3 text-xs space-y-1">
                <p className="font-semibold text-[var(--alba-ink)]">
                  Formato:{' '}
                  {preview.source === 'hevy_csv'
                    ? 'Hevy CSV'
                    : preview.source === 'strong_csv'
                    ? 'Strong CSV'
                    : 'No reconocido'}{' '}
                  · <span className="font-mono-num">{preview.parsedRowsCount} filas</span>
                  {preview.uniqueSessionsCount > 0 && (
                    <span className="font-mono-num">
                      {' '}· {preview.uniqueSessionsCount} sesiones
                    </span>
                  )}
                </p>
                {preview.sampleRows.length > 0 && (
                  <p className="text-[var(--alba-ink-muted)]">
                    Ejercicios:{' '}
                    {Array.from(new Set(preview.sampleRows.map((r) => r.exerciseName))).join(', ')}
                  </p>
                )}
                {preview.warnings.map((w) => (
                  <p key={w} className="text-amber-500">
                    {w}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* 3. Key Micronutrients (Honest Logged vs Untracked) */}
          <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pill className="w-4 h-4 text-[#F04E23]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                  Micronutrientes clave (hoy)
                </h3>
              </div>
              <span className="text-xs text-[var(--alba-ink-muted)]">Sin ceros falsos</span>
            </div>

            <div className="divide-y divide-[var(--alba-hairline)] text-xs">
              {micronutrients.map((item) => (
                <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--alba-ink)]">{item.label}</p>
                    <p className="text-[11px] text-[var(--alba-ink-muted)] truncate">
                      {item.referenceNote}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num font-bold shrink-0 ${
                      item.status === 'measured'
                        ? 'text-emerald-500'
                        : 'text-[var(--alba-ink-muted)]'
                    }`}
                  >
                    {item.loggedValue !== null ? `${item.loggedValue} ${item.unit}` : 'Sin registro'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  });
