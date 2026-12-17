import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';

export interface StreakRevealButtonProps {
  streak: number;
  bestStreak: number;
  visitsThisMonth: number;
  totalMinutes: number;
  loggedToday: boolean;
  /** Milliseconds before automatically sliding closed (defaults to 5000ms) */
  autoHideMs?: number;
}

export const StreakRevealButton: React.FC<StreakRevealButtonProps> = ({
  streak,
  bestStreak,
  visitsThisMonth,
  totalMinutes,
  loggedToday,
  autoHideMs = 5000,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [cycleId, setCycleId] = useState(0);
  const [burstId, setBurstId] = useState(0);
  const [isIgniting, setIsIgniting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAutoHideTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearBurstTimer = useCallback(() => {
    if (burstTimerRef.current !== null) {
      clearTimeout(burstTimerRef.current);
      burstTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearAutoHideTimer();
      clearBurstTimer();
    };
  }, [clearAutoHideTimer, clearBurstTimer]);

  const triggerFireBurst = useCallback(() => {
    clearBurstTimer();
    setBurstId((prev) => prev + 1);
    setIsIgniting(true);
    burstTimerRef.current = setTimeout(() => {
      setIsIgniting(false);
      burstTimerRef.current = null;
    }, 720);
  }, [clearBurstTimer]);

  const handleToggle = () => {
    triggerFireBurst();
    clearAutoHideTimer();
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setCycleId((prev) => prev + 1);
    setIsOpen(true);
    timerRef.current = setTimeout(() => {
      setIsOpen(false);
      timerRef.current = null;
    }, autoHideMs);
  };

  const statusCopy = loggedToday
    ? 'Asistencia confirmada hoy. Sigue protegiendo tu constancia.'
    : streak > 0
    ? 'Registra tu sesión de hoy para mantener tu racha activa.'
    : 'Completa tu primera sesión para iniciar una nueva racha.';

  return (
    <section
      aria-label="Racha actual"
      data-testid="streak-reveal-widget"
      data-streak-open={isOpen ? 'true' : 'false'}
      className="relative flex flex-col items-start"
    >
      <div
        className={`relative overflow-visible rounded-[var(--alba-radius-lg)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen
            ? 'w-full surface-panel border-[var(--alba-hairline-strong)] p-4 sm:p-5'
            : 'w-12 h-12 surface-panel border-[#F04E23]/30 p-0 hover:border-[#F04E23]/60'
        }`}
      >
        <div className={`flex ${isOpen ? 'items-start gap-3.5 sm:gap-4' : 'items-center justify-center'}`}>
          {/* Interactive Flame Icon Trigger */}
          <button
            type="button"
            onClick={handleToggle}
            aria-expanded={isOpen}
            aria-controls="alba-streak-drawer-panel"
            aria-label={isOpen ? 'Ocultar datos de la racha' : 'Mostrar datos de la racha'}
            data-testid="streak-icon-trigger"
            className={`relative overflow-visible shrink-0 min-w-[48px] min-h-[48px] w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
              isOpen
                ? 'bg-[#F04E23] text-white shadow-sm translate-x-0.5'
                : streak > 0
                ? 'bg-[#F04E23]/12 text-[#F04E23] hover:bg-[#F04E23]/20'
                : 'bg-[var(--alba-surface-subtle)] text-[#F04E23] hover:bg-[#F04E23]/12'
            }`}
          >
            {isIgniting && (
              <span
                key={`fire-${burstId}`}
                aria-hidden="true"
                data-testid="streak-fire-burst"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <span className="absolute inset-0 rounded-2xl border-2 border-[#FB923C] alba-fire-ring" />
                <span className="absolute top-1.5 left-3 w-1.5 h-1.5 rounded-full bg-[#FBBF24] shadow-[0_0_6px_#F97316] alba-fire-ember-left" />
                <span className="absolute top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#F97316] shadow-[0_0_8px_#F04E23] alba-fire-ember-center" />
                <span className="absolute top-1.5 right-3 w-1.5 h-1.5 rounded-full bg-[#FDBA74] shadow-[0_0_6px_#F04E23] alba-fire-ember-right" />
              </span>
            )}
            <Flame
              key={`flame-${burstId}`}
              className={`relative z-10 w-6 h-6 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isIgniting
                  ? 'fill-current alba-fire-ignite'
                  : isOpen
                  ? 'fill-current scale-110'
                  : streak > 0
                  ? 'fill-current scale-100'
                  : 'scale-95'
              }`}
            />
            {!isOpen && streak > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#F04E23] ring-2 ring-[var(--alba-surface)]"
              />
            )}
          </button>

          {/* Sliding Streak Details Panel */}
          <div
            id="alba-streak-drawer-panel"
            aria-hidden={!isOpen}
            data-testid="streak-details-panel"
            className={`min-w-0 flex-1 grid transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen
                ? 'grid-rows-[1fr] opacity-100 translate-x-0'
                : 'grid-rows-[0fr] opacity-0 -translate-x-6 pointer-events-none max-w-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                      Racha actual
                    </p>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-display font-mono-num text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-[#F04E23]">
                        {streak}
                      </span>
                      <span className="font-display text-lg sm:text-xl font-bold text-[#F04E23]">
                        {streak === 1 ? 'día' : 'días'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--alba-surface-subtle)] ${ALBA_CLASSES.textPrimary} whitespace-nowrap`}
                  >
                    Récord: {bestStreak} d
                  </span>
                </div>

                <p className={`text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                  {statusCopy}
                </p>

                <div className="pt-2.5 border-t border-[var(--alba-hairline)] grid grid-cols-2 divide-x divide-[var(--alba-hairline)]">
                  <div className="pr-3 min-w-0">
                    <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Visitas este Mes</p>
                    <p className={`mt-0.5 font-display font-mono-num text-lg sm:text-xl font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                      {visitsThisMonth}
                    </p>
                  </div>
                  <div className="pl-3 min-w-0">
                    <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Tiempo Total</p>
                    <p className={`mt-0.5 font-display font-mono-num text-lg sm:text-xl font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                      {totalMinutes.toLocaleString()} min
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 5-second auto-collapse visual countdown hairline */}
        {isOpen && (
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-[3px] rounded-b-[var(--alba-radius-lg)] bg-[#F04E23]/15 overflow-hidden"
          >
            <div
              key={cycleId}
              className="h-full w-full bg-[#F04E23] origin-left alba-streak-countdown"
            />
          </div>
        )}
      </div>
    </section>
  );
};

export default StreakRevealButton;
