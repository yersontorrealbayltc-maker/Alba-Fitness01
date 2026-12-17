import React, { useEffect, useRef } from 'react';
import { ExternalLink, Gift, QrCode, Sparkles } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { MembershipTier, MonetizationSettings } from '../types';
import { sanitizeHttpsUrl } from '../services/gymService';
import { reportMonetizationAdEvent } from '../services/platformEvolutionService';
import { resolveEffectiveMonetization } from '../utils/creatorEngine';
import { Button, Card } from './ui';

interface AdBannerProps {
  settings: MonetizationSettings;
  viewerTier?: MembershipTier;
  onOpenMembership: (initialTab: 'qr' | 'pro') => void;
  onClaimReward24h?: () => void;
  rewardBusy?: boolean;
}

export const AdBanner: React.FC<AdBannerProps> = React.memo(({
  settings,
  viewerTier = 'promedio',
  onOpenMembership,
  onClaimReward24h,
  rewardBusy = false,
}) => {
  const safeTargetUrl = sanitizeHttpsUrl(settings.adTargetUrl);
  const resolved = resolveEffectiveMonetization(settings);
  const priceLabel = resolved.proPriceUsd.toFixed(2);
  const reportedRef = useRef(false);

  useEffect(() => {
    if (reportedRef.current || viewerTier !== 'promedio') return;
    reportedRef.current = true;
    const sessionId = `banner_${Math.floor(Date.now() / 300_000)}`;
    void reportMonetizationAdEvent({
      adSlot: 'platform_ad',
      eventType: 'ad_impression',
      sessionId,
      surface: 'app_banner',
    });
  }, [viewerTier]);

  return (
    <Card as="section" padding="md" aria-label="Espacio patrocinado">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted}`}>
            Patrocinado · Alba Fitness Network
          </p>
          <h3 className={`mt-1 font-display text-base font-bold ${ALBA_CLASSES.textPrimary}`}>
            {settings.adTitle}
          </h3>
          <p className={`mt-1 text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
            {settings.adDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {safeTargetUrl && (
            <a
              href={safeTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[48px] px-4 py-2.5 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:bg-[var(--alba-surface-subtle)] transition-colors"
            >
              {settings.adCtaText || 'Más información'}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          {resolved.rewardedUnlockEnabled && onClaimReward24h && (
            <Button
              variant="secondary"
              disabled={rewardBusy}
              onClick={onClaimReward24h}
              leftIcon={<Gift className="w-4 h-4 text-[#F04E23]" />}
            >
              {rewardBusy ? 'Activando...' : '24h sin anuncios'}
            </Button>
          )}

          <Button
            variant="primary"
            onClick={() => onOpenMembership('pro')}
            leftIcon={<Sparkles className="w-4 h-4" />}
            className="font-mono-num"
          >
            Pro · ${priceLabel}/mes
          </Button>

          <Button
            variant="dark"
            onClick={() => onOpenMembership('qr')}
            leftIcon={<QrCode className="w-4 h-4" />}
          >
            QR Elite del gym
          </Button>
        </div>
      </div>
    </Card>
  );
});
