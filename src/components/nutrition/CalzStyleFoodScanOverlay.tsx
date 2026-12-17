import React from 'react';
import { motion } from 'motion/react';
import { Check, ScanLine, X } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button } from '../ui';

export type FoodScanVisualStage = 'preparing' | 'analyzing' | 'calculating';

interface CalzStyleFoodScanOverlayProps {
  photoPreviewDataUrl: string;
  stage: FoodScanVisualStage;
  reducedMotion: boolean;
  onCancel: () => void;
}

const STAGE_COPY: Record<
  FoodScanVisualStage,
  { title: string; subtitle: string; progressRatio: number; stepIndex: number }
> = {
  preparing: {
    title: 'Preparando foto',
    subtitle: 'Encuadrando y optimizando tu plato para lectura óptica rápida.',
    progressRatio: 0.3,
    stepIndex: 0,
  },
  analyzing: {
    title: 'Analizando alimentos',
    subtitle: 'Detectando cada ingrediente, método de cocción y porción visible.',
    progressRatio: 0.68,
    stepIndex: 1,
  },
  calculating: {
    title: 'Calculando nutrientes',
    subtitle: 'Cruzando calorías, proteínas, carbohidratos y grasas con el catálogo.',
    progressRatio: 0.94,
    stepIndex: 2,
  },
};

const SCAN_RETICLE_POINTS = [
  { id: 'r1', x: '29%', y: '34%', delayMs: 0 },
  { id: 'r2', x: '67%', y: '38%', delayMs: 420 },
  { id: 'r3', x: '44%', y: '62%', delayMs: 840 },
  { id: 'r4', x: '72%', y: '66%', delayMs: 1260 },
] as const;

/**
 * Calz-inspired optical food scanning viewfinder crafted strictly in Alba Fitness visual identity
 * (#F04E23 Ember accent, obsidian framing, tabular numerals, compositor-only transform/opacity).
 */
export const CalzStyleFoodScanOverlay: React.FC<CalzStyleFoodScanOverlayProps> = ({
  photoPreviewDataUrl,
  stage,
  reducedMotion,
  onCancel,
}) => {
  const meta = STAGE_COPY[stage];

  return (
    <div
      data-testid="food-analysis-progress"
      role="status"
      aria-live="polite"
      className="rounded-3xl border border-[#F04E23]/35 bg-[var(--alba-surface)] overflow-hidden shadow-[0_18px_42px_-24px_rgba(15,17,21,0.45)] dark:shadow-[0_22px_48px_-24px_rgba(0,0,0,0.85)]"
    >
      {/* Calz-style Obsidian Optical Viewfinder */}
      <div
        data-testid="photo-scan-overlay"
        className="relative w-full h-64 sm:h-72 bg-[#0A0C0F] overflow-hidden select-none"
      >
        {/* Food Image with soft capture settle */}
        {photoPreviewDataUrl ? (
          <img
            src={photoPreviewDataUrl}
            alt="Analizando foto de comida"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover opacity-85 ${
              reducedMotion ? '' : 'alba-calz-photo-settle'
            }`}
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-full h-full bg-gradient-to-br from-[#13161B] via-[#0A0C0F] to-[#1A1210] flex items-center justify-center"
          >
            <ScanLine className="w-10 h-10 text-[#F04E23]/70" />
          </div>
        )}

        {/* Brief tactile shutter capture flash */}
        {!reducedMotion && photoPreviewDataUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-white alba-calz-shutter"
          />
        )}

        {/* Fine radial-masked optical computer-vision mesh */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(240,78,35,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(240,78,35,0.45) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
            maskImage: 'radial-gradient(circle at 50% 48%, black 28%, transparent 78%)',
            WebkitMaskImage: 'radial-gradient(circle at 50% 48%, black 28%, transparent 78%)',
          }}
        />

        {/* Viewfinder corner L-brackets (breathing frame) */}
        <div
          aria-hidden="true"
          data-testid="calz-scan-viewfinder"
          className={`pointer-events-none absolute inset-4 sm:inset-5 ${
            reducedMotion ? '' : 'alba-calz-brackets'
          }`}
        >
          <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#F04E23] rounded-tl-xl shadow-[-2px_-2px_12px_rgba(240,78,35,0.45)]" />
          <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#F04E23] rounded-tr-xl shadow-[2px_-2px_12px_rgba(240,78,35,0.45)]" />
          <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-white/85 rounded-bl-xl" />
          <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-white/85 rounded-br-xl" />
        </div>

        {/* Staggered optical ingredient-mapping focus reticles */}
        {!reducedMotion && stage !== 'preparing' && (
          <div
            aria-hidden="true"
            data-testid="calz-scan-reticles"
            className="pointer-events-none absolute inset-0"
          >
            {SCAN_RETICLE_POINTS.map((pt) => (
              <div
                key={pt.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: pt.x, top: pt.y }}
              >
                <span
                  className="block w-9 h-9 rounded-full border border-[#F04E23]/80 bg-[#F04E23]/10 alba-calz-reticle-ring"
                  style={{ animationDelay: `${pt.delayMs}ms` }}
                />
                <span
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white ring-2 ring-[#F04E23] shadow-[0_0_10px_rgba(240,78,35,0.9)] alba-calz-reticle-core"
                  style={{ animationDelay: `${pt.delayMs}ms` }}
                />
              </div>
            ))}
          </div>
        )}

        {/* Signature Calz Luminous Dual-Layer Laser Sweep (Alba Ember) */}
        {!reducedMotion && (
          <div
            aria-hidden="true"
            data-testid="photo-scan-line"
            className="pointer-events-none absolute inset-x-0 top-0 h-full alba-scan-sweep"
          >
            {/* Trailing ember energy curtain */}
            <div
              className="w-full h-24 -mt-24"
              style={{
                background:
                  'linear-gradient(to top, rgba(240,78,35,0.42) 0%, rgba(240,78,35,0.12) 45%, transparent 100%)',
              }}
            />
            {/* High-precision luminous core beam */}
            <div className="relative h-[3px] w-full bg-gradient-to-r from-transparent via-[#FFE4D9] to-transparent shadow-[0_0_20px_4px_rgba(240,78,35,0.92)]">
              <div className="absolute inset-0 bg-gradient-to-r from-[#F04E23]/20 via-[#F04E23] to-[#F04E23]/20 opacity-90" />
            </div>
            {/* Forward soft refraction glow */}
            <div
              className="w-full h-10"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(240,78,35,0.22) 0%, transparent 100%)',
              }}
            />
          </div>
        )}

        {/* Top scrim & clean brand header + quick Cancel icon */}
        <div className="absolute inset-x-0 top-0 p-3.5 flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 via-black/35 to-transparent">
          <div className="flex items-center gap-2 min-w-0 text-white">
            <ScanLine className="w-4 h-4 text-[#F04E23] shrink-0" />
            <span className="text-xs font-semibold tracking-tight truncate">
              Alba Food Scanner
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar análisis"
            className="min-h-[44px] min-w-[44px] px-3 rounded-2xl bg-black/55 hover:bg-black/75 border border-white/15 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 backdrop-blur-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>Cancelar</span>
          </button>
        </div>

        {/* Bottom contrast scrim with live stage readout & smooth scaleX bar */}
        <div className="absolute inset-x-0 bottom-0 px-4 pb-4 pt-12 bg-gradient-to-t from-black/92 via-black/60 to-transparent space-y-2.5">
          <motion.div
            key={stage}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-0.5"
          >
            <p
              data-testid="calz-scan-stage-title"
              className="font-display text-base sm:text-lg font-extrabold text-white tracking-tight"
            >
              {meta.title}
            </p>
            <p className="text-xs text-white/80 leading-snug">{meta.subtitle}</p>
          </motion.div>

          {/* Smooth optical progress bar (transform scaleX only) */}
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <motion.div
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#F04E23] to-[#FF8A5B]"
              initial={false}
              animate={{ scaleX: meta.progressRatio }}
              transition={
                reducedMotion
                  ? { duration: 0.01 }
                  : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }
              }
            />
          </div>
        </div>
      </div>

      {/* Compact 3-stage rail below viewfinder */}
      <div className="p-3.5 sm:p-4 bg-[var(--alba-surface-subtle)] border-t border-[var(--alba-hairline)] space-y-2.5">
        <div className="grid grid-cols-3 gap-2 text-xs">
          {(
            [
              ['preparing', '1. Preparando foto'],
              ['analyzing', '2. Analizando alimentos'],
              ['calculating', '3. Calculando nutrientes'],
            ] as const
          ).map(([stageKey, label], idx) => {
            const done = idx < meta.stepIndex;
            const active = idx === meta.stepIndex;
            return (
              <div
                key={stageKey}
                className={`rounded-xl px-2.5 py-2 border font-semibold transition-colors flex items-center gap-1.5 min-w-0 ${
                  active
                    ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                    : done
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]'
                }`}
              >
                {done && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface CalzScannedPhotoHeaderProps {
  photoPreviewDataUrl: string;
  dishTitle: string;
  totalCalories: number;
  totalProteinG?: number;
  totalCarbsG?: number;
  totalFatG?: number;
  items: Array<{ id: string; name: string; caloriesKcal: number; grams?: number }>;
  reducedMotion: boolean;
  onSelectIngredient: (rowId: string) => void;
  onRegisterMeal?: () => void;
  savingLog?: boolean;
  registerLabel?: string;
}

/**
 * Calz Stage C: Recognition lock-in summary banner showing the scanned photo
 * with Alba corner reticles, complete macros, 1-tap quick focus chips and register CTA.
 */
export const CalzScannedPhotoHeader: React.FC<CalzScannedPhotoHeaderProps> = ({
  photoPreviewDataUrl,
  dishTitle,
  totalCalories,
  totalProteinG,
  totalCarbsG,
  totalFatG,
  items,
  reducedMotion,
  onSelectIngredient,
  onRegisterMeal,
  savingLog = false,
  registerLabel = 'Registrar comida',
}) => {
  if (!photoPreviewDataUrl || items.length === 0) return null;

  const hasMacros =
    typeof totalProteinG === 'number' &&
    typeof totalCarbsG === 'number' &&
    typeof totalFatG === 'number';

  return (
    <motion.div
      data-testid="calz-scanned-photo-header"
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl overflow-hidden border border-[var(--alba-hairline-strong)] bg-[#0A0C0F]"
    >
      <div className="relative h-36 sm:h-44 w-full overflow-hidden">
        <img
          src={photoPreviewDataUrl}
          alt={dishTitle || 'Plato escaneado'}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-90"
        />

        {/* Subtle locked-in corner brackets */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-3">
          <span className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#F04E23] rounded-tl-md" />
          <span className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#F04E23] rounded-tr-md" />
          <span className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-white/75 rounded-bl-md" />
          <span className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-white/75 rounded-br-md" />
        </div>

        {/* Measured dark gradient scrim with lock-in title + total kcal + macros */}
        <div className="absolute inset-x-0 bottom-0 px-3.5 pb-3 pt-10 bg-gradient-to-t from-black/90 via-black/55 to-transparent flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-white/75 font-medium">
              Escaneo completado · {items.length}{' '}
              {items.length === 1 ? 'alimento detectado' : 'alimentos detectados'}
            </p>
            <p className="font-display text-base font-extrabold text-white truncate">
              {dishTitle || 'Plato analizado'}
            </p>
            {hasMacros && (
              <p className="text-xs font-mono-num text-white/90 mt-0.5">
                P {totalProteinG}g · C {totalCarbsG}g · G {totalFatG}g
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            <span className="font-display font-mono-num text-xl font-extrabold text-[#FF7A45]">
              {totalCalories}
            </span>
            <span className="text-xs font-semibold text-white/80 ml-1">kcal</span>
          </div>
        </div>
      </div>

      {/* Interactive 1-tap ingredient quick-jump rail + optional quick register */}
      <div className="px-3 py-2.5 bg-[var(--alba-surface)] border-t border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
          <span className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} shrink-0 pr-1`}>
            Detectados:
          </span>
          {items.slice(0, 8).map((item, idx) => (
            <Button
              key={item.id}
              variant="secondary"
              aria-label={`Abrir ingrediente ${idx + 1}`}
              onClick={() => onSelectIngredient(item.id)}
              className="!min-h-[36px] !px-2.5 !py-1 !rounded-xl text-xs whitespace-nowrap shrink-0"
            >
              <span className="truncate max-w-[140px]">{item.name}</span>
              <span className="font-mono-num text-[#F04E23] ml-1.5">
                {typeof item.grams === 'number' && item.grams > 0 ? `${item.grams}g · ` : ''}
                {item.caloriesKcal} kcal
              </span>
            </Button>
          ))}
          {items.length > 8 && (
            <span className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted} shrink-0 pl-1`}>
              +{items.length - 8} más
            </span>
          )}
        </div>
        {onRegisterMeal && (
          <button
            type="button"
            disabled={savingLog}
            onClick={onRegisterMeal}
            className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 disabled:opacity-60 transition-colors"
          >
            {savingLog ? 'Guardando...' : registerLabel}
          </button>
        )}
      </div>
    </motion.div>
  );
};
