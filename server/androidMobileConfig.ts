/**
 * Android / Capacitor / TWA mobile server helpers:
 * 1. Strict allowlisted CORS for Capacitor WebView origins (`https://localhost`, `capacitor://localhost`)
 *    plus optional `ANDROID_ALLOWED_ORIGINS` (never wildcard `*`).
 * 2. Dynamic `/.well-known/assetlinks.json` generation from `ANDROID_ASSETLINKS_SHA256`
 *    (plus optional `ANDROID_ASSETLINKS_UPLOAD_SHA256`, and `ANDROID_ASSETLINKS_DEBUG_SHA256` strictly
 *    outside production) — rejecting any fictitious/placeholder fingerprints.
 * 3. Distribution URL validator ensuring HTTPS and rejecting localhost/loopback hosts.
 */

const DEFAULT_CAPACITOR_ORIGINS = new Set<string>([
  'https://localhost',
  'capacitor://localhost',
  'http://localhost',
]);

const SHA256_FINGERPRINT_REGEX = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const ANDROID_PACKAGE_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

const DISALLOWED_DISTRIBUTION_HOSTS = new Set<string>([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '10.0.2.2',
  '::1',
  '[::1]',
]);

export function resolveAllowedNativeCorsOrigin(
  originHeader: string | undefined,
  envAllowedOriginsRaw = process.env.ANDROID_ALLOWED_ORIGINS || ''
): string | null {
  const origin = String(originHeader || '').trim();
  if (!origin) return null;
  if (DEFAULT_CAPACITOR_ORIGINS.has(origin)) {
    return origin;
  }

  const extraOrigins = envAllowedOriginsRaw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  for (const candidate of extraOrigins) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' && parsed.origin === origin) {
        return origin;
      }
    } catch {
      // Ignore malformed origin entries
    }
  }

  return null;
}

export function validateDistributionApiBaseUrl(rawUrl: string): {
  ok: boolean;
  url?: string;
  host?: string;
  error?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Falta la URL pública HTTPS del backend (VITE_API_BASE_URL / api_base_url).',
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: `La URL del backend no es válida: "${trimmed}".`,
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: `Las compilaciones de distribución requieren HTTPS (recibido: "${parsed.protocol}").`,
    };
  }
  const hostLower = parsed.hostname.toLowerCase();
  if (
    DISALLOWED_DISTRIBUTION_HOSTS.has(hostLower) ||
    hostLower.endsWith('.local') ||
    hostLower.endsWith('.localhost') ||
    /^192\.168\./.test(hostLower) ||
    /^10\./.test(hostLower)
  ) {
    return {
      ok: false,
      error: `No se permite un host local/privado ("${parsed.hostname}") para compilaciones de distribución.`,
    };
  }
  return {
    ok: true,
    url: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, ''),
    host: parsed.hostname,
  };
}

export interface AndroidAssetLinksEntry {
  relation: string[];
  target: {
    namespace: 'android_app';
    package_name: string;
    sha256_cert_fingerprints: string[];
  };
}

function parseValidSha256List(raw: string): string[] {
  return String(raw || '')
    .split(',')
    .map((fp) => fp.trim().toUpperCase())
    .filter((fp) => SHA256_FINGERPRINT_REGEX.test(fp));
}

/**
 * Builds verified Digital Asset Links JSON when real SHA-256 fingerprints are configured:
 * - `ANDROID_ASSETLINKS_SHA256`: Google Play App Signing SHA-256 (and optional comma-separated list)
 * - `ANDROID_ASSETLINKS_UPLOAD_SHA256`: optional Upload Key SHA-256
 * - `ANDROID_ASSETLINKS_DEBUG_SHA256`: optional Debug Key SHA-256 (STRICTLY ignored in production)
 *
 * Returns `null` when no valid SHA-256 fingerprints are present (never emits placeholders).
 */
export function buildDynamicAndroidAssetLinks(
  fingerprintsRaw = process.env.ANDROID_ASSETLINKS_SHA256 || '',
  packageNameRaw = process.env.ANDROID_PACKAGE_NAME || 'com.albafitness.app',
  options?: {
    uploadFingerprintsRaw?: string;
    debugFingerprintsRaw?: string;
    nodeEnv?: string;
  }
): AndroidAssetLinksEntry[] | null {
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const uploadRaw =
    options?.uploadFingerprintsRaw ?? process.env.ANDROID_ASSETLINKS_UPLOAD_SHA256 ?? '';
  const debugRaw =
    options?.debugFingerprintsRaw ?? process.env.ANDROID_ASSETLINKS_DEBUG_SHA256 ?? '';

  const collected: string[] = [
    ...parseValidSha256List(fingerprintsRaw),
    ...parseValidSha256List(uploadRaw),
  ];

  // Debug SHA-256 fingerprints are strictly segregated from production
  if (nodeEnv !== 'production') {
    collected.push(...parseValidSha256List(debugRaw));
  }

  const uniqueFingerprints = Array.from(new Set(collected));
  if (uniqueFingerprints.length === 0) {
    return null;
  }

  const packageName = ANDROID_PACKAGE_REGEX.test(packageNameRaw.trim())
    ? packageNameRaw.trim()
    : 'com.albafitness.app';

  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: packageName,
        sha256_cert_fingerprints: uniqueFingerprints,
      },
    },
  ];
}
