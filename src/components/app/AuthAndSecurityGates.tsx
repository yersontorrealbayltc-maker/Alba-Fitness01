import React, { Suspense, useState } from 'react';
import { sendEmailVerification, signOut, User } from 'firebase/auth';
import { MailCheck, WifiOff } from 'lucide-react';
import { AuthScreen, MfaChallengeModal, ViewFallback } from '../../app/lazyViews';
import { auth } from '../../firebase';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { ensureUserProfile } from '../../services/gymService';
import { UserProfile, UserSecurityMfa } from '../../types';
import { clearPersistedActiveWorkoutSession } from '../../utils/activeWorkoutSessionStorage';
import { clearMfaSessionUnlock, markMfaSessionUnlocked } from '../../utils/securityMfaUtils';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button, Card } from '../ui';

interface AuthAndSecurityGatesProps {
  authReady: boolean;
  user: User | null;
  emailVerifiedFlag: boolean;
  setEmailVerifiedFlag: (value: boolean) => void;
  setProfileReady: (value: boolean) => void;
  verificationFeedback: string;
  setVerificationFeedback: (value: string) => void;
  resendingVerification: boolean;
  setResendingVerification: (value: boolean) => void;
  profile: UserProfile | null;
  profileError: string;
  setProfileError: (value: string) => void;
  mfaLoaded: boolean;
  mfaConfig: UserSecurityMfa;
  mfaUnlocked: boolean;
  setMfaUnlocked: (value: boolean) => void;
}

export const AuthAndSecurityGates: React.FC<AuthAndSecurityGatesProps> = ({
  authReady,
  user,
  emailVerifiedFlag,
  setEmailVerifiedFlag,
  setProfileReady,
  verificationFeedback,
  setVerificationFeedback,
  resendingVerification,
  setResendingVerification,
  profile,
  profileError,
  setProfileError,
  mfaLoaded,
  mfaConfig,
  mfaUnlocked,
  setMfaUnlocked,
}) => {
  const isOnline = useOnlineStatus();
  const [checkingVerification, setCheckingVerification] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F5F3] dark:bg-[#080A0D] px-4">
        <div className="flex flex-col items-center text-center">
          <img
            src="/brand/alba-logo-dark.png"
            alt="Alba Fitness"
            width={132}
            height={42}
            className="h-10 w-auto object-contain dark:hidden"
          />
          <img
            src="/brand/alba-logo-white.png"
            alt="Alba Fitness"
            width={132}
            height={42}
            className="hidden dark:block h-10 w-auto object-contain"
          />
          <div className="mt-5 h-1 w-32 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
            <div className="h-full w-1/2 rounded-full bg-[#F04E23] animate-pulse" />
          </div>
          <p className="mt-3 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Cargando Alba Fitness...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Suspense fallback={<ViewFallback />}>
        <AuthScreen />
      </Suspense>
    );
  }

  if (!emailVerifiedFlag) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--alba-canvas)] px-4">
        <Card padding="lg" className="max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F04E23]/12 text-[#F04E23] flex items-center justify-center">
            <MailCheck className="w-6 h-6" />
          </div>
          <h1 className={`font-display text-xl font-extrabold ${ALBA_CLASSES.textPrimary}`}>
            Verifica tu correo electrónico
          </h1>
          <p className={`text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
            Enviamos un enlace de confirmación a <strong className={ALBA_CLASSES.textPrimary}>{user.email}</strong>. Abre el enlace en tu bandeja de entrada (o revisa spam) y luego presiona el botón de abajo.
          </p>

          {!isOnline && (
            <div
              role="status"
              aria-live="polite"
              data-testid="email-verify-offline-banner"
              className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-center gap-2"
            >
              <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sin conexión a internet. Conéctate para verificar tu correo.</span>
            </div>
          )}

          {verificationFeedback && (
            <p role="alert" aria-live="polite" className="text-xs font-semibold text-[#F04E23]">
              {verificationFeedback}
            </p>
          )}

          <div className="flex flex-col gap-2.5 pt-1">
            <Button
              variant="primary"
              fullWidth
              disabled={checkingVerification || !isOnline}
              onClick={async () => {
                if (checkingVerification) return;
                if (!isOnline) {
                  setVerificationFeedback('Estás sin conexión. Conéctate para comprobar tu verificación.');
                  return;
                }
                setCheckingVerification(true);
                setVerificationFeedback('');
                try {
                  await user.reload();
                  if (auth.currentUser?.emailVerified) {
                    setEmailVerifiedFlag(true);
                    await ensureUserProfile(auth.currentUser);
                    setProfileReady(true);
                  } else {
                    setVerificationFeedback(
                      'Tu correo aún figura sin verificar. Revisa tu bandeja o reenvía el enlace.'
                    );
                  }
                } catch {
                  setVerificationFeedback('No pudimos comprobar el estado ahora. Intenta de nuevo.');
                } finally {
                  setCheckingVerification(false);
                }
              }}
            >
              {checkingVerification ? 'Comprobando...' : 'Ya verifiqué mi correo'}
            </Button>
            <Button
              variant="secondary"
              fullWidth
              disabled={resendingVerification || !isOnline}
              onClick={async () => {
                if (!isOnline) {
                  setVerificationFeedback('Estás sin conexión. Conéctate para reenviar el correo.');
                  return;
                }
                setResendingVerification(true);
                setVerificationFeedback('');
                try {
                  await sendEmailVerification(user);
                  setVerificationFeedback('Correo de verificación reenviado.');
                } catch {
                  setVerificationFeedback('Espera un momento antes de reenviar otro correo.');
                } finally {
                  setResendingVerification(false);
                }
              }}
            >
              {resendingVerification ? 'Reenviando...' : 'Reenviar enlace de verificación'}
            </Button>
            <Button
              variant="ghost"
              fullWidth
              onClick={() => {
                clearPersistedActiveWorkoutSession(user.uid);
                void signOut(auth);
              }}
            >
              Cambiar de cuenta o salir
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--alba-canvas)] px-4">
        <Card padding="lg" className="max-w-sm w-full text-center space-y-4">
          <p
            role={profileError ? 'alert' : 'status'}
            aria-live="polite"
            className={`text-sm font-medium ${ALBA_CLASSES.textMuted}`}
          >
            {profileError || 'Preparando tu perfil social y rutinas personalizadas...'}
          </p>
          {profileError && (
            <div className="flex items-center justify-center gap-2.5">
              <Button
                variant="primary"
                onClick={async () => {
                  setProfileError('');
                  try {
                    await ensureUserProfile(user);
                    setProfileReady(true);
                  } catch {
                    setProfileError('Sigue sin responder. Intenta salir y entrar nuevamente.');
                  }
                }}
              >
                Reintentar
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  clearPersistedActiveWorkoutSession(user.uid);
                  void signOut(auth);
                }}
              >
                Cambiar cuenta
              </Button>
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (mfaLoaded && mfaConfig.enabled && !mfaUnlocked) {
    return (
      <div className="min-h-screen bg-[var(--alba-surface-subtle)]">
        <Suspense fallback={<ViewFallback />}>
          <MfaChallengeModal
            uid={user.uid}
            mfaConfig={mfaConfig}
            isSessionGate
            title="Autenticación en dos pasos"
            subtitle="Tu cuenta tiene protección 2FA activa. Verifica tu identidad para continuar."
            onVerified={() => {
              markMfaSessionUnlocked(user.uid, user.metadata.lastSignInTime);
              setMfaUnlocked(true);
            }}
            onSignOut={() => {
              clearPersistedActiveWorkoutSession(user.uid);
              clearMfaSessionUnlock(user.uid, user.metadata.lastSignInTime);
              void signOut(auth);
            }}
          />
        </Suspense>
      </div>
    );
  }

  return null;
};
