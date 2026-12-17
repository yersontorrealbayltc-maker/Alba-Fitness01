import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  RefreshCw,
  Share2,
  ShoppingBasket,
  SlidersHorizontal,
  Utensils,
  X,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button, Card } from '../ui';
import type { AttendanceLog, MealSlotType, WorkoutRoutine } from '../../types';
import type { NutritionPlan } from '../../utils/nutritionPlanner';
import {
  formatShoppingListAsText,
  generateWeeklyMealPlan,
  getAlternativeMealsForDaySlot,
  MEAL_PLAN_ALLERGY_LABELS,
  MEAL_PLAN_SLOT_LABELS,
  readCheckedShoppingIds,
  readStoredMealPlanPreferences,
  saveCheckedShoppingIds,
  saveStoredMealPlanPreferences,
  type MealPlanAllergyKey,
  type MealPlanPreferences,
  type PlannedMeal,
} from '../../utils/weeklyMealPlannerEngine';
import type { TrainingNutritionDayType } from '../../utils/trainingNutritionEngine';

export interface WeeklyMealPlannerViewProps {
  userId: string;
  basePlan: NutritionPlan | null;
  routines?: WorkoutRoutine[];
  attendanceLogs?: AttendanceLog[];
  trainingNutritionEnabled: boolean;
  referenceDate?: Date;
  onLogPlannedMeal: (meal: PlannedMeal, dateKey: string) => Promise<void>;
}

const SLOT_ORDER: readonly MealSlotType[] = ['desayuno', 'almuerzo', 'cena', 'snack'];

const ALLERGY_KEYS: readonly MealPlanAllergyKey[] = [
  'huevo',
  'frutos_secos',
  'gluten',
  'soja',
  'pescado_mariscos',
];

const SHORT_TRAINING_TAG: Record<TrainingNutritionDayType, string> = {
  fuerza: 'Fuerza',
  cardio_resistencia: 'Cardio',
  doble_sesion: 'Doble',
  descanso: 'Descanso',
};

function formatShortDayNumber(dateKey: string): string {
  const parts = dateKey.split('-');
  return parts[2] ? String(Number(parts[2])) : '';
}

function formatDateRangeSpanish(startDateKey: string, endDateKey: string): string {
  const fmt = (key: string) => {
    const [, m, d] = key.split('-');
    return d && m ? `${Number(d)}/${Number(m)}` : key;
  };
  return `${fmt(startDateKey)} – ${fmt(endDateKey)}`;
}

export const WeeklyMealPlannerView: React.FC<WeeklyMealPlannerViewProps> = ({
  userId,
  basePlan,
  routines = [],
  attendanceLogs = [],
  trainingNutritionEnabled,
  referenceDate,
  onLogPlannedMeal,
}) => {
  const [preferences, setPreferences] = useState<MealPlanPreferences>(() =>
    readStoredMealPlanPreferences(userId)
  );
  const [prefsExpanded, setPrefsExpanded] = useState(true);
  const [customAllergyInput, setCustomAllergyInput] = useState('');
  const [templateOverrides, setTemplateOverrides] = useState<Record<string, string>>({});
  const [activeSubView, setActiveSubView] = useState<'menu' | 'shopping'>('menu');
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [swappingSlot, setSwappingSlot] = useState<MealSlotType | null>(null);
  const [checkedShoppingIds, setCheckedShoppingIds] = useState<string[]>(() =>
    readCheckedShoppingIds(userId)
  );
  const [loggingMealId, setLoggingMealId] = useState<string | null>(null);
  const [loggedMealIds, setLoggedMealIds] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [shareTextPreviewOpen, setShareTextPreviewOpen] = useState(false);

  useEffect(() => {
    setPreferences(readStoredMealPlanPreferences(userId));
    setCheckedShoppingIds(readCheckedShoppingIds(userId));
  }, [userId]);

  const updatePreferences = (
    updater: (prev: MealPlanPreferences) => MealPlanPreferences
  ) => {
    setPreferences((prev) => {
      const next = updater(prev);
      saveStoredMealPlanPreferences(userId, next);
      return next;
    });
    setSwappingSlot(null);
  };

  const toggleAllergy = (allergy: MealPlanAllergyKey) => {
    updatePreferences((prev) => {
      const exists = prev.allergies.includes(allergy);
      return {
        ...prev,
        allergies: exists
          ? prev.allergies.filter((a) => a !== allergy)
          : [...prev.allergies, allergy],
      };
    });
  };

  const handleAddCustomAllergy = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customAllergyInput.trim();
    if (cleaned.length < 2) return;
    updatePreferences((prev) => {
      if (prev.customAllergies.some((c) => c.toLowerCase() === cleaned.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        customAllergies: [...prev.customAllergies, cleaned],
      };
    });
    setCustomAllergyInput('');
  };

  const handleRemoveCustomAllergy = (term: string) => {
    updatePreferences((prev) => ({
      ...prev,
      customAllergies: prev.customAllergies.filter((c) => c !== term),
    }));
  };

  const weeklyPlan = useMemo(() => {
    if (!basePlan) return null;
    return generateWeeklyMealPlan({
      basePlan,
      routines,
      attendanceLogs,
      trainingNutritionEnabled,
      preferences,
      referenceDate,
      selectedTemplateOverrides: templateOverrides,
    });
  }, [
    basePlan,
    routines,
    attendanceLogs,
    trainingNutritionEnabled,
    preferences,
    referenceDate,
    templateOverrides,
  ]);

  const checkedSet = useMemo(() => new Set(checkedShoppingIds), [checkedShoppingIds]);

  const activeRestrictionsCount =
    (preferences.vegetarian ? 1 : 0) +
    (preferences.dairyFree ? 1 : 0) +
    preferences.allergies.length +
    preferences.customAllergies.length;

  const selectedDay = weeklyPlan?.days[selectedDayIndex] ?? weeklyPlan?.days[0] ?? null;

  const handleSelectAlternative = (dayIndex: number, slot: MealSlotType, templateId: string) => {
    const key = `${dayIndex}:${slot}`;
    setTemplateOverrides((prev) => ({
      ...prev,
      [key]: templateId,
    }));
    setSwappingSlot(null);
    setStatusMessage('Comida actualizada. Lista de compras recalculada.');
    setErrorMessage('');
  };

  const handleToggleShoppingItem = (itemId: string) => {
    setCheckedShoppingIds((prev) => {
      const next = prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId];
      saveCheckedShoppingIds(userId, next);
      return next;
    });
  };

  const handleClearCheckedShopping = () => {
    setCheckedShoppingIds([]);
    saveCheckedShoppingIds(userId, []);
    setStatusMessage('Lista de compras reiniciada.');
  };

  const shoppingHeaderRange = weeklyPlan
    ? formatDateRangeSpanish(weeklyPlan.startDateKey, weeklyPlan.endDateKey)
    : '';

  const shoppingListPlainText = useMemo(() => {
    if (!weeklyPlan) return '';
    return formatShoppingListAsText(
      weeklyPlan.shoppingList,
      checkedSet,
      shoppingHeaderRange
    );
  }, [weeklyPlan, checkedSet, shoppingHeaderRange]);

  const handleShareShoppingText = async () => {
    if (!shoppingListPlainText) return;
    setErrorMessage('');

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Lista de compras Alba Fitness (${shoppingHeaderRange})`,
          text: shoppingListPlainText,
        });
        setStatusMessage('Lista de compras compartida.');
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      // Fall through to clipboard copy
    }

    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(shoppingListPlainText);
        setStatusMessage('Lista de compras copiada como texto.');
        setShareTextPreviewOpen(true);
        return;
      }
    } catch {
      // Fall through to inline copyable text preview
    }

    setShareTextPreviewOpen(true);
    setStatusMessage('Texto listo abajo para copiar y compartir.');
  };

  const handleLogMealClick = async (meal: PlannedMeal, dateKey: string) => {
    setLoggingMealId(meal.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await onLogPlannedMeal(meal, dateKey);
      setLoggedMealIds((prev) => ({ ...prev, [meal.id]: true }));
      setStatusMessage(`"${meal.title}" registrada en tu diario de hoy.`);
    } catch {
      setErrorMessage('No se pudo registrar la comida. Intenta de nuevo.');
    } finally {
      setLoggingMealId(null);
    }
  };

  if (!basePlan || !weeklyPlan || !selectedDay) {
    return (
      <Card padding="lg" className="space-y-3" data-testid="weekly-planner-empty">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#F04E23]">
          <Calendar className="w-4 h-4 shrink-0" />
          <span>Planificador semanal</span>
        </div>
        <h3 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
          Configura tu peso y edad para generar tu menú de 7 días
        </h3>
        <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
          Una vez que tengas tu peso corporal en Progreso y tu edad configurada en la pestaña Hoy, Alba generará automáticamente tu menú semanal adaptado a tus días de entrenamiento y tu lista de compras.
        </p>
      </Card>
    );
  }

  const validShoppingIds = new Set(
    weeklyPlan.shoppingList.groups.flatMap((g) => g.items.map((item) => item.id))
  );
  const checkedValidCount = checkedShoppingIds.filter((id) => validShoppingIds.has(id)).length;
  const totalShoppingItems = weeklyPlan.shoppingList.totalItemsCount;
  const shoppingProgressPct =
    totalShoppingItems > 0 ? Math.round((checkedValidCount / totalShoppingItems) * 100) : 0;

  return (
    <div className="space-y-5" data-testid="weekly-meal-planner-view">
      {/* Header + Sub-View Switcher */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              <Calendar className="w-4 h-4 text-[#F04E23] shrink-0" />
              <span>Planificador 7 días · {shoppingHeaderRange}</span>
            </p>
            <h3 className={`font-display text-lg sm:text-xl font-extrabold ${ALBA_CLASSES.textPrimary}`}>
              Menú semanal y lista de compras
            </h3>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Ajustado a tus objetivos diarios{trainingNutritionEnabled ? ' y tus días de entrenamiento' : ''}, con alimentos del catálogo Alba.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Secciones del planificador semanal"
            className="inline-flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] shrink-0 self-start sm:self-center"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubView === 'menu'}
              data-testid="planner-subtab-menu"
              onClick={() => setActiveSubView('menu')}
              className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none ${
                activeSubView === 'menu'
                  ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                  : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
              }`}
            >
              <Utensils className="w-4 h-4 shrink-0" />
              <span>Menú 7 días</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubView === 'shopping'}
              data-testid="planner-subtab-shopping"
              onClick={() => setActiveSubView('shopping')}
              className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none ${
                activeSubView === 'shopping'
                  ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                  : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
              }`}
            >
              <ShoppingBasket className="w-4 h-4 shrink-0" />
              <span>Compras ({totalShoppingItems})</span>
            </button>
          </div>
        </div>

        {/* Dietary Preferences & Allergies Accordion */}
        <div className="pt-3 border-t border-[var(--alba-hairline)]">
          <button
            type="button"
            aria-expanded={prefsExpanded}
            data-testid="planner-prefs-toggle"
            onClick={() => setPrefsExpanded((v) => !v)}
            className="w-full min-h-[48px] flex items-center justify-between gap-2 text-left"
          >
            <span className={`text-xs font-bold inline-flex items-center gap-2 ${ALBA_CLASSES.textPrimary}`}>
              <SlidersHorizontal className="w-4 h-4 text-[#F04E23] shrink-0" />
              <span>
                Preferencias y alergias
                {activeRestrictionsCount > 0 ? ` (${activeRestrictionsCount} activas)` : ''}
              </span>
            </span>
            {prefsExpanded ? (
              <ChevronUp className={`w-4 h-4 shrink-0 ${ALBA_CLASSES.textMuted}`} />
            ) : (
              <ChevronDown className={`w-4 h-4 shrink-0 ${ALBA_CLASSES.textMuted}`} />
            )}
          </button>

          {prefsExpanded && (
            <div className="pt-3 space-y-4">
              {/* Primary Diet Toggles */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  aria-pressed={preferences.vegetarian}
                  data-testid="pref-toggle-vegetarian"
                  onClick={() =>
                    updatePreferences((prev) => ({ ...prev, vegetarian: !prev.vegetarian }))
                  }
                  className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-md)] border text-xs font-semibold flex items-center justify-between gap-2 transition-colors motion-reduce:transition-none ${
                    preferences.vegetarian
                      ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                      : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)]'
                  }`}
                >
                  <span>Vegetariano</span>
                  {preferences.vegetarian && <Check className="w-4 h-4 shrink-0" />}
                </button>

                <button
                  type="button"
                  aria-pressed={preferences.dairyFree}
                  data-testid="pref-toggle-dairy-free"
                  onClick={() =>
                    updatePreferences((prev) => ({ ...prev, dairyFree: !prev.dairyFree }))
                  }
                  className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-md)] border text-xs font-semibold flex items-center justify-between gap-2 transition-colors motion-reduce:transition-none ${
                    preferences.dairyFree
                      ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                      : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)]'
                  }`}
                >
                  <span>Sin lácteos</span>
                  {preferences.dairyFree && <Check className="w-4 h-4 shrink-0" />}
                </button>
              </div>

              {/* Common Allergies */}
              <div className="space-y-2">
                <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                  Alergias o ingredientes a evitar
                </p>
                <div className="flex flex-wrap gap-2">
                  {ALLERGY_KEYS.map((allergyKey) => {
                    const selected = preferences.allergies.includes(allergyKey);
                    return (
                      <button
                        key={allergyKey}
                        type="button"
                        aria-pressed={selected}
                        data-testid={`pref-allergy-${allergyKey}`}
                        onClick={() => toggleAllergy(allergyKey)}
                        className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-md)] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none ${
                          selected
                            ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                            : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span>{MEAL_PLAN_ALLERGY_LABELS[allergyKey]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Allergy Input */}
              <form
                onSubmit={handleAddCustomAllergy}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={customAllergyInput}
                  onChange={(e) => setCustomAllergyInput(e.target.value)}
                  placeholder="Otra alergia o ingrediente (ej. tomate, avena)"
                  aria-label="Añadir alergia personalizada"
                  data-testid="custom-allergy-input"
                  className="flex-1 min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm text-[var(--alba-ink)] placeholder:text-[var(--alba-ink-muted)]"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  leftIcon={<Plus className="w-4 h-4" />}
                  data-testid="custom-allergy-add-btn"
                >
                  Añadir
                </Button>
              </form>

              {preferences.customAllergies.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {preferences.customAllergies.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleRemoveCustomAllergy(term)}
                      aria-label={`Quitar alergia ${term}`}
                      className="min-h-[48px] px-3 rounded-[var(--alba-radius-md)] border border-[#F04E23]/40 bg-[#F04E23]/10 text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5"
                    >
                      <span>Sin {term}</span>
                      <X className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inline Feedback Banner */}
        {(statusMessage || errorMessage) && (
          <div
            role="status"
            aria-live="polite"
            data-testid="planner-status-banner"
            className={`rounded-[var(--alba-radius-sm)] px-3.5 py-2.5 text-xs font-semibold ${
              errorMessage
                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
            }`}
          >
            {errorMessage || statusMessage}
          </div>
        )}
      </Card>

      {/* SUBVIEW 1: 7-DAY MEAL MENU */}
      {activeSubView === 'menu' && (
        <div className="space-y-4">
          {/* 7-Day Selector */}
          <div
            role="tablist"
            aria-label="Días del menú semanal"
            className="grid grid-cols-7 gap-1.5"
          >
            {weeklyPlan.days.map((day) => {
              const isSelected = day.dayIndex === selectedDay.dayIndex;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`planner-day-btn-${day.dayIndex}`}
                  onClick={() => {
                    setSelectedDayIndex(day.dayIndex);
                    setSwappingSlot(null);
                  }}
                  className={`min-h-[56px] px-1 py-2 rounded-[var(--alba-radius-md)] border flex flex-col items-center justify-center gap-0.5 transition-colors motion-reduce:transition-none ${
                    isSelected
                      ? 'border-[#F04E23] bg-[#F04E23] text-white'
                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-[var(--alba-hairline-strong)]'
                  }`}
                >
                  <span className="text-xs font-bold leading-tight">
                    {day.weekdayShort}
                  </span>
                  <span
                    className={`text-xs font-mono-num leading-tight ${
                      isSelected ? 'text-white/90' : ALBA_CLASSES.textMuted
                    }`}
                  >
                    {formatShortDayNumber(day.dateKey)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected Day Summary Bar */}
          <Card padding="md" className="space-y-3" data-testid="planner-selected-day-summary">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className={`font-display text-base sm:text-lg font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  {selectedDay.weekdayLabel} · {SHORT_TRAINING_TAG[selectedDay.dayType]}
                </h4>
                <p className="text-xs font-semibold text-[#F04E23]">
                  {selectedDay.dayLabel}
                </p>
              </div>
              <div className="text-right font-mono-num">
                <p className={`text-sm font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  {Math.round(selectedDay.dayTotals.caloriesKcal)} kcal plan
                </p>
                <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                  Meta: {selectedDay.targetPlan.targetCalories} kcal
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--alba-hairline)] text-xs font-mono-num">
              <div>
                <span className={ALBA_CLASSES.textMuted}>Proteína</span>
                <p className={`font-bold ${ALBA_CLASSES.textPrimary}`}>
                  {Math.round(selectedDay.dayTotals.proteinG)} g
                </p>
              </div>
              <div>
                <span className={ALBA_CLASSES.textMuted}>Carbos</span>
                <p className={`font-bold ${ALBA_CLASSES.textPrimary}`}>
                  {Math.round(selectedDay.dayTotals.carbsG)} g
                </p>
              </div>
              <div>
                <span className={ALBA_CLASSES.textMuted}>Grasas</span>
                <p className={`font-bold ${ALBA_CLASSES.textPrimary}`}>
                  {Math.round(selectedDay.dayTotals.fatG)} g
                </p>
              </div>
            </div>
          </Card>

          {/* 4 Meal Cards for the Selected Day */}
          <div className="space-y-3.5">
            {SLOT_ORDER.map((slot) => {
              const meal = selectedDay.meals[slot];
              const isSwapping = swappingSlot === slot;
              const isLogging = loggingMealId === meal.id;
              const isLogged = Boolean(loggedMealIds[meal.id]);
              const alternatives = isSwapping
                ? getAlternativeMealsForDaySlot(selectedDay, slot, preferences)
                : [];

              return (
                <Card
                  key={meal.id}
                  padding="md"
                  className="space-y-3"
                  data-testid={`planned-meal-card-${slot}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-bold text-[#F04E23]">
                        {MEAL_PLAN_SLOT_LABELS[slot]}
                      </p>
                      <h5
                        data-testid={`planned-meal-title-${slot}`}
                        className={`font-display text-base font-bold leading-snug ${ALBA_CLASSES.textPrimary}`}
                      >
                        {meal.title}
                      </h5>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <p className={`text-sm font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                        {Math.round(meal.totals.caloriesKcal)} kcal
                      </p>
                      <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                        P{Math.round(meal.totals.proteinG)} · C{Math.round(meal.totals.carbsG)} · G
                        {Math.round(meal.totals.fatG)}
                      </p>
                    </div>
                  </div>

                  {/* Ingredients List */}
                  <ul className="space-y-1.5 pt-2 border-t border-[var(--alba-hairline)]">
                    {meal.ingredients.map((ing) => (
                      <li
                        key={`${meal.id}_${ing.foodId}`}
                        className="flex items-baseline justify-between gap-2 text-xs"
                      >
                        <span className={`${ALBA_CLASSES.textPrimary} min-w-0`}>
                          {ing.foodName}
                        </span>
                        <span className={`font-mono-num font-semibold shrink-0 ${ALBA_CLASSES.textMuted}`}>
                          {ing.grams} g
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* Meal Actions: Swap + 1-Tap Log */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                    <Button
                      variant="secondary"
                      fullWidth
                      leftIcon={<RefreshCw className="w-4 h-4" />}
                      data-testid={`swap-meal-btn-${slot}`}
                      onClick={() => setSwappingSlot(isSwapping ? null : slot)}
                    >
                      {isSwapping ? 'Cerrar opciones' : 'Cambiar comida'}
                    </Button>

                    <Button
                      variant={isLogged ? 'secondary' : 'primary'}
                      fullWidth
                      disabled={isLogging}
                      leftIcon={
                        isLogged ? (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )
                      }
                      data-testid={`log-meal-btn-${slot}`}
                      onClick={() => handleLogMealClick(meal, selectedDay.dateKey)}
                    >
                      {isLogging
                        ? 'Registrando...'
                        : isLogged
                        ? 'Registrada · Repetir'
                        : 'Registrar comida'}
                    </Button>
                  </div>

                  {/* Inline Compatible Alternatives Picker */}
                  {isSwapping && (
                    <div
                      data-testid={`swap-options-${slot}`}
                      className="pt-3 border-t border-[var(--alba-hairline)] space-y-2"
                    >
                      <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                        Elige otra opción compatible para {MEAL_PLAN_SLOT_LABELS[slot].toLowerCase()}:
                      </p>
                      <div className="space-y-2">
                        {alternatives.map((alt) => {
                          const isCurrent = alt.templateId === meal.templateId;
                          return (
                            <button
                              key={alt.templateId}
                              type="button"
                              disabled={isCurrent}
                              data-testid={`swap-option-${slot}-${alt.templateId}`}
                              onClick={() =>
                                handleSelectAlternative(
                                  selectedDay.dayIndex,
                                  slot,
                                  alt.templateId
                                )
                              }
                              className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-[var(--alba-radius-sm)] border text-left flex items-center justify-between gap-3 transition-colors motion-reduce:transition-none ${
                                isCurrent
                                  ? 'border-[#F04E23]/50 bg-[#F04E23]/10 opacity-80 cursor-default'
                                  : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] hover:border-[#F04E23]/60'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                                  {alt.title}
                                  {isCurrent ? ' (actual)' : ''}
                                </p>
                                <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                                  {Math.round(alt.totals.caloriesKcal)} kcal · P
                                  {Math.round(alt.totals.proteinG)} g · C
                                  {Math.round(alt.totals.carbsG)} g
                                </p>
                              </div>
                              {!isCurrent && (
                                <span className="text-xs font-bold text-[#F04E23] shrink-0">
                                  Elegir
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBVIEW 2: WEEKLY SHOPPING LIST */}
      {activeSubView === 'shopping' && (
        <div className="space-y-4" data-testid="weekly-shopping-list-section">
          <Card padding="lg" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h4 className={`font-display text-base sm:text-lg font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  Lista de compras semanal
                </h4>
                <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                  {checkedValidCount} de {totalShoppingItems} marcados · Cantidades sumadas de los 7 días
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  leftIcon={<Share2 className="w-4 h-4" />}
                  data-testid="share-shopping-list-btn"
                  onClick={handleShareShoppingText}
                >
                  Compartir como texto
                </Button>
                {checkedValidCount > 0 && (
                  <Button
                    variant="secondary"
                    data-testid="clear-shopping-checked-btn"
                    onClick={handleClearCheckedShopping}
                  >
                    Limpiar marcados
                  </Button>
                )}
              </div>
            </div>

            {/* Shopping Progress Bar */}
            <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--alba-surface-subtle)]">
              <div
                className="h-full bg-emerald-500 transition-transform duration-300 origin-left motion-reduce:transition-none"
                style={{ transform: `scaleX(${shoppingProgressPct / 100})` }}
              />
            </div>

            {/* Plain-text preview fallback for sharing/copying */}
            {shareTextPreviewOpen && (
              <div className="pt-2 space-y-2" data-testid="shopping-text-preview">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold inline-flex items-center gap-1.5 ${ALBA_CLASSES.textPrimary}`}>
                    <Copy className="w-3.5 h-3.5 text-[#F04E23]" />
                    <span>Vista previa en texto plano</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShareTextPreviewOpen(false)}
                    className={`min-h-[48px] px-2 text-xs font-semibold ${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`}
                  >
                    Ocultar
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={7}
                  value={shoppingListPlainText}
                  aria-label="Lista de compras en texto plano"
                  className="w-full rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] p-3 text-xs font-mono text-[var(--alba-ink)]"
                />
              </div>
            )}
          </Card>

          {/* Grouped Shopping Categories */}
          <div className="space-y-3.5">
            {weeklyPlan.shoppingList.groups.map((group) => (
              <Card
                key={group.categoryId}
                padding="none"
                className="overflow-hidden"
                data-testid={`shopping-group-${group.categoryId}`}
              >
                <div className="px-4 sm:px-5 py-3 bg-[var(--alba-surface-subtle)] border-b border-[var(--alba-hairline)] flex items-center justify-between">
                  <h5 className={`text-xs font-extrabold uppercase tracking-wide ${ALBA_CLASSES.textPrimary}`}>
                    {group.categoryLabel}
                  </h5>
                  <span className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                    {group.items.length} {group.items.length === 1 ? 'ítem' : 'ítems'}
                  </span>
                </div>

                <div className="divide-y divide-[var(--alba-hairline)]">
                  {group.items.map((item) => {
                    const isChecked = checkedSet.has(item.id);
                    return (
                      <label
                        key={item.id}
                        data-testid={`shopping-item-${item.id}`}
                        className="min-h-[52px] px-4 sm:px-5 py-2.5 flex items-center gap-3 cursor-pointer hover:bg-[var(--alba-surface-subtle)]/60 transition-colors motion-reduce:transition-none"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleShoppingItem(item.id)}
                          aria-label={`${item.foodName}, ${item.quantityLabel}`}
                          className="w-5 h-5 rounded accent-[#F04E23] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs sm:text-sm font-semibold leading-snug ${
                              isChecked
                                ? `line-through ${ALBA_CLASSES.textMuted}`
                                : ALBA_CLASSES.textPrimary
                            }`}
                          >
                            {item.foodName}
                          </p>
                          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                            En {item.occurrences}{' '}
                            {item.occurrences === 1 ? 'comida' : 'comidas'} de la semana
                          </p>
                        </div>
                        <span
                          className={`text-xs font-mono-num font-bold shrink-0 text-right ${
                            isChecked ? ALBA_CLASSES.textMuted : 'text-[#F04E23]'
                          }`}
                        >
                          {item.quantityLabel}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
