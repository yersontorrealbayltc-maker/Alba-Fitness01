import React from 'react';
import { motion } from 'motion/react';
import { Check, Droplet, X } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import {
  PHOTO_HIDDEN_INGREDIENT_CHIPS,
  type PhotoHiddenIngredientKey,
} from '../../utils/quickFoodLogger';

interface PhotoHiddenIngredientsBarProps {
  addedKeys: readonly PhotoHiddenIngredientKey[];
  onSelectChip: (key: PhotoHiddenIngredientKey) => void;
}

export const PhotoHiddenIngredientsBar: React.FC<PhotoHiddenIngredientsBarProps> = ({
  addedKeys,
  onSelectChip,
}) => {
  const reducedMotion = useReducedMotionPreference();

  return (
    <motion.div
      data-testid="photo-hidden-ingredients-bar"
      initial={reducedMotion ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? { duration: 0.01 } : { duration: 0.22 }}
      className="rounded-2xl border border-[#F04E23]/30 bg-[#F04E23]/[0.06] dark:bg-[#F04E23]/10 p-3.5 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-1.5`}>
            <Droplet className="w-4 h-4 text-[#F04E23] shrink-0" />
            ¿Se usó aceite, mantequilla o salsa?
          </p>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Los ingredientes añadidos en la cocción cambian las calorías reales. Toca los que aplican para agregarlos como filas editables.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectChip('ninguno')}
          aria-label="Cerrar pregunta de ingredientes añadidos"
          className="min-h-[48px] min-w-[48px] rounded-xl text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] inline-flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {PHOTO_HIDDEN_INGREDIENT_CHIPS.map((chip) => {
          const isAdded = addedKeys.includes(chip.key);
          const isNone = chip.key === 'ninguno';
          return (
            <motion.button
              key={chip.key}
              type="button"
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              onClick={() => onSelectChip(chip.key)}
              data-testid={`photo-extra-chip-${chip.key}`}
              className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                isAdded
                  ? 'border-[#F04E23] bg-[#F04E23] text-white'
                  : isNone
                    ? 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)] hover:text-[var(--alba-ink)]'
                    : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-[#F04E23] hover:text-[#F04E23]'
              }`}
            >
              {isAdded && <Check className="w-3.5 h-3.5 shrink-0" />}
              <span>{chip.label}</span>
              {chip.portionHint && !isAdded && (
                <span className="text-xs font-normal opacity-75 hidden sm:inline">
                  ({chip.portionHint})
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
};
