import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  testId?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  testId = 'alba-bottom-sheet',
}) => {
  const reducedMotion = useReducedMotionPreference();
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        previousFocusRef.current = active;
      }

      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      // Move focus into the dialog for keyboard & screen-reader users
      if (closeButtonRef.current) {
        closeButtonRef.current.focus();
      } else if (sheetRef.current) {
        sheetRef.current.focus();
      }

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = prevOverflow;
        document.removeEventListener('keydown', handleKeyDown);
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    }
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        if (prev && prev.isConnected) {
          prev.focus();
        }
      }
    };
  }, []);

  if (!open) return null;

  return (
    <div
      data-testid={testId}
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs sm:p-4 ${
        reducedMotion ? '' : 'alba-backdrop-enter'
      }`}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={[
          'w-full max-w-4xl max-h-[90dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden',
          'rounded-t-3xl sm:rounded-3xl',
          'bg-[var(--alba-canvas)] text-[var(--alba-ink)]',
          'border-t sm:border border-[var(--alba-hairline-strong)] shadow-2xl',
          reducedMotion
            ? ''
            : 'transition-transform duration-200 ease-out animate-[albaSheetSlideUp_220ms_cubic-bezier(0.16,1,0.3,1)]',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {/* Drag handle affordance on mobile */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden" aria-hidden="true">
          <span className="w-10 h-1.5 rounded-full bg-[var(--alba-hairline-strong)]" />
        </div>

        {/* Sticky Sheet Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[var(--alba-hairline)] bg-[var(--alba-surface)]">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="font-display text-base sm:text-lg font-extrabold text-[var(--alba-ink)] truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--alba-ink-muted)] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de detalle"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] hover:border-[var(--alba-accent)]/60 flex items-center justify-center shrink-0 transition-colors alba-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--alba-accent)]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {children}
        </div>
      </div>
    </div>
  );
};
