import React, { useEffect, useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { Button, Card } from './ui';
import { AppLanguageCode, LengthUnit, SCHEMA_BOUNDS, UserProfile, WeightLog, WeightUnit } from '../types';
import { formatReadableDateEs } from '../utils/fitnessUtils';
import {
  convertCmToDisplay,
  convertDisplayToCm,
  formatLengthUnit,
  formatWeightUnit,
  tAlba,
} from '../utils/i18n';

interface BMICardProps {
  profile: UserProfile;
  weights: WeightLog[];
  weightUnit?: WeightUnit;
  lengthUnit?: LengthUnit;
  language?: AppLanguageCode;
  onSaveHeight: (heightCm: number) => Promise<void>;
}

interface BMICategory {
  label: string;
  textClass: string;
  dotClass: string;
}

function classifyBMI(bmi: number): BMICategory {
  if (bmi < 18.5) {
    return {
      label: 'Bajo peso',
      textClass: 'text-sky-600 dark:text-sky-400',
      dotClass: 'bg-sky-500',
    };
  }
  if (bmi < 25) {
    return {
      label: 'Peso normal',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      dotClass: 'bg-emerald-500',
    };
  }
  if (bmi < 30) {
    return {
      label: 'Sobrepeso',
      textClass: 'text-amber-600 dark:text-amber-400',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    label: 'Obesidad',
    textClass: 'text-red-600 dark:text-red-400',
    dotClass: 'bg-red-500',
  };
}

export const BMICard: React.FC<BMICardProps> = React.memo(({
  profile,
  weights,
  weightUnit = 'kg',
  lengthUnit = 'cm',
  language = 'es',
  onSaveHeight,
}) => {
  const latestWeight = useMemo(() => {
    if (weights.length === 0) return null;
    return weights.reduce((latest, item) =>
      item.dateKey.localeCompare(latest.dateKey) > 0 ? item : latest
    );
  }, [weights]);
  const [editingHeight, setEditingHeight] = useState(false);
  const [heightInput, setHeightInput] = useState<string>(
    String(convertCmToDisplay(profile.heightCm || 170, lengthUnit))
  );
  const [savingHeight, setSavingHeight] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setHeightInput(String(convertCmToDisplay(profile.heightCm || 170, lengthUnit)));
  }, [profile.heightCm, lengthUnit]);

  const bmiData = useMemo(() => {
    const heightCm = profile.heightCm;
    if (!heightCm || !latestWeight) return null;
    const heightM = heightCm / 100;
    const bmi = Number((latestWeight.weightKg / (heightM * heightM)).toFixed(1));
    const category = classifyBMI(bmi);
    const minHealthyKg = Number((18.5 * heightM * heightM).toFixed(1));
    const maxHealthyKg = Number((24.9 * heightM * heightM).toFixed(1));
    const positionPct = Math.min(100, Math.max(0, ((bmi - 15) / (40 - 15)) * 100));
    return {
      bmi,
      category,
      minHealthyKg,
      maxHealthyKg,
      positionPct,
      heightCm,
    };
  }, [profile.heightCm, latestWeight]);

  const minHeightDisplay = convertCmToDisplay(SCHEMA_BOUNDS.MIN_HEIGHT_CM, lengthUnit);
  const maxHeightDisplay = convertCmToDisplay(SCHEMA_BOUNDS.MAX_HEIGHT_CM, lengthUnit);

  const handleHeightSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const displayVal = Number(heightInput);
    const heightCmVal = Math.round(convertDisplayToCm(displayVal, lengthUnit));
    if (
      !Number.isFinite(displayVal) ||
      heightCmVal < SCHEMA_BOUNDS.MIN_HEIGHT_CM ||
      heightCmVal > SCHEMA_BOUNDS.MAX_HEIGHT_CM
    ) {
      setErrorMsg(
        `Ingresa una estatura válida entre ${minHeightDisplay} y ${maxHeightDisplay} ${lengthUnit}.`
      );
      return;
    }
    setSavingHeight(true);
    try {
      await onSaveHeight(heightCmVal);
      setEditingHeight(false);
    } catch {
      setErrorMsg('No se pudo guardar tu estatura. Verifica tu conexión.');
    } finally {
      setSavingHeight(false);
    }
  };

  // Map BMI [15..40] onto semicircle angle [-82deg..+82deg] (0deg = straight up at BMI 24.5)
  const gaugeNeedleDeg = useMemo(() => {
    if (!bmiData) return 0;
    const b = bmiData.bmi;
    // Piecewise linear mapping matching the 4 visual quadrants:
    // 15..18.5 -> -82..-45 | 18.5..25 -> -45..0 | 25..30 -> 0..45 | 30..40 -> 45..82
    if (b <= 15) return -82;
    if (b < 18.5) return -82 + ((b - 15) / 3.5) * 37;
    if (b < 25) return -45 + ((b - 18.5) / 6.5) * 45;
    if (b < 30) return ((b - 25) / 5) * 45;
    if (b < 40) return 45 + ((b - 30) / 10) * 37;
    return 82;
  }, [bmiData]);

  return (
    <Card padding="lg" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-1.5`}>
            <Activity className="w-4 h-4 text-[#14B88A] shrink-0" />
            <span>{tAlba(language, 'tracker.bmiTitle')}</span>
          </p>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Referencia orientativa según peso y estatura
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={() => {
            setErrorMsg('');
            setHeightInput(String(convertCmToDisplay(profile.heightCm || 170, lengthUnit)));
            setEditingHeight((v) => !v);
          }}
          className="self-start shrink-0"
        >
          {profile.heightCm
            ? `${formatLengthUnit(profile.heightCm, lengthUnit)} · Editar`
            : 'Configurar estatura'}
        </Button>
      </div>

      {editingHeight && (
        <form
          onSubmit={handleHeightSubmit}
          className="pt-4 border-t border-[var(--alba-hairline)] flex flex-col sm:flex-row sm:items-end gap-3"
        >
          <div className="flex-1 min-w-0">
            <label className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
              {tAlba(language, 'tracker.height')} ({lengthUnit})
            </label>
            <input
              type="number"
              required
              step={lengthUnit === 'in' ? '0.1' : '1'}
              min={minHeightDisplay}
              max={maxHeightDisplay}
              value={heightInput}
              onChange={(e) => setHeightInput(e.target.value)}
              className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num text-[var(--alba-ink)]"
            />
          </div>
          <Button type="submit" disabled={savingHeight} className="shrink-0">
            {savingHeight ? tAlba(language, 'nav.saving') : 'Guardar estatura'}
          </Button>
          {errorMsg && (
            <p role="alert" aria-live="polite" className="w-full text-xs font-semibold text-red-600 dark:text-red-400">
              {errorMsg}
            </p>
          )}
        </form>
      )}

      {!bmiData ? (
        <div className={`pt-4 border-t border-dashed border-[var(--alba-hairline-strong)] text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
          {!profile.heightCm && !latestWeight
            ? `Configura tu estatura (${lengthUnit}) y registra al menos un peso corporal para calcular tu IMC automáticamente.`
            : !profile.heightCm
            ? `Falta tu estatura en ${lengthUnit} para calcular el IMC. Toca "Configurar estatura".`
            : 'Registra tu primer peso corporal para calcular tu IMC automáticamente.'}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Semicircular 4-Zone BMI Arc Gauge */}
          <div className="flex flex-col items-center">
            <div className="relative w-full max-w-[300px] mx-auto">
              <svg
                viewBox="0 0 260 152"
                className="w-full h-auto block overflow-visible"
                role="img"
                aria-label={`Medidor de IMC: ${bmiData.bmi.toFixed(1)}, ${bmiData.category.label}`}
              >
                {/* 4 Color-Coded Arc Segments (center 130, 134, radius 92) */}
                {/* Bajo: -180deg to -135deg */}
                <path
                  d="M 38 134 A 92 92 0 0 1 64.9 68.9"
                  fill="none"
                  stroke="#0EA5A4"
                  strokeWidth="16"
                  strokeLinecap="butt"
                />
                {/* Normal: -135deg to -90deg */}
                <path
                  d="M 67.2 66.7 A 92 92 0 0 1 128.4 42"
                  fill="none"
                  stroke="#14B88A"
                  strokeWidth="16"
                  strokeLinecap="butt"
                />
                {/* Sobrepeso: -90deg to -45deg */}
                <path
                  d="M 131.6 42 A 92 92 0 0 1 192.8 66.7"
                  fill="none"
                  stroke="#F04E23"
                  strokeWidth="16"
                  strokeLinecap="butt"
                />
                {/* Obesidad: -45deg to 0deg */}
                <path
                  d="M 195.1 68.9 A 92 92 0 0 1 222 134"
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="16"
                  strokeLinecap="butt"
                />

                {/* Outer Zone Labels */}
                <text
                  x="22"
                  y="94"
                  textAnchor="middle"
                  className="fill-[var(--alba-ink-muted)] text-xs font-semibold"
                >
                  Bajo
                </text>
                <text
                  x="86"
                  y="24"
                  textAnchor="middle"
                  className="fill-[var(--alba-ink-muted)] text-xs font-semibold"
                >
                  Normal
                </text>
                <text
                  x="174"
                  y="24"
                  textAnchor="middle"
                  className="fill-[var(--alba-ink-muted)] text-xs font-semibold"
                >
                  Sobrepeso
                </text>
                <text
                  x="236"
                  y="94"
                  textAnchor="middle"
                  className="fill-[var(--alba-ink-muted)] text-xs font-semibold"
                >
                  Obesidad
                </text>

                {/* Dynamic Rotating Orange Needle Pointer */}
                <g
                  transform={`rotate(${gaugeNeedleDeg} 130 134)`}
                  style={{ transition: 'transform 350ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                >
                  <polygon
                    points="130,54 123,132 137,132"
                    fill="#F04E23"
                  />
                  <circle
                    cx="130"
                    cy="134"
                    r="8"
                    fill="#F04E23"
                    stroke="var(--alba-surface)"
                    strokeWidth="3"
                  />
                </g>
              </svg>

              {/* Centered Big Primary BMI Value */}
              <div className="text-center -mt-2 space-y-0.5">
                <p
                  data-testid="bmi-gauge-value"
                  className={`font-display font-mono-num text-4xl font-extrabold tracking-tight leading-none ${ALBA_CLASSES.textPrimary}`}
                >
                  {bmiData.bmi.toFixed(1)}
                </p>
                <p className={`text-sm font-bold ${bmiData.category.textClass}`}>
                  {bmiData.category.label}
                </p>
              </div>
            </div>
          </div>

          <div className={`pt-4 border-t border-[var(--alba-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${ALBA_CLASSES.textMuted}`}>
            <p className="font-mono-num">
              {latestWeight ? formatWeightUnit(latestWeight.weightKg, weightUnit) : ''} ·{' '}
              {formatLengthUnit(bmiData.heightCm, lengthUnit)} ·{' '}
              {latestWeight ? formatReadableDateEs(latestWeight.dateKey) : ''}
            </p>
            <p>
              {tAlba(language, 'tracker.healthyRange')}:{' '}
              <strong className={`font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                {formatWeightUnit(bmiData.minHealthyKg, weightUnit)} –{' '}
                {formatWeightUnit(bmiData.maxHealthyKg, weightUnit)}
              </strong>
            </p>
          </div>
        </div>
      )}
    </Card>
  );
});
