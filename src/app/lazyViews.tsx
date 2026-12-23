import React, { lazy } from 'react';
import { SectionSkeleton } from '../components/ui';

export type AppTab =
  | 'home'
  | 'training'
  | 'nutrition'
  | 'progress'
  | 'community'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'settings_hub';

export type AppMode = 'fitness' | 'social';

export type CommunitySectionTab = 'wall' | 'videos' | 'explore' | 'studies';

export type ThemeMode = 'auto' | 'light' | 'dark';

const CHUNK_RELOAD_KEY = 'alba_chunk_reload_attempted';

function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|ChunkLoadError/i.test(
    message
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await factory();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch {
          // Ignore storage access errors
        }
      }
      return mod;
    } catch (firstError) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        return await factory();
      } catch (secondError) {
        if (typeof window !== 'undefined' && isChunkLoadError(secondError)) {
          try {
            const alreadyReloaded = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
            if (!alreadyReloaded) {
              window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
              window.location.reload();
              return new Promise<{ default: T }>(() => {});
            }
          } catch {
            // Fall through to ErrorBoundary
          }
        }
        throw secondError ?? firstError;
      }
    }
  });
}

export const HomeDashboardView = lazyWithRetry(() =>
  import('../components/HomeDashboardView').then((m) => ({ default: m.HomeDashboardView }))
);
export const ProgressView = lazyWithRetry(() =>
  import('../components/ProgressView').then((m) => ({ default: m.ProgressView }))
);
export const RoutinesView = lazyWithRetry(() =>
  import('../components/RoutinesView').then((m) => ({ default: m.RoutinesView }))
);
export const NutritionMacrosCard = lazyWithRetry(() =>
  import('../components/NutritionMacrosCard').then((m) => ({ default: m.NutritionMacrosCard }))
);
export const CommunityView = lazyWithRetry(() =>
  import('../components/CommunityView').then((m) => ({ default: m.CommunityView }))
);
export const MessagesView = lazyWithRetry(() =>
  import('../components/MessagesView').then((m) => ({ default: m.MessagesView }))
);
export const NotificationsView = lazyWithRetry(() =>
  import('../components/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
export const InstagramProfileView = lazyWithRetry(() =>
  import('../components/InstagramProfileView').then((m) => ({
    default: m.InstagramProfileView,
  }))
);
export const HamburgerSettingsView = lazyWithRetry(() =>
  import('../components/app/HamburgerSettingsView').then((m) => ({
    default: m.HamburgerSettingsView,
  }))
);
export const MembershipModal = lazyWithRetry(() =>
  import('../components/MembershipModal').then((m) => ({ default: m.MembershipModal }))
);
export const MfaChallengeModal = lazyWithRetry(() =>
  import('../components/MfaChallengeModal').then((m) => ({ default: m.MfaChallengeModal }))
);
export const InterstitialAdModal = lazyWithRetry(() =>
  import('../components/InterstitialAdModal').then((m) => ({ default: m.InterstitialAdModal }))
);
export const AuthScreen = lazyWithRetry(() =>
  import('../components/AuthScreen').then((m) => ({ default: m.AuthScreen }))
);
export const StreakCelebrationModal = lazyWithRetry(() =>
  import('../components/StreakCelebrationModal').then((m) => ({
    default: m.StreakCelebrationModal,
  }))
);
export const AlbaIntelligenceHub = lazyWithRetry(() =>
  import('../components/AlbaIntelligenceHub').then((m) => ({
    default: m.AlbaIntelligenceHub,
  }))
);

export const ViewFallback: React.FC = () => (
  <SectionSkeleton variant="page" label="Cargando contenido" count={3} />
);
