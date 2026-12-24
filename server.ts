import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import type { Request, Response } from 'express';
import Stripe from 'stripe';
import {
  createFirestoreMonetizationAdapter,
  getAdminMonetizationOverview,
  getCreatorDashboardStats,
  reconcileCreatorImpressions,
  recordMonetizationAdEvent,
  requestCreatorPayout,
  reviewCreatorPayout,
  reviewFraudAlert,
  type AdEventKind,
  type AdSlotKind,
  type MonetizationPeriodKey,
} from './server/creatorMonetizationService.js';
import {
  type AccountServiceAdapter,
  changeUserMembershipOnServer,
  createFirestoreAccountAdapter,
  deleteUserAccountCompletions,
  exportUserAccountData,
} from './server/accountService.js';
import {
  type AdminOperationsAdapter,
  adminAssignCoachAthleteOnServer,
  adminCreateCoachInviteOnServer,
  adminCreateGymPassOnServer,
  adminCreditCreatorLedgerOnServer,
  adminDeactivateExpiredProMembersOnServer,
  adminGrantStaffAccessOnServer,
  adminListGymPassesOnServer,
  adminMutateMemberTierOnServer,
  adminRevokeCoachAthleteOnServer,
  adminRevokeCoachInviteOnServer,
  adminRevokeStaffAccessOnServer,
  adminReviewLegacyPayoutOnServer,
  adminSaveGymEntityOnServer,
  adminSaveMonetizationSettingsOnServer,
  adminToggleGymPassOnServer,
  adminToggleStaffAccessOnServer,
  createFirestoreAdminOperationsAdapter,
} from './server/adminOperationsService.js';
import { getAdminAuth, getAdminFirestore, getAdminStatus } from './server/firebaseAdmin.js';
import {
  adaptTrainingProgramWithGemini,
  analyzeFoodImageWithGemini,
  askAlbaIntelligenceCoach,
  chatWithAlbaIntelligence,
  createServerTimingTracker,
  diagnoseGeminiModelSetup,
  explainTrainingProgramWithGemini,
  getDailyFoodVisionFailureStats,
  getUserAiQuotaStatus,
  isGeminiConfigured,
  planTrainingProgramWithGemini,
  sanitizeSecretFreeError,
  streamChatWithAlbaIntelligence,
  verifyGeminiConnection,
  type AiCoachUserContext,
  type HybridCoachAdaptInput,
} from './server/geminiService.js';
import { analyzeNutritionLabelWithGemini } from './server/gemini/nutritionLabelService.js';
import { normalizeIncomingWeeklyTargetDays } from './server/gemini/typesAndConfig.js';
import {
  consumeCoachTtsQuota,
  synthesizeCoachSpeechWithGemini,
  withCoachTtsConcurrencyGuard,
} from './server/gemini/ttsService.js';
import {
  buildDynamicAndroidAssetLinks,
  resolveAllowedNativeCorsOrigin,
} from './server/androidMobileConfig.js';
import { getUnlimitedFoodScannerUsage } from './server/foodScanner/foodScannerCore.js';
import { sanitizeVisualCalibration } from './shared/portionEstimationEngine.js';
import {
  enrichGeminiIngredientsWithDatabases,
  getAlbaFoodCatalogResponse,
  isUsdaConfigured,
  lookupBarcodeOpenFoodFacts,
  searchNutritionDatabases,
} from './server/nutritionService.js';
import {
  ADMIN_EMAIL,
  createFirestoreWebhookAdapter,
  processStripeWebhookEvent,
  verifyAndParseStripeEvent,
} from './server/stripeWebhook.js';
import { ALBA_TOPIC_DEFINITIONS } from './src/utils/albaTopicEngine.js';
import { isQrGeneratorOwnerEmail, type AlbaTopicId } from './src/types.js';
import {
  confirmTotpEnrollmentForUser,
  createDefaultMfaStoreAdapter,
  deleteMfaRecordForUser,
  disableBiometricMfaForUser,
  disableTotpForUser,
  finishBiometricAuthenticationForUser,
  finishBiometricRegistrationForUser,
  getMfaStatusForUser,
  isMfaEncryptionConfigured,
  purgeMfaRecordAfterAccountDeletion,
  regenerateRecoveryCodesForUser,
  startBiometricAuthenticationForUser,
  startBiometricRegistrationForUser,
  startTotpEnrollmentForUser,
  updateMfaPreferencesForUser,
  verifyRecentMfaForUser,
  verifyRecoveryCodeForUser,
  verifyTotpForUser,
  type MfaStoreAdapter,
} from './server/mfaService.js';
import {
  checkAdminAiTestRateLimit,
  checkAdminFirestoreConnection,
  checkClientErrorIpRateLimit,
  checkUserProblemReportRateLimit,
  CLIENT_ERROR_MAX_BYTES,
  listGroupedClientErrors,
  listRecentProblemReports,
  PROBLEM_REPORT_MAX_BYTES,
  recordClientError,
  sanitizeClientErrorPayload,
  sanitizeProblemReportPayload,
  saveProblemReport,
} from './server/diagnosticsStore.js';
import { APP_VERSION } from './shared/appVersion.js';

const VALID_ALBA_TOPIC_IDS = new Set<string>([
  ...ALBA_TOPIC_DEFINITIONS.map((d) => d.id),
  'general_unclassified',
  'general_planning',
]);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const FIREBASE_PROJECT_ID = 'fifth-ability-d7cdj';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAtMs) {
    return certCache.certs;
  }
  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`No se pudieron descargar certificados de Firebase Auth (${response.status}).`);
  }
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 300;
  const certs = (await response.json()) as Record<string, string>;
  certCache = {
    certs,
    expiresAtMs: Date.now() + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const decoded = Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
  return JSON.parse(decoded) as T;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  authTimeSec?: number;
  iatSec?: number;
  verifiedVia: 'admin_sdk_revocation_check' | 'admin_sdk' | 'google_x509_fallback';
}

export function extractTokenSessionStamp(verified: VerifiedFirebaseToken): number | undefined {
  if (typeof verified.authTimeSec === 'number' && Number.isFinite(verified.authTimeSec)) {
    return verified.authTimeSec;
  }
  if (typeof verified.iatSec === 'number' && Number.isFinite(verified.iatSec)) {
    return verified.iatSec;
  }
  return undefined;
}

async function verifyFirebaseIdTokenWithX509(idToken: string): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Formato de token inválido.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Algoritmo o kid de token no compatible.');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Certificado de firma no encontrado.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigPadded = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigBuf = Buffer.from(
    sigPadded + '='.repeat((4 - (sigPadded.length % 4)) % 4),
    'base64'
  );
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Firma criptográfica del token inválida.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Audiencia de proyecto inválida.');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Emisor del token inválido.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Identificador de usuario inválido.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Sesión expirada.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Fecha de emisión inválida.');
  }
  if (payload.email_verified !== true) {
    throw new Error('Correo electrónico sin verificar.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: true,
    authTimeSec: typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
    iatSec: typeof payload.iat === 'number' ? payload.iat : undefined,
    verifiedVia: 'google_x509_fallback',
  };
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  const adminAuth = getAdminAuth();
  if (adminAuth) {
    try {
      const decoded = await adminAuth.verifyIdToken(idToken, true);
      if (decoded.email_verified !== true) {
        throw new Error('Correo electrónico sin verificar.');
      }
      return {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : '',
        emailVerified: true,
        authTimeSec: typeof decoded.auth_time === 'number' ? decoded.auth_time : undefined,
        iatSec: typeof decoded.iat === 'number' ? decoded.iat : undefined,
        verifiedVia: 'admin_sdk_revocation_check',
      };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      // Definitive rejection errors must fail immediately without falling back
      if (
        code === 'auth/id-token-revoked' ||
        code === 'auth/id-token-expired' ||
        code === 'auth/user-disabled' ||
        code === 'auth/argument-error' ||
        msg === 'Correo electrónico sin verificar.'
      ) {
        throw err;
      }
      // If IAM revocation check lacks service permissions, try verifyIdToken without revocation check
      try {
        const decoded = await adminAuth.verifyIdToken(idToken, false);
        if (decoded.email_verified !== true) {
          throw new Error('Correo electrónico sin verificar.');
        }
        return {
          uid: decoded.uid,
          email: typeof decoded.email === 'string' ? decoded.email : '',
          emailVerified: true,
          authTimeSec: typeof decoded.auth_time === 'number' ? decoded.auth_time : undefined,
          iatSec: typeof decoded.iat === 'number' ? decoded.iat : undefined,
          verifiedVia: 'admin_sdk',
        };
      } catch (innerErr) {
        const innerCode = (innerErr as { code?: string })?.code || '';
        if (
          innerCode === 'auth/id-token-expired' ||
          innerCode === 'auth/user-disabled' ||
          innerCode === 'auth/argument-error'
        ) {
          throw innerErr;
        }
      }
    }
  }

  return verifyFirebaseIdTokenWithX509(idToken);
}

async function authenticateBearerRequest(
  req: Request,
  res: Response
): Promise<VerifiedFirebaseToken | null> {
  const authHeader = String(req.headers.authorization || '');
  const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) {
    res.status(401).json({ ok: false, error: 'Se requiere Bearer token de Firebase Auth.' });
    return null;
  }
  try {
    return await verifyFirebaseIdToken(tokenMatch[1].trim());
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Token de autenticación inválido.';
    const status = msg === 'Correo electrónico sin verificar.' ? 403 : 401;
    res.status(status).json({
      ok: false,
      error: msg,
    });
    return null;
  }
}

function requireAdmin(verified: VerifiedFirebaseToken, res: Response): boolean {
  if (verified.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    res.status(403).json({
      ok: false,
      error: 'Solo el administrador autorizado puede acceder a este recurso.',
    });
    return false;
  }
  return true;
}

function isStripeSecretConfigured(): boolean {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  return Boolean(key && !key.includes('MY_STRIPE'));
}

export function isLocalDevEvalEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== 'production' && env.ALBA_ENABLE_LOCAL_DEV_EVAL === 'true';
}

const PROXY_FORWARD_HEADERS = [
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'forwarded',
  'x-real-ip',
  'via',
  'cf-connecting-ip',
  'x-cloud-trace-context',
] as const;

const LOOPBACK_ADDRS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function isStrictLoopbackLocalRequest(req: Request): boolean {
  for (const h of PROXY_FORWARD_HEADERS) {
    if (req.headers[h] !== undefined) {
      return false;
    }
  }
  const remoteAddr = req.socket?.remoteAddress || '';
  if (!LOOPBACK_ADDRS.has(remoteAddr)) {
    return false;
  }
  const localAddr = req.socket?.localAddress || '';
  if (localAddr && !LOOPBACK_ADDRS.has(localAddr)) {
    return false;
  }
  const hostHeader = String(req.headers.host || '').trim();
  if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(hostHeader)) {
    return false;
  }
  return true;
}

function isValidWebAuthnRpId(rpID: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i.test(
    rpID
  );
}

function parseConfiguredWebAuthnOrigins(rawOrigins: string): string[] {
  if (!rawOrigins.trim()) return [];
  const entries = rawOrigins
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const validOrigins: string[] = [];
  for (const entry of entries) {
    try {
      const parsed = new URL(entry);
      const host = parsed.hostname.toLowerCase();
      const isHttps = parsed.protocol === 'https:';
      const isLocalHttp =
        parsed.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1');
      if ((isHttps || isLocalHttp) && !validOrigins.includes(parsed.origin)) {
        validOrigins.push(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entry
    }
  }
  return validOrigins;
}

export function resolveWebAuthnRpAndOrigin(
  _req?: Request,
  env: NodeJS.ProcessEnv = process.env
): {
  configured: boolean;
  rpID: string;
  origin: string;
  origins: string[];
} {
  // Strictly environment-derived WebAuthn RP ID & allowed origins: never trust Host/X-Forwarded-Host/Origin headers
  const envRpId = (env.WEBAUTHN_RP_ID || '').trim().toLowerCase();
  const envOrigins = parseConfiguredWebAuthnOrigins(env.WEBAUTHN_ORIGINS || '');
  const hasExplicitRp = Boolean(envRpId && isValidWebAuthnRpId(envRpId));
  const hasExplicitOrigins = envOrigins.length > 0;

  if (env.NODE_ENV === 'production') {
    if (!hasExplicitRp || !hasExplicitOrigins) {
      return {
        configured: false,
        rpID: '',
        origin: '',
        origins: [],
      };
    }
    return {
      configured: true,
      rpID: envRpId,
      origin: envOrigins[0],
      origins: envOrigins,
    };
  }

  if (hasExplicitRp && hasExplicitOrigins) {
    return {
      configured: true,
      rpID: envRpId,
      origin: envOrigins[0],
      origins: envOrigins,
    };
  }

  const devRpId = hasExplicitRp ? envRpId : 'localhost';
  const devOrigins = hasExplicitOrigins
    ? envOrigins
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  return {
    configured: true,
    rpID: devRpId,
    origin: devOrigins[0],
    origins: devOrigins,
  };
}

export function resolveCheckoutAppOrigin(env: NodeJS.ProcessEnv = process.env): string | null {
  const isProd = env.NODE_ENV === 'production';
  const tryValidOrigin = (raw: string | undefined, rejectPreviewHosts = false): string | null => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.username || parsed.password) return null;
      const host = parsed.hostname.toLowerCase();
      if (rejectPreviewHosts && (host.includes('aistudio.google.com') || host.includes('ai.studio'))) {
        return null;
      }
      if (parsed.protocol === 'https:') {
        return parsed.origin;
      }
      if (!isProd && parsed.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1')) {
        return parsed.origin;
      }
      return null;
    } catch {
      return null;
    }
  };

  const fromAppUrl = tryValidOrigin(env.APP_URL, false);
  if (fromAppUrl) return fromAppUrl;

  const webAuthnOrigins = parseConfiguredWebAuthnOrigins(env.WEBAUTHN_ORIGINS || '');
  for (const origin of webAuthnOrigins) {
    const valid = tryValidOrigin(origin, false);
    if (valid) return valid;
  }

  const fromViteUrl = tryValidOrigin(env.VITE_APP_URL, true);
  if (fromViteUrl) return fromViteUrl;

  if (isProd) {
    return null;
  }

  return `http://localhost:${Number(env.PORT) || PORT}`;
}

const FIRESTORE_IAM_PERMISSION_ERROR_MESSAGE =
  'El servidor no tiene permiso IAM sobre Firestore en tu proyecto. Otorga el rol Cloud Datastore User (roles/datastore.user) a la cuenta de servicio del entorno en Google Cloud IAM y vuelve a intentarlo.';

function isFirestorePermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /PERMISSION_DENIED|Missing or insufficient permissions/i.test(err);
  }
  const code = (err as { code?: unknown }).code;
  if (code === 7 || code === '7' || code === 'permission-denied' || code === 'PERMISSION_DENIED') {
    return true;
  }
  const msg = err instanceof Error ? err.message : String((err as { message?: unknown }).message || '');
  return /\b7\s+PERMISSION_DENIED\b|PERMISSION_DENIED|Missing or insufficient permissions/i.test(msg);
}

export function createRequireRecentMfaMiddleware(
  resolveStore: () => MfaStoreAdapter = createDefaultMfaStoreAdapter,
  authenticateFn: (req: Request, res: Response) => Promise<VerifiedFirebaseToken | null> = authenticateBearerRequest,
  middlewareOptions?: { mandatory?: boolean; requireWhenEnabled?: boolean; mandatoryForQrOwner?: boolean }
) {
  return async (
    req: Request,
    res: Response,
    next: express.NextFunction
  ): Promise<void> => {
    const existing = res.locals.verifiedToken as VerifiedFirebaseToken | undefined;
    const verified = existing ?? (await authenticateFn(req, res));
    if (!verified) return;
    res.locals.verifiedToken = verified;

    try {
      const sessionStamp = extractTokenSessionStamp(verified);
      const isAdminEmail = verified.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
      const isQrOwner =
        Boolean(middlewareOptions?.mandatoryForQrOwner) && isQrGeneratorOwnerEmail(verified.email);
      const check = await verifyRecentMfaForUser(
        {
          uid: verified.uid,
          sessionStamp,
          requireSessionMatch: true,
          mandatory: Boolean(middlewareOptions?.mandatory || isAdminEmail || isQrOwner),
          requireWhenEnabled: Boolean(middlewareOptions?.requireWhenEnabled),
        },
        resolveStore()
      );
      if (!check.allowed) {
        res.status(403).json({
          ok: false,
          code: 'MFA_REQUIRED',
          error:
            'Se requiere verificación reciente en dos pasos (2FA) en esta sesión para completar esta acción sensible.',
        });
        return;
      }
      next();
    } catch (err) {
      const safe = sanitizeSecretFreeError(err);
      if (safe.startsWith('MFA_NOT_CONFIGURED:')) {
        res.status(503).json({
          ok: false,
          configured: false,
          error: safe.replace(/^MFA_NOT_CONFIGURED:\s*/, ''),
        });
        return;
      }
      if (isFirestorePermissionDeniedError(err)) {
        res.status(403).json({
          ok: false,
          code: 'FIRESTORE_IAM_PERMISSION_DENIED',
          error: FIRESTORE_IAM_PERMISSION_ERROR_MESSAGE,
        });
        return;
      }
      res.status(500).json({
        ok: false,
        error: 'No se pudo comprobar el estado reciente de 2FA en el servidor.',
      });
    }
  };
}

export const PRODUCTION_CSP_HEADER = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://checkout.stripe.com",
  "script-src 'self' 'wasm-unsafe-eval' https://apis.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https: wss:",
  "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://checkout.stripe.com",
  "worker-src 'self' blob:",
].join('; ');

export const PERMISSIONS_POLICY_HEADER =
  'camera=(self), microphone=(self), publickey-credentials-get=(self), publickey-credentials-create=(self), geolocation=(), payment=(), usb=()';

const SAFE_CREATOR_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_MONETIZATION_PERIODS = new Set<MonetizationPeriodKey>([
  'today',
  '7d',
  '30d',
  'this_month',
  'last_month',
  'custom',
]);
const VALID_SELF_REPORTED_LEVELS = new Set(['beginner', 'intermediate', 'advanced']);
const VALID_LIMITATIONS = new Set([
  'wrist_pain',
  'elbow_tendonitis',
  'shoulder_impingement',
  'lower_back',
  'knee_pain',
  'ankle_mobility',
  'hamstring_tightness',
]);
const VALID_ADAPTATION_SIGNAL_TYPES = new Set([
  'progression_ready',
  'plateau_detected',
  'sustained_drop',
  'low_adherence',
  'overload_risk',
  'technical_improvement',
]);
const VALID_ADAPTATION_SEVERITIES = new Set(['info', 'warning', 'action_recommended']);
const VALID_ADAPTATION_PROPOSAL_KINDS = new Set([
  'deload',
  'progress_load',
  'reduce_volume',
  'adjust_frequency',
  'regression_bridge',
]);
const VALID_MESOCYCLE_PHASES = new Set([
  'adaptacion',
  'acumulacion',
  'intensificacion',
  'pico',
  'descarga',
]);

function boundedStringArray(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeCoachMemoryPayload(raw: unknown): NonNullable<
  Parameters<typeof planTrainingProgramWithGemini>[0]['knownContext']['coachMemory']
> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const out: NonNullable<
    Parameters<typeof planTrainingProgramWithGemini>[0]['knownContext']['coachMemory']
  > = {};
  if (typeof obj.preferredDiscipline === 'string' && obj.preferredDiscipline.trim()) {
    out.preferredDiscipline = obj.preferredDiscipline.trim().slice(0, 40);
  }
  const preferredEquipment = boundedStringArray(obj.preferredEquipment, 10, 40);
  if (preferredEquipment.length > 0) out.preferredEquipment = preferredEquipment;
  const jointLimitations = boundedStringArray(obj.jointLimitations, 8, 40);
  if (jointLimitations.length > 0) out.jointLimitations = jointLimitations;
  const preferredExercises = boundedStringArray(obj.preferredExercises, 12, 60);
  if (preferredExercises.length > 0) out.preferredExercises = preferredExercises;
  const avoidedExercises = boundedStringArray(obj.avoidedExercises, 12, 60);
  if (avoidedExercises.length > 0) out.avoidedExercises = avoidedExercises;
  if (typeof obj.weeklyDaysPreference === 'number' && Number.isFinite(obj.weeklyDaysPreference)) {
    out.weeklyDaysPreference = Math.max(1, Math.min(7, Math.round(obj.weeklyDaysPreference)));
  }
  if (
    typeof obj.sessionMinutesPreference === 'number' &&
    Number.isFinite(obj.sessionMinutesPreference)
  ) {
    out.sessionMinutesPreference = Math.max(
      15,
      Math.min(180, Math.round(obj.sessionMinutesPreference))
    );
  }
  if (typeof obj.coachingNotes === 'string' && obj.coachingNotes.trim()) {
    out.coachingNotes = obj.coachingNotes.trim().slice(0, 260);
  }
  return out;
}

function sanitizeAssessmentOverridePayload(
  raw: unknown
): Parameters<typeof planTrainingProgramWithGemini>[0]['knownContext']['assessmentOverride'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: NonNullable<
    Parameters<typeof planTrainingProgramWithGemini>[0]['knownContext']['assessmentOverride']
  > = {};
  if (
    typeof obj.selfReportedLevel === 'string' &&
    VALID_SELF_REPORTED_LEVELS.has(obj.selfReportedLevel)
  ) {
    out.selfReportedLevel = obj.selfReportedLevel as 'beginner' | 'intermediate' | 'advanced';
  }
  const boundedIntField = (val: unknown, min: number, max: number): number | undefined =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, Math.round(val)))
      : undefined;

  const yearsTraining = boundedIntField(obj.yearsTraining, 0, 80);
  if (yearsTraining !== undefined) out.yearsTraining = yearsTraining;
  const maxStrictPullUps = boundedIntField(obj.maxStrictPullUps, 0, 100);
  if (maxStrictPullUps !== undefined) out.maxStrictPullUps = maxStrictPullUps;
  const maxStrictPushUps = boundedIntField(obj.maxStrictPushUps, 0, 250);
  if (maxStrictPushUps !== undefined) out.maxStrictPushUps = maxStrictPushUps;
  const maxStrictDips = boundedIntField(obj.maxStrictDips, 0, 150);
  if (maxStrictDips !== undefined) out.maxStrictDips = maxStrictDips;
  const hollowBodySeconds = boundedIntField(obj.hollowBodySeconds, 0, 600);
  if (hollowBodySeconds !== undefined) out.hollowBodySeconds = hollowBodySeconds;
  const lSitHoldSeconds = boundedIntField(obj.lSitHoldSeconds, 0, 300);
  if (lSitHoldSeconds !== undefined) out.lSitHoldSeconds = lSitHoldSeconds;
  const wallHandstandSeconds = boundedIntField(obj.wallHandstandSeconds, 0, 600);
  if (wallHandstandSeconds !== undefined) out.wallHandstandSeconds = wallHandstandSeconds;
  const freestandingHandstandSeconds = boundedIntField(obj.freestandingHandstandSeconds, 0, 300);
  if (freestandingHandstandSeconds !== undefined) {
    out.freestandingHandstandSeconds = freestandingHandstandSeconds;
  }
  const squat1RmKg = boundedIntField(obj.squat1RmKg, 0, 500);
  if (squat1RmKg !== undefined) out.squat1RmKg = squat1RmKg;
  const bench1RmKg = boundedIntField(obj.bench1RmKg, 0, 500);
  if (bench1RmKg !== undefined) out.bench1RmKg = bench1RmKg;
  const deadlift1RmKg = boundedIntField(obj.deadlift1RmKg, 0, 600);
  if (deadlift1RmKg !== undefined) out.deadlift1RmKg = deadlift1RmKg;
  const bodyweightKg = boundedIntField(obj.bodyweightKg, 25, 350);
  if (bodyweightKg !== undefined) out.bodyweightKg = bodyweightKg;
  const wristComfortScore = boundedIntField(obj.wristComfortScore, 1, 5);
  if (wristComfortScore !== undefined) {
    out.wristComfortScore = wristComfortScore as 1 | 2 | 3 | 4 | 5;
  }
  const shoulderFlexionScore = boundedIntField(obj.shoulderFlexionScore, 1, 5);
  if (shoulderFlexionScore !== undefined) {
    out.shoulderFlexionScore = shoulderFlexionScore as 1 | 2 | 3 | 4 | 5;
  }
  const pikeCompressionScore = boundedIntField(obj.pikeCompressionScore, 1, 5);
  if (pikeCompressionScore !== undefined) {
    out.pikeCompressionScore = pikeCompressionScore as 1 | 2 | 3 | 4 | 5;
  }
  if (obj.fatigueStatus === 'fresh' || obj.fatigueStatus === 'normal' || obj.fatigueStatus === 'fatigued') {
    out.fatigueStatus = obj.fatigueStatus;
  }
  if (Array.isArray(obj.limitations)) {
    out.limitations = obj.limitations
      .filter((l): l is string => typeof l === 'string' && VALID_LIMITATIONS.has(l))
      .slice(0, 7) as NonNullable<typeof out.limitations>;
  }
  return out;
}

function sanitizeFlatRecord(raw: unknown, maxKeys = 12): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, maxKeys);
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    const safeKey = k.slice(0, 48);
    if (typeof v === 'string') out[safeKey] = v.slice(0, 140);
    else if (typeof v === 'number' && Number.isFinite(v)) out[safeKey] = v;
    else if (typeof v === 'boolean') out[safeKey] = v;
  }
  return out;
}

function sanitizeExplainSessions(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 7).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      title: typeof obj.title === 'string' ? obj.title.slice(0, 80) : '',
      dayRoleLabel: typeof obj.dayRoleLabel === 'string' ? obj.dayRoleLabel.slice(0, 60) : '',
      exercises: boundedStringArray(obj.exercises, 12, 60),
    };
  });
}

function sanitizeEvidenceSummaries(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      title: typeof obj.title === 'string' ? obj.title.slice(0, 160) : '',
      authors: typeof obj.authors === 'string' ? obj.authors.slice(0, 100) : '',
      year:
        typeof obj.year === 'number' && Number.isFinite(obj.year)
          ? Math.round(obj.year)
          : new Date().getFullYear(),
      confidenceLevel:
        typeof obj.confidenceLevel === 'string' ? obj.confidenceLevel.slice(0, 40) : '',
      limitations: typeof obj.limitations === 'string' ? obj.limitations.slice(0, 200) : '',
    };
  });
}

function sanitizeActiveProgramsPayload(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw.slice(0, 5).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      id: typeof obj.id === 'string' ? obj.id.slice(0, 64) : '',
      title: typeof obj.title === 'string' ? obj.title.slice(0, 90) : '',
      disciplineId: typeof obj.disciplineId === 'string' ? obj.disciplineId.slice(0, 40) : '',
      objectiveLabel:
        typeof obj.objectiveLabel === 'string' ? obj.objectiveLabel.slice(0, 90) : '',
      methodologyLabel:
        typeof obj.methodologyLabel === 'string' ? obj.methodologyLabel.slice(0, 90) : '',
      evaluatedLevel:
        typeof obj.evaluatedLevel === 'string' ? obj.evaluatedLevel.slice(0, 24) : '',
      status: typeof obj.status === 'string' ? obj.status.slice(0, 24) : '',
      currentVersion:
        typeof obj.currentVersion === 'number' && Number.isFinite(obj.currentVersion)
          ? Math.max(1, Math.round(obj.currentVersion))
          : 1,
      ...(typeof obj.mesocyclePhaseLabel === 'string'
        ? { mesocyclePhaseLabel: obj.mesocyclePhaseLabel.slice(0, 60) }
        : {}),
      adherencePct:
        typeof obj.adherencePct === 'number' && Number.isFinite(obj.adherencePct)
          ? Math.max(0, Math.min(100, obj.adherencePct))
          : null,
      averageRpe:
        typeof obj.averageRpe === 'number' && Number.isFinite(obj.averageRpe)
          ? Math.max(0, Math.min(10, obj.averageRpe))
          : null,
      ...(typeof obj.adaptationSignalSummary === 'string'
        ? { adaptationSignalSummary: obj.adaptationSignalSummary.slice(0, 140) }
        : {}),
    };
  });
}

function sanitizeRoutineDetailsPayload(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw.slice(0, 10).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      id: typeof obj.id === 'string' ? obj.id.slice(0, 64) : '',
      title: typeof obj.title === 'string' ? obj.title.slice(0, 80) : '',
      ...(typeof obj.discipline === 'string' ? { discipline: obj.discipline.slice(0, 40) } : {}),
      scheduledDays: boundedStringArray(obj.scheduledDays, 7, 16),
      exercises: boundedStringArray(obj.exercises, 14, 60),
    };
  });
}

function sanitizeAdaptProgramPayload(raw: unknown): HybridCoachAdaptInput['program'] | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 100) : '';
  if (!id || !title) return null;
  return {
    id,
    title,
    disciplineId:
      typeof obj.disciplineId === 'string' ? obj.disciplineId.slice(0, 40) : 'hypertrophy',
    objectiveLabel:
      typeof obj.objectiveLabel === 'string' ? obj.objectiveLabel.slice(0, 90) : '',
    methodologyLabel:
      typeof obj.methodologyLabel === 'string' ? obj.methodologyLabel.slice(0, 90) : '',
    evaluatedLevel:
      typeof obj.evaluatedLevel === 'string' ? obj.evaluatedLevel.slice(0, 24) : 'beginner',
    status: typeof obj.status === 'string' ? obj.status.slice(0, 24) : 'active',
    currentVersion:
      typeof obj.currentVersion === 'number' && Number.isFinite(obj.currentVersion)
        ? Math.max(1, Math.round(obj.currentVersion))
        : 1,
    daysPerWeek:
      typeof obj.daysPerWeek === 'number' && Number.isFinite(obj.daysPerWeek)
        ? Math.max(1, Math.min(7, Math.round(obj.daysPerWeek)))
        : 3,
    ...(typeof obj.mesocyclePhase === 'string'
      ? {
          mesocyclePhase: obj.mesocyclePhase.slice(0, 40) as NonNullable<
            HybridCoachAdaptInput['program']['mesocyclePhase']
          >,
        }
      : {}),
    ...(typeof obj.mesocyclePhaseLabel === 'string'
      ? { mesocyclePhaseLabel: obj.mesocyclePhaseLabel.slice(0, 60) }
      : {}),
    adherencePct:
      typeof obj.adherencePct === 'number' && Number.isFinite(obj.adherencePct)
        ? Math.max(0, Math.min(100, obj.adherencePct))
        : null,
    averageRpe:
      typeof obj.averageRpe === 'number' && Number.isFinite(obj.averageRpe)
        ? Math.max(0, Math.min(10, obj.averageRpe))
        : null,
  };
}

function sanitizeAdaptSessionsSummary(raw: unknown): HybridCoachAdaptInput['sessionsSummary'] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 7).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawExercises = Array.isArray(obj.exercises) ? obj.exercises.slice(0, 14) : [];
    return {
      title: typeof obj.title === 'string' ? obj.title.slice(0, 80) : '',
      scheduledDays: boundedStringArray(obj.scheduledDays, 7, 16),
      exercises: rawExercises.map((ex) => {
        const exObj = (ex && typeof ex === 'object' ? ex : {}) as Record<string, unknown>;
        return {
          name: typeof exObj.name === 'string' ? exObj.name.slice(0, 60) : '',
          sets:
            typeof exObj.sets === 'number' && Number.isFinite(exObj.sets)
              ? Math.max(1, Math.min(20, Math.round(exObj.sets)))
              : 3,
          reps: typeof exObj.reps === 'string' ? exObj.reps.slice(0, 24) : '8-12',
          weightKg:
            typeof exObj.weightKg === 'number' && Number.isFinite(exObj.weightKg)
              ? Math.max(0, Math.min(1000, exObj.weightKg))
              : 0,
        };
      }),
    };
  });
}

function sanitizeAdaptSignals(raw: unknown): HybridCoachAdaptInput['deterministicSignals'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 12)
    .map((obj) => ({
      type: (typeof obj.type === 'string' && VALID_ADAPTATION_SIGNAL_TYPES.has(obj.type)
        ? obj.type
        : 'plateau_detected') as HybridCoachAdaptInput['deterministicSignals'][number]['type'],
      severity: (typeof obj.severity === 'string' && VALID_ADAPTATION_SEVERITIES.has(obj.severity)
        ? obj.severity
        : 'info') as HybridCoachAdaptInput['deterministicSignals'][number]['severity'],
      title: typeof obj.title === 'string' ? obj.title.slice(0, 90) : '',
      detail: typeof obj.detail === 'string' ? obj.detail.slice(0, 180) : '',
      evidenceSummary:
        typeof obj.evidenceSummary === 'string' ? obj.evidenceSummary.slice(0, 180) : '',
      ...(typeof obj.exerciseName === 'string'
        ? { exerciseName: obj.exerciseName.slice(0, 60) }
        : {}),
    }));
}

function sanitizeAdaptProposal(raw: unknown): HybridCoachAdaptInput['deterministicProposal'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  return {
    id: typeof obj.id === 'string' ? obj.id.slice(0, 64) : 'prop',
    kind: (typeof obj.kind === 'string' && VALID_ADAPTATION_PROPOSAL_KINDS.has(obj.kind)
      ? obj.kind
      : 'deload') as NonNullable<HybridCoachAdaptInput['deterministicProposal']>['kind'],
    title: typeof obj.title === 'string' ? obj.title.slice(0, 100) : '',
    rationale: typeof obj.rationale === 'string' ? obj.rationale.slice(0, 240) : '',
    requiresUserConfirmation: true,
    proposedChangesSummary:
      typeof obj.proposedChangesSummary === 'string'
        ? obj.proposedChangesSummary.slice(0, 200)
        : '',
    ...(typeof obj.targetPhase === 'string' && VALID_MESOCYCLE_PHASES.has(obj.targetPhase)
      ? {
          targetPhase: obj.targetPhase as NonNullable<
            HybridCoachAdaptInput['deterministicProposal']
          >['targetPhase'],
        }
      : {}),
    signals: sanitizeAdaptSignals(obj.signals),
  };
}

function sanitizeRecentValidLiftLogs(
  raw: unknown
): HybridCoachAdaptInput['recentValidLiftLogs'] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-18).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      exerciseName: typeof obj.exerciseName === 'string' ? obj.exerciseName.slice(0, 60) : '',
      weightKg:
        typeof obj.weightKg === 'number' && Number.isFinite(obj.weightKg)
          ? Math.max(0, Math.min(1000, obj.weightKg))
          : 0,
      reps:
        typeof obj.reps === 'number' && Number.isFinite(obj.reps)
          ? Math.max(0, Math.min(200, Math.round(obj.reps)))
          : 0,
      sets:
        typeof obj.sets === 'number' && Number.isFinite(obj.sets)
          ? Math.max(0, Math.min(30, Math.round(obj.sets)))
          : 0,
      ...(typeof obj.rpe === 'number' && Number.isFinite(obj.rpe)
        ? { rpe: Math.max(1, Math.min(10, obj.rpe)) }
        : {}),
      ...(typeof obj.durationSeconds === 'number' && Number.isFinite(obj.durationSeconds)
        ? { durationSeconds: Math.max(0, Math.min(3600, Math.round(obj.durationSeconds))) }
        : {}),
      dateKey: typeof obj.dateKey === 'string' ? obj.dateKey.slice(0, 12) : '',
    };
  });
}

export async function createAlbaApp(options?: {
  skipFrontendMiddleware?: boolean;
  verifyBearerTokenOverride?: (token: string) => Promise<VerifiedFirebaseToken>;
  mfaStoreOverride?: MfaStoreAdapter;
  accountAdapterOverride?: AccountServiceAdapter;
  adminOpsAdapterOverride?: AdminOperationsAdapter;
  verifyGeminiConnectionOverride?: typeof verifyGeminiConnection;
}): Promise<express.Express> {
  const app = express();
  app.disable('x-powered-by');
  const runGeminiConnectionCheck = options?.verifyGeminiConnectionOverride ?? verifyGeminiConnection;

  const verifyBearerFn = async (req: Request, res: Response): Promise<VerifiedFirebaseToken | null> => {
    const existing = res.locals.verifiedToken as VerifiedFirebaseToken | undefined;
    if (existing) {
      if (existing.emailVerified !== true) {
        res.status(403).json({
          ok: false,
          error: 'Debes verificar tu correo electrónico para acceder a este recurso.',
        });
        return null;
      }
      return existing;
    }
    if (!options?.verifyBearerTokenOverride) {
      const verified = await authenticateBearerRequest(req, res);
      if (verified) res.locals.verifiedToken = verified;
      return verified;
    }
    const authHeader = String(req.headers.authorization || '');
    const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) {
      res.status(401).json({ ok: false, error: 'Se requiere Bearer token de Firebase Auth.' });
      return null;
    }
    try {
      const verified = await options.verifyBearerTokenOverride(tokenMatch[1].trim());
      if (verified.emailVerified !== true) {
        res.status(403).json({
          ok: false,
          error: 'Debes verificar tu correo electrónico para acceder a este recurso.',
        });
        return null;
      }
      res.locals.verifiedToken = verified;
      return verified;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Token de autenticación inválido.';
      const status = msg === 'Correo electrónico sin verificar.' ? 403 : 401;
      res.status(status).json({
        ok: false,
        error: msg,
      });
      return null;
    }
  };

  const getMfaStore = (): MfaStoreAdapter =>
    options?.mfaStoreOverride ?? createDefaultMfaStoreAdapter();

  const getAccountAdapter = (): AccountServiceAdapter | null => {
    if (options?.accountAdapterOverride) {
      return options.accountAdapterOverride;
    }
    const adminDb = getAdminFirestore();
    const adminAuth = getAdminAuth();
    if (!adminDb || !adminAuth) {
      return null;
    }
    return createFirestoreAccountAdapter(adminDb, adminAuth);
  };

  const getAdminOpsAdapter = (): AdminOperationsAdapter | null => {
    if (options?.adminOpsAdapterOverride) {
      return options.adminOpsAdapterOverride;
    }
    const adminDb = getAdminFirestore();
    if (!adminDb) {
      return null;
    }
    return createFirestoreAdminOperationsAdapter(adminDb);
  };

  const requireRecentMfa = createRequireRecentMfaMiddleware(getMfaStore, verifyBearerFn);
  const requireMandatoryMfa = createRequireRecentMfaMiddleware(getMfaStore, verifyBearerFn, {
    mandatory: true,
  });
  const requireMfaWhenEnabled = createRequireRecentMfaMiddleware(getMfaStore, verifyBearerFn, {
    requireWhenEnabled: true,
  });
  const requireQrAdminMfa = createRequireRecentMfaMiddleware(getMfaStore, verifyBearerFn, {
    requireWhenEnabled: true,
    mandatoryForQrOwner: true,
  });

  // Per-user sliding-window rate limiter for membership changes / Elite QR redemption
  const MEMBERSHIP_CHANGE_WINDOW_MS = 10 * 60_000;
  const MEMBERSHIP_CHANGE_MAX_REQUESTS = 8;
  const membershipChangeAttemptsByUid = new Map<string, number[]>();
  const checkMembershipChangeRateLimit = (
    uid: string,
    nowMs = Date.now()
  ): { allowed: boolean; retryAfterSeconds: number } => {
    const recent = (membershipChangeAttemptsByUid.get(uid) || []).filter(
      (ts) => nowMs - ts < MEMBERSHIP_CHANGE_WINDOW_MS
    );
    if (recent.length >= MEMBERSHIP_CHANGE_MAX_REQUESTS) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + MEMBERSHIP_CHANGE_WINDOW_MS - nowMs) / 1000)
      );
      membershipChangeAttemptsByUid.set(uid, recent);
      return { allowed: false, retryAfterSeconds };
    }
    recent.push(nowMs);
    membershipChangeAttemptsByUid.set(uid, recent);
    if (membershipChangeAttemptsByUid.size > 2000) {
      for (const [key, timestamps] of membershipChangeAttemptsByUid.entries()) {
        if (timestamps.every((ts) => nowMs - ts >= MEMBERSHIP_CHANGE_WINDOW_MS)) {
          membershipChangeAttemptsByUid.delete(key);
        }
      }
    }
    return { allowed: true, retryAfterSeconds: 0 };
  };

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', PERMISSIONS_POLICY_HEADER);
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', PRODUCTION_CSP_HEADER);
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const allowedOrigin = resolveAllowedNativeCorsOrigin(
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined
    );
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Alba-Mfa-Session, X-Alba-Client'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Stripe Webhook MUST receive unparsed raw body before express.json()
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req: Request, res: Response) => {
      const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
      if (!secret) {
        res.status(503).json({
          ok: false,
          configured: false,
          error:
            'STRIPE_WEBHOOK_SECRET no configurado en el servidor. Configura el secreto de Stripe antes de habilitar webhooks reales.',
        });
        return;
      }

      const sigHeader = String(req.headers['stripe-signature'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

      let event;
      try {
        event = verifyAndParseStripeEvent(
          rawBody,
          sigHeader,
          secret,
          process.env.STRIPE_SECRET_KEY
        );
      } catch (err) {
        res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Firma Stripe-Signature inválida o payload inválido.',
        });
        return;
      }

      const adminDb = getAdminFirestore();
      if (!adminDb) {
        res.status(503).json({
          ok: false,
          confirmed: false,
          signatureVerified: true,
          eventId: event.id,
          eventType: event.type,
          error:
            'Firma verificada, pero Firebase Admin SDK no está disponible en el servidor. No se confirmó ni activó ninguna suscripción.',
        });
        return;
      }

      try {
        const result = await processStripeWebhookEvent(
          event,
          createFirestoreWebhookAdapter(adminDb)
        );
        res.status(200).json(result);
      } catch (err) {
        console.error('[StripeWebhook] Error procesando evento:', sanitizeSecretFreeError(err));
        res.status(500).json({
          ok: false,
          eventId: event.id,
          eventType: event.type,
          error: 'Error transaccional procesando el webhook en Firestore.',
        });
      }
    }
  );

  // Larger JSON body ONLY for image upload endpoint to Gemini food scanner (supports primary + optional 2nd angle photo)
  app.post(
    '/api/ai/food-analyze',
    express.json({ limit: '10mb' }),
    async (req: Request, res: Response) => {
      const timing = createServerTimingTracker();
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;

      const body = (req.body || {}) as {
        imageBase64?: unknown;
        mimeType?: unknown;
        secondaryImageBase64?: unknown;
        secondaryMimeType?: unknown;
        calibration?: unknown;
        imageQualityOk?: unknown;
        hintText?: unknown;
        sportContext?: {
          goal?: unknown;
          weightKg?: unknown;
          isTrainingDay?: unknown;
          trainingIntensity?: unknown;
          trainingDayLabel?: unknown;
          mealTiming?: unknown;
        };
      };
      if (typeof body.imageBase64 !== 'string' || typeof body.mimeType !== 'string') {
        timing.applyHeader(res);
        res.status(200).json({
          ok: true,
          degraded: true,
          degradedReason: 'imagen_invalida',
          userMessage:
            'No pudimos leer esa imagen. Elige otra foto en formato JPG, PNG o WebP, o registra tu comida abajo.',
          dishTitle: '',
          modelUsed: 'gemini-4-hydrogen',
          notes: '',
          usdaConfigured: isUsdaConfigured(),
          items: [],
          usage: getUnlimitedFoodScannerUsage(),
        });
        return;
      }

      const secondaryImageBase64 =
        typeof body.secondaryImageBase64 === 'string' && body.secondaryImageBase64.length > 0
          ? body.secondaryImageBase64
          : undefined;
      const secondaryMimeType =
        typeof body.secondaryMimeType === 'string' && body.secondaryMimeType.length > 0
          ? body.secondaryMimeType
          : undefined;
      const sanitizedCalibration = body.calibration
        ? sanitizeVisualCalibration({
            ...(typeof body.calibration === 'object' && body.calibration !== null
              ? (body.calibration as Record<string, unknown>)
              : {}),
            hasSecondaryPhoto: Boolean(secondaryImageBase64 && secondaryMimeType),
          })
        : secondaryImageBase64 && secondaryMimeType
        ? sanitizeVisualCalibration({ kind: 'none', hasSecondaryPhoto: true })
        : undefined;
      const imageQualityOk =
        typeof body.imageQualityOk === 'boolean' ? body.imageQualityOk : true;

      const rawSport = body.sportContext && typeof body.sportContext === 'object' ? body.sportContext : null;
      const sanitizedSportContext = rawSport
        ? {
            goal: typeof rawSport.goal === 'string' ? rawSport.goal.slice(0, 40) : undefined,
            weightKg:
              typeof rawSport.weightKg === 'number' && Number.isFinite(rawSport.weightKg)
                ? rawSport.weightKg
                : null,
            isTrainingDay:
              typeof rawSport.isTrainingDay === 'boolean' ? rawSport.isTrainingDay : undefined,
            trainingIntensity: (
              rawSport.trainingIntensity === 'alta' ||
              rawSport.trainingIntensity === 'moderada' ||
              rawSport.trainingIntensity === 'descanso'
                ? rawSport.trainingIntensity
                : undefined
            ) as 'alta' | 'moderada' | 'descanso' | undefined,
            trainingDayLabel:
              typeof rawSport.trainingDayLabel === 'string'
                ? rawSport.trainingDayLabel.slice(0, 80)
                : undefined,
            mealTiming: (
              rawSport.mealTiming === 'dia_general' ||
              rawSport.mealTiming === 'pre_entreno' ||
              rawSport.mealTiming === 'post_entreno' ||
              rawSport.mealTiming === 'descanso'
                ? rawSport.mealTiming
                : undefined
            ) as 'dia_general' | 'pre_entreno' | 'post_entreno' | 'descanso' | undefined,
          }
        : undefined;

      try {
        const analysis = await analyzeFoodImageWithGemini(
          {
            uid: verified.uid,
            imageBase64: body.imageBase64,
            mimeType: body.mimeType,
            secondaryImageBase64,
            secondaryMimeType,
            calibration: sanitizedCalibration ?? null,
            hintText: typeof body.hintText === 'string' ? body.hintText : undefined,
            sportContext: sanitizedSportContext,
          },
          { returnDegradedOnInvalidImage: true, timeoutMs: 20_000, timing }
        );

        if (analysis.status === 'degraded' || analysis.items.length === 0) {
          timing.set('fuentes', 0, 'Fuentes nutricionales');
          timing.applyHeader(res);
          res.status(200).json({
            ok: true,
            degraded: true,
            degradedReason: analysis.degradedReason || 'vacio',
            quotaExhaustedKind: analysis.quotaExhaustedKind,
            userMessage:
              analysis.userMessage ||
              'No pudimos identificar los alimentos automáticamente. Puedes reintentar o elegirlos abajo.',
            cached: false,
            dishTitle: '',
            modelUsed: analysis.modelUsed,
            notes: '',
            usdaConfigured: isUsdaConfigured(),
            items: [],
            usage: analysis.usage,
          });
          return;
        }

        const enriched = await timing.measure(
          'fuentes',
          () =>
            enrichGeminiIngredientsWithDatabases(analysis.items, {
              hintText: typeof body.hintText === 'string' ? body.hintText : undefined,
              calibration: sanitizedCalibration,
              imageQualityOk,
            }),
          'Fuentes nutricionales'
        );

        timing.applyHeader(res);
        res.status(200).json({
          ok: true,
          degraded: false,
          cached: Boolean(analysis.cached),
          dishTitle: analysis.dishTitle,
          modelUsed: analysis.modelUsed,
          notes: analysis.notes,
          usdaConfigured: enriched.usdaConfigured,
          items: enriched.items,
          usage: analysis.usage,
        });
      } catch (err) {
        const safeMsg = sanitizeSecretFreeError(err);
        console.error('[GeminiFoodAnalyze] Degraded fallback:', safeMsg);
        const isQuota = safeMsg.startsWith('RATE_LIMIT_') || /\b429\b|RESOURCE_EXHAUSTED/i.test(safeMsg);
        const isInvalidImage = safeMsg.startsWith('INVALID_IMAGE:');
        const isNotConfigured = safeMsg.startsWith('GEMINI_NOT_CONFIGURED:');
        timing.applyHeader(res);
        res.status(200).json({
          ok: true,
          degraded: true,
          degradedReason: isQuota
            ? 'cuota'
            : isInvalidImage
            ? 'imagen_invalida'
            : isNotConfigured
            ? 'configuracion'
            : 'red',
          userMessage: isQuota
            ? 'El servicio de análisis por foto está temporalmente ocupado. Puedes reintentar en unos segundos o registrar tu comida abajo.'
            : isInvalidImage
            ? 'No pudimos leer esa imagen. Elige otra foto en formato JPG, PNG o WebP.'
            : 'No logramos completar el análisis ahora mismo. Reintenta con un toque o registra tu comida abajo.',
          cached: false,
          dishTitle: '',
          modelUsed: 'gemini-4-hydrogen',
          notes: '',
          usdaConfigured: isUsdaConfigured(),
          items: [],
          usage: getUnlimitedFoodScannerUsage(),
        });
      }
    }
  );

  // Client error intake: strict 4 KB body limit, 20 req/min/IP rate limit, server-side PII stripping & fingerprint grouping
  app.post(
    '/api/client-errors',
    (req: Request, res: Response, next: express.NextFunction) => {
      const contentLen = Number(req.headers['content-length']);
      if (Number.isFinite(contentLen) && contentLen > CLIENT_ERROR_MAX_BYTES) {
        res.status(413).json({
          ok: false,
          error: 'El reporte de error supera el tamaño máximo permitido (4 KB).',
        });
        return;
      }
      express.raw({
        type: ['application/json', 'text/plain'],
        limit: CLIENT_ERROR_MAX_BYTES,
      })(req, res, (err) => {
        if (err) {
          const status =
            typeof err === 'object' && err !== null && 'status' in err
              ? Number((err as { status?: number }).status)
              : 400;
          if (status === 413) {
            res.status(413).json({
              ok: false,
              error: 'El reporte de error supera el tamaño máximo permitido (4 KB).',
            });
            return;
          }
          res.status(400).json({ ok: false, error: 'Formato JSON inválido.' });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const forwarded = req.headers['x-forwarded-for'];
      const clientIp =
        typeof forwarded === 'string' && forwarded.trim()
          ? forwarded.split(',')[0].trim()
          : req.ip || req.socket?.remoteAddress || 'unknown';

      const rate = checkClientErrorIpRateLimit(clientIp);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        res.status(429).json({
          ok: false,
          error: 'Demasiados reportes de error desde esta IP. Intenta nuevamente en un minuto.',
          retryAfterSeconds: rate.retryAfterSeconds,
        });
        return;
      }

      const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      if (rawBuf.length === 0 || rawBuf.length > CLIENT_ERROR_MAX_BYTES) {
        res.status(rawBuf.length > CLIENT_ERROR_MAX_BYTES ? 413 : 400).json({
          ok: false,
          error:
            rawBuf.length > CLIENT_ERROR_MAX_BYTES
              ? 'El reporte de error supera el tamaño máximo permitido (4 KB).'
              : 'El cuerpo del reporte está vacío.',
        });
        return;
      }

      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawBuf.toString('utf8'));
      } catch {
        res.status(400).json({ ok: false, error: 'Cuerpo JSON inválido.' });
        return;
      }

      const sanitized = sanitizeClientErrorPayload(parsedBody, APP_VERSION);
      if (!sanitized) {
        res.status(400).json({
          ok: false,
          error: 'Se requiere un mensaje de error válido.',
        });
        return;
      }

      try {
        const saved = await recordClientError(sanitized);
        res.status(202).json({
          ok: true,
          fingerprint: saved.fingerprint,
          count: saved.count,
        });
      } catch (err) {
        console.error('[ClientErrors] Error guardando reporte:', sanitizeSecretFreeError(err));
        res.status(500).json({
          ok: false,
          error: 'No se pudo registrar el error en este momento.',
        });
      }
    }
  );

  app.use(express.json({ limit: '150kb' }));

  const buildHealthBooleans = () => {
    const adminStatus = getAdminStatus();
    return {
      ok: true,
      stripeSecretConfigured: isStripeSecretConfigured(),
      stripeWebhookConfigured: Boolean((process.env.STRIPE_WEBHOOK_SECRET || '').trim()),
      adminSdkConfigured: Boolean(adminStatus.configured),
      adminAuthConfigured: Boolean(adminStatus.authConfigured),
      geminiConfigured: isGeminiConfigured(),
      usdaConfigured: isUsdaConfigured(),
      mfaEncryptionConfigured: isMfaEncryptionConfigured(),
      turnConfigured: Boolean(
        process.env.TURN_URL && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL
      ),
    };
  };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json(buildHealthBooleans());
  });

  // User-initiated sanitized problem report from Settings ("Reportar un problema")
  app.post('/api/client-problem-reports', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const rate = checkUserProblemReportRateLimit(verified.uid);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: 'Has enviado varios reportes recientemente. Intenta de nuevo en unos minutos.',
        retryAfterSeconds: rate.retryAfterSeconds,
      });
      return;
    }

    const rawBytes = Buffer.byteLength(JSON.stringify(req.body || {}), 'utf8');
    if (rawBytes > PROBLEM_REPORT_MAX_BYTES) {
      res.status(413).json({
        ok: false,
        error: 'El paquete de diagnóstico supera el límite permitido.',
      });
      return;
    }

    const sanitized = sanitizeProblemReportPayload(req.body, APP_VERSION);
    if (!sanitized) {
      res.status(400).json({
        ok: false,
        error: 'Debes confirmar tu consentimiento para enviar el reporte técnico sanitizado.',
      });
      return;
    }

    try {
      const saved = await saveProblemReport(sanitized);
      res.status(201).json({
        ok: true,
        reportId: saved.reportId,
      });
    } catch (err) {
      console.error('[ProblemReport] Error guardando reporte:', sanitizeSecretFreeError(err));
      res.status(500).json({
        ok: false,
        error: 'No se pudo enviar el reporte en este momento.',
      });
    }
  });

  app.post(
    '/api/payments/create-checkout-session',
    requireRecentMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;

    const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
    if (!isStripeSecretConfigured()) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: 'STRIPE_SECRET_KEY no configurada en el servidor.',
      });
      return;
    }

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({
        ok: false,
        configured: false,
        error:
          'Firebase Admin SDK no está disponible en el servidor para garantizar activación autoritativa tras el pago.',
      });
      return;
    }

    try {
      const settingsSnap = await adminDb.collection('gymSettings').doc('monetization').get();
      const rawPrice = Number(settingsSnap.data()?.proPriceUsd);
      const priceUsd = Number.isFinite(rawPrice) && rawPrice >= 1 && rawPrice <= 100 ? rawPrice : 2.99;
      const unitAmountCents = Math.round(priceUsd * 100);

      const origin = resolveCheckoutAppOrigin();
      if (!origin) {
        res.status(503).json({
          ok: false,
          configured: false,
          error:
            'APP_URL o WEBAUTHN_ORIGINS debe configurarse con un origen HTTPS válido en producción para Stripe Checkout.',
        });
        return;
      }

      const stripe = new Stripe(stripeSecret);

      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer_email: verified.email || undefined,
        client_reference_id: verified.uid,
        metadata: { userId: verified.uid },
        subscription_data: {
          metadata: { userId: verified.uid },
        },
        line_items: [
          {
            price_data: {
              currency: 'usd',
              unit_amount: unitAmountCents,
              recurring: { interval: 'month' },
              product_data: {
                name: 'Alba Fitness Pro Mensual',
                description: 'Sin anuncios, publicación multimedia, estudios científicos y Alba Food Scanner.',
              },
            },
            quantity: 1,
          },
        ],
        success_url: `${origin}/?pro_checkout=success`,
        cancel_url: `${origin}/?pro_checkout=cancel`,
      });

      res.status(200).json({ ok: true, sessionId: session.id, url: session.url });
    } catch (err) {
      console.error('[StripeCheckout] Error:', sanitizeSecretFreeError(err));
      res.status(502).json({
        ok: false,
        error: 'No se pudo iniciar la sesión de pago en Stripe.',
      });
    }
  });

  // Explicitly deprecated fixed per-view money printing endpoint
  app.post('/api/creator/settle-views', requireMandatoryMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!requireAdmin(verified, res)) return;
    res.status(410).json({
      ok: false,
      error:
        'Liquidación fija por vistas orgánicas deshabilitada permanentemente. Usa /api/monetization/ad-event y /api/admin/monetization/reconcile para conciliar anuncios válidos 80/20.',
    });
  });

  // Record valid ad impression / completion / organic view
  app.post('/api/monetization/ad-event', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({
        ok: false,
        requiresAdminSdk: true,
        error: 'Firebase Admin SDK no está disponible en el servidor para registrar eventos publicitarios.',
      });
      return;
    }

    const body = (req.body || {}) as {
      adSlot?: unknown;
      eventType?: unknown;
      postId?: unknown;
      creatorId?: unknown;
      sessionId?: unknown;
      durationWatchedSec?: unknown;
      surface?: unknown;
    };

    const adSlot: AdSlotKind = body.adSlot === 'creator_video_ad' ? 'creator_video_ad' : 'platform_ad';
    const eventType: AdEventKind =
      body.eventType === 'ad_completed'
        ? 'ad_completed'
        : body.eventType === 'ad_impression'
        ? 'ad_impression'
        : 'organic_view';

    try {
      const outcome = await recordMonetizationAdEvent(createFirestoreMonetizationAdapter(adminDb), {
        viewerUid: verified.uid,
        adSlot,
        eventType,
        postId: typeof body.postId === 'string' ? body.postId : undefined,
        creatorId: typeof body.creatorId === 'string' ? body.creatorId : undefined,
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
        durationWatchedSec: Number(body.durationWatchedSec) || 0,
        surface: typeof body.surface === 'string' ? body.surface : undefined,
      });
      res.status(200).json(outcome);
    } catch (err) {
      const msg = sanitizeSecretFreeError(err);
      if (msg.startsWith('INVALID_') || msg.startsWith('POST_NOT_FOUND') || msg.startsWith('CREATOR_MISMATCH') || msg.startsWith('NOT_A_VIDEO')) {
        res.status(400).json({ ok: false, error: msg });
        return;
      }
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.get('/api/creator/dashboard', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({
        ok: false,
        requiresAdminSdk: true,
        error: 'Firebase Admin SDK no está disponible en el servidor.',
      });
      return;
    }

    const requestedCreatorId =
      typeof req.query.creatorId === 'string' && req.query.creatorId.trim().length > 0
        ? req.query.creatorId.trim()
        : verified.uid;
    if (!SAFE_CREATOR_ID_RE.test(requestedCreatorId)) {
      res.status(400).json({ ok: false, error: 'creatorId inválido.' });
      return;
    }
    const isAdmin = verified.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    if (requestedCreatorId !== verified.uid && !isAdmin) {
      res.status(403).json({ ok: false, error: 'No autorizado para consultar el panel de otro creador.' });
      return;
    }

    const rawPeriod = typeof req.query.period === 'string' ? req.query.period.trim() : '30d';
    if (!VALID_MONETIZATION_PERIODS.has(rawPeriod as MonetizationPeriodKey)) {
      res.status(400).json({ ok: false, error: 'Período inválido para estadísticas de creador.' });
      return;
    }
    const period = rawPeriod as MonetizationPeriodKey;

    const rawStartMs = typeof req.query.startMs === 'string' ? req.query.startMs.trim() : '';
    const rawEndMs = typeof req.query.endMs === 'string' ? req.query.endMs.trim() : '';
    const startMs = rawStartMs ? Number(rawStartMs) : undefined;
    const endMs = rawEndMs ? Number(rawEndMs) : undefined;
    if (
      (startMs !== undefined && (!Number.isFinite(startMs) || startMs < 0)) ||
      (endMs !== undefined && (!Number.isFinite(endMs) || endMs < 0))
    ) {
      res.status(400).json({ ok: false, error: 'Rango de fechas inválido.' });
      return;
    }

    try {
      const dashboard = await getCreatorDashboardStats(createFirestoreMonetizationAdapter(adminDb), {
        creatorId: requestedCreatorId,
        period,
        startMs,
        endMs,
      });
      res.status(200).json({ ok: true, ...dashboard });
    } catch (err) {
      res.status(500).json({ ok: false, error: sanitizeSecretFreeError(err) });
    }
  });

  app.post(
    '/api/creator/payouts/request',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }

    const body = (req.body || {}) as {
      destinationLabel?: unknown;
      method?: unknown;
      idempotencyKey?: unknown;
      requestedAmountUsd?: unknown;
    };

    try {
      const result = await requestCreatorPayout(createFirestoreMonetizationAdapter(adminDb), {
        creatorId: verified.uid,
        destinationLabel: typeof body.destinationLabel === 'string' ? body.destinationLabel : '',
        method: typeof body.method === 'string' ? body.method : 'paypal_o_transferencia',
        idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
        requestedAmountUsd:
          typeof body.requestedAmountUsd === 'number' ? body.requestedAmountUsd : undefined,
      });
      res.status(200).json(result);
    } catch (err) {
      const msg = sanitizeSecretFreeError(err);
      if (msg.startsWith('INSUFFICIENT_CONFIRMED_BALANCE:') || msg.startsWith('PAYOUT_LOCKED:')) {
        res.status(409).json({ ok: false, error: msg.replace(/^[A-Z_]+:\s*/, '') });
        return;
      }
      if (msg.startsWith('INVALID_')) {
        res.status(400).json({ ok: false, error: msg.replace(/^[A-Z_]+:\s*/, '') });
        return;
      }
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.get(
    '/api/admin/monetization/overview',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }

    try {
      const overview = await getAdminMonetizationOverview(createFirestoreMonetizationAdapter(adminDb));
      res.status(200).json({ ok: true, ...overview });
    } catch (err) {
      res.status(500).json({ ok: false, error: sanitizeSecretFreeError(err) });
    }
  });

  app.post(
    '/api/admin/monetization/reconcile',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }

    const body = (req.body || {}) as { creatorId?: unknown; invalidateIds?: unknown };
    const creatorId = typeof body.creatorId === 'string' ? body.creatorId.trim() : '';
    const invalidateIds = Array.isArray(body.invalidateIds)
      ? body.invalidateIds.filter((id): id is string => typeof id === 'string')
      : undefined;

    try {
      const result = await reconcileCreatorImpressions(createFirestoreMonetizationAdapter(adminDb), {
        creatorId,
        adminEmail: verified.email,
        invalidateIds,
      });
      res.status(200).json(result);
    } catch (err) {
      const msg = sanitizeSecretFreeError(err);
      if (msg.startsWith('INVALID_')) {
        res.status(400).json({ ok: false, error: msg });
        return;
      }
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post(
    '/api/admin/monetization/review-alert',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }

    const body = (req.body || {}) as { alertId?: unknown; decision?: unknown; note?: unknown };
    const alertId = typeof body.alertId === 'string' ? body.alertId : '';
    const decision = body.decision === 'confirmed_fraud' ? 'confirmed_fraud' : 'dismissed';

    try {
      const result = await reviewFraudAlert(createFirestoreMonetizationAdapter(adminDb), {
        alertId,
        adminEmail: verified.email,
        decision,
        note: typeof body.note === 'string' ? body.note : undefined,
      });
      res.status(200).json(result);
    } catch (err) {
      res.status(400).json({ ok: false, error: sanitizeSecretFreeError(err) });
    }
  });

  app.post(
    '/api/creator/payouts/review',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }

    const body = (req.body || {}) as { payoutId?: unknown; decision?: unknown; adminNote?: unknown };
    const payoutId = typeof body.payoutId === 'string' ? body.payoutId : '';
    const decision =
      body.decision === 'paid' ||
      body.decision === 'approved' ||
      body.decision === 'rejected' ||
      body.decision === 'in_review'
        ? body.decision
        : 'in_review';

    try {
      const result = await reviewCreatorPayout(createFirestoreMonetizationAdapter(adminDb), {
        payoutId,
        adminEmail: verified.email,
        decision,
        adminNote: typeof body.adminNote === 'string' ? body.adminNote : undefined,
      });
      res.status(200).json(result);
    } catch (err) {
      const msg = sanitizeSecretFreeError(err);
      res.status(msg.includes('FINALIZED') ? 409 : 400).json({ ok: false, error: msg });
    }
  });

  // --- Authoritative Admin & Delegated Staff Operations (RBAC + 2FA + Audit) ---
  const sendAdminOpError = (res: Response, err: unknown, fallback: string) => {
    const raw = sanitizeSecretFreeError(err);
    if (raw.startsWith('FORBIDDEN:')) {
      res.status(403).json({ ok: false, error: raw.replace(/^FORBIDDEN:\s*/, '') });
      return;
    }
    if (raw.startsWith('NOT_FOUND:')) {
      res.status(404).json({ ok: false, error: raw.replace(/^NOT_FOUND:\s*/, '') });
      return;
    }
    if (raw.startsWith('CONFLICT:') || raw.startsWith('FINALIZED:')) {
      res.status(409).json({ ok: false, error: raw.replace(/^(CONFLICT|FINALIZED):\s*/, '') });
      return;
    }
    if (raw.startsWith('INVALID_INPUT:')) {
      res.status(400).json({ ok: false, error: raw.replace(/^INVALID_INPUT:\s*/, '') });
      return;
    }
    if (isFirestorePermissionDeniedError(err)) {
      res.status(403).json({
        ok: false,
        code: 'FIRESTORE_IAM_PERMISSION_DENIED',
        error: FIRESTORE_IAM_PERMISSION_ERROR_MESSAGE,
      });
      return;
    }
    console.error('[AdminOps] Error:', raw);
    res.status(500).json({ ok: false, error: fallback });
  };

  app.post('/api/admin/members/tier', requireMfaWhenEnabled, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    const body = (req.body || {}) as {
      targetUid?: unknown;
      mode?: unknown;
      tier?: unknown;
      proStatus?: unknown;
      durationDays?: unknown;
    };
    const mode =
      body.mode === 'deactivate_unpaid_pro' || body.mode === 'deactivate_elite'
        ? body.mode
        : 'update_tier';
    try {
      const result = await adminMutateMemberTierOnServer(adapter, {
        actor: { uid: verified.uid, email: verified.email },
        targetUid: typeof body.targetUid === 'string' ? body.targetUid : '',
        mode,
        tier: body.tier as 'promedio' | 'pro' | 'elite' | undefined,
        proStatus: body.proStatus as 'none' | 'pending' | 'active' | 'expired' | undefined,
        durationDays: typeof body.durationDays === 'number' ? body.durationDays : undefined,
      });
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudo actualizar la membresía del miembro.');
    }
  });

  app.post(
    '/api/admin/members/deactivate-expired-pro',
    requireMfaWhenEnabled,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      try {
        const result = await adminDeactivateExpiredProMembersOnServer(adapter, {
          uid: verified.uid,
          email: verified.email,
        });
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudieron sincronizar las membresías Pro vencidas.');
      }
    }
  );

  app.post(
    '/api/admin/monetization/settings',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      try {
        const result = await adminSaveMonetizationSettingsOnServer(
          adapter,
          { uid: verified.uid, email: verified.email },
          (req.body || {}) as Record<string, unknown>
        );
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo guardar la configuración de monetización.');
      }
    }
  );

  app.get('/api/admin/gym-passes', requireQrAdminMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    try {
      const result = await adminListGymPassesOnServer(adapter, {
        uid: verified.uid,
        email: verified.email,
      });
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudieron consultar los pases QR.');
    }
  });

  app.post('/api/admin/gym-passes', requireQrAdminMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    const body = (req.body || {}) as {
      label?: unknown;
      gymId?: unknown;
      singleUse?: unknown;
      expiryHours?: unknown;
    };
    try {
      const result = await adminCreateGymPassOnServer(
        adapter,
        { uid: verified.uid, email: verified.email },
        body
      );
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudo generar el nuevo pase QR Elite.');
    }
  });

  app.post(
    '/api/admin/gym-passes/toggle',
    requireQrAdminMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      const body = (req.body || {}) as { code?: unknown; active?: unknown };
      try {
        const result = await adminToggleGymPassOnServer(
          adapter,
          { uid: verified.uid, email: verified.email },
          body
        );
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo actualizar el estado del pase QR.');
      }
    }
  );

  app.post('/api/admin/staff/grant', requireMandatoryMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!requireAdmin(verified, res)) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    const body = (req.body || {}) as {
      email?: unknown;
      label?: unknown;
      gymId?: unknown;
      permissions?: Record<string, unknown>;
      expiryDays?: unknown;
    };
    try {
      const result = await adminGrantStaffAccessOnServer(
        adapter,
        { uid: verified.uid, email: verified.email },
        {
          email: body.email,
          label: body.label,
          gymId: body.gymId,
          permissions:
            body.permissions && typeof body.permissions === 'object' ? body.permissions : undefined,
          expiryDays: body.expiryDays,
        }
      );
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudo autorizar al integrante de personal.');
    }
  });

  app.post('/api/admin/staff/toggle', requireMandatoryMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!requireAdmin(verified, res)) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    const body = (req.body || {}) as { email?: unknown; active?: unknown };
    try {
      const result = await adminToggleStaffAccessOnServer(
        adapter,
        { uid: verified.uid, email: verified.email },
        body
      );
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudo actualizar el acceso del personal.');
    }
  });

  app.post('/api/admin/staff/revoke', requireMandatoryMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!requireAdmin(verified, res)) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    const body = (req.body || {}) as { email?: unknown };
    try {
      const result = await adminRevokeStaffAccessOnServer(
        adapter,
        { uid: verified.uid, email: verified.email },
        body
      );
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudo revocar el acceso del personal.');
    }
  });

  app.post('/api/admin/gyms', requireMandatoryMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!requireAdmin(verified, res)) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    const body = (req.body || {}) as {
      id?: unknown;
      name?: unknown;
      city?: unknown;
      country?: unknown;
      eliteMonthlyPriceUsd?: unknown;
      active?: unknown;
    };
    try {
      const result = await adminSaveGymEntityOnServer(
        adapter,
        { uid: verified.uid, email: verified.email },
        { ...body, name: body.name ?? '' }
      );
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudo guardar la sede del gimnasio.');
    }
  });

  app.post('/api/admin/coach-invites', requireMandatoryMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!requireAdmin(verified, res)) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    const body = (req.body || {}) as {
      email?: unknown;
      label?: unknown;
      gymId?: unknown;
      expiryDays?: unknown;
    };
    try {
      const result = await adminCreateCoachInviteOnServer(
        adapter,
        { uid: verified.uid, email: verified.email },
        body
      );
      res.status(200).json(result);
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudo generar la invitación de entrenador.');
    }
  });

  app.post(
    '/api/admin/coach-invites/revoke',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      const body = (req.body || {}) as { code?: unknown };
      try {
        const result = await adminRevokeCoachInviteOnServer(
          adapter,
          { uid: verified.uid, email: verified.email },
          body
        );
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo revocar la invitación de entrenador.');
      }
    }
  );

  app.post(
    '/api/admin/coach-athletes/assign',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      const body = (req.body || {}) as {
        coachUid?: unknown;
        coachEmail?: unknown;
        athleteUid?: unknown;
        athleteName?: unknown;
        gymId?: unknown;
      };
      try {
        const result = await adminAssignCoachAthleteOnServer(
          adapter,
          { uid: verified.uid, email: verified.email },
          body
        );
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo asignar el atleta al entrenador.');
      }
    }
  );

  app.post(
    '/api/admin/coach-athletes/revoke',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      const body = (req.body || {}) as { athleteUid?: unknown };
      try {
        const result = await adminRevokeCoachAthleteOnServer(
          adapter,
          { uid: verified.uid, email: verified.email },
          body
        );
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo desvincular al atleta del entrenador.');
      }
    }
  );

  app.post(
    '/api/admin/creator-ledger/credit',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      const body = (req.body || {}) as {
        targetUid?: unknown;
        kind?: unknown;
        grossUsd?: unknown;
        platformCommissionPct?: unknown;
        sourceSummary?: unknown;
        idempotencyKey?: unknown;
      };
      try {
        const result = await adminCreditCreatorLedgerOnServer(
          adapter,
          { uid: verified.uid, email: verified.email },
          {
            targetUid: body.targetUid,
            kind: body.kind,
            grossUsd: body.grossUsd,
            platformCommissionPct: body.platformCommissionPct,
            sourceSummary: body.sourceSummary,
            idempotencyKey: body.idempotencyKey,
          }
        );
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo registrar el movimiento contable del creador.');
      }
    }
  );

  app.get(
    '/api/admin/creator-payouts/legacy',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      try {
        const requests = await adapter.listLegacyPayoutRequests();
        res.status(200).json({ ok: true, requests });
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudieron consultar las solicitudes históricas.');
      }
    }
  );

  app.post(
    '/api/admin/creator-payouts/legacy/review',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const adapter = getAdminOpsAdapter();
      if (!adapter) {
        res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
        return;
      }
      const body = (req.body || {}) as {
        requestId?: unknown;
        nextStatus?: unknown;
        adminNote?: unknown;
      };
      try {
        const result = await adminReviewLegacyPayoutOnServer(
          adapter,
          { uid: verified.uid, email: verified.email },
          body
        );
        res.status(200).json(result);
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo actualizar la solicitud de liquidación.');
      }
    }
  );

  app.get('/api/admin/audit-logs', requireMandatoryMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!requireAdmin(verified, res)) return;
    const adapter = getAdminOpsAdapter();
    if (!adapter) {
      res.status(503).json({ ok: false, requiresAdminSdk: true, error: 'Admin SDK no configurado.' });
      return;
    }
    try {
      const logs = await adapter.listAuditLogs();
      res.status(200).json({ ok: true, logs });
    } catch (err) {
      sendAdminOpError(res, err, 'No se pudieron cargar los registros de auditoría.');
    }
  });

  app.get(
    '/api/admin/food-scanner-metrics',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      const daysParam = Number(req.query.days);
      const days = Number.isFinite(daysParam) ? Math.max(1, Math.min(30, Math.round(daysParam))) : 7;
      try {
        const stats = await getDailyFoodVisionFailureStats(days);
        res.status(200).json({ ok: true, ...stats });
      } catch (err) {
        sendAdminOpError(
          res,
          err,
          'No se pudieron cargar las métricas diarias de Alba Food Scanner.'
        );
      }
    }
  );

  app.get(
    '/api/admin/perf-chunks',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

      try {
        const distDir = path.resolve(process.cwd(), 'dist');
        const manifestPath = path.resolve(distDir, 'build-chunks.json');
        if (manifestPath.startsWith(distDir + path.sep) && fs.existsSync(manifestPath)) {
          const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
          res.status(200).json({ ok: true, available: true, ...parsed });
          return;
        }

        const assetsDir = path.resolve(distDir, 'assets');
        if (assetsDir.startsWith(distDir + path.sep) && fs.existsSync(assetsDir)) {
          const entries = fs.readdirSync(assetsDir, { withFileTypes: true });
          const chunks = entries
            .filter((e) => e.isFile() && /\.(?:js|css)$/i.test(e.name))
            .map((e) => {
              const fullPath = path.resolve(assetsDir, e.name);
              if (!fullPath.startsWith(assetsDir + path.sep)) {
                return null;
              }
              const buf = fs.readFileSync(fullPath);
              return {
                file: `assets/${e.name}`,
                kind: e.name.endsWith('.css') ? ('css' as const) : ('js' as const),
                rawBytes: buf.length,
                gzipBytes: zlib.gzipSync(buf).length,
              };
            })
            .filter((c): c is NonNullable<typeof c> => c !== null)
            .sort((a, b) => b.rawBytes - a.rawBytes);
          const jsChunks = chunks.filter((c) => c.kind === 'js');
          const cssChunks = chunks.filter((c) => c.kind === 'css');
          res.status(200).json({
            ok: true,
            available: true,
            generatedAt: new Date().toISOString(),
            totalJsBytes: jsChunks.reduce((acc, c) => acc + c.rawBytes, 0),
            totalJsGzipBytes: jsChunks.reduce((acc, c) => acc + c.gzipBytes, 0),
            totalCssBytes: cssChunks.reduce((acc, c) => acc + c.rawBytes, 0),
            totalCssGzipBytes: cssChunks.reduce((acc, c) => acc + c.gzipBytes, 0),
            jsCount: jsChunks.length,
            cssCount: cssChunks.length,
            chunks,
          });
          return;
        }

        res.status(200).json({
          ok: true,
          available: false,
          generatedAt: null,
          totalJsBytes: 0,
          totalJsGzipBytes: 0,
          totalCssBytes: 0,
          totalCssGzipBytes: 0,
          jsCount: 0,
          cssCount: 0,
          chunks: [],
        });
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo leer el peso de los chunks del build.');
      }
    }
  );

  // Admin-only Diagnostics Overview (verifies admin role on EVERY request)
  app.get(
    '/api/admin/diagnostics/overview',
    async (req: Request, res: Response, next: express.NextFunction) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      next();
    },
    requireMfaWhenEnabled,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

      const limitParam = Number(req.query.limit);
      const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(100, Math.round(limitParam))) : 30;
      const daysParam = Number(req.query.days);
      const days = Number.isFinite(daysParam) ? Math.max(1, Math.min(30, Math.round(daysParam))) : 7;

      try {
        const [clientErrors, problemReports, foodScannerStats, firestoreCheck] = await Promise.all([
          listGroupedClientErrors(limit),
          listRecentProblemReports(15),
          getDailyFoodVisionFailureStats(days),
          checkAdminFirestoreConnection(),
        ]);

        res.status(200).json({
          ok: true,
          appVersion: APP_VERSION,
          health: buildHealthBooleans(),
          clientErrors,
          problemReports,
          foodScannerStats,
          firestoreCheck,
          retentionDays: 14,
          checkedAt: new Date().toISOString(),
        });
      } catch (err) {
        sendAdminOpError(res, err, 'No se pudo cargar el panel de diagnóstico.');
      }
    }
  );

  // Admin-only Minimal AI Probe with per-admin rate limiting
  app.post(
    '/api/admin/diagnostics/test-ai',
    async (req: Request, res: Response, next: express.NextFunction) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      next();
    },
    requireMfaWhenEnabled,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

      const rate = checkAdminAiTestRateLimit(verified.uid);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        res.status(429).json({
          ok: false,
          errorCategory: 'rate_limit',
          retryAfterSeconds: rate.retryAfterSeconds,
          error: `Límite de pruebas de IA alcanzado. Espera ${rate.retryAfterSeconds}s antes de reintentar.`,
        });
        return;
      }

      const start = Date.now();
      try {
        const status = await runGeminiConnectionCheck();
        const latencyMs =
          typeof status.latencyMs === 'number' && Number.isFinite(status.latencyMs)
            ? status.latencyMs
            : Math.max(0, Date.now() - start);
        res.status(200).json({
          ok: status.connected,
          configured: status.configured,
          connected: status.connected,
          model: status.model,
          latencyMs,
          errorCategory: status.errorCategory || (status.connected ? null : 'unknown'),
          message: status.message,
          remainingCalls: rate.remaining,
        });
      } catch (err) {
        res.status(200).json({
          ok: false,
          configured: isGeminiConfigured(),
          connected: false,
          latencyMs: Math.max(0, Date.now() - start),
          errorCategory: 'unknown',
          message: sanitizeSecretFreeError(err),
          remainingCalls: rate.remaining,
        });
      }
    }
  );

  // Admin-only Firestore Connection Check
  app.post(
    '/api/admin/diagnostics/check-firestore',
    async (req: Request, res: Response, next: express.NextFunction) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;
      next();
    },
    requireMfaWhenEnabled,
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

      const check = await checkAdminFirestoreConnection();
      res.status(200).json({
        ok: check.connected,
        ...check,
      });
    }
  );

  app.get('/api/ai/status', async (req: Request, res: Response) => {
    const timing = createServerTimingTracker();
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const quota = await timing.measure('cuota', () => getUserAiQuotaStatus(verified.uid), 'Cuota IA');
    timing.applyHeader(res);
    res.status(200).json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      usdaConfigured: isUsdaConfigured(),
      openFoodFactsAvailable: true,
      foodPhotoUnlimited: true,
      quota,
    });
  });

  app.post('/api/ai/coach', async (req: Request, res: Response) => {
    const timing = createServerTimingTracker();
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    if (!isGeminiConfigured()) {
      timing.applyHeader(res);
      res.status(503).json({
        ok: false,
        configured: false,
        reason: 'gemini_not_configured',
        error: 'GEMINI_API_KEY no configurada en el servidor para Alba Intelligence.',
      });
      return;
    }

    const body = (req.body || {}) as { question?: unknown; context?: unknown };
    if (
      typeof body.question !== 'string' ||
      body.question.trim().length < 4 ||
      body.question.trim().length > 3000
    ) {
      timing.applyHeader(res);
      res.status(400).json({
        ok: false,
        error: 'Escribe una pregunta válida para Alba Intelligence (entre 4 y 3000 caracteres).',
      });
      return;
    }
    const rawCtx = (body.context && typeof body.context === 'object' ? body.context : {}) as Record<
      string,
      unknown
    >;

    const context: AiCoachUserContext = {
      displayName: typeof rawCtx.displayName === 'string' ? rawCtx.displayName.slice(0, 60) : undefined,
      goalLabel: typeof rawCtx.goalLabel === 'string' ? rawCtx.goalLabel.slice(0, 60) : undefined,
      attendanceCount: Math.max(0, Number(rawCtx.attendanceCount) || 0),
      recentSessionDates: Array.isArray(rawCtx.recentSessionDates)
        ? rawCtx.recentSessionDates.filter((d): d is string => typeof d === 'string').slice(0, 14)
        : [],
      weeklyTargetDays: normalizeIncomingWeeklyTargetDays(rawCtx.weeklyTargetDays),
      liftLogsCount: Math.max(0, Number(rawCtx.liftLogsCount) || 0),
      topLifts: Array.isArray(rawCtx.topLifts)
        ? rawCtx.topLifts
            .slice(0, 8)
            .map((l) => {
              const obj = l as Record<string, unknown>;
              return {
                exerciseName: String(obj.exerciseName || '').slice(0, 60),
                weightKg: Math.max(0, Number(obj.weightKg) || 0),
                reps: Math.max(0, Number(obj.reps) || 0),
                dateKey: String(obj.dateKey || '').slice(0, 12),
              };
            })
        : [],
      routinesCount: Math.max(0, Number(rawCtx.routinesCount) || 0),
      routineNames: Array.isArray(rawCtx.routineNames)
        ? rawCtx.routineNames.filter((n): n is string => typeof n === 'string').slice(0, 10)
        : [],
      bodyWeightsCount: Math.max(0, Number(rawCtx.bodyWeightsCount) || 0),
      latestBodyWeightKg:
        typeof rawCtx.latestBodyWeightKg === 'number' ? rawCtx.latestBodyWeightKg : null,
      nutritionLogsCount: Math.max(0, Number(rawCtx.nutritionLogsCount) || 0),
      avgDailyCaloriesKcal:
        typeof rawCtx.avgDailyCaloriesKcal === 'number' ? rawCtx.avgDailyCaloriesKcal : null,
    };

    try {
      const coachRes = await askAlbaIntelligenceCoach(
        {
          uid: verified.uid,
          question: body.question,
          context,
        },
        { timing }
      );
      timing.applyHeader(res);
      res.status(200).json({ ok: true, ...coachRes });
    } catch (err) {
      timing.applyHeader(res);
      const safeMsg = sanitizeSecretFreeError(err);
      if (safeMsg.startsWith('RATE_LIMIT_')) {
        res.status(429).json({ ok: false, error: safeMsg.replace(/^RATE_LIMIT_[A-Z]+:\s*/, '') });
        return;
      }
      if (safeMsg.startsWith('INVALID_QUESTION:')) {
        res.status(400).json({ ok: false, error: safeMsg.replace(/^INVALID_QUESTION:\s*/, '') });
        return;
      }
      res.status(502).json({ ok: false, error: safeMsg });
    }
  });

  app.post('/api/ai/training-explain', async (req: Request, res: Response) => {
    const timing = createServerTimingTracker();
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    if (!isGeminiConfigured()) {
      timing.applyHeader(res);
      res.status(503).json({
        ok: false,
        configured: false,
        reason: 'gemini_not_configured',
        error: 'GEMINI_API_KEY no configurada en el servidor.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const programTitle =
      typeof body.programTitle === 'string' ? body.programTitle.trim().slice(0, 120) : '';
    const objectiveLabel =
      typeof body.objectiveLabel === 'string' ? body.objectiveLabel.trim().slice(0, 120) : '';
    if (!programTitle || !objectiveLabel) {
      timing.applyHeader(res);
      res.status(400).json({ ok: false, error: 'Payload del programa incompleto para explicar.' });
      return;
    }

    try {
      const result = await explainTrainingProgramWithGemini(
        {
          uid: verified.uid,
          programTitle,
          disciplineId: typeof body.disciplineId === 'string' ? body.disciplineId.slice(0, 40) : 'hypertrophy',
          subTrack: typeof body.subTrack === 'string' ? body.subTrack.slice(0, 40) : '',
          objectiveLabel,
          methodologyLabel: typeof body.methodologyLabel === 'string' ? body.methodologyLabel.slice(0, 100) : '',
          evaluatedLevel: typeof body.evaluatedLevel === 'string' ? body.evaluatedLevel.slice(0, 30) : 'beginner',
          periodization: sanitizeFlatRecord(body.periodization),
          prerequisiteSummary:
            typeof body.prerequisiteSummary === 'string' ? body.prerequisiteSummary.slice(0, 220) : '',
          missingPrerequisites: boundedStringArray(body.missingPrerequisites, 5, 100),
          sessions: sanitizeExplainSessions(body.sessions),
          evidenceSummaries: sanitizeEvidenceSummaries(body.evidenceSummaries),
        },
        { timing }
      );
      timing.applyHeader(res);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      timing.applyHeader(res);
      const safeMsg = sanitizeSecretFreeError(err);
      if (safeMsg.startsWith('RATE_LIMIT_') || safeMsg.startsWith('IN_FLIGHT_DUPLICATE:')) {
        res.status(429).json({ ok: false, error: safeMsg.replace(/^(RATE_LIMIT_[A-Z]+|IN_FLIGHT_DUPLICATE):\s*/, '') });
        return;
      }
      res.status(502).json({ ok: false, error: safeMsg });
    }
  });

  app.post('/api/ai/coach-plan', async (req: Request, res: Response) => {
    const timing = createServerTimingTracker();
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    if (!isGeminiConfigured()) {
      timing.applyHeader(res);
      res.status(503).json({
        ok: false,
        configured: false,
        reason: 'gemini_not_configured',
        error: 'GEMINI_API_KEY no configurada en el servidor para Alba Intelligence.',
      });
      return;
    }

    const body = (req.body || {}) as {
      goalText?: unknown;
      conversationHistory?: unknown;
      knownContext?: unknown;
    };
    if (
      typeof body.goalText !== 'string' ||
      body.goalText.trim().length < 4 ||
      body.goalText.trim().length > 3000
    ) {
      timing.applyHeader(res);
      res.status(400).json({
        ok: false,
        error: 'Describe qué quieres lograr o entrenar (entre 4 y 3000 caracteres).',
      });
      return;
    }

    const history = Array.isArray(body.conversationHistory)
      ? body.conversationHistory
          .slice(-8)
          .filter(
            (m): m is { role: 'user' | 'assistant'; content: string } =>
              Boolean(m && typeof m === 'object' && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          )
          .map((m) => ({ role: m.role, content: m.content.slice(0, 700) }))
      : [];

    const rawKnown =
      body.knownContext && typeof body.knownContext === 'object'
        ? (body.knownContext as Record<string, unknown>)
        : {};

    try {
      const planResult = await planTrainingProgramWithGemini(
        {
          uid: verified.uid,
          goalText: body.goalText,
          conversationHistory: history,
          knownContext: {
            displayName: typeof rawKnown.displayName === 'string' ? rawKnown.displayName.slice(0, 60) : undefined,
            goalLabel: typeof rawKnown.goalLabel === 'string' ? rawKnown.goalLabel.slice(0, 60) : undefined,
            level: typeof rawKnown.level === 'string' ? rawKnown.level.slice(0, 20) : undefined,
            weeklyTargetDays: typeof rawKnown.weeklyTargetDays === 'number' ? rawKnown.weeklyTargetDays : undefined,
            bodyweightKg: typeof rawKnown.bodyweightKg === 'number' ? rawKnown.bodyweightKg : null,
            recentLiftsSummary: boundedStringArray(rawKnown.recentLiftsSummary, 8, 90),
            activeProgramsSummary: boundedStringArray(rawKnown.activeProgramsSummary, 5, 100),
            coachMemory: sanitizeCoachMemoryPayload(rawKnown.coachMemory),
            assessmentOverride: sanitizeAssessmentOverridePayload(rawKnown.assessmentOverride),
            equipmentOverride: Array.isArray(rawKnown.equipmentOverride)
              ? (boundedStringArray(rawKnown.equipmentOverride, 10, 40) as Parameters<
                  typeof planTrainingProgramWithGemini
                >[0]['knownContext']['equipmentOverride'])
              : undefined,
            apparatusFocus: Array.isArray(rawKnown.apparatusFocus)
              ? (boundedStringArray(rawKnown.apparatusFocus, 6, 40) as Parameters<
                  typeof planTrainingProgramWithGemini
                >[0]['knownContext']['apparatusFocus'])
              : undefined,
          },
        },
        { timing }
      );
      timing.applyHeader(res);
      res.status(200).json({ ok: true, ...planResult });
    } catch (err) {
      timing.applyHeader(res);
      const safeMsg = sanitizeSecretFreeError(err);
      if (safeMsg.startsWith('RATE_LIMIT_') || safeMsg.startsWith('IN_FLIGHT_DUPLICATE:')) {
        res.status(429).json({ ok: false, error: safeMsg.replace(/^(RATE_LIMIT_[A-Z]+|IN_FLIGHT_DUPLICATE):\s*/, '') });
        return;
      }
      if (safeMsg.startsWith('INVALID_QUESTION:')) {
        res.status(400).json({ ok: false, error: safeMsg.replace(/^INVALID_QUESTION:\s*/, '') });
        return;
      }
      res.status(502).json({ ok: false, error: safeMsg });
    }
  });

  const parseCoachChatBodyPayload = (rawBody: unknown) => {
    const body = (rawBody || {}) as {
      message?: unknown;
      conversationHistory?: unknown;
      previousTopicId?: unknown;
      pausedTopicIds?: unknown;
      context?: unknown;
    };
    if (
      typeof body.message !== 'string' ||
      body.message.trim().length < 3 ||
      body.message.trim().length > 3000
    ) {
      return {
        ok: false as const,
        error: 'Escribe un mensaje válido (entre 3 y 3000 caracteres).',
      };
    }

    const previousTopicId: AlbaTopicId | null =
      typeof body.previousTopicId === 'string' && VALID_ALBA_TOPIC_IDS.has(body.previousTopicId)
        ? (body.previousTopicId as AlbaTopicId)
        : null;

    const pausedTopicIds: AlbaTopicId[] = Array.isArray(body.pausedTopicIds)
      ? body.pausedTopicIds
          .filter((id): id is AlbaTopicId => typeof id === 'string' && VALID_ALBA_TOPIC_IDS.has(id))
          .slice(0, 10)
      : [];

    const history = Array.isArray(body.conversationHistory)
      ? body.conversationHistory
          .slice(-8)
          .filter(
            (m): m is { role: 'user' | 'assistant'; content: string } =>
              Boolean(
                m &&
                  typeof m === 'object' &&
                  (m.role === 'user' || m.role === 'assistant') &&
                  typeof m.content === 'string'
              )
          )
          .map((m) => ({ role: m.role, content: m.content.slice(0, 700) }))
      : [];

    const rawCtx =
      body.context && typeof body.context === 'object'
        ? (body.context as Record<string, unknown>)
        : {};

    return {
      ok: true as const,
      payload: {
        message: body.message,
        conversationHistory: history,
        previousTopicId,
        pausedTopicIds,
        context: {
          displayName: typeof rawCtx.displayName === 'string' ? rawCtx.displayName.slice(0, 60) : undefined,
          goalLabel: typeof rawCtx.goalLabel === 'string' ? rawCtx.goalLabel.slice(0, 60) : undefined,
          attendanceCount: Math.max(0, Number(rawCtx.attendanceCount) || 0),
          recentSessionDates: Array.isArray(rawCtx.recentSessionDates)
            ? rawCtx.recentSessionDates.filter((d): d is string => typeof d === 'string').slice(0, 14)
            : [],
          weeklyTargetDays: normalizeIncomingWeeklyTargetDays(rawCtx.weeklyTargetDays),
          liftLogsCount: Math.max(0, Number(rawCtx.liftLogsCount) || 0),
          topLifts: Array.isArray(rawCtx.topLifts)
            ? rawCtx.topLifts.slice(0, 8).map((l) => {
                const obj = (l && typeof l === 'object' ? l : {}) as Record<string, unknown>;
                return {
                  exerciseName: String(obj.exerciseName || '').slice(0, 60),
                  weightKg: Math.max(0, Number(obj.weightKg) || 0),
                  reps: Math.max(0, Number(obj.reps) || 0),
                  dateKey: String(obj.dateKey || '').slice(0, 12),
                };
              })
            : [],
          routinesCount: Math.max(0, Number(rawCtx.routinesCount) || 0),
          routineNames: Array.isArray(rawCtx.routineNames)
            ? rawCtx.routineNames.filter((n): n is string => typeof n === 'string').slice(0, 10)
            : [],
          bodyWeightsCount: Math.max(0, Number(rawCtx.bodyWeightsCount) || 0),
          latestBodyWeightKg: typeof rawCtx.latestBodyWeightKg === 'number' ? rawCtx.latestBodyWeightKg : null,
          nutritionLogsCount: Math.max(0, Number(rawCtx.nutritionLogsCount) || 0),
          avgDailyCaloriesKcal: typeof rawCtx.avgDailyCaloriesKcal === 'number' ? rawCtx.avgDailyCaloriesKcal : null,
          activePrograms: sanitizeActiveProgramsPayload(rawCtx.activePrograms),
          routineDetails: sanitizeRoutineDetailsPayload(rawCtx.routineDetails),
          coachMemory: sanitizeCoachMemoryPayload(rawCtx.coachMemory),
        },
      },
    };
  };

  app.post('/api/ai/coach-chat', async (req: Request, res: Response) => {
    const timing = createServerTimingTracker();
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    if (!isGeminiConfigured()) {
      timing.applyHeader(res);
      res.status(503).json({
        ok: false,
        configured: false,
        reason: 'gemini_not_configured',
        error: 'GEMINI_API_KEY no configurada en el servidor para Alba Intelligence.',
      });
      return;
    }

    const parsedBody = parseCoachChatBodyPayload(req.body);
    if (!parsedBody.ok) {
      timing.applyHeader(res);
      res.status(400).json({ ok: false, error: parsedBody.error });
      return;
    }

    try {
      const chatRes = await chatWithAlbaIntelligence(
        {
          uid: verified.uid,
          ...parsedBody.payload,
        },
        { timing }
      );
      timing.applyHeader(res);
      res.status(200).json({ ok: true, ...chatRes });
    } catch (err) {
      timing.applyHeader(res);
      const safeMsg = sanitizeSecretFreeError(err);
      if (safeMsg.startsWith('RATE_LIMIT_') || safeMsg.startsWith('IN_FLIGHT_DUPLICATE:')) {
        res.status(429).json({ ok: false, error: safeMsg.replace(/^(RATE_LIMIT_[A-Z]+|IN_FLIGHT_DUPLICATE):\s*/, '') });
        return;
      }
      if (safeMsg.startsWith('INVALID_QUESTION:')) {
        res.status(400).json({ ok: false, error: safeMsg.replace(/^INVALID_QUESTION:\s*/, '') });
        return;
      }
      res.status(502).json({ ok: false, error: safeMsg });
    }
  });

  app.post('/api/ai/coach-tts', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    if (!isGeminiConfigured()) {
      res.status(503).json({
        ok: false,
        configured: false,
        reason: 'gemini_not_configured',
        error: 'Síntesis de voz en servidor no configurada.',
      });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText || rawText.length > 2500) {
      res.status(400).json({
        ok: false,
        error: 'Texto inválido para síntesis de voz (requiere entre 1 y 2500 caracteres).',
      });
      return;
    }

    try {
      await withCoachTtsConcurrencyGuard(verified.uid, async () => {
        const ttsQuota = await consumeCoachTtsQuota(verified.uid, rawText.length);
        if (!ttsQuota.allowed) {
          if (ttsQuota.retryAfterSeconds) {
            res.setHeader('Retry-After', String(ttsQuota.retryAfterSeconds));
          }
          res.status(429).json({
            ok: false,
            reason: 'tts_quota_exceeded',
            blockedBy: ttsQuota.blockedBy,
            retryAfterSeconds: ttsQuota.retryAfterSeconds,
            resetsAtIso: ttsQuota.resetsAtIso,
            remainingRequestsToday: ttsQuota.remainingRequestsToday,
            error: ttsQuota.message || 'Límite de síntesis de voz alcanzado.',
          });
          return;
        }

        const result = await synthesizeCoachSpeechWithGemini(rawText);
        res.status(200).json({
          ok: true,
          mimeType: result.mimeType,
          audioBase64: result.audioBase64,
          modelUsed: result.modelUsed,
          remainingRequestsToday: ttsQuota.remainingRequestsToday,
        });
      });
    } catch (err) {
      const safeMsg = sanitizeSecretFreeError(err);
      if (safeMsg.startsWith('IN_FLIGHT_DUPLICATE:')) {
        res.status(429).json({
          ok: false,
          reason: 'tts_concurrent_request',
          error: 'Ya hay una síntesis de voz en curso para tu cuenta. Espera unos segundos.',
        });
        return;
      }
      res.status(502).json({ ok: false, error: safeMsg });
    }
  });

  app.post('/api/ai/coach-chat-stream', async (req: Request, res: Response) => {
    const timing = createServerTimingTracker();
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    if (!isGeminiConfigured()) {
      timing.applyHeader(res);
      res.status(503).json({
        ok: false,
        configured: false,
        reason: 'gemini_not_configured',
        error: 'GEMINI_API_KEY no configurada en el servidor para Alba Intelligence.',
      });
      return;
    }

    const parsedBody = parseCoachChatBodyPayload(req.body);
    if (!parsedBody.ok) {
      timing.applyHeader(res);
      res.status(400).json({ ok: false, error: parsedBody.error });
      return;
    }

    const startedAtMs = Date.now();
    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    let headersFlushed = false;
    const ensureSseHeadersFlushed = () => {
      if (headersFlushed || res.writableEnded || abortController.signal.aborted) return;
      headersFlushed = true;
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      timing.applyHeader(res, true);
      res.flushHeaders?.();
    };

    const writeSse = (event: string, data: unknown) => {
      if (res.writableEnded || abortController.signal.aborted) return;
      ensureSseHeadersFlushed();
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const chatRes = await streamChatWithAlbaIntelligence(
        {
          uid: verified.uid,
          ...parsedBody.payload,
        },
        {
          signal: abortController.signal,
          timing,
          onMeta: (meta) => {
            writeSse('meta', meta);
          },
          onDelta: (text) => {
            writeSse('delta', { text });
          },
        }
      );

      if (!abortController.signal.aborted && !res.writableEnded) {
        writeSse('done', {
          ok: true,
          ...chatRes,
          latencyMs: Date.now() - startedAtMs,
          serverTiming: timing.toRecord(true),
        });
        res.end();
      }
    } catch (err) {
      if (abortController.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        if (!res.writableEnded) res.end();
        return;
      }
      const safeMsg = sanitizeSecretFreeError(err);
      let statusCode = 502;
      let cleanMsg = safeMsg;
      if (safeMsg.startsWith('RATE_LIMIT_') || safeMsg.startsWith('IN_FLIGHT_DUPLICATE:')) {
        statusCode = 429;
        cleanMsg = safeMsg.replace(/^(RATE_LIMIT_[A-Z]+|IN_FLIGHT_DUPLICATE):\s*/, '');
      } else if (safeMsg.startsWith('INVALID_QUESTION:')) {
        statusCode = 400;
        cleanMsg = safeMsg.replace(/^INVALID_QUESTION:\s*/, '');
      }
      writeSse('error', {
        ok: false,
        statusCode,
        error: cleanMsg,
        serverTiming: timing.toRecord(true),
      });
      if (!res.writableEnded) res.end();
    }
  });

  app.post('/api/ai/coach-adapt', async (req: Request, res: Response) => {
    const timing = createServerTimingTracker();
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    if (!isGeminiConfigured()) {
      timing.applyHeader(res);
      res.status(503).json({
        ok: false,
        configured: false,
        reason: 'gemini_not_configured',
        error: 'GEMINI_API_KEY no configurada en el servidor.',
      });
      return;
    }

    const body = (req.body || {}) as Partial<HybridCoachAdaptInput>;
    const sanitizedProgram = sanitizeAdaptProgramPayload(body.program);
    if (!sanitizedProgram) {
      timing.applyHeader(res);
      res.status(400).json({
        ok: false,
        error: 'Faltan los datos del programa para evaluar adaptación.',
      });
      return;
    }

    try {
      const adaptRes = await adaptTrainingProgramWithGemini(
        {
          uid: verified.uid,
          program: sanitizedProgram,
          sessionsSummary: sanitizeAdaptSessionsSummary(body.sessionsSummary),
          deterministicSignals: sanitizeAdaptSignals(body.deterministicSignals),
          deterministicProposal: sanitizeAdaptProposal(body.deterministicProposal),
          recentValidSessionsCount: Math.max(0, Number(body.recentValidSessionsCount) || 0),
          recentValidLiftLogs: sanitizeRecentValidLiftLogs(body.recentValidLiftLogs),
          userNote: typeof body.userNote === 'string' ? body.userNote.slice(0, 300) : undefined,
        },
        { timing }
      );
      timing.applyHeader(res);
      res.status(200).json({ ok: true, ...adaptRes });
    } catch (err) {
      timing.applyHeader(res);
      const safeMsg = sanitizeSecretFreeError(err);
      if (safeMsg.startsWith('RATE_LIMIT_') || safeMsg.startsWith('IN_FLIGHT_DUPLICATE:')) {
        res.status(429).json({
          ok: false,
          error: safeMsg.replace(/^(RATE_LIMIT_[A-Z]+|IN_FLIGHT_DUPLICATE):\s*/, ''),
        });
        return;
      }
      if (safeMsg.startsWith('INVALID_PROGRAM:')) {
        res.status(400).json({ ok: false, error: safeMsg.replace(/^INVALID_PROGRAM:\s*/, '') });
        return;
      }
      res.status(502).json({ ok: false, error: safeMsg });
    }
  });

  app.post(
    '/api/ai/verify-connection',
    requireMandatoryMfa,
    async (req: Request, res: Response) => {
      const timing = createServerTimingTracker();
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      if (!requireAdmin(verified, res)) return;

      const body = (req.body || {}) as { diagnostic?: unknown };
      if (body.diagnostic === true) {
        const report = await timing.measure(
          'modelo',
          () => diagnoseGeminiModelSetup({ runLiveProbe: true }),
          'Modelo Gemini'
        );
        timing.applyHeader(res);
        res
          .status(report.configured ? (report.liveProbe.connected ? 200 : 502) : 503)
          .json({ ok: report.liveProbe.connected, ...report });
        return;
      }

      const status = await timing.measure('modelo', () => verifyGeminiConnection(), 'Modelo Gemini');
      timing.applyHeader(res);
      res.status(status.configured ? (status.connected ? 200 : 502) : 503).json({
        ok: status.connected,
        ...status,
      });
    }
  );

  const devEvalTokenPath = path.join(os.tmpdir(), 'alba-dev-eval-token');
  if (!isLocalDevEvalEnabled()) {
    try {
      if (fs.existsSync(devEvalTokenPath)) {
        fs.unlinkSync(devEvalTokenPath);
      }
    } catch {
      // Ignore cleanup failure
    }
  } else {
    const devEvalToken = crypto.randomBytes(32).toString('hex');
    try {
      fs.writeFileSync(
        devEvalTokenPath,
        JSON.stringify({ port: PORT, token: devEvalToken }),
        { mode: 0o600 }
      );
    } catch {
      // Ignore if tmpfs disallows file write
    }

    const requireLocalDevEval = (req: Request, res: Response): boolean => {
      if (!isLocalDevEvalEnabled() || !isStrictLoopbackLocalRequest(req)) {
        res.status(403).json({ ok: false, error: 'Forbidden' });
        return false;
      }
      const provided = String(req.headers['x-alba-dev-eval-token'] || '');
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(devEvalToken, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return false;
      }
      return true;
    };

    app.post('/api/dev-eval/verify-connection', async (req: Request, res: Response) => {
      if (!requireLocalDevEval(req, res)) return;
      const body = (req.body || {}) as { diagnostic?: unknown; runLiveProbe?: unknown };
      if (body.diagnostic === true) {
        const report = await diagnoseGeminiModelSetup({
          runLiveProbe: body.runLiveProbe !== false,
        });
        res
          .status(report.configured ? (report.liveProbe.connected ? 200 : 502) : 503)
          .json({ ok: report.liveProbe.connected, ...report });
        return;
      }
      const status = await verifyGeminiConnection();
      res.status(status.configured ? (status.connected ? 200 : 502) : 503).json({
        ok: status.connected,
        ...status,
      });
    });

    app.post('/api/dev-eval/coach-chat', async (req: Request, res: Response) => {
      if (!requireLocalDevEval(req, res)) return;
      if (!isGeminiConfigured()) {
        res.status(503).json({
          ok: false,
          configured: false,
          reason: 'gemini_not_configured',
          error: 'GEMINI_API_KEY no configurada en el servidor.',
        });
        return;
      }
      const body = (req.body || {}) as {
        message?: unknown;
        previousTopicId?: unknown;
        context?: unknown;
      };
      if (typeof body.message !== 'string' || body.message.trim().length < 3) {
        res.status(400).json({ ok: false, error: 'Mensaje inválido.' });
        return;
      }
      const previousTopicId: AlbaTopicId | null =
        typeof body.previousTopicId === 'string' && VALID_ALBA_TOPIC_IDS.has(body.previousTopicId)
          ? (body.previousTopicId as AlbaTopicId)
          : null;
      const rawCtx =
        body.context && typeof body.context === 'object'
          ? (body.context as Record<string, unknown>)
          : {};
      try {
        // Isolated local dev eval still enforces server quota & never exposes skipUserRateLimit on HTTP
        const chatRes = await chatWithAlbaIntelligence({
          uid: 'dev-eval-local-runner',
          message: body.message,
          conversationHistory: [],
          previousTopicId,
          pausedTopicIds: [],
          evalOptions: { includeEvalMeta: true },
          context: {
            displayName: typeof rawCtx.displayName === 'string' ? rawCtx.displayName.slice(0, 60) : 'Evaluación Alba',
            goalLabel: typeof rawCtx.goalLabel === 'string' ? rawCtx.goalLabel.slice(0, 60) : 'Salud y rendimiento integral',
            attendanceCount: Math.max(0, Number(rawCtx.attendanceCount) || 0),
            recentSessionDates: [],
            weeklyTargetDays: normalizeIncomingWeeklyTargetDays(rawCtx.weeklyTargetDays),
            liftLogsCount: Math.max(0, Number(rawCtx.liftLogsCount) || 0),
            topLifts: [],
            routinesCount: Math.max(0, Number(rawCtx.routinesCount) || 0),
            routineNames: [],
            bodyWeightsCount: Math.max(0, Number(rawCtx.bodyWeightsCount) || 0),
            latestBodyWeightKg: null,
            nutritionLogsCount: Math.max(0, Number(rawCtx.nutritionLogsCount) || 0),
            avgDailyCaloriesKcal: null,
          },
        });
        res.status(200).json({ ok: true, ...chatRes });
      } catch (err) {
        const safeMsg = sanitizeSecretFreeError(err);
        res.status(safeMsg.startsWith('RATE_LIMIT_') ? 429 : 502).json({
          ok: false,
          error: safeMsg,
        });
      }
    });
  }

  app.get('/api/nutrition/barcode/:code', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const rawCode = String(req.params.code || '');
    try {
      const product = await lookupBarcodeOpenFoodFacts(rawCode);
      if (!product) {
        res.status(404).json({
          ok: false,
          error: 'Producto no encontrado en Open Food Facts o sin tabla nutricional.',
        });
        return;
      }
      res.status(200).json({ ok: true, product });
    } catch (err) {
      const msg = sanitizeSecretFreeError(err);
      const isValidationErr = msg.includes('Código de barras inválido');
      res.status(isValidationErr ? 400 : 502).json({ ok: false, error: msg });
    }
  });

  app.post('/api/nutrition/label-scan', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const body = (req.body || {}) as { imageBase64?: unknown; mimeType?: unknown };
    if (typeof body.imageBase64 !== 'string' || typeof body.mimeType !== 'string') {
      res.status(400).json({
        ok: false,
        error: 'Envía una foto válida de la etiqueta nutricional o completa los datos manualmente.',
      });
      return;
    }

    try {
      const result = await analyzeNutritionLabelWithGemini({
        uid: verified.uid,
        imageBase64: body.imageBase64,
        mimeType: body.mimeType,
      });
      res.status(200).json(result);
    } catch (err) {
      const msg = sanitizeSecretFreeError(err);
      const isQuota = msg.toLowerCase().includes('límite');
      res.status(isQuota ? 429 : 422).json({ ok: false, error: msg });
    }
  });

  app.get('/api/nutrition/catalog', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const q = String(req.query.q || '').trim().slice(0, 100);
    const category = String(req.query.category || '').trim().slice(0, 80);
    const rawLimit = Number(req.query.limit);
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(350, Math.round(rawLimit))
        : undefined;

    const catalog = getAlbaFoodCatalogResponse({
      q: q || undefined,
      category: category || undefined,
      limit,
    });
    res.status(200).json({ ok: true, ...catalog });
  });

  app.get('/api/nutrition/search', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const query = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim().slice(0, 80);
    if (query.length < 2) {
      res.status(400).json({ ok: false, error: 'Escribe al menos 2 caracteres para buscar.' });
      return;
    }
    if (query.length > 120) {
      res.status(400).json({ ok: false, error: 'La búsqueda no puede superar 120 caracteres.' });
      return;
    }

    try {
      const data = await searchNutritionDatabases(query, {
        category: category || undefined,
      });
      res.status(200).json({ ok: true, ...data });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `No se pudieron consultar bases nutricionales: ${sanitizeSecretFreeError(err)}`,
      });
    }
  });

  app.get('/api/webrtc/ice-config', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const iceServers: Array<{
      urls: string | string[];
      username?: string;
      credential?: string;
    }> = [
      {
        urls: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
        ],
      },
    ];

    const turnUrl = (process.env.TURN_URL || '').trim();
    const turnUsername = (process.env.TURN_USERNAME || '').trim();
    const turnCredential = (process.env.TURN_CREDENTIAL || '').trim();
    if (turnUrl && turnUsername && turnCredential) {
      iceServers.push({
        urls: turnUrl,
        username: turnUsername,
        credential: turnCredential,
      });
    }

    res.status(200).json({ ok: true, iceServers });
  });

  // --- Server-Authoritative Sensitive Actions (Membership Changes, Data Export, Account Deletion) ---
  app.post('/api/membership/change', requireRecentMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const rate = checkMembershipChangeRateLimit(verified.uid);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        retryAfterSeconds: rate.retryAfterSeconds,
        error: `Demasiados intentos de cambio o canje de membresía. Espera ${rate.retryAfterSeconds}s antes de reintentar.`,
      });
      return;
    }
    const body = (req.body || {}) as {
      action?: unknown;
      qrCode?: unknown;
      reference?: unknown;
      keepAccessUntilPeriodEnd?: unknown;
    };
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    if (action !== 'redeem_qr' && action !== 'request_pro' && action !== 'cancel_membership') {
      res.status(400).json({ ok: false, error: 'Acción de membresía no válida.' });
      return;
    }

    const adapter = getAccountAdapter();
    if (!adapter) {
      res.status(503).json({
        ok: false,
        configured: false,
        requiresAdminSdk: true,
        error:
          'Firebase Admin SDK no está disponible en el servidor para aplicar cambios de membresía.',
      });
      return;
    }

    try {
      const result = await changeUserMembershipOnServer(adapter, {
        uid: verified.uid,
        action,
        qrCode: typeof body.qrCode === 'string' ? body.qrCode : undefined,
        reference: typeof body.reference === 'string' ? body.reference : undefined,
        keepAccessUntilPeriodEnd: body.keepAccessUntilPeriodEnd !== false,
      });
      res.status(200).json(result);
    } catch (err) {
      const safe = sanitizeSecretFreeError(err);
      if (safe.startsWith('NOT_FOUND:') || safe.startsWith('ACCOUNT_NOT_FOUND:')) {
        res.status(404).json({ ok: false, error: safe.replace(/^[A-Z_]+:\s*/, '') });
        return;
      }
      if (safe.startsWith('CONFLICT:')) {
        res.status(409).json({ ok: false, error: safe.replace(/^CONFLICT:\s*/, '') });
        return;
      }
      if (safe.startsWith('INVALID_PASS:') || safe.startsWith('INVALID_INPUT:')) {
        res.status(400).json({ ok: false, error: safe.replace(/^[A-Z_]+:\s*/, '') });
        return;
      }
      if (isFirestorePermissionDeniedError(err)) {
        res.status(403).json({
          ok: false,
          code: 'FIRESTORE_IAM_PERMISSION_DENIED',
          error: FIRESTORE_IAM_PERMISSION_ERROR_MESSAGE,
        });
        return;
      }
      console.error('[MembershipChange] Error:', safe);
      res.status(500).json({ ok: false, error: 'No se pudo procesar el cambio de membresía.' });
    }
  });

  app.post('/api/account/export', requireRecentMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as { format?: unknown };
    const format = body.format === 'csv' || body.format === 'json' ? body.format : '';
    if (!format) {
      res.status(400).json({ ok: false, error: 'Formato de exportación inválido.' });
      return;
    }

    const adapter = getAccountAdapter();
    if (!adapter) {
      res.status(503).json({
        ok: false,
        configured: false,
        requiresAdminSdk: true,
        error:
          'Firebase Admin SDK no está disponible en el servidor para generar el respaldo de datos.',
      });
      return;
    }

    try {
      const exported = await exportUserAccountData(adapter, {
        uid: verified.uid,
        format,
      });
      res.status(200).json(exported);
    } catch (err) {
      const safe = sanitizeSecretFreeError(err);
      if (safe.startsWith('ACCOUNT_NOT_FOUND:')) {
        res.status(404).json({ ok: false, error: safe.replace(/^ACCOUNT_NOT_FOUND:\s*/, '') });
        return;
      }
      if (safe.startsWith('INVALID_INPUT:')) {
        res.status(400).json({ ok: false, error: safe.replace(/^INVALID_INPUT:\s*/, '') });
        return;
      }
      if (isFirestorePermissionDeniedError(err)) {
        res.status(403).json({
          ok: false,
          code: 'FIRESTORE_IAM_PERMISSION_DENIED',
          error: FIRESTORE_IAM_PERMISSION_ERROR_MESSAGE,
        });
        return;
      }
      console.error('[AccountExport] Error:', safe);
      res.status(500).json({ ok: false, error: 'No se pudo exportar el respaldo de la cuenta.' });
    }
  });

  app.post('/api/account/delete', requireRecentMfa, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;

    const adapter = getAccountAdapter();
    if (!adapter) {
      res.status(503).json({
        ok: false,
        configured: false,
        requiresAdminSdk: true,
        error:
          'Firebase Admin SDK no está disponible en el servidor para eliminar la cuenta y todos sus datos.',
      });
      return;
    }

    try {
      const result = await deleteUserAccountCompletions(adapter, {
        uid: verified.uid,
        purgeMfaFn: () => purgeMfaRecordAfterAccountDeletion(verified.uid, getMfaStore()),
      });
      res.status(200).json(result);
    } catch (err) {
      const safe = sanitizeSecretFreeError(err);
      if (safe.startsWith('MFA_NOT_CONFIGURED:')) {
        res.status(503).json({
          ok: false,
          configured: false,
          error: safe.replace(/^MFA_NOT_CONFIGURED:\s*/, ''),
        });
        return;
      }
      if (safe.startsWith('INVALID_INPUT:')) {
        res.status(400).json({ ok: false, error: safe.replace(/^INVALID_INPUT:\s*/, '') });
        return;
      }
      if (isFirestorePermissionDeniedError(err)) {
        res.status(403).json({
          ok: false,
          code: 'FIRESTORE_IAM_PERMISSION_DENIED',
          error: FIRESTORE_IAM_PERMISSION_ERROR_MESSAGE,
        });
        return;
      }
      console.error('[AccountDelete] Error:', safe);
      res.status(500).json({ ok: false, error: 'No se pudo completar la eliminación de cuenta.' });
    }
  });

  // --- Server-Side 2FA / MFA Endpoints (AES-256-GCM TOTP, anti-replay, rate limiting, WebAuthn, >=80-bit scrypt recovery) ---
  const sendMfaError = (res: Response, err: unknown) => {
    const raw = sanitizeSecretFreeError(err);
    if (raw.startsWith('MFA_RATE_LIMIT:')) {
      res.status(429).json({ ok: false, error: raw.replace(/^MFA_RATE_LIMIT:\s*/, '') });
      return;
    }
    if (raw.startsWith('MFA_NOT_CONFIGURED:')) {
      res.status(503).json({ ok: false, configured: false, error: raw.replace(/^MFA_NOT_CONFIGURED:\s*/, '') });
      return;
    }
    if (raw.startsWith('MFA_REAUTH_REQUIRED:')) {
      res.status(403).json({ ok: false, code: 'MFA_REAUTH_REQUIRED', error: raw.replace(/^MFA_REAUTH_REQUIRED:\s*/, '') });
      return;
    }
    if (raw.startsWith('BIOMETRIC_ALREADY_EXISTS:')) {
      res.status(409).json({
        ok: false,
        code: 'BIOMETRIC_ALREADY_EXISTS',
        error: raw.replace(/^BIOMETRIC_ALREADY_EXISTS:\s*/, ''),
      });
      return;
    }
    if (raw.startsWith('TOTP_ALREADY_EXISTS:')) {
      res.status(409).json({
        ok: false,
        code: 'TOTP_ALREADY_EXISTS',
        error: raw.replace(/^TOTP_ALREADY_EXISTS:\s*/, ''),
      });
      return;
    }
    const clientMatch = raw.match(
      /^(MFA_INVALID_CODE|MFA_CODE_REPLAYED|MFA_INVALID_RECOVERY|MFA_NO_PENDING|MFA_PENDING_EXPIRED|MFA_NOT_ENROLLED|INVALID_CREDENTIAL):\s*(.+)$/
    );
    if (clientMatch) {
      res.status(400).json({ ok: false, code: clientMatch[1], error: clientMatch[2] });
      return;
    }
    if (isFirestorePermissionDeniedError(err)) {
      res.status(403).json({
        ok: false,
        code: 'FIRESTORE_IAM_PERMISSION_DENIED',
        error: FIRESTORE_IAM_PERMISSION_ERROR_MESSAGE,
      });
      return;
    }
    console.error('[MFA] Error:', raw);
    res.status(500).json({ ok: false, error: 'No se pudo completar la operación de seguridad 2FA.' });
  };

  app.get('/api/security/mfa/status', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    try {
      const config = await getMfaStatusForUser(verified.uid, getMfaStore());
      res.status(200).json({ ok: true, config });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/totp/enroll/start', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as {
      totpCode?: unknown;
      recoveryCode?: unknown;
      replaceExisting?: unknown;
    };
    try {
      const enrollment = await startTotpEnrollmentForUser(
        {
          uid: verified.uid,
          email: verified.email,
          totpCode: typeof body.totpCode === 'string' ? body.totpCode : undefined,
          recoveryCode: typeof body.recoveryCode === 'string' ? body.recoveryCode : undefined,
          replaceExisting: body.replaceExisting === true,
          sessionStamp: extractTokenSessionStamp(verified),
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, ...enrollment });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/totp/enroll/confirm', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as {
      code?: unknown;
      totpCode?: unknown;
      recoveryCode?: unknown;
      replaceExisting?: unknown;
    };
    if (typeof body.code !== 'string' || body.code.replace(/\D/g, '').length !== 6) {
      res.status(400).json({ ok: false, error: 'Ingresa un código numérico de 6 dígitos.' });
      return;
    }
    try {
      const result = await confirmTotpEnrollmentForUser(
        {
          uid: verified.uid,
          code: body.code,
          totpCode: typeof body.totpCode === 'string' ? body.totpCode : undefined,
          recoveryCode: typeof body.recoveryCode === 'string' ? body.recoveryCode : undefined,
          replaceExisting: body.replaceExisting === true,
          sessionStamp: extractTokenSessionStamp(verified),
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/totp/verify', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as { code?: unknown };
    if (typeof body.code !== 'string' || body.code.replace(/\D/g, '').length !== 6) {
      res.status(400).json({ ok: false, error: 'Ingresa un código numérico de 6 dígitos.' });
      return;
    }
    try {
      const result = await verifyTotpForUser(
        {
          uid: verified.uid,
          code: body.code,
          sessionStamp: extractTokenSessionStamp(verified),
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/totp/disable', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as { totpCode?: unknown; recoveryCode?: unknown };
    try {
      const config = await disableTotpForUser(
        {
          uid: verified.uid,
          totpCode: typeof body.totpCode === 'string' ? body.totpCode : undefined,
          recoveryCode: typeof body.recoveryCode === 'string' ? body.recoveryCode : undefined,
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, config });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/recovery/verify', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as { code?: unknown };
    if (typeof body.code !== 'string' || body.code.trim().length < 8) {
      res.status(400).json({ ok: false, error: 'Ingresa un código de recuperación válido.' });
      return;
    }
    try {
      const result = await verifyRecoveryCodeForUser(
        {
          uid: verified.uid,
          recoveryCode: body.code,
          sessionStamp: extractTokenSessionStamp(verified),
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/recovery/regenerate', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as { totpCode?: unknown };
    if (typeof body.totpCode !== 'string' || body.totpCode.replace(/\D/g, '').length !== 6) {
      res.status(400).json({ ok: false, error: 'Ingresa un código TOTP válido de 6 dígitos.' });
      return;
    }
    try {
      const result = await regenerateRecoveryCodesForUser(
        {
          uid: verified.uid,
          totpCode: body.totpCode,
          sessionStamp: extractTokenSessionStamp(verified),
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post(
    '/api/security/mfa/biometric/register/options',
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      const webAuthn = resolveWebAuthnRpAndOrigin(req);
      if (!webAuthn.configured) {
        res.status(503).json({
          ok: false,
          configured: false,
          code: 'WEBAUTHN_NOT_CONFIGURED',
          error: 'WEBAUTHN_RP_ID y WEBAUTHN_ORIGINS deben configurarse en el servidor.',
        });
        return;
      }
      const body = (req.body || {}) as {
        displayName?: unknown;
        totpCode?: unknown;
        recoveryCode?: unknown;
        replaceExisting?: unknown;
      };
      try {
        const result = await startBiometricRegistrationForUser(
          {
            uid: verified.uid,
            email: verified.email,
            displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
            rpID: webAuthn.rpID,
            origin: webAuthn.origin,
            totpCode: typeof body.totpCode === 'string' ? body.totpCode : undefined,
            recoveryCode: typeof body.recoveryCode === 'string' ? body.recoveryCode : undefined,
            replaceExisting: body.replaceExisting === true,
            sessionStamp: extractTokenSessionStamp(verified),
          },
          getMfaStore()
        );
        res.status(200).json({ ok: true, ...result });
      } catch (err) {
        sendMfaError(res, err);
      }
    }
  );

  app.post('/api/security/mfa/biometric/register', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const webAuthn = resolveWebAuthnRpAndOrigin(req);
    if (!webAuthn.configured) {
      res.status(503).json({
        ok: false,
        configured: false,
        code: 'WEBAUTHN_NOT_CONFIGURED',
        error: 'WEBAUTHN_RP_ID y WEBAUTHN_ORIGINS deben configurarse en el servidor.',
      });
      return;
    }
    const body = (req.body || {}) as {
      response?: unknown;
      deviceLabel?: unknown;
      totpCode?: unknown;
      recoveryCode?: unknown;
      replaceExisting?: unknown;
    };
    if (!body.response || typeof body.response !== 'object') {
      res.status(400).json({
        ok: false,
        code: 'INVALID_CREDENTIAL',
        error: 'Se requiere una respuesta de atestación WebAuthn válida.',
      });
      return;
    }
    try {
      const config = await finishBiometricRegistrationForUser(
        {
          uid: verified.uid,
          response: body.response as Parameters<typeof finishBiometricRegistrationForUser>[0]['response'],
          deviceLabel: typeof body.deviceLabel === 'string' ? body.deviceLabel : 'Biometría del dispositivo',
          expectedRPID: webAuthn.rpID,
          expectedOrigin: webAuthn.origins,
          totpCode: typeof body.totpCode === 'string' ? body.totpCode : undefined,
          recoveryCode: typeof body.recoveryCode === 'string' ? body.recoveryCode : undefined,
          replaceExisting: body.replaceExisting === true,
          sessionStamp: extractTokenSessionStamp(verified),
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, config });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/biometric/disable', requireMfaWhenEnabled, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    try {
      const config = await disableBiometricMfaForUser({ uid: verified.uid }, getMfaStore());
      res.status(200).json({ ok: true, config });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post(
    '/api/security/mfa/biometric/verify/options',
    async (req: Request, res: Response) => {
      const verified = await verifyBearerFn(req, res);
      if (!verified) return;
      const webAuthn = resolveWebAuthnRpAndOrigin(req);
      if (!webAuthn.configured) {
        res.status(503).json({
          ok: false,
          configured: false,
          code: 'WEBAUTHN_NOT_CONFIGURED',
          error: 'WEBAUTHN_RP_ID y WEBAUTHN_ORIGINS deben configurarse en el servidor.',
        });
        return;
      }
      try {
        const result = await startBiometricAuthenticationForUser(
          {
            uid: verified.uid,
            rpID: webAuthn.rpID,
            origin: webAuthn.origins,
          },
          getMfaStore()
        );
        res.status(200).json({ ok: true, ...result });
      } catch (err) {
        sendMfaError(res, err);
      }
    }
  );

  app.post('/api/security/mfa/biometric/verify', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const webAuthn = resolveWebAuthnRpAndOrigin(req);
    if (!webAuthn.configured) {
      res.status(503).json({
        ok: false,
        configured: false,
        code: 'WEBAUTHN_NOT_CONFIGURED',
        error: 'WEBAUTHN_RP_ID y WEBAUTHN_ORIGINS deben configurarse en el servidor.',
      });
      return;
    }
    const body = (req.body || {}) as { response?: unknown };
    if (!body.response || typeof body.response !== 'object') {
      res.status(400).json({
        ok: false,
        code: 'INVALID_CREDENTIAL',
        error: 'Se requiere una aserción firmada WebAuthn válida.',
      });
      return;
    }
    try {
      const config = await finishBiometricAuthenticationForUser(
        {
          uid: verified.uid,
          response: body.response as Parameters<typeof finishBiometricAuthenticationForUser>[0]['response'],
          expectedRPID: webAuthn.rpID,
          expectedOrigin: webAuthn.origins,
          sessionStamp: extractTokenSessionStamp(verified),
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, verified: true, config });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.post('/api/security/mfa/preferences', requireMfaWhenEnabled, async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as { requireOnSensitiveActions?: unknown };
    if (typeof body.requireOnSensitiveActions !== 'boolean') {
      res.status(400).json({ ok: false, error: 'Valor inválido para preferencia 2FA.' });
      return;
    }
    try {
      const config = await updateMfaPreferencesForUser(
        {
          uid: verified.uid,
          requireOnSensitiveActions: body.requireOnSensitiveActions,
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true, config });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.delete('/api/security/mfa', async (req: Request, res: Response) => {
    const verified = await verifyBearerFn(req, res);
    if (!verified) return;
    const body = (req.body || {}) as { totpCode?: unknown; recoveryCode?: unknown };
    try {
      await deleteMfaRecordForUser(
        {
          uid: verified.uid,
          totpCode: typeof body.totpCode === 'string' ? body.totpCode : undefined,
          recoveryCode: typeof body.recoveryCode === 'string' ? body.recoveryCode : undefined,
        },
        getMfaStore()
      );
      res.status(200).json({ ok: true });
    } catch (err) {
      sendMfaError(res, err);
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'Endpoint API no encontrado o deshabilitado.' });
  });

  // Mobile deep-link & store-verification manifests (Android App Links / TWA + iOS Universal Links)
  const serveWellKnownJson = (filename: string) => (_req: Request, res: Response) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', '.well-known', filename),
      path.resolve(process.cwd(), 'public', '.well-known', filename),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(candidate);
      }
    }
    return res.status(404).json({ ok: false, error: 'Mobile verification manifest not found.' });
  };
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const dynamicAssetLinks = buildDynamicAndroidAssetLinks();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).json(dynamicAssetLinks ?? []);
  });
  app.get(
    '/.well-known/apple-app-site-association',
    serveWellKnownJson('apple-app-site-association')
  );

  if (!options?.skipFrontendMiddleware) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer } = await import('vite');
      const vite = await createServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      });
      // HMR/WebSocket is disabled in AI Studio preview; serve a WebSocket-free /@vite/client shim
      // preserving Vite's CSS injection (updateStyle/removeStyle) and no-op HMR API exports.
      const NO_WS_VITE_CLIENT_SHIM = `
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || !queryToInject) return url;
  const [pathname, search = ''] = url.split('?');
  const [cleanSearch, hash = ''] = search.split('#');
  const nextSearch = cleanSearch ? cleanSearch + '&' + queryToInject : queryToInject;
  return pathname + '?' + nextSearch + (hash ? '#' + hash : '');
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export class ErrorOverlay extends HTMLElement {}
`;
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.status(200).send(NO_WS_VITE_CLIENT_SHIM);
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      const indexHtml = path.join(distDir, 'index.html');
      app.use(express.static(distDir, { index: false }));
      app.get('*', (_req: Request, res: Response) => {
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('Build dist/index.html no encontrado. Ejecuta npm run build.');
        }
      });
    }
  }

  return app;
}

export async function startServer(): Promise<void> {
  const app = await createAlbaApp();
  app.listen(PORT, HOST, () => {
    console.log(`Alba Fitness server listening on http://${HOST}:${PORT}`);
  });
}

if (!process.env.VITEST) {
  startServer().catch((err) => {
    console.error('Error iniciando servidor Alba Fitness:', err);
    process.exit(1);
  });
}
