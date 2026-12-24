/**
 * Native Android / Capacitor API routing bridge.
 *
 * When Alba Fitness is packaged as a Capacitor APK / AAB (`webDir: "dist"`),
 * the WebView origin is `https://localhost`, so relative `fetch('/api/...')` calls
 * must be transparently routed to the deployed HTTPS backend configured via
 * `VITE_API_BASE_URL`. On standard web / PWA / TWA deployments where
 * `VITE_API_BASE_URL` is empty, `window.fetch` remains completely untouched.
 */

export function normalizeApiBaseUrl(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isDevLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '10.0.2.2');
    if (!isHttps && !isDevLocalHttp) {
      return '';
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function resolveApiRequestUrl(inputUrl: string, apiBaseUrl: string): string {
  if (!apiBaseUrl || !inputUrl) return inputUrl;
  if (inputUrl === '/api' || inputUrl.startsWith('/api/')) {
    return `${apiBaseUrl}${inputUrl}`;
  }
  return inputUrl;
}

export function isNativeCapacitorPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  try {
    return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  } catch {
    return false;
  }
}

let installedOriginalFetch: typeof window.fetch | null = null;

export function installNativeApiBridge(baseUrlOverride?: string): {
  active: boolean;
  apiBaseUrl: string;
  uninstall: () => void;
} {
  const rawBase =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : (import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_API_BASE_URL || '';
  const apiBaseUrl = normalizeApiBaseUrl(rawBase);

  if (typeof window === 'undefined' || typeof window.fetch !== 'function' || !apiBaseUrl) {
    return {
      active: false,
      apiBaseUrl: '',
      uninstall: () => {},
    };
  }

  // Restore any previous installation before re-installing cleanly
  if (installedOriginalFetch) {
    window.fetch = installedOriginalFetch;
    installedOriginalFetch = null;
  }

  const originalFetch = window.fetch.bind(window);
  installedOriginalFetch = window.fetch;

  const bridgedFetch: typeof window.fetch = (input, init) => {
    if (typeof input === 'string') {
      const nextUrl = resolveApiRequestUrl(input, apiBaseUrl);
      return originalFetch(nextUrl, init);
    }
    if (input instanceof URL) {
      if (input.origin === window.location.origin) {
        const rel = `${input.pathname}${input.search}${input.hash}`;
        const nextUrl = resolveApiRequestUrl(rel, apiBaseUrl);
        if (nextUrl !== rel) {
          return originalFetch(nextUrl, init);
        }
      }
      return originalFetch(input, init);
    }
    if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        const parsed = new URL(input.url, window.location.origin);
        if (parsed.origin === window.location.origin) {
          const rel = `${parsed.pathname}${parsed.search}${parsed.hash}`;
          const nextUrl = resolveApiRequestUrl(rel, apiBaseUrl);
          if (nextUrl !== rel) {
            return originalFetch(new Request(nextUrl, input), init);
          }
        }
      } catch {
        // Leave original Request intact on parse error
      }
    }
    return originalFetch(input, init);
  };

  window.fetch = bridgedFetch;

  return {
    active: true,
    apiBaseUrl,
    uninstall: () => {
      if (installedOriginalFetch) {
        window.fetch = installedOriginalFetch;
        installedOriginalFetch = null;
      }
    },
  };
}
