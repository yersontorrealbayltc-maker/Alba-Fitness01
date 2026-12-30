import React, { useEffect, useId, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
  ImageUp,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  cancelOwnProOrEliteMembership,
  createStripeProCheckoutSession,
  getEffectiveTier,
  getProDaysRemaining,
  getProExpirationLabel,
  isMfaRequiredError,
  isProMembershipExpired,
  redeemEliteQrPass,
  requestProSubscription,
  sanitizeHttpsUrl,
} from '../services/gymService';
import { redeemCoachInvite } from '../services/platformEvolutionService';
import {
  MonetizationSettings,
  SCHEMA_BOUNDS,
  UserProfile,
  UserSecurityMfa,
} from '../types';
import { resolveEffectiveMonetization } from '../utils/creatorEngine';
import { MfaChallengeModal } from './MfaChallengeModal';

interface MembershipModalProps {
  isOpen: boolean;
  initialTab: 'qr' | 'pro';
  profile: UserProfile;
  settings: MonetizationSettings;
  mfaConfig?: UserSecurityMfa;
  checkoutNotice?: 'success' | 'cancel' | null;
  onClearCheckoutNotice?: () => void;
  onClose: () => void;
}

const ALLOWED_QR_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_QR_IMAGE_BYTES = 5 * 1024 * 1024;

export const MembershipModal: React.FC<MembershipModalProps> = ({
  isOpen,
  initialTab,
  profile,
  settings,
  mfaConfig,
  checkoutNotice = null,
  onClearCheckoutNotice,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'qr' | 'pro'>(initialTab);
  const [manualCode, setManualCode] = useState('');
  const [qrBotTrap, setQrBotTrap] = useState('');
  const [proBotTrap, setProBotTrap] = useState('');
  const [scanningCamera, setScanningCamera] = useState(false);
  const [qrStatus, setQrStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submittingQr, setSubmittingQr] = useState(false);
  const [qrFailCount, setQrFailCount] = useState(0);
  const [qrCooldownUntil, setQrCooldownUntil] = useState(0);
  const [qrCooldownSec, setQrCooldownSec] = useState(0);

  const [proReference, setProReference] = useState(profile.proReference || '');
  const [proMsg, setProMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submittingPro, setSubmittingPro] = useState(false);
  const [startingStripeCheckout, setStartingStripeCheckout] = useState(false);
  const [confirmDowngrade, setConfirmDowngrade] = useState(false);
  const [downgrading, setDowngrading] = useState(false);
  const [downgradeError, setDowngradeError] = useState('');
  const [coachCodeOpen, setCoachCodeOpen] = useState(false);
  const [coachInviteCode, setCoachInviteCode] = useState('');
  const [redeemingCoach, setRedeemingCoach] = useState(false);
  const [coachInviteMsg, setCoachInviteMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingMfaAction, setPendingMfaAction] = useState<(() => Promise<void>) | null>(null);
  const lastProSubmitAtRef = useRef(0);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isQrActiveRef = useRef(false);
  const redeemInFlightRef = useRef(false);
  const rawId = useId();
  const readerDomId = `alba-qr-reader-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  const isOnline = useOnlineStatus();
  const tier = getEffectiveTier(profile);
  const proExpired = profile.proStatus === 'expired' || isProMembershipExpired(profile);
  const proDaysRemaining = getProDaysRemaining(profile);
  const proExpirationLabel = getProExpirationLabel(profile);
  const resolvedMonetization = resolveEffectiveMonetization(settings);
  const rawPriceNum = resolvedMonetization.proPriceUsd;
  const priceUsd = rawPriceNum.toFixed(2);
  const elitePriceUsd = resolvedMonetization.eliteMonthlyPriceUsd.toFixed(2);
  const safeCheckoutUrl = sanitizeHttpsUrl(settings.proCheckoutUrl);
  const hasEnrolledMfa = Boolean(
    mfaConfig &&
      (mfaConfig.totpEnabled ||
        mfaConfig.biometricEnabled ||
        (mfaConfig.recoveryCodesRemaining ?? 0) > 0)
  );

  useEffect(() => {
    if (isOpen) {
      setActiveTab(tier === 'elite' ? 'qr' : checkoutNotice ? 'pro' : initialTab);
      setQrStatus(null);
      setProMsg(null);
      setConfirmDowngrade(false);
      setDowngradeError('');
      setCoachInviteMsg(null);
      setPendingMfaAction(null);
      setProReference(proExpired ? '' : profile.proReference || '');
    }
  }, [isOpen, initialTab, tier, profile.proReference, proExpired, checkoutNotice]);

  const stopCameraScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setScanningCamera(false);
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Ignore stop errors
      }
      try {
        instance.clear();
      } catch {
        // Ignore clear errors
      }
    }
  };

  useEffect(() => {
    isQrActiveRef.current = isOpen && activeTab === 'qr';
    if (!isOpen || activeTab !== 'qr') {
      void stopCameraScanner();
    }
    return () => {
      isQrActiveRef.current = false;
      void stopCameraScanner();
    };
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (qrCooldownUntil <= Date.now()) {
      setQrCooldownSec(0);
      return;
    }
    const tick = () => {
      setQrCooldownSec(Math.max(0, Math.ceil((qrCooldownUntil - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [qrCooldownUntil]);

  if (!isOpen) return null;

  const handleRedeemCode = async (rawCode: string) => {
    if (redeemInFlightRef.current) return;
    if (qrBotTrap.trim()) return;
    if (!isOnline) {
      setQrStatus({
        type: 'err',
        text: 'Estás sin conexión. Conéctate a internet para validar tu código QR Elite.',
      });
      return;
    }

    const now = Date.now();
    if (qrCooldownUntil > now) {
      const wait = Math.ceil((qrCooldownUntil - now) / 1000);
      setQrStatus({
        type: 'err',
        text: `Demasiados códigos incorrectos. Espera ${wait}s antes de intentar nuevamente.`,
      });
      return;
    }

    redeemInFlightRef.current = true;
    setSubmittingQr(true);
    setQrStatus(null);
    try {
      const code = await redeemEliteQrPass(profile.uid, rawCode);
      await stopCameraScanner();
      setManualCode('');
      setQrFailCount(0);
      setQrStatus({
        type: 'ok',
        text: `Verificación completada (${code}). Ahora eres Miembro Elite sin anuncios.`,
      });
    } catch (err) {
      if (isMfaRequiredError(err) && hasEnrolledMfa) {
        setPendingMfaAction(() => async () => {
          await handleRedeemCode(rawCode);
        });
        setQrStatus({
          type: 'err',
          text: 'Confirma tu verificación en dos pasos (2FA) para canjear el pase Elite.',
        });
        return;
      }
      const nextFails = qrFailCount + 1;
      setQrFailCount(nextFails);
      if (nextFails >= 5) {
        setQrCooldownUntil(Date.now() + 45_000);
      } else if (nextFails >= 3) {
        setQrCooldownUntil(Date.now() + 15_000);
      }
      setQrStatus({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo validar el código QR.',
      });
    } finally {
      redeemInFlightRef.current = false;
      setSubmittingQr(false);
    }
  };

  const handleStartCamera = async () => {
    setQrStatus(null);
    await stopCameraScanner();
    try {
      const { Html5Qrcode: Html5QrcodeCtor } = await import('html5-qrcode');
      const scanner = new Html5QrcodeCtor(readerDomId);
      scannerRef.current = scanner;
      setScanningCamera(true);

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (redeemInFlightRef.current) return;
          void handleRedeemCode(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );

      if (!isQrActiveRef.current) {
        await stopCameraScanner();
      }
    } catch {
      setScanningCamera(false);
      scannerRef.current = null;
      if (isQrActiveRef.current) {
        setQrStatus({
          type: 'err',
          text: 'No se pudo acceder a la cámara. Puedes subir una foto del QR o escribir el código manual.',
        });
      }
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_QR_IMAGE_MIMES.has(file.type)) {
      setQrStatus({
        type: 'err',
        text: 'Formato no permitido. Sube únicamente una imagen PNG, JPG o WebP del código QR.',
      });
      return;
    }

    if (file.size <= 0 || file.size > MAX_QR_IMAGE_BYTES) {
      setQrStatus({
        type: 'err',
        text: 'La imagen supera el límite permitido de 5 MB.',
      });
      return;
    }

    setQrStatus(null);
    setSubmittingQr(true);
    let fileScanner: Html5Qrcode | null = null;
    try {
      await stopCameraScanner();
      const { Html5Qrcode: Html5QrcodeCtor } = await import('html5-qrcode');
      fileScanner = new Html5QrcodeCtor(readerDomId);
      const decoded = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {
        // Ignore clear error before redeeming
      }
      fileScanner = null;
      await handleRedeemCode(decoded);
    } catch {
      setQrStatus({
        type: 'err',
        text: 'No detectamos un código QR válido en esa imagen.',
      });
    } finally {
      if (fileScanner) {
        try {
          fileScanner.clear();
        } catch {
          // Ignore clear errors
        }
      }
      if (!redeemInFlightRef.current) {
        setSubmittingQr(false);
      }
    }
  };

  const executeStripeCheckout = async () => {
    if (startingStripeCheckout) return;
    if (!isOnline) {
      setProMsg({
        type: 'err',
        text: 'Estás sin conexión. Conéctate a internet para iniciar el pago seguro en Stripe.',
      });
      return;
    }
    setStartingStripeCheckout(true);
    setProMsg(null);
    try {
      const { url } = await createStripeProCheckoutSession();
      window.location.assign(url);
    } catch (err) {
      if (isMfaRequiredError(err) && hasEnrolledMfa) {
        setPendingMfaAction(() => async () => {
          await executeStripeCheckout();
        });
        setProMsg({
          type: 'err',
          text: 'Confirma tu verificación en dos pasos (2FA) para continuar hacia Stripe Checkout.',
        });
        return;
      }
      const rawMsg = err instanceof Error ? err.message : '';
      const cleanMsg =
        rawMsg && rawMsg.length <= 220
          ? rawMsg
          : 'No pudimos iniciar Stripe Checkout en este momento. Intenta más tarde o envía tu comprobante manual.';
      setProMsg({
        type: 'err',
        text: cleanMsg,
      });
    } finally {
      setStartingStripeCheckout(false);
    }
  };

  const submitProReferenceRequest = async () => {
    if (submittingPro) return;
    setSubmittingPro(true);
    setProMsg(null);
    try {
      await requestProSubscription(profile.uid, proReference, rawPriceNum);
      setProMsg({
        type: 'ok',
        text: `Comprobante enviado. El propietario verificará tu pago de $${priceUsd}/mes para activar Pro.`,
      });
    } catch (err) {
      if (isMfaRequiredError(err) && hasEnrolledMfa) {
        setPendingMfaAction(() => async () => {
          await submitProReferenceRequest();
        });
        setProMsg({
          type: 'err',
          text: 'Confirma tu verificación en dos pasos (2FA) para enviar tu comprobante Pro.',
        });
        return;
      }
      setProMsg({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No pudimos enviar tu solicitud Pro.',
      });
    } finally {
      setSubmittingPro(false);
    }
  };

  const handleProSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (proBotTrap.trim()) return;
    if (!isOnline) {
      setProMsg({
        type: 'err',
        text: 'Estás sin conexión. Conéctate a internet para enviar tu comprobante Pro.',
      });
      return;
    }
    const now = Date.now();
    if (now - lastProSubmitAtRef.current < 3000) {
      setProMsg({
        type: 'err',
        text: 'Espera unos segundos antes de reenviar tu comprobante.',
      });
      return;
    }
    lastProSubmitAtRef.current = now;
    await submitProReferenceRequest();
  };

  const executeCancelMembership = async (fromElite: boolean) => {
    if (downgrading) return;
    setDowngrading(true);
    setDowngradeError('');
    if (!fromElite) setProMsg(null);
    try {
      await cancelOwnProOrEliteMembership(profile.uid);
      setConfirmDowngrade(false);
      if (fromElite) {
        onClose();
      } else {
        setProMsg({ type: 'ok', text: 'Suscripción cancelada. Tu historial permanece intacto.' });
      }
    } catch (err) {
      if (isMfaRequiredError(err) && hasEnrolledMfa) {
        setPendingMfaAction(() => async () => {
          await executeCancelMembership(fromElite);
        });
        const msg = 'Confirma tu verificación en dos pasos (2FA) para cancelar la membresía.';
        if (fromElite) setDowngradeError(msg);
        else setProMsg({ type: 'err', text: msg });
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'No pudimos cambiar a plan Promedio. Verifica tu conexión.';
      if (fromElite) setDowngradeError(msg);
      else setProMsg({ type: 'err', text: msg });
    } finally {
      setDowngrading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 md:backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="membership-modal-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-5 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 md:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#F04E23]">
              Membresías Alba Fitness
            </p>
            <h3
              id="membership-modal-title"
              className="mt-0.5 font-display text-xl font-bold text-[var(--alba-ink)]"
            >
              {tier === 'elite'
                ? 'Tu pase Miembro Elite está activo'
                : tier === 'pro'
                ? 'Tu membresía Pro está activa'
                : 'Elimina los anuncios y desbloquea tu nivel'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCameraScanner();
              onClose();
            }}
            aria-label="Cerrar ventana de membresía"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {tier !== 'elite' && (
          <div className="mt-4 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--alba-surface-subtle)]">
            <button
              type="button"
              onClick={() => setActiveTab('qr')}
              className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'qr'
                  ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <QrCode className="w-4 h-4 text-[#F04E23]" />
              Soy del gym (QR Elite)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pro')}
              className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'pro'
                  ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Sparkles className="w-4 h-4 text-[#F04E23]" />
              Externo · Pro ${priceUsd}
            </button>
          </div>
        )}

        {tier === 'elite' ? (
          <div className="mt-5 pt-4 border-t border-[var(--alba-hairline)] space-y-3">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-display font-bold text-base">
              <Crown className="w-5 h-5" />
              Miembro Elite · Sede Alba Fitness (${elitePriceUsd}/mes presencial)
            </div>
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              Tu acceso al gimnasio fue validado con un QR único de sede. Tienes acceso sin anuncios, publicación de fotos/videos y funciones completas del gimnasio.
            </p>
            {profile.elitePassCode && (
              <p className="font-mono-num text-xs text-emerald-600 dark:text-emerald-400">
                Pase vinculado: {profile.elitePassCode}
              </p>
            )}
            <div className="pt-2 border-t border-[var(--alba-hairline)]">
              {confirmDowngrade ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 p-3">
                  <p className="text-xs text-amber-800 dark:text-amber-200 flex-1">
                    Tu cuenta pasará a Promedio (gratuita) sin perder tu historial de entrenamientos ni seguidores.
                  </p>
                  <button
                    type="button"
                    disabled={downgrading}
                    onClick={() => void executeCancelMembership(true)}
                    className="min-h-[48px] px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold"
                  >
                    {downgrading ? 'Procesando...' : 'Confirmar cambio'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDowngrade(false);
                      setDowngradeError('');
                    }}
                    className="min-h-[48px] px-3 text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDowngrade(true);
                    setDowngradeError('');
                  }}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline"
                >
                  Cambiar a plan Promedio (conservar historial)
                </button>
              )}
              {downgradeError && (
                <p role="alert" className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  {downgradeError}
                </p>
              )}
            </div>
          </div>
        ) : activeTab === 'qr' ? (
          <div className="mt-5 space-y-4">
            <div className="py-2 border-b border-[var(--alba-hairline)]">
              <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Membresía presencial Alba Fitness (${elitePriceUsd}/mes en recepción)
              </p>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Escanea el QR de un solo uso entregado en recepción tras inscribirte en el gimnasio para activar Miembro Elite al instante y sin anuncios.
              </p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-[var(--alba-hairline)] bg-zinc-950">
              <div id={readerDomId} className="w-full min-h-[12px]" />
              {!scanningCamera && (
                <div className="p-5 text-center space-y-3 bg-[var(--alba-surface-subtle)]">
                  <QrCode className="w-10 h-10 mx-auto text-[#F04E23]" />
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      disabled={submittingQr}
                      onClick={handleStartCamera}
                      className="min-h-[48px] px-4 py-2 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017]"
                    >
                      <Camera className="w-4 h-4" />
                      Abrir cámara QR
                    </button>
                    <button
                      type="button"
                      disabled={submittingQr}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[48px] px-4 py-2 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ImageUp className="w-4 h-4" />
                      Subir foto del QR
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleScanImageFile}
                    className="hidden"
                  />
                </div>
              )}
              {scanningCamera && (
                <div className="p-2.5 flex justify-center bg-zinc-900">
                  <button
                    type="button"
                    onClick={() => void stopCameraScanner()}
                    className="min-h-[44px] px-4 rounded-xl bg-zinc-800 text-white text-xs font-semibold hover:bg-zinc-700"
                  >
                    Detener cámara
                  </button>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRedeemCode(manualCode);
              }}
              className="space-y-2"
            >
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={qrBotTrap}
                onChange={(e) => setQrBotTrap(e.target.value)}
                className="sr-only"
              />
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                O ingresa el código del QR manualmente
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={SCHEMA_BOUNDS.MAX_PASS_CODE}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                  placeholder="Ej. ALBA-XXXX-XXXX-XXXX"
                  className="flex-1 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num uppercase"
                />
                <button
                  type="submit"
                  disabled={submittingQr || qrCooldownSec > 0 || manualCode.trim().length < 6}
                  className="min-h-[44px] px-4 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold disabled:opacity-50"
                >
                  {submittingQr
                    ? 'Validando...'
                    : qrCooldownSec > 0
                    ? `Espera ${qrCooldownSec}s`
                    : 'Validar'}
                </button>
              </div>
            </form>

            {qrStatus && (
              <p
                role={qrStatus.type === 'err' ? 'alert' : 'status'}
                className={`text-xs font-semibold ${
                  qrStatus.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {qrStatus.text}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="py-3 border-y border-[var(--alba-hairline)] space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-lg font-bold text-[var(--alba-ink)]">
                  Membresía Pro
                </span>
                <span className="font-mono-num text-xl font-extrabold text-[#F04E23]">
                  ${priceUsd} / mes
                </span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                Diseñada únicamente para personas externas que no forman parte de la comunidad presencial de Alba Fitness.
              </p>
              <ul className="pt-1 space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  Acceso exclusivo a la Comunidad privada (Pro y Elite)
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  Experiencia 100% libre de anuncios
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  Calendario, rutinas, guías de ejecución y métricas completas
                </li>
              </ul>
            </div>

            {checkoutNotice === 'success' && (
              <div
                role="status"
                className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed flex items-start justify-between gap-2"
              >
                <div>
                  <strong>
                    {tier === 'pro'
                      ? '¡Membresía Pro activada!'
                      : 'Pago recibido en Stripe.'}
                  </strong>{' '}
                  {tier === 'pro'
                    ? 'Tu suscripción fue confirmada de forma automática y ya disfrutas Alba Fitness sin anuncios.'
                    : 'Estamos confirmando tu suscripción mediante webhook seguro. Tu nivel Pro se activará automáticamente en unos segundos.'}
                </div>
                {onClearCheckoutNotice && (
                  <button
                    type="button"
                    onClick={onClearCheckoutNotice}
                    aria-label="Cerrar aviso de pago"
                    className="text-emerald-700 dark:text-emerald-300 font-bold shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {checkoutNotice === 'cancel' && (
              <div
                role="status"
                className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed flex items-start justify-between gap-2"
              >
                <div>
                  <strong>Pago cancelado en Stripe.</strong> No se realizó ningún cargo; puedes reintentarlo cuando quieras o usar un comprobante alternativo.
                </div>
                {onClearCheckoutNotice && (
                  <button
                    type="button"
                    onClick={onClearCheckoutNotice}
                    aria-label="Cerrar aviso de cancelación"
                    className="text-amber-700 dark:text-amber-300 font-bold shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {tier === 'pro' ? (
              <div className="space-y-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-3.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Tu membresía Pro (${priceUsd}/mes) está activa y sin anuncios.
                </p>
                {proExpirationLabel && (
                  <p className="text-xs text-emerald-700/90 dark:text-emerald-300/90 font-mono-num">
                    Vence el {proExpirationLabel}
                    {proDaysRemaining !== null
                      ? ` · Quedan ${Math.max(0, proDaysRemaining)} día${proDaysRemaining === 1 ? '' : 's'}`
                      : ''}
                    . Si no renuevas, tu cuenta pasará a Usuario Promedio conservando tus datos.
                  </p>
                )}
                {confirmDowngrade ? (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-500/20">
                    <span className="text-xs text-zinc-700 dark:text-zinc-200 flex-1">
                      ¿Cancelar suscripción y pasar a Promedio ahora?
                    </span>
                    <button
                      type="button"
                      disabled={downgrading}
                      onClick={() => void executeCancelMembership(false)}
                      className="min-h-[48px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold"
                    >
                      {downgrading ? 'Cancelando...' : 'Sí, bajar a Promedio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDowngrade(false)}
                      className="min-h-[48px] px-3 text-xs font-semibold"
                    >
                      Volver
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDowngrade(true)}
                    className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 underline hover:text-red-600 dark:hover:text-red-400"
                  >
                    Cancelar suscripción Pro (volver a Promedio)
                  </button>
                )}
              </div>
            ) : (
              <>
                {proExpired && (
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                    <strong>Membresía Pro vencida:</strong> No se registró la renovación mensual
                    {proExpirationLabel ? ` (${proExpirationLabel})` : ''}, por lo que tu cuenta pasó a Usuario Promedio. Suscríbete con Stripe o envía un nuevo comprobante de ${priceUsd}/mes para reactivar Pro.
                  </div>
                )}

                <button
                  type="button"
                  disabled={startingStripeCheckout}
                  onClick={() => void executeStripeCheckout()}
                  className="w-full min-h-[48px] rounded-xl bg-[#F04E23] text-white px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#D94017] transition-colors disabled:opacity-60"
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  {startingStripeCheckout
                    ? 'Conectando con Stripe...'
                    : `Pagar Pro $${priceUsd}/mes con Stripe`}
                </button>
                <p className="text-xs text-[var(--alba-ink-muted)] text-center">
                  Activación automática al confirmarse el pago seguro por webhook.
                </p>

                {safeCheckoutUrl && (
                  <a
                    href={safeCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[42px] rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90"
                  >
                    Enlace de pago externo (${priceUsd} USD/mes)
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}

                {profile.proStatus === 'pending' && (
                  <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Tu solicitud Pro manual está en revisión por el propietario (Ref: {profile.proReference}).
                  </p>
                )}

                <form
                  onSubmit={handleProSubmit}
                  className="space-y-3 pt-3 border-t border-[var(--alba-hairline)]"
                >
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    value={proBotTrap}
                    onChange={(e) => setProBotTrap(e.target.value)}
                    className="sr-only"
                  />
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      ¿Pagaste por transferencia o Pago Móvil? Envía tu comprobante (${priceUsd}/mes)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_BOUNDS.MAX_PRO_REFERENCE}
                      value={proReference}
                      onChange={(e) => setProReference(e.target.value)}
                      placeholder="Ej. Pago móvil / Zelle #48291"
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingPro}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#1A1F26] text-[var(--alba-ink)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors disabled:opacity-60"
                  >
                    {submittingPro
                      ? 'Enviando...'
                      : profile.proStatus === 'pending'
                      ? 'Actualizar comprobante Pro'
                      : `Enviar comprobante manual ($${priceUsd}/mes)`}
                  </button>
                </form>
              </>
            )}

            {proMsg && (
              <p
                role={proMsg.type === 'err' ? 'alert' : 'status'}
                className={`text-xs font-semibold ${
                  proMsg.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {proMsg.text}
              </p>
            )}
          </div>
        )}

        {/* Discreet Coach Invite Code Redemption */}
        {profile.role !== 'coach' && (
          <div className="mt-5 pt-3 border-t border-[var(--alba-hairline)]">
            {!coachCodeOpen ? (
              <button
                type="button"
                onClick={() => setCoachCodeOpen(true)}
                className="min-h-[40px] text-xs font-semibold text-[var(--alba-ink-muted)] hover:text-[#F04E23]"
              >
                ¿Recibiste una invitación de Entrenador Certificado? Canjear código
              </button>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (redeemingCoach) return;
                  const userEmail = auth.currentUser?.email || '';
                  if (!userEmail || !coachInviteCode.trim()) return;
                  setRedeemingCoach(true);
                  setCoachInviteMsg(null);
                  try {
                    const res = await redeemCoachInvite(profile.uid, userEmail, coachInviteCode);
                    setCoachInviteCode('');
                    setCoachInviteMsg({
                      type: 'ok',
                      text: `Rol de Entrenador activado (${res.code}) en sede ${res.gymId}.`,
                    });
                  } catch (err) {
                    setCoachInviteMsg({
                      type: 'err',
                      text: err instanceof Error ? err.message : 'No se pudo validar la invitación.',
                    });
                  } finally {
                    setRedeemingCoach(false);
                  }
                }}
                className="space-y-2"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={coachInviteCode}
                    onChange={(e) => setCoachInviteCode(e.target.value.toUpperCase())}
                    placeholder="COACH-XXXX-XXXX"
                    maxLength={40}
                    className="flex-1 min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num uppercase"
                  />
                  <button
                    type="submit"
                    disabled={redeemingCoach || coachInviteCode.trim().length < 6}
                    className="min-h-[48px] px-4 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold disabled:opacity-50"
                  >
                    {redeemingCoach ? 'Validando...' : 'Activar Coach'}
                  </button>
                </div>
                {coachInviteMsg && (
                  <p
                    role={coachInviteMsg.type === 'err' ? 'alert' : 'status'}
                    className={`text-xs font-semibold ${
                      coachInviteMsg.type === 'ok'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {coachInviteMsg.text}
                  </p>
                )}
              </form>
            )}
          </div>
        )}
      </div>

      {pendingMfaAction && mfaConfig && (
        <MfaChallengeModal
          uid={profile.uid}
          mfaConfig={mfaConfig}
          title="Confirmar operación de membresía"
          subtitle="Valida tu 2FA para continuar con esta acción en tu cuenta."
          onVerified={() => {
            const actionToRetry = pendingMfaAction;
            setPendingMfaAction(null);
            if (actionToRetry) {
              void actionToRetry();
            }
          }}
          onCancel={() => setPendingMfaAction(null)}
        />
      )}
    </div>
  );
};
