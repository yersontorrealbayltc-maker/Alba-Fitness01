import React from 'react';
import { ALBA_CLASSES } from '../../design/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'dark' | 'danger';
export type ButtonSize = 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#F04E23] text-white hover:bg-[var(--alba-accent-hover)] border border-transparent shadow-md shadow-[#F04E23]/20',
  secondary:
    'bg-[var(--alba-surface)] text-[var(--alba-ink)] border border-[var(--alba-hairline-strong)] hover:border-[var(--alba-accent)]/45 hover:bg-[var(--alba-surface-subtle)]',
  ghost:
    'bg-transparent text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] hover:bg-[var(--alba-surface-subtle)] border border-transparent',
  dark:
    'bg-[var(--alba-ink)] text-[var(--alba-canvas)] border border-transparent hover:opacity-90',
  danger:
    'bg-[var(--alba-status-danger)] text-white hover:opacity-90 border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-[48px] px-4 py-2.5 text-sm',
  lg: 'min-h-[52px] px-6 py-3 text-sm sm:text-base',
  icon: 'min-h-[48px] min-w-[48px] p-2.5 text-sm',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  leftIcon,
  rightIcon,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      className={[
        ALBA_CLASSES.touchTarget,
        'inline-flex items-center justify-center gap-2 rounded-[var(--alba-radius-md)] font-semibold leading-tight',
        'transition-all duration-150 active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {leftIcon ? <span className="shrink-0 inline-flex items-center">{leftIcon}</span> : null}
      {children ? <span className="min-w-0 truncate">{children}</span> : null}
      {rightIcon ? <span className="shrink-0 inline-flex items-center">{rightIcon}</span> : null}
    </button>
  );
};
