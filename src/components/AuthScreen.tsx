import React, { useEffect, useState } from 'react';
import { ArrowRight, Dumbbell, KeyRound, Mail, User as UserIcon, WifiOff } from 'lucide-react';
import {
  authErrorToSpanish,
  completeGmailRedirect,
  registerWithEmailPassword,
  sendPasswordResetForEmail,
  signInWithEmailPassword,
  signInWithGmail,
} from '../firebase';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PWAInstallButton } from './PWAInstallButton';
import { Card } from './ui';
import athleticBannerClub from '../assets/images/athletic_banner_club_1795470156237.jpg';

const GoogleMark: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
  </svg>
);

export const AuthScreen: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [authTab, setAuthTab] = useState<'gmail' | 'password'>('gmail');
  const [passwordMode, setPasswordMode] = useState<'login' | 'register'>('login');
  const [gmailHint, setGmailHint] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [botTrap, setBotTrap] = useState('');
  const [loading, setLoading] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [heroLoaded, setHeroLoaded] = useState(true);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownRemainingSec, setCooldownRemainingSec] = useState(0);

  useEffect(() => {
    completeGmailRedirect().catch((err) => {
      const msg = authErrorToSpanish(err);
      if (msg) setErrorMsg(msg);
    });
  }, []);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownRemainingSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownRemainingSec(diff);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const registerFailure = (err: unknown) => {
    const code = (err as { code?: string } | undefined)?.code || '';
    const msg = authErrorToSpanish(err);
    if (code === 'auth/too-many-requests') {
      setCooldownUntil(Date.now() + 60_000);
    } else if (msg) {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= 4) {
        setCooldownUntil(Date.now() + 20_000);
        setFailedAttempts(0);
      }
    }
    if (msg) setErrorMsg(msg);
  };

  const handleGmailSignIn = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (botTrap.trim()) return;
    if (!isOnline) {
      setErrorMsg('Estás sin conexión a internet. Reconéctate para iniciar sesión con Gmail.');
      return;
    }

    const now = Date.now();
    if (cooldownUntil > now) {
      const wait = Math.ceil((cooldownUntil - now) / 1000);
      setErrorMsg(`Por seguridad, espera ${wait}s antes de volver a intentar.`);
      return;
    }

    const cleanHint = gmailHint.trim();
    if (cleanHint && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanHint)) {
      setErrorMsg('Ingresa un formato de correo Gmail válido o deja el campo vacío.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await signInWithGmail(cleanHint);
      setFailedAttempts(0);
    } catch (err) {
      registerFailure(err);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (botTrap.trim()) return;
    if (!isOnline) {
      setErrorMsg('Estás sin conexión a internet. Reconéctate para acceder o crear tu cuenta.');
      return;
    }

    const now = Date.now();
    if (cooldownUntil > now) {
      const wait = Math.ceil((cooldownUntil - now) / 1000);
      setErrorMsg(`Por seguridad, espera ${wait}s antes de volver a intentar.`);
      return;
    }

    const cleanName = nameInput.trim();
    if (passwordMode === 'register' && cleanName.length < 2) {
      setErrorMsg('Ingresa tu nombre completo o de atleta (mínimo 2 caracteres).');
      return;
    }

    const cleanEmail = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Ingresa un correo electrónico válido.');
      return;
    }
    if (passwordInput.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      if (passwordMode === 'register') {
        await registerWithEmailPassword(cleanEmail, passwordInput, cleanName);
      } else {
        await signInWithEmailPassword(cleanEmail, passwordInput);
      }
      setFailedAttempts(0);
    } catch (err) {
      registerFailure(err);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (resettingPassword || loading) return;
    if (!isOnline) {
      setErrorMsg('Estás sin conexión. Conéctate a internet para recuperar tu contraseña.');
      return;
    }
    const cleanEmail = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Escribe tu correo arriba primero para enviarte el enlace de recuperación.');
      return;
    }
    setResettingPassword(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await sendPasswordResetForEmail(cleanEmail);
      setInfoMsg(`Enviamos un enlace para restablecer tu contraseña a ${cleanEmail}.`);
    } catch (err) {
      setErrorMsg(authErrorToSpanish(err));
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--alba-canvas)] text-[var(--alba-ink)] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="w-full h-16 border-b border-[var(--alba-hairline)] bg-[var(--alba-canvas)]/95 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-8">
          <a href="#acceso" className="inline-flex items-center whitespace-nowrap shrink-0">
            <img
              src="/brand/alba-logo-dark.png"
              alt="Alba Fitness"
              width={102}
              height={32}
              className="h-7 w-auto object-contain dark:hidden"
            />
            <img
              src="/brand/alba-logo-white.png"
              alt="Alba Fitness"
              width={102}
              height={32}
              className="hidden dark:block h-7 w-auto object-contain"
            />
            <span className="sr-only">Alba Fitness</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            <a
              href="#entrenamiento"
              className="hover:text-[#0F1115] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Entrenamiento
            </a>
            <a
              href="#nutricion"
              className="hover:text-[#0F1115] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Nutrición
            </a>
            <a
              href="#progreso"
              className="hover:text-[#0F1115] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Progreso
            </a>
            <a
              href="#comunidad"
              className="hover:text-[#0F1115] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Alba Social
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main id="acceso" className="flex-1 flex items-center py-8 sm:py-12 lg:py-14">
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Editorial Column + Clean Auth Surface */}
          <section className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs font-semibold text-[#F04E23]">
                Alba Fitness · Plataforma de entrenamiento, nutrición y comunidad
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-[var(--alba-ink)] leading-[1.05]">
                Entrena con método, mide cada progreso real
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Programas inteligentes de fuerza, calistenia y deportes olímpicos, escáner nutricional, seguimiento diario y red atlética en un solo entorno.
              </p>
            </div>

            {/* Editorial Numbered Value Strip */}
            <div className="divide-y divide-black/[0.075] dark:divide-white/[0.075] border-y border-black/[0.075] dark:border-white/[0.075]">
              <div id="entrenamiento" className="py-3.5 flex items-baseline justify-between gap-4">
                <span className="font-display text-sm font-bold text-[var(--alba-ink)]">
                  01. Entrenamiento y progresiones reales
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 text-right">
                  Rutinas libres, IA deportiva y biomecánica
                </span>
              </div>
              <div id="nutricion" className="py-3.5 flex items-baseline justify-between gap-4">
                <span className="font-display text-sm font-bold text-[var(--alba-ink)]">
                  02. Nutrición y analítica multi-dominio
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 text-right">
                  Alba Food Scanner, macros, marcas y peso
                </span>
              </div>
              <div id="progreso" className="py-3.5 flex items-baseline justify-between gap-4">
                <span className="font-display text-sm font-bold text-[var(--alba-ink)]">
                  03. Comunidad atlética y constancia
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 text-right">
                  Rachas protegidas, historias, videos y chat
                </span>
              </div>
            </div>

            {/* Account Access Surface */}
            <Card padding="lg" className="space-y-5">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('gmail');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-all ${
                    authTab === 'gmail'
                      ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#0F1115] dark:hover:text-white'
                  }`}
                >
                  Acceso rápido Gmail
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('password');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-all ${
                    authTab === 'password'
                      ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#0F1115] dark:hover:text-white'
                  }`}
                >
                  Correo y contraseña
                </button>
              </div>

              <div className="sr-only" aria-hidden="true">
                <label htmlFor="auth-company-trap">Empresa</label>
                <input
                  id="auth-company-trap"
                  name="company"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={botTrap}
                  onChange={(e) => setBotTrap(e.target.value)}
                />
              </div>

              {authTab === 'gmail' ? (
                <form onSubmit={handleGmailSignIn} className="space-y-4">
                  <div>
                    <label
                      htmlFor="gmail-hint-input"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2"
                    >
                      Inicia sesión con tu cuenta de Gmail
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gmail-hint-input"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        maxLength={120}
                        value={gmailHint}
                        onChange={(e) => setGmailHint(e.target.value)}
                        placeholder="Opcional: tu.nombre@gmail.com"
                        className="w-full min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[#F5F5F3] dark:bg-[#080A0D] pl-10 pr-4 py-2 text-sm text-[var(--alba-ink)] placeholder:text-zinc-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <button
                      type="submit"
                      disabled={loading || cooldownRemainingSec > 0}
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#0F1115] dark:bg-white text-white dark:text-[#0F1115] px-5 py-3 text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-60 whitespace-nowrap"
                    >
                      <GoogleMark />
                      {loading
                        ? 'Conectando con Gmail...'
                        : cooldownRemainingSec > 0
                        ? `Espera ${cooldownRemainingSec}s`
                        : 'Continuar con Gmail'}
                      <ArrowRight className="w-4 h-4 opacity-70" />
                    </button>
                    <PWAInstallButton alwaysShowGuide />
                  </div>
                </form>
              ) : (
                <form onSubmit={handleEmailPasswordSubmit} className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      {passwordMode === 'login'
                        ? 'Entrar con tu contraseña'
                        : 'Crear cuenta con correo'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPasswordMode((prev) => (prev === 'login' ? 'register' : 'login'))
                      }
                      className="font-semibold text-[#F04E23] hover:underline"
                    >
                      {passwordMode === 'login' ? 'Crear cuenta nueva' : 'Ya tengo cuenta'}
                    </button>
                  </div>

                  {passwordMode === 'register' && (
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Tu nombre completo o de atleta"
                        className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[#F5F5F3] dark:bg-[#080A0D] pl-10 pr-4 py-2 text-sm text-[var(--alba-ink)]"
                      />
                    </div>
                  )}

                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      maxLength={120}
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="tu.correo@ejemplo.com"
                      className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[#F5F5F3] dark:bg-[#080A0D] pl-10 pr-4 py-2 text-sm text-[var(--alba-ink)]"
                    />
                  </div>

                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete={passwordMode === 'login' ? 'current-password' : 'new-password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Contraseña (mínimo 6 caracteres)"
                      className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[#F5F5F3] dark:bg-[#080A0D] pl-10 pr-4 py-2 text-sm text-[var(--alba-ink)]"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={loading || cooldownRemainingSec > 0}
                      className="flex-1 min-h-[48px] rounded-xl bg-[#F04E23] text-white px-5 py-2.5 text-sm font-bold hover:bg-[#DC4118] active:scale-[0.99] transition-all disabled:opacity-60"
                    >
                      {loading
                        ? 'Procesando...'
                        : passwordMode === 'login'
                        ? 'Iniciar sesión'
                        : 'Registrarme'}
                    </button>
                    {passwordMode === 'login' && (
                      <button
                        type="button"
                        disabled={resettingPassword || loading || !isOnline}
                        onClick={() => void handleResetPassword()}
                        className="min-h-[48px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors whitespace-nowrap disabled:opacity-60"
                      >
                        {resettingPassword ? 'Enviando...' : 'Olvidé contraseña'}
                      </button>
                    )}
                  </div>
                </form>
              )}

              {!isOnline && (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="auth-offline-banner"
                  className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2"
                >
                  <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Sin conexión a internet. Reconéctate para entrar o crear tu cuenta.</span>
                </div>
              )}

              {errorMsg ? (
                <p
                  role="alert"
                  aria-live="polite"
                  className="text-xs font-semibold text-red-600 dark:text-red-400"
                >
                  {errorMsg}
                </p>
              ) : infoMsg ? (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400"
                >
                  {infoMsg}
                </p>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Puedes vincular o cambiar tu contraseña en cualquier momento desde tu Perfil.
                </p>
              )}
            </Card>
          </section>

          {/* Right Architectural Editorial Visual */}
          <section id="comunidad" className="lg:col-span-6 flex">
            <div className="relative w-full min-h-[340px] sm:min-h-[440px] lg:h-full rounded-3xl overflow-hidden bg-[#0D1015] border border-[var(--alba-hairline)]">
              {heroLoaded ? (
                <img
                  src={athleticBannerClub}
                  alt="Interior arquitectónico del club Alba Fitness con racks de entrenamiento y luz natural"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroLoaded(false)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F131A] to-[#1A1311] p-8 text-white">
                  <Dumbbell className="w-12 h-12 text-[#F04E23]" />
                  <p className="mt-3 font-display text-2xl font-bold">Alba Fitness</p>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-[#080A0D] via-[#080A0D]/45 to-transparent flex flex-col justify-end p-7 sm:p-9 lg:p-10 space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-zinc-300">
                    Alba Fitness Club · Rendimiento sin atajos
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight max-w-md">
                    La constancia diaria es el único atajo real.
                  </h2>
                </div>

                {/* Real Catalog Proof Strip */}
                <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/[0.16]">
                  <div>
                    <p className="font-display text-xl sm:text-2xl font-extrabold font-mono-num text-white">
                      194
                    </p>
                    <p className="text-xs text-zinc-300">Ejercicios técnicos</p>
                  </div>
                  <div>
                    <p className="font-display text-xl sm:text-2xl font-extrabold font-mono-num text-white">
                      36
                    </p>
                    <p className="text-xs text-zinc-300">Deportes LA28</p>
                  </div>
                  <div>
                    <p className="font-display text-xl sm:text-2xl font-extrabold font-mono-num text-[#F04E23]">
                      100%
                    </p>
                    <p className="text-xs text-zinc-300">Datos reales</p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
