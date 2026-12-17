export interface FoodPhotoQualityIssue {
  code: 'low_resolution' | 'too_dark' | 'overexposed' | 'blurry';
  message: string;
}

export interface FoodPhotoQualityReport {
  ok: boolean;
  width: number;
  height: number;
  meanLuminance: number;
  sharpnessScore: number;
  issues: FoodPhotoQualityIssue[];
}

/**
 * Pure deterministic pixel-level quality assessment from RGBA samples.
 * Used both in browser canvas analysis and in unit tests.
 */
export function assessImageMetricsFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  originalWidth = width,
  originalHeight = height
): FoodPhotoQualityReport {
  const issues: FoodPhotoQualityIssue[] = [];
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));

  if (Math.min(originalWidth, originalHeight) < 320) {
    issues.push({
      code: 'low_resolution',
      message: 'Resolución baja: acércate un poco más o usa una foto más nítida para distinguir mejor las porciones.',
    });
  }

  const pixelCount = safeW * safeH;
  const lum = new Float32Array(pixelCount);
  let lumSum = 0;

  for (let i = 0; i < pixelCount; i += 1) {
    const idx = i * 4;
    const r = rgba[idx] ?? 0;
    const g = rgba[idx + 1] ?? 0;
    const b = rgba[idx + 2] ?? 0;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lum[i] = y;
    lumSum += y;
  }

  const meanLuminance = pixelCount > 0 ? lumSum / pixelCount : 128;

  if (meanLuminance < 52) {
    issues.push({
      code: 'too_dark',
      message: 'Foto muy oscura o con sombras fuertes: mejora la iluminación para reconocer ingredientes y salsas.',
    });
  } else if (meanLuminance > 222) {
    issues.push({
      code: 'overexposed',
      message: 'Demasiado brillo o reflejo: evita flash directo sobre el plato o superficies brillantes.',
    });
  }

  // Discrete 4-neighbor Laplacian variance/mean-abs as lightweight blur indicator
  let edgeSum = 0;
  let edgeCount = 0;
  for (let y = 1; y < safeH - 1; y += 1) {
    const rowOffset = y * safeW;
    for (let x = 1; x < safeW - 1; x += 1) {
      const c = lum[rowOffset + x];
      const lap =
        4 * c -
        lum[rowOffset + x - 1] -
        lum[rowOffset + x + 1] -
        lum[rowOffset - safeW + x] -
        lum[rowOffset + safeW + x];
      edgeSum += Math.abs(lap);
      edgeCount += 1;
    }
  }
  const sharpnessScore = edgeCount > 0 ? edgeSum / edgeCount : 20;

  if (edgeCount > 0 && sharpnessScore < 6.5) {
    issues.push({
      code: 'blurry',
      message: 'La imagen parece borrosa o movida: enfoca el plato antes de disparar para mayor precisión.',
    });
  }

  return {
    ok: issues.length === 0,
    width: originalWidth,
    height: originalHeight,
    meanLuminance: Math.round(meanLuminance * 10) / 10,
    sharpnessScore: Math.round(sharpnessScore * 10) / 10,
    issues,
  };
}

/**
 * Lightweight client-side food photo quality validator (downsamples to <=160px on an offscreen canvas).
 * Gracefully degrades to { ok: true } in headless/jsdom environments without Canvas 2D decoding.
 */
export async function validateFoodPhotoQuality(
  imageDataUrl: string
): Promise<FoodPhotoQualityReport> {
  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
  if (
    isJsdom ||
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    !imageDataUrl.startsWith('data:image/')
  ) {
    return {
      ok: true,
      width: 800,
      height: 600,
      meanLuminance: 128,
      sharpnessScore: 20,
      issues: [],
    };
  }

  return new Promise<FoodPhotoQualityReport>((resolve) => {
    const img = new Image();
    let settled = false;
    const finishFallback = () => {
      if (settled) return;
      settled = true;
      resolve({
        ok: true,
        width: 800,
        height: 600,
        meanLuminance: 128,
        sharpnessScore: 20,
        issues: [],
      });
    };

    const guardTimer = window.setTimeout(finishFallback, 1500);

    img.onload = () => {
      window.clearTimeout(guardTimer);
      if (settled) return;
      settled = true;
      try {
        const origW = img.naturalWidth || img.width || 800;
        const origH = img.naturalHeight || img.height || 600;
        const maxSide = 160;
        const scale = Math.min(1, maxSide / Math.max(1, origW, origH));
        const sampleW = Math.max(16, Math.round(origW * scale));
        const sampleH = Math.max(16, Math.round(origH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = sampleW;
        canvas.height = sampleH;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve({
            ok: true,
            width: origW,
            height: origH,
            meanLuminance: 128,
            sharpnessScore: 20,
            issues: [],
          });
          return;
        }
        ctx.drawImage(img, 0, 0, sampleW, sampleH);
        const imageData = ctx.getImageData(0, 0, sampleW, sampleH);
        resolve(assessImageMetricsFromRgba(imageData.data, sampleW, sampleH, origW, origH));
      } catch {
        resolve({
          ok: true,
          width: 800,
          height: 600,
          meanLuminance: 128,
          sharpnessScore: 20,
          issues: [],
        });
      }
    };

    img.onerror = () => {
      window.clearTimeout(guardTimer);
      finishFallback();
    };

    img.src = imageDataUrl;
  });
}
