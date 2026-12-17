import React, { useEffect, useState } from 'react';
import { Check, Crown, QrCode, ShieldCheck, Sparkles } from 'lucide-react';
import { MembershipTier } from '../types';
import { Button } from './ui';

export interface EliteMemberPassCardProps {
  uid: string;
  displayName: string;
  userEmail: string;
  tier: MembershipTier;
  isVerified: boolean;
  proPrice: string;
  proStatus?: string;
  proReference?: string;
  proExpired: boolean;
  proExpirationLabel?: string | null;
  proDaysRemaining?: number | null;
  onOpenMembership: (tab: 'qr' | 'pro') => void;
}

/**
 * Pase oscuro de membresía Alba Fitness inspirado en el concepto Miembro Elite del Gym:
 * - Superficie obsidiana #11141B con tipografía Elite/Pro en naranja #F04E23
 * - Código QR real enmarcado en blanco para miembros verificados
 * - Botones táctiles de 48px para activar QR Elite o Pro en cuentas Promedio
 */
export const EliteMemberPassCard: React.FC<EliteMemberPassCardProps> = ({
  uid,
  displayName,
  userEmail,
  tier,
  isVerified,
  proPrice,
  proStatus,
  proReference,
  proExpired,
  proExpirationLabel,
  proDaysRemaining,
  onOpenMembership,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const shortMemberId = (uid || 'ALBA00').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase() || 'ALBA00';

  useEffect(() => {
    let active = true;
    const payload = `ALBA-FITNESS:${tier.toUpperCase()}:${shortMemberId}`;
    import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(payload, {
          width: 144,
          margin: 1,
          color: { dark: '#0F1115', light: '#FFFFFF' },
        })
      )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // Fallback icon displayed if canvas/QR unavailable in test DOM
      });
    return () => {
      active = false;
    };
  }, [tier, shortMemberId]);

  const tierHeading =
    tier === 'elite'
      ? 'Elite'
      : tier === 'pro'
      ? 'Pro'
      : 'Alba Pass';

  return (
    <section
      data-testid="elite-member-pass-card"
      className="relative overflow-hidden rounded-[var(--alba-radius-lg)] bg-[#11141B] text-[#F5F7FA] border border-white/10 shadow-[0_20px_44px_-24px_rgba(0,0,0,0.72)] p-5 sm:p-6"
    >
      {/* Subtle architectural warm ember glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-[#F04E23]/15 blur-3xl"
      />

      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
        {/* Left Identity & Status */}
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display italic text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F04E23] leading-none">
              {tierHeading}
            </span>
            <span className="text-xs font-semibold text-zinc-400 inline-flex items-center gap-1">
              {tier === 'elite' ? (
                <Crown className="w-3.5 h-3.5 text-[#F04E23]" />
              ) : tier === 'pro' ? (
                <Sparkles className="w-3.5 h-3.5 text-[#F04E23]" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" />
              )}
              <span>
                {isVerified ? 'Membresía y acceso verificado' : 'Membresía y acceso Alba Fitness'}
              </span>
            </span>
          </div>

          <h2 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
            {tier === 'elite'
              ? 'Miembro Elite · Verificado'
              : tier === 'pro'
              ? `Miembro Pro · Verificado ($${proPrice}/mes)`
              : 'Plan Promedio'}
          </h2>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-300">
            <span className="font-semibold text-white">{displayName}</span>
            <span className="font-mono-num text-zinc-400">ID: {shortMemberId}</span>
            {isVerified && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#14B88A]">
                <span>Validado</span>
                <Check className="w-3.5 h-3.5 stroke-[2.75]" />
              </span>
            )}
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
            {userEmail} ·{' '}
            {tier === 'elite'
              ? 'Acceso completo, insignia verificada, reportes PDF y experiencia sin anuncios.'
              : tier === 'pro'
              ? `Insignia Pro verificada activa${
                  proExpirationLabel ? ` · Vence ${proExpirationLabel}` : ''
                }${
                  proDaysRemaining !== null && proDaysRemaining !== undefined && proDaysRemaining <= 5
                    ? ` (${Math.max(0, proDaysRemaining)}d)`
                    : ''
                }`
              : proStatus === 'pending'
              ? `Solicitud Pro pendiente (Ref: ${proReference || '—'})`
              : proExpired
              ? 'Membresía Pro vencida · Volviste a Promedio'
              : `Activa Pro ($${proPrice}/mes) o escanea el QR Elite en recepción para verificar tu cuenta.`}
          </p>

          {tier === 'promedio' && (
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                leftIcon={<QrCode className="w-4 h-4 text-[#F04E23]" />}
                onClick={() => onOpenMembership('qr')}
                className="!bg-white/10 !border-white/15 !text-white hover:!bg-white/15"
              >
                QR Elite
              </Button>
              <Button
                variant="primary"
                leftIcon={<Sparkles className="w-4 h-4" />}
                onClick={() => onOpenMembership('pro')}
              >
                Ser Pro ${proPrice}/mes
              </Button>
            </div>
          )}
        </div>

        {/* Right Crisp White-Framed QR Pass Badge */}
        <button
          type="button"
          onClick={() => onOpenMembership(tier === 'pro' ? 'pro' : 'qr')}
          aria-label="Abrir pase QR de membresía Alba Fitness"
          className="self-start md:self-center shrink-0 group flex flex-col items-center gap-1.5 rounded-2xl bg-white/[0.06] border border-white/12 p-3 hover:border-[#F04E23]/55 transition-colors"
        >
          <div className="w-24 h-24 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-inner">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Código QR de pase ${tierHeading}`}
                width={84}
                height={84}
                className="w-full h-full object-contain rounded-md"
              />
            ) : (
              <QrCode className="w-12 h-12 text-[#0F1115]" />
            )}
          </div>
          <span className="font-mono-num text-xs font-semibold text-zinc-300 group-hover:text-[#F04E23] transition-colors">
            {isVerified ? 'Ver pase' : 'Canjear QR'}
          </span>
        </button>
      </div>
    </section>
  );
};
