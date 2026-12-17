import { useCallback, useEffect, useState } from 'react';
import {
  buildDefaultUserAppPreferences,
  saveUserAppPreferences,
  subscribeUserAppPreferences,
} from '../services/gymService';
import { UserAppPreferences } from '../types';
import { getTodayKey } from '../utils/fitnessUtils';

function storageKey(uid?: string): string {
  return `alba_app_prefs_v1_${uid || 'guest'}`;
}

function readLocalPrefs(uid?: string): UserAppPreferences {
  const fallback = buildDefaultUserAppPreferences(uid || 'guest');
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserAppPreferences>;
    return {
      ...fallback,
      ...parsed,
      userId: uid || fallback.userId,
    };
  } catch {
    return fallback;
  }
}

function writeLocalPrefs(prefs: UserAppPreferences, uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function applyDocumentAccessibilityPreferences(prefs: UserAppPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = prefs.language || 'es';
  root.classList.toggle('alba-large-text', Boolean(prefs.largeText));
  root.classList.toggle('alba-high-contrast', Boolean(prefs.highContrast));
  root.classList.toggle('alba-reduced-motion', Boolean(prefs.reducedMotion));
}

export function useUserAppPreferences(uid?: string) {
  const [prefs, setPrefs] = useState<UserAppPreferences>(() => readLocalPrefs(uid));
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    setPrefs(readLocalPrefs(uid));
    if (!uid) return;
    const unsub = subscribeUserAppPreferences(uid, (remote) => {
      setPrefs(remote);
      writeLocalPrefs(remote, uid);
    });
    return () => {
      unsub();
    };
  }, [uid]);

  useEffect(() => {
    applyDocumentAccessibilityPreferences(prefs);
  }, [prefs]);

  const updatePrefs = useCallback(
    async (partial: Partial<UserAppPreferences>): Promise<UserAppPreferences> => {
      const next: UserAppPreferences = {
        ...prefs,
        ...partial,
        userId: uid || prefs.userId,
      };
      setPrefs(next);
      writeLocalPrefs(next, uid);
      if (uid) {
        setSavingPrefs(true);
        try {
          await saveUserAppPreferences(uid, next);
        } finally {
          setSavingPrefs(false);
        }
      }
      return next;
    },
    [prefs, uid]
  );

  const activateMonthlyStreakProtector = useCallback(
    async (dateKey: string = getTodayKey()): Promise<{ ok: boolean; reason?: string }> => {
      const monthKey = dateKey.slice(0, 7);
      const isNewMonth = prefs.streakProtectorMonthKey !== monthKey;
      const usedThisMonth = isNewMonth ? 0 : prefs.streakProtectorsUsedThisMonth || 0;

      if (usedThisMonth >= 2) {
        return {
          ok: false,
          reason: 'Ya utilizaste los 2 protectores de racha disponibles este mes.',
        };
      }
      if (prefs.streakProtectedDateKeys.includes(dateKey)) {
        return { ok: false, reason: 'Esta fecha ya está protegida.' };
      }

      const nextProtected = Array.from(
        new Set([...(prefs.streakProtectedDateKeys || []), dateKey])
      ).slice(-60);

      await updatePrefs({
        streakProtectorMonthKey: monthKey,
        streakProtectorsUsedThisMonth: usedThisMonth + 1,
        streakProtectedDateKeys: nextProtected,
      });

      return { ok: true };
    },
    [prefs, updatePrefs]
  );

  return {
    prefs,
    savingPrefs,
    updatePrefs,
    activateMonthlyStreakProtector,
  };
}
