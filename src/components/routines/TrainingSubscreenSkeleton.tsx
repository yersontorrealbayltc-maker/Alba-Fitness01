import React from 'react';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { TrainingSectionId } from '../../utils/appHashRouter';

export type TrainingSkeletonVariant = 'hub' | TrainingSectionId;

interface TrainingSubscreenSkeletonProps {
  variant: TrainingSkeletonVariant;
}

/**
 * Esqueleto ligero y contextual al volver a la pestaña Entrenamiento:
 * - Refleja la sub-pantalla que se restaura (cuadrícula del menú o sección interna)
 * - Usa únicamente el destello simple `.alba-skeleton` (`alba-shimmer`) ya existente
 * - Respeta `prefers-reduced-motion` (bloques estáticos suaves sin animación)
 * - Compatible con modo claro/oscuro y ancho móvil de 360 px
 */
export const TrainingSubscreenSkeleton: React.FC<TrainingSubscreenSkeletonProps> = ({
  variant,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const blockClass = reducedMotion
    ? 'bg-black/[0.06] dark:bg-white/[0.07]'
    : 'alba-skeleton motion-reduce:animate-none';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Cargando Entrenamiento"
      data-testid="training-subscreen-skeleton"
      data-skeleton-variant={variant}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="space-y-4 w-full"
    >
      {variant === 'hub' ? (
        <>
          <div className="rounded-3xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 sm:p-5 space-y-2.5">
            <div className={`h-3.5 w-28 rounded-full ${blockClass}`} />
            <div className={`h-6 w-52 max-w-full rounded-xl ${blockClass}`} />
            <div className={`h-3.5 w-64 max-w-full rounded-lg ${blockClass}`} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 space-y-3 min-h-[120px] flex flex-col justify-between"
              >
                <div className={`w-10 h-10 rounded-2xl ${blockClass}`} />
                <div className="space-y-2">
                  <div className={`h-4 w-24 max-w-full rounded-lg ${blockClass}`} />
                  <div className={`h-3 w-full rounded-md ${blockClass}`} />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : variant === 'today' ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <div className={`h-11 w-32 rounded-2xl ${blockClass}`} />
            <div className={`h-6 w-24 rounded-full ${blockClass}`} />
          </div>
          <div className="rounded-3xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className={`w-14 h-14 rounded-2xl shrink-0 ${blockClass}`} />
              <div className="flex-1 space-y-2 min-w-0">
                <div className={`h-5 w-40 max-w-full rounded-lg ${blockClass}`} />
                <div className={`h-3.5 w-56 max-w-full rounded-md ${blockClass}`} />
              </div>
            </div>
            <div className={`h-12 w-full rounded-2xl ${blockClass}`} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: 2 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 space-y-3"
              >
                <div className={`h-4 w-36 max-w-full rounded-lg ${blockClass}`} />
                <div className={`h-3 w-48 max-w-full rounded-md ${blockClass}`} />
                <div className={`h-10 w-28 rounded-xl ${blockClass}`} />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <div className={`h-11 w-36 rounded-2xl ${blockClass}`} />
            <div className={`h-11 w-28 rounded-2xl ${blockClass}`} />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className={`h-5 w-44 max-w-full rounded-lg ${blockClass}`} />
                  <div className={`h-6 w-16 rounded-full shrink-0 ${blockClass}`} />
                </div>
                <div className={`h-3.5 w-60 max-w-full rounded-md ${blockClass}`} />
                <div className="flex items-center gap-2 pt-1">
                  <div className={`h-10 w-24 rounded-xl ${blockClass}`} />
                  <div className={`h-10 w-24 rounded-xl ${blockClass}`} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
