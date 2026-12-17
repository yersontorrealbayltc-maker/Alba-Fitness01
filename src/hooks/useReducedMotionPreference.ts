import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Respects BOTH the OS `prefers-reduced-motion: reduce` setting
 * AND the in-app Alba Fitness accessibility preference (`html.alba-reduced-motion`).
 */
export function useReducedMotionPreference(explicitReducedMotion?: boolean): boolean {
  const osReduced = useReducedMotion();
  const [docReduced, setDocReduced] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('alba-reduced-motion');
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setDocReduced(root.classList.contains('alba-reduced-motion'));
    sync();

    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return Boolean(explicitReducedMotion || osReduced || docReduced);
}
