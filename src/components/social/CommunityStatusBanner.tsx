import React from 'react';
import { WifiOff } from 'lucide-react';

export interface CommunityStatusBannerProps {
  isOnline: boolean;
}

export const CommunityStatusBanner: React.FC<CommunityStatusBannerProps> = ({ isOnline }) => {
  if (isOnline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="community-offline-banner"
      className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200"
    >
      <WifiOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>
        Estás sin conexión. Puedes consultar el contenido ya cargado, pero publicar, reaccionar, seguir o moderar requiere conexión a internet.
      </span>
    </div>
  );
};
