import type { GymPass } from '../types';

export interface QrRenderOptions {
  width?: number;
  margin?: number;
  color?: {
    dark: string;
    light: string;
  };
}

/**
 * Renderiza cualquier texto a Data URL PNG soportando tanto exportaciones
 * ESM namespace (`QRCode.toDataURL`) como CJS wrapped (`QRCode.default.toDataURL`).
 */
export async function renderQrToDataUrl(
  payload: string,
  options: QrRenderOptions = {}
): Promise<string> {
  const mod = (await import('qrcode')) as unknown as {
    toDataURL?: (text: string, opts?: QrRenderOptions) => Promise<string>;
    default?: {
      toDataURL?: (text: string, opts?: QrRenderOptions) => Promise<string>;
    };
  };
  const toDataURL =
    'default' in mod && typeof mod.default?.toDataURL === 'function'
      ? mod.default.toDataURL
      : 'toDataURL' in mod && typeof mod.toDataURL === 'function'
      ? mod.toDataURL
      : undefined;
  if (typeof toDataURL !== 'function') {
    throw new Error('Generador de imagen QR no disponible en este navegador.');
  }
  return toDataURL(payload, options);
}

/**
 * Extrae el timestamp en ms de `expiresAt` (número, Date o Firestore Timestamp).
 */
export function resolveGymPassExpiresAtMs(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw instanceof Date && Number.isFinite(raw.getTime())) return raw.getTime();
  if (raw && typeof raw === 'object') {
    const maybe = raw as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  return null;
}

/**
 * Determina si un pase QR Elite sigue vigente y disponible para canjear en recepción.
 */
export function isGymPassCurrentlyAvailable(pass: GymPass, nowMs: number = Date.now()): boolean {
  if (!pass.active) return false;
  if (pass.status === 'utilizado' || pass.status === 'revocado' || pass.status === 'expirado') {
    return false;
  }
  const expiresAtMs = resolveGymPassExpiresAtMs(pass.expiresAt);
  if (expiresAtMs !== null && expiresAtMs <= nowMs) {
    return false;
  }
  return true;
}

/**
 * Devuelve el primer pase QR Elite realmente disponible (activo, sin usar y no expirado).
 */
export function findPrimaryValidGymPass(
  passes: GymPass[],
  nowMs: number = Date.now()
): GymPass | null {
  return passes.find((pass) => isGymPassCurrentlyAvailable(pass, nowMs)) || null;
}
