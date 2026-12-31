import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  Check,
  Send,
  Trash2,
} from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import {
  AttendanceLog,
  NotificationPreferences,
  NotificationType,
  ReminderNotification,
  UserProfile,
} from '../types';
import { calculateDaysSinceLastVisit, formatReadableDateEs } from '../utils/fitnessUtils';
import {
  getNotificationPermission,
  NotificationPermissionState,
  requestNotificationPermission,
  sendDeviceNotification,
} from '../utils/notifications';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Button, Card, OfflineBanner } from './ui';

const DEFAULT_PREFS: NotificationPreferences = {
  workouts: true,
  streaks: true,
  social: true,
  messages: true,
  invites: true,
  renewals: true,
  creatorPayouts: true,
};

const PREF_ITEMS: { key: keyof NotificationPreferences; label: string }[] = [
  { key: 'workouts', label: 'Entrenos e inactividad' },
  { key: 'streaks', label: 'Rachas e hitos' },
  { key: 'social', label: 'Comunidad y reacciones' },
  { key: 'messages', label: 'Mensajes directos' },
  { key: 'invites', label: 'Invitaciones y coach' },
  { key: 'renewals', label: 'Membresía y renovaciones' },
  { key: 'creatorPayouts', label: 'Creadores y pagos' },
];

interface GroupedNotificationItem {
  key: string;
  primary: ReminderNotification;
  groupedIds: string[];
  unreadIds: string[];
  count: number;
  allRead: boolean;
}

interface NotificationsViewProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  notifications: ReminderNotification[];
  onUpdateReminderSettings: (updates: {
    inactivityThresholdDays: number;
    notificationsEnabled: boolean;
    socialNotificationsEnabled?: boolean;
    notificationPrefs?: NotificationPreferences;
    reminderHour: string;
  }) => Promise<void>;
  onCreateNotification: (payload: {
    title: string;
    message: string;
    daysInactive: number;
    type: NotificationType;
  }) => Promise<void>;
  onMarkRead: (notificationId: string) => Promise<void>;
  onDeleteNotification: (notificationId: string) => Promise<void>;
  onGoToCalendar: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  profile,
  logs,
  notifications,
  onUpdateReminderSettings,
  onCreateNotification,
  onMarkRead,
  onDeleteNotification,
  onGoToCalendar,
}) => {
  const isOnline = useOnlineStatus();
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [threshold, setThreshold] = useState(profile.inactivityThresholdDays);
  const [enabled, setEnabled] = useState(profile.notificationsEnabled);
  const [reminderHour, setReminderHour] = useState(profile.reminderHour);
  const [prefs, setPrefs] = useState<NotificationPreferences>(() => ({
    ...DEFAULT_PREFS,
    social: profile.socialNotificationsEnabled ?? true,
    ...(profile.notificationPrefs || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setThreshold(profile.inactivityThresholdDays);
    setEnabled(profile.notificationsEnabled);
    setReminderHour(profile.reminderHour);
    setPrefs({
      ...DEFAULT_PREFS,
      social: profile.socialNotificationsEnabled ?? true,
      ...(profile.notificationPrefs || {}),
    });
  }, [
    profile.inactivityThresholdDays,
    profile.notificationsEnabled,
    profile.reminderHour,
    profile.socialNotificationsEnabled,
    profile.notificationPrefs,
  ]);

  const daysSinceLastVisit = useMemo(
    () => calculateDaysSinceLastVisit(logs, profile.lastAttendanceDate),
    [logs, profile.lastAttendanceDate]
  );

  const isOverThreshold =
    daysSinceLastVisit !== null && daysSinceLastVisit >= profile.inactivityThresholdDays;

  // Visually group all repeated inactivity alerts into a single consolidated entry
  const groupedInboxItems = useMemo<GroupedNotificationItem[]>(() => {
    const inactivityAlerts = notifications.filter((n) => n.type === 'inactivity_alert');
    const items: GroupedNotificationItem[] = [];
    let inactivityInserted = false;

    for (const item of notifications) {
      if (item.type === 'inactivity_alert') {
        if (inactivityInserted) continue;
        inactivityInserted = true;
        const unreadIds = inactivityAlerts.filter((n) => !n.read).map((n) => n.id);
        items.push({
          key: `inactivity-group-${inactivityAlerts[0].id}`,
          primary: inactivityAlerts[0],
          groupedIds: inactivityAlerts.map((n) => n.id),
          unreadIds,
          count: inactivityAlerts.length,
          allRead: unreadIds.length === 0,
        });
      } else {
        items.push({
          key: item.id,
          primary: item,
          groupedIds: [item.id],
          unreadIds: item.read ? [] : [item.id],
          count: 1,
          allRead: item.read,
        });
      }
    }

    return items;
  }, [notifications]);

  const handleRequestPermission = async () => {
    setErrorMsg('');
    setFeedback('');
    try {
      const result = await requestNotificationPermission();
      setPermission(result);
      if (result === 'granted') {
        await sendDeviceNotification(
          'Recordatorios activados en Alba Fitness',
          `Te avisaremos si llevas ${threshold} días sin asistir al gimnasio.`,
          'alba-permission-ok'
        );
        setFeedback('Notificaciones del dispositivo habilitadas correctamente.');
      } else if (result === 'denied') {
        setFeedback(
          'El navegador bloqueó las notificaciones. Puedes habilitarlas en los ajustes del sitio.'
        );
      }
    } catch {
      setErrorMsg('No se pudo solicitar el permiso de notificaciones en este navegador.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    setErrorMsg('');
    try {
      await onUpdateReminderSettings({
        inactivityThresholdDays: threshold,
        notificationsEnabled: enabled,
        socialNotificationsEnabled: prefs.social,
        notificationPrefs: prefs,
        reminderHour,
      });
      setFeedback('Preferencias de recordatorio guardadas.');
    } catch {
      setErrorMsg('No pudimos guardar tus preferencias. Verifica tu conexión e intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestReminder = async (simulateInactivity: boolean) => {
    if (testing) return;
    setTesting(true);
    setFeedback('');
    setErrorMsg('');
    const daysCount = simulateInactivity
      ? Math.max(threshold, daysSinceLastVisit ?? threshold)
      : daysSinceLastVisit ?? 0;
    const title = simulateInactivity
      ? `Llevas ${daysCount} días sin ir al gimnasio`
      : 'Recordatorio de entrenamiento — Alba Fitness';
    const message = simulateInactivity
      ? `Han pasado ${daysCount} días desde tu última sesión. Tu rutina personalizada te espera hoy para mantener tu racha.`
      : 'Prueba de alerta activa. Recibirás este aviso cuando superes tus días límite sin entrenar.';

    try {
      const sent = await sendDeviceNotification(title, message, `alba-test-${Date.now()}`);
      await onCreateNotification({
        title,
        message,
        daysInactive: daysCount,
        type: simulateInactivity ? 'inactivity_alert' : 'test_alert',
      });

      setFeedback(
        sent
          ? 'Notificación enviada a tu dispositivo y registrada en tu historial.'
          : 'Alerta registrada en tu bandeja. Activa los permisos del navegador para recibirla en la pantalla de bloqueo.'
      );
    } catch {
      setErrorMsg('No se pudo registrar la notificación de prueba. Revisa tu conexión.');
    } finally {
      setTesting(false);
    }
  };

  const handleMarkGroupReadSafe = async (ids: string[]) => {
    if (ids.length === 0) return;
    setErrorMsg('');
    try {
      await Promise.all(ids.map((id) => onMarkRead(id)));
    } catch {
      setErrorMsg('No se pudo marcar la alerta como leída.');
    }
  };

  const unreadNotificationIds = useMemo(
    () => notifications.filter((n) => !n.read).map((n) => n.id),
    [notifications]
  );

  const handleMarkAllRead = async () => {
    if (unreadNotificationIds.length === 0 || markingAllRead) return;
    setMarkingAllRead(true);
    setErrorMsg('');
    setFeedback('');
    try {
      await Promise.all(unreadNotificationIds.map((id) => onMarkRead(id)));
      setFeedback('Todas las notificaciones marcadas como leídas.');
    } catch {
      setErrorMsg('No se pudieron marcar todas las notificaciones como leídas.');
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handleDeleteGroupSafe = async (ids: string[]) => {
    if (ids.length === 0) return;
    setErrorMsg('');
    try {
      await Promise.all(ids.map((id) => onDeleteNotification(id)));
    } catch {
      setErrorMsg('No se pudo eliminar la alerta.');
    }
  };

  return (
    <div className="alba-view-enter space-y-6">
      <OfflineBanner
        isOnline={isOnline}
        testId="notifications-offline-banner"
        message="Estás sin conexión. Puedes revisar tus alertas guardadas; guardar preferencias o marcar cambios requiere internet."
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Card as="section" padding="lg" className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                Monitor de constancia
              </p>
              <span
                className={`text-xs font-semibold ${
                  enabled ? 'text-emerald-600 dark:text-emerald-400' : ALBA_CLASSES.textMuted
                }`}
              >
                {enabled ? 'Alertas activas' : 'Alertas pausadas'}
              </span>
            </div>

            <h1
              className={`font-display text-2xl sm:text-3xl font-extrabold tracking-tight ${ALBA_CLASSES.textPrimary}`}
              style={{ textWrap: 'balance' }}
            >
              {daysSinceLastVisit === null
                ? 'Aún no registras tu primera visita'
                : daysSinceLastVisit === 0
                ? 'Asististe hoy al gimnasio'
                : `Llevas ${daysSinceLastVisit} ${daysSinceLastVisit === 1 ? 'día' : 'días'} sin asistir`}
            </h1>

            <p className={`text-sm leading-relaxed ${ALBA_CLASSES.textMuted}`}>
              {profile.lastAttendanceDate
                ? `Última sesión registrada: ${formatReadableDateEs(profile.lastAttendanceDate)}. `
                : ''}
              Umbral configurado:{' '}
              <strong className={`font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                {profile.inactivityThresholdDays} días
              </strong>{' '}
              sin entrenar.
            </p>
          </div>

          <div className="pt-5 border-t border-[var(--alba-hairline)] flex flex-wrap items-center gap-2.5">
            {isOverThreshold ? (
              <Button
                variant="primary"
                size="md"
                onClick={onGoToCalendar}
                className="text-xs"
              >
                Registrar asistencia hoy
              </Button>
            ) : null}
            <Button
              variant="dark"
              size="md"
              disabled={testing}
              onClick={() => void handleTestReminder(false)}
              leftIcon={<Send className="w-4 h-4" />}
              className="text-xs"
            >
              {testing ? 'Enviando...' : 'Probar notificación'}
            </Button>
            <Button
              variant="secondary"
              size="md"
              disabled={testing}
              onClick={() => void handleTestReminder(true)}
              leftIcon={<BellRing className="w-4 h-4 text-[#F04E23]" />}
              className="text-xs"
            >
              Simular alerta por {threshold}d sin ir
            </Button>
          </div>
        </Card>

        <Card as="section" padding="lg" className="lg:col-span-5 space-y-4">
          <div className="space-y-1">
            <h2 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
              Notificaciones del teléfono
            </h2>
            <p className={`text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
              Recibe avisos locales y de la app instalada cuando acumules días sin ir.
            </p>
          </div>

          <div className="py-3.5 border-y border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {permission === 'granted' ? (
                <Bell className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : (
                <BellOff className="w-5 h-5 text-amber-500 shrink-0" />
              )}
              <div className="min-w-0">
                <p className={`text-xs font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  {permission === 'granted'
                    ? 'Permiso concedido'
                    : permission === 'denied'
                    ? 'Permiso bloqueado'
                    : permission === 'unsupported'
                    ? 'No soportado en este navegador'
                    : 'Permiso pendiente'}
                </p>
                <p className={`text-xs truncate ${ALBA_CLASSES.textMuted}`}>
                  {permission === 'granted'
                    ? 'Listo para mostrar avisos'
                    : 'Autoriza alertas para tu pantalla'}
                </p>
              </div>
            </div>
            {permission !== 'granted' && permission !== 'unsupported' && (
              <Button
                variant="primary"
                size="md"
                onClick={handleRequestPermission}
                className="text-xs shrink-0"
              >
                Permitir
              </Button>
            )}
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Avisarme después de cuántos días sin asistir
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[2, 3, 4, 5, 7].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setThreshold(days)}
                    className={`min-h-[48px] rounded-[var(--alba-radius-sm)] font-mono-num text-xs font-bold border transition-colors ${
                      threshold === days
                        ? 'bg-[#0F1115] dark:bg-[#F5F7FA] text-white dark:text-[#0F1115] border-transparent'
                        : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline-strong)] text-[var(--alba-ink)]'
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                  Hora sugerida
                </label>
                <input
                  type="time"
                  value={reminderHour}
                  onChange={(e) => setReminderHour(e.target.value)}
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num text-[var(--alba-ink)]"
                />
              </div>
              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  onClick={() => setEnabled((v) => !v)}
                  className={`w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border px-3 text-xs font-semibold transition-colors ${
                    enabled
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline-strong)] text-[var(--alba-ink-muted)]'
                  }`}
                >
                  {enabled ? 'Recordatorios: ON' : 'Recordatorios: OFF'}
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                Canales y alertas activas
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PREF_ITEMS.map((item) => {
                  const active = prefs[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setPrefs((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                      }
                      aria-pressed={active}
                      className={`min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] border text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'bg-[#F04E23]/10 border-[#F04E23]/40 text-[var(--alba-ink)]'
                          : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline)] text-[var(--alba-ink-muted)]'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className={active ? 'text-[#F04E23] font-bold' : ALBA_CLASSES.textMuted}>
                        {active ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              fullWidth
              disabled={saving}
              className="text-xs"
            >
              {saving ? 'Guardando...' : 'Guardar configuración'}
            </Button>
          </form>

          {feedback && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {feedback}
            </p>
          )}
          {errorMsg && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">
              {errorMsg}
            </p>
          )}
        </Card>
      </div>

      {/* Notification Inbox — Repeated inactivity alerts consolidated into one entry */}
      <Card as="section" padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
              Historial de recordatorios
            </h3>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Alertas por días sin asistir, hitos de racha y mensajes de entrenador
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className={`font-mono-num text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
              {unreadNotificationIds.length} sin leer
            </span>
            {unreadNotificationIds.length > 0 && (
              <Button
                variant="secondary"
                size="md"
                data-testid="mark-all-notifications-read-btn"
                disabled={markingAllRead}
                onClick={() => void handleMarkAllRead()}
                leftIcon={<Check className="w-4 h-4 text-emerald-500" />}
                className="text-xs"
              >
                {markingAllRead ? 'Marcando...' : 'Marcar todo leído'}
              </Button>
            )}
          </div>
        </div>

        {groupedInboxItems.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <AlertCircle className={`w-8 h-8 mx-auto ${ALBA_CLASSES.textMuted}`} />
            <p className={`text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
              No tienes alertas pendientes
            </p>
            <p className={`text-xs max-w-md mx-auto leading-relaxed ${ALBA_CLASSES.textMuted}`}>
              Cuando superes {profile.inactivityThresholdDays} días sin registrar asistencia, aparecerá aquí y en tu teléfono.
            </p>
          </div>
        ) : (
          <div className="space-y-3" data-testid="notifications-inbox-list">
            {groupedInboxItems.map((group) => {
              const item = group.primary;
              const isGroupedInactivity = item.type === 'inactivity_alert' && group.count > 1;
              return (
                <article
                  key={group.key}
                  data-testid={
                    item.type === 'inactivity_alert'
                      ? 'inactivity-alert-item'
                      : `notification-item-${item.type}`
                  }
                  className={`rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    group.allRead ? 'opacity-65' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${ALBA_CLASSES.textMuted}`}>
                      <span className={item.type === 'inactivity_alert' ? 'font-bold text-[#F04E23]' : 'font-semibold'}>
                        {item.type === 'coach_nudge'
                          ? 'Mensaje del entrenador'
                          : item.type === 'inactivity_alert'
                          ? 'Alerta de inactividad'
                          : item.type === 'streak_milestone'
                          ? 'Racha destacada'
                          : 'Prueba de notificación'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{item.daysInactive} días inactivo</span>
                      {isGroupedInactivity && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#F04E23]">
                            {group.count} avisos agrupados
                          </span>
                        </>
                      )}
                      {!group.allRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#F04E23]">Nueva</span>
                        </>
                      )}
                    </div>

                    <h4 className={`text-sm font-bold break-words ${ALBA_CLASSES.textPrimary}`}>
                      {item.title}
                    </h4>

                    <p className={`text-xs leading-relaxed break-words ${ALBA_CLASSES.textMuted}`}>
                      {item.message}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    {!group.allRead && (
                      <Button
                        variant="secondary"
                        size="icon"
                        onClick={() => void handleMarkGroupReadSafe(group.unreadIds)}
                        aria-label={
                          isGroupedInactivity
                            ? 'Marcar alertas de inactividad como leídas'
                            : 'Marcar como leída'
                        }
                        className="text-emerald-600 dark:text-emerald-400"
                      >
                        <Check className="w-4 h-4" />
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={() => void handleDeleteGroupSafe(group.groupedIds)}
                      aria-label={
                        isGroupedInactivity
                          ? 'Eliminar alertas de inactividad agrupadas'
                          : 'Eliminar alerta'
                      }
                      className="hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
