import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type MobileInstallPlatform = 'android' | 'ios' | 'desktop';
export type MobileInstallBrowser =
  | 'safari'
  | 'chrome'
  | 'samsung'
  | 'firefox'
  | 'edge'
  | 'in_app'
  | 'other';

export interface MobileInstallEnvironment {
  platform: MobileInstallPlatform;
  browser: MobileInstallBrowser;
  isAndroid: boolean;
  isIOS: boolean;
  isInAppBrowser: boolean;
  isInstalled: boolean;
}

const BANNER_DISMISS_STORAGE_KEY = 'alba_mobile_install_banner_dismissed_at';
const BANNER_DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let capturedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(event: BeforeInstallPromptEvent | null) => void>();
let globalListenersAttached = false;

function ensureGlobalPwaListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((cb) => cb(capturedDeferredPrompt));
  });

  window.addEventListener('appinstalled', () => {
    capturedDeferredPrompt = null;
    promptListeners.forEach((cb) => cb(null));
  });
}

export function detectMobileInstallEnvironment(params: {
  userAgent?: string;
  maxTouchPoints?: number;
  referrer?: string;
  standaloneMediaMatch?: boolean;
  navigatorStandalone?: boolean;
}): MobileInstallEnvironment {
  const ua = (params.userAgent || '').toLowerCase();
  const maxTouchPoints = params.maxTouchPoints ?? 0;
  const referrer = (params.referrer || '').toLowerCase();

  const isIPadOSDesktopUA = /macintosh/.test(ua) && maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOSDesktopUA;
  const isAndroid = !isIOS && /android/.test(ua);
  const platform: MobileInstallPlatform = isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';

  const isInAppBrowser =
    /instagram|fban|fbav|fb_iab|whatsapp|line\/|tiktok|snapchat|micromessenger|\bwv\b/.test(ua);

  let browser: MobileInstallBrowser = 'other';
  if (isInAppBrowser) {
    browser = 'in_app';
  } else if (/samsungbrowser/.test(ua)) {
    browser = 'samsung';
  } else if (/edga|edgios|edg\//.test(ua)) {
    browser = 'edge';
  } else if (/fxios|firefox/.test(ua)) {
    browser = 'firefox';
  } else if (/crios|chrome/.test(ua)) {
    browser = 'chrome';
  } else if (/safari/.test(ua)) {
    browser = 'safari';
  }

  const isInstalled = Boolean(
    params.standaloneMediaMatch ||
      params.navigatorStandalone ||
      referrer.startsWith('android-app://')
  );

  return {
    platform,
    browser,
    isAndroid,
    isIOS,
    isInAppBrowser,
    isInstalled,
  };
}

function readBannerDismissed(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(BANNER_DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < BANNER_DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function usePWAInstall() {
  ensureGlobalPwaListeners();

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedDeferredPrompt
  );
  const [env, setEnv] = useState<MobileInstallEnvironment>(() => {
    if (typeof window === 'undefined') {
      return {
        platform: 'desktop',
        browser: 'other',
        isAndroid: false,
        isIOS: false,
        isInAppBrowser: false,
        isInstalled: false,
      };
    }
    const standaloneMediaMatch =
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches);
    const navigatorStandalone =
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    return detectMobileInstallEnvironment({
      userAgent: window.navigator.userAgent,
      maxTouchPoints: window.navigator.maxTouchPoints,
      referrer: typeof document !== 'undefined' ? document.referrer : '',
      standaloneMediaMatch,
      navigatorStandalone,
    });
  });
  const [isBannerDismissed, setIsBannerDismissed] = useState<boolean>(() => readBannerDismissed());

  useEffect(() => {
    const onPromptChange = (nextPrompt: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(nextPrompt);
    };
    promptListeners.add(onPromptChange);
    setDeferredPrompt(capturedDeferredPrompt);

    const handleAppInstalled = () => {
      setEnv((prev) => ({ ...prev, isInstalled: true }));
      setDeferredPrompt(null);
    };

    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setEnv((prev) => ({ ...prev, isInstalled: true }));
      }
    };

    window.addEventListener('appinstalled', handleAppInstalled);
    mql?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      promptListeners.delete(onPromptChange);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mql?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const activePrompt = deferredPrompt || capturedDeferredPrompt;
    if (!activePrompt) return false;
    await activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    if (outcome === 'accepted') {
      capturedDeferredPrompt = null;
      setDeferredPrompt(null);
      setEnv((prev) => ({ ...prev, isInstalled: true }));
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    setIsBannerDismissed(true);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(BANNER_DISMISS_STORAGE_KEY, String(Date.now()));
      }
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, []);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled: env.isInstalled,
    isAndroid: env.isAndroid,
    isIOS: env.isIOS,
    isInAppBrowser: env.isInAppBrowser,
    platform: env.platform,
    browser: env.browser,
    isBannerDismissed,
    dismissBanner,
    install,
  };
}
