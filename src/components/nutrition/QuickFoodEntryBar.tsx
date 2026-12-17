import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bookmark,
  CalendarClock,
  Copy,
  Mic,
  MicOff,
  Repeat,
  Send,
  Zap,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button, Card } from '../ui';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { MealSlotType, NutritionLog } from '../../types';
import {
  getRecentsAndFavoritesForSlot,
  type RecentSlotMealItem,
  type SavedMealTemplateLike,
} from '../../utils/quickFoodLogger';

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtorLike = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtorLike;
    webkitSpeechRecognition?: SpeechRecognitionCtorLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const SLOT_TABS: ReadonlyArray<{ id: MealSlotType; label: string }> = [
  { id: 'desayuno', label: 'Desayuno' },
  { id: 'almuerzo', label: 'Almuerzo' },
  { id: 'cena', label: 'Cena' },
  { id: 'snack', label: 'Snack' },
];

interface QuickFoodEntryBarProps<T extends SavedMealTemplateLike> {
  logs: readonly NutritionLog[];
  savedMeals: readonly T[];
  activeSlot: MealSlotType;
  hasPreviousDayLogs: boolean;
  hasCopyableMeals: boolean;
  onSelectSlot: (slot: MealSlotType) => void;
  onSubmitNaturalText: (rawText: string) => void;
  onOpenCopyMeal: () => void;
  onOpenCopyPreviousDay: () => void;
  onRepeatRecent: (recent: RecentSlotMealItem) => void;
  onRepeatFavorite: (favorite: T) => void;
}

export function QuickFoodEntryBar<T extends SavedMealTemplateLike>({
  logs,
  savedMeals,
  activeSlot,
  hasPreviousDayLogs,
  hasCopyableMeals,
  onSelectSlot,
  onSubmitNaturalText,
  onOpenCopyMeal,
  onOpenCopyPreviousDay,
  onRepeatRecent,
  onRepeatFavorite,
}: QuickFoodEntryBarProps<T>) {
  const reducedMotion = useReducedMotionPreference();
  const [phrase, setPhrase] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const voiceSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  const { favorites, recents } = useMemo(
    () => getRecentsAndFavoritesForSlot(logs, savedMeals, activeSlot, 4),
    [logs, savedMeals, activeSlot]
  );

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore teardown errors
      }
    };
  }, []);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = phrase.trim();
    if (!trimmed) return;
    setVoiceFeedback('');
    onSubmitNaturalText(trimmed);
    setPhrase('');
  };

  const handleToggleVoice = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'es-VE';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        setIsListening(false);
        if (!transcript) {
          setVoiceFeedback('No se detectó voz. Puedes escribir tu comida directamente.');
          return;
        }
        setPhrase(transcript);
        setVoiceFeedback(`Dictado: «${transcript}»`);
        onSubmitNaturalText(transcript);
      };

      recognition.onerror = () => {
        setIsListening(false);
        setVoiceFeedback('No se pudo usar el micrófono. Escribe tu comida en el campo de texto.');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setVoiceFeedback('Escuchando... di tu comida (ej. "2 arepas con queso y un jugo de naranja").');
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceFeedback('El dictado por voz no pudo iniciarse. Usa el campo de texto.');
    }
  };

  const hasSlotRepeats = favorites.length > 0 || recents.length > 0;

  return (
    <Card
      padding="md"
      className="space-y-3.5"
      data-testid="quick-food-entry-bar"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Zap className="w-4 h-4 text-[#F04E23] shrink-0" />
          <h4 className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
            Registro rápido (texto, voz o repetir)
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasCopyableMeals}
            onClick={onOpenCopyMeal}
            data-testid="open-copy-meal-btn"
            className="min-h-[48px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[#F04E23] hover:text-[#F04E23] disabled:opacity-45 disabled:pointer-events-none transition-colors"
          >
            <Copy className="w-4 h-4 shrink-0" />
            Copiar comida
          </button>
          <button
            type="button"
            disabled={!hasPreviousDayLogs}
            onClick={onOpenCopyPreviousDay}
            data-testid="open-copy-prev-day-btn"
            className="min-h-[48px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[#F04E23] hover:text-[#F04E23] disabled:opacity-45 disabled:pointer-events-none transition-colors"
          >
            <CalendarClock className="w-4 h-4 shrink-0" />
            Copiar día anterior
          </button>
        </div>
      </div>

      {/* Free-text + optional Web Speech voice input */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          aria-label="Registrar comida por texto libre o voz"
          placeholder="Ej. 2 arepas con queso y un jugo de naranja"
          className="flex-1 min-w-0 min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)] placeholder:text-[var(--alba-ink-muted)] focus:outline-none focus:border-[#F04E23] focus:ring-2 focus:ring-[#F04E23]/15"
        />
        <div className="flex items-center gap-2 shrink-0">
          {voiceSupported && (
            <motion.button
              type="button"
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              onClick={handleToggleVoice}
              data-testid="voice-food-btn"
              aria-label={isListening ? 'Detener dictado por voz' : 'Dictar comida por voz'}
              className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                isListening
                  ? 'border-[#F04E23] bg-[#F04E23] text-white'
                  : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] hover:border-[#F04E23] hover:text-[#F04E23]'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-4 h-4 shrink-0" />
                  Detener
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" />
                  Dictar
                </>
              )}
            </motion.button>
          )}
          <Button
            type="submit"
            variant="primary"
            disabled={!phrase.trim()}
            leftIcon={<Send className="w-4 h-4" />}
            className="min-h-[48px] flex-1 sm:flex-none"
          >
            Cargar lista
          </Button>
        </div>
      </form>

      {voiceFeedback && (
        <p className={`text-xs ${ALBA_CLASSES.textSecondary}`} role="status">
          {voiceFeedback}
        </p>
      )}

      {/* Per-slot recents & favorites with "Repetir" button */}
      <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`text-xs font-semibold ${ALBA_CLASSES.textSecondary}`}>
            Recientes y favoritos por franja:
          </span>
          <div
            role="tablist"
            aria-label="Franja horaria para repetir comida"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {SLOT_TABS.map((slotTab) => {
              const selected = activeSlot === slotTab.id;
              return (
                <button
                  key={slotTab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectSlot(slotTab.id)}
                  className={`min-h-[48px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    selected
                      ? 'bg-[#F04E23] text-white'
                      : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)] hover:text-[var(--alba-ink)] border border-[var(--alba-hairline)]'
                  }`}
                >
                  {slotTab.label}
                </button>
              );
            })}
          </div>
        </div>

        {!hasSlotRepeats ? (
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Aún no tienes comidas recientes ni favoritas en esta franja. Cuando guardes una, aparecerá aquí para repetirla en un toque.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {favorites.map((fav) => (
              <div
                key={`fav_${fav.id}`}
                className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary} truncate inline-flex items-center gap-1 max-w-full`}>
                    <Bookmark className="w-3.5 h-3.5 text-[#F04E23] shrink-0" />
                    <span className="truncate">{fav.title}</span>
                  </p>
                  <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                    Favorito · {Math.round(fav.totalCalories)} kcal · P {Math.round(fav.totalProteinG)}g · C{' '}
                    {Math.round(fav.totalCarbsG)}g · G {Math.round(fav.totalFatG)}g
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRepeatFavorite(fav)}
                  aria-label={`Repetir favorito ${fav.title}`}
                  className="min-h-[48px] px-3 rounded-xl bg-[#F04E23]/12 text-[#F04E23] border border-[#F04E23]/30 text-xs font-bold inline-flex items-center gap-1 hover:bg-[#F04E23] hover:text-white transition-colors shrink-0"
                >
                  <Repeat className="w-3.5 h-3.5 shrink-0" />
                  Repetir
                </button>
              </div>
            ))}

            {recents.map((rec) => (
              <div
                key={`rec_${rec.id}`}
                className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary} truncate`}>
                    {rec.title}
                  </p>
                  <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                    {rec.lastDateKey} · {Math.round(rec.totals.caloriesKcal)} kcal · P{' '}
                    {Math.round(rec.totals.proteinG)}g · C {Math.round(rec.totals.carbsG)}g · G{' '}
                    {Math.round(rec.totals.fatG)}g
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRepeatRecent(rec)}
                  aria-label={`Repetir reciente ${rec.title}`}
                  className="min-h-[48px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-bold text-[var(--alba-ink)] inline-flex items-center gap-1 hover:border-[#F04E23] hover:text-[#F04E23] transition-colors shrink-0"
                >
                  <Repeat className="w-3.5 h-3.5 shrink-0" />
                  Repetir
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
