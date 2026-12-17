import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../firebase';
import { SCHEMA_BOUNDS } from '../types';

export type StorageMediaCategory =
  | 'public_photo'
  | 'private_photo'
  | 'food_scan'
  | 'video'
  | 'private_video'
  | 'audio'
  | 'private_audio'
  | 'dm'
  | 'document'
  | 'posts'
  | 'stories'
  | 'comments'
  | 'avatars'
  | 'covers';

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm']);
const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4']);
const ALLOWED_DOCUMENT_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const SAFE_CONV_ID_RE = /^[a-zA-Z0-9_\-]+__[a-zA-Z0-9_\-]+$/;

function dataUrlToBlob(dataUrl: string): { blob: Blob; contentType: string } | null {
  if (!dataUrl.startsWith('data:')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(5, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const contentType = header.split(';')[0] || 'application/octet-stream';
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: contentType }), contentType };
  } catch {
    return null;
  }
}

function extForMime(contentType: string): string {
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/webp') return 'webp';
  if (contentType === 'image/jpeg') return 'jpg';
  if (contentType === 'video/webm') return 'webm';
  if (contentType === 'video/mp4') return 'mp4';
  if (contentType === 'audio/ogg') return 'ogg';
  if (contentType === 'audio/mp4') return 'm4a';
  if (contentType === 'audio/webm') return 'webm';
  if (contentType === 'application/pdf') return 'pdf';
  if (contentType === 'text/plain') return 'txt';
  return 'bin';
}

function validateUploadPayload(
  blob: Blob,
  contentType: string,
  category: StorageMediaCategory
): void {
  const normalizedMime = contentType.split(';')[0].trim().toLowerCase();

  if (category === 'document') {
    if (!ALLOWED_DOCUMENT_MIMES.has(normalizedMime)) {
      throw new Error('Documento no permitido. Usa PDF, TXT o imagen PNG/JPG/WebP.');
    }
    if (blob.size <= 0 || blob.size > MAX_DOCUMENT_BYTES) {
      throw new Error('El documento supera el límite máximo de 5 MB en Storage.');
    }
    return;
  }

  if (ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    if (blob.size > SCHEMA_BOUNDS.MAX_STORAGE_IMAGE_BYTES) {
      throw new Error('La imagen supera el límite máximo de 2 MB en Storage.');
    }
    return;
  }
  if (ALLOWED_VIDEO_MIMES.has(normalizedMime)) {
    if (blob.size > SCHEMA_BOUNDS.MAX_STORAGE_VIDEO_BYTES) {
      throw new Error('El video supera el límite máximo de 8 MB en Storage.');
    }
    return;
  }
  if (ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
    if (blob.size > SCHEMA_BOUNDS.MAX_STORAGE_AUDIO_BYTES) {
      throw new Error('La nota de voz supera el límite máximo de 250 KB.');
    }
    return;
  }
  throw new Error('Tipo de archivo no permitido por las políticas de seguridad de Alba Fitness.');
}

export function buildStorageObjectPath(params: {
  uid: string;
  category: StorageMediaCategory;
  ext: string;
  conversationId?: string;
}): string {
  const { uid, category, ext, conversationId } = params;
  const rand = Math.random().toString(36).slice(2, 8);
  const fileName = `${Date.now().toString(36)}-${rand}.${ext}`;

  switch (category) {
    case 'public_photo':
      return `users/${uid}/public/photos/${fileName}`;
    case 'private_photo':
      return `users/${uid}/private/photos/${fileName}`;
    case 'food_scan':
      return `users/${uid}/food-scans/${fileName}`;
    case 'video':
      return `users/${uid}/public/videos/${fileName}`;
    case 'private_video':
      return `users/${uid}/private/videos/${fileName}`;
    case 'audio':
      return `users/${uid}/audios/${fileName}`;
    case 'private_audio':
      return `users/${uid}/private/audios/${fileName}`;
    case 'document':
      return `users/${uid}/private/documents/${fileName}`;
    case 'dm':
      if (conversationId && SAFE_CONV_ID_RE.test(conversationId)) {
        return `conversations/${conversationId}/media/${fileName}`;
      }
      return `users/${uid}/dm/${fileName}`;
    default:
      return `users/${uid}/${category}/${fileName}`;
  }
}

/**
 * Uploads compressed/validated media data URL or File to Firebase Storage under classified strict paths.
 * Enforces exact client-side limits matching storage.rules (images <= 2 MB, videos <= 8 MB, audio <= 250 KB, docs <= 5 MB).
 */
export async function uploadMediaWithFallback(params: {
  uid: string;
  category: StorageMediaCategory;
  mediaSource: string | File;
  conversationId?: string;
  fallbackDataUrl?: string;
  fallbackMaxLen?: number;
}): Promise<string> {
  const {
    uid,
    category,
    mediaSource,
    conversationId,
    fallbackDataUrl,
    fallbackMaxLen = 280_000,
  } = params;

  if (typeof mediaSource === 'string' && !mediaSource.startsWith('data:')) {
    return mediaSource;
  }

  let blob: Blob;
  let contentType: string;

  if (typeof mediaSource === 'string') {
    const parsed = dataUrlToBlob(mediaSource);
    if (!parsed) {
      throw new Error('Formato multimedia inválido para subir.');
    }
    blob = parsed.blob;
    contentType = parsed.contentType;
  } else {
    blob = mediaSource;
    contentType = mediaSource.type || 'application/octet-stream';
  }

  validateUploadPayload(blob, contentType, category);

  const normalizedMime = contentType.split(';')[0].trim().toLowerCase();
  const ext = extForMime(normalizedMime);
  const path = buildStorageObjectPath({ uid, category, ext, conversationId });

  try {
    const storageRef = ref(storage, path);
    const snap = await uploadBytes(storageRef, blob, { contentType: normalizedMime });
    return await getDownloadURL(snap.ref);
  } catch {
    const fallback = typeof mediaSource === 'string' ? mediaSource : fallbackDataUrl || '';
    if (fallback && fallback.length <= fallbackMaxLen) {
      return fallback;
    }
    throw new Error(
      'No se pudo subir el archivo multimedia a la nube. Verifica tu membresía o que el archivo cumpla los límites permitidos.'
    );
  }
}
