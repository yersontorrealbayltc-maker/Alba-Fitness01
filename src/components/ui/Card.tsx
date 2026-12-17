import React from 'react';
import { ALBA_CLASSES } from '../../design/tokens';

export type CardTone = 'default' | 'subtle' | 'dark' | 'warning' | 'danger';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article';
  tone?: CardTone;
  padding?: CardPadding;
  interactive?: boolean;
}

const TONE_CLASSES: Record<CardTone, string> = {
  default: ALBA_CLASSES.surfaceCard,
  subtle: ALBA_CLASSES.surfaceSubtle,
  dark: ALBA_CLASSES.surfaceElevatedDark,
  warning:
    'bg-amber-500/10 border border-amber-500/35 text-amber-950 dark:text-amber-100 rounded-[var(--alba-radius-lg)]',
  danger:
    'bg-red-500/10 border border-red-500/40 text-red-950 dark:text-red-100 rounded-[var(--alba-radius-lg)]',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-7',
};

export const Card: React.FC<CardProps> = ({
  as = 'section',
  tone = 'default',
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...rest
}) => {
  const Component = as;
  return (
    <Component
      className={[
        'min-w-0 overflow-hidden',
        TONE_CLASSES[tone],
        PADDING_CLASSES[padding],
        interactive
          ? 'transition-colors duration-150 hover:border-[#F04E23]/40'
          : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </Component>
  );
};
