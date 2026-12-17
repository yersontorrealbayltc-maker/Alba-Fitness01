/**
 * Coordinates a single active WebGL rendering context across the application
 * (unmounting lower-priority/yielded 3D canvases so strictly <= 1 WebGLRenderer
 * exists at any time) and detects constrained devices or mobile viewports.
 */

interface WebGLSlotEntry {
  id: string;
  priority: number;
  onYieldChange: (yielded: boolean) => void;
}

const activeSlots = new Map<string, WebGLSlotEntry>();
const activeRendererIds = new Set<string>();

function recomputeActiveOwner(): void {
  if (activeSlots.size === 0) return;
  let winner: WebGLSlotEntry | null = null;
  for (const entry of activeSlots.values()) {
    if (!winner || entry.priority >= winner.priority) {
      winner = entry;
    }
  }
  for (const entry of activeSlots.values()) {
    entry.onYieldChange(winner ? entry.id !== winner.id : false);
  }
}

/**
 * Registers a WebGL consumer and immediately coordinates active ownership so only
 * the single highest-priority (or most recent equal-priority) mounted WebGL scene
 * is allowed to mount a WebGLRenderer at once.
 * Returns a cleanup function that releases the slot on unmount.
 */
export function acquireWebGLSlot(
  id: string,
  priority: number,
  onYieldChange: (yielded: boolean) => void
): () => void {
  activeSlots.set(id, { id, priority, onYieldChange });
  recomputeActiveOwner();

  return () => {
    activeSlots.delete(id);
    recomputeActiveOwner();
  };
}

/**
 * Tracks live mounted WebGLRenderer instances so tests and diagnostics can verify
 * that at most one WebGL context is instantiated at a time.
 */
export function registerActiveWebGLRenderer(id: string): void {
  activeRendererIds.add(id);
}

export function unregisterActiveWebGLRenderer(id: string): void {
  activeRendererIds.delete(id);
}

export function getActiveWebGLInstanceCount(): number {
  return activeRendererIds.size;
}

/**
 * Returns the ID of the currently active (non-yielded) WebGL slot owner, or null.
 */
export function getActiveWebGLOwnerId(): string | null {
  let winner: WebGLSlotEntry | null = null;
  for (const entry of activeSlots.values()) {
    if (!winner || entry.priority >= winner.priority) {
      winner = entry;
    }
  }
  return winner ? winner.id : null;
}

/**
 * Returns the total number of registered WebGL slots (useful for lifecycle/leak verification).
 */
export function getRegisteredWebGLSlotCount(): number {
  return activeSlots.size;
}

/**
 * Detects low-memory devices (`navigator.deviceMemory <= 4`).
 */
export function isLowMemoryDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)) {
    return nav.deviceMemory <= 4;
  }
  return false;
}

/**
 * Detects low-CPU-core devices (`navigator.hardwareConcurrency <= 4`).
 */
export function isLowCpuDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (
    typeof navigator.hardwareConcurrency === 'number' &&
    Number.isFinite(navigator.hardwareConcurrency) &&
    navigator.hardwareConcurrency > 0
  ) {
    return navigator.hardwareConcurrency <= 4;
  }
  return false;
}

/**
 * Detects whether the user requests reduced motion (`prefers-reduced-motion: reduce`).
 */
export function prefersReducedMotion3D(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Returns true on constrained devices (`deviceMemory <= 4`, `hardwareConcurrency <= 4`)
 * or when `prefers-reduced-motion: reduce` is active, so 3D mascots render a static
 * image instead of initializing WebGL or downloading Three.js.
 */
export function isConstrained3DDevice(): boolean {
  return isLowMemoryDevice() || isLowCpuDevice() || prefersReducedMotion3D();
}

/**
 * Detects mobile/touch viewports where WebGL must cap pixelRatio at 1.5 and disable shadows.
 */
export function isMobile3DViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 768) {
    return true;
  }
  try {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      return true;
    }
  } catch {
    // Ignore matchMedia errors
  }
  if (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
    return true;
  }
  return false;
}

export function resetWebGLGuardForTests(): void {
  activeSlots.clear();
  activeRendererIds.clear();
}
