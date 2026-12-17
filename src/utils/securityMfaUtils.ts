import {
  startAuthentication,
  startRegistration,
  platformAuthenticatorIsAvailable,
  WebAuthnError,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/browser';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  return base64ToBytes(padded);
}

export function formatTotpSecretForDisplay(secretBase32: string): string {
  return secretBase32.replace(/(.{4})/g, '$1 ').trim();
}

export async function generateTotpQrDataUrl(otpAuthUri: string): Promise<string> {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toDataURL(otpAuthUri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#111315',
      light: '#FFFFFF',
    },
  });
}

// --- Session 2FA Unlock Helpers ---
function getMfaSessionStorageKey(uid: string, signInTime?: string): string {
  const cleanSignIn = (signInTime || 'current').replace(/[^a-zA-Z0-9_:\-]/g, '');
  return `alba_mfa_unlocked_${uid}_${cleanSignIn}`;
}

export function isMfaSessionUnlocked(uid: string, signInTime?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(getMfaSessionStorageKey(uid, signInTime)) === '1';
  } catch {
    return false;
  }
}

export function markMfaSessionUnlocked(uid: string, signInTime?: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(getMfaSessionStorageKey(uid, signInTime), '1');
  } catch {
    // Ignore storage restriction
  }
}

export function clearMfaSessionUnlock(uid: string, signInTime?: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(getMfaSessionStorageKey(uid, signInTime));
  } catch {
    // Ignore
  }
}

// --- WebAuthn Platform Biometric Helpers (@simplewebauthn/browser) ---
export async function isPlatformBiometricSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    typeof window.PublicKeyCredential === 'undefined' ||
    !navigator.credentials
  ) {
    return false;
  }
  try {
    return await platformAuthenticatorIsAvailable();
  } catch {
    return false;
  }
}

export function detectDeviceBiometricLabel(): string {
  if (typeof navigator === 'undefined') return 'Biometría del dispositivo';
  const ua = navigator.userAgent;
  if (/iPhone|iPad/i.test(ua)) return 'Face ID / Touch ID (iOS)';
  if (/Macintosh/i.test(ua)) return 'Touch ID (macOS)';
  if (/Android/i.test(ua)) return 'Huella / Desbloqueo Android';
  if (/Windows/i.test(ua)) return 'Windows Hello (Huella / Rostro / PIN)';
  return 'Autenticación biométrica del dispositivo';
}

export function mapWebAuthnErrorToSpanish(error: unknown): string {
  const errName =
    error instanceof WebAuthnError
      ? error.name
      : error instanceof DOMException
      ? error.name
      : '';
  const errCode = error instanceof WebAuthnError ? error.code : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : '';

  if (
    errName === 'SecurityError' ||
    errCode === 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY' && msg.includes('security') ||
    msg.includes('publickey-credentials')
  ) {
    return 'La biometría web requiere abrir Alba Fitness directamente en su ventana propia o como app instalada (PWA), fuera de marcos embebidos. También puedes usar Google Authenticator en cualquier entorno.';
  }
  if (
    errName === 'NotAllowedError' ||
    errCode === 'ERROR_CEREMONY_ABORTED'
  ) {
    return 'La verificación biométrica fue cancelada, expiró o el navegador actual restringe credenciales de plataforma en este contexto.';
  }
  if (
    errName === 'InvalidStateError' ||
    errCode === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'
  ) {
    return 'Ya existe una credencial biométrica registrada en este dispositivo.';
  }
  if (
    errName === 'NotSupportedError' ||
    errCode === 'ERROR_AUTHENTICATOR_GENERAL_ERROR'
  ) {
    return 'Este navegador o dispositivo no dispone de un autenticador biométrico compatible.';
  }
  return 'No se pudo completar la verificación biométrica en este dispositivo.';
}

export async function startWebAuthnBiometricRegistration(
  optionsJSON: PublicKeyCredentialCreationOptionsJSON
): Promise<{ response: RegistrationResponseJSON; deviceLabel: string }> {
  const supported = await isPlatformBiometricSupported();
  if (!supported) {
    throw new Error(
      'Tu navegador o dispositivo actual no reporta autenticador biométrico (Face ID, Huella o Windows Hello).'
    );
  }
  try {
    const response = await startRegistration({ optionsJSON });
    return {
      response,
      deviceLabel: detectDeviceBiometricLabel(),
    };
  } catch (err) {
    throw new Error(mapWebAuthnErrorToSpanish(err));
  }
}

export async function startWebAuthnBiometricAuthentication(
  optionsJSON: PublicKeyCredentialRequestOptionsJSON
): Promise<AuthenticationResponseJSON> {
  try {
    return await startAuthentication({ optionsJSON });
  } catch (err) {
    throw new Error(mapWebAuthnErrorToSpanish(err));
  }
}
