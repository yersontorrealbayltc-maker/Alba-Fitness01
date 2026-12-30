import React from 'react';
import { WifiOff } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';

export interface OfflineBannerProps {
  isOnline: boolean;
  message?: string;
  testId?: string;
  className?: string;
}

/**
 * Aviso reutilizable de estado sin conexión con tokens semánticos de aviso.
 */
export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  isOnline,
  message = 'Estás sin conexión. Puedes consultar los datos cargados; los cambios nuevos requieren internet.',
  testId = 'screen-offline-banner',
  className = '',
}) => {
  if (isOnline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={testId}
      className={`${ALBA_CLASSES.statusWarnBanner} ${ALBA_CLASSES.textMin} px-4 py-3 flex items-start gap-2.5 font-semibold ${className}`.trim()}
    >
      <WifiOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
};
