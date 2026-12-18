import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

type InstallTab = 'android' | 'ios';

interface MobileInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab: InstallTab;
  isInstallable: boolean;
  isInAppBrowser: boolean;
  browser: string;
  onTriggerNativeInstall: () => Promise<boolean>;
}

const MobileInstallGuideModal: React.FC<MobileInstallGuideModalProps> = ({
  open,
  onClose,
  defaultTab,
  isInstallable,
  isInAppBrowser,
  browser,
  onTriggerNativeInstall,
}) => {
  const [selectedTab, setSelectedTab] = useState<InstallTab>(defaultTab);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedTab(defaultTab);
      setCopiedUrl(false);
    }
  }, [open, defaultTab]);

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      const url = typeof window !== 'undefined' ? window.location.origin : '';
      if (url && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 2500);
      }
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="alba-install-modal-title"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 md:backdrop-blur-sm p-0 md:p-4"
    >
      <div className="w-full max-w-md rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] md:pb-6 shadow-2xl border border-[var(--alba-hairline)] max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 md:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Icono Alba Fitness"
              className="w-12 h-12 rounded-2xl border border-[var(--alba-hairline)] shadow-sm shrink-0"
            />
            <div>
              <h3
                id="alba-install-modal-title"
                className="font-display text-lg font-bold text-[var(--alba-ink)] leading-tight"
              >
                Instalar Alba Fitness
              </h3>
              <p className="text-xs text-[var(--alba-ink-muted)] mt-0.5">
                App móvil para Android e iPhone · Pantalla completa y modo offline
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía de instalación"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector de estructura Android / iPhone */}
        <div
          role="tablist"
          aria-label="Selecciona tu teléfono móvil"
          className="mt-5 grid grid-cols-2 gap-1.5 p-1 rounded-2xl surface-inset"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedTab === 'android'}
            onClick={() => setSelectedTab('android')}
            className={`min-h-[42px] rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
              selectedTab === 'android'
                ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-sm border border-[var(--alba-hairline)]'
                : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
            Android
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectedTab === 'ios'}
            onClick={() => setSelectedTab('ios')}
            className={`min-h-[42px] rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
              selectedTab === 'ios'
                ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-sm border border-[var(--alba-hairline)]'
                : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 text-sky-500" />
            iPhone / iPad
          </button>
        </div>

        {isInAppBrowser && (
          <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-2">
            <p className="font-semibold flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              Estás dentro de un navegador interno (Instagram, WhatsApp, etc.)
            </p>
            <p className="leading-relaxed">
              Para instalar Alba Fitness en tu pantalla de inicio, abre este enlace en{' '}
              <strong>{selectedTab === 'ios' ? 'Safari' : 'Google Chrome'}</strong>.
            </p>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-amber-700 transition-colors"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'Enlace copiado' : 'Copiar enlace de Alba Fitness'}
            </button>
          </div>
        )}

        {selectedTab === 'android' ? (
          <div role="tabpanel" className="mt-4 space-y-4">
            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const accepted = await onTriggerNativeInstall();
                  if (accepted) onClose();
                }}
                className="w-full min-h-[48px] rounded-2xl bg-[#F04E23] hover:bg-[#D94017] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Download className="w-4 h-4" />
                Instalar ahora en Android
              </button>
            )}

            <ol className="space-y-3 text-sm text-[var(--alba-ink-secondary)]">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#F04E23]/12 text-[#F04E23] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Abre <strong>Alba Fitness</strong> en <strong>Google Chrome</strong>, Samsung Internet o Edge en tu Android.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#F04E23]/12 text-[#F04E23] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  Toca el menú superior
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md surface-inset text-[var(--alba-ink)]">
                    <MoreVertical className="w-3.5 h-3.5" />
                  </span>
                  y elige <strong>Instalar aplicación</strong> (o <strong>Añadir a pantalla de inicio</strong>).
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#F04E23]/12 text-[#F04E23] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Confirma tocando <strong>Instalar</strong>. Aparecerá el icono adaptativo de Alba Fitness en tu cajón de apps y pantalla de inicio.
                </span>
              </li>
            </ol>
          </div>
        ) : (
          <div role="tabpanel" className="mt-4 space-y-4">
            {browser !== 'safari' && !isInAppBrowser && (
              <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 p-3 text-xs text-sky-900 dark:text-sky-200 flex items-start justify-between gap-2">
                <span>
                  En iPhone recomendamos abrir el enlace en <strong>Safari</strong> para activar pantalla completa, notificaciones e icono nativo.
                </span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-sky-600 text-white px-2.5 py-1.5 font-semibold"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}

            <ol className="space-y-3 text-sm text-[var(--alba-ink-secondary)]">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#F04E23]/12 text-[#F04E23] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Abre <strong>Alba Fitness</strong> en <strong>Safari</strong> en tu iPhone o iPad.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#F04E23]/12 text-[#F04E23] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  Toca el botón <strong>Compartir</strong>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md surface-inset text-sky-600 dark:text-sky-400">
                    <Share className="w-3.5 h-3.5" />
                  </span>
                  en la barra inferior de Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#F04E23]/12 text-[#F04E23] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  Desliza hacia abajo y selecciona <strong>Agregar a inicio</strong>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md surface-inset text-[var(--alba-ink)]">
                    <PlusSquare className="w-3.5 h-3.5" />
                  </span>
                  y luego toca <strong>Agregar</strong>.
                </span>
              </li>
            </ol>
          </div>
        )}

        <div className="mt-5 rounded-2xl surface-inset p-3.5 flex items-center gap-3 text-xs text-[var(--alba-ink-muted)]">
          <WifiOff className="w-4 h-4 text-[#F04E23] shrink-0" />
          <span>
            Al instalarla, Alba Fitness se abre sin barra del navegador, conserva tus rutinas en caché sin conexión y aprovecha el área segura de tu pantalla.
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[46px] rounded-xl bg-[#111315] dark:bg-white py-2.5 text-sm font-semibold text-white dark:text-[#111315] hover:opacity-90 transition-opacity"
        >
          Entendido
        </button>
      </div>
    </div>
  );
};

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowGuide?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  alwaysShowGuide = false,
}) => {
  const {
    isInstallable,
    isInstalled,
    isAndroid,
    isIOS,
    isInAppBrowser,
    browser,
    install,
  } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (!alwaysShowGuide) return null;
    return (
      <div className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <Check className="w-4 h-4" />
        Aplicación instalada en este dispositivo
      </div>
    );
  }

  const defaultTab: InstallTab = isIOS ? 'ios' : 'android';

  // Hide on desktop header when neither native install nor explicit guide requested
  if (!isInstallable && !isIOS && !isAndroid && !alwaysShowGuide) {
    return null;
  }

  const handlePrimaryClick = async () => {
    if (isInstallable && !alwaysShowGuide) {
      const accepted = await install();
      if (!accepted) {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  const buttonLabel = isInstallable
    ? compact
      ? 'Instalar'
      : 'Instalar Alba Fitness'
    : isIOS
    ? compact
      ? 'iPhone'
      : 'Instalar en iPhone / iPad'
    : isAndroid
    ? compact
      ? 'Android'
      : 'Instalar en Android'
    : compact
    ? 'Instalar app'
    : 'Instalar en Android e iPhone';

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrimaryClick()}
        aria-label={buttonLabel}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#111315] dark:bg-white px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white dark:text-[#111315] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
      >
        {isInstallable ? (
          <Download className="w-4 h-4 shrink-0" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" />
        )}
        <span>{buttonLabel}</span>
      </button>

      <MobileInstallGuideModal
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        defaultTab={defaultTab}
        isInstallable={isInstallable}
        isInAppBrowser={isInAppBrowser}
        browser={browser}
        onTriggerNativeInstall={install}
      />
    </>
  );
};

export const MobileInstallBanner: React.FC = () => {
  const {
    isInstallable,
    isInstalled,
    isAndroid,
    isIOS,
    isInAppBrowser,
    browser,
    isBannerDismissed,
    dismissBanner,
    install,
  } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled || isBannerDismissed) {
    return null;
  }

  // Show proactive mobile install banner on Android, iPhone/iPad, or whenever native install prompt is ready
  if (!isAndroid && !isIOS && !isInstallable) {
    return null;
  }

  const defaultTab: InstallTab = isIOS ? 'ios' : 'android';

  const handleAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <div className="lg:hidden mx-4 mt-3 mb-1 rounded-2xl surface-panel px-3.5 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Alba Fitness"
            className="w-10 h-10 rounded-xl border border-[var(--alba-hairline)] shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--alba-ink)] truncate">
              {isIOS ? 'Instala Alba Fitness en tu iPhone' : 'Instala Alba Fitness en Android'}
            </p>
            <p className="text-[11px] text-[var(--alba-ink-muted)] truncate">
              {isInstallable
                ? 'Un toque · Pantalla completa y acceso offline'
                : isIOS
                ? 'Safari → Compartir → Agregar a inicio'
                : 'Acceso rápido desde tu pantalla de inicio'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleAction()}
            className="min-h-[38px] rounded-xl bg-[#F04E23] hover:bg-[#D94017] text-white px-3 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {isInstallable ? 'Instalar' : 'Cómo'}
          </button>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label="Ocultar aviso de instalación"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--alba-ink-muted)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <MobileInstallGuideModal
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        defaultTab={defaultTab}
        isInstallable={isInstallable}
        isInAppBrowser={isInAppBrowser}
        browser={browser}
        onTriggerNativeInstall={install}
      />
    </>
  );
};
