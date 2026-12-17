import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser';
import { auth } from '../../firebase';
import type { UserSecurityMfa } from '../../types';
import { assertValidDocId } from './validatorsAndNormalizers';

const mfaSubscribers = new Map<string, Set<(config: UserSecurityMfa) => void>>();

function getDefaultMfaConfig(uid: string): UserSecurityMfa {
  return {
    userId: uid,
    enabled: false,
    totpEnabled: false,
    biometricEnabled: false,
    recoveryCodesRemaining: 0,
    requireOnSensitiveActions: true,
  };
}

function notifyMfaSubscribers(config: UserSecurityMfa): void {
  const listeners = mfaSubscribers.get(config.userId);
  if (!listeners) return;
  listeners.forEach((cb) => cb(config));
}

export function isMfaRequiredError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'MFA_REQUIRED'
  );
}

export function isForbiddenOrUnauthorizedError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    ((err as { status?: unknown }).status === 401 || (err as { status?: unknown }).status === 403)
  );
}

export async function mfaApiRequest<T>(
  endpoint: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {}
): Promise<T> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Debes mantener una sesión verificada para realizar esta acción.');
  }
  const token = await currentUser.getIdToken();
  const res = await fetch(endpoint, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    ok?: boolean;
    error?: string;
    code?: string;
  };
  if (!res.ok || data.ok === false) {
    const err = new Error(
      data.error || 'No se pudo completar la operación de seguridad en el servidor.'
    ) as Error & { code?: string; status?: number };
    err.status = res.status;
    if (data.code) {
      err.code = data.code;
    }
    throw err;
  }
  return data;
}

export async function exportAccountProgressOnServer(format: 'csv' | 'json'): Promise<{
  ok: true;
  format: 'csv' | 'json';
  filename: string;
  mimeType: string;
  content: string;
  uid: string;
  exportedAtMs: number;
}> {
  return mfaApiRequest<{
    ok: true;
    format: 'csv' | 'json';
    filename: string;
    mimeType: string;
    content: string;
    uid: string;
    exportedAtMs: number;
  }>('/api/account/export', {
    method: 'POST',
    body: { format },
  });
}

export async function deleteAccountOnServer(): Promise<{
  ok: true;
  deleted: true;
  deletedFirestoreCollections: boolean;
  deletedAuthUser: boolean;
  uid: string;
  deletedAtMs: number;
}> {
  return mfaApiRequest<{
    ok: true;
    deleted: true;
    deletedFirestoreCollections: boolean;
    deletedAuthUser: boolean;
    uid: string;
    deletedAtMs: number;
  }>('/api/account/delete', {
    method: 'POST',
  });
}

export function subscribeSecurityMfa(
  uid: string,
  onData: (config: UserSecurityMfa) => void
): () => void {
  const safeUid = assertValidDocId(uid, 'usuario');
  let active = true;
  let listeners = mfaSubscribers.get(safeUid);
  if (!listeners) {
    listeners = new Set();
    mfaSubscribers.set(safeUid, listeners);
  }
  listeners.add(onData);

  void mfaApiRequest<{ config: UserSecurityMfa }>('/api/security/mfa/status')
    .then((res) => {
      if (active) {
        onData(res.config || getDefaultMfaConfig(safeUid));
      }
    })
    .catch(() => {
      if (active) {
        onData(getDefaultMfaConfig(safeUid));
      }
    });

  return () => {
    active = false;
    const current = mfaSubscribers.get(safeUid);
    if (current) {
      current.delete(onData);
      if (current.size === 0) {
        mfaSubscribers.delete(safeUid);
      }
    }
  };
}

export async function startTotpEnrollmentOnServer(): Promise<{
  otpAuthUri: string;
  manualKeyFormatted: string;
  expiresInMinutes: number;
}> {
  return mfaApiRequest<{
    otpAuthUri: string;
    manualKeyFormatted: string;
    expiresInMinutes: number;
  }>('/api/security/mfa/totp/enroll/start', { method: 'POST' });
}

export async function confirmTotpEnrollmentOnServer(code: string): Promise<{
  config: UserSecurityMfa;
  recoveryCodes: string[];
}> {
  const res = await mfaApiRequest<{ config: UserSecurityMfa; recoveryCodes: string[] }>(
    '/api/security/mfa/totp/enroll/confirm',
    { method: 'POST', body: { code } }
  );
  notifyMfaSubscribers(res.config);
  return res;
}

export async function verifyTotpOnServer(code: string): Promise<UserSecurityMfa> {
  const res = await mfaApiRequest<{ verified: boolean; config: UserSecurityMfa }>(
    '/api/security/mfa/totp/verify',
    { method: 'POST', body: { code } }
  );
  notifyMfaSubscribers(res.config);
  return res.config;
}

export async function disableTotpOnServer(params: {
  totpCode?: string;
  recoveryCode?: string;
}): Promise<UserSecurityMfa> {
  const res = await mfaApiRequest<{ config: UserSecurityMfa }>('/api/security/mfa/totp/disable', {
    method: 'POST',
    body: params,
  });
  notifyMfaSubscribers(res.config);
  return res.config;
}

export async function verifyRecoveryCodeOnServer(code: string): Promise<{
  verified: boolean;
  remainingCount: number;
  config: UserSecurityMfa;
}> {
  const res = await mfaApiRequest<{
    verified: boolean;
    remainingCount: number;
    config: UserSecurityMfa;
  }>('/api/security/mfa/recovery/verify', { method: 'POST', body: { code } });
  notifyMfaSubscribers(res.config);
  return res;
}

export async function regenerateRecoveryCodesOnServer(totpCode: string): Promise<{
  recoveryCodes: string[];
  config: UserSecurityMfa;
}> {
  const res = await mfaApiRequest<{ recoveryCodes: string[]; config: UserSecurityMfa }>(
    '/api/security/mfa/recovery/regenerate',
    { method: 'POST', body: { totpCode } }
  );
  notifyMfaSubscribers(res.config);
  return res;
}

export async function requestBiometricRegistrationOptionsOnServer(
  params?:
    | string
    | {
        displayName?: string;
        totpCode?: string;
        recoveryCode?: string;
        replaceExisting?: boolean;
      }
): Promise<{ options: PublicKeyCredentialCreationOptionsJSON }> {
  const payload =
    typeof params === 'string'
      ? { displayName: params }
      : params || {};
  return mfaApiRequest<{ options: PublicKeyCredentialCreationOptionsJSON }>(
    '/api/security/mfa/biometric/register/options',
    {
      method: 'POST',
      body: payload,
    }
  );
}

export async function registerBiometricMfaOnServer(params: {
  response: RegistrationResponseJSON;
  deviceLabel: string;
  totpCode?: string;
  recoveryCode?: string;
  replaceExisting?: boolean;
}): Promise<UserSecurityMfa> {
  const res = await mfaApiRequest<{ config: UserSecurityMfa }>(
    '/api/security/mfa/biometric/register',
    { method: 'POST', body: params }
  );
  notifyMfaSubscribers(res.config);
  return res.config;
}

export async function disableBiometricMfaOnServer(): Promise<UserSecurityMfa> {
  const res = await mfaApiRequest<{ config: UserSecurityMfa }>(
    '/api/security/mfa/biometric/disable',
    { method: 'POST' }
  );
  notifyMfaSubscribers(res.config);
  return res.config;
}

export async function requestBiometricVerificationOptionsOnServer(): Promise<{
  options: PublicKeyCredentialRequestOptionsJSON;
}> {
  return mfaApiRequest<{ options: PublicKeyCredentialRequestOptionsJSON }>(
    '/api/security/mfa/biometric/verify/options',
    { method: 'POST' }
  );
}

export async function verifyBiometricOnServer(
  response: AuthenticationResponseJSON
): Promise<UserSecurityMfa> {
  const res = await mfaApiRequest<{ verified: boolean; config: UserSecurityMfa }>(
    '/api/security/mfa/biometric/verify',
    { method: 'POST', body: { response } }
  );
  notifyMfaSubscribers(res.config);
  return res.config;
}

export async function updateMfaPreferencesOnServer(
  requireOnSensitiveActions: boolean
): Promise<UserSecurityMfa> {
  const res = await mfaApiRequest<{ config: UserSecurityMfa }>('/api/security/mfa/preferences', {
    method: 'POST',
    body: { requireOnSensitiveActions },
  });
  notifyMfaSubscribers(res.config);
  return res.config;
}

export async function deleteMfaOnServer(params: {
  totpCode?: string;
  recoveryCode?: string;
}): Promise<void> {
  await mfaApiRequest('/api/security/mfa', {
    method: 'DELETE',
    body: params,
  });
  const uid = auth.currentUser?.uid;
  if (uid) {
    notifyMfaSubscribers(getDefaultMfaConfig(uid));
  }
}
