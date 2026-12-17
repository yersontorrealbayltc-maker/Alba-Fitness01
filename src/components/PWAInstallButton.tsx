import React, { useState } from 'react';
import { Check, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowGuide?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  alwaysShowGuide = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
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

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#111315] dark:bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-white dark:text-[#111315] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        {compact ? 'Instalar app' : 'Instalar Alba Fitness'}
      </button>
    );
  }

  if (!isIOS && !alwaysShowGuide) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#111315] dark:bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-white dark:text-[#111315] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-4 h-4" />
        {isIOS
          ? 'Instalar en iPhone / iPad'
          : compact
          ? 'Instalar app'
          : 'Instalar en tu teléfono'}
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 md:backdrop-blur-sm p-0 md:p-4">
          <div className="w-full max-w-md rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] p-6 shadow-2xl border border-[var(--alba-hairline)]">
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 md:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                Instalar Alba Fitness
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Cerrar guía"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                <li>
                  1. Abre <strong>Alba Fitness</strong> en Safari.
                </li>
                <li>
                  2. Toca el botón <strong>Compartir</strong> en la barra inferior.
                </li>
                <li>
                  3. Desliza y selecciona <strong>Agregar a inicio</strong> para instalarla como app.
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                <p>
                  Instala <strong>Alba Fitness</strong> en tu pantalla de inicio para usarla a pantalla completa y sin conexión:
                </p>
                <ol className="space-y-2">
                  <li>
                    <strong>Android (Chrome):</strong> Toca el menú <strong>⋮</strong> y selecciona <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>.
                  </li>
                  <li>
                    <strong>iPhone / iPad (Safari):</strong> Toca <strong>Compartir</strong> y elige <strong>Agregar a inicio</strong>.
                  </li>
                  <li>
                    <strong>Escritorio (Chrome / Edge):</strong> Haz clic en el icono de instalación en la barra de direcciones.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-6 w-full min-h-[46px] rounded-xl bg-[#F04E23] py-2.5 text-sm font-semibold text-white hover:bg-[#D94017] transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
