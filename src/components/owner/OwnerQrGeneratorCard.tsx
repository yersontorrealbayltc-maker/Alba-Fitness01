import React from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { DEFAULT_GYM_ID, GymEntity, GymPass, SCHEMA_BOUNDS } from '../../types';
import { resolveGymPassExpiresAtMs } from '../../utils/qrCodeRenderer';
import { Button } from '../ui';

export interface OwnerQrGeneratorCardProps {
  isAdmin: boolean;
  isQrOwner: boolean;
  isOnline: boolean;
  loadingPasses: boolean;
  primaryActivePass: GymPass | null;
  activeQrDataUrl: string;
  qrRenderError: string;
  qrPassError: string;
  qrPassNotice: string;
  qrMfaActionMode?: 'none' | 'enroll' | 'verify';
  copiedCode: boolean;
  newPassLabel: string;
  passGymId: string;
  passExpiryHours: string;
  passSingleUse: boolean;
  creatingPass: boolean;
  togglingPassCode: string | null;
  gyms: GymEntity[];
  gymPasses: GymPass[];
  onRetryQrImage: () => void;
  onCopyCode: (code: string) => void;
  onChangeLabel: (value: string) => void;
  onChangeGymId: (value: string) => void;
  onChangeExpiryHours: (value: string) => void;
  onChangeSingleUse: (value: boolean) => void;
  onCreatePass: (e: React.FormEvent) => void;
  onTogglePass: (pass: GymPass) => void;
  onOpenSecurity?: () => void;
  onTriggerMfaVerify?: () => void;
}

export const OwnerQrGeneratorCard: React.FC<OwnerQrGeneratorCardProps> = ({
  isAdmin,
  isQrOwner,
  isOnline,
  loadingPasses,
  primaryActivePass,
  activeQrDataUrl,
  qrRenderError,
  qrPassError,
  qrPassNotice,
  qrMfaActionMode = 'none',
  copiedCode,
  newPassLabel,
  passGymId,
  passExpiryHours,
  passSingleUse,
  creatingPass,
  togglingPassCode,
  gyms,
  gymPasses,
  onRetryQrImage,
  onCopyCode,
  onChangeLabel,
  onChangeGymId,
  onChangeExpiryHours,
  onChangeSingleUse,
  onCreatePass,
  onTogglePass,
  onOpenSecurity,
  onTriggerMfaVerify,
}) => {
  const nowMs = Date.now();

  return (
    <section
      data-testid="qr-generator-section"
      className={`${isAdmin ? 'lg:col-span-5' : 'max-w-2xl'} ${ALBA_CLASSES.surfaceCard} p-5 sm:p-7 space-y-4`}
    >
      <div className="flex items-start gap-2.5">
        <QrCode className={`w-5 h-5 ${ALBA_CLASSES.textAccent} shrink-0 mt-0.5`} />
        <div className="min-w-0">
          <h3 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
            Tu QR Exclusivo Elite
          </h3>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Solo las cuentas propietarias y el personal autorizado pueden generar o revocar este QR para validar a miembros reales del gimnasio.
          </p>
          {!isAdmin && (
            <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {isQrOwner
                ? 'Cuenta propietaria autorizada para generar QR'
                : 'Personal autorizado para generar QR Elite'}
            </p>
          )}
        </div>
      </div>

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          data-testid="qr-generator-offline-banner"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-start gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Estás sin conexión. Conéctate a internet para generar, actualizar o revocar pases QR Elite.
          </span>
        </div>
      )}

      {loadingPasses && gymPasses.length === 0 ? (
        <div
          data-testid="qr-generator-loading"
          className="py-4 border-y border-[var(--alba-hairline)] flex flex-col items-center gap-3"
        >
          <div className="w-48 h-48 rounded-2xl alba-skeleton" aria-hidden="true" />
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Cargando pases QR Elite...</p>
        </div>
      ) : primaryActivePass ? (
        <div className="py-4 border-y border-[var(--alba-hairline)] text-center space-y-3">
          {activeQrDataUrl ? (
            <img
              src={activeQrDataUrl}
              alt="Código QR exclusivo Alba Fitness Elite"
              loading="lazy"
              decoding="async"
              className="w-48 h-48 mx-auto rounded-2xl bg-white p-2.5 border border-[var(--alba-hairline)]"
            />
          ) : qrRenderError ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-left space-y-2.5"
            >
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                {qrRenderError}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="md"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={onRetryQrImage}
              >
                Reintentar imagen QR
              </Button>
            </div>
          ) : (
            <div className="w-48 h-48 mx-auto rounded-2xl alba-skeleton" aria-hidden="true" />
          )}
          <div>
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textSecondary}`}>
              {primaryActivePass.label}
            </p>
            <p className={`mt-0.5 font-mono-num text-xs font-bold ${ALBA_CLASSES.textAccent} select-all`}>
              {primaryActivePass.code}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onCopyCode(primaryActivePass.code)}
              className="min-h-[48px] px-4 py-1.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copiar código
                </>
              )}
            </button>
            {activeQrDataUrl && (
              <a
                href={activeQrDataUrl}
                download={`alba-elite-qr-${primaryActivePass.code.toLowerCase()}.png`}
                className="min-h-[48px] px-4 py-1.5 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-surface)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar QR
              </a>
            )}
          </div>
        </div>
      ) : (
        <div
          data-testid="qr-generator-empty"
          className="py-3 text-xs text-amber-600 dark:text-amber-400"
        >
          Aún no tienes un QR activo vigente. Genera uno abajo para mostrarlo en recepción a tus miembros del gym.
        </div>
      )}

      {qrPassError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-semibold text-red-700 dark:text-red-300 space-y-2.5"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{qrPassError}</span>
          </div>
          {qrMfaActionMode === 'enroll' && onOpenSecurity && (
            <Button
              type="button"
              variant="primary"
              size="md"
              fullWidth
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              onClick={onOpenSecurity}
            >
              Activar 2FA en Seguridad
            </Button>
          )}
          {qrMfaActionMode === 'verify' && onTriggerMfaVerify && (
            <Button
              type="button"
              variant="primary"
              size="md"
              fullWidth
              leftIcon={<ShieldCheck className="w-4 h-4" />}
              onClick={onTriggerMfaVerify}
            >
              Verificar 2FA ahora
            </Button>
          )}
        </div>
      )}

      {qrPassNotice && !qrPassError && (
        <p
          role="status"
          className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          {qrPassNotice}
        </p>
      )}

      <form onSubmit={onCreatePass} className="space-y-2.5">
        <input
          type="text"
          maxLength={SCHEMA_BOUNDS.MAX_PASS_LABEL}
          value={newPassLabel}
          onChange={(e) => onChangeLabel(e.target.value)}
          placeholder="Etiqueta (ej. Recepción Alumno Nuevo)"
          className="w-full min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={passGymId}
            onChange={(e) => onChangeGymId(e.target.value)}
            className="min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
          >
            {gyms.length > 0 ? (
              gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))
            ) : (
              <option value={DEFAULT_GYM_ID}>Sede Principal ({DEFAULT_GYM_ID})</option>
            )}
          </select>
          <input
            type="number"
            min={1}
            max={720}
            value={passExpiryHours}
            onChange={(e) => onChangeExpiryHours(e.target.value)}
            placeholder="Horas validez"
            title="Vigencia en horas"
            className="min-h-[48px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-mono-num"
          />
        </div>
        <label className={`flex items-center gap-2 text-xs ${ALBA_CLASSES.textSecondary} cursor-pointer`}>
          <input
            type="checkbox"
            checked={passSingleUse}
            onChange={(e) => onChangeSingleUse(e.target.checked)}
            className="w-4 h-4 accent-[#F04E23]"
          />
          QR criptográfico de un solo uso (recomendado)
        </label>
        <Button
          type="submit"
          variant="primary"
          fullWidth
          disabled={creatingPass || !isOnline}
          leftIcon={<Plus className="w-4 h-4" />}
        >
          {creatingPass ? 'Generando...' : 'Generar código QR Elite'}
        </Button>
      </form>

      {gymPasses.length > 0 && (
        <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2">
          <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
            Pases generados ({gymPasses.length})
          </p>
          <div className={`${ALBA_CLASSES.hairlineDivider} max-h-44 overflow-y-auto`}>
            {gymPasses.map((pass) => {
              const expiresAtMs = resolveGymPassExpiresAtMs(pass.expiresAt);
              const isExpired = expiresAtMs !== null && expiresAtMs <= nowMs;
              const passState =
                pass.status === 'utilizado'
                  ? 'utilizado'
                  : isExpired
                  ? 'expirado'
                  : pass.status || (pass.active ? 'disponible' : 'revocado');
              return (
                <div
                  key={pass.code}
                  className="flex items-center justify-between gap-2 text-xs py-2"
                >
                  <div className="min-w-0">
                    <p className={`font-mono-num font-semibold truncate ${ALBA_CLASSES.textPrimary}`}>
                      {pass.code}
                    </p>
                    <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
                      {pass.label} · {pass.gymId || DEFAULT_GYM_ID} ·{' '}
                      <span
                        className={
                          passState === 'disponible'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : passState === 'utilizado'
                            ? 'text-sky-600 dark:text-sky-400 font-semibold'
                            : 'text-amber-600 dark:text-amber-400 font-semibold'
                        }
                      >
                        {passState}
                      </span>
                      {pass.usedBy ? ` (${pass.usedBy.slice(0, 6)}...)` : ''}
                    </p>
                  </div>
                  {passState !== 'utilizado' && passState !== 'expirado' && (
                    <button
                      type="button"
                      disabled={togglingPassCode === pass.code || !isOnline}
                      onClick={() => onTogglePass(pass)}
                      className="min-h-[40px] px-3 rounded-lg border border-[var(--alba-hairline-strong)] text-xs font-semibold shrink-0 disabled:opacity-50"
                    >
                      {togglingPassCode === pass.code
                        ? 'Actualizando...'
                        : pass.active
                        ? 'Revocar'
                        : 'Reactivar'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
