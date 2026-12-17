import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Disc,
  Hand,
  HelpCircle,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  PLATE_PRESET_DIAMETERS_CM,
  type HandSizePreset,
  type PlateSizePreset,
  type VisualCalibrationReference,
} from '../../../shared/portionEstimationEngine';
import type { FoodPhotoQualityReport } from '../../utils/imageQualityValidator';

interface GuidedCaptureReferenceBarProps {
  calibration: VisualCalibrationReference;
  onChangeCalibration: (next: VisualCalibrationReference) => void;
  secondaryPhotoPreview: string | null;
  onPickSecondaryPhoto: () => void;
  onRemoveSecondaryPhoto: () => void;
  imageQuality: FoodPhotoQualityReport | null;
  onRetakePrimaryPhoto?: () => void;
  personalLearningAuthorized: boolean;
  onTogglePersonalLearning: (authorized: boolean) => void;
  disabled?: boolean;
}

const PLATE_PRESETS: Array<{ id: PlateSizePreset; label: string; cm: number | null }> = [
  { id: 'pequeno', label: 'Pequeño (20 cm)', cm: PLATE_PRESET_DIAMETERS_CM.pequeno },
  { id: 'mediano', label: 'Mediano (26 cm)', cm: PLATE_PRESET_DIAMETERS_CM.mediano },
  { id: 'grande', label: 'Grande (30 cm)', cm: PLATE_PRESET_DIAMETERS_CM.grande },
  { id: 'personalizado', label: 'Otro (cm)', cm: null },
];

const HAND_PRESETS: Array<{ id: HandSizePreset; label: string }> = [
  { id: 'pequena', label: 'Pequeña' },
  { id: 'mediana', label: 'Mediana' },
  { id: 'grande', label: 'Grande' },
];

export const GuidedCaptureReferenceBar: React.FC<GuidedCaptureReferenceBarProps> = ({
  calibration,
  onChangeCalibration,
  secondaryPhotoPreview,
  onPickSecondaryPhoto,
  onRemoveSecondaryPhoto,
  imageQuality,
  onRetakePrimaryPhoto,
  personalLearningAuthorized,
  onTogglePersonalLearning,
  disabled = false,
}) => {
  const [guideOpen, setGuideOpen] = useState(false);

  const selectKind = (kind: VisualCalibrationReference['kind']) => {
    if (disabled) return;
    if (kind === 'plate') {
      onChangeCalibration({
        kind: 'plate',
        platePreset: calibration.platePreset || 'mediano',
        plateDiameterCm:
          calibration.plateDiameterCm ?? PLATE_PRESET_DIAMETERS_CM.mediano,
        hasSecondaryPhoto: Boolean(secondaryPhotoPreview),
      });
    } else if (kind === 'hand') {
      onChangeCalibration({
        kind: 'hand',
        handSize: calibration.handSize || 'mediana',
        hasSecondaryPhoto: Boolean(secondaryPhotoPreview),
      });
    } else if (kind === 'calibration_object') {
      onChangeCalibration({
        kind: 'calibration_object',
        objectLabel: calibration.objectLabel || 'Tarjeta estándar',
        objectWidthCm: calibration.objectWidthCm ?? 8.56,
        objectHeightCm: calibration.objectHeightCm ?? 5.4,
        objectSamePlane: calibration.objectSamePlane ?? true,
        hasSecondaryPhoto: Boolean(secondaryPhotoPreview),
      });
    } else {
      onChangeCalibration({
        kind: 'none',
        hasSecondaryPhoto: Boolean(secondaryPhotoPreview),
      });
    }
  };

  return (
    <div
      className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-3.5 space-y-3"
      data-testid="guided-capture-reference-bar"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-zinc-500 dark:text-zinc-400">
            Calibración visual de porciones
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
            Indica una referencia real de tamaño para mejorar los gramos estimados (nunca asumimos un plato universal).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:border-[#F04E23]/40 transition-colors"
          aria-expanded={guideOpen}
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#F04E23]" />
          Guía de captura
          {guideOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Reference selector buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Referencia visual">
        <button
          type="button"
          disabled={disabled}
          onClick={() => selectKind('plate')}
          className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            calibration.kind === 'plate'
              ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
              : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-zinc-700 dark:text-zinc-200'
          }`}
        >
          <Disc className="w-3.5 h-3.5 shrink-0" />
          Plato
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => selectKind('hand')}
          className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            calibration.kind === 'hand'
              ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
              : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-zinc-700 dark:text-zinc-200'
          }`}
        >
          <Hand className="w-3.5 h-3.5 shrink-0" />
          Mano
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => selectKind('calibration_object')}
          className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            calibration.kind === 'calibration_object'
              ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
              : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-zinc-700 dark:text-zinc-200'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5 shrink-0" />
          Tarjeta / obj.
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => selectKind('none')}
          className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            calibration.kind === 'none'
              ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-zinc-700 dark:text-zinc-200'
          }`}
        >
          Sin escala
        </button>
      </div>

      {/* Mode-specific controls */}
      {calibration.kind === 'plate' && (
        <div className="space-y-2 rounded-xl bg-[var(--alba-surface-subtle)] p-2.5 border border-[var(--alba-hairline)]">
          <div className="flex flex-wrap gap-1.5">
            {PLATE_PRESETS.map((preset) => {
              const active = (calibration.platePreset || 'mediano') === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChangeCalibration({
                      ...calibration,
                      kind: 'plate',
                      platePreset: preset.id,
                      plateDiameterCm:
                        preset.cm ?? (calibration.plateDiameterCm || 24),
                    })
                  }
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'border-[#F04E23] bg-[#F04E23] text-white'
                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {calibration.platePreset === 'personalizado' && (
            <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
              <span>Diámetro real del plato (cm):</span>
              <input
                type="number"
                min={12}
                max={40}
                step={0.5}
                value={calibration.plateDiameterCm ?? ''}
                disabled={disabled}
                aria-label="Diámetro real del plato en centímetros"
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onChangeCalibration({
                    ...calibration,
                    kind: 'plate',
                    platePreset: 'personalizado',
                    plateDiameterCm: Number.isFinite(val) ? val : null,
                  });
                }}
                className="w-20 h-9 px-2 rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-zinc-900 dark:text-white font-mono-num text-xs"
              />
              <span className="text-[11px] text-zinc-500">12–40 cm</span>
            </label>
          )}
        </div>
      )}

      {calibration.kind === 'hand' && (
        <div className="space-y-2 rounded-xl bg-[var(--alba-surface-subtle)] p-2.5 border border-[var(--alba-hairline)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 mr-1">
              Talla de mano:
            </span>
            {HAND_PRESETS.map((preset) => {
              const active = (calibration.handSize || 'mediana') === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChangeCalibration({
                      ...calibration,
                      kind: 'hand',
                      handSize: preset.id,
                    })
                  }
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'border-[#F04E23] bg-[#F04E23] text-white'
                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Referencia secundaria: el tamaño de la mano varía entre personas, así que mantendremos un rango orientativo editable.
          </p>
        </div>
      )}

      {calibration.kind === 'calibration_object' && (
        <div className="space-y-2 rounded-xl bg-[var(--alba-surface-subtle)] p-2.5 border border-[var(--alba-hairline)]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="text-[11px] text-zinc-600 dark:text-zinc-300 flex flex-col gap-1">
              <span>Objeto</span>
              <input
                type="text"
                value={calibration.objectLabel || ''}
                disabled={disabled}
                placeholder="Tarjeta estándar"
                onChange={(e) =>
                  onChangeCalibration({
                    ...calibration,
                    kind: 'calibration_object',
                    objectLabel: e.target.value.slice(0, 40),
                  })
                }
                className="h-9 px-2 rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-xs text-zinc-900 dark:text-white"
              />
            </label>
            <label className="text-[11px] text-zinc-600 dark:text-zinc-300 flex flex-col gap-1">
              <span>Ancho (cm)</span>
              <input
                type="number"
                min={1}
                max={40}
                step={0.1}
                value={calibration.objectWidthCm ?? 8.56}
                disabled={disabled}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onChangeCalibration({
                    ...calibration,
                    kind: 'calibration_object',
                    objectWidthCm: Number.isFinite(val) ? val : null,
                  });
                }}
                className="h-9 px-2 rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface)] font-mono-num text-xs text-zinc-900 dark:text-white"
              />
            </label>
            <label className="text-[11px] text-zinc-600 dark:text-zinc-300 flex flex-col gap-1">
              <span>Alto (cm)</span>
              <input
                type="number"
                min={1}
                max={40}
                step={0.1}
                value={calibration.objectHeightCm ?? 5.4}
                disabled={disabled}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onChangeCalibration({
                    ...calibration,
                    kind: 'calibration_object',
                    objectHeightCm: Number.isFinite(val) ? val : null,
                  });
                }}
                className="h-9 px-2 rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface)] font-mono-num text-xs text-zinc-900 dark:text-white"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(calibration.objectSamePlane)}
              disabled={disabled}
              onChange={(e) =>
                onChangeCalibration({
                  ...calibration,
                  kind: 'calibration_object',
                  objectSamePlane: e.target.checked,
                })
              }
              className="rounded border-zinc-400 text-[#F04E23] focus:ring-[#F04E23]"
            />
            <span>El objeto está aproximadamente en el mismo plano que la comida</span>
          </label>
        </div>
      )}

      {calibration.kind === 'none' && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
          <span>
            Sin escala física fiable: no inventaremos el tamaño del plato. Te mostraremos un rango plausible y menor confianza hasta que elijas un plato o ajustes los gramos.
          </span>
        </div>
      )}

      {/* Optional 2nd photo (45° / lateral depth capture) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-[#F04E23] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
              2.ª foto lateral / 45° (opcional)
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Recomendada para bowls, sopas, arroz alto o filetes gruesos para estimar profundidad.
            </p>
          </div>
        </div>
        {secondaryPhotoPreview ? (
          <div className="flex items-center gap-2">
            <img
              src={secondaryPhotoPreview}
              alt="Segunda toma lateral"
              className="w-10 h-10 rounded-lg object-cover border border-[var(--alba-hairline)]"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={onRemoveSecondaryPhoto}
              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-xs font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1 hover:text-red-500"
              aria-label="Quitar segunda foto"
            >
              <X className="w-3.5 h-3.5" />
              Quitar
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={onPickSecondaryPhoto}
            className="min-h-[38px] px-3 rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 hover:border-[#F04E23]/50"
          >
            <Camera className="w-3.5 h-3.5 text-[#F04E23]" />
            Añadir vista 45°
          </button>
        )}
      </div>

      {/* Collapsible visual capture guide */}
      {guideOpen && (
        <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 text-xs text-zinc-600 dark:text-zinc-300 space-y-1.5">
          <p className="font-bold text-zinc-800 dark:text-zinc-100">
            Cómo tomar una foto de alta precisión:
          </p>
          <ul className="list-disc pl-4 space-y-1">
            <li>Encuadra el plato completo desde arriba (~80–90°) dejando ver todo su borde.</li>
            <li>Si usas tarjeta o mano como referencia, colócala al lado del plato en el mismo plano.</li>
            <li>Evita sombras duras, flash directo con reflejos, ángulos muy rasantes o alimentos tapados.</li>
            <li>En platos hondos, montículos o batidos, añade la segunda toma a 45° o indica los gramos si los pesaste.</li>
          </ul>
        </div>
      )}

      {/* Client-side photo quality warning */}
      {imageQuality && !imageQuality.ok && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200 space-y-1.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <div className="space-y-0.5">
                <p className="font-bold">Revisa la calidad de la foto</p>
                {imageQuality.issues.map((issue) => (
                  <p key={issue.code}>{issue.message}</p>
                ))}
              </div>
            </div>
            {onRetakePrimaryPhoto && (
              <button
                type="button"
                onClick={onRetakePrimaryPhoto}
                className="shrink-0 min-h-[34px] px-2.5 rounded-lg bg-amber-600 text-white font-semibold text-xs hover:bg-amber-700"
              >
                Repetir foto
              </button>
            )}
          </div>
        </div>
      )}

      {/* Phase 10: Explicit revocable consent for personal calibration & correction memory */}
      <label className="flex items-start gap-2 pt-1 text-[11px] text-zinc-500 dark:text-zinc-400 cursor-pointer">
        <input
          type="checkbox"
          checked={personalLearningAuthorized}
          disabled={disabled}
          onChange={(e) => onTogglePersonalLearning(e.target.checked)}
          className="mt-0.5 rounded border-zinc-400 text-[#F04E23] focus:ring-[#F04E23]"
        />
        <span className="leading-snug flex items-start gap-1">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500 mt-0.5" />
          <span>
            Recordar en este dispositivo mis correcciones y plato habitual para agilizar futuras comidas (opcional; tus fotos personales nunca se usan para entrenar modelos ni alteran el catálogo global).
          </span>
        </span>
      </label>
    </div>
  );
};
