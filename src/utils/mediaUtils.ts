import avatarIron from '../assets/images/avatar_preset_iron_1795556748051.jpg';
import avatarRunner from '../assets/images/avatar_preset_runner_1795556749115.jpg';
import avatarKettlebell from '../assets/images/avatar_preset_kettlebell_1795556749335.jpg';
import avatarBarbell from '../assets/images/avatar_preset_barbell_1795556750650.jpg';
import avatarEmblem from '../assets/images/app_icon_emblem_1795465042244.jpg';

import coverClub from '../assets/images/athletic_banner_club_1795470156237.jpg';
import coverHero from '../assets/images/gym_hero_training_1795465041275.jpg';
import coverHypertrophy from '../assets/images/routine_hypertrophy_barbell_1795470155058.jpg';
import coverStrength from '../assets/images/routine_strength_1795465041126.jpg';
import coverMobility from '../assets/images/routine_mobility_studio_1795470155738.jpg';
import coverCardio from '../assets/images/routine_cardio_hiit_1795465042190.jpg';

export interface PresetMediaOption {
  id: string;
  token: string;
  label: string;
  src: string;
}

export const PRESET_AVATARS: PresetMediaOption[] = [
  { id: 'iron', token: 'preset:iron', label: 'Hierro Alba', src: avatarIron },
  { id: 'runner', token: 'preset:runner', label: 'Velocista', src: avatarRunner },
  { id: 'kettlebell', token: 'preset:kettlebell', label: 'Kettlebell', src: avatarKettlebell },
  { id: 'barbell', token: 'preset:barbell', label: 'Barra Olímpica', src: avatarBarbell },
  { id: 'emblem', token: 'preset:emblem', label: 'Emblema Club', src: avatarEmblem },
];

export const PRESET_COVERS: PresetMediaOption[] = [
  { id: 'club', token: 'preset:cover-club', label: 'Club Alba', src: coverClub },
  { id: 'hero', token: 'preset:cover-hero', label: 'Zona Racks', src: coverHero },
  { id: 'hypertrophy', token: 'preset:cover-hypertrophy', label: 'Hipertrofia', src: coverHypertrophy },
  { id: 'strength', token: 'preset:cover-strength', label: 'Fuerza Máxima', src: coverStrength },
  { id: 'mobility', token: 'preset:cover-mobility', label: 'Movilidad Studio', src: coverMobility },
  { id: 'cardio', token: 'preset:cover-cardio', label: 'HIIT & Track', src: coverCardio },
];

const PRESET_MAP: Record<string, string> = Object.fromEntries([
  ...PRESET_AVATARS.map((a) => [a.token, a.src]),
  ...PRESET_COVERS.map((c) => [c.token, c.src]),
]);

export const STORY_GRADIENTS = [
  { id: 'ember', label: 'Naranja Alba', className: 'bg-gradient-to-br from-[#F04E23] via-[#B83214] to-[#111315]' },
  { id: 'obsidian', label: 'Obsidiana', className: 'bg-gradient-to-br from-[#1B1F27] via-[#111315] to-[#050608]' },
  { id: 'emerald', label: 'Elite Emerald', className: 'bg-gradient-to-br from-emerald-600 via-teal-800 to-[#0B1210]' },
  { id: 'steel', label: 'Acero Azul', className: 'bg-gradient-to-br from-sky-700 via-slate-800 to-[#0B0F17]' },
  { id: 'gold', label: 'Oro Racha', className: 'bg-gradient-to-br from-amber-600 via-orange-700 to-[#1A1008]' },
] as const;

export function getStoryGradientClass(id?: string): string {
  return (
    STORY_GRADIENTS.find((g) => g.id === id)?.className ||
    STORY_GRADIENTS[0].className
  );
}

export function resolveMediaSrc(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (PRESET_MAP[val]) return PRESET_MAP[val];
  if (val.startsWith('https://')) return val;
  if (
    val.startsWith('data:image/') ||
    val.startsWith('data:video/') ||
    val.startsWith('data:audio/')
  ) {
    return val;
  }
  return '';
}

export function isValidMediaTokenOrUrl(val: string, maxBytes: number): boolean {
  if (!val) return true;
  if (/^preset:[a-z0-9_\-]+$/.test(val) && val.length <= 40) return true;
  if (val.startsWith('https://') && val.length <= 300) return true;
  if (
    (val.startsWith('data:image/') ||
      val.startsWith('data:video/') ||
      val.startsWith('data:audio/')) &&
    val.length >= 16 &&
    val.length <= maxBytes
  ) {
    return true;
  }
  return false;
}

export function sanitizeStoredMediaUrl(raw: string, maxBytes: number): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^preset:[a-z0-9_\-]+$/.test(trimmed) && PRESET_MAP[trimmed]) {
    return trimmed;
  }
  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') {
        return parsed.toString().slice(0, 300);
      }
    } catch {
      return '';
    }
  }
  if (
    (trimmed.startsWith('data:image/') ||
      trimmed.startsWith('data:video/') ||
      trimmed.startsWith('data:audio/')) &&
    trimmed.length <= maxBytes
  ) {
    return trimmed;
  }
  return '';
}

export interface ParsedEmbedVideo {
  kind: 'youtube' | 'vimeo' | 'video';
  src: string;
  videoId?: string;
}

export function extractYouTubeId(rawUrl: string): string | null {
  const clean = (rawUrl || '').trim();
  if (!clean.startsWith('https://')) return null;
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('youtube.com') && host !== 'youtu.be' && !host.includes('youtube-nocookie.com')) {
      return null;
    }
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
    return /^[a-zA-Z0-9_\-]{6,20}$/.test(videoId) ? videoId : null;
  } catch {
    return null;
  }
}

export function getVideoPreviewThumbnail(rawUrl: string): string | null {
  const ytId = extractYouTubeId(rawUrl);
  if (ytId) {
    return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  }
  return null;
}

export function isDirectVideoStream(rawUrl: string): boolean {
  const clean = (rawUrl || '').trim();
  if (!clean) return false;
  if (clean.startsWith('data:video/')) return true;
  if (!clean.startsWith('https://')) return false;
  return /\.(mp4|webm|ogg|m4v|mov)(\?.*)?$/i.test(clean);
}

export function parseEmbedVideoUrl(rawUrl: string): ParsedEmbedVideo | null {
  const clean = (rawUrl || '').trim();
  if (!clean) return null;
  if (clean.startsWith('data:video/')) {
    return { kind: 'video', src: clean };
  }
  if (!clean.startsWith('https://')) return null;
  try {
    const parsed = new URL(clean);
    const ytId = extractYouTubeId(clean);
    if (ytId) {
      return {
        kind: 'youtube',
        src: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1`,
        videoId: ytId,
      };
    }

    const host = parsed.hostname.toLowerCase();
    if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
      const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
      if (match?.[1]) {
        return {
          kind: 'vimeo',
          src: `https://player.vimeo.com/video/${match[1]}?dnt=1`,
          videoId: match[1],
        };
      }
    }

    return { kind: 'video', src: parsed.toString() };
  } catch {
    return null;
  }
}

const ALLOWED_UPLOAD_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function estimateDataUrlBinaryBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export async function compressImageFile(
  file: File,
  options: {
    maxWidth?: number;
    maxHeight?: number;
    maxBytes?: number;
    quality?: number;
    outputFormat?: 'auto' | 'image/jpeg';
  } = {}
): Promise<string> {
  if (!ALLOWED_UPLOAD_IMAGE_MIMES.has(file.type)) {
    throw new Error('Selecciona una imagen válida en formato JPG, PNG o WebP.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('La imagen original es demasiado grande (máximo 15 MB).');
  }

  const maxWidth = options.maxWidth ?? 1080;
  const maxHeight = options.maxHeight ?? 1080;
  const maxBytes = options.maxBytes ?? 220_000;
  const outputFormat = options.outputFormat ?? 'auto';
  let quality = options.quality ?? 0.82;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      image.src = objectUrl;
    });

    const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
    let targetW = Math.max(1, Math.round(img.width * scale));
    let targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Tu navegador no pudo procesar la imagen.');
    }

    const fitsLimit = (url: string) =>
      outputFormat === 'image/jpeg'
        ? estimateDataUrlBinaryBytes(url) <= maxBytes
        : url.length <= maxBytes;

    for (let attempt = 0; attempt < 6; attempt++) {
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      let dataUrl: string;
      if (outputFormat === 'image/jpeg') {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      } else {
        const webpData = canvas.toDataURL('image/webp', quality);
        dataUrl = webpData.startsWith('data:image/webp')
          ? webpData
          : canvas.toDataURL('image/jpeg', quality);
      }

      if (fitsLimit(dataUrl)) {
        return dataUrl;
      }
      quality = Math.max(0.45, quality - 0.1);
      targetW = Math.max(320, Math.round(targetW * 0.85));
      targetH = Math.max(240, Math.round(targetH * 0.85));
    }

    const finalUrl = canvas.toDataURL('image/jpeg', 0.45);
    if (!fitsLimit(finalUrl)) {
      throw new Error('La imagen aún excede el tamaño permitido incluso tras comprimir.');
    }
    return finalUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function blobToDataUrl(blob: Blob, maxBytes: number): Promise<string> {
  const result = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo multimedia.'));
    reader.readAsDataURL(blob);
  });
  if (result.length > maxBytes) {
    throw new Error('El archivo excede el tamaño máximo permitido para publicación directa.');
  }
  return result;
}

export async function prepareVideoUpload(
  file: File,
  maxBytes = 500_000
): Promise<string> {
  if (!file.type.startsWith('video/')) {
    throw new Error('Selecciona un archivo de video válido (MP4 o WebM).');
  }

  // If already compact (< 360 KB raw -> ~480 KB base64), read directly
  if (file.size <= Math.floor(maxBytes * 0.72)) {
    return blobToDataUrl(file, maxBytes);
  }

  // Try lightweight in-browser recompression (max 8 seconds, 480px)
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Tu navegador no permite comprimir videos pesados. Sube un clip ligero (<350 KB) o pega un enlace https:// (YouTube/MP4).'
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('No se pudo abrir el archivo de video.'));
    });

    const maxSide = 420;
    const scale = Math.min(1, maxSide / (video.videoWidth || 420), maxSide / (video.videoHeight || 420));
    const width = Math.max(160, Math.round((video.videoWidth || 360) * scale));
    const height = Math.max(160, Math.round((video.videoHeight || 360) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const captureFn = (canvas as unknown as { captureStream?: (fps?: number) => MediaStream }).captureStream;

    if (!ctx || typeof captureFn !== 'function') {
      throw new Error(
        'Para videos pesados usa un enlace https:// (YouTube/Shorts/MP4) o un clip corto menor a 350 KB.'
      );
    }

    const stream = captureFn.call(canvas, 20);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : '';

    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 260_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    });

    recorder.start(250);
    await video.play();

    let rafId = 0;
    const maxDurationMs = Math.min(8500, Math.max(1500, (video.duration || 8) * 1000));
    const startMs = performance.now();

    await new Promise<void>((resolve) => {
      const drawFrame = () => {
        if (video.paused || video.ended || performance.now() - startMs >= maxDurationMs) {
          resolve();
          return;
        }
        ctx.drawImage(video, 0, 0, width, height);
        rafId = requestAnimationFrame(drawFrame);
      };
      drawFrame();
    });

    cancelAnimationFrame(rafId);
    video.pause();
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((t) => t.stop());

    const compressedBlob = await donePromise;
    return await blobToDataUrl(compressedBlob, maxBytes);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
