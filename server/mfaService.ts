import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from './firebaseAdmin.js';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
// 32 unambiguous characters => 5 bits per char; 16 chars => 80 bits of entropy
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECOVERY_CODE_LENGTH = 16;
const RECOVERY_CODE_COUNT = 8;

const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW_STEPS = 1;
const PENDING_ENROLLMENT_TTL_MS = 15 * 60 * 1000;
export const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000;

const MFA_RATE_WINDOW_MS = 5 * 60 * 1000;
const MFA_MAX_FAILED_ATTEMPTS = 5;
const MFA_LOCKOUT_MS = 5 * 60 * 1000;
export const RECENT_MFA_WINDOW_MS = 5 * 60 * 1000;

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

export interface MfaPublicConfig {
  userId: string;
  enabled: boolean;
  totpEnabled: boolean;
  totpEnrolledAtMs?: number;
  biometricEnabled: boolean;
  biometricCredentialId?: string;
  biometricDeviceLabel?: string;
  biometricEnrolledAtMs?: number;
  recoveryCodesRemaining: number;
  requireOnSensitiveActions: boolean;
  updatedAtMs?: number;
}

export interface PersistedUserMfaRecord {
  userId: string;
  enabled: boolean;
  totpEnabled: boolean;
  totpCipherB64?: string;
  totpIvB64?: string;
  totpTagB64?: string;
  totpEnrolledAtMs?: number;
  pendingTotpCipherB64?: string;
  pendingTotpIvB64?: string;
  pendingTotpTagB64?: string;
  pendingTotpCreatedAtMs?: number;
  lastUsedTotpStep?: number;
  usedTotpSteps?: number[];
  recoveryCodeHashes?: string[];
  biometricEnabled: boolean;
  biometricCredentialId?: string;
  biometricPublicKeyB64?: string;
  biometricCounter?: number;
  biometricTransports?: string[];
  biometricDeviceType?: string;
  biometricBackedUp?: boolean;
  biometricDeviceLabel?: string;
  biometricEnrolledAtMs?: number;
  pendingWebAuthnChallenge?: string;
  pendingWebAuthnType?: 'register' | 'authenticate';
  pendingWebAuthnCreatedAtMs?: number;
  pendingWebAuthnRpId?: string;
  pendingWebAuthnOrigin?: string;
  requireOnSensitiveActions: boolean;
  failedAttempts?: number;
  firstFailedAttemptAtMs?: number;
  lockedUntilMs?: number;
  lastVerifiedAtMs?: number;
  lastVerifiedSessionStamp?: number;
  updatedAtMs: number;
}

export interface MfaTransactionContext {
  get: (uid: string) => Promise<PersistedUserMfaRecord | null>;
  set: (uid: string, record: PersistedUserMfaRecord) => Promise<void> | void;
  delete: (uid: string) => Promise<void> | void;
}

export interface MfaStoreAdapter {
  get: (uid: string) => Promise<PersistedUserMfaRecord | null>;
  set: (uid: string, record: PersistedUserMfaRecord) => Promise<void>;
  delete: (uid: string) => Promise<void>;
  runTransaction?: <T>(fn: (tx: MfaTransactionContext) => Promise<T>) => Promise<T>;
}

const mfaUserLocks = new Map<string, Promise<unknown>>();
let ephemeralDevKey: Buffer | null = null;
let loggedEphemeralWarning = false;

async function withMfaUserLock<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const prev = mfaUserLocks.get(uid) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queuedTail = prev.then(() => current, () => current);
  mfaUserLocks.set(uid, queuedTail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (mfaUserLocks.get(uid) === queuedTail) {
      mfaUserLocks.delete(uid);
    }
  }
}

export function getActiveMfaUserLockCount(): number {
  return mfaUserLocks.size;
}

/**
 * Recursively removes keys whose value is `undefined` before writing to Firestore
 * or strict test adapters so Firestore never rejects optional unset properties.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (
    value instanceof Date ||
    value instanceof Timestamp ||
    Buffer.isBuffer(value) ||
    ArrayBuffer.isView(value)
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefinedDeep(v);
    }
  }
  return out as T;
}

function getRawEnvMfaSecret(): string {
  const raw = (
    process.env.MFA_ENCRYPTION_SECRET ||
    process.env.MFA_TOTP_ENCRYPTION_KEY ||
    ''
  ).trim();
  if (
    !raw ||
    raw === 'MY_MFA_ENCRYPTION_SECRET' ||
    raw === 'CHANGE_ME' ||
    raw.length < 16
  ) {
    return '';
  }
  return raw;
}

export function isMfaEncryptionConfigured(): boolean {
  return getRawEnvMfaSecret().length > 0;
}

function resolveAes256Key(options?: { requireEnvSecret?: boolean }): Buffer {
  const envSecret = getRawEnvMfaSecret();
  if (envSecret) {
    const derived = crypto.hkdfSync(
      'sha256',
      Buffer.from(envSecret, 'utf8'),
      Buffer.from('alba-fitness-mfa-salt-v1', 'utf8'),
      Buffer.from('alba-fitness-mfa-totp-aes256gcm-v1', 'utf8'),
      32
    );
    return Buffer.from(derived);
  }

  const mustFailClosed = options?.requireEnvSecret || process.env.NODE_ENV === 'production';
  if (mustFailClosed) {
    throw new Error('MFA_NOT_CONFIGURED: MFA_ENCRYPTION_SECRET no configurado en el servidor.');
  }

  if (!ephemeralDevKey) {
    ephemeralDevKey = crypto.randomBytes(32);
    if (!loggedEphemeralWarning) {
      loggedEphemeralWarning = true;
      console.warn(
        '[MFA] MFA_ENCRYPTION_SECRET no configurado; usando clave efímera en memoria solo para desarrollo.'
      );
    }
  }
  return ephemeralDevKey;
}

function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const clean = (base32 || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function encryptTotpSecretForServer(
  uid: string,
  secretBase32: string,
  options?: { requireEnvSecret?: boolean }
): { cipherB64: string; ivB64: string; tagB64: string } {
  const key = resolveAes256Key(options);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`alba-mfa-totp:${uid}`, 'utf8'));
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(secretBase32, 'utf8')),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return {
    cipherB64: encrypted.toString('base64'),
    ivB64: iv.toString('base64'),
    tagB64: tag.toString('base64'),
  };
}

export function decryptTotpSecretOnServer(
  uid: string,
  payload: { cipherB64: string; ivB64: string; tagB64: string },
  options?: { requireEnvSecret?: boolean }
): string {
  const key = resolveAes256Key(options);
  const iv = Buffer.from(payload.ivB64, 'base64');
  const tag = Buffer.from(payload.tagB64, 'base64');
  const encrypted = Buffer.from(payload.cipherB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(`alba-mfa-totp:${uid}`, 'utf8'));
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

export function computeTotpCodeServer(secretBase32: string, counter: number): string {
  const keyBytes = decodeBase32(secretBase32);
  if (keyBytes.length === 0) {
    throw new Error('Secreto TOTP inválido.');
  }
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', keyBytes).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binCode % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

export function findMatchingTotpStep(
  secretBase32: string,
  userCode: string,
  nowMs = Date.now(),
  windowSteps = TOTP_WINDOW_STEPS
): { valid: boolean; matchedStep: number | null; currentStep: number } {
  const clean = (userCode || '').replace(/\D/g, '');
  const currentStep = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  if (clean.length !== TOTP_DIGITS) {
    return { valid: false, matchedStep: null, currentStep };
  }

  const candidateCleanBuf = Buffer.from(clean, 'utf8');
  let matchedStep: number | null = null;
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const step = currentStep + delta;
    const expected = computeTotpCodeServer(secretBase32, step);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      expectedBuf.length === candidateCleanBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateCleanBuf)
    ) {
      matchedStep = step;
    }
  }

  return {
    valid: matchedStep !== null,
    matchedStep,
    currentStep,
  };
}

export function buildTotpOtpAuthUriServer(accountEmail: string, secretBase32: string): string {
  const cleanLabel = encodeURIComponent(`Alba Fitness:${accountEmail || 'atleta'}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer: 'Alba Fitness',
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${cleanLabel}?${params.toString()}`;
}

export function formatTotpSecretForDisplayServer(secretBase32: string): string {
  return secretBase32.replace(/(.{4})/g, '$1 ').trim();
}

export function normalizeRecoveryCode(code: string): string {
  return (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Generates high-entropy single-use recovery codes.
 * Alphabet has 32 symbols (5 bits/symbol); 16 symbols = 80 bits of entropy per code.
 */
export function generateHighEntropyRecoveryCodes(
  count = RECOVERY_CODE_COUNT,
  length = RECOVERY_CODE_LENGTH
): string[] {
  const safeCount = Math.max(4, Math.min(12, count));
  const safeLength = Math.max(16, length);
  const codes: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const bytes = crypto.randomBytes(safeLength);
    let raw = '';
    for (let j = 0; j < safeLength; j++) {
      // 256 is an exact multiple of 32 => zero modulo bias
      raw += RECOVERY_ALPHABET[bytes[j] & 31];
    }
    const groups: string[] = [];
    for (let k = 0; k < raw.length; k += 4) {
      groups.push(raw.slice(k, k + 4));
    }
    codes.push(groups.join('-'));
  }
  return codes;
}

export function estimateRecoveryCodeEntropyBits(code: string): number {
  const normalized = normalizeRecoveryCode(code);
  return normalized.length * Math.log2(RECOVERY_ALPHABET.length);
}

function scryptAsync(
  password: string,
  salt: string,
  keylen: number,
  options: crypto.ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export function hashRecoveryCodeScrypt(code: string): string {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < 16) {
    throw new Error('El código de recuperación debe tener al menos 80 bits de entropía (16 caracteres).');
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derivedHex = crypto
    .scryptSync(normalized, saltHex, 32, SCRYPT_PARAMS)
    .toString('hex');
  return `scrypt:${SCRYPT_PARAMS.N}:${SCRYPT_PARAMS.r}:${SCRYPT_PARAMS.p}:${saltHex}:${derivedHex}`;
}

export async function hashRecoveryCodeScryptAsync(code: string): Promise<string> {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < 16) {
    throw new Error('El código de recuperación debe tener al menos 80 bits de entropía (16 caracteres).');
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derivedHex = (await scryptAsync(normalized, saltHex, 32, SCRYPT_PARAMS)).toString('hex');
  return `scrypt:${SCRYPT_PARAMS.N}:${SCRYPT_PARAMS.r}:${SCRYPT_PARAMS.p}:${saltHex}:${derivedHex}`;
}

function parseScryptHash(storedHash: string): {
  N: number;
  r: number;
  p: number;
  saltHex: string;
  expectedBuf: Buffer;
} | null {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return null;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const expectedHex = parts[5];
  if (
    !Number.isFinite(N) ||
    !Number.isFinite(r) ||
    !Number.isFinite(p) ||
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{64}$/i.test(expectedHex)
  ) {
    return null;
  }
  return { N, r, p, saltHex, expectedBuf: Buffer.from(expectedHex, 'hex') };
}

export function verifyRecoveryCodeScryptHash(candidateCode: string, storedHash: string): boolean {
  const normalized = normalizeRecoveryCode(candidateCode);
  if (normalized.length < 8) return false;
  const parsed = parseScryptHash(storedHash);
  if (!parsed) return false;
  const derivedBuf = crypto.scryptSync(normalized, parsed.saltHex, 32, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
  });
  return (
    derivedBuf.length === parsed.expectedBuf.length &&
    crypto.timingSafeEqual(derivedBuf, parsed.expectedBuf)
  );
}

export async function verifyRecoveryCodeScryptHashAsync(
  candidateCode: string,
  storedHash: string
): Promise<boolean> {
  const normalized = normalizeRecoveryCode(candidateCode);
  if (normalized.length < 8) return false;
  const parsed = parseScryptHash(storedHash);
  if (!parsed) return false;
  const derivedBuf = await scryptAsync(normalized, parsed.saltHex, 32, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
  });
  return (
    derivedBuf.length === parsed.expectedBuf.length &&
    crypto.timingSafeEqual(derivedBuf, parsed.expectedBuf)
  );
}

/**
 * Runs async `crypto.scrypt` recovery-code verification BEFORE opening a Firestore transaction
 * so transactions never block on CPU-intensive scrypt derivations. Inside the transaction,
 * the matched hash is checked and atomically removed from `existing.recoveryCodeHashes`.
 */
async function findMatchingRecoveryHashOutsideTransaction(
  uid: string,
  recoveryCode: string | undefined,
  nowMs: number,
  store: MfaStoreAdapter
): Promise<string | null> {
  if (!recoveryCode || recoveryCode.trim().length === 0) {
    return null;
  }
  const snapshot = await store.get(uid);
  if (!snapshot) return null;
  const limitErr = checkRateLimitError(snapshot, nowMs);
  if (limitErr) {
    throw new Error(limitErr);
  }
  const hashes = Array.isArray(snapshot.recoveryCodeHashes) ? snapshot.recoveryCodeHashes : [];
  for (const h of hashes) {
    if (await verifyRecoveryCodeScryptHashAsync(recoveryCode, h)) {
      return h;
    }
  }
  return null;
}

function getMfaStoreFilePath(): string {
  const custom = (process.env.ALBA_MFA_STORE_PATH || '').trim();
  if (custom) return custom;
  return path.join(os.tmpdir(), 'alba-fitness-state', 'mfa-secrets.json');
}

function readLocalMfaStore(): Record<string, PersistedUserMfaRecord> {
  const filePath = getMfaStoreFilePath();
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PersistedUserMfaRecord>) : {};
  } catch {
    return {};
  }
}

function writeLocalMfaStore(store: Record<string, PersistedUserMfaRecord>): void {
  const filePath = getMfaStoreFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, filePath);
}

export function createDefaultMfaStoreAdapter(): MfaStoreAdapter {
  const adminDb = getAdminFirestore();
  if (adminDb) {
    const buildFirestorePayload = (record: PersistedUserMfaRecord) =>
      stripUndefinedDeep({
        ...record,
        updatedAt: Timestamp.fromMillis(record.updatedAtMs),
      });

    return {
      get: async (uid: string) => {
        const snap = await adminDb.collection('userMfaSecrets').doc(uid).get();
        if (!snap.exists) return null;
        return snap.data() as PersistedUserMfaRecord;
      },
      set: async (uid: string, record: PersistedUserMfaRecord) => {
        await adminDb.collection('userMfaSecrets').doc(uid).set(buildFirestorePayload(record));
      },
      delete: async (uid: string) => {
        await adminDb.collection('userMfaSecrets').doc(uid).delete().catch(() => {});
        await adminDb
          .collection('users')
          .doc(uid)
          .collection('security')
          .doc('mfa')
          .delete()
          .catch(() => {});
      },
      runTransaction: async <T>(fn: (tx: MfaTransactionContext) => Promise<T>) => {
        return adminDb.runTransaction(async (fsTx) => {
          const secretRef = adminDb.collection('userMfaSecrets').doc.bind(adminDb.collection('userMfaSecrets'));
          return fn({
            get: async (uid: string) => {
              const snap = await fsTx.get(secretRef(uid));
              if (!snap.exists) return null;
              return snap.data() as PersistedUserMfaRecord;
            },
            set: (uid: string, record: PersistedUserMfaRecord) => {
              fsTx.set(secretRef(uid), buildFirestorePayload(record));
            },
            delete: (uid: string) => {
              fsTx.delete(secretRef(uid));
            },
          });
        });
      },
    };
  }

  // Production must NEVER silently fall back to ephemeral /tmp storage
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'MFA_NOT_CONFIGURED: Firebase Admin SDK no configurado en producción; el almacenamiento local en /tmp está deshabilitado.'
    );
  }

  return {
    get: async (uid: string) => {
      const store = readLocalMfaStore();
      return store[uid] ? { ...store[uid] } : null;
    },
    set: async (uid: string, record: PersistedUserMfaRecord) => {
      const clean = stripUndefinedDeep(record);
      const store = readLocalMfaStore();
      store[uid] = { ...clean };
      writeLocalMfaStore(store);
    },
    delete: async (uid: string) => {
      const store = readLocalMfaStore();
      delete store[uid];
      writeLocalMfaStore(store);
    },
    runTransaction: async <T>(fn: (tx: MfaTransactionContext) => Promise<T>) => {
      return withMfaUserLock('__local_mfa_file__', () =>
        fn({
          get: async (uid: string) => {
            const store = readLocalMfaStore();
            return store[uid] ? { ...store[uid] } : null;
          },
          set: (uid: string, record: PersistedUserMfaRecord) => {
            const clean = stripUndefinedDeep(record);
            const store = readLocalMfaStore();
            store[uid] = { ...clean };
            writeLocalMfaStore(store);
          },
          delete: (uid: string) => {
            const store = readLocalMfaStore();
            delete store[uid];
            writeLocalMfaStore(store);
          },
        })
      );
    },
  };
}

/**
 * Executes an atomic per-user MFA mutation.
 * Uses distributed `store.runTransaction` directly when provided (Firestore Admin in production)
 * without holding in-memory mutex state across instances.
 */
async function runMfaTransaction<T>(
  store: MfaStoreAdapter,
  uid: string,
  fn: (tx: MfaTransactionContext) => Promise<T>
): Promise<T> {
  if (typeof store.runTransaction === 'function') {
    return store.runTransaction(fn);
  }

  return withMfaUserLock(uid, () =>
    fn({
      get: (targetUid) => store.get(targetUid),
      set: (targetUid, record) => store.set(targetUid, stripUndefinedDeep(record)),
      delete: (targetUid) => store.delete(targetUid),
    })
  );
}

function buildEmptyRecord(uid: string, nowMs = Date.now()): PersistedUserMfaRecord {
  return {
    userId: uid,
    enabled: false,
    totpEnabled: false,
    biometricEnabled: false,
    requireOnSensitiveActions: true,
    recoveryCodeHashes: [],
    usedTotpSteps: [],
    updatedAtMs: nowMs,
  };
}

/**
 * Projects ONLY non-secret MFA status metadata safe to return to the authenticated client.
 * Never includes totpCipherB64, totpIvB64, totpTagB64, pending secrets, WebAuthn public keys,
 * pending challenges, or recovery hashes.
 */
export function toPublicMfaConfig(
  uid: string,
  record: PersistedUserMfaRecord | null
): MfaPublicConfig {
  if (!record) {
    return {
      userId: uid,
      enabled: false,
      totpEnabled: false,
      biometricEnabled: false,
      recoveryCodesRemaining: 0,
      requireOnSensitiveActions: true,
    };
  }

  const totpEnabled = Boolean(
    record.totpEnabled && record.totpCipherB64 && record.totpIvB64 && record.totpTagB64
  );
  const biometricEnabled = Boolean(
    record.biometricEnabled && record.biometricCredentialId && record.biometricPublicKeyB64
  );
  const enabled = Boolean(record.enabled && (totpEnabled || biometricEnabled));

  return stripUndefinedDeep({
    userId: uid,
    enabled,
    totpEnabled,
    totpEnrolledAtMs: totpEnabled ? record.totpEnrolledAtMs : undefined,
    biometricEnabled,
    biometricCredentialId: biometricEnabled ? record.biometricCredentialId : '',
    biometricDeviceLabel: biometricEnabled ? record.biometricDeviceLabel || '' : '',
    biometricEnrolledAtMs: biometricEnabled ? record.biometricEnrolledAtMs : undefined,
    recoveryCodesRemaining: Array.isArray(record.recoveryCodeHashes)
      ? record.recoveryCodeHashes.length
      : 0,
    requireOnSensitiveActions:
      typeof record.requireOnSensitiveActions === 'boolean'
        ? record.requireOnSensitiveActions
        : true,
    updatedAtMs: record.updatedAtMs,
  });
}

function checkRateLimitError(record: PersistedUserMfaRecord, nowMs: number): string | null {
  if (typeof record.lockedUntilMs === 'number' && nowMs < record.lockedUntilMs) {
    const waitSec = Math.max(1, Math.ceil((record.lockedUntilMs - nowMs) / 1000));
    return `MFA_RATE_LIMIT: Demasiados intentos fallidos de 2FA. Espera ${waitSec}s antes de intentar de nuevo.`;
  }
  return null;
}

function buildRecordWithFailedAttempt(
  record: PersistedUserMfaRecord,
  nowMs: number,
  extraPatch: Partial<PersistedUserMfaRecord> = {}
): PersistedUserMfaRecord {
  const withinWindow =
    typeof record.firstFailedAttemptAtMs === 'number' &&
    nowMs - record.firstFailedAttemptAtMs <= MFA_RATE_WINDOW_MS;
  const nextCount = withinWindow ? (record.failedAttempts || 0) + 1 : 1;
  const nextFirst = withinWindow ? record.firstFailedAttemptAtMs : nowMs;
  const nextLockedUntil = nextCount >= MFA_MAX_FAILED_ATTEMPTS ? nowMs + MFA_LOCKOUT_MS : undefined;

  const base: PersistedUserMfaRecord = {
    ...record,
    ...extraPatch,
    failedAttempts: nextCount,
    firstFailedAttemptAtMs: nextFirst,
    updatedAtMs: nowMs,
  };
  if (nextLockedUntil !== undefined) {
    base.lockedUntilMs = nextLockedUntil;
  } else {
    delete base.lockedUntilMs;
  }
  return stripUndefinedDeep(base);
}

function clearLockoutFields(record: PersistedUserMfaRecord): PersistedUserMfaRecord {
  const copy: PersistedUserMfaRecord = { ...record, failedAttempts: 0 };
  delete copy.firstFailedAttemptAtMs;
  delete copy.lockedUntilMs;
  return copy;
}

function clearPendingTotpFields(record: PersistedUserMfaRecord): PersistedUserMfaRecord {
  const copy: PersistedUserMfaRecord = { ...record };
  delete copy.pendingTotpCipherB64;
  delete copy.pendingTotpIvB64;
  delete copy.pendingTotpTagB64;
  delete copy.pendingTotpCreatedAtMs;
  return copy;
}

function clearPendingWebAuthnFields(record: PersistedUserMfaRecord): PersistedUserMfaRecord {
  const copy: PersistedUserMfaRecord = { ...record };
  delete copy.pendingWebAuthnChallenge;
  delete copy.pendingWebAuthnType;
  delete copy.pendingWebAuthnCreatedAtMs;
  delete copy.pendingWebAuthnRpId;
  delete copy.pendingWebAuthnOrigin;
  return copy;
}

function clearActiveTotpFields(record: PersistedUserMfaRecord): PersistedUserMfaRecord {
  const copy = clearPendingTotpFields(record);
  delete copy.totpCipherB64;
  delete copy.totpIvB64;
  delete copy.totpTagB64;
  delete copy.totpEnrolledAtMs;
  delete copy.lastUsedTotpStep;
  return {
    ...copy,
    totpEnabled: false,
    usedTotpSteps: [],
    recoveryCodeHashes: [],
  };
}

function clearActiveBiometricFields(record: PersistedUserMfaRecord): PersistedUserMfaRecord {
  const copy = clearPendingWebAuthnFields(record);
  delete copy.biometricCredentialId;
  delete copy.biometricPublicKeyB64;
  delete copy.biometricCounter;
  delete copy.biometricTransports;
  delete copy.biometricDeviceType;
  delete copy.biometricBackedUp;
  delete copy.biometricDeviceLabel;
  delete copy.biometricEnrolledAtMs;
  return {
    ...copy,
    biometricEnabled: false,
  };
}

function validateAndConsumeTotpStep(
  secretBase32: string,
  code: string,
  record: PersistedUserMfaRecord,
  nowMs: number
):
  | { ok: true; matchedStep: number; nextUsedSteps: number[] }
  | { ok: false; reason: 'invalid' | 'replayed' } {
  const match = findMatchingTotpStep(secretBase32, code, nowMs, TOTP_WINDOW_STEPS);
  if (!match.valid || match.matchedStep === null) {
    return { ok: false, reason: 'invalid' };
  }

  const prevUsed = Array.isArray(record.usedTotpSteps) ? record.usedTotpSteps : [];
  const lastStep = typeof record.lastUsedTotpStep === 'number' ? record.lastUsedTotpStep : -1;
  if (match.matchedStep <= lastStep || prevUsed.includes(match.matchedStep)) {
    return { ok: false, reason: 'replayed' };
  }

  const minKeptStep = match.currentStep - 10;
  const nextUsedSteps = [...prevUsed.filter((s) => s >= minKeptStep), match.matchedStep].slice(-12);
  return { ok: true, matchedStep: match.matchedStep, nextUsedSteps };
}

function withSessionStamp(
  record: PersistedUserMfaRecord,
  sessionStamp: number | undefined
): PersistedUserMfaRecord {
  const copy: PersistedUserMfaRecord = { ...record };
  if (typeof sessionStamp === 'number' && Number.isFinite(sessionStamp)) {
    copy.lastVerifiedSessionStamp = sessionStamp;
  } else {
    delete copy.lastVerifiedSessionStamp;
  }
  return copy;
}

/**
 * Shared validation helper used by `disableTotpForUser`, `deleteMfaRecordForUser`, and
 * `authorizeBiometricEnrollmentInTx`. Recovery codes must be pre-verified via async
 * `crypto.scrypt` outside the transaction and matched atomically against `recoveryCodeHashes`.
 */
function validateTotpOrRecoveryChallenge(params: {
  uid: string;
  existing: PersistedUserMfaRecord;
  totpCode?: string;
  recoveryCode?: string;
  preMatchedRecoveryHash?: string | null;
  nowMs: number;
  requireEnvSecret?: boolean;
  actionLabel: string;
}):
  | {
      ok: true;
      matchedStep?: number;
      nextUsedSteps?: number[];
      remainingRecoveryHashes?: string[];
    }
  | {
      ok: false;
      recordFailureAttempt: boolean;
      errorMessage: string;
    } {
  const {
    uid,
    existing,
    totpCode,
    recoveryCode,
    preMatchedRecoveryHash,
    nowMs,
    requireEnvSecret,
    actionLabel,
  } = params;

  if (totpCode && totpCode.trim().length > 0) {
    if (!existing.totpCipherB64 || !existing.totpIvB64 || !existing.totpTagB64) {
      return {
        ok: false,
        recordFailureAttempt: false,
        errorMessage: 'MFA_NOT_ENROLLED: Secreto TOTP no disponible.',
      };
    }
    const secretBase32 = decryptTotpSecretOnServer(
      uid,
      {
        cipherB64: existing.totpCipherB64,
        ivB64: existing.totpIvB64,
        tagB64: existing.totpTagB64,
      },
      { requireEnvSecret }
    );
    const stepResult = validateAndConsumeTotpStep(secretBase32, totpCode, existing, nowMs);
    if (stepResult.ok === false) {
      return {
        ok: false,
        recordFailureAttempt: true,
        errorMessage:
          stepResult.reason === 'replayed'
            ? 'MFA_CODE_REPLAYED: Este código ya fue usado. Espera al siguiente código.'
            : `MFA_INVALID_CODE: Código TOTP inválido para ${actionLabel}.`,
      };
    }
    return {
      ok: true,
      matchedStep: stepResult.matchedStep,
      nextUsedSteps: stepResult.nextUsedSteps,
    };
  }

  if (recoveryCode && recoveryCode.trim().length > 0) {
    const hashes = Array.isArray(existing.recoveryCodeHashes) ? existing.recoveryCodeHashes : [];
    const matchedIndex = preMatchedRecoveryHash ? hashes.indexOf(preMatchedRecoveryHash) : -1;
    if (matchedIndex === -1) {
      return {
        ok: false,
        recordFailureAttempt: true,
        errorMessage: 'MFA_INVALID_RECOVERY: Código de respaldo inválido.',
      };
    }
    return {
      ok: true,
      remainingRecoveryHashes: hashes.filter((_, idx) => idx !== matchedIndex),
    };
  }

  return {
    ok: false,
    recordFailureAttempt: false,
    errorMessage: `MFA_REAUTH_REQUIRED: Ingresa un código TOTP válido o un código de recuperación para ${actionLabel}.`,
  };
}

type TxOutcome<T> = { ok: true; value: T } | { ok: false; errorMessage: string };

export async function getMfaStatusForUser(
  uid: string,
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<MfaPublicConfig> {
  const existing = await store.get(uid);
  return toPublicMfaConfig(uid, existing);
}

export function isSessionRecentMfaMatch(
  record: PersistedUserMfaRecord | null | undefined,
  sessionStamp: number | undefined,
  requireSessionMatch = false
): boolean {
  if (sessionStamp === undefined || !Number.isFinite(sessionStamp)) {
    return !requireSessionMatch;
  }
  return (
    typeof record?.lastVerifiedSessionStamp === 'number' &&
    record.lastVerifiedSessionStamp === sessionStamp
  );
}

export async function verifyRecentMfaForUser(
  params: {
    uid: string;
    nowMs?: number;
    maxAgeMs?: number;
    sessionStamp?: number;
    requireSessionMatch?: boolean;
    mandatory?: boolean;
    requireWhenEnabled?: boolean;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  allowed: boolean;
  reason: 'mfa_not_required' | 'verified_recently' | 'mfa_required';
  config: MfaPublicConfig;
  lastVerifiedAtMs?: number;
  lastVerifiedSessionStamp?: number;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const maxAgeMs = params.maxAgeMs ?? RECENT_MFA_WINDOW_MS;
  const existing = await store.get(params.uid);
  const config = toPublicMfaConfig(params.uid, existing);

  if (params.mandatory && !config.enabled) {
    return {
      allowed: false,
      reason: 'mfa_required',
      config,
      lastVerifiedAtMs: existing?.lastVerifiedAtMs,
      lastVerifiedSessionStamp: existing?.lastVerifiedSessionStamp,
    };
  }

  if (!params.mandatory && !config.enabled) {
    return {
      allowed: true,
      reason: 'mfa_not_required',
      config,
      lastVerifiedAtMs: existing?.lastVerifiedAtMs,
      lastVerifiedSessionStamp: existing?.lastVerifiedSessionStamp,
    };
  }

  if (
    !params.mandatory &&
    !params.requireWhenEnabled &&
    !config.requireOnSensitiveActions
  ) {
    return {
      allowed: true,
      reason: 'mfa_not_required',
      config,
      lastVerifiedAtMs: existing?.lastVerifiedAtMs,
      lastVerifiedSessionStamp: existing?.lastVerifiedSessionStamp,
    };
  }

  const lastVerified = existing?.lastVerifiedAtMs;
  const isRecent =
    typeof lastVerified === 'number' &&
    nowMs >= lastVerified &&
    nowMs - lastVerified <= maxAgeMs;
  const sessionMatches = isSessionRecentMfaMatch(
    existing,
    params.sessionStamp,
    params.requireSessionMatch
  );

  if (isRecent && sessionMatches) {
    return {
      allowed: true,
      reason: 'verified_recently',
      config,
      lastVerifiedAtMs: lastVerified,
      lastVerifiedSessionStamp: existing?.lastVerifiedSessionStamp,
    };
  }

  return {
    allowed: false,
    reason: 'mfa_required',
    config,
    lastVerifiedAtMs: lastVerified,
    lastVerifiedSessionStamp: existing?.lastVerifiedSessionStamp,
  };
}

function authorizeTotpEnrollmentInTx(params: {
  uid: string;
  existing: PersistedUserMfaRecord;
  totpCode?: string;
  recoveryCode?: string;
  preMatchedRecoveryHash?: string | null;
  sessionStamp?: number;
  replaceExisting?: boolean;
  nowMs: number;
  requireEnvSecret?: boolean;
}):
  | { ok: true; nextRecordBase: PersistedUserMfaRecord }
  | { ok: false; recordFailureAttempt: boolean; errorMessage: string } {
  const {
    uid,
    existing,
    totpCode,
    recoveryCode,
    preMatchedRecoveryHash,
    sessionStamp,
    replaceExisting,
    nowMs,
    requireEnvSecret,
  } = params;

  const hasTotp = Boolean(
    existing.totpEnabled && existing.totpCipherB64 && existing.totpIvB64 && existing.totpTagB64
  );
  const hasBio = Boolean(
    existing.biometricEnabled &&
      existing.biometricCredentialId &&
      existing.biometricPublicKeyB64
  );
  const mfaActive = Boolean(existing.enabled && (hasTotp || hasBio));

  let baseAfterReauth: PersistedUserMfaRecord = existing;
  let provedViaChallengeNow = false;

  if ((totpCode && totpCode.trim().length > 0) || (recoveryCode && recoveryCode.trim().length > 0)) {
    const check = validateTotpOrRecoveryChallenge({
      uid,
      existing,
      totpCode,
      recoveryCode,
      preMatchedRecoveryHash,
      nowMs,
      requireEnvSecret,
      actionLabel: 'vincular o reemplazar Google Authenticator',
    });
    if (!check.ok) {
      return check;
    }
    provedViaChallengeNow = true;
    baseAfterReauth = withSessionStamp(clearLockoutFields(existing), sessionStamp);
    baseAfterReauth.lastVerifiedAtMs = nowMs;
    if (check.matchedStep !== undefined && check.nextUsedSteps) {
      baseAfterReauth.lastUsedTotpStep = check.matchedStep;
      baseAfterReauth.usedTotpSteps = check.nextUsedSteps;
    }
    if (check.remainingRecoveryHashes) {
      baseAfterReauth.recoveryCodeHashes = check.remainingRecoveryHashes;
    }
  } else if (mfaActive) {
    const lastVerified = existing.lastVerifiedAtMs;
    const isRecent =
      typeof lastVerified === 'number' &&
      nowMs >= lastVerified &&
      nowMs - lastVerified <= RECENT_MFA_WINDOW_MS;
    const sessionOk = isSessionRecentMfaMatch(
      existing,
      sessionStamp,
      sessionStamp !== undefined || existing.lastVerifiedSessionStamp !== undefined
    );
    if (!isRecent || !sessionOk) {
      return {
        ok: false,
        recordFailureAttempt: false,
        errorMessage:
          'MFA_REAUTH_REQUIRED: Debes verificar tu 2FA actual en esta sesión antes de configurar o reemplazar Google Authenticator.',
      };
    }
  }

  if (hasTotp && !replaceExisting) {
    return {
      ok: false,
      recordFailureAttempt: false,
      errorMessage:
        'TOTP_ALREADY_EXISTS: Ya existe Google Authenticator vinculado. Verifica tu 2FA y confirma su reemplazo para actualizarlo.',
    };
  }

  if (hasTotp && replaceExisting && mfaActive && !provedViaChallengeNow) {
    const lastVerified = existing.lastVerifiedAtMs;
    const isRecent =
      typeof lastVerified === 'number' &&
      nowMs >= lastVerified &&
      nowMs - lastVerified <= RECENT_MFA_WINDOW_MS;
    const sessionOk = isSessionRecentMfaMatch(
      existing,
      sessionStamp,
      sessionStamp !== undefined || existing.lastVerifiedSessionStamp !== undefined
    );
    if (!isRecent || !sessionOk) {
      return {
        ok: false,
        recordFailureAttempt: false,
        errorMessage:
          'MFA_REAUTH_REQUIRED: Debes completar una verificación 2FA reciente antes de reemplazar Google Authenticator.',
      };
    }
  }

  return { ok: true, nextRecordBase: baseAfterReauth };
}

export async function startTotpEnrollmentForUser(
  params: {
    uid: string;
    email: string;
    totpCode?: string;
    recoveryCode?: string;
    sessionStamp?: number;
    replaceExisting?: boolean;
    nowMs?: number;
    requireEnvSecret?: boolean;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  otpAuthUri: string;
  manualKeyFormatted: string;
  expiresInMinutes: number;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const secretBase32 = encodeBase32(crypto.randomBytes(20));
  const encrypted = encryptTotpSecretForServer(params.uid, secretBase32, {
    requireEnvSecret: params.requireEnvSecret,
  });

  const preMatchedRecoveryHash =
    !params.totpCode?.trim() && params.recoveryCode?.trim()
      ? await findMatchingRecoveryHashOutsideTransaction(
          params.uid,
          params.recoveryCode,
          nowMs,
          store
        )
      : null;

  const outcome = await runMfaTransaction<TxOutcome<void>>(store, params.uid, async (tx) => {
    const existing = (await tx.get(params.uid)) || buildEmptyRecord(params.uid, nowMs);
    const limitErr = checkRateLimitError(existing, nowMs);
    if (limitErr) return { ok: false, errorMessage: limitErr };

    const authCheck = authorizeTotpEnrollmentInTx({
      uid: params.uid,
      existing,
      totpCode: params.totpCode,
      recoveryCode: params.recoveryCode,
      preMatchedRecoveryHash,
      sessionStamp: params.sessionStamp,
      replaceExisting: params.replaceExisting,
      nowMs,
      requireEnvSecret: params.requireEnvSecret,
    });
    if (!authCheck.ok) {
      if (authCheck.recordFailureAttempt) {
        await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
      }
      return { ok: false, errorMessage: authCheck.errorMessage };
    }

    await tx.set(
      params.uid,
      stripUndefinedDeep({
        ...authCheck.nextRecordBase,
        pendingTotpCipherB64: encrypted.cipherB64,
        pendingTotpIvB64: encrypted.ivB64,
        pendingTotpTagB64: encrypted.tagB64,
        pendingTotpCreatedAtMs: nowMs,
        updatedAtMs: nowMs,
      })
    );
    return { ok: true, value: undefined };
  });

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }

  return {
    otpAuthUri: buildTotpOtpAuthUriServer(params.email, secretBase32),
    manualKeyFormatted: formatTotpSecretForDisplayServer(secretBase32),
    expiresInMinutes: Math.round(PENDING_ENROLLMENT_TTL_MS / 60_000),
  };
}

export async function confirmTotpEnrollmentForUser(
  params: {
    uid: string;
    code: string;
    totpCode?: string;
    recoveryCode?: string;
    replaceExisting?: boolean;
    sessionStamp?: number;
    nowMs?: number;
    requireEnvSecret?: boolean;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  config: MfaPublicConfig;
  recoveryCodes: string[];
}> {
  const nowMs = params.nowMs ?? Date.now();
  const recoveryCodes = generateHighEntropyRecoveryCodes(
    RECOVERY_CODE_COUNT,
    RECOVERY_CODE_LENGTH
  );
  const recoveryCodeHashes = await Promise.all(recoveryCodes.map(hashRecoveryCodeScryptAsync));
  const preMatchedRecoveryHash =
    !params.totpCode?.trim() && params.recoveryCode?.trim()
      ? await findMatchingRecoveryHashOutsideTransaction(
          params.uid,
          params.recoveryCode,
          nowMs,
          store
        )
      : null;

  const outcome = await runMfaTransaction<TxOutcome<{ config: MfaPublicConfig; recoveryCodes: string[] }>>(
    store,
    params.uid,
    async (tx) => {
      const existing = await tx.get(params.uid);
      if (
        !existing ||
        !existing.pendingTotpCipherB64 ||
        !existing.pendingTotpIvB64 ||
        !existing.pendingTotpTagB64
      ) {
        return {
          ok: false,
          errorMessage: 'MFA_NO_PENDING: No hay ninguna configuración TOTP pendiente. Inicia de nuevo.',
        };
      }

      const limitErr = checkRateLimitError(existing, nowMs);
      if (limitErr) return { ok: false, errorMessage: limitErr };

      const authCheck = authorizeTotpEnrollmentInTx({
        uid: params.uid,
        existing,
        totpCode: params.totpCode,
        recoveryCode: params.recoveryCode,
        preMatchedRecoveryHash,
        sessionStamp: params.sessionStamp,
        replaceExisting: params.replaceExisting,
        nowMs,
        requireEnvSecret: params.requireEnvSecret,
      });
      if (!authCheck.ok) {
        if (authCheck.recordFailureAttempt) {
          await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
        }
        return { ok: false, errorMessage: authCheck.errorMessage };
      }

      const authorizedRecord = authCheck.nextRecordBase;

      if (
        typeof authorizedRecord.pendingTotpCreatedAtMs === 'number' &&
        nowMs - authorizedRecord.pendingTotpCreatedAtMs > PENDING_ENROLLMENT_TTL_MS
      ) {
        return {
          ok: false,
          errorMessage: 'MFA_PENDING_EXPIRED: El código QR expiró. Genera uno nuevo para continuar.',
        };
      }

      const secretBase32 = decryptTotpSecretOnServer(
        params.uid,
        {
          cipherB64: existing.pendingTotpCipherB64,
          ivB64: existing.pendingTotpIvB64,
          tagB64: existing.pendingTotpTagB64,
        },
        { requireEnvSecret: params.requireEnvSecret }
      );

      const stepCheck = findMatchingTotpStep(secretBase32, params.code, nowMs, TOTP_WINDOW_STEPS);
      if (!stepCheck.valid || stepCheck.matchedStep === null) {
        await tx.set(params.uid, buildRecordWithFailedAttempt(authorizedRecord, nowMs));
        return {
          ok: false,
          errorMessage: 'MFA_INVALID_CODE: El código de 6 dígitos no coincide con Google Authenticator.',
        };
      }

      const cleanBase = withSessionStamp(
        clearLockoutFields(clearPendingTotpFields(authorizedRecord)),
        params.sessionStamp
      );
      const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
        ...cleanBase,
        enabled: true,
        totpEnabled: true,
        totpCipherB64: existing.pendingTotpCipherB64,
        totpIvB64: existing.pendingTotpIvB64,
        totpTagB64: existing.pendingTotpTagB64,
        totpEnrolledAtMs: nowMs,
        lastUsedTotpStep: stepCheck.matchedStep,
        usedTotpSteps: [stepCheck.matchedStep],
        recoveryCodeHashes,
        lastVerifiedAtMs: nowMs,
        updatedAtMs: nowMs,
      });

      await tx.set(params.uid, updated);
      return {
        ok: true,
        value: {
          config: toPublicMfaConfig(params.uid, updated),
          recoveryCodes,
        },
      };
    }
  );

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function verifyTotpForUser(
  params: {
    uid: string;
    code: string;
    sessionStamp?: number;
    nowMs?: number;
    requireEnvSecret?: boolean;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  verified: boolean;
  config: MfaPublicConfig;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const outcome = await runMfaTransaction<TxOutcome<{ verified: boolean; config: MfaPublicConfig }>>(
    store,
    params.uid,
    async (tx) => {
      const existing = await tx.get(params.uid);
      if (
        !existing ||
        !existing.totpEnabled ||
        !existing.totpCipherB64 ||
        !existing.totpIvB64 ||
        !existing.totpTagB64
      ) {
        return {
          ok: false,
          errorMessage: 'MFA_NOT_ENROLLED: No hay autenticador TOTP configurado para esta cuenta.',
        };
      }

      const limitErr = checkRateLimitError(existing, nowMs);
      if (limitErr) return { ok: false, errorMessage: limitErr };

      const secretBase32 = decryptTotpSecretOnServer(
        params.uid,
        {
          cipherB64: existing.totpCipherB64,
          ivB64: existing.totpIvB64,
          tagB64: existing.totpTagB64,
        },
        { requireEnvSecret: params.requireEnvSecret }
      );

      const result = validateAndConsumeTotpStep(secretBase32, params.code, existing, nowMs);
      if (result.ok === false) {
        await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
        return {
          ok: false,
          errorMessage:
            result.reason === 'replayed'
              ? 'MFA_CODE_REPLAYED: Este código de 6 dígitos ya se usó. Espera al siguiente código en tu app.'
              : 'MFA_INVALID_CODE: El código de 6 dígitos es incorrecto o expiró.',
        };
      }

      const cleanBase = withSessionStamp(clearLockoutFields(existing), params.sessionStamp);
      const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
        ...cleanBase,
        lastUsedTotpStep: result.matchedStep,
        usedTotpSteps: result.nextUsedSteps,
        lastVerifiedAtMs: nowMs,
        updatedAtMs: nowMs,
      });

      await tx.set(params.uid, updated);
      return {
        ok: true,
        value: {
          verified: true,
          config: toPublicMfaConfig(params.uid, updated),
        },
      };
    }
  );

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function verifyRecoveryCodeForUser(
  params: {
    uid: string;
    recoveryCode: string;
    sessionStamp?: number;
    nowMs?: number;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  verified: boolean;
  remainingCount: number;
  config: MfaPublicConfig;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const preMatchedHash = await findMatchingRecoveryHashOutsideTransaction(
    params.uid,
    params.recoveryCode,
    nowMs,
    store
  );

  const outcome = await runMfaTransaction<
    TxOutcome<{ verified: boolean; remainingCount: number; config: MfaPublicConfig }>
  >(store, params.uid, async (tx) => {
    const existing = await tx.get(params.uid);
    if (!existing || !existing.totpEnabled) {
      return {
        ok: false,
        errorMessage: 'MFA_NOT_ENROLLED: No hay códigos de recuperación activos.',
      };
    }

    const limitErr = checkRateLimitError(existing, nowMs);
    if (limitErr) return { ok: false, errorMessage: limitErr };

    const hashes = Array.isArray(existing.recoveryCodeHashes) ? existing.recoveryCodeHashes : [];
    const matchedIndex = preMatchedHash ? hashes.indexOf(preMatchedHash) : -1;

    if (matchedIndex === -1) {
      await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
      return {
        ok: false,
        errorMessage: 'MFA_INVALID_RECOVERY: Código de respaldo inválido o ya utilizado.',
      };
    }

    const remainingHashes = hashes.filter((_, idx) => idx !== matchedIndex);
    const cleanBase = withSessionStamp(clearLockoutFields(existing), params.sessionStamp);
    const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
      ...cleanBase,
      recoveryCodeHashes: remainingHashes,
      lastVerifiedAtMs: nowMs,
      updatedAtMs: nowMs,
    });

    await tx.set(params.uid, updated);
    return {
      ok: true,
      value: {
        verified: true,
        remainingCount: remainingHashes.length,
        config: toPublicMfaConfig(params.uid, updated),
      },
    };
  });

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function regenerateRecoveryCodesForUser(
  params: {
    uid: string;
    totpCode: string;
    sessionStamp?: number;
    nowMs?: number;
    requireEnvSecret?: boolean;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  recoveryCodes: string[];
  config: MfaPublicConfig;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const recoveryCodes = generateHighEntropyRecoveryCodes(
    RECOVERY_CODE_COUNT,
    RECOVERY_CODE_LENGTH
  );
  const recoveryCodeHashes = await Promise.all(recoveryCodes.map(hashRecoveryCodeScryptAsync));

  const outcome = await runMfaTransaction<
    TxOutcome<{ recoveryCodes: string[]; config: MfaPublicConfig }>
  >(store, params.uid, async (tx) => {
    const existing = await tx.get(params.uid);
    if (
      !existing ||
      !existing.totpEnabled ||
      !existing.totpCipherB64 ||
      !existing.totpIvB64 ||
      !existing.totpTagB64
    ) {
      return {
        ok: false,
        errorMessage: 'MFA_NOT_ENROLLED: Activa Google Authenticator antes de regenerar códigos.',
      };
    }

    const limitErr = checkRateLimitError(existing, nowMs);
    if (limitErr) return { ok: false, errorMessage: limitErr };

    const secretBase32 = decryptTotpSecretOnServer(
      params.uid,
      {
        cipherB64: existing.totpCipherB64,
        ivB64: existing.totpIvB64,
        tagB64: existing.totpTagB64,
      },
      { requireEnvSecret: params.requireEnvSecret }
    );

    const stepResult = validateAndConsumeTotpStep(secretBase32, params.totpCode, existing, nowMs);
    if (stepResult.ok === false) {
      await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
      return {
        ok: false,
        errorMessage:
          stepResult.reason === 'replayed'
            ? 'MFA_CODE_REPLAYED: Este código de 6 dígitos ya fue utilizado. Espera al siguiente código.'
            : 'MFA_INVALID_CODE: Código TOTP inválido para regenerar respaldos.',
      };
    }

    const cleanBase = withSessionStamp(clearLockoutFields(existing), params.sessionStamp);
    const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
      ...cleanBase,
      lastUsedTotpStep: stepResult.matchedStep,
      usedTotpSteps: stepResult.nextUsedSteps,
      recoveryCodeHashes,
      lastVerifiedAtMs: nowMs,
      updatedAtMs: nowMs,
    });

    await tx.set(params.uid, updated);
    return {
      ok: true,
      value: {
        recoveryCodes,
        config: toPublicMfaConfig(params.uid, updated),
      },
    };
  });

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function disableTotpForUser(
  params: {
    uid: string;
    totpCode?: string;
    recoveryCode?: string;
    nowMs?: number;
    requireEnvSecret?: boolean;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<MfaPublicConfig> {
  const nowMs = params.nowMs ?? Date.now();
  const preMatchedRecoveryHash =
    !params.totpCode?.trim() && params.recoveryCode?.trim()
      ? await findMatchingRecoveryHashOutsideTransaction(
          params.uid,
          params.recoveryCode,
          nowMs,
          store
        )
      : null;

  const outcome = await runMfaTransaction<TxOutcome<MfaPublicConfig>>(
    store,
    params.uid,
    async (tx) => {
      const existing = await tx.get(params.uid);
      if (!existing || !existing.totpEnabled) {
        return { ok: true, value: toPublicMfaConfig(params.uid, existing) };
      }

      const limitErr = checkRateLimitError(existing, nowMs);
      if (limitErr) return { ok: false, errorMessage: limitErr };

      const check = validateTotpOrRecoveryChallenge({
        uid: params.uid,
        existing,
        totpCode: params.totpCode,
        recoveryCode: params.recoveryCode,
        preMatchedRecoveryHash,
        nowMs,
        requireEnvSecret: params.requireEnvSecret,
        actionLabel: 'desactivar Google Authenticator',
      });

      if (!check.ok) {
        if (check.recordFailureAttempt) {
          await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
        }
        return { ok: false, errorMessage: check.errorMessage };
      }

      const stillHasBio = Boolean(
        existing.biometricEnabled &&
          existing.biometricCredentialId &&
          existing.biometricPublicKeyB64
      );
      const cleared = clearLockoutFields(clearActiveTotpFields(existing));
      const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
        ...cleared,
        enabled: stillHasBio,
        updatedAtMs: nowMs,
      });

      await tx.set(params.uid, updated);
      return { ok: true, value: toPublicMfaConfig(params.uid, updated) };
    }
  );

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

function validateSafeWebAuthnText(value: unknown, maxLen: number): string {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isRegistrationResponseShape(value: unknown): value is RegistrationResponseJSON {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  const resp = obj.response as Record<string, unknown> | undefined;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.rawId === 'string' &&
    obj.rawId.length > 0 &&
    obj.type === 'public-key' &&
    Boolean(resp) &&
    typeof resp?.clientDataJSON === 'string' &&
    typeof resp?.attestationObject === 'string'
  );
}

function isAuthenticationResponseShape(value: unknown): value is AuthenticationResponseJSON {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  const resp = obj.response as Record<string, unknown> | undefined;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.rawId === 'string' &&
    obj.rawId.length > 0 &&
    obj.type === 'public-key' &&
    Boolean(resp) &&
    typeof resp?.clientDataJSON === 'string' &&
    typeof resp?.authenticatorData === 'string' &&
    typeof resp?.signature === 'string'
  );
}

function authorizeBiometricEnrollmentInTx(params: {
  uid: string;
  existing: PersistedUserMfaRecord;
  totpCode?: string;
  recoveryCode?: string;
  preMatchedRecoveryHash?: string | null;
  sessionStamp?: number;
  replaceExisting?: boolean;
  nowMs: number;
  requireEnvSecret?: boolean;
}):
  | {
      ok: true;
      nextRecordBase: PersistedUserMfaRecord;
    }
  | {
      ok: false;
      recordFailureAttempt: boolean;
      errorMessage: string;
    } {
  const {
    uid,
    existing,
    totpCode,
    recoveryCode,
    preMatchedRecoveryHash,
    sessionStamp,
    replaceExisting,
    nowMs,
    requireEnvSecret,
  } = params;

  const hasTotp = Boolean(
    existing.totpEnabled && existing.totpCipherB64 && existing.totpIvB64 && existing.totpTagB64
  );
  const hasBio = Boolean(
    existing.biometricEnabled && existing.biometricCredentialId && existing.biometricPublicKeyB64
  );
  const mfaActive = Boolean(existing.enabled && (hasTotp || hasBio));

  let baseAfterReauth = existing;
  let provedViaChallengeNow = false;

  const suppliedChallenge = Boolean(
    (totpCode && totpCode.trim().length > 0) || (recoveryCode && recoveryCode.trim().length > 0)
  );

  if (suppliedChallenge) {
    const check = validateTotpOrRecoveryChallenge({
      uid,
      existing,
      totpCode,
      recoveryCode,
      preMatchedRecoveryHash,
      nowMs,
      requireEnvSecret,
      actionLabel: 'vincular o reemplazar biometría',
    });
    if (!check.ok) {
      return check;
    }
    provedViaChallengeNow = true;
    baseAfterReauth = withSessionStamp(clearLockoutFields(existing), sessionStamp);
    baseAfterReauth.lastVerifiedAtMs = nowMs;
    if (check.matchedStep !== undefined && check.nextUsedSteps) {
      baseAfterReauth.lastUsedTotpStep = check.matchedStep;
      baseAfterReauth.usedTotpSteps = check.nextUsedSteps;
    }
    if (check.remainingRecoveryHashes) {
      baseAfterReauth.recoveryCodeHashes = check.remainingRecoveryHashes;
    }
  } else if (mfaActive) {
    const lastVerified = existing.lastVerifiedAtMs;
    const isRecent =
      typeof lastVerified === 'number' &&
      nowMs >= lastVerified &&
      nowMs - lastVerified <= RECENT_MFA_WINDOW_MS;
    const sessionOk = isSessionRecentMfaMatch(
      existing,
      sessionStamp,
      sessionStamp !== undefined || existing.lastVerifiedSessionStamp !== undefined
    );
    if (!isRecent || !sessionOk) {
      return {
        ok: false,
        recordFailureAttempt: false,
        errorMessage:
          'MFA_REAUTH_REQUIRED: Debes verificar tu 2FA actual (Authenticator, biometría o código de respaldo) en esta sesión antes de registrar o reemplazar una credencial biométrica.',
      };
    }
  }

  if (hasBio && !replaceExisting) {
    return {
      ok: false,
      recordFailureAttempt: false,
      errorMessage:
        'BIOMETRIC_ALREADY_EXISTS: Ya existe una credencial biométrica vinculada. Verifica tu 2FA y confirma su reemplazo para actualizarla.',
    };
  }

  if (hasBio && replaceExisting && mfaActive && !provedViaChallengeNow) {
    const lastVerified = existing.lastVerifiedAtMs;
    const isRecent =
      typeof lastVerified === 'number' &&
      nowMs >= lastVerified &&
      nowMs - lastVerified <= RECENT_MFA_WINDOW_MS;
    const sessionOk = isSessionRecentMfaMatch(
      existing,
      sessionStamp,
      sessionStamp !== undefined || existing.lastVerifiedSessionStamp !== undefined
    );
    if (!isRecent || !sessionOk) {
      return {
        ok: false,
        recordFailureAttempt: false,
        errorMessage:
          'MFA_REAUTH_REQUIRED: Debes completar una verificación 2FA reciente antes de reemplazar tu credencial biométrica.',
      };
    }
  }

  return { ok: true, nextRecordBase: baseAfterReauth };
}

export async function startBiometricRegistrationForUser(
  params: {
    uid: string;
    email: string;
    displayName?: string;
    rpID: string;
    origin: string;
    rpName?: string;
    totpCode?: string;
    recoveryCode?: string;
    sessionStamp?: number;
    replaceExisting?: boolean;
    requireEnvSecret?: boolean;
    nowMs?: number;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  options: PublicKeyCredentialCreationOptionsJSON;
  expiresInMinutes: number;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const rpID = params.rpID.trim();
  const origin = params.origin.trim();
  if (!rpID || !origin) {
    throw new Error('INVALID_CREDENTIAL: Origen o RP ID inválido para WebAuthn.');
  }

  const preMatchedRecoveryHash =
    !params.totpCode?.trim() && params.recoveryCode?.trim()
      ? await findMatchingRecoveryHashOutsideTransaction(
          params.uid,
          params.recoveryCode,
          nowMs,
          store
        )
      : null;

  const outcome = await runMfaTransaction<
    TxOutcome<{ options: PublicKeyCredentialCreationOptionsJSON; expiresInMinutes: number }>
  >(store, params.uid, async (tx) => {
    const existing = (await tx.get(params.uid)) || buildEmptyRecord(params.uid, nowMs);
    const limitErr = checkRateLimitError(existing, nowMs);
    if (limitErr) return { ok: false, errorMessage: limitErr };

    const authCheck = authorizeBiometricEnrollmentInTx({
      uid: params.uid,
      existing,
      totpCode: params.totpCode,
      recoveryCode: params.recoveryCode,
      preMatchedRecoveryHash,
      sessionStamp: params.sessionStamp,
      replaceExisting: params.replaceExisting,
      nowMs,
      requireEnvSecret: params.requireEnvSecret,
    });
    if (!authCheck.ok) {
      if (authCheck.recordFailureAttempt) {
        await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
      }
      return { ok: false, errorMessage: authCheck.errorMessage };
    }

    const baseRecord = authCheck.nextRecordBase;
    const excludeCredentials =
      baseRecord.biometricEnabled && baseRecord.biometricCredentialId && !params.replaceExisting
        ? [
            {
              id: baseRecord.biometricCredentialId,
              transports:
                (baseRecord.biometricTransports as AuthenticatorTransport[] | undefined) || [
                  'internal',
                ],
            },
          ]
        : [];

    const options = await generateRegistrationOptions({
      rpName: params.rpName || 'Alba Fitness',
      rpID,
      userName: params.email || params.uid,
      userDisplayName: params.displayName || 'Atleta Alba Fitness',
      userID: Buffer.from(params.uid.slice(0, 64), 'utf8'),
      attestationType: 'none',
      excludeCredentials,
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'preferred',
        userVerification: 'required',
      },
      timeout: 60_000,
    });

    const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
      ...baseRecord,
      pendingWebAuthnChallenge: options.challenge,
      pendingWebAuthnType: 'register',
      pendingWebAuthnCreatedAtMs: nowMs,
      pendingWebAuthnRpId: rpID,
      pendingWebAuthnOrigin: origin,
      updatedAtMs: nowMs,
    });
    await tx.set(params.uid, updated);

    return {
      ok: true,
      value: {
        options,
        expiresInMinutes: Math.round(WEBAUTHN_CHALLENGE_TTL_MS / 60_000),
      },
    };
  });

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function finishBiometricRegistrationForUser(
  params: {
    uid: string;
    response: RegistrationResponseJSON;
    deviceLabel?: string;
    expectedRPID?: string;
    expectedOrigin?: string | string[];
    totpCode?: string;
    recoveryCode?: string;
    sessionStamp?: number;
    replaceExisting?: boolean;
    requireEnvSecret?: boolean;
    nowMs?: number;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<MfaPublicConfig> {
  if (!isRegistrationResponseShape(params.response)) {
    throw new Error('INVALID_CREDENTIAL: Se requiere una respuesta de atestación WebAuthn válida.');
  }
  const nowMs = params.nowMs ?? Date.now();
  const label =
    validateSafeWebAuthnText(params.deviceLabel || 'Biometría del dispositivo', 80) ||
    'Biometría del dispositivo';
  const preMatchedRecoveryHash =
    !params.totpCode?.trim() && params.recoveryCode?.trim()
      ? await findMatchingRecoveryHashOutsideTransaction(
          params.uid,
          params.recoveryCode,
          nowMs,
          store
        )
      : null;

  const outcome = await runMfaTransaction<TxOutcome<MfaPublicConfig>>(
    store,
    params.uid,
    async (tx) => {
      const existing = await tx.get(params.uid);
      if (!existing) {
        return {
          ok: false,
          errorMessage:
            'MFA_NO_PENDING: No hay desafío WebAuthn activo. Solicita opciones de registro primero.',
        };
      }

      const limitErr = checkRateLimitError(existing, nowMs);
      if (limitErr) return { ok: false, errorMessage: limitErr };

      if (!existing.pendingWebAuthnChallenge || existing.pendingWebAuthnType !== 'register') {
        return {
          ok: false,
          errorMessage: 'MFA_NO_PENDING: No hay ningún registro biométrico pendiente. Inicia de nuevo.',
        };
      }

      const authCheck = authorizeBiometricEnrollmentInTx({
        uid: params.uid,
        existing,
        totpCode: params.totpCode,
        recoveryCode: params.recoveryCode,
        preMatchedRecoveryHash,
        sessionStamp: params.sessionStamp,
        replaceExisting: params.replaceExisting,
        nowMs,
        requireEnvSecret: params.requireEnvSecret,
      });
      if (!authCheck.ok) {
        if (authCheck.recordFailureAttempt) {
          await tx.set(params.uid, buildRecordWithFailedAttempt(existing, nowMs));
        }
        return { ok: false, errorMessage: authCheck.errorMessage };
      }

      const authedRecord = authCheck.nextRecordBase;
      const expectedChallenge = authedRecord.pendingWebAuthnChallenge || existing.pendingWebAuthnChallenge;
      const expectedRPID = params.expectedRPID || authedRecord.pendingWebAuthnRpId || '';
      const expectedOrigin = params.expectedOrigin || authedRecord.pendingWebAuthnOrigin || '';
      const createdAtMs = authedRecord.pendingWebAuthnCreatedAtMs ?? 0;

      // Single-use: consume challenge regardless of outcome
      const consumedChallengeBase = clearPendingWebAuthnFields(authedRecord);

      if (nowMs - createdAtMs > WEBAUTHN_CHALLENGE_TTL_MS) {
        await tx.set(
          params.uid,
          stripUndefinedDeep({
            ...consumedChallengeBase,
            updatedAtMs: nowMs,
          })
        );
        return {
          ok: false,
          errorMessage: 'MFA_PENDING_EXPIRED: El desafío biométrico expiró. Inicia el registro nuevamente.',
        };
      }

      let verification;
      try {
        verification = await verifyRegistrationResponse({
          response: params.response,
          expectedChallenge,
          expectedOrigin,
          expectedRPID,
          requireUserVerification: true,
        });
      } catch {
        await tx.set(params.uid, buildRecordWithFailedAttempt(consumedChallengeBase, nowMs));
        return {
          ok: false,
          errorMessage: 'INVALID_CREDENTIAL: Falló la verificación criptográfica de atestación WebAuthn.',
        };
      }

      if (!verification.verified || !verification.registrationInfo) {
        await tx.set(params.uid, buildRecordWithFailedAttempt(consumedChallengeBase, nowMs));
        return {
          ok: false,
          errorMessage: 'INVALID_CREDENTIAL: Atestación biométrica rechazada por el servidor.',
        };
      }

      const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
      const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');
      const transports = Array.isArray(credential.transports)
        ? credential.transports.filter((t): t is string => typeof t === 'string')
        : Array.isArray(params.response.response.transports)
        ? params.response.response.transports.filter((t): t is string => typeof t === 'string')
        : [];

      const cleanBase = withSessionStamp(clearLockoutFields(consumedChallengeBase), params.sessionStamp);
      const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
        ...cleanBase,
        enabled: true,
        biometricEnabled: true,
        biometricCredentialId: credential.id,
        biometricPublicKeyB64: publicKeyB64,
        biometricCounter: credential.counter,
        biometricTransports: transports,
        biometricDeviceType: credentialDeviceType,
        biometricBackedUp: Boolean(credentialBackedUp),
        biometricDeviceLabel: label,
        biometricEnrolledAtMs: nowMs,
        lastVerifiedAtMs: nowMs,
        updatedAtMs: nowMs,
      });

      await tx.set(params.uid, updated);
      return { ok: true, value: toPublicMfaConfig(params.uid, updated) };
    }
  );

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function startBiometricAuthenticationForUser(
  params: {
    uid: string;
    rpID: string;
    origin: string | string[];
    nowMs?: number;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<{
  options: PublicKeyCredentialRequestOptionsJSON;
  expiresInMinutes: number;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const rpID = params.rpID.trim();
  const origin = Array.isArray(params.origin)
    ? (params.origin[0] || '').trim()
    : params.origin.trim();
  if (!rpID || !origin) {
    throw new Error('INVALID_CREDENTIAL: Origen o RP ID inválido para WebAuthn.');
  }

  const outcome = await runMfaTransaction<
    TxOutcome<{ options: PublicKeyCredentialRequestOptionsJSON; expiresInMinutes: number }>
  >(store, params.uid, async (tx) => {
    const existing = await tx.get(params.uid);
    if (
      !existing ||
      !existing.biometricEnabled ||
      !existing.biometricCredentialId ||
      !existing.biometricPublicKeyB64
    ) {
      return {
        ok: false,
        errorMessage: 'MFA_NOT_ENROLLED: No hay credencial biométrica registrada.',
      };
    }

    const limitErr = checkRateLimitError(existing, nowMs);
    if (limitErr) return { ok: false, errorMessage: limitErr };

    const transports =
      Array.isArray(existing.biometricTransports) && existing.biometricTransports.length > 0
        ? (existing.biometricTransports as AuthenticatorTransport[])
        : (['internal'] as AuthenticatorTransport[]);

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: [
        {
          id: existing.biometricCredentialId,
          transports,
        },
      ],
      userVerification: 'required',
      timeout: 60_000,
    });

    const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
      ...existing,
      pendingWebAuthnChallenge: options.challenge,
      pendingWebAuthnType: 'authenticate',
      pendingWebAuthnCreatedAtMs: nowMs,
      pendingWebAuthnRpId: rpID,
      pendingWebAuthnOrigin: origin,
      updatedAtMs: nowMs,
    });
    await tx.set(params.uid, updated);

    return {
      ok: true,
      value: {
        options,
        expiresInMinutes: Math.round(WEBAUTHN_CHALLENGE_TTL_MS / 60_000),
      },
    };
  });

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function finishBiometricAuthenticationForUser(
  params: {
    uid: string;
    response: AuthenticationResponseJSON;
    expectedRPID?: string;
    expectedOrigin?: string | string[];
    sessionStamp?: number;
    nowMs?: number;
  },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<MfaPublicConfig> {
  if (!isAuthenticationResponseShape(params.response)) {
    throw new Error('INVALID_CREDENTIAL: Se requiere una aserción firmada WebAuthn válida.');
  }
  const nowMs = params.nowMs ?? Date.now();

  const outcome = await runMfaTransaction<TxOutcome<MfaPublicConfig>>(
    store,
    params.uid,
    async (tx) => {
      const existing = await tx.get(params.uid);
      if (
        !existing ||
        !existing.biometricEnabled ||
        !existing.biometricCredentialId ||
        !existing.biometricPublicKeyB64
      ) {
        return {
          ok: false,
          errorMessage: 'MFA_NOT_ENROLLED: No hay credencial biométrica registrada.',
        };
      }

      const limitErr = checkRateLimitError(existing, nowMs);
      if (limitErr) return { ok: false, errorMessage: limitErr };

      if (!existing.pendingWebAuthnChallenge || existing.pendingWebAuthnType !== 'authenticate') {
        return {
          ok: false,
          errorMessage: 'MFA_NO_PENDING: No hay ningún desafío biométrico activo. Inicia la verificación primero.',
        };
      }

      const expectedChallenge = existing.pendingWebAuthnChallenge;
      const expectedRPID = params.expectedRPID || existing.pendingWebAuthnRpId || '';
      const expectedOrigin = params.expectedOrigin || existing.pendingWebAuthnOrigin || '';
      const createdAtMs = existing.pendingWebAuthnCreatedAtMs ?? 0;

      // Single-use: consume challenge regardless of outcome
      const consumedChallengeBase = clearPendingWebAuthnFields(existing);

      if (nowMs - createdAtMs > WEBAUTHN_CHALLENGE_TTL_MS) {
        await tx.set(
          params.uid,
          stripUndefinedDeep({
            ...consumedChallengeBase,
            updatedAtMs: nowMs,
          })
        );
        return {
          ok: false,
          errorMessage: 'MFA_PENDING_EXPIRED: El desafío biométrico expiró. Intenta nuevamente.',
        };
      }

      if (params.response.id !== existing.biometricCredentialId) {
        await tx.set(params.uid, buildRecordWithFailedAttempt(consumedChallengeBase, nowMs));
        return {
          ok: false,
          errorMessage: 'INVALID_CREDENTIAL: La credencial recibida no coincide con la registrada.',
        };
      }

      const previousCounter = existing.biometricCounter ?? 0;
      const publicKeyBytes = new Uint8Array(
        Buffer.from(existing.biometricPublicKeyB64, 'base64url')
      );

      let verification;
      try {
        verification = await verifyAuthenticationResponse({
          response: params.response,
          expectedChallenge,
          expectedOrigin,
          expectedRPID,
          credential: {
            id: existing.biometricCredentialId,
            publicKey: publicKeyBytes,
            counter: previousCounter,
            transports: existing.biometricTransports as AuthenticatorTransport[] | undefined,
          },
          requireUserVerification: true,
        });
      } catch {
        await tx.set(params.uid, buildRecordWithFailedAttempt(consumedChallengeBase, nowMs));
        return {
          ok: false,
          errorMessage: 'INVALID_CREDENTIAL: Firma biométrica inválida o contador inconsistente.',
        };
      }

      const newCounter = verification.authenticationInfo.newCounter;
      const counterDowngraded =
        previousCounter > 0 && newCounter <= previousCounter;
      if (!verification.verified || counterDowngraded) {
        await tx.set(params.uid, buildRecordWithFailedAttempt(consumedChallengeBase, nowMs));
        return {
          ok: false,
          errorMessage: 'INVALID_CREDENTIAL: Aserción biométrica rechazada por el servidor.',
        };
      }

      const cleanBase = withSessionStamp(clearLockoutFields(consumedChallengeBase), params.sessionStamp);
      const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
        ...cleanBase,
        biometricCounter: newCounter,
        lastVerifiedAtMs: nowMs,
        updatedAtMs: nowMs,
      });
      await tx.set(params.uid, updated);
      return { ok: true, value: toPublicMfaConfig(params.uid, updated) };
    }
  );

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
  return outcome.value;
}

export async function disableBiometricMfaForUser(
  params: { uid: string; nowMs?: number },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<MfaPublicConfig> {
  const nowMs = params.nowMs ?? Date.now();
  return runMfaTransaction(store, params.uid, async (tx) => {
    const existing = await tx.get(params.uid);
    if (!existing) return toPublicMfaConfig(params.uid, null);

    const stillHasTotp = Boolean(
      existing.totpEnabled && existing.totpCipherB64 && existing.totpIvB64 && existing.totpTagB64
    );
    const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
      ...clearActiveBiometricFields(existing),
      enabled: stillHasTotp,
      updatedAtMs: nowMs,
    });
    await tx.set(params.uid, updated);
    return toPublicMfaConfig(params.uid, updated);
  });
}

export async function updateMfaPreferencesForUser(
  params: { uid: string; requireOnSensitiveActions: boolean; nowMs?: number },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<MfaPublicConfig> {
  const nowMs = params.nowMs ?? Date.now();
  return runMfaTransaction(store, params.uid, async (tx) => {
    const existing = (await tx.get(params.uid)) || buildEmptyRecord(params.uid, nowMs);
    const updated = stripUndefinedDeep<PersistedUserMfaRecord>({
      ...existing,
      requireOnSensitiveActions: Boolean(params.requireOnSensitiveActions),
      updatedAtMs: nowMs,
    });
    await tx.set(params.uid, updated);
    return toPublicMfaConfig(params.uid, updated);
  });
}

export async function deleteMfaRecordForUser(
  params:
    | string
    | {
        uid: string;
        totpCode?: string;
        recoveryCode?: string;
        nowMs?: number;
        requireEnvSecret?: boolean;
      },
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<void> {
  const normalized = typeof params === 'string' ? { uid: params } : params;
  const nowMs = normalized.nowMs ?? Date.now();
  const preMatchedRecoveryHash =
    !normalized.totpCode?.trim() && normalized.recoveryCode?.trim()
      ? await findMatchingRecoveryHashOutsideTransaction(
          normalized.uid,
          normalized.recoveryCode,
          nowMs,
          store
        )
      : null;

  const outcome = await runMfaTransaction<TxOutcome<void>>(
    store,
    normalized.uid,
    async (tx) => {
      const existing = await tx.get(normalized.uid);
      if (!existing) {
        await tx.delete(normalized.uid);
        return { ok: true, value: undefined };
      }

      const hasTotp = Boolean(
        existing.totpEnabled && existing.totpCipherB64 && existing.totpIvB64 && existing.totpTagB64
      );
      const hasBio = Boolean(
        existing.biometricEnabled &&
          existing.biometricCredentialId &&
          existing.biometricPublicKeyB64
      );

      if (!hasTotp && !hasBio) {
        await tx.delete(normalized.uid);
        return { ok: true, value: undefined };
      }

      const limitErr = checkRateLimitError(existing, nowMs);
      if (limitErr) return { ok: false, errorMessage: limitErr };

      if (hasTotp) {
        const check = validateTotpOrRecoveryChallenge({
          uid: normalized.uid,
          existing,
          totpCode: normalized.totpCode,
          recoveryCode: normalized.recoveryCode,
          preMatchedRecoveryHash,
          nowMs,
          requireEnvSecret: normalized.requireEnvSecret,
          actionLabel: 'eliminar la configuración 2FA',
        });

        if (!check.ok) {
          if (check.recordFailureAttempt) {
            await tx.set(normalized.uid, buildRecordWithFailedAttempt(existing, nowMs));
          }
          return { ok: false, errorMessage: check.errorMessage };
        }

        await tx.delete(normalized.uid);
        return { ok: true, value: undefined };
      }

      // Biometric-only MFA still cannot be deleted with only a bearer token:
      // validate pre-matched recovery code if present and apply rate-limit tracking
      if (normalized.recoveryCode && normalized.recoveryCode.trim().length > 0) {
        const hashes = Array.isArray(existing.recoveryCodeHashes) ? existing.recoveryCodeHashes : [];
        if (preMatchedRecoveryHash && hashes.includes(preMatchedRecoveryHash)) {
          await tx.delete(normalized.uid);
          return { ok: true, value: undefined };
        }
        await tx.set(normalized.uid, buildRecordWithFailedAttempt(existing, nowMs));
        return {
          ok: false,
          errorMessage: 'MFA_INVALID_RECOVERY: Código de respaldo inválido.',
        };
      }

      if (normalized.totpCode && normalized.totpCode.trim().length > 0) {
        await tx.set(normalized.uid, buildRecordWithFailedAttempt(existing, nowMs));
        return {
          ok: false,
          errorMessage: 'MFA_INVALID_CODE: Código TOTP inválido o no habilitado para esta cuenta.',
        };
      }

      return {
        ok: false,
        errorMessage:
          'MFA_REAUTH_REQUIRED: Se requiere un código TOTP válido o un código de recuperación para eliminar la configuración 2FA.',
      };
    }
  );

  if (!outcome.ok) {
    throw new Error(outcome.errorMessage);
  }
}

/**
 * Deletes the server MFA record ONLY after account deletion has already passed
 * `requireRecentMfa` + Firebase reauthentication.
 */
export async function purgeMfaRecordAfterAccountDeletion(
  uid: string,
  store: MfaStoreAdapter = createDefaultMfaStoreAdapter()
): Promise<void> {
  await runMfaTransaction(store, uid, async (tx) => {
    await tx.delete(uid);
  });
}
