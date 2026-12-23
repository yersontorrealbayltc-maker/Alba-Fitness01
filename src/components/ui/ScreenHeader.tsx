import React from 'react';
import { ALBA_CLASSES } from '../../design/tokens';

export interface ScreenHeaderProps {
  /** Título corto de pantalla (idealmente 1–4 palabras). */
  title: string;
  /** Subtítulo opcional en lenguaje simple. */
  subtitle?: string;
  /** Etiqueta de contexto breve opcional (sin cápsulas ni pills). */
  eyebrow?: React.ReactNode;
  /** Control opcional a la izquierda (por ejemplo, botón Volver). */
  leading?: React.ReactNode;
  /** Acción principal u opcional de la pantalla. */
  action?: React.ReactNode;
  /** Nivel semántico del encabezado (por defecto h1). */
  as?: 'h1' | 'h2';
  /** Variante más compacta para subpantallas o paneles secundarios. */
  compact?: boolean;
  className?: string;
  testId?: string;
}

/**
 * Encabezado unificado de pantalla para todas las pestañas de Alba Fitness.
 * - Usa exclusivamente tokens de src/design (compatible con modo claro y oscuro)
 * - Texto mínimo 12 px, jerarquía tipográfica clara y sin desbordes en 360×640
 * - Mantiene una sola zona de título + acción principal opcional
 */
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  subtitle,
  eyebrow,
  leading,
  action,
  as = 'h1',
  compact = false,
  className = '',
  testId = 'alba-screen-header',
}) => {
  const HeadingTag = as;

  return (
    <header
      data-testid={testId}
      className={[
        'flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 min-w-0',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        {leading && <div className="shrink-0 pt-0.5">{leading}</div>}
        <div className="space-y-1 min-w-0 flex-1">
          {eyebrow && (
            <div
              className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} flex flex-wrap items-center gap-x-2 gap-y-0.5`}
            >
              {eyebrow}
            </div>
          )}
          <HeadingTag
            className={[
              'font-display font-extrabold tracking-tight leading-tight break-words',
              compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl',
              ALBA_CLASSES.textPrimary,
            ].join(' ')}
            style={{ textWrap: 'balance' }}
          >
            {title}
          </HeadingTag>
          {subtitle && (
            <p
              className={[
                compact ? 'text-xs sm:text-sm' : 'text-sm',
                ALBA_CLASSES.textMuted,
                'max-w-2xl leading-relaxed',
              ].join(' ')}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {action && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 sm:self-end">{action}</div>
      )}
    </header>
  );
};
