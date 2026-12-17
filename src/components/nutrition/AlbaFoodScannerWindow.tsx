import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Camera, Lock, X } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button } from '../ui';

export interface AlbaFoodScannerWindowProps {
  open: boolean;
  hasAccess: boolean;
  returnLabel?: string;
  onReturn: () => void;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Ventana dedicada (superpuesta e independiente) para Alba Food Scanner.
 * Gestiona foco accesible, bloqueo/restauración segura de scroll del cuerpo,
 * cierre con Escape y botón claro de retorno al punto exacto anterior.
 */
export const AlbaFoodScannerWindow: React.FC<AlbaFoodScannerWindowProps> = ({
  open,
  hasAccess,
  returnLabel = 'Nutrición',
  onReturn,
  children,
}) => {
  const windowRef = useRef<HTMLDivElement | null>(null);
  const backBtnRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const previousScrollYRef = useRef<number>(0);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousScrollYRef.current = window.scrollY;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      if (backBtnRef.current) {
        backBtnRef.current.focus();
      } else {
        windowRef.current?.focus();
      }
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onReturn();
        return;
      }

      if (event.key === 'Tab' && windowRef.current) {
        const focusables = Array.from(
          windowRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !windowRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !windowRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;

      // Restore focus & scroll cleanly when leaving the separate window
      const prevEl = previouslyFocusedRef.current;
      if (prevEl && typeof prevEl.focus === 'function' && document.contains(prevEl)) {
        try {
          prevEl.focus({ preventScroll: true });
        } catch {
          prevEl.focus();
        }
      }
      if (typeof window.scrollTo === 'function') {
        try {
          window.scrollTo({ top: previousScrollYRef.current, behavior: 'auto' });
        } catch {
          // jsdom / constrained environment fallback
        }
      }
    };
  }, [open, onReturn]);

  if (!open) return null;

  const dialogAriaLabel = hasAccess
    ? 'Alba Food Scanner — Ventana de escaneo y registro nutricional'
    : 'Alba Food Scanner — Beneficio Pro y Elite';

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dialogAriaLabel}
      data-testid="alba-food-scanner-window"
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/75 backdrop-blur-xs p-0 md:p-4 lg:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onReturn();
      }}
    >
      <div
        ref={windowRef}
        tabIndex={-1}
        className={`w-full ${
          hasAccess ? 'max-w-4xl h-[96dvh] md:h-[90dvh]' : 'max-w-md max-h-[90dvh]'
        } flex flex-col overflow-hidden rounded-t-[var(--alba-radius-xl)] md:rounded-[var(--alba-radius-xl)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-canvas)] dark:bg-[#0A0C0F] text-[var(--alba-ink)] shadow-2xl focus:outline-none`}
      >
        {/* Dedicated Window Header with Clear Return Action */}
        <header className="shrink-0 flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3 border-b border-[var(--alba-hairline)] bg-[var(--alba-surface)] dark:bg-[#13161B]">
          <button
            ref={backBtnRef}
            type="button"
            data-testid="scanner-window-back-btn"
            onClick={onReturn}
            className="min-h-[48px] px-3 sm:px-3.5 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] hover:border-[#F04E23] hover:text-[#F04E23] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Regresar a {returnLabel}</span>
          </button>

          <div className="min-w-0 flex-1 text-center px-1 hidden sm:block">
            <p className="font-display text-sm font-extrabold text-[var(--alba-ink)] inline-flex items-center justify-center gap-1.5 truncate">
              {hasAccess ? (
                <Camera className="w-4 h-4 text-[#F04E23] shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-[#F04E23] shrink-0" />
              )}
              <span>Alba Food Scanner</span>
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
              {hasAccess ? 'Escaneo IA y registro nutricional' : 'Beneficio Pro y Elite'}
            </p>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onReturn}
            aria-label="Cerrar Alba Food Scanner"
            data-testid="scanner-window-close-btn"
            className="shrink-0"
          >
            <X className="w-5 h-5" />
          </Button>
        </header>

        {/* Scrollable Dedicated Window Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-4 sm:py-5">
          {children}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(content, document.body);
  }
  return content;
};
