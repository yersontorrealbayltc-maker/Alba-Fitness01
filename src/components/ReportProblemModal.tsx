import React, { useEffect, useMemo, useState } from 'react';
import { Bug, CheckCircle2, Send, ShieldCheck, X } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import {
  buildSanitizedProblemReportPackage,
  submitSanitizedProblemReport,
} from '../utils/clientErrorReporter';
import { Button } from './ui';

interface ReportProblemModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ReportProblemModal: React.FC<ReportProblemModalProps> = ({ isOpen, onClose }) => {
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sentReportId, setSentReportId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const previewPkg = useMemo(
    () => (isOpen ? buildSanitizedProblemReportPackage(note) : null),
    [isOpen, note]
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setSentReportId(null);
    setConsent(false);
    setNote('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, submitting]);

  if (!isOpen || !previewPkg) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent || submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await submitSanitizedProblemReport(note);
      setSentReportId(res.reportId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar el reporte. Revisa tu conexión e inténtalo de nuevo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reportar un problema"
      data-testid="report-problem-modal"
      className="fixed inset-0 z-[90] bg-black/65 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-lg max-h-[90dvh] rounded-3xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--alba-hairline)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#F04E23]/15 text-[#F04E23] flex items-center justify-center shrink-0">
              <Bug className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight truncate">
                Reportar un problema
              </h2>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                Envía un paquete técnico sin datos personales.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Cerrar reporte de problema"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] inline-flex items-center justify-center hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4">
          {sentReportId ? (
            <div className="space-y-4 py-2" data-testid="report-problem-success">
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    Reporte enviado correctamente
                  </p>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                    Gracias por avisarnos. El paquete técnico sanitizado quedó registrado para su revisión.
                  </p>
                  <p className="text-xs font-mono-num text-[var(--alba-ink-muted)] break-all">
                    Referencia: {sentReportId}
                  </p>
                </div>
              </div>
              <Button type="button" variant="primary" fullWidth onClick={onClose}>
                Listo
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--alba-ink)]">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Qué incluye este paquete sanitizado</span>
                </div>
                <ul className={`text-xs ${ALBA_CLASSES.textMuted} space-y-1 list-disc pl-4`}>
                  <li>
                    Errores técnicos recientes: <strong>{previewPkg.recentErrors.length}</strong> (sin correos, tokens ni parámetros de URL).
                  </li>
                  <li>
                    Tiempos recientes de rendimiento: <strong>{previewPkg.recentPerf.length}</strong> mediciones.
                  </li>
                  <li>
                    Dispositivo: <strong>{previewPkg.deviceType === 'movil' ? 'Móvil' : 'Escritorio'}</strong> · Memoria: <strong>{previewPkg.memoryBucket}</strong> · Modo ligero: <strong>{previewPkg.lightModeActive ? 'Activo' : 'Inactivo'}</strong> · v{previewPkg.appVersion}.
                  </li>
                </ul>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--alba-muted)]">
                  Nota opcional (qué estabas haciendo cuando falló)
                </span>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  data-testid="report-problem-note-input"
                  placeholder="Ej.: Al abrir Progreso tardó en cargar la gráfica... (no escribas contraseñas ni datos personales)"
                  className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--alba-ink)]"
                />
                <span className={`block text-right text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                  {note.length}/600
                </span>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] cursor-pointer min-h-[48px]">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  data-testid="report-problem-consent-checkbox"
                  className="w-5 h-5 mt-0.5 accent-[#F04E23] shrink-0"
                />
                <span className={`text-xs leading-relaxed ${ALBA_CLASSES.textPrimary}`}>
                  Acepto enviar este paquete técnico sanitizado (errores recientes, tiempos y tipo de dispositivo) para ayudar a diagnosticar el problema.
                </span>
              </label>

              {errorMsg && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submitting}
                  onClick={onClose}
                  className="sm:flex-1"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!consent || submitting}
                  data-testid="report-problem-submit-btn"
                  leftIcon={<Send className="w-4 h-4" />}
                  className="sm:flex-1"
                >
                  {submitting ? 'Enviando...' : 'Enviar reporte'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
