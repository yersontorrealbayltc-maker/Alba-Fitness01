import { useCallback, useEffect, useState } from 'react';
import {
  isConstrained3DDevice,
  isLowMemoryDevice,
  prefersReducedMotion3D,
} from './webglContextGuard';

export type LightModeSetting = 'auto' | 'on' | 'off';
export type Mascot3DOverrideSetting = 'auto' | 'on' | 'off';

const LIGHT_MODE_STORAGE_KEY = 'alba_light_mode_v1';
const MASCOT_3D_OVERRIDE_STORAGE_KEY = 'alba_mascot_3d_override_v1';
const LIGHT_MODE_CHANGED_EVENT = 'alba:light-mode-changed';

export const DEFAULT_LIST_PAGE_SIZE = 24;
export const LIGHT_MODE_LIST_PAGE_SIZE = 12;

function readStorageValue(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageValue(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function removeStorageValue(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function getLightModeSetting(): LightModeSetting {
  const raw = readStorageValue(LIGHT_MODE_STORAGE_KEY);
  if (raw === 'on' || raw === 'off' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

export function getMascot3DOverride(): Mascot3DOverrideSetting {
  const raw = readStorageValue(MASCOT_3D_OVERRIDE_STORAGE_KEY);
  if (raw === 'on' || raw === 'off' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

export function isAutoLightModeDevice(): boolean {
  if (isLowMemoryDevice() || prefersReducedMotion3D()) {
    return true;
  }
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    if (nav.connection?.saveData) {
      return true;
    }
    const isMobileHardware =
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        Boolean(window.matchMedia('(pointer: coarse)').matches));
    if (
      isMobileHardware &&
      typeof navigator.hardwareConcurrency === 'number' &&
      Number.isFinite(navigator.hardwareConcurrency) &&
      navigator.hardwareConcurrency > 0 &&
      navigator.hardwareConcurrency <= 4
    ) {
      return true;
    }
  }
  return false;
}

export function isEffectiveLightMode(setting: LightModeSetting = getLightModeSetting()): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return isAutoLightModeDevice();
}

export function isMascot3DEnabled(
  lightSetting: LightModeSetting = getLightModeSetting(),
  mascotOverride: Mascot3DOverrideSetting = getMascot3DOverride()
): boolean {
  if (mascotOverride === 'on') return true;
  if (mascotOverride === 'off') return false;
  return !isEffectiveLightMode(lightSetting) && !isConstrained3DDevice();
}

export function getAdaptiveListPageSize(
  defaultSize: number = DEFAULT_LIST_PAGE_SIZE,
  lightModeActive: boolean = isEffectiveLightMode()
): number {
  return lightModeActive ? Math.min(defaultSize, LIGHT_MODE_LIST_PAGE_SIZE) : defaultSize;
}

export function applyLightModeDocumentClass(): boolean {
  const active = isEffectiveLightMode();
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.toggle('alba-light-mode', active);
    document.documentElement.dataset.albaLightMode = active ? 'on' : 'off';
  }
  return active;
}

function emitLightModeChange(): void {
  applyLightModeDocumentClass();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LIGHT_MODE_CHANGED_EVENT));
  }
}

export function setLightModeSetting(mode: LightModeSetting): void {
  writeStorageValue(LIGHT_MODE_STORAGE_KEY, mode);
  if (mode === 'on' && getMascot3DOverride() === 'on') {
    writeStorageValue(MASCOT_3D_OVERRIDE_STORAGE_KEY, 'auto');
  }
  emitLightModeChange();
}

export function setMascot3DOverride(mode: Mascot3DOverrideSetting): void {
  writeStorageValue(MASCOT_3D_OVERRIDE_STORAGE_KEY, mode);
  emitLightModeChange();
}

export function resetLightModePreferencesForTests(): void {
  removeStorageValue(LIGHT_MODE_STORAGE_KEY);
  removeStorageValue(MASCOT_3D_OVERRIDE_STORAGE_KEY);
  applyLightModeDocumentClass();
}

export interface LightModeSettingsSnapshot {
  lightModeSetting: LightModeSetting;
  effectiveLightMode: boolean;
  mascot3DOverride: Mascot3DOverrideSetting;
  mascot3DEnabled: boolean;
  constrainedDevice: boolean;
  listPageSize: number;
  setLightMode: (mode: LightModeSetting) => void;
  setMascot3DEnabled: (enabled: boolean) => void;
}

function readSnapshot(): Omit<
  LightModeSettingsSnapshot,
  'setLightMode' | 'setMascot3DEnabled'
> {
  const lightModeSetting = getLightModeSetting();
  const mascot3DOverride = getMascot3DOverride();
  const constrainedDevice = isConstrained3DDevice();
  const effectiveLightMode = isEffectiveLightMode(lightModeSetting);
  const mascot3DEnabled = isMascot3DEnabled(lightModeSetting, mascot3DOverride);
  const listPageSize = getAdaptiveListPageSize(DEFAULT_LIST_PAGE_SIZE, effectiveLightMode);
  return {
    lightModeSetting,
    effectiveLightMode,
    mascot3DOverride,
    mascot3DEnabled,
    constrainedDevice,
    listPageSize,
  };
}

export function useLightModeSettings(): LightModeSettingsSnapshot {
  const [snapshot, setSnapshot] = useState(readSnapshot);

  useEffect(() => {
    const sync = () => {
      applyLightModeDocumentClass();
      setSnapshot(readSnapshot());
    };
    sync();

    if (typeof window === 'undefined') return;
    window.addEventListener(LIGHT_MODE_CHANGED_EVENT, sync);
    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === LIGHT_MODE_STORAGE_KEY ||
        e.key === MASCOT_3D_OVERRIDE_STORAGE_KEY
      ) {
        sync();
      }
    };
    window.addEventListener('storage', onStorage);

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    mq?.addEventListener?.('change', sync);

    return () => {
      window.removeEventListener(LIGHT_MODE_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
      mq?.removeEventListener?.('change', sync);
    };
  }, []);

  const setLightMode = useCallback((mode: LightModeSetting) => {
    setLightModeSetting(mode);
  }, []);

  const setMascot3DEnabled = useCallback((enabled: boolean) => {
    setMascot3DOverride(enabled ? 'on' : 'off');
  }, []);

  return {
    ...snapshot,
    setLightMode,
    setMascot3DEnabled,
  };
}
