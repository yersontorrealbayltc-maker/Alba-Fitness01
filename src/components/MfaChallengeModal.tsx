import React, { useState } from 'react';
import { Fingerprint, KeyRound, LogOut, ShieldCheck, Smartphone, X } from 'lucide-react';
import {
  requestBiometricVerificationOptionsOnServer,
  verifyBiometricOnServer,
  verifyRecoveryCodeOnServer,
  verifyTotpOnServer,
} from '../services/gymService';
import { UserSecurityMfa } from '../types';
import { startWebAuthnBiometricAuthentication } from '../utils/securityMfaUtils';
import { Button, Card } from './ui';

interface MfaChallengeModalProps {
  uid: string;
  mfaConfig: UserSecurityMfa;
  title?: string;
  subtitle?: string;
  isSessionGate?: boolean;
  onVerified: () => void;
  onCancel?: () => void;
  onSignOut?: () => void;
}

export const MfaChallengeModal: React.FC<MfaChallengeModalProps> = ({
  uid: _uid,
  mfaConfig,
  title = 'Verificación en dos pasos (2FA)',
  subtitle = 'Confirma tu identidad con Google Authenticator, biometría o un código de respaldo.',
  isSessionGate = false,
  onVerified,
  onCancel,
  onSignOut,
}) => {
  const [mode, setMode] = useState<'totp' | 'recovery'>(
    mfaConfig.totpEnabled ? 'totp' : 'recovery'
  );
  const [codeInput, setCodeInput] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleBiometricVerify = async () => {
    if (busy || !mfaConfig.biometricEnabled) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const { options } = await requestBiometricVerificationOptionsOnServer();
      const assertion = await startWebAuthnBiometricAuthentication(options);
      await verifyBiometricOnServer(assertion);
      onVerified();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al validar credencial biométrica.');
    } finally {
      setBusy(false);
    }
  };

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await verifyTotpOnServer(codeInput);
      setCodeInput('');
      onVerified();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos validar el código 2FA en el servidor.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await verifyRecoveryCodeOnServer(recoveryInput);
      setRecoveryInput('');
      onVerified();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Código de respaldo inválido o ya utilizado.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <Card padding="lg" className="w-full max-w-md space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#F04E23]/12 text-[#F04E23] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                {title}
              </h2>
              <p className="text-xs text-[var(--alba-ink-muted)] mt-0.5">{subtitle}</p>
            </div>
          </div>

          {!isSessionGate && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cerrar"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[var(--alba-ink-muted)] hover:bg-black/[0.05] dark:hover:bg-white/[0.05] shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Biometric Quick Trigger */}
        {mfaConfig.biometricEnabled && (
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled={busy}
            onClick={() => void handleBiometricVerify()}
            leftIcon={<Fingerprint className="w-4 h-4 text-[#F04E23]" />}
          >
            Verificar con {mfaConfig.biometricDeviceLabel || 'Huella / Face ID'}
          </Button>
        )}

        {/* TOTP Input */}
        {mfaConfig.totpEnabled && mode === 'totp' && (
          <form onSubmit={handleTotpSubmit} className="space-y-3">
            <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#F04E23]" />
              Código de Google Authenticator
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              maxLength={6}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full alba-input px-3 text-lg font-mono-num tracking-[0.28em] text-center"
            />
            <Button
              type="submit"
              variant="primary"
              fullWidth
              disabled={busy || codeInput.length !== 6}
            >
              {busy ? 'Validando...' : 'Confirmar código'}
            </Button>
          </form>
        )}

        {/* Recovery Code Fallback */}
        {mfaConfig.totpEnabled && mode === 'recovery' && (
          <form onSubmit={handleRecoverySubmit} className="space-y-3">
            <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#F04E23]" />
              Código de respaldo de un solo uso
            </label>
            <input
              type="text"
              required
              maxLength={24}
              value={recoveryInput}
              onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              className="w-full alba-input px-3 text-sm font-mono-num text-center"
            />
            <Button
              type="submit"
              variant="primary"
              fullWidth
              disabled={busy || recoveryInput.replace(/[^A-Z0-9]/gi, '').length < 12}
            >
              Usar código de respaldo
            </Button>
          </form>
        )}

        {errorMsg && (
          <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}

        <div className="pt-2 border-t border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
          {mfaConfig.totpEnabled && (mfaConfig.recoveryCodesRemaining ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setMode((prev) => (prev === 'totp' ? 'recovery' : 'totp'));
              }}
              className="min-h-[40px] font-semibold text-[#F04E23] hover:underline"
            >
              {mode === 'totp' ? 'Usar código de respaldo' : 'Volver a Google Authenticator'}
            </button>
          )}

          {isSessionGate && onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="ml-auto min-h-[40px] inline-flex items-center gap-1 font-semibold text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]"
            >
              <LogOut className="w-3.5 h-3.5" />
              Cerrar sesión
            </button>
          )}
        </div>
      </Card>
    </div>
  );
};
