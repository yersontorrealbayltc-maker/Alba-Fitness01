import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Flame,
  Info,
  Minus,
  Plus,
  RotateCcw,
  Scale,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button } from '../ui';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { FoodNutritionItem, FoodSourceType } from '../../types';
import type { ServerFoodCandidate } from '../../services/nutritionService';
import {
  COOKING_METHOD_LABELS,
  PREPARATION_CONTEXT_LABELS,
  type CookingMethod,
  type MicronutrientProfile,
  type PreparationContext,
} from '../../../shared/nutritionShared';
import {
  convertGramsToVolumeMl,
  convertVolumeMlToGrams,
  ESTIMATION_METHOD_LABELS,
  FOOD_PREPARATION_STATES,
  PREPARATION_STATE_LABELS,
  resolveFoodDensityProfile,
  supportsVolumeMl,
  validatePortionInput,
  VALUE_ORIGIN_LABELS,
  type FoodPreparationState,
  type PortionUnit,
  type ValueOrigin,
} from '../../../shared/portionEstimationEngine';
import { getHouseholdPortionsForFood, resolveHouseholdUnitGrams } from '../../utils/householdPortions';

export interface OriginalAiRowSnapshot {
  name: string;
  grams: number;
  volumeMl?: number | null;
  unit?: PortionUnit;
  quantity?: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  saturatedFatG?: number | null;
  fiberG: number | null;
  sodiumMg: number;
  sugarsG: number;
  source: FoodSourceType;
  confidence?: 'alta' | 'media' | 'baja';
  preparationState?: FoodPreparationState | null;
  cookingMethod?: CookingMethod | null;
}

export interface StagedFoodRow extends FoodNutritionItem {
  originalAiName?: string;
  originalAiSnapshot?: OriginalAiRowSnapshot;
  confirmedByUser?: boolean;
  alternatives?: ServerFoodCandidate[];
  cookingMethod?: CookingMethod | null;
  preparationContext?: PreparationContext | null;
  preparationAmbiguous?: boolean;
  preparationAlternatives?: ServerFoodCandidate[];
  variantGroup?: string;
  densityGPerMl?: number | null;
  per100gDb?: {
    source: 'usda_fdc' | 'open_food_facts' | 'alba_catalog';
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    saturatedFatG?: number | null;
    fiberG: number | null;
    sodiumMg: number;
    sugarsG: number;
    micronutrients?: MicronutrientProfile;
  };
  aiBaseGrams?: number;
  aiVisualBase?: {
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number | null;
    sodiumMg: number;
    sugarsG: number;
  };
}

export interface SourceBadgeMeta {
  label: string;
  className: string;
}

interface MacroSplit {
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  hasEnergy: boolean;
}

function computeMacroSplit(proteinG: number, carbsG: number, fatG: number): MacroSplit {
  const pKcal = Math.max(0, proteinG) * 4;
  const cKcal = Math.max(0, carbsG) * 4;
  const fKcal = Math.max(0, fatG) * 9;
  const total = pKcal + cKcal + fKcal;
  if (total <= 0) {
    return { proteinPct: 0, carbsPct: 0, fatPct: 0, hasEnergy: false };
  }
  const proteinPct = Math.round((pKcal / total) * 100);
  const carbsPct = Math.round((cKcal / total) * 100);
  const fatPct = Math.max(0, 100 - proteinPct - carbsPct);
  return { proteinPct, carbsPct, fatPct, hasEnergy: true };
}

const SMOOTH_ACCORDION_EASE = [0.22, 1, 0.36, 1] as const;

interface FoodBreakdownChevronListProps {
  items: StagedFoodRow[];
  expandedMap: Record<string, boolean>;
  isFilteredSingleMatch: boolean;
  getSourceBadge: (source: FoodSourceType) => SourceBadgeMeta;
  onToggleItem: (rowId: string, currentlyExpanded: boolean) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onRenameItem: (rowId: string, name: string) => void;
  onUpdateGrams: (
    rowId: string,
    nextGrams: number,
    meta?: { unit?: PortionUnit; quantity?: number; valueOrigin?: ValueOrigin }
  ) => void;
  onUpdatePreparationState?: (rowId: string, nextState: FoodPreparationState) => void;
  onRestoreOriginalEstimate?: (rowId: string) => void;
  onUpdateNutrient: (
    rowId: string,
    field: 'caloriesKcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'sodiumMg' | 'sugarsG',
    value: number | null
  ) => void;
  onRemoveItem: (rowId: string) => void;
  onConfirmAsIs: (rowId: string) => void;
  onApplyAlternative: (rowId: string, candidate: ServerFoodCandidate) => void;
  onToggleSource: (rowId: string) => void;
  onRestoreDbValues: (rowId: string) => void;
}

function getOriginBadgeStyle(origin: ValueOrigin): string {
  if (origin === 'medido') {
    return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
  }
  if (origin === 'corregido') {
    return 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300';
  }
  return 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)]';
}

function getConfidenceBadgeStyle(conf: 'alta' | 'media' | 'baja'): string {
  if (conf === 'alta') {
    return 'text-emerald-700 dark:text-emerald-300';
  }
  if (conf === 'baja') {
    return 'text-amber-700 dark:text-amber-300';
  }
  return 'text-[var(--alba-ink-muted)]';
}

export const FoodBreakdownChevronList: React.FC<FoodBreakdownChevronListProps> = ({
  items,
  expandedMap,
  isFilteredSingleMatch,
  getSourceBadge,
  onToggleItem,
  onExpandAll,
  onCollapseAll,
  onRenameItem,
  onUpdateGrams,
  onUpdatePreparationState,
  onRestoreOriginalEstimate,
  onUpdateNutrient,
  onRemoveItem,
  onConfirmAsIs,
  onApplyAlternative,
  onToggleSource,
  onRestoreDbValues,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [activeUnitMap, setActiveUnitMap] = useState<Record<string, 'g' | 'ml' | 'unidad'>>({});
  const [portionErrorMap, setPortionErrorMap] = useState<Record<string, string>>({});
  const [rawPortionDraftMap, setRawPortionDraftMap] = useState<Record<string, string>>({});

  const resolveIsExpanded = (item: StagedFoodRow): boolean => {
    if (Object.prototype.hasOwnProperty.call(expandedMap, item.id)) {
      return Boolean(expandedMap[item.id]);
    }
    if (isFilteredSingleMatch) return true;
    return (
      (item.confidence === 'baja' && !item.confirmedByUser) ||
      Boolean(item.preparationAmbiguous && item.preparationAlternatives?.length)
    );
  };

  const expandedCount = items.reduce(
    (acc, item) => acc + (resolveIsExpanded(item) ? 1 : 0),
    0
  );
  const allExpanded = items.length > 0 && expandedCount === items.length;

  return (
    <div className="space-y-3" data-testid="food-breakdown-chevron-list">
      {items.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Toca cualquier alimento para desplegar o plegar su detalle nutricional
            <span className="font-mono-num ml-1.5 text-[var(--alba-ink-secondary)]">
              ({expandedCount}/{items.length} abiertos)
            </span>
          </p>
          <motion.button
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.96 }}
            onClick={allExpanded ? onCollapseAll : onExpandAll}
            data-testid="food-chevron-toggle-all"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 shadow-xs hover:border-[#F04E23]/50 hover:text-[#F04E23] transition-colors"
          >
            {allExpanded ? (
              <>
                <ChevronsDownUp className="w-3.5 h-3.5 text-[#F04E23]" />
                Plegar todo
              </>
            ) : (
              <>
                <ChevronsUpDown className="w-3.5 h-3.5 text-[#F04E23]" />
                Desplegar todo
              </>
            )}
          </motion.button>
        </div>
      )}

      <div className="space-y-2.5">
        {items.map((item, idx) => {
          const isExpanded = resolveIsExpanded(item);
          const badge = getSourceBadge(item.source);
          const needsConfirmation = item.confidence === 'baja' && !item.confirmedByUser;
          const gramStep = item.smallPortionNote || item.grams <= 20 ? 5 : 10;
          const panelId = `food-chevron-panel-${item.id}`;
          const macroSplit = computeMacroSplit(item.proteinG, item.carbsG, item.fatG);
          const staggerMs = reducedMotion ? 0 : idx * 35;
          const entryDelay = reducedMotion ? 0 : Math.min(staggerMs / 1000, 0.42);

          return (
            <motion.article
              key={item.id}
              data-testid={`food-chevron-item-${idx}`}
              data-expanded={isExpanded ? 'true' : 'false'}
              data-stagger-ms={String(staggerMs)}
              initial={reducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reducedMotion
                  ? { duration: 0.01 }
                  : {
                      duration: 0.28,
                      delay: entryDelay,
                      ease: SMOOTH_ACCORDION_EASE,
                    }
              }
              className={`relative rounded-2xl border transition-[border-color,box-shadow,background-color] duration-300 overflow-hidden ${
                needsConfirmation
                  ? isExpanded
                    ? 'border-amber-500/60 bg-[var(--alba-surface)] shadow-[0_14px_32px_-16px_rgba(245,158,11,0.38)]'
                    : 'border-amber-500/45 bg-amber-500/[0.06] shadow-[0_4px_14px_-6px_rgba(245,158,11,0.22)] hover:border-amber-500/65'
                  : isExpanded
                  ? 'border-[#F04E23]/50 bg-[var(--alba-surface)] shadow-[0_14px_34px_-16px_rgba(240,78,35,0.34)] dark:shadow-[0_16px_38px_-16px_rgba(240,78,35,0.24)]'
                  : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] shadow-[0_3px_12px_-6px_rgba(0,0,0,0.12)] dark:shadow-[0_6px_18px_-8px_rgba(0,0,0,0.5)] hover:border-[#F04E23]/40'
              }`}
            >
              {/* Subtle ambient top sheen when unfolded so the card feels dimensional, not flat */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 h-16 transition-opacity duration-300 ${
                  isExpanded ? 'opacity-100' : 'opacity-0'
                } ${
                  needsConfirmation
                    ? 'bg-gradient-to-b from-amber-500/[0.11] via-amber-500/[0.03] to-transparent'
                    : 'bg-gradient-to-b from-[#F04E23]/[0.09] via-[#F04E23]/[0.02] to-transparent'
                }`}
              />

              {/* Chevron Tab Header — single-tap expand / collapse */}
              <motion.button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={panelId}
                data-testid="food-chevron-tab-trigger"
                onClick={() => onToggleItem(item.id, isExpanded)}
                whileTap={reducedMotion ? undefined : { scale: 0.988 }}
                transition={{ duration: 0.12 }}
                className="relative z-10 w-full min-h-[64px] px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F04E23]"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {/* Tactile index / alert medallion */}
                  <motion.div
                    animate={
                      reducedMotion
                        ? undefined
                        : {
                            scale: isExpanded ? 1.04 : 1,
                          }
                    }
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center font-mono-num text-xs font-bold transition-colors duration-250 ${
                      needsConfirmation
                        ? 'bg-amber-500 text-white shadow-[0_6px_14px_-4px_rgba(245,158,11,0.55)]'
                        : isExpanded
                        ? 'bg-[#F04E23] text-white shadow-[0_6px_16px_-4px_rgba(240,78,35,0.55)]'
                        : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)] border border-[var(--alba-hairline)]'
                    }`}
                  >
                    {needsConfirmation ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      String(idx + 1).padStart(2, '0')
                    )}
                  </motion.div>

                  {/* Title, compact tabular summary, badges (prep, origin, confidence) and micro macro bar */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`text-sm font-bold truncate transition-colors ${
                          isExpanded ? 'text-[var(--alba-ink)]' : ALBA_CLASSES.textPrimary
                        }`}
                      >
                        {item.name}
                      </span>
                      {item.preparationState && (
                        <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-md border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)]">
                          {PREPARATION_STATE_LABELS[item.preparationState]}
                        </span>
                      )}
                      {item.valueOrigin && (
                        <span
                          data-testid={`value-origin-badge-${item.id}`}
                          className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${getOriginBadgeStyle(
                            item.valueOrigin
                          )}`}
                        >
                          {VALUE_ORIGIN_LABELS[item.valueOrigin]}
                        </span>
                      )}
                      {needsConfirmation && (
                        <span className="shrink-0 text-xs font-bold text-amber-700 dark:text-amber-300">
                          · Revisar
                        </span>
                      )}
                      {!needsConfirmation &&
                        item.preparationAmbiguous &&
                        item.preparationAlternatives &&
                        item.preparationAlternatives.length > 0 && (
                          <span className="shrink-0 text-xs font-bold text-[#F04E23]">
                            · Elegir preparación
                          </span>
                        )}
                    </div>

                    <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted} truncate`}>
                      <span className="font-semibold text-[var(--alba-ink)]">{item.grams}g</span>
                      {typeof item.volumeMl === 'number' && item.volumeMl > 0 && (
                        <span> (~{Math.round(item.volumeMl)} ml)</span>
                      )}
                      {' · '}
                      <span className="font-semibold text-[#F04E23]">{item.caloriesKcal} kcal</span>
                      {' · '}P {item.proteinG}g · C {item.carbsG}g · G {item.fatG}g
                      {item.confidence && (
                        <>
                          {' · '}
                          <span className={`font-sans font-semibold ${getConfidenceBadgeStyle(item.confidence)}`}>
                            Confianza {item.confidence}
                          </span>
                        </>
                      )}
                    </p>
                    <p
                      data-testid={`food-secondary-nutrients-${item.id}`}
                      className={`text-[11px] font-mono-num ${ALBA_CLASSES.textMuted} truncate`}
                    >
                      Fibra {item.fiberG === null || item.fiberG === undefined ? 'n/d' : `${item.fiberG}g`}
                      {' · '}Azúcares {item.sugarsG}g · Na {item.sodiumMg}mg
                      {item.saturatedFatG !== null && item.saturatedFatG !== undefined
                        ? ` · Sat. ${item.saturatedFatG}g`
                        : ''}
                    </p>

                    {macroSplit.hasEnergy && (
                      <div
                        aria-hidden="true"
                        className="h-[3px] w-full max-w-[176px] rounded-full overflow-hidden bg-black/[0.07] dark:bg-white/[0.08] flex gap-[1px]"
                      >
                        <div
                          className="h-full bg-[#F04E23] transition-[width] duration-300"
                          style={{ width: `${macroSplit.proteinPct}%` }}
                        />
                        <div
                          className="h-full bg-sky-500 transition-[width] duration-300"
                          style={{ width: `${macroSplit.carbsPct}%` }}
                        />
                        <div
                          className="h-full bg-amber-500 transition-[width] duration-300"
                          style={{ width: `${macroSplit.fatPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Animated Chevron Capsule */}
                <div
                  className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border transition-colors duration-250 ${
                    needsConfirmation
                      ? 'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : isExpanded
                      ? 'border-[#F04E23]/35 bg-[#F04E23]/15 text-[#F04E23]'
                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-muted)]'
                  }`}
                >
                  <motion.span
                    aria-hidden="true"
                    animate={{ rotate: isExpanded ? 180 : 0 }}
                    transition={
                      reducedMotion
                        ? { duration: 0.01 }
                        : { type: 'spring', stiffness: 420, damping: 24, mass: 0.75 }
                    }
                    className="inline-flex items-center justify-center"
                  >
                    <ChevronDown className="w-4 h-4 stroke-[2.5]" />
                  </motion.span>
                </div>
              </motion.button>

              {/* Smooth Accordion Body */}
              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    id={panelId}
                    role="region"
                    aria-label={`Detalle nutricional de ${item.name}`}
                    data-testid="food-chevron-tab-panel"
                    initial={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    animate={reducedMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    transition={
                      reducedMotion
                        ? { duration: 0.01 }
                        : {
                            height: { duration: 0.34, ease: SMOOTH_ACCORDION_EASE },
                            opacity: { duration: 0.22, ease: 'easeOut' },
                          }
                    }
                    className="overflow-hidden relative z-10"
                  >
                    <motion.div
                      initial={reducedMotion ? false : { y: -10, scale: 0.985, opacity: 0 }}
                      animate={reducedMotion ? { opacity: 1 } : { y: 0, scale: 1, opacity: 1 }}
                      exit={reducedMotion ? { opacity: 0 } : { y: -6, scale: 0.99, opacity: 0 }}
                      transition={
                        reducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 360, damping: 28, mass: 0.82 }
                      }
                      className="px-3.5 sm:px-4 pb-4 pt-3 border-t border-[var(--alba-hairline)] space-y-3"
                    >
                      {needsConfirmation && (
                        <div
                          data-testid="low-confidence-banner"
                          className="space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Confirma este alimento
                            </span>
                            <button
                              type="button"
                              onClick={() => onConfirmAsIs(item.id)}
                              className="min-h-[40px] px-3 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors"
                            >
                              Confirmar
                            </button>
                          </div>
                          {item.alternatives && item.alternatives.length > 0 && (
                            <div
                              data-testid="low-confidence-alternatives"
                              className="flex flex-wrap items-center gap-1.5"
                            >
                              <span className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                                Alternativas:
                              </span>
                              {item.alternatives.slice(0, 3).map((alt) => (
                                <button
                                  key={alt.id}
                                  type="button"
                                  onClick={() => onApplyAlternative(item.id, alt)}
                                  className="min-h-[40px] px-2.5 rounded-xl border border-amber-600/30 bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23] transition-colors"
                                >
                                  {alt.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Quick 1-tap Cooking Method / Casera vs. Calle Variant Switcher */}
                      {item.preparationAlternatives && item.preparationAlternatives.length > 0 && (
                        <div
                          data-testid="preparation-variant-chips"
                          className={`rounded-xl border p-3 space-y-2 ${
                            item.preparationAmbiguous
                              ? 'border-[#F04E23]/40 bg-[#F04E23]/[0.07]'
                              : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                                item.preparationAmbiguous
                                  ? 'text-[#F04E23]'
                                  : ALBA_CLASSES.textPrimary
                              }`}
                            >
                              <UtensilsCrossed className="w-3.5 h-3.5 shrink-0 text-[#F04E23]" />
                              {item.preparationAmbiguous
                                ? '¿Cómo fue preparado? Ajusta cocción o versión con un toque:'
                                : 'Cambiar cocción o versión (casera / calle):'}
                            </span>
                            {(item.cookingMethod || item.preparationContext) && (
                              <span className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                                Actual:{' '}
                                {[
                                  item.cookingMethod
                                    ? COOKING_METHOD_LABELS[item.cookingMethod]
                                    : null,
                                  item.preparationContext
                                    ? PREPARATION_CONTEXT_LABELS[item.preparationContext]
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {item.preparationAlternatives.slice(0, 5).map((alt) => (
                              <motion.button
                                key={alt.id}
                                type="button"
                                whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                                onClick={() => onApplyAlternative(item.id, alt)}
                                className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-left text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23] hover:text-[#F04E23] transition-colors inline-flex items-center gap-1.5"
                              >
                                <span>{alt.name}</span>
                                <span className={`font-mono-num font-normal ${ALBA_CLASSES.textMuted}`}>
                                  · {alt.per100g.caloriesKcal} kcal/100g
                                </span>
                              </motion.button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Macro Energy Distribution Bar */}
                      {macroSplit.hasEnergy && (
                        <div className="rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] px-3 py-2.5 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
                            <span className={`inline-flex items-center gap-1 font-semibold ${ALBA_CLASSES.textPrimary}`}>
                              <Flame className="w-3.5 h-3.5 text-[#F04E23]" />
                              Reparto calórico
                            </span>
                            <span className={ALBA_CLASSES.textMuted}>
                              <span className="text-[#F04E23] font-semibold">P {macroSplit.proteinPct}%</span>
                              {' · '}
                              <span className="text-sky-600 dark:text-sky-400 font-semibold">C {macroSplit.carbsPct}%</span>
                              {' · '}
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">G {macroSplit.fatPct}%</span>
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full overflow-hidden bg-black/[0.06] dark:bg-white/[0.08] flex gap-0.5">
                            <motion.div
                              initial={reducedMotion ? false : { width: 0 }}
                              animate={{ width: `${macroSplit.proteinPct}%` }}
                              transition={
                                reducedMotion
                                  ? { duration: 0.01 }
                                  : { duration: 0.45, ease: SMOOTH_ACCORDION_EASE }
                              }
                              className="h-full bg-[#F04E23] rounded-l-full"
                            />
                            <motion.div
                              initial={reducedMotion ? false : { width: 0 }}
                              animate={{ width: `${macroSplit.carbsPct}%` }}
                              transition={
                                reducedMotion
                                  ? { duration: 0.01 }
                                  : { duration: 0.45, delay: 0.04, ease: SMOOTH_ACCORDION_EASE }
                              }
                              className="h-full bg-sky-500"
                            />
                            <motion.div
                              initial={reducedMotion ? false : { width: 0 }}
                              animate={{ width: `${macroSplit.fatPct}%` }}
                              transition={
                                reducedMotion
                                  ? { duration: 0.01 }
                                  : { duration: 0.45, delay: 0.08, ease: SMOOTH_ACCORDION_EASE }
                              }
                              className="h-full bg-amber-500 rounded-r-full"
                            />
                          </div>
                        </div>
                      )}

                      {/* Editable Name + Source + Portion Controls */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <input
                            type="text"
                            maxLength={100}
                            aria-label={`Nombre del alimento ${item.name}`}
                            value={item.name}
                            onChange={(e) => onRenameItem(item.id, e.target.value)}
                            className="w-full sm:max-w-xs min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-1 text-sm font-bold text-[var(--alba-ink)] focus:outline-none focus:border-[#F04E23] focus:ring-2 focus:ring-[#F04E23]/15 transition"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-lg border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            {item.cookingMethod && (
                              <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)]">
                                {COOKING_METHOD_LABELS[item.cookingMethod]}
                              </span>
                            )}
                            {item.preparationContext && (
                              <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-lg border border-[#F04E23]/25 bg-[#F04E23]/10 text-[#F04E23]">
                                {PREPARATION_CONTEXT_LABELS[item.preparationContext]}
                              </span>
                            )}
                            {item.smallPortionNote && (
                              <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                                Especia/hierba · 1–5 g hab.
                              </span>
                            )}
                            {item.per100gDb && item.aiVisualBase && (
                              <button
                                type="button"
                                onClick={() => onToggleSource(item.id)}
                                className="min-h-[36px] text-xs font-semibold text-[#F04E23] underline"
                              >
                                {item.source === 'gemini_visual_estimate'
                                  ? 'Usar valor de base nutricional'
                                  : 'Cambiar a estimación IA'}
                              </button>
                            )}
                            {item.per100gDb && item.source === 'user_adjusted' && (
                              <button
                                type="button"
                                onClick={() => onRestoreDbValues(item.id)}
                                className="min-h-[36px] text-xs font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 underline"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restaurar valor DB
                              </button>
                            )}
                          </div>
                          {item.selectionReason && (
                            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                              {item.selectionReason}
                            </p>
                          )}
                          {(item.estimationMethod ||
                            item.plausibleRangeG ||
                            item.uncertaintyReason ||
                            (item.confidenceMissingCriteria && item.confidenceMissingCriteria.length > 0)) && (
                            <div
                              data-testid={`portion-transparency-${item.id}`}
                              className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-2.5 py-2 text-[11px] text-[var(--alba-ink-secondary)] space-y-1"
                            >
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="inline-flex items-center gap-1 font-semibold text-[var(--alba-ink)]">
                                  <Info className="w-3 h-3 text-[#F04E23]" />
                                  {item.estimationMethod
                                    ? ESTIMATION_METHOD_LABELS[item.estimationMethod]
                                    : 'Estimación de porción'}
                                </span>
                                {item.plausibleRangeG && (
                                  <span className="font-mono-num">
                                    · Rango plausible: {item.plausibleRangeG[0]}–{item.plausibleRangeG[1]} g
                                  </span>
                                )}
                              </div>
                              {item.uncertaintyReason && (
                                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                  {item.uncertaintyReason}
                                </p>
                              )}
                              {item.confidenceMissingCriteria && item.confidenceMissingCriteria.length > 0 && (
                                <p className="text-[11px] text-[var(--alba-ink-muted)]">
                                  Para mayor certeza: {item.confidenceMissingCriteria.join(' · ')}.
                                </p>
                              )}
                            </div>
                          )}
                          {item.plausibilityWarning && (
                            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1 inline-flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {item.plausibilityWarning}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className={`text-xs ${ALBA_CLASSES.textMuted} sr-only sm:not-sr-only`}>
                            Porción (g):
                          </label>
                          <button
                            type="button"
                            aria-label={`Restar gramos de ${item.name}`}
                            onClick={() => {
                              setPortionErrorMap((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                              setRawPortionDraftMap((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                              onUpdateGrams(item.id, Math.max(1, item.grams - gramStep), {
                                unit: 'g',
                                valueOrigin: 'corregido',
                              });
                            }}
                            className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] inline-flex items-center justify-center hover:border-[#F04E23] active:scale-95 transition"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={5000}
                            aria-label={`Porción en gramos de ${item.name}`}
                            value={
                              Object.prototype.hasOwnProperty.call(rawPortionDraftMap, item.id)
                                ? rawPortionDraftMap[item.id]
                                : item.grams
                            }
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              const check = validatePortionInput(rawVal, 'g');
                              if (!check.valid) {
                                setRawPortionDraftMap((prev) => ({ ...prev, [item.id]: rawVal }));
                                setPortionErrorMap((prev) => ({
                                  ...prev,
                                  [item.id]: check.error || 'Cantidad inválida',
                                }));
                                return;
                              }
                              setRawPortionDraftMap((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                              setPortionErrorMap((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                              onUpdateGrams(item.id, check.value, {
                                unit: 'g',
                                quantity: check.value,
                                valueOrigin: 'corregido',
                              });
                            }}
                            onBlur={() => {
                              if (Object.prototype.hasOwnProperty.call(rawPortionDraftMap, item.id)) {
                                setRawPortionDraftMap((prev) => {
                                  const next = { ...prev };
                                  delete next[item.id];
                                  return next;
                                });
                              }
                            }}
                            className="w-20 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-center text-sm font-mono-num font-bold text-[var(--alba-ink)] focus:outline-none focus:border-[#F04E23] focus:ring-2 focus:ring-[#F04E23]/15 transition"
                          />
                          <button
                            type="button"
                            aria-label={`Sumar gramos de ${item.name}`}
                            onClick={() => {
                              setPortionErrorMap((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                              setRawPortionDraftMap((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                              onUpdateGrams(item.id, Math.min(5000, item.grams + gramStep), {
                                unit: 'g',
                                valueOrigin: 'corregido',
                              });
                            }}
                            className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] inline-flex items-center justify-center hover:border-[#F04E23] active:scale-95 transition"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label="Quitar alimento"
                            className="text-[var(--alba-ink-muted)] hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      {portionErrorMap[item.id] && (
                        <p
                          role="alert"
                          className="text-xs font-semibold text-red-600 dark:text-red-400"
                        >
                          {portionErrorMap[item.id]}
                        </p>
                      )}

                      {/* Phase 6: Preparation state selector, g/ml/unit converter, tactile slider, real scale weight & Undo AI estimate */}
                      {(() => {
                        const densityProfile = resolveFoodDensityProfile(
                          item.name,
                          item.preparationState ?? null
                        );
                        const canUseMl =
                          Boolean(item.densityGPerMl && item.densityGPerMl > 0) ||
                          supportsVolumeMl(item.name, item.preparationState ?? null);
                        const activeUnit = activeUnitMap[item.id] || 'g';
                        const unitGrams = resolveHouseholdUnitGrams(
                          'unidad',
                          item.name,
                          item.category,
                          item.preparationState ?? null
                        ).grams;
                        const currentMl =
                          typeof item.volumeMl === 'number' && item.volumeMl > 0
                            ? Math.round(item.volumeMl)
                            : convertGramsToVolumeMl(
                                item.grams,
                                item.name,
                                item.preparationState ?? null,
                                item.densityGPerMl
                              ) ?? 0;
                        const currentUnits = Math.max(
                          0.25,
                          Math.round((item.grams / Math.max(1, unitGrams)) * 4) / 4
                        );
                        const sliderMax = Math.max(
                          300,
                          Math.min(1500, Math.round(Math.max(item.grams, item.originalEstimatedGrams || 150) * 2.5))
                        );
                        const originalGrams =
                          item.originalAiSnapshot?.grams ?? item.originalEstimatedGrams ?? null;
                        const hasChangedFromAi =
                          originalGrams !== null &&
                          (Math.abs(item.grams - originalGrams) >= 1 ||
                            item.valueOrigin === 'corregido' ||
                            item.valueOrigin === 'medido');

                        return (
                          <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-2.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {/* Unit switcher (g / ml / unidad) */}
                              <div className="flex items-center gap-1" role="group" aria-label={`Unidad de edición para ${item.name}`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveUnitMap((prev) => ({ ...prev, [item.id]: 'g' }))
                                  }
                                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                                    activeUnit === 'g'
                                      ? 'border-[#F04E23] bg-[#F04E23] text-white'
                                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink)]'
                                  }`}
                                >
                                  g
                                </button>
                                {canUseMl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveUnitMap((prev) => ({ ...prev, [item.id]: 'ml' }))
                                    }
                                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                                      activeUnit === 'ml'
                                        ? 'border-[#F04E23] bg-[#F04E23] text-white'
                                        : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink)]'
                                    }`}
                                  >
                                    ml
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveUnitMap((prev) => ({ ...prev, [item.id]: 'unidad' }))
                                  }
                                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                                    activeUnit === 'unidad'
                                      ? 'border-[#F04E23] bg-[#F04E23] text-white'
                                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink)]'
                                  }`}
                                >
                                  Unidades
                                </button>
                              </div>

                              {/* Preparation state selector (13 explicit states) */}
                              {onUpdatePreparationState && (
                                <label className="flex items-center gap-1.5 text-xs text-[var(--alba-ink-secondary)]">
                                  <span>Preparación:</span>
                                  <select
                                    aria-label={`Estado de preparación de ${item.name}`}
                                    value={item.preparationState || ''}
                                    onChange={(e) => {
                                      const val = e.target.value as FoodPreparationState;
                                      if (val) onUpdatePreparationState(item.id, val);
                                    }}
                                    className="min-h-[34px] rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface)] px-2 text-xs font-semibold text-[var(--alba-ink)] focus:outline-none focus:border-[#F04E23]"
                                  >
                                    <option value="">Sin especificar</option>
                                    {FOOD_PREPARATION_STATES.map((state) => (
                                      <option key={state} value={state}>
                                        {PREPARATION_STATE_LABELS[state]}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}

                              {/* Mark real scale weight ("medido") */}
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateGrams(item.id, item.grams, {
                                    unit: 'g',
                                    quantity: item.grams,
                                    valueOrigin: 'medido',
                                  })
                                }
                                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                                  item.valueOrigin === 'medido'
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-emerald-500/60'
                                }`}
                              >
                                <Scale className="w-3.5 h-3.5" />
                                {item.valueOrigin === 'medido' ? 'Pesado en báscula' : 'Marcar báscula'}
                              </button>
                            </div>

                            {/* Secondary input when ml or unidad mode is selected */}
                            {activeUnit === 'ml' && canUseMl && (
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <label className="flex items-center gap-2">
                                  <span className={ALBA_CLASSES.textSecondary}>Volumen (ml):</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={5000}
                                    aria-label={`Volumen en ml de ${item.name}`}
                                    value={currentMl}
                                    onChange={(e) => {
                                      const check = validatePortionInput(e.target.value, 'ml');
                                      if (!check.valid) {
                                        setPortionErrorMap((prev) => ({
                                          ...prev,
                                          [item.id]: check.error || 'Volumen inválido',
                                        }));
                                        return;
                                      }
                                      const gramsFromMl = convertVolumeMlToGrams(
                                        check.value,
                                        item.name,
                                        item.preparationState ?? null,
                                        item.densityGPerMl
                                      );
                                      if (gramsFromMl !== null) {
                                        setPortionErrorMap((prev) => {
                                          const next = { ...prev };
                                          delete next[item.id];
                                          return next;
                                        });
                                        onUpdateGrams(item.id, gramsFromMl, {
                                          unit: 'ml',
                                          quantity: check.value,
                                          valueOrigin: 'corregido',
                                        });
                                      }
                                    }}
                                    className="w-24 h-9 rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2 text-center font-mono-num font-bold text-[var(--alba-ink)]"
                                  />
                                </label>
                                <span className={`text-[11px] font-mono-num ${ALBA_CLASSES.textMuted}`}>
                                  Densidad: {(item.densityGPerMl ?? densityProfile?.densityGPerMl ?? 0).toFixed(2)} g/ml → {item.grams} g
                                </span>
                              </div>
                            )}

                            {activeUnit === 'unidad' && (
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <label className="flex items-center gap-2">
                                  <span className={ALBA_CLASSES.textSecondary}>Unidades:</span>
                                  <input
                                    type="number"
                                    min={0.25}
                                    max={50}
                                    step={0.25}
                                    aria-label={`Cantidad en unidades de ${item.name}`}
                                    value={currentUnits}
                                    onChange={(e) => {
                                      const check = validatePortionInput(e.target.value, 'unidad');
                                      if (!check.valid) {
                                        setPortionErrorMap((prev) => ({
                                          ...prev,
                                          [item.id]: check.error || 'Cantidad inválida',
                                        }));
                                        return;
                                      }
                                      setPortionErrorMap((prev) => {
                                        const next = { ...prev };
                                        delete next[item.id];
                                        return next;
                                      });
                                      onUpdateGrams(
                                        item.id,
                                        Math.max(1, Math.round(check.value * unitGrams)),
                                        {
                                          unit: 'unidad',
                                          quantity: check.value,
                                          valueOrigin: 'corregido',
                                        }
                                      );
                                    }}
                                    className="w-20 h-9 rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2 text-center font-mono-num font-bold text-[var(--alba-ink)]"
                                  />
                                </label>
                                <span className={`text-[11px] font-mono-num ${ALBA_CLASSES.textMuted}`}>
                                  1 u. ≈ {unitGrams} g → {item.grams} g
                                </span>
                              </div>
                            )}

                            {/* Optional tactile slider for quick portion adjustment */}
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-mono-num text-[var(--alba-ink-muted)]">5g</span>
                              <input
                                type="range"
                                min={5}
                                max={sliderMax}
                                step={5}
                                aria-label={`Ajuste rápido en gramos de ${item.name}`}
                                value={Math.min(sliderMax, Math.max(5, item.grams))}
                                onChange={(e) =>
                                  onUpdateGrams(item.id, Number(e.target.value), {
                                    unit: 'g',
                                    quantity: Number(e.target.value),
                                    valueOrigin: 'corregido',
                                  })
                                }
                                className="flex-1 accent-[#F04E23] cursor-pointer"
                              />
                              <span className="text-[11px] font-mono-num text-[var(--alba-ink-muted)]">
                                {sliderMax}g
                              </span>
                            </div>

                            {/* Original AI estimate vs current value + Undo / Restore */}
                            {hasChangedFromAi && originalGrams !== null && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--alba-hairline)] text-[11px]">
                                <span className={`font-mono-num ${ALBA_CLASSES.textMuted}`}>
                                  Estimación IA: <strong>{originalGrams} g</strong> → Actual:{' '}
                                  <strong className="text-[var(--alba-ink)]">{item.grams} g</strong>
                                </span>
                                {onRestoreOriginalEstimate && item.originalAiSnapshot && (
                                  <button
                                    type="button"
                                    onClick={() => onRestoreOriginalEstimate(item.id)}
                                    className="min-h-[32px] px-2 rounded-lg text-xs font-semibold text-[#F04E23] hover:bg-[#F04E23]/10 inline-flex items-center gap-1 transition-colors"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Restaurar estimación IA
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Household Portions (1 arepa, 1 cucharón, 1 taza, 1 puñado, 1 cucharada...) */}
                      <div
                        className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3 py-2 space-y-1.5"
                        data-testid={`household-portions-${item.id}`}
                      >
                        <p className={`text-xs font-semibold ${ALBA_CLASSES.textSecondary}`}>
                          Porciones caseras (aprox.):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {getHouseholdPortionsForFood(
                            item.name,
                            item.category,
                            item.preparationState ?? null
                          ).map((portion) => {
                            const isCurrent = Math.abs(item.grams - portion.grams) <= 2;
                            return (
                              <motion.button
                                key={portion.id}
                                type="button"
                                whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                                onClick={() =>
                                  onUpdateGrams(item.id, portion.grams, {
                                    unit: 'medida_casera',
                                    quantity: 1,
                                    valueOrigin: 'corregido',
                                  })
                                }
                                className={`min-h-[48px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                                  isCurrent
                                    ? 'border-[#F04E23] bg-[#F04E23]/12 text-[#F04E23]'
                                    : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-[#F04E23] hover:text-[#F04E23]'
                                }`}
                              >
                                {portion.label}
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Tactile 7-Tile Nutrient Grid */}
                      <div className={`grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-xs font-mono-num ${ALBA_CLASSES.textSecondary}`}>
                        <label className="rounded-xl bg-[var(--alba-surface-subtle)] px-2.5 py-2 border border-[var(--alba-hairline)] focus-within:border-[#F04E23] focus-within:ring-2 focus-within:ring-[#F04E23]/15 transition">
                          <span className={`block text-xs ${ALBA_CLASSES.textMuted}`}>Calorías</span>
                          <input
                            type="number"
                            min={0}
                            max={5000}
                            aria-label={`Calorías de ${item.name}`}
                            value={item.caloriesKcal}
                            onChange={(e) => onUpdateNutrient(item.id, 'caloriesKcal', Number(e.target.value))}
                            className={`w-full bg-transparent font-bold ${ALBA_CLASSES.textPrimary} outline-none`}
                          />
                        </label>
                        <label className="rounded-xl bg-[var(--alba-surface-subtle)] px-2.5 py-2 border border-[var(--alba-hairline)] focus-within:border-[#F04E23] focus-within:ring-2 focus-within:ring-[#F04E23]/15 transition">
                          <span className={`block text-xs ${ALBA_CLASSES.textMuted}`}>Proteína (g)</span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={500}
                            aria-label={`Proteína de ${item.name}`}
                            value={item.proteinG}
                            onChange={(e) => onUpdateNutrient(item.id, 'proteinG', Number(e.target.value))}
                            className={`w-full bg-transparent font-bold ${ALBA_CLASSES.textPrimary} outline-none`}
                          />
                        </label>
                        <label className="rounded-xl bg-[var(--alba-surface-subtle)] px-2.5 py-2 border border-[var(--alba-hairline)] focus-within:border-[#F04E23] focus-within:ring-2 focus-within:ring-[#F04E23]/15 transition">
                          <span className={`block text-xs ${ALBA_CLASSES.textMuted}`}>Carbs (g)</span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={500}
                            aria-label={`Carbohidratos de ${item.name}`}
                            value={item.carbsG}
                            onChange={(e) => onUpdateNutrient(item.id, 'carbsG', Number(e.target.value))}
                            className={`w-full bg-transparent font-bold ${ALBA_CLASSES.textPrimary} outline-none`}
                          />
                        </label>
                        <label className="rounded-xl bg-[var(--alba-surface-subtle)] px-2.5 py-2 border border-[var(--alba-hairline)] focus-within:border-[#F04E23] focus-within:ring-2 focus-within:ring-[#F04E23]/15 transition">
                          <span className={`block text-xs ${ALBA_CLASSES.textMuted}`}>Grasas (g)</span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={500}
                            aria-label={`Grasas de ${item.name}`}
                            value={item.fatG}
                            onChange={(e) => onUpdateNutrient(item.id, 'fatG', Number(e.target.value))}
                            className={`w-full bg-transparent font-bold ${ALBA_CLASSES.textPrimary} outline-none`}
                          />
                        </label>
                        <label className="rounded-xl bg-[var(--alba-surface-subtle)] px-2.5 py-2 border border-[var(--alba-hairline)] focus-within:border-[#F04E23] focus-within:ring-2 focus-within:ring-[#F04E23]/15 transition">
                          <span className={`block text-xs ${ALBA_CLASSES.textMuted}`}>
                            Fibra (g){item.fiberG === null ? ' · n/d' : ''}
                          </span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={200}
                            placeholder="n/d"
                            aria-label={`Fibra de ${item.name}`}
                            value={item.fiberG === null ? '' : item.fiberG}
                            onChange={(e) =>
                              onUpdateNutrient(
                                item.id,
                                'fiberG',
                                e.target.value === '' ? null : Number(e.target.value)
                              )
                            }
                            className={`w-full bg-transparent font-bold ${ALBA_CLASSES.textPrimary} outline-none`}
                          />
                        </label>
                        <label className="rounded-xl bg-[var(--alba-surface-subtle)] px-2.5 py-2 border border-[var(--alba-hairline)] focus-within:border-[#F04E23] focus-within:ring-2 focus-within:ring-[#F04E23]/15 transition">
                          <span className={`block text-xs ${ALBA_CLASSES.textMuted}`}>Azúcares (g)</span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={300}
                            aria-label={`Azúcares de ${item.name}`}
                            value={item.sugarsG}
                            onChange={(e) => onUpdateNutrient(item.id, 'sugarsG', Number(e.target.value))}
                            className={`w-full bg-transparent font-bold ${ALBA_CLASSES.textPrimary} outline-none`}
                          />
                        </label>
                        <label className="rounded-xl bg-[var(--alba-surface-subtle)] px-2.5 py-2 border border-[var(--alba-hairline)] focus-within:border-[#F04E23] focus-within:ring-2 focus-within:ring-[#F04E23]/15 transition">
                          <span className={`block text-xs ${ALBA_CLASSES.textMuted}`}>Sodio (mg)</span>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            aria-label={`Sodio de ${item.name}`}
                            value={item.sodiumMg}
                            onChange={(e) => onUpdateNutrient(item.id, 'sodiumMg', Number(e.target.value))}
                            className={`w-full bg-transparent font-bold ${ALBA_CLASSES.textPrimary} outline-none`}
                          />
                        </label>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
};

interface MealChevronBreakdownCardProps {
  id: string;
  accentPrefix: string;
  title: string;
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  totalFiberG?: number | null;
  totalSugarsG?: number;
  totalSodiumMg?: number;
  items: FoodNutritionItem[];
  isExpanded: boolean;
  onToggle: () => void;
  actions?: React.ReactNode;
}

export const MealChevronBreakdownCard: React.FC<MealChevronBreakdownCardProps> = ({
  id,
  accentPrefix,
  title,
  totalCalories,
  totalProteinG,
  totalCarbsG,
  totalFatG,
  totalFiberG,
  totalSugarsG,
  totalSodiumMg,
  items,
  isExpanded,
  onToggle,
  actions,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const panelId = `meal-chevron-panel-${id}`;
  const macroSplit = computeMacroSplit(totalProteinG, totalCarbsG, totalFatG);

  const allFiberMissing =
    items.length > 0 && items.every((it) => it.fiberG === null || it.fiberG === undefined);
  const derivedFiberG =
    totalFiberG !== undefined
      ? totalFiberG
      : allFiberMissing
      ? null
      : Math.round(items.reduce((acc, it) => acc + (Number(it.fiberG) || 0), 0) * 10) / 10;
  const derivedSugarsG =
    totalSugarsG !== undefined
      ? totalSugarsG
      : Math.round(items.reduce((acc, it) => acc + (Number(it.sugarsG) || 0), 0) * 10) / 10;
  const derivedSodiumMg =
    totalSodiumMg !== undefined
      ? totalSodiumMg
      : Math.round(items.reduce((acc, it) => acc + (Number(it.sodiumMg) || 0), 0));

  return (
    <div
      className={`transition-colors duration-250 ${
        isExpanded ? 'bg-[#F04E23]/[0.03]' : ''
      }`}
    >
      <div className="flex items-center gap-2 px-4 sm:px-5 py-3">
        <motion.button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onClick={onToggle}
          whileTap={reducedMotion ? undefined : { scale: 0.99 }}
          className="flex-1 min-w-0 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F04E23] rounded-xl"
        >
          <div className="min-w-0 space-y-1 flex-1">
            <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} truncate`}>
              <span className="text-[#F04E23] font-mono-num">{accentPrefix}</span> · {title}
            </p>
            <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
              {items.length} {items.length === 1 ? 'alimento' : 'alimentos'} · P {totalProteinG}g · C{' '}
              {totalCarbsG}g · G {totalFatG}g
            </p>
            <p className={`text-[11px] font-mono-num ${ALBA_CLASSES.textMuted}`}>
              Fibra {derivedFiberG === null ? 'n/d' : `${derivedFiberG}g`} · Azúcares {derivedSugarsG}g · Na{' '}
              {derivedSodiumMg}mg
            </p>
            {macroSplit.hasEnergy && (
              <div
                aria-hidden="true"
                className="h-[3px] w-full max-w-[150px] rounded-full overflow-hidden bg-black/[0.06] dark:bg-white/[0.08] flex gap-[1px]"
              >
                <div className="h-full bg-[#F04E23]" style={{ width: `${macroSplit.proteinPct}%` }} />
                <div className="h-full bg-sky-500" style={{ width: `${macroSplit.carbsPct}%` }} />
                <div className="h-full bg-amber-500" style={{ width: `${macroSplit.fatPct}%` }} />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className={`font-mono-num text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
              {totalCalories} kcal
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-colors ${
                isExpanded
                  ? 'border-[#F04E23]/35 bg-[#F04E23]/15 text-[#F04E23]'
                  : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-muted)]'
              }`}
            >
              <motion.span
                aria-hidden="true"
                animate={{ rotate: isExpanded ? 180 : 0 }}
                transition={
                  reducedMotion
                    ? { duration: 0.01 }
                    : { type: 'spring', stiffness: 420, damping: 24, mass: 0.75 }
                }
                className="inline-flex items-center justify-center"
              >
                <ChevronDown className="w-4 h-4 stroke-[2.5]" />
              </motion.span>
            </span>
          </div>
        </motion.button>

        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            id={panelId}
            initial={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={
              reducedMotion
                ? { duration: 0.01 }
                : {
                    height: { duration: 0.3, ease: SMOOTH_ACCORDION_EASE },
                    opacity: { duration: 0.2, ease: 'easeOut' },
                  }
            }
            className="overflow-hidden"
          >
            <motion.div
              initial={reducedMotion ? false : { y: -8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { y: -4, opacity: 0 }}
              transition={
                reducedMotion
                  ? { duration: 0.01 }
                  : { type: 'spring', stiffness: 380, damping: 28 }
              }
              className="px-4 sm:px-5 pb-3.5 pt-1 space-y-1.5"
            >
              {items.map((food, idx) => (
                <div
                  key={food.id || `${id}-${idx}`}
                  className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className={`font-semibold ${ALBA_CLASSES.textPrimary} truncate`}>
                      {food.name}{' '}
                      <span className={`font-mono-num font-normal ${ALBA_CLASSES.textMuted}`}>
                        ({food.grams}g)
                      </span>
                    </p>
                  </div>
                  <p className={`font-mono-num ${ALBA_CLASSES.textSecondary}`}>
                    <span className="font-bold text-[#F04E23]">{food.caloriesKcal} kcal</span>
                    {' · '}P {food.proteinG}g · C {food.carbsG}g · G {food.fatG}g
                    {food.fiberG !== null && food.fiberG !== undefined
                      ? ` · Fibra ${food.fiberG}g`
                      : ' · Fibra n/d'}
                    {' · '}Azúcares {food.sugarsG}g · Na {food.sodiumMg}mg
                  </p>
                </div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
