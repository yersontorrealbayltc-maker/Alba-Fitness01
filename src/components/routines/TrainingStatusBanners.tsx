import React from 'react';
import { ALBA_CLASSES } from '../../design/tokens';
import { OfflineBanner } from '../ui';

export interface TrainingStatusBannersProps {
  isOnline: boolean;
  actionNotice: string;
  actionError: string;
  onDismissNotice: () => void;
  onDismissError: () => void;
}

export const TrainingStatusBanners: React.FC<TrainingStatusBannersProps> = ({
  isOnline,
  actionNotice,
  actionError,
  onDismissNotice,
  onDismissError,
}) => (
  <>
    <OfflineBanner
      isOnline={isOnline}
      testId="training-offline-banner"
      message="Modo sin conexión activo. Tus entrenamientos finalizados se guardarán en cola local y se sincronizarán automáticamente al reconectarte."
    />

    {actionNotice && (
      <div
        role="status"
        aria-live="polite"
        className={`${ALBA_CLASSES.statusOkBanner} ${ALBA_CLASSES.textMin} px-4 py-3 flex items-center justify-between gap-3 font-semibold`}
      >
        <span>{actionNotice}</span>
        <button
          type="button"
          onClick={onDismissNotice}
          className="min-h-[44px] px-2 underline shrink-0"
        >
          Cerrar
        </button>
      </div>
    )}

    {actionError && (
      <div
        role="alert"
        aria-live="polite"
        className={`${ALBA_CLASSES.statusDangerBanner} ${ALBA_CLASSES.textMin} px-4 py-3 flex items-center justify-between gap-3 font-semibold`}
      >
        <span>{actionError}</span>
        <button
          type="button"
          onClick={onDismissError}
          className="min-h-[44px] px-2 underline shrink-0"
        >
          Cerrar
        </button>
      </div>
    )}
  </>
);
