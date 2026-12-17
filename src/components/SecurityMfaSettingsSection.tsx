import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Fingerprint,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  confirmTotpEnrollmentOnServer,
  disableBiometricMfaOnServer,
  disableTotpOnServer,
  regenerateRecoveryCodesOnServer,
  registerBiometricMfaOnServer,
  requestBiometricRegistrationOptionsOnServer,
  requestBiometricVerificationOptionsOnServer,
  startTotpEnrollmentOnServer,
  updateMfaPreferencesOnServer,
  verifyBiometricOnServer,
} from '../services/gymService';
import { UserSecurityMfa } from '../types';
import {
  generateTotpQrDataUrl,
  isPlatformBiometricSupported,
  markMfaSessionUnlocked,
  startWebAuthnBiometricAuthentication,
  startWebAuthnBiometricRegistration,
} from '../utils/securityMfaUtils';

interface SecurityMfaSettingsSectionProps {
  uid: string;
  userEmail: string;
  displayName: string;
  signInTime?: string;
  mfaConfig: UserSecurityMfa;
}

export const SecurityMfaSettingsSection: React.FC<SecurityMfaSettingsSectionProps> = ({
  uid,
  userEmail,
  displayName,
  signInTime,
  mfaConfig,
}) => {
  const [biometricSupported, setBiometricSupported] = useState(false);

  // Google Authenticator Enrollment State
  const [enrollingTotp, setEnrollingTotp] = useState(false);
  const [pendingManualKey, setPendingManualKey] = useState('');
  const [pendingQrDataUrl, setPendingQrDataUrl] = useState('');
  const [totpVerifyInput, setTotpVerifyInput] = useState('');
  const [secretCopied, setSecretCopied] = useState(false);
  const [revealedRecoveryCodes, setRevealedRecoveryCodes] = useState<string[]>([]);
  const [codesCopied, setCodesCopied] = useState(false);

  // Regeneration / Disable confirmation prompts requiring valid TOTP
  const [showRegenerateForm, setShowRegenerateForm] = useState(false);
  const [regenTotpInput, setRegenTotpInput] = useState('');
  const [showDisableTotpForm, setShowDisableTotpForm] = useState(false);
  const [disableCodeInput, setDisableCodeInput] = useState('');

  // Biometric reauth / credential replacement prompt
  const [showBioReauthForm, setShowBioReauthForm] = useState(false);
  const [bioReauthInput, setBioReauthInput] = useState('');
  const [bioReplaceMode, setBioReplaceMode] = useState(false);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    isPlatformBiometricSupported().then(setBiometricSupported).catch(() => setBiometricSupported(false));
  }, []);

  const startTotpEnrollment = async () => {
    if (busy) return;
    setErrorMsg('');
    setStatusMsg('');
    setRevealedRecoveryCodes([]);
    setBusy(true);
    try {
      const enrollment = await startTotpEnrollmentOnServer();
      const qrUrl = await generateTotpQrDataUrl(enrollment.otpAuthUri);
      setPendingManualKey(enrollment.manualKeyFormatted);
      setPendingQrDataUrl(qrUrl);
      setTotpVerifyInput('');
      setEnrollingTotp(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo iniciar la configuración de 2FA.'
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmTotpEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const result = await confirmTotpEnrollmentOnServer(totpVerifyInput);
      markMfaSessionUnlocked(uid, signInTime);
      setRevealedRecoveryCodes(result.recoveryCodes);
      setEnrollingTotp(false);
      setPendingManualKey('');
      setPendingQrDataUrl('');
      setTotpVerifyInput('');
      setStatusMsg(
        'Google Authenticator activado. Guarda tus códigos de respaldo en un lugar seguro; solo se muestran una vez.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo activar Google Authenticator.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateRecoveryCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await regenerateRecoveryCodesOnServer(regenTotpInput);
      setRevealedRecoveryCodes(res.recoveryCodes);
      setRegenTotpInput('');
      setShowRegenerateForm(false);
      setStatusMsg(
        'Nuevos códigos de respaldo generados. Los códigos anteriores quedaron invalidados.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron regenerar los códigos de respaldo.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = disableCodeInput.trim();
    if (!clean) {
      setErrorMsg('Ingresa un código de Authenticator o un código de respaldo para desactivar 2FA.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const isSixDigits = /^\d{6}$/.test(clean);
      await disableTotpOnServer(
        isSixDigits ? { totpCode: clean } : { recoveryCode: clean }
      );
      setRevealedRecoveryCodes([]);
      setShowDisableTotpForm(false);
      setShowRegenerateForm(false);
      setDisableCodeInput('');
      setStatusMsg('Google Authenticator desactivado.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo desactivar Google Authenticator.'
      );
    } finally {
      setBusy(false);
    }
  };

  const runBiometricEnrollment = async (opts?: {
    challengeInput?: string;
    replaceExisting?: boolean;
  }) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const rawCode = opts?.challengeInput?.trim() || '';
    const isSixDigits = /^\d{6}$/.test(rawCode);
    const challengeFields = rawCode
      ? isSixDigits
        ? { totpCode: rawCode }
        : { recoveryCode: rawCode }
      : {};
    const replaceExisting = Boolean(opts?.replaceExisting);

    try {
      const { options } = await requestBiometricRegistrationOptionsOnServer({
        displayName,
        replaceExisting,
        ...challengeFields,
      });
      const { response, deviceLabel } = await startWebAuthnBiometricRegistration(options);
      await registerBiometricMfaOnServer({
        response,
        deviceLabel,
        replaceExisting,
        ...challengeFields,
      });
      markMfaSessionUnlocked(uid, signInTime);
      setShowBioReauthForm(false);
      setBioReauthInput('');
      setBioReplaceMode(false);
      setStatusMsg(
        replaceExisting
          ? `Credencial biométrica (${deviceLabel}) reemplazada correctamente.`
          : `Autenticación biométrica (${deviceLabel}) vinculada correctamente.`
      );
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'MFA_REAUTH_REQUIRED' || code === 'BIOMETRIC_ALREADY_EXISTS') {
        if (code === 'BIOMETRIC_ALREADY_EXISTS') {
          setBioReplaceMode(true);
        }
        setShowBioReauthForm(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar la biometría.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollBiometric = async () => {
    await runBiometricEnrollment({ replaceExisting: false });
  };

  const handleConfirmBioReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bioReauthInput.trim().length < 6) {
      setErrorMsg('Ingresa tu código TOTP de 6 dígitos o un código de respaldo.');
      return;
    }
    await runBiometricEnrollment({
      challengeInput: bioReauthInput,
      replaceExisting: bioReplaceMode || mfaConfig.biometricEnabled,
    });
  };

  const handleTestBiometric = async () => {
    if (busy || !mfaConfig.biometricEnabled) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const { options } = await requestBiometricVerificationOptionsOnServer();
      const assertion = await startWebAuthnBiometricAuthentication(options);
      await verifyBiometricOnServer(assertion);
      markMfaSessionUnlocked(uid, signInTime);
      setStatusMsg('Huella / Face ID verificado criptográficamente en el servidor.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falló la comprobación biométrica.');
    } finally {
      setBusy(false);
    }
  };

  const disableBiometric = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await disableBiometricMfaOnServer();
      setStatusMsg('Autenticación biométrica desvinculada.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo desvincular la biometría.');
    } finally {
      setBusy(false);
    }
  };

  const toggleSensitivePrompt = async (nextVal: boolean) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await updateMfaPreferencesOnServer(nextVal);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar esta preferencia.');
    } finally {
      setBusy(false);
    }
  };

  const recoveryRemaining = mfaConfig.recoveryCodesRemaining ?? 0;

  return (
    <section className="pt-5 border-t border-[var(--alba-hairline)] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--alba-hairline)]">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--alba-ink)]">
              Seguridad avanzada &amp; Autenticación en dos pasos (2FA opcional)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Protege tu cuenta opcionalmente con Google Authenticator (cifrado y verificado en servidor) o biometría del dispositivo (Huella / Face ID).
            </p>
          </div>
        </div>
        <span
          className={`text-xs font-semibold shrink-0 ${
            mfaConfig.enabled
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          {mfaConfig.enabled ? '2FA Activo' : '2FA Opcional (Inactivo)'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Google Authenticator (TOTP) */}
        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/60 dark:bg-[#0A0C0F]/60 p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                  Google Authenticator (TOTP)
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Códigos dinámicos cada 30 segundos compatibles con Google Authenticator, Authy o 1Password.
                </p>
              </div>
            </div>
            {mfaConfig.totpEnabled && (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            )}
          </div>

          {!mfaConfig.totpEnabled && !enrollingTotp && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void startTotpEnrollment()}
              className="w-full min-h-[42px] rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              Configurar Google Authenticator
            </button>
          )}

          {enrollingTotp && (
            <form onSubmit={confirmTotpEnrollment} className="space-y-3 pt-2 border-t border-[var(--alba-hairline)]">
              <p className="text-xs text-zinc-600 dark:text-zinc-300">
                1. Escanea este código QR con Google Authenticator o copia la clave manual:
              </p>
              {pendingQrDataUrl && (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <img
                  decoding="async"
                  loading="lazy"
                    src={pendingQrDataUrl}
                    alt="Código QR para Google Authenticator"
                    className="w-36 h-36 rounded-xl border border-black/[0.1] bg-white p-1 shrink-0"
                  />
                  <div className="space-y-2 min-w-0 flex-1 w-full">
                    <p className="text-xs font-semibold text-zinc-500">Clave manual (Base32)</p>
                    <p className="font-mono-num text-xs font-bold break-all text-[var(--alba-ink)] bg-[var(--alba-surface)] rounded-xl p-2.5 border border-[var(--alba-hairline)]">
                      {pendingManualKey}
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrorMsg('');
                        try {
                          if (!navigator.clipboard?.writeText) {
                            throw new Error('clipboard_unavailable');
                          }
                          await navigator.clipboard.writeText(pendingManualKey.replace(/\s+/g, ''));
                          setSecretCopied(true);
                          setTimeout(() => setSecretCopied(false), 1400);
                        } catch {
                          setErrorMsg(
                            'No se pudo copiar la clave automáticamente. Selecciónala y cópiala de forma manual.'
                          );
                        }
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {secretCopied ? 'Clave copiada' : 'Copiar clave'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  2. Ingresa el código de 6 dígitos que muestra la app:
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={totpVerifyInput}
                  onChange={(e) => setTotpVerifyInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-base font-mono-num tracking-[0.25em] text-center"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEnrollingTotp(false);
                    setPendingManualKey('');
                    setPendingQrDataUrl('');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || totpVerifyInput.length !== 6}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
                >
                  {busy ? 'Verificando...' : 'Verificar y activar'}
                </button>
              </div>
            </form>
          )}

          {mfaConfig.totpEnabled && (
            <div className="space-y-3 pt-1">
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                Google Authenticator vinculado · {recoveryRemaining} códigos de respaldo disponibles
              </p>

              {revealedRecoveryCodes.length > 0 && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5" />
                      Códigos de respaldo (un solo uso, ≥80 bits)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        setErrorMsg('');
                        try {
                          if (!navigator.clipboard?.writeText) {
                            throw new Error('clipboard_unavailable');
                          }
                          await navigator.clipboard.writeText(revealedRecoveryCodes.join('\n'));
                          setCodesCopied(true);
                          setTimeout(() => setCodesCopied(false), 1500);
                        } catch {
                          setErrorMsg(
                            'No se pudieron copiar los códigos automáticamente. Selecciónalos y guárdalos manualmente.'
                          );
                        }
                      }}
                      className="text-xs font-semibold underline text-amber-800 dark:text-amber-300"
                    >
                      {codesCopied ? 'Copiados' : 'Copiar todos'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono-num text-xs font-bold text-[var(--alba-ink)]">
                    {revealedRecoveryCodes.map((code) => (
                      <span key={code} className="px-2 py-1 rounded bg-white/80 dark:bg-black/30 text-center">
                        {code}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setErrorMsg('');
                    setShowDisableTotpForm(false);
                    setShowRegenerateForm((prev) => !prev);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerar códigos
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setErrorMsg('');
                    setShowRegenerateForm(false);
                    setShowDisableTotpForm((prev) => !prev);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Desactivar Google Authenticator
                </button>
              </div>

              {showRegenerateForm && (
                <form
                  onSubmit={handleRegenerateRecoveryCodes}
                  className="rounded-xl border border-[var(--alba-hairline)] bg-white/70 dark:bg-[#13161B] p-3 space-y-2.5"
                >
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">
                    Ingresa tu código actual de 6 dígitos para generar 8 nuevos códigos e invalidar los anteriores:
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={regenTotpInput}
                      onChange={(e) => setRegenTotpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="flex-1 min-h-[38px] rounded-lg border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#0A0C0F] px-3 text-sm font-mono-num tracking-[0.25em] text-center"
                    />
                    <button
                      type="submit"
                      disabled={busy || regenTotpInput.length !== 6}
                      className="min-h-[38px] px-3 rounded-lg bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
                    >
                      Confirmar
                    </button>
                  </div>
                </form>
              )}

              {showDisableTotpForm && (
                <form
                  onSubmit={handleDisableTotp}
                  className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 space-y-2.5"
                >
                  <p className="text-xs text-red-700 dark:text-red-300">
                    Confirma con un código de 6 dígitos de Authenticator o un código de respaldo para desactivar 2FA:
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={disableCodeInput}
                      onChange={(e) => setDisableCodeInput(e.target.value.toUpperCase())}
                      placeholder="000000 o XXXX-XXXX-XXXX-XXXX"
                      className="flex-1 min-h-[38px] rounded-lg border border-red-500/30 bg-white dark:bg-[#0A0C0F] px-3 text-xs font-mono-num text-center"
                    />
                    <button
                      type="submit"
                      disabled={busy || disableCodeInput.trim().length < 6}
                      className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                    >
                      Desactivar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Card 2: Biometric Authentication (WebAuthn Passkey) */}
        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/60 dark:bg-[#0A0C0F]/60 p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Fingerprint className="w-5 h-5 text-[#F04E23] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                  Autenticación biométrica (Huella / Face ID)
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Usa el lector biométrico o Windows Hello de tu equipo mediante estándar WebAuthn / FIDO2 sin enviar datos biométricos al servidor.
                </p>
              </div>
            </div>
            {mfaConfig.biometricEnabled && (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            )}
          </div>

          {!mfaConfig.biometricEnabled ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnrollBiometric()}
                className="w-full min-h-[42px] rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {busy ? 'Esperando dispositivo...' : 'Registrar huella o Face ID'}
              </button>
              {!biometricSupported && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Nota: Si usas vista previa embebida o un navegador sin sensor local, ábrelo en tu móvil o PWA instalada.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                Vinculado: {mfaConfig.biometricDeviceLabel || 'Llave biométrica del dispositivo'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTestBiometric()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                >
                  Probar biometría
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setErrorMsg('');
                    setBioReplaceMode(true);
                    setShowBioReauthForm((prev) => !prev);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reemplazar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void disableBiometric()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Desvincular
                </button>
              </div>
            </div>
          )}

          {showBioReauthForm && (
            <form
              onSubmit={handleConfirmBioReauth}
              className="rounded-xl border border-[var(--alba-hairline)] bg-white/70 dark:bg-[#13161B] p-3 space-y-2.5"
            >
              <p className="text-xs text-zinc-600 dark:text-zinc-300">
                {bioReplaceMode || mfaConfig.biometricEnabled
                  ? 'Confirma con un código de 6 dígitos o código de respaldo para reemplazar tu credencial biométrica:'
                  : 'Tu cuenta ya tiene 2FA activo. Confirma con un código de 6 dígitos o código de respaldo para vincular biometría:'}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={bioReauthInput}
                  onChange={(e) => setBioReauthInput(e.target.value.toUpperCase())}
                  placeholder="000000 o XXXX-XXXX-XXXX-XXXX"
                  className="flex-1 min-h-[38px] rounded-lg border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#0A0C0F] px-3 text-xs font-mono-num text-center"
                />
                <button
                  type="submit"
                  disabled={busy || bioReauthInput.trim().length < 6}
                  className="min-h-[38px] px-3 rounded-lg bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
                >
                  Confirmar
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Sensitive Action Policy Toggle */}
      <label className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--alba-hairline)] text-xs cursor-pointer">
        <span className="inline-flex items-center gap-2 font-medium text-zinc-700 dark:text-zinc-300">
          <Lock className="w-4 h-4 text-[#F04E23] shrink-0" />
          Exigir verificación 2FA antes de cambiar contraseña o eliminar la cuenta
        </span>
        <input
          type="checkbox"
          disabled={busy}
          checked={mfaConfig.requireOnSensitiveActions}
          onChange={(e) => void toggleSensitivePrompt(e.target.checked)}
          className="w-4 h-4 accent-[#F04E23] shrink-0"
        />
      </label>

      {statusMsg && (
        <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{statusMsg}</p>
      )}
      {errorMsg && <p className="text-xs font-semibold text-red-500">{errorMsg}</p>}
    </section>
  );
};
