import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  ExternalLink,
  Gift,
  Sparkles,
  X,
} from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { sanitizeHttpsUrl } from '../services/gymService';
import { reportMonetizationAdEvent } from '../services/platformEvolutionService';
import { MembershipTier, MonetizationSettings, SCHEMA_BOUNDS } from '../types';
import { resolveEffectiveMonetization } from '../utils/creatorEngine';
import { Button, Card } from './ui';

interface InterstitialAdModalProps {
  isOpen: boolean;
  mode: 'ad' | 'pro_promo';
  settings: MonetizationSettings;
  viewerTier?: MembershipTier;
  onClose: () => void;
  onOpenProUpgrade: () => void;
  onClaimReward24h: () => Promise<void>;
}

export const InterstitialAdModal: React.FC<InterstitialAdModalProps> = ({
  isOpen,
  mode,
  settings,
  viewerTier = 'promedio',
  onClose,
  onOpenProUpgrade,
  onClaimReward24h,
}) => {
  const resolved = resolveEffectiveMonetization(settings);
  const initialSkip = resolved.interstitialSkipSeconds || SCHEMA_BOUNDS.DEFAULT_INTERSTITIAL_SKIP_SEC;

  const [secondsLeft, setSecondsLeft] = useState(initialSkip);
  const [rewardCountdown, setRewardCountdown] = useState<number | null>(null);
  const [rewardBusy, setRewardBusy] = useState(false);
  const [rewardMsg, setRewardMsg] = useState('');
  const reportedOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      reportedOpenRef.current = false;
      setRewardCountdown(null);
      setRewardBusy(false);
      setRewardMsg('');
      return;
    }
    setSecondsLeft(initialSkip);
    if (!reportedOpenRef.current && viewerTier === 'promedio') {
      reportedOpenRef.current = true;
      void reportMonetizationAdEvent({
        adSlot: 'platform_ad',
        eventType: 'ad_impression',
        sessionId: `interstitial_${mode}_${Math.floor(Date.now() / 60_000)}`,
        surface: 'interstitial_modal',
      });
    }
  }, [isOpen, initialSkip, mode, viewerTier]);

  useEffect(() => {
    if (!isOpen || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, secondsLeft]);

  useEffect(() => {
    if (!isOpen || rewardCountdown === null) return;
    if (rewardCountdown === 0) {
      setRewardCountdown(null);
      setRewardBusy(true);
      void onClaimReward24h()
        .then(() => {
          setRewardMsg('¡Listo! Desbloqueaste 24 horas sin banners ni anuncios.');
          window.setTimeout(() => onClose(), 900);
        })
        .catch(() => {
          setRewardMsg('No pudimos activar el pase temporal. Intenta de nuevo.');
        })
        .finally(() => {
          setRewardBusy(false);
        });
      return;
    }
    const id = window.setInterval(() => {
      setRewardCountdown((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, rewardCountdown, onClaimReward24h, onClose]);

  if (!isOpen) return null;

  const safeTargetUrl = sanitizeHttpsUrl(settings.adTargetUrl);
  const proPrice = resolved.proPriceUsd.toFixed(2);
  const canSkip = secondsLeft <= 0 && rewardCountdown === null && !rewardBusy;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="interstitial-ad-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 md:backdrop-blur-sm p-4"
    >
      <Card padding="lg" className="w-full max-w-md shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
            {mode === 'pro_promo' ? (
              <>
                <Crown className="w-3.5 h-3.5 text-[#F04E23]" />
                Alba Fitness Pro
              </>
            ) : (
              'Espacio patrocinado · Alba Network'
            )}
          </span>

          {canSkip ? (
            <Button
              variant="secondary"
              onClick={onClose}
              aria-label="Saltar anuncio"
              rightIcon={<X className="w-4 h-4" />}
            >
              Saltar
            </Button>
          ) : (
            <span className={`min-h-[40px] px-3 rounded-xl bg-[var(--alba-surface-subtle)] text-xs font-mono-num font-semibold ${ALBA_CLASSES.textSecondary} inline-flex items-center gap-1.5`}>
              <Clock className="w-3.5 h-3.5 text-[#F04E23]" />
              {rewardCountdown !== null ? `Recompensa ${rewardCountdown}s` : `Saltar en ${secondsLeft}s`}
            </span>
          )}
        </div>

        {mode === 'pro_promo' ? (
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[#F04E23]/12 text-[#F04E23] flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3
              id="interstitial-ad-title"
              className={`font-display text-lg font-extrabold ${ALBA_CLASSES.textPrimary} leading-snug`}
            >
              Entrena sin pausas y desbloquea todo tu perfil creador
            </h3>
            <p className={`text-sm ${ALBA_CLASSES.textSecondary} leading-relaxed`}>
              ¿Quieres entrenar y navegar sin interrupciones, subir tus fotos/videos y monetizar tu contenido? Pásate a Alba Fitness Pro
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <h3
              id="interstitial-ad-title"
              className={`font-display text-lg font-extrabold ${ALBA_CLASSES.textPrimary} leading-snug`}
            >
              {settings.adTitle}
            </h3>
            <p className={`text-sm ${ALBA_CLASSES.textSecondary} leading-relaxed`}>
              {settings.adDescription}
            </p>
            {safeTargetUrl && (
              <a
                href={safeTargetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F04E23] hover:underline pt-1"
              >
                {settings.adCtaText || 'Más información'}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {rewardMsg && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {rewardMsg}
          </p>
        )}

        <div className="space-y-2.5 pt-1">
          <Button
            variant="primary"
            fullWidth
            leftIcon={<Sparkles className="w-4 h-4" />}
            onClick={() => {
              onClose();
              onOpenProUpgrade();
            }}
          >
            Pasarme a Alba Fitness Pro (${proPrice}/mes)
          </Button>

          {resolved.rewardedUnlockEnabled && rewardCountdown === null && !rewardBusy && (
            <Button
              variant="secondary"
              fullWidth
              leftIcon={<Gift className="w-4 h-4 text-[#F04E23]" />}
              onClick={() => setRewardCountdown(5)}
            >
              Desbloquear 24h sin anuncios (ver 5s patrocinados)
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};
