import React from 'react';
import { Flame, MessageCircle, MessageCircleHeart, Share2, Sparkles, Trophy, X } from 'lucide-react';
import { useLightModeSettings } from '../utils/lightModePreference';

export interface StreakCelebrationPayload {
  kind: 'chat' | 'gym';
  days: number;
  partnerName?: string;
}

interface StreakCelebrationModalProps {
  celebration: StreakCelebrationPayload | null;
  onClose: () => void;
  onShareToFeed?: (celebration: StreakCelebrationPayload) => void;
  onShareToChat?: (celebration: StreakCelebrationPayload) => void;
}

const CONFETTI_PIECES = [
  { left: '8%', top: '12%', color: 'bg-[#F04E23]', delay: '0ms', size: 'w-2.5 h-2.5' },
  { left: '18%', top: '26%', color: 'bg-amber-400', delay: '120ms', size: 'w-2 h-2' },
  { left: '28%', top: '8%', color: 'bg-emerald-400', delay: '200ms', size: 'w-3 h-1.5' },
  { left: '42%', top: '14%', color: 'bg-sky-400', delay: '80ms', size: 'w-2 h-2' },
  { left: '58%', top: '10%', color: 'bg-[#F04E23]', delay: '160ms', size: 'w-2.5 h-2.5' },
  { left: '72%', top: '20%', color: 'bg-amber-300', delay: '40ms', size: 'w-3 h-1.5' },
  { left: '84%', top: '12%', color: 'bg-fuchsia-400', delay: '220ms', size: 'w-2 h-2' },
  { left: '90%', top: '30%', color: 'bg-emerald-400', delay: '140ms', size: 'w-2.5 h-2.5' },
  { left: '14%', top: '76%', color: 'bg-sky-400', delay: '180ms', size: 'w-2 h-2' },
  { left: '82%', top: '78%', color: 'bg-amber-400', delay: '100ms', size: 'w-2.5 h-2.5' },
];

export const StreakCelebrationModal: React.FC<StreakCelebrationModalProps> = ({
  celebration,
  onClose,
  onShareToFeed,
  onShareToChat,
}) => {
  const { effectiveLightMode } = useLightModeSettings();

  if (!celebration) return null;

  const isChat = celebration.kind === 'chat';
  const badgeText = isChat ? 'Racha de amistad y chat' : 'Racha de entrenamiento';
  const headline = isChat
    ? `¡${celebration.days} días chateando con ${celebration.partnerName || 'tu compañero'}!`
    : `¡${celebration.days} días seguidos entrenando!`;
  const description = isChat
    ? `Tú y ${celebration.partnerName || 'tu amigo'} mantuvieron la conversación activa durante ${celebration.days} días consecutivos. La constancia compartida multiplica resultados.`
    : `Cumpliste ${celebration.days} días consecutivos en Alba Fitness. Sigue protegiendo tu racha para desbloquear el siguiente hito.`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Festejo de racha"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-[var(--alba-surface)] text-[var(--alba-ink)] border border-[var(--alba-hairline-strong)] shadow-2xl p-6 sm:p-8 text-center">
        {/* Confetti Layer (disabled in Modo ligero) */}
        {!effectiveLightMode && (
          <div
            data-testid="streak-confetti-layer"
            className="pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden="true"
          >
            {CONFETTI_PIECES.map((c, idx) => (
              <span
                key={idx}
                style={{ left: c.left, top: c.top, animationDelay: c.delay }}
                className={`absolute ${c.size} ${c.color} rounded-full animate-bounce opacity-85`}
              />
            ))}
            <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#F04E23]/20 blur-3xl" />
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar festejo"
          className="absolute top-4 right-4 z-10 min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] hover:bg-[var(--alba-surface-subtle)] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative z-10 space-y-4">
          <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-[#F04E23] to-amber-500 flex items-center justify-center shadow-lg shadow-[#F04E23]/30">
            {isChat ? (
              <MessageCircleHeart className="w-10 h-10 text-white" />
            ) : (
              <Trophy className="w-10 h-10 text-white" />
            )}
          </div>

          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Sparkles className="w-3.5 h-3.5" />
            {badgeText}
          </p>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-2xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]">
            <Flame className="w-5 h-5 text-[#F04E23]" />
            <span className="font-display text-3xl font-extrabold font-mono-num text-[var(--alba-ink)]">
              {celebration.days}
            </span>
            <span className="text-xs font-semibold text-[var(--alba-ink-secondary)] uppercase tracking-wider">
              Días
            </span>
          </div>

          <h2 className="font-display text-2xl font-extrabold leading-tight text-[var(--alba-ink)]">
            {headline}
          </h2>

          <p className="text-xs sm:text-sm text-[var(--alba-ink-secondary)] leading-relaxed">
            {description}
          </p>

          <div className="pt-2 flex flex-col sm:flex-row flex-wrap items-stretch gap-2.5">
            {onShareToFeed && (
              <button
                type="button"
                onClick={() => {
                  onShareToFeed(celebration);
                  onClose();
                }}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#D94017]"
              >
                <Share2 className="w-4 h-4" />
                Publicar en muro
              </button>
            )}
            {onShareToChat && (
              <button
                type="button"
                onClick={() => {
                  onShareToChat(celebration);
                  onClose();
                }}
                className="flex-1 min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:border-[#F04E23]/50 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Enviar al chat
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] text-xs sm:text-sm font-semibold hover:border-[#F04E23]/50 transition-colors"
            >
              ¡Seguir así!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
