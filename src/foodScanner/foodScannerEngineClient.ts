import { compressImageFile } from '../utils/mediaUtils';

export interface MobilePhotoCompressionProfile {
  maxWidth: number;
  maxHeight: number;
  maxBytes: number;
  quality: number;
  outputFormat: 'image/jpeg';
}

/**
 * MOTOR (Cliente) — Selecciona el perfil de compresión ideal (768–1024 px, < 1 MB)
 * cuidando RAM y CPU en teléfonos Android de gama media o redes móviles lentas.
 */
export function resolveMobileCompressionProfile(): MobilePhotoCompressionProfile {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & {
          deviceMemory?: number;
          connection?: { effectiveType?: string; saveData?: boolean };
        })
      : undefined;

  const lowMemory = typeof nav?.deviceMemory === 'number' && nav.deviceMemory <= 3;
  const slowNet =
    Boolean(nav?.connection?.saveData) ||
    nav?.connection?.effectiveType === '2g' ||
    nav?.connection?.effectiveType === 'slow-2g' ||
    nav?.connection?.effectiveType === '3g';

  if (lowMemory || slowNet) {
    return {
      maxWidth: 768,
      maxHeight: 768,
      maxBytes: 750_000,
      quality: 0.74,
      outputFormat: 'image/jpeg',
    };
  }

  return {
    maxWidth: 1024,
    maxHeight: 1024,
    maxBytes: 1_000_000,
    quality: 0.8,
    outputFormat: 'image/jpeg',
  };
}

export async function compressFoodPhotoForMobile(file: File): Promise<string> {
  const profile = resolveMobileCompressionProfile();
  return compressImageFile(file, profile);
}

/**
 * MOTOR (Cliente) — Registro de ObjectURLs para liberar memoria siempre con URL.revokeObjectURL
 * al cambiar de foto o desmontar el escáner.
 */
export interface ManagedObjectUrlRegistry {
  create: (blob: Blob) => string;
  revoke: (url: string) => void;
  revokeAll: () => void;
  activeCount: () => number;
}

export function createObjectUrlRegistry(): ManagedObjectUrlRegistry {
  const activeUrls = new Set<string>();

  return {
    create(blob: Blob): string {
      const url = URL.createObjectURL(blob);
      activeUrls.add(url);
      return url;
    },
    revoke(url: string): void {
      if (!url) return;
      if (activeUrls.has(url)) {
        activeUrls.delete(url);
      }
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore in non-browser environments
      }
    },
    revokeAll(): void {
      for (const url of Array.from(activeUrls)) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore in non-browser environments
        }
      }
      activeUrls.clear();
    },
    activeCount(): number {
      return activeUrls.size;
    },
  };
}
