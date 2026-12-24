import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { getAdminFirestore } from '../firebaseAdmin.js';
import { withInFlightGuard, withUserLock } from './quotaAndGuards.js';

const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const MAX_TTS_TEXT_CHARS = 2500;

export const TTS_MAX_REQUESTS_PER_MINUTE = 12;
export const TTS_MAX_REQUESTS_PER_DAY = 60;
export const TTS_MAX_CHARS_PER_DAY = 60_000;
const TTS_MINUTE_WINDOW_MS = 60_000;

interface PersistedTtsQuotaRecord {
  uid: string;
  minuteTimestampsMs: number[];
  dayKey: string;
  dayRequests: number;
  dayChars: number;
  updatedAtMs: number;
}

export interface CoachTtsQuotaDecision {
  allowed: boolean;
  blockedBy?: 'minute' | 'daily' | 'daily_chars';
  retryAfterSeconds?: number;
  resetsAtIso: string;
  remainingRequestsToday: number;
  remainingCharsToday: number;
  minuteUsed: number;
  minuteLimit: number;
  message?: string;
}

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(nowMs: number): string {
  const d = new Date(nowMs);
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0)
  ).toISOString();
}

function getTtsQuotaFilePath(): string {
  const custom = (process.env.ALBA_TTS_QUOTA_STORE_PATH || '').trim();
  if (custom) return custom;
  return path.join(os.tmpdir(), 'alba-fitness-state', 'tts-quotas.json');
}

function readLocalTtsQuotaStore(): Record<string, PersistedTtsQuotaRecord> {
  const filePath = getTtsQuotaFilePath();
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, PersistedTtsQuotaRecord>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalTtsQuotaStore(store: Record<string, PersistedTtsQuotaRecord>): void {
  const filePath = getTtsQuotaFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(dir, 0o700);
    } catch {
      // Best-effort on filesystems without POSIX permissions
    }
  }
  const tmpFile = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(tmpFile, 0o600);
  } catch {
    // Best-effort
  }
  fs.renameSync(tmpFile, filePath);
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Best-effort
  }
}

export function resetCoachTtsQuotaForTests(): void {
  const filePath = getTtsQuotaFilePath();
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup error
  }
}

function evaluateAndMutateTtsState(
  state: PersistedTtsQuotaRecord,
  safeChars: number,
  nowMs: number
): { decision: CoachTtsQuotaDecision; mutated: boolean } {
  const dayKey = getUtcDayKey(nowMs);
  const resetsAtIso = getNextUtcMidnightIso(nowMs);

  const validTimestamps = Array.isArray(state.minuteTimestampsMs)
    ? state.minuteTimestampsMs.filter(
        (ts) => typeof ts === 'number' && Number.isFinite(ts) && nowMs - ts < TTS_MINUTE_WINDOW_MS
      )
    : [];
  state.minuteTimestampsMs = validTimestamps;

  if (state.dayKey !== dayKey) {
    state.dayKey = dayKey;
    state.dayRequests = 0;
    state.dayChars = 0;
  }

  if (state.minuteTimestampsMs.length >= TTS_MAX_REQUESTS_PER_MINUTE) {
    const oldest = state.minuteTimestampsMs[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + TTS_MINUTE_WINDOW_MS - nowMs) / 1000)
    );
    return {
      mutated: false,
      decision: {
        allowed: false,
        blockedBy: 'minute',
        retryAfterSeconds,
        resetsAtIso,
        remainingRequestsToday: Math.max(0, TTS_MAX_REQUESTS_PER_DAY - state.dayRequests),
        remainingCharsToday: Math.max(0, TTS_MAX_CHARS_PER_DAY - state.dayChars),
        minuteUsed: state.minuteTimestampsMs.length,
        minuteLimit: TTS_MAX_REQUESTS_PER_MINUTE,
        message: `Límite temporal de síntesis de voz alcanzado (${TTS_MAX_REQUESTS_PER_MINUTE}/min). Espera ${retryAfterSeconds}s o lee la respuesta en pantalla.`,
      },
    };
  }

  if (state.dayRequests >= TTS_MAX_REQUESTS_PER_DAY) {
    return {
      mutated: false,
      decision: {
        allowed: false,
        blockedBy: 'daily',
        resetsAtIso,
        remainingRequestsToday: 0,
        remainingCharsToday: Math.max(0, TTS_MAX_CHARS_PER_DAY - state.dayChars),
        minuteUsed: state.minuteTimestampsMs.length,
        minuteLimit: TTS_MAX_REQUESTS_PER_MINUTE,
        message: `Alcanzaste tu cuota diaria de síntesis de voz en servidor (${TTS_MAX_REQUESTS_PER_DAY} solicitudes/día). Se restablece a las 00:00 UTC.`,
      },
    };
  }

  if (state.dayChars + safeChars > TTS_MAX_CHARS_PER_DAY) {
    return {
      mutated: false,
      decision: {
        allowed: false,
        blockedBy: 'daily_chars',
        resetsAtIso,
        remainingRequestsToday: Math.max(0, TTS_MAX_REQUESTS_PER_DAY - state.dayRequests),
        remainingCharsToday: Math.max(0, TTS_MAX_CHARS_PER_DAY - state.dayChars),
        minuteUsed: state.minuteTimestampsMs.length,
        minuteLimit: TTS_MAX_REQUESTS_PER_MINUTE,
        message:
          'Alcanzaste el límite diario de caracteres para síntesis de voz en servidor. Puedes continuar leyendo las respuestas completas en pantalla.',
      },
    };
  }

  state.minuteTimestampsMs.push(nowMs);
  state.dayRequests += 1;
  state.dayChars += safeChars;
  state.updatedAtMs = nowMs;

  return {
    mutated: true,
    decision: {
      allowed: true,
      resetsAtIso,
      remainingRequestsToday: Math.max(0, TTS_MAX_REQUESTS_PER_DAY - state.dayRequests),
      remainingCharsToday: Math.max(0, TTS_MAX_CHARS_PER_DAY - state.dayChars),
      minuteUsed: state.minuteTimestampsMs.length,
      minuteLimit: TTS_MAX_REQUESTS_PER_MINUTE,
    },
  };
}

/**
 * Per-user sliding-window minute rate limiter + daily request & character quota
 * persisted transactionally in Firestore (`aiQuotaState/tts_${uid}`) for multi-instance
 * enforcement, with an atomic local JSON fallback (`ALBA_TTS_QUOTA_STORE_PATH`) across restarts.
 */
export async function consumeCoachTtsQuota(
  uid: string,
  charCount: number,
  nowMs = Date.now()
): Promise<CoachTtsQuotaDecision> {
  const safeUid = String(uid || '').trim();
  const safeChars = Math.max(1, Math.min(MAX_TTS_TEXT_CHARS, Math.round(charCount)));
  const dayKey = getUtcDayKey(nowMs);

  return withUserLock(`tts:${safeUid}`, async () => {
    const adminDb = getAdminFirestore();
    if (adminDb && !process.env.ALBA_TTS_QUOTA_STORE_PATH) {
      try {
        return await adminDb.runTransaction(async (tx) => {
          const ref = adminDb.collection('aiQuotaState').doc(`tts_${safeUid}`);
          const snap = await tx.get(ref);
          const current: PersistedTtsQuotaRecord = snap.exists
            ? (snap.data() as PersistedTtsQuotaRecord)
            : {
                uid: safeUid,
                minuteTimestampsMs: [],
                dayKey,
                dayRequests: 0,
                dayChars: 0,
                updatedAtMs: nowMs,
              };

          const { decision, mutated } = evaluateAndMutateTtsState(current, safeChars, nowMs);
          if (mutated) {
            tx.set(ref, current, { merge: true });
          }
          return decision;
        });
      } catch {
        // Fallback to atomic persistent file store when Admin Firestore is unavailable
      }
    }

    const store = readLocalTtsQuotaStore();
    const current: PersistedTtsQuotaRecord = store[safeUid] || {
      uid: safeUid,
      minuteTimestampsMs: [],
      dayKey,
      dayRequests: 0,
      dayChars: 0,
      updatedAtMs: nowMs,
    };

    const { decision, mutated } = evaluateAndMutateTtsState(current, safeChars, nowMs);
    if (mutated) {
      store[safeUid] = current;
      writeLocalTtsQuotaStore(store);
    }
    return decision;
  });
}

/**
 * Prevents concurrent overlapping Gemini TTS synthesis requests for the same user.
 */
export async function withCoachTtsConcurrencyGuard<T>(
  uid: string,
  fn: () => Promise<T>
): Promise<T> {
  const safeUid = String(uid || '').trim();
  return withInFlightGuard(safeUid, 'coach_tts', fn);
}

let cachedAudioClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (cachedAudioClient && cachedAudioClient.apiKey === apiKey) {
    return cachedAudioClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedAudioClient = { apiKey, client };
  return client;
}

export interface ServerTtsResult {
  mimeType: string;
  audioBase64: string;
  modelUsed: string;
}

/**
 * Generates Spanish WAV audio for Alba Coach responses using Gemini TTS (`v1beta` Interactions API).
 * Strictly server-side: never exposes GEMINI_API_KEY to clients.
 */
export async function synthesizeCoachSpeechWithGemini(
  rawText: string,
  voiceName = 'Kore'
): Promise<ServerTtsResult> {
  const client = getAudioGeminiClient();
  if (!client) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const cleanText = String(rawText || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TTS_TEXT_CHARS);

  if (!cleanText) {
    throw new Error('EMPTY_TTS_TEXT');
  }

  const interaction = (await client.interactions.create({
    model: TTS_MODEL,
    input: cleanText,
    response_format: { type: 'audio' } as unknown as Record<string, unknown>,
    store: false,
    generation_config: {
      speech_config: [{ language: 'es-ES', voice: voiceName }],
    } as unknown as Record<string, unknown>,
  } as Parameters<typeof client.interactions.create>[0])) as unknown as {
    output_audio?: { data?: string; mime_type?: string };
    outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
  };

  const directAudio = interaction?.output_audio;
  if (directAudio?.data) {
    return {
      mimeType: directAudio.mime_type || 'audio/wav',
      audioBase64: directAudio.data,
      modelUsed: TTS_MODEL,
    };
  }

  const outputAudio = (interaction?.outputs || []).find(
    (o) => o?.type === 'audio' && typeof o.data === 'string' && o.data.length > 0
  );
  if (outputAudio?.data) {
    return {
      mimeType: outputAudio.mime_type || 'audio/wav',
      audioBase64: outputAudio.data,
      modelUsed: TTS_MODEL,
    };
  }

  throw new Error('NO_AUDIO_DATA_RETURNED');
}
