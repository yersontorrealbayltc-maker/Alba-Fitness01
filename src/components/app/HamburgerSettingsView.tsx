import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Accessibility,
  Activity,
  ArrowLeft,
  Bell,
  Bookmark,
  Bug,
  Camera,
  Check,
  Crown,
  Download,
  EyeOff,
  Globe,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  QrCode,
  Ruler,
  Settings,
  Shield,
  ShieldAlert,
  Sun,
  Trash2,
  UserPen,
  Utensils,
  Watch,
  X,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import type { ThemeMode } from '../../app/lazyViews';
import {
  authErrorToSpanish,
  reauthenticateCurrentUser,
  updateOrLinkUserPassword,
  userHasPasswordProvider,
} from '../../firebase';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import {
  deleteAccountOnServer,
  exportAccountProgressOnServer,
  isMfaRequiredError,
  normalizeUsername,
} from '../../services/gymService';
import {
  ADMIN_EMAIL,
  AppLanguageCode,
  BiologicalSex,
  FitnessGoal,
  FitnessLevel,
  LengthUnit,
  MonetizationSettings,
  NutritionLog,
  PublicProfile,
  SCHEMA_BOUNDS,
  SocialVisibilitySetting,
  UserAppPreferences,
  UserProfile,
  UserSecurityMfa,
  WeightUnit,
} from '../../types';
import { GOAL_LABELS, LEVEL_LABELS } from '../../utils/fitnessUtils';
import { APP_LANGUAGES, tAlba } from '../../utils/i18n';
import {
  compressImageFile,
  PRESET_AVATARS,
  PRESET_COVERS,
} from '../../utils/mediaUtils';
import { triggerTextFileDownload } from '../../utils/progressExport';
import {
  type LightModeSetting,
  useLightModeSettings,
} from '../../utils/lightModePreference';
import {
  getTrainingNutritionEnabled,
  setTrainingNutritionEnabled,
  TRAINING_NUTRITION_DISCLAIMER,
  TRAINING_NUTRITION_PREF_EVENT,
} from '../../utils/trainingNutritionEngine';
import { PWAInstallButton } from '../PWAInstallButton';
import { Button, Card, CollapsibleSection, ScreenHeader, SectionSkeleton } from '../ui';
import { SocialAvatar, VerifiedBadge } from '../VerifiedBadge';

const SecurityMfaSettingsSection = lazy(() =>
  import('../SecurityMfaSettingsSection').then((m) => ({
    default: m.SecurityMfaSettingsSection,
  }))
);

const MfaChallengeModal = lazy(() =>
  import('../MfaChallengeModal').then((m) => ({
    default: m.MfaChallengeModal,
  }))
);

const OwnerStaffManagementSection = lazy(() =>
  import('../OwnerStaffManagementSection').then((m) => ({
    default: m.OwnerStaffManagementSection,
  }))
);

const FutureIntegrationsReadinessCard = lazy(() =>
  import('../progress/FutureIntegrationsReadinessCard').then((m) => ({
    default: m.FutureIntegrationsReadinessCard,
  }))
);

const ReportProblemModal = lazy(() =>
  import('../ReportProblemModal').then((m) => ({
    default: m.ReportProblemModal,
  }))
);

export type HamburgerSettingsSectionId =
  | 'profile'
  | 'nutrition'
  | 'notifications'
  | 'appearance'
  | 'privacy'
  | 'security'
  | 'integrations'
  | 'account';

export interface HamburgerProfileSavePatch {
  displayName: string;
  username: string;
  bio: string;
  photoUrl?: string;
  coverUrl?: string;
  goal: FitnessGoal;
  level: FitnessLevel;
  weeklyTargetDays: number;
  inactivityThresholdDays?: number;
  notificationsEnabled?: boolean;
  socialNotificationsEnabled?: boolean;
  reminderHour?: string;
  heightCm?: number;
  age?: number;
  sex?: BiologicalSex;
}

export interface HamburgerSettingsViewProps {
  profile: UserProfile;
  userEmail: string;
  isCurrentVerified: boolean;
  isAdmin: boolean;
  userAppPrefs: UserAppPreferences;
  themePreference: ThemeMode;
  isDark?: boolean;
  allPublicProfiles?: PublicProfile[];
  monetizationSettings?: MonetizationSettings;
  mfaConfig?: UserSecurityMfa;
  nutritionLogs?: NutritionLog[];
  signInTime?: string;
  initialSection?: HamburgerSettingsSectionId;
  onChangeThemePreference: (pref: ThemeMode) => void;
  onSaveProfile: (patch: HamburgerProfileSavePatch) => Promise<void>;
  onUpdateAppPrefs: (patch: Partial<UserAppPreferences>) => Promise<unknown>;
  onOpenFullProfile: () => void;
  onOpenNotifications?: () => void;
  onOpenSecurity?: () => void;
  onOpenMembership: (tab: 'qr' | 'pro') => void;
  onBack: () => void;
  onLogout: () => Promise<void> | void;
}

const DEFAULT_MFA_CONFIG: UserSecurityMfa = {
  userId: '',
  enabled: false,
  totpEnabled: false,
  biometricEnabled: false,
  recoveryCodesRemaining: 0,
  requireOnSensitiveActions: true,
};

function formatSettingsError(err: unknown, fallback: string): string {
  if (isMfaRequiredError(err)) {
    return 'Esta acción requiere verificación en dos pasos (2FA / MFA). Completa el código de seguridad para continuar.';
  }
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : '';
  const lower = `${code} ${rawMessage}`.toLowerCase();

  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'No tienes permisos activos para guardar este cambio. Verifica tu sesión o tus privilegios de cuenta.';
  }
  if (
    lower.includes('unauthenticated') ||
    lower.includes('no hay sesión') ||
    lower.includes('session') ||
    lower.includes('auth/user-token-expired')
  ) {
    return 'Tu sesión ha expirado o no está activa. Vuelve a iniciar sesión para guardar cambios.';
  }
  if (lower.includes('auth/requires-recent-login')) {
    return 'Por seguridad necesitas volver a iniciar sesión recientemente antes de aplicar este cambio.';
  }
  if (lower.includes('network') || lower.includes('unavailable') || lower.includes('offline')) {
    return 'No hay conexión estable con el servidor. Verifica tu internet e intenta nuevamente.';
  }
  const mappedAuth = authErrorToSpanish(err);
  if (mappedAuth && code.startsWith('auth/')) {
    return mappedAuth;
  }
  if (rawMessage.trim()) {
    return rawMessage;
  }
  return fallback;
}

export const HamburgerSettingsView: React.FC<HamburgerSettingsViewProps> = ({
  profile,
  userEmail,
  isCurrentVerified,
  isAdmin,
  userAppPrefs,
  themePreference,
  isDark = false,
  allPublicProfiles = [],
  monetizationSettings,
  mfaConfig = DEFAULT_MFA_CONFIG,
  nutritionLogs = [],
  signInTime,
  initialSection = 'profile',
  onChangeThemePreference,
  onSaveProfile,
  onUpdateAppPrefs,
  onOpenFullProfile,
  onOpenNotifications,
  onOpenMembership,
  onBack,
  onLogout,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [openSection, setOpenSection] = useState<HamburgerSettingsSectionId | null>(initialSection);

  // 1. Perfil y datos deportivos
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [username, setUsername] = useState(profile.username || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [photoUrlInput, setPhotoUrlInput] = useState(profile.photoUrl || '');
  const [coverUrlInput, setCoverUrlInput] = useState(profile.coverUrl || '');
  const [goal, setGoal] = useState<FitnessGoal>(profile.goal);
  const [level, setLevel] = useState<FitnessLevel>(profile.level);
  const normalizeSettingsWeeklyTarget = (raw: unknown): number | null =>
    typeof raw === 'number' && Number.isFinite(raw) && raw >= 1
      ? Math.min(7, Math.round(raw))
      : null;
  const [weeklyTargetDays, setWeeklyTargetDays] = useState<number | null>(() =>
    normalizeSettingsWeeklyTarget(profile.weeklyTargetDays)
  );
  const [heightCm, setHeightCm] = useState<string>(
    profile.heightCm ? String(profile.heightCm) : ''
  );
  const [ageInput, setAgeInput] = useState<string>(profile.age ? String(profile.age) : '');
  const [processingUpload, setProcessingUpload] = useState(false);

  // 2. Notificaciones y recordatorios
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    profile.notificationsEnabled ?? true
  );
  const [socialNotificationsEnabled, setSocialNotificationsEnabled] = useState<boolean>(
    profile.socialNotificationsEnabled ?? true
  );
  const [reminderHour, setReminderHour] = useState<string>(profile.reminderHour || '18:00');
  const [inactivityDays, setInactivityDays] = useState<number>(
    profile.inactivityThresholdDays || 3
  );

  // Shared profile/notifications save feedback
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [notificationsFeedback, setNotificationsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // 3 & 4. Apariencia, idioma, unidades y privacidad
  const {
    lightModeSetting,
    effectiveLightMode,
    mascot3DEnabled,
    constrainedDevice,
    setLightMode,
    setMascot3DEnabled,
  } = useLightModeSettings();
  const [savingPrefKey, setSavingPrefKey] = useState<string | null>(null);
  const [prefsFeedback, setPrefsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [hiddenWordInput, setHiddenWordInput] = useState('');
  const [mutedTagInput, setMutedTagInput] = useState('');
  const [interestTopicInput, setInterestTopicInput] = useState('');

  // Nutrición según el entrenamiento del día (Fase N1)
  const [trainingNutritionEnabled, setTrainingNutritionEnabledState] = useState<boolean>(
    () => getTrainingNutritionEnabled(profile.uid)
  );
  const [trainingNutritionFeedback, setTrainingNutritionFeedback] = useState<string>('');

  // 5. Seguridad y contraseña (2FA / MFA)
  const hasPassword = userHasPasswordProvider();
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // 6. Aplicación, exportación y eliminación de cuenta
  const [exportBusy, setExportBusy] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePasswordInput, setDeletePasswordInput] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');
  const [pendingSensitiveAction, setPendingSensitiveAction] = useState<
    'password' | 'delete' | 'export_csv' | 'export_json' | null
  >(null);

  // Bottom Logout button state
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [reportProblemOpen, setReportProblemOpen] = useState(false);

  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setOpenSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setTrainingNutritionEnabledState(getTrainingNutritionEnabled(profile.uid));
    const onPrefChange = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; enabled?: boolean }>).detail;
      if (!detail || !detail.userId || detail.userId === profile.uid) {
        setTrainingNutritionEnabledState(
          typeof detail?.enabled === 'boolean'
            ? detail.enabled
            : getTrainingNutritionEnabled(profile.uid)
        );
      }
    };
    window.addEventListener(TRAINING_NUTRITION_PREF_EVENT, onPrefChange);
    return () => window.removeEventListener(TRAINING_NUTRITION_PREF_EVENT, onPrefChange);
  }, [profile.uid]);

  useEffect(() => {
    setDisplayName(profile.displayName || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setPhotoUrlInput(profile.photoUrl || '');
    setCoverUrlInput(profile.coverUrl || '');
    setGoal(profile.goal);
    setLevel(profile.level);
    setWeeklyTargetDays(normalizeSettingsWeeklyTarget(profile.weeklyTargetDays));
    setHeightCm(profile.heightCm ? String(profile.heightCm) : '');
    setAgeInput(profile.age ? String(profile.age) : '');
    setNotificationsEnabled(profile.notificationsEnabled ?? true);
    setSocialNotificationsEnabled(profile.socialNotificationsEnabled ?? true);
    setReminderHour(profile.reminderHour || '18:00');
    setInactivityDays(profile.inactivityThresholdDays || 3);
  }, [
    profile.displayName,
    profile.username,
    profile.bio,
    profile.photoUrl,
    profile.coverUrl,
    profile.goal,
    profile.level,
    profile.weeklyTargetDays,
    profile.heightCm,
    profile.age,
    profile.notificationsEnabled,
    profile.socialNotificationsEnabled,
    profile.reminderHour,
    profile.inactivityThresholdDays,
  ]);

  const toggleChevronSection = (id: HamburgerSettingsSectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedMimes.includes(file.type)) {
      setProfileFeedback({
        type: 'error',
        text: 'Formato no admitido. Usa únicamente imágenes PNG, JPG o WEBP.',
      });
      return;
    }
    setProcessingUpload(true);
    setProfileFeedback(null);
    try {
      const compressed = await compressImageFile(
        file,
        kind === 'cover'
          ? { maxWidth: 1400, maxHeight: 720, maxBytes: 280_000 }
          : { maxWidth: 800, maxHeight: 800, maxBytes: 220_000 }
      );
      if (kind === 'avatar') setPhotoUrlInput(compressed);
      else setCoverUrlInput(compressed);
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        text: formatSettingsError(err, 'No se pudo procesar la imagen seleccionada.'),
      });
    } finally {
      setProcessingUpload(false);
    }
  };

  const persistProfileAndNotifications = async (source: 'profile' | 'notifications') => {
    if (savingProfile || processingUpload) return;
    if (source === 'profile') setProfileFeedback(null);
    else setNotificationsFeedback(null);

    const parsedHeight = heightCm.trim() ? Number(heightCm) : undefined;
    if (
      parsedHeight !== undefined &&
      (!Number.isFinite(parsedHeight) ||
        parsedHeight < SCHEMA_BOUNDS.MIN_HEIGHT_CM ||
        parsedHeight > SCHEMA_BOUNDS.MAX_HEIGHT_CM)
    ) {
      setProfileFeedback({
        type: 'error',
        text: `La estatura debe estar entre ${SCHEMA_BOUNDS.MIN_HEIGHT_CM} y ${SCHEMA_BOUNDS.MAX_HEIGHT_CM} cm.`,
      });
      return;
    }

    const parsedAge = ageInput.trim() ? Number(ageInput) : undefined;
    if (
      parsedAge !== undefined &&
      (!Number.isFinite(parsedAge) ||
        parsedAge < SCHEMA_BOUNDS.MIN_AGE ||
        parsedAge > SCHEMA_BOUNDS.MAX_AGE)
    ) {
      setProfileFeedback({
        type: 'error',
        text: `La edad debe estar entre ${SCHEMA_BOUNDS.MIN_AGE} y ${SCHEMA_BOUNDS.MAX_AGE} años.`,
      });
      return;
    }

    if (weeklyTargetDays === null || weeklyTargetDays < 1 || weeklyTargetDays > 7) {
      setProfileFeedback({
        type: 'error',
        text: 'Selecciona tu meta semanal de días (entre 1 y 7) antes de guardar.',
      });
      return;
    }

    setSavingProfile(true);
    try {
      const cleanName = displayName.trim() || profile.displayName;
      const cleanUsername = normalizeUsername(username.trim() || cleanName, profile.uid);
      setUsername(cleanUsername);
      await onSaveProfile({
        displayName: cleanName,
        username: cleanUsername,
        bio: bio.trim(),
        photoUrl: photoUrlInput,
        coverUrl: coverUrlInput,
        goal,
        level,
        weeklyTargetDays: Math.min(7, Math.max(1, Math.round(weeklyTargetDays))),
        inactivityThresholdDays: Math.min(
          SCHEMA_BOUNDS.MAX_INACTIVITY_DAYS,
          Math.max(SCHEMA_BOUNDS.MIN_INACTIVITY_DAYS, Math.round(inactivityDays || 3))
        ),
        notificationsEnabled,
        socialNotificationsEnabled,
        reminderHour,
        heightCm: parsedHeight !== undefined ? Math.round(parsedHeight) : undefined,
        age: parsedAge !== undefined ? Math.round(parsedAge) : undefined,
      });

      if (source === 'profile') {
        setProfileFeedback({
          type: 'success',
          text: 'Perfil y datos deportivos guardados correctamente.',
        });
      } else {
        setNotificationsFeedback({
          type: 'success',
          text: 'Preferencias de notificaciones guardadas.',
        });
      }
    } catch (err) {
      const text = formatSettingsError(
        err,
        'No se pudieron guardar los cambios. Revisa tu conexión e inténtalo de nuevo.'
      );
      if (source === 'profile') setProfileFeedback({ type: 'error', text });
      else setNotificationsFeedback({ type: 'error', text });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePrefPatch = async (
    keyLabel: string,
    patch: Partial<UserAppPreferences>,
    successMsg = 'Preferencia guardada.'
  ) => {
    setSavingPrefKey(keyLabel);
    setPrefsFeedback(null);
    try {
      await onUpdateAppPrefs(patch);
      setPrefsFeedback({ type: 'success', text: successMsg });
    } catch (err) {
      setPrefsFeedback({
        type: 'error',
        text: formatSettingsError(err, 'No se pudo actualizar esta preferencia.'),
      });
    } finally {
      setSavingPrefKey(null);
    }
  };

  const executePasswordUpdate = async () => {
    setSavingPassword(true);
    setPasswordFeedback(null);
    try {
      const mode = await updateOrLinkUserPassword(currentPasswordInput, newPasswordInput);
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setPasswordFeedback({
        type: 'success',
        text:
          mode === 'updated'
            ? 'Contraseña actualizada correctamente.'
            : 'Contraseña creada y vinculada a tu cuenta.',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        text: formatSettingsError(err, 'No pudimos actualizar tu contraseña.'),
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordFeedback({
        type: 'error',
        text: 'Las contraseñas nuevas no coinciden.',
      });
      return;
    }
    if (mfaConfig.enabled && mfaConfig.requireOnSensitiveActions) {
      setPendingSensitiveAction('password');
      return;
    }
    await executePasswordUpdate();
  };

  const executeProgressExport = async (format: 'csv' | 'json') => {
    if (exportBusy) return;
    setExportBusy(true);
    setExportFeedback(null);
    try {
      const exported = await exportAccountProgressOnServer(format);
      triggerTextFileDownload(exported.content, exported.filename, exported.mimeType);
      setExportFeedback({
        type: 'success',
        text:
          format === 'csv'
            ? 'Respaldo CSV descargado correctamente.'
            : 'Respaldo JSON descargado correctamente.',
      });
    } catch (err) {
      if (isMfaRequiredError(err)) {
        setPendingSensitiveAction(format === 'csv' ? 'export_csv' : 'export_json');
      } else {
        setExportFeedback({
          type: 'error',
          text: formatSettingsError(err, 'No se pudo exportar tu respaldo en este momento.'),
        });
      }
    } finally {
      setExportBusy(false);
    }
  };

  const executeDeleteAccount = async () => {
    setDeletingAccount(true);
    setDeleteErr('');
    try {
      await reauthenticateCurrentUser(deletePasswordInput || undefined);
      await deleteAccountOnServer();
      await Promise.resolve(onLogout());
    } catch (err) {
      if (isMfaRequiredError(err)) {
        setPendingSensitiveAction('delete');
        setDeletingAccount(false);
        return;
      }
      setDeleteErr(
        formatSettingsError(
          err,
          'No pudimos eliminar la cuenta. Verifica tu contraseña o vuelve a iniciar sesión.'
        )
      );
      setDeletingAccount(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR') {
      setDeleteErr('Escribe exactamente ELIMINAR para confirmar.');
      return;
    }
    if (mfaConfig.enabled && mfaConfig.requireOnSensitiveActions) {
      setPendingSensitiveAction('delete');
      return;
    }
    await executeDeleteAccount();
  };

  const handleLogoutClick = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError('');
    try {
      await Promise.resolve(onLogout());
    } catch (err) {
      setLogoutError(
        formatSettingsError(
          err,
          'No se pudo cerrar la sesión. Verifica tu conexión e inténtalo de nuevo.'
        )
      );
      setLoggingOut(false);
    }
  };

  const hasStaffOrOwnerPanel =
    isAdmin ||
    userEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
    profile.role === 'admin' ||
    profile.role === 'coach' ||
    profile.role === 'staff';

  return (
    <motion.div
      data-testid="hamburger-settings-view"
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0.08 : 0.22 }}
      className="max-w-3xl mx-auto space-y-4 pb-6"
    >
      {/* Top Header */}
      <ScreenHeader
        testId="settings-screen-header"
        compact
        leading={
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver"
            className="min-h-[48px] min-w-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-[#F04E23]/50 flex items-center justify-center shrink-0 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        }
        eyebrow={<span className="text-[#F04E23]">Menú principal · Alba Fitness</span>}
        title="Ajustes y perfil"
        action={
          <button
            type="button"
            onClick={onOpenFullProfile}
            className="min-h-[48px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23]/50 transition-colors whitespace-nowrap shrink-0"
          >
            Ver mi perfil
          </button>
        }
      />

      {/* Athlete Summary Strip */}
      <Card
        as="div"
        padding="md"
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <SocialAvatar
            src={photoUrlInput || profile.photoUrl}
            name={displayName || profile.displayName}
            sizeClass="w-14 h-14 shrink-0"
          />
          <div className="min-w-0">
            <p className={`font-display text-base sm:text-lg font-extrabold ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-1.5 truncate`}>
              <span className="truncate">{displayName || profile.displayName}</span>
              <VerifiedBadge verified={isCurrentVerified} isCoach={isAdmin} />
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
              @{username || profile.username || 'atleta'} · {userEmail}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenMembership('pro')}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017] transition-colors whitespace-nowrap shrink-0"
          >
            <Crown className="w-4 h-4 shrink-0" />
            Membresía
          </button>
          <button
            type="button"
            onClick={() => setOpenSection('security')}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[#F04E23]/50 transition-colors whitespace-nowrap shrink-0"
          >
            <Shield className="w-4 h-4 text-[#F04E23] shrink-0" />
            2FA y seguridad
          </button>
        </div>
      </Card>

      {/* Chevron Sections List */}
      <div className="space-y-3" aria-label="Secciones de configuración del menú">
        {/* 1. Perfil y datos deportivos */}
        <CollapsibleSection
          testId="chevron-tab-profile"
          title="Perfil y datos deportivos"
          description="Avatar, portada, nombre, @usuario, biografía, estatura, edad, objetivo, nivel y meta semanal"
          icon={<UserPen className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'profile'}
          onToggle={() => toggleChevronSection('profile')}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void persistProfileAndNotifications('profile');
            }}
            className="space-y-5"
          >
            {/* Avatar upload & presets */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SocialAvatar
                    src={photoUrlInput}
                    name={displayName || 'Atleta'}
                    sizeClass="w-14 h-14 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                      Foto de perfil o avatar
                    </p>
                    <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                      Sube una foto (PNG, JPG, WEBP) o elige un avatar atlético.
                    </p>
                  </div>
                </div>
                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUploadImage(e, 'avatar')}
                  className="sr-only"
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={processingUpload}
                  leftIcon={<Camera className="w-4 h-4" />}
                  onClick={() => avatarFileInputRef.current?.click()}
                >
                  {processingUpload ? 'Procesando...' : 'Subir foto'}
                </Button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {PRESET_AVATARS.map((av) => {
                  const selected = photoUrlInput === av.token;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setPhotoUrlInput(av.token)}
                      className={`min-h-[44px] p-2 rounded-[var(--alba-radius-md)] border text-center transition-all ${
                        selected
                          ? 'border-[#F04E23] bg-[#F04E23]/10'
                          : 'border-[var(--alba-hairline)] hover:border-[var(--alba-hairline-strong)]'
                      }`}
                    >
                      <img
                        decoding="async"
                        loading="lazy"
                        src={av.src}
                        alt={av.label}
                        className="w-10 h-10 mx-auto rounded-full object-cover"
                      />
                      <span
                        className={`mt-1 block text-xs font-medium truncate ${ALBA_CLASSES.textPrimary}`}
                      >
                        {av.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cover upload & presets */}
            <div className="space-y-3 pt-4 border-t border-[var(--alba-hairline)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                    Foto de portada
                  </p>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                    Personaliza la cabecera de tu perfil en Alba Social.
                  </p>
                </div>
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleUploadImage(e, 'cover')}
                  className="sr-only"
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={processingUpload}
                  leftIcon={<Camera className="w-4 h-4" />}
                  onClick={() => coverFileInputRef.current?.click()}
                >
                  Subir portada
                </Button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {PRESET_COVERS.map((cv) => {
                  const selected = coverUrlInput === cv.token;
                  return (
                    <button
                      key={cv.id}
                      type="button"
                      onClick={() => setCoverUrlInput(cv.token)}
                      className={`min-h-[44px] rounded-[var(--alba-radius-sm)] overflow-hidden border-2 transition-all ${
                        selected
                          ? 'border-[#F04E23]'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img
                        decoding="async"
                        loading="lazy"
                        src={cv.src}
                        alt={cv.label}
                        className="w-full h-12 object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Name, @username, Bio */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4 border-t border-[var(--alba-hairline)]">
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  Nombre visible
                </span>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_BOUNDS.MAX_DISPLAY_NAME}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  data-testid="hub-profile-name-input"
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  Nombre de usuario (@)
                </span>
                <input
                  type="text"
                  required
                  minLength={SCHEMA_BOUNDS.MIN_USERNAME}
                  maxLength={SCHEMA_BOUNDS.MAX_USERNAME}
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))
                  }
                  placeholder="tu_usuario"
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm font-mono-num text-[var(--alba-ink)]"
                />
              </label>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-[var(--alba-muted)]">
                Biografía deportiva
              </span>
              <textarea
                rows={3}
                maxLength={SCHEMA_BOUNDS.MAX_BIO}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Cuéntale a otros atletas qué entrenas y cuáles son tus metas..."
                className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--alba-ink)]"
              />
            </label>

            {/* Height, Age, Goal, Level */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  Estatura (cm)
                </span>
                <input
                  type="number"
                  min={SCHEMA_BOUNDS.MIN_HEIGHT_CM}
                  max={SCHEMA_BOUNDS.MAX_HEIGHT_CM}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="175"
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 font-mono-num text-sm text-[var(--alba-ink)]"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">Edad</span>
                <input
                  type="number"
                  min={SCHEMA_BOUNDS.MIN_AGE}
                  max={SCHEMA_BOUNDS.MAX_AGE}
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value)}
                  placeholder="26"
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 font-mono-num text-sm text-[var(--alba-ink)]"
                />
              </label>

              <label className="space-y-1.5 block col-span-2 sm:col-span-1">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">Objetivo</span>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as FitnessGoal)}
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs text-[var(--alba-ink)]"
                >
                  {(Object.keys(GOAL_LABELS) as FitnessGoal[]).map((g) => (
                    <option key={g} value={g}>
                      {GOAL_LABELS[g]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block col-span-2 sm:col-span-1">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">Nivel</span>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as FitnessLevel)}
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs text-[var(--alba-ink)]"
                >
                  {(Object.keys(LEVEL_LABELS) as FitnessLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {LEVEL_LABELS[lvl]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Weekly Target Days */}
            <div>
              <span className="block text-xs font-semibold text-[var(--alba-muted)] mb-2">
                Meta semanal (días entrenando)
                {weeklyTargetDays === null ? ' · Sin configurar' : ''}
              </span>
              <div className="grid grid-cols-7 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setWeeklyTargetDays(d)}
                    className={`min-h-[46px] rounded-xl font-mono-num text-sm font-bold border transition-colors ${
                      weeklyTargetDays === d
                        ? 'bg-[#F04E23] text-white border-[#F04E23]'
                        : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] border-[var(--alba-hairline)] hover:border-[var(--alba-hairline-strong)]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {profileFeedback && (
              <div
                role={profileFeedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                  profileFeedback.type === 'success'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                    : 'bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/25'
                }`}
              >
                {profileFeedback.type === 'success' && <Check className="w-4 h-4 shrink-0" />}
                <span>{profileFeedback.text}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end pt-1">
              <button
                type="submit"
                disabled={savingProfile || processingUpload}
                data-testid="hub-save-profile-btn"
                className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-[#F04E23] text-white text-sm font-bold hover:bg-[#D94017] disabled:opacity-50 transition-colors"
              >
                {savingProfile ? 'Guardando cambios...' : 'Guardar perfil y datos deportivos'}
              </button>
            </div>
          </form>
        </CollapsibleSection>

        {/* 1.5 Nutrición según entrenamiento */}
        <CollapsibleSection
          testId="chevron-tab-nutrition"
          title="Nutrición según entrenamiento"
          description="Ajuste automático de carbohidratos en días de fuerza, cardio, doble sesión o descanso"
          icon={<Utensils className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'nutrition'}
          onToggle={() => toggleChevronSection('nutrition')}
        >
          <div className="space-y-4">
            <div className="py-1 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className={`text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  Ajustar carbohidratos según el entrenamiento del día
                </p>
                <p className={`text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                  Mantiene tu proteína constante y ajusta carbohidratos (entre -15% y +20%) según tus rutinas programadas y sesiones completadas hoy, respetando siempre un mínimo calórico seguro.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={trainingNutritionEnabled}
                aria-label="Ajustar carbohidratos según el entrenamiento del día"
                data-testid="hub-toggle-training-nutrition"
                onClick={() => {
                  const next = !trainingNutritionEnabled;
                  setTrainingNutritionEnabled(profile.uid, next);
                  setTrainingNutritionEnabledState(next);
                  setTrainingNutritionFeedback(
                    next
                      ? 'Nutrición adaptada al entrenamiento activada.'
                      : 'Ajuste diario desactivado. Verás tus metas base sin variación por sesión.'
                  );
                }}
                className="min-h-[48px] min-w-[56px] flex items-center justify-end shrink-0"
              >
                <span
                  className={`relative inline-flex items-center w-12 h-7 rounded-full ${
                    trainingNutritionEnabled ? 'bg-[#F04E23]' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transform ${
                      reducedMotion ? '' : 'transition-transform duration-200'
                    } ${trainingNutritionEnabled ? 'translate-x-6' : 'translate-x-1'}`}
                  />
                </span>
              </button>
            </div>

            {trainingNutritionFeedback && (
              <p
                role="status"
                className="rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 flex items-center gap-2"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{trainingNutritionFeedback}</span>
              </p>
            )}

            <p
              data-testid="settings-training-nutrition-disclaimer"
              className={`rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3.5 py-3 text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}
            >
              {TRAINING_NUTRITION_DISCLAIMER}
            </p>
          </div>
        </CollapsibleSection>

        {/* 2. Notificaciones y recordatorios */}
        <CollapsibleSection
          testId="chevron-tab-notifications"
          title="Notificaciones y recordatorios"
          description="Horario de entrenamiento, alertas sociales y avisos por inactividad"
          icon={<Bell className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'notifications'}
          onToggle={() => toggleChevronSection('notifications')}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void persistProfileAndNotifications('notifications');
            }}
            className="space-y-4"
          >
            <div className="divide-y divide-[var(--alba-hairline)]">
              <label className="py-3 flex items-center justify-between gap-3 cursor-pointer min-h-[48px]">
                <span className={`text-sm font-medium ${ALBA_CLASSES.textPrimary}`}>
                  Recordatorios de entrenamiento y racha gym
                </span>
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[#F04E23] shrink-0"
                />
              </label>

              <label className="py-3 flex items-center justify-between gap-3 cursor-pointer min-h-[48px]">
                <span className={`text-sm font-medium ${ALBA_CLASSES.textPrimary}`}>
                  Alertas sociales (mensajes, seguidores y rachas de chat)
                </span>
                <input
                  type="checkbox"
                  checked={socialNotificationsEnabled}
                  onChange={(e) => setSocialNotificationsEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[#F04E23] shrink-0"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  Hora del recordatorio
                </span>
                <input
                  type="time"
                  value={reminderHour}
                  onChange={(e) => setReminderHour(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num text-[var(--alba-ink)]"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  Aviso por inactividad (días)
                </span>
                <input
                  type="number"
                  min={SCHEMA_BOUNDS.MIN_INACTIVITY_DAYS}
                  max={SCHEMA_BOUNDS.MAX_INACTIVITY_DAYS}
                  value={inactivityDays}
                  onChange={(e) => setInactivityDays(Number(e.target.value) || 3)}
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num text-[var(--alba-ink)]"
                />
              </label>
            </div>

            {notificationsFeedback && (
              <div
                role={notificationsFeedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                  notificationsFeedback.type === 'success'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                    : 'bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/25'
                }`}
              >
                {notificationsFeedback.type === 'success' && (
                  <Check className="w-4 h-4 shrink-0" />
                )}
                <span>{notificationsFeedback.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? 'Guardando...' : 'Guardar notificaciones'}
              </Button>
              {onOpenNotifications && (
                <Button type="button" variant="secondary" onClick={onOpenNotifications}>
                  Abrir historial de alertas
                </Button>
              )}
            </div>
          </form>
        </CollapsibleSection>

        {/* 3. Apariencia, idioma y unidades */}
        <CollapsibleSection
          testId="chevron-tab-appearance"
          title="Apariencia, idioma y unidades"
          description="Tema claro/oscuro, Modo ligero, Mascota 3D, idioma, kg/lb, cm/in y animaciones"
          icon={<Monitor className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'appearance'}
          onToggle={() => toggleChevronSection('appearance')}
        >
          <div className="space-y-5">
            {prefsFeedback && (
              <div
                role={prefsFeedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                  prefsFeedback.type === 'success'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
                    : 'bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/25'
                }`}
              >
                {prefsFeedback.type === 'success' && <Check className="w-4 h-4 shrink-0" />}
                <span>{prefsFeedback.text}</span>
              </div>
            )}

            {/* Theme */}
            <div className="space-y-2.5">
              <div>
                <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>Tema visual</p>
                <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                  {themePreference === 'auto'
                    ? `Automático (${isDark ? 'oscuro' : 'claro'})`
                    : themePreference === 'dark'
                    ? 'Modo oscuro manual'
                    : 'Modo claro manual'}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['auto', 'Auto', Monitor],
                    ['light', 'Claro', Sun],
                    ['dark', 'Oscuro', Moon],
                  ] as const
                ).map(([prefKey, prefLabel, Icon]) => {
                  const active = themePreference === prefKey;
                  return (
                    <button
                      key={prefKey}
                      type="button"
                      onClick={() => onChangeThemePreference(prefKey)}
                      className={`min-h-[46px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-[#0A0C0F] dark:bg-white text-white dark:text-[#0A0C0F] border-transparent'
                          : 'border-[var(--alba-hairline-strong)] text-[var(--alba-muted)] hover:text-[var(--alba-ink)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {prefLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modo ligero + Mascota 3D */}
            <div className="space-y-4 pt-4 border-t border-[var(--alba-hairline)]">
              <div className="space-y-2.5">
                <div>
                  <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>Modo ligero</p>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                    {lightModeSetting === 'auto'
                      ? `Automático (${effectiveLightMode ? 'activo en este dispositivo' : 'desactivado'})`
                      : lightModeSetting === 'on'
                      ? 'Activado: sin avatar 3D, sin desenfoque de fondo, sombras simples, sin confeti ni partículas y listas de 12 elementos.'
                      : 'Desactivado: efectos visuales completos y listas de 24 elementos.'}
                  </p>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Modo ligero"
                  className="grid grid-cols-3 gap-2"
                >
                  {(
                    [
                      ['auto', 'Automático'],
                      ['on', 'Activado'],
                      ['off', 'Desactivado'],
                    ] as ReadonlyArray<readonly [LightModeSetting, string]>
                  ).map(([modeKey, modeLabel]) => {
                    const active = lightModeSetting === modeKey;
                    return (
                      <button
                        key={modeKey}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        data-testid={`light-mode-${modeKey}`}
                        onClick={() => setLightMode(modeKey)}
                        className={`min-h-[46px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center transition-colors ${
                          active
                            ? 'bg-[#0A0C0F] dark:bg-white text-white dark:text-[#0A0C0F] border-transparent'
                            : 'border-[var(--alba-hairline-strong)] text-[var(--alba-muted)] hover:text-[var(--alba-ink)]'
                        }`}
                      >
                        {modeLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--alba-hairline)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--alba-ink)]">Mascota 3D</p>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                    {constrainedDevice && !mascot3DEnabled
                      ? 'Desactivada automáticamente en este dispositivo; actívala aquí si deseas ver el avatar 3D.'
                      : mascot3DEnabled
                      ? 'Avatar 3D activo en entrenamiento y nutrición.'
                      : 'Avatar 3D desactivado; se muestra ilustración estática ligera.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mascot3DEnabled}
                  aria-label="Mascota 3D"
                  data-testid="mascot-3d-toggle"
                  onClick={() => setMascot3DEnabled(!mascot3DEnabled)}
                  className={`relative shrink-0 min-h-[44px] min-w-[54px] flex items-center justify-center rounded-xl transition-colors`}
                >
                  <span
                    className={`w-12 h-7 rounded-full transition-colors flex items-center px-1 ${
                      mascot3DEnabled
                        ? 'bg-[#F04E23] justify-end'
                        : 'bg-black/15 dark:bg-white/20 justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
              </div>
            </div>

            {/* Language */}
            <div className="space-y-2 pt-4 border-t border-[var(--alba-hairline)]">
              <p
                className={`text-xs font-bold ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-1.5`}
              >
                <Globe className="w-4 h-4 text-[#F04E23]" />
                <span>{tAlba(userAppPrefs.language, 'settings.language')}</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                {APP_LANGUAGES.map((langOpt) => (
                  <button
                    key={langOpt.code}
                    type="button"
                    disabled={savingPrefKey === 'language'}
                    onClick={() =>
                      void handleUpdatePrefPatch(
                        'language',
                        { language: langOpt.code as AppLanguageCode },
                        tAlba(langOpt.code, 'settings.saved')
                      )
                    }
                    className={`min-h-[46px] px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      userAppPrefs.language === langOpt.code
                        ? 'bg-[#F04E23] text-white border-[#F04E23]'
                        : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline)] text-[var(--alba-ink)]'
                    }`}
                  >
                    {langOpt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Units */}
            <div className="space-y-2.5 pt-4 border-t border-[var(--alba-hairline)]">
              <p
                className={`text-xs font-bold ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-1.5`}
              >
                <Ruler className="w-4 h-4 text-[#F04E23]" />
                <span>{tAlba(userAppPrefs.language, 'settings.units')}</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
                    {tAlba(userAppPrefs.language, 'settings.weightUnit')}
                  </p>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]">
                    {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        disabled={savingPrefKey === 'weightUnit'}
                        onClick={() => void handleUpdatePrefPatch('weightUnit', { weightUnit: u })}
                        className={`min-h-[44px] rounded-lg text-xs font-bold uppercase ${
                          userAppPrefs.weightUnit === u
                            ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                            : ALBA_CLASSES.textMuted
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
                    {tAlba(userAppPrefs.language, 'settings.lengthUnit')}
                  </p>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]">
                    {(['cm', 'in'] as LengthUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        disabled={savingPrefKey === 'lengthUnit'}
                        onClick={() => void handleUpdatePrefPatch('lengthUnit', { lengthUnit: u })}
                        className={`min-h-[44px] rounded-lg text-xs font-bold uppercase ${
                          userAppPrefs.lengthUnit === u
                            ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                            : ALBA_CLASSES.textMuted
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Motion & Visual Accessibility */}
            <div className="space-y-1 pt-4 border-t border-[var(--alba-hairline)]">
              <p
                className={`text-xs font-bold ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-1.5 mb-2`}
              >
                <Accessibility className="w-4 h-4 text-[#F04E23]" />
                <span>Accesibilidad y preferencia de animaciones</span>
              </p>
              <div className="divide-y divide-[var(--alba-hairline)]">
                {(
                  [
                    [
                      'reducedMotion',
                      'Reducir movimiento y animaciones',
                      'Desactiva desplazamientos elásticos y transiciones intensas.',
                    ],
                    [
                      'highContrast',
                      'Alto contraste',
                      'Refuerza bordes y legibilidad de botones y texto.',
                    ],
                    [
                      'largeText',
                      'Texto ampliado',
                      'Escala la tipografía para lectura más cómoda.',
                    ],
                  ] as const
                ).map(([prefKey, title, desc]) => {
                  const checked = Boolean(userAppPrefs[prefKey]);
                  return (
                    <div key={prefKey} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--alba-ink)]">{title}</p>
                        <p className="text-xs text-[var(--alba-muted)]">{desc}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        data-testid={`hub-toggle-${prefKey}`}
                        disabled={savingPrefKey === prefKey}
                        onClick={() =>
                          void handleUpdatePrefPatch(prefKey, {
                            [prefKey]: !checked,
                          } as Partial<UserAppPreferences>)
                        }
                        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                          checked ? 'bg-[#F04E23]' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                            checked ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </CollapsibleSection>

        {/* 4. Privacidad y Alba Social */}
        <CollapsibleSection
          testId="chevron-tab-privacy"
          title="Privacidad y Alba Social"
          description="Cuenta privada, mensajes directos, filtros de palabras y mejores amigos"
          icon={<EyeOff className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'privacy'}
          onToggle={() => toggleChevronSection('privacy')}
        >
          <div className="space-y-4">
            <div className="divide-y divide-[var(--alba-hairline)]">
              {(
                [
                  [
                    'isPrivateAccount',
                    'Cuenta privada en Alba Social',
                    'Limita la visibilidad de tu perfil a seguidores aprobados.',
                  ],
                  [
                    'hideLikeAndViewCounts',
                    'Ocultar conteos de reacciones y vistas',
                    'Enfócate en el entrenamiento sin distracciones numéricas en el muro.',
                  ],
                  [
                    'hideActivityStatus',
                    'Ocultar estado de escritura y actividad',
                    'Desactiva el envío del indicador de escritura en chats.',
                  ],
                  [
                    'teenSafeMode',
                    tAlba(userAppPrefs.language, 'settings.teenSafe'),
                    'Aplica filtros reforzados en el feed social.',
                  ],
                ] as const
              ).map(([prefKey, title, desc]) => {
                const checked = Boolean(userAppPrefs[prefKey]);
                return (
                  <div key={prefKey} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--alba-ink)]">{title}</p>
                      <p className="text-xs text-[var(--alba-muted)]">{desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      data-testid={`hub-toggle-${prefKey}`}
                      disabled={savingPrefKey === prefKey}
                      onClick={() =>
                        void handleUpdatePrefPatch(prefKey, {
                          [prefKey]: !checked,
                        } as Partial<UserAppPreferences>)
                      }
                      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                        checked ? 'bg-[#F04E23]' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                          checked ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  {tAlba(userAppPrefs.language, 'settings.dmAccess')}
                </span>
                <select
                  value={userAppPrefs.allowDirectMessagesFrom}
                  onChange={(e) =>
                    void handleUpdatePrefPatch('allowDirectMessagesFrom', {
                      allowDirectMessagesFrom: e.target.value as SocialVisibilitySetting,
                    })
                  }
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
                >
                  <option value="everyone">
                    {tAlba(userAppPrefs.language, 'settings.everyone')}
                  </option>
                  <option value="following">
                    {tAlba(userAppPrefs.language, 'settings.following')}
                  </option>
                  <option value="none">{tAlba(userAppPrefs.language, 'settings.none')}</option>
                </select>
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  {tAlba(userAppPrefs.language, 'settings.storyAccess')}
                </span>
                <select
                  value={userAppPrefs.allowStoryRepliesFrom}
                  onChange={(e) =>
                    void handleUpdatePrefPatch('allowStoryRepliesFrom', {
                      allowStoryRepliesFrom: e.target.value as SocialVisibilitySetting,
                    })
                  }
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
                >
                  <option value="everyone">
                    {tAlba(userAppPrefs.language, 'settings.everyone')}
                  </option>
                  <option value="following">
                    {tAlba(userAppPrefs.language, 'settings.following')}
                  </option>
                  <option value="none">{tAlba(userAppPrefs.language, 'settings.none')}</option>
                </select>
              </label>
            </div>

            <div className="rounded-xl bg-[var(--alba-surface-subtle)] px-4 py-3.5 flex items-center justify-between gap-3">
              <div
                className={`inline-flex items-center gap-2 text-xs font-semibold ${ALBA_CLASSES.textPrimary}`}
              >
                <Bookmark className="w-4 h-4 text-[#F04E23]" />
                <span>{tAlba(userAppPrefs.language, 'settings.savedPosts')}</span>
              </div>
              <span className="font-mono-num text-sm font-bold text-[#F04E23]">
                {userAppPrefs.savedPostIds.length}
              </span>
            </div>

            {/* Filters, Topics & Best Friends */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[var(--alba-hairline)]">
              <div className="space-y-2">
                <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                  {tAlba(userAppPrefs.language, 'settings.hiddenWords')}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    value={hiddenWordInput}
                    onChange={(e) => setHiddenWordInput(e.target.value)}
                    placeholder="Palabra a ocultar..."
                    className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
                  />
                  <Button
                    type="button"
                    variant="dark"
                    onClick={() => {
                      const word = hiddenWordInput.trim().toLowerCase();
                      if (word.length < 2) return;
                      const next = Array.from(new Set([...userAppPrefs.hiddenWords, word])).slice(
                        0,
                        40
                      );
                      void handleUpdatePrefPatch('hiddenWords', { hiddenWords: next });
                      setHiddenWordInput('');
                    }}
                  >
                    Añadir
                  </Button>
                </div>
                {userAppPrefs.hiddenWords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {userAppPrefs.hiddenWords.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() =>
                          void handleUpdatePrefPatch('hiddenWords', {
                            hiddenWords: userAppPrefs.hiddenWords.filter((x) => x !== w),
                          })
                        }
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[var(--alba-surface-subtle)] text-xs font-medium inline-flex items-center gap-1.5 hover:text-red-500"
                      >
                        <span>{w}</span>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                  {tAlba(userAppPrefs.language, 'settings.mutedTags')}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    value={mutedTagInput}
                    onChange={(e) => setMutedTagInput(e.target.value)}
                    placeholder="#hashtag..."
                    className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
                  />
                  <Button
                    type="button"
                    variant="dark"
                    onClick={() => {
                      const rawTag = mutedTagInput.trim().toLowerCase().replace(/^#+/, '');
                      if (rawTag.length < 2) return;
                      const tag = `#${rawTag}`;
                      const next = Array.from(new Set([...userAppPrefs.mutedTags, tag])).slice(
                        0,
                        40
                      );
                      void handleUpdatePrefPatch('mutedTags', { mutedTags: next });
                      setMutedTagInput('');
                    }}
                  >
                    Silenciar
                  </Button>
                </div>
                {userAppPrefs.mutedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {userAppPrefs.mutedTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          void handleUpdatePrefPatch('mutedTags', {
                            mutedTags: userAppPrefs.mutedTags.filter((x) => x !== tag),
                          })
                        }
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[var(--alba-surface-subtle)] text-xs font-medium inline-flex items-center gap-1.5 hover:text-red-500"
                      >
                        <span>{tag}</span>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                  {tAlba(userAppPrefs.language, 'settings.interestTopics')}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    value={interestTopicInput}
                    onChange={(e) => setInterestTopicInput(e.target.value)}
                    placeholder="Ej. Hipertrofia, Fuerza..."
                    className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      const topic = interestTopicInput.trim().slice(0, 32);
                      if (topic.length < 2) return;
                      const next = Array.from(
                        new Set([topic, ...userAppPrefs.interestTopics])
                      ).slice(0, 20);
                      void handleUpdatePrefPatch('interestTopics', { interestTopics: next });
                      setInterestTopicInput('');
                    }}
                  >
                    Guardar
                  </Button>
                </div>
                {userAppPrefs.interestTopics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {userAppPrefs.interestTopics.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() =>
                          void handleUpdatePrefPatch('interestTopics', {
                            interestTopics: userAppPrefs.interestTopics.filter((x) => x !== topic),
                          })
                        }
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#F04E23]/10 text-[#F04E23] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <span>{topic}</span>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                  {tAlba(userAppPrefs.language, 'settings.bestFriends')} (
                  {userAppPrefs.bestFriendIds.length})
                </p>
                {allPublicProfiles.filter((p) => p.uid !== profile.uid).length === 0 ? (
                  <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                    Cuando sigas a otros atletas podrás añadirlos a tu lista de Mejores amigos.
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                    {allPublicProfiles
                      .filter((p) => p.uid !== profile.uid)
                      .slice(0, 30)
                      .map((athlete) => {
                        const isBest = userAppPrefs.bestFriendIds.includes(athlete.uid);
                        return (
                          <button
                            key={athlete.uid}
                            type="button"
                            onClick={() => {
                              const next = isBest
                                ? userAppPrefs.bestFriendIds.filter((id) => id !== athlete.uid)
                                : Array.from(
                                    new Set([...userAppPrefs.bestFriendIds, athlete.uid])
                                  ).slice(0, 50);
                              void handleUpdatePrefPatch('bestFriendIds', { bestFriendIds: next });
                            }}
                            className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                              isBest
                                ? 'border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)]'
                            }`}
                          >
                            <span className="truncate font-semibold">
                              {athlete.displayName} (@{athlete.username})
                            </span>
                            <span className="text-xs font-bold shrink-0">
                              {isBest ? '★ Amigo íntimo' : '+ Añadir'}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CollapsibleSection>

        {/* 5. Seguridad y contraseña (2FA / MFA) */}
        <CollapsibleSection
          testId="chevron-tab-security"
          title="Seguridad y contraseña (2FA / MFA)"
          description="Contraseña de acceso, verificación en dos pasos, biometría y códigos de recuperación"
          icon={<KeyRound className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'security'}
          onToggle={() => toggleChevronSection('security')}
        >
          <div className="space-y-5">
            <div className="space-y-1">
              <h3 className={`font-display text-base font-bold ${ALBA_CLASSES.textPrimary}`}>
                {hasPassword ? 'Cambiar contraseña' : 'Crear contraseña de acceso'}
              </h3>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                {hasPassword
                  ? 'Actualiza tu clave personal en cualquier momento.'
                  : 'Tu cuenta usa Gmail; opcionalmente puedes añadir una contraseña para entrar también con correo y clave.'}
              </p>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-3 max-w-md">
              {hasPassword && (
                <input
                  type="password"
                  required
                  value={currentPasswordInput}
                  onChange={(e) => setCurrentPasswordInput(e.target.value)}
                  placeholder="Contraseña actual"
                  className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
                />
              )}
              <input
                type="password"
                required
                minLength={6}
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                placeholder="Nueva contraseña (mín. 6 caracteres)"
                className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
              />
              <input
                type="password"
                required
                minLength={6}
                value={confirmPasswordInput}
                onChange={(e) => setConfirmPasswordInput(e.target.value)}
                placeholder="Confirmar nueva contraseña"
                className="w-full min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
              />
              <Button type="submit" variant="dark" fullWidth disabled={savingPassword}>
                {savingPassword
                  ? 'Actualizando...'
                  : hasPassword
                  ? 'Actualizar contraseña'
                  : 'Crear contraseña'}
              </Button>
              {passwordFeedback && (
                <p
                  role={passwordFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${
                    passwordFeedback.type === 'success'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-500'
                  }`}
                >
                  {passwordFeedback.text}
                </p>
              )}
            </form>

            <div className="pt-4 border-t border-[var(--alba-hairline)]">
              <Suspense fallback={<SectionSkeleton variant="card" label="Cargando módulo 2FA" />}>
                <SecurityMfaSettingsSection
                  uid={profile.uid}
                  userEmail={userEmail}
                  displayName={profile.displayName}
                  signInTime={signInTime}
                  mfaConfig={mfaConfig}
                />
              </Suspense>
            </div>
          </div>
        </CollapsibleSection>

        {/* 6. Integraciones, wearables y formatos de datos */}
        <CollapsibleSection
          testId="chevron-tab-integrations"
          title="Integraciones y dispositivos"
          description="Relojes inteligentes, HealthKit / Health Connect, importación CSV y lectura nutricional"
          icon={<Watch className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'integrations'}
          onToggle={() => toggleChevronSection('integrations')}
        >
          <Suspense fallback={<SectionSkeleton variant="card" label="Cargando integraciones" />}>
            <FutureIntegrationsReadinessCard nutritionLogs={nutritionLogs} />
          </Suspense>
        </CollapsibleSection>

        {/* 7. Aplicación, cuenta y paneles administrativos */}
        <CollapsibleSection
          testId="chevron-tab-account"
          title="Aplicación, cuenta y paneles administrativos"
          description={
            hasStaffOrOwnerPanel
              ? 'Instalar app (PWA), membresía, respaldo, gestión de cuenta y paneles de administración'
              : 'Instalar app (PWA), membresía, respaldo de progreso y gestión de cuenta'
          }
          icon={<Settings className="w-5 h-5 text-[#F04E23]" />}
          open={openSection === 'account'}
          onToggle={() => toggleChevronSection('account')}
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="secondary"
                leftIcon={<QrCode className="w-4 h-4 text-[#F04E23]" />}
                onClick={() => onOpenMembership('qr')}
              >
                Activar QR Elite
              </Button>
              <Button
                type="button"
                variant="secondary"
                leftIcon={<Crown className="w-4 h-4 text-[#F04E23]" />}
                onClick={() => onOpenMembership('pro')}
              >
                Gestionar membresía Pro
              </Button>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-[var(--alba-hairline)]">
              <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                Respaldo de datos de entrenamiento
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={exportBusy}
                  leftIcon={<Download className="w-4 h-4" />}
                  onClick={() => void executeProgressExport('csv')}
                >
                  {exportBusy ? 'Exportando...' : 'Exportar CSV'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={exportBusy}
                  leftIcon={<Download className="w-4 h-4" />}
                  onClick={() => void executeProgressExport('json')}
                >
                  Exportar JSON
                </Button>
              </div>
              {exportFeedback && (
                <p
                  role={exportFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${
                    exportFeedback.type === 'success'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-500'
                  }`}
                >
                  {exportFeedback.text}
                </p>
              )}
            </div>

            <div className="space-y-3 pt-4 border-t border-[var(--alba-hairline)] max-w-md">
              <PWAInstallButton alwaysShowGuide />
              <Button
                type="button"
                variant="danger"
                fullWidth
                leftIcon={<Trash2 className="w-4 h-4" />}
                onClick={() => {
                  setDeleteDialogOpen(true);
                  setDeleteErr('');
                  setDeleteConfirmText('');
                  setDeletePasswordInput('');
                }}
              >
                Eliminar mi cuenta permanentemente
              </Button>
            </div>

            {monetizationSettings && (
              <div className="pt-4 border-t border-[var(--alba-hairline)]">
                <Suspense fallback={<SectionSkeleton count={2} />}>
                  <OwnerStaffManagementSection
                    userEmail={userEmail}
                    currentUid={profile.uid}
                    userRole={profile.role}
                    monetizationSettings={monetizationSettings}
                    mfaConfig={mfaConfig}
                    onOpenSecurity={() => setOpenSection('security')}
                  />
                </Suspense>
              </div>
            )}
          </div>
        </CollapsibleSection>
      </div>

      {/* Support & Problem Report Card (with admin-only diagnostics shortcut) */}
      <Card
        as="section"
        padding="md"
        aria-label="Soporte y reporte de problemas"
        className="bg-[var(--alba-surface)] space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
              Soporte técnico
            </p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              ¿Notaste un fallo o lentitud? Envía un paquete técnico sin datos personales con tu consentimiento.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="open-report-problem-btn"
              onClick={() => setReportProblemOpen(true)}
              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] hover:border-[#F04E23]/50 text-xs font-bold text-[var(--alba-ink)] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Bug className="w-4 h-4 text-[#F04E23] shrink-0" />
              <span>Reportar un problema</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                data-testid="settings-open-admin-diagnostics-btn"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('alba:open-admin-perf-diagnostics'));
                }}
                className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#F04E23]/12 border border-[#F04E23]/35 hover:bg-[#F04E23]/20 text-xs font-bold text-[#F04E23] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Activity className="w-4 h-4 shrink-0" />
                <span>Diagnóstico (Admin)</span>
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Bottom Functional Logout Action — Always accessible at the end of the Hamburger Menu */}
      <Card
        as="section"
        padding="md"
        aria-label="Cierre de sesión"
        className="border-red-500/25 bg-[var(--alba-surface)] space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>Sesión activa</p>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Sal de tu cuenta en este dispositivo de forma segura y vuelve a la pantalla de acceso.
            </p>
          </div>
          <button
            type="button"
            data-testid="hamburger-logout-btn"
            disabled={loggingOut}
            onClick={() => void handleLogoutClick()}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-all whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{loggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}</span>
          </button>
        </div>

        {logoutError && (
          <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
            {logoutError}
          </p>
        )}
      </Card>

      {/* Permanent Account Deletion Modal */}
      {deleteDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Eliminar cuenta"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <form
            onSubmit={handleDeleteAccount}
            className={`w-full max-w-md ${ALBA_CLASSES.surfaceCard} p-6 space-y-4 border-red-500/30`}
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
                  Eliminar cuenta permanentemente
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Se borrarán tu perfil, asistencias, rutinas, publicaciones, historias y datos
                  personales. Esta acción no se puede deshacer.
                </p>
              </div>
            </div>

            {hasPassword && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Tu contraseña actual
                </label>
                <input
                  type="password"
                  required
                  value={deletePasswordInput}
                  onChange={(e) => setDeletePasswordInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Escribe <strong>ELIMINAR</strong> para confirmar
              </label>
              <input
                type="text"
                required
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="ELIMINAR"
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
              />
            </div>

            {deleteErr && (
              <p role="alert" className="text-xs font-semibold text-red-500">
                {deleteErr}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteDialogOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={deletingAccount}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {deletingAccount ? 'Eliminando...' : 'Eliminar cuenta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Optional 2FA Verification Before Sensitive Account Changes */}
      {pendingSensitiveAction && (
        <Suspense fallback={null}>
          <MfaChallengeModal
            uid={profile.uid}
            mfaConfig={mfaConfig}
            title={
              pendingSensitiveAction === 'delete'
                ? 'Confirma tu identidad para eliminar la cuenta'
                : pendingSensitiveAction === 'export_csv' ||
                  pendingSensitiveAction === 'export_json'
                ? 'Confirma tu identidad para exportar tus datos'
                : 'Confirma tu identidad para actualizar contraseña'
            }
            subtitle="Tu cuenta tiene la verificación 2FA activada para cambios críticos de seguridad."
            onCancel={() => setPendingSensitiveAction(null)}
            onVerified={() => {
              const action = pendingSensitiveAction;
              setPendingSensitiveAction(null);
              if (action === 'password') {
                void executePasswordUpdate();
              } else if (action === 'delete') {
                void executeDeleteAccount();
              } else if (action === 'export_csv') {
                void executeProgressExport('csv');
              } else if (action === 'export_json') {
                void executeProgressExport('json');
              }
            }}
          />
        </Suspense>
      )}
      {reportProblemOpen && (
        <Suspense fallback={null}>
          <ReportProblemModal
            isOpen={reportProblemOpen}
            onClose={() => setReportProblemOpen(false)}
          />
        </Suspense>
      )}
    </motion.div>
  );
};
