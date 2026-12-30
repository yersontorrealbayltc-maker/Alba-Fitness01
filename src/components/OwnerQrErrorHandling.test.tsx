// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const createAdminGymPassMock = vi.fn();
const fetchAdminGymPassesMock = vi.fn();
const subscribeOwnUserControlAccessMock = vi.fn((..._args: unknown[]) => () => {});
const qrToDataUrlMock = vi.fn();

vi.mock('qrcode', () => ({
  default: {
    toDataURL: (...args: unknown[]) => qrToDataUrlMock(...args),
  },
}));

vi.mock('../services/gymService', () => ({
  adminCreditCreatorLedger: vi.fn(),
  adminDeactivateEliteMember: vi.fn(),
  adminDeactivateExpiredProMembers: vi.fn(),
  adminDeactivateUnpaidProMember: vi.fn(),
  adminListAllPayoutRequests: vi.fn(async () => []),
  adminReviewPayoutRequest: vi.fn(),
  adminUpdateMemberTier: vi.fn(),
  assignCoachRoutineToMember: vi.fn(),
  createAdminGymPass: (...args: unknown[]) => createAdminGymPassMock(...args),
  fetchAdminGymPasses: (...args: unknown[]) => fetchAdminGymPassesMock(...args),
  fetchAllMembersForCoach: vi.fn(async () => []),
  getEffectiveTier: () => 'elite',
  getProDaysRemaining: () => null,
  getProExpirationLabel: () => '',
  isMfaRequiredError: (err: unknown) =>
    Boolean(
      err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === 'MFA_REQUIRED'
    ),
  isProMembershipExpired: () => false,
  revokeUserControlAccess: vi.fn(),
  saveMonetizationSettings: vi.fn(),
  sendCoachNudgeToMember: vi.fn(),
  subscribeAuthorizedStaff: vi.fn(() => () => {}),
  subscribeOwnUserControlAccess: (...args: unknown[]) =>
    subscribeOwnUserControlAccessMock(...args),
  toggleAdminGymPass: vi.fn(),
}));

vi.mock('./MfaChallengeModal', () => ({
  MfaChallengeModal: ({
    title,
    onVerified,
    onCancel,
  }: {
    title: string;
    onVerified: () => void;
    onCancel: () => void;
  }) => (
    <div role="dialog" data-testid="mock-mfa-challenge-modal">
      <p>{title}</p>
      <button type="button" onClick={onVerified}>
        Confirmar 2FA de prueba
      </button>
      <button type="button" onClick={onCancel}>
        Cancelar 2FA
      </button>
    </div>
  ),
}));

vi.mock('../services/platformEvolutionService', () => ({
  assignCoachToAthlete: vi.fn(),
  createCoachInvite: vi.fn(),
  createOrUpdateGym: vi.fn(),
  DEFAULT_GYM_ID: 'alba-hq',
  fetchAdminMonetizationOverview: vi.fn(async () => null),
  fetchAuditLogs: vi.fn(async () => []),
  grantGranularStaffAccess: vi.fn(),
  reconcileCreatorEarnings: vi.fn(),
  recordAuditLog: vi.fn(async () => {}),
  reviewAdFraudAlert: vi.fn(),
  reviewVerifiedCreatorPayout: vi.fn(),
  revokeCoachAthletePair: vi.fn(),
  revokeCoachInvite: vi.fn(),
  subscribeCoachAthletes: vi.fn(() => () => {}),
  subscribeCoachInvites: vi.fn(() => () => {}),
  subscribeGyms: vi.fn((cb: (gyms: Array<{ id: string; name: string; eliteMonthlyPriceUsd: number }>) => void) => {
    cb([{ id: 'alba-hq', name: 'Sede Principal', eliteMonthlyPriceUsd: 30 }]);
    return () => {};
  }),
  subscribeStaffAccess: vi.fn(() => () => {}),
}));

import { ADMIN_EMAIL } from '../types';
import { OwnerStaffManagementSection } from './OwnerStaffManagementSection';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  subscribeOwnUserControlAccessMock.mockImplementation(() => () => {});
});

const BASE_SETTINGS = {
  adsEnabled: true,
  adTitle: 'Alba',
  adDescription: 'Desc',
  adCtaText: 'Ver',
  adTargetUrl: '',
  proPriceUsd: 7.99,
  proCheckoutUrl: '',
};

describe('Etapa 4 — Mensajes claros en español al generar QR Elite', () => {
  it('muestra un mensaje de error claro en español dentro de la tarjeta QR si falla generar un pase Elite', async () => {
    fetchAdminGymPassesMock.mockResolvedValue([]);
    createAdminGymPassMock.mockRejectedValue(
      new Error('No se pudo conectar con el servidor para crear el pase Elite.')
    );

    render(
      <OwnerStaffManagementSection
        userEmail={ADMIN_EMAIL}
        currentUid="admin-1"
        userRole="admin"
        monetizationSettings={BASE_SETTINGS}
      />
    );

    const submitBtn = await screen.findByRole('button', { name: /Generar código QR Elite/i });
    expect(submitBtn.className).toContain('min-h-[48px]');
    fireEvent.click(submitBtn);

    await waitFor(() => {
      const alerts = screen.getAllByRole('alert');
      expect(
        alerts.some((el) =>
          /No se pudo conectar con el servidor para crear el pase Elite/i.test(
            el.textContent || ''
          )
        )
      ).toBe(true);
    });
  });

  it('muestra error claro en español y botón Reintentar si falla renderizar la imagen QR del pase activo', async () => {
    fetchAdminGymPassesMock.mockResolvedValue([
      {
        code: 'ALBA-TEST-9988',
        label: 'Recepción Principal',
        gymId: 'alba-hq',
        active: true,
        status: 'disponible',
      },
    ]);
    qrToDataUrlMock.mockRejectedValueOnce(new Error('canvas_error'));
    qrToDataUrlMock.mockResolvedValueOnce('data:image/png;base64,iVBORw0KGgo=');

    render(
      <OwnerStaffManagementSection
        userEmail={ADMIN_EMAIL}
        currentUid="admin-1"
        userRole="admin"
        monetizationSettings={BASE_SETTINGS}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByText(/No se pudo generar la imagen del código QR Elite/i)
      ).toBeTruthy();
    });
    // Manual code remains visible even if QR image rendering fails
    expect(screen.getAllByText('ALBA-TEST-9988').length).toBeGreaterThan(0);

    const retryBtn = screen.getByRole('button', { name: /Reintentar imagen QR/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(
        screen.getByAltText('Código QR exclusivo Alba Fitness Elite')
      ).toBeTruthy();
    });
  });
});

describe('Control de acceso al generador de código QR Elite', () => {
  it('permite a la cuenta secundaria autorizada yersonluiskeinertorrealba@gmail.com generar QR sin exponer paneles de monetización', async () => {
    fetchAdminGymPassesMock.mockResolvedValue([]);
    createAdminGymPassMock.mockResolvedValue({
      code: 'ALBA-SEC1-2233-4455',
      label: 'Pase secundario',
      gymId: 'alba-hq',
      active: true,
      status: 'disponible',
    });

    render(
      <OwnerStaffManagementSection
        userEmail="yersonluiskeinertorrealba@gmail.com"
        currentUid="owner-2"
        userRole="user"
        monetizationSettings={BASE_SETTINGS}
      />
    );

    expect(screen.getByTestId('qr-generator-section')).toBeTruthy();
    expect(screen.queryByText(/Autorizar personal/i)).toBeNull();

    const submitBtn = screen.getByRole('button', { name: /Generar código QR Elite/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(createAdminGymPassMock).toHaveBeenCalledTimes(1);
    });
  });

  it('permite al personal autorizado con permiso canGenerateQr ver y usar el generador QR', async () => {
    fetchAdminGymPassesMock.mockResolvedValue([]);
    subscribeOwnUserControlAccessMock.mockImplementation(
      (_email: unknown, onChange: unknown, onStaffRecord?: unknown) => {
        (onChange as (allowed: boolean) => void)(true);
        if (typeof onStaffRecord === 'function') {
          (onStaffRecord as (rec: Record<string, unknown>) => void)({
            email: 'recepcion@albafitness.com',
            label: 'Recepción QR',
            active: true,
            status: 'active',
            permissions: {
              canManageMembers: false,
              canAssignRoutines: false,
              canScanQr: true,
              canGenerateQr: true,
              canManageBilling: false,
            },
          });
        }
        return () => {};
      }
    );

    render(
      <OwnerStaffManagementSection
        userEmail="recepcion@albafitness.com"
        currentUid="staff-qr-1"
        userRole="user"
        monetizationSettings={BASE_SETTINGS}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('qr-generator-section')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: /Generar código QR Elite/i })).toBeTruthy();
    expect(screen.queryByText(/Control de Usuarios/i)).toBeNull();
  });

  it('oculta el generador QR al personal autorizado que NO tiene canGenerateQr', async () => {
    subscribeOwnUserControlAccessMock.mockImplementation(
      (_email: unknown, onChange: unknown, onStaffRecord?: unknown) => {
        (onChange as (allowed: boolean) => void)(true);
        if (typeof onStaffRecord === 'function') {
          (onStaffRecord as (rec: Record<string, unknown>) => void)({
            email: 'miembros@albafitness.com',
            label: 'Solo Miembros',
            active: true,
            status: 'active',
            permissions: {
              canManageMembers: true,
              canAssignRoutines: false,
              canScanQr: true,
              canGenerateQr: false,
              canManageBilling: false,
            },
          });
        }
        return () => {};
      }
    );

    render(
      <OwnerStaffManagementSection
        userEmail="miembros@albafitness.com"
        currentUid="staff-members-1"
        userRole="user"
        monetizationSettings={BASE_SETTINGS}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Control de Usuarios/i)).toBeTruthy();
    });
    expect(screen.queryByTestId('qr-generator-section')).toBeNull();
    expect(fetchAdminGymPassesMock).not.toHaveBeenCalled();
  });

  it('bloquea completamente el generador QR para cuentas regulares o coaches sin autorización de personal', () => {
    subscribeOwnUserControlAccessMock.mockImplementation(
      (_email: unknown, onChange: unknown, onStaffRecord?: unknown) => {
        (onChange as (allowed: boolean) => void)(false);
        if (typeof onStaffRecord === 'function') {
          (onStaffRecord as (rec: null) => void)(null);
        }
        return () => {};
      }
    );

    const { container, rerender } = render(
      <OwnerStaffManagementSection
        userEmail="usuario.normal@gmail.com"
        currentUid="user-regular-1"
        userRole="user"
        monetizationSettings={BASE_SETTINGS}
      />
    );

    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('qr-generator-section')).toBeNull();
    expect(fetchAdminGymPassesMock).not.toHaveBeenCalled();

    rerender(
      <OwnerStaffManagementSection
        userEmail="coach.sin.permiso@gmail.com"
        currentUid="coach-regular-1"
        userRole="coach"
        monetizationSettings={BASE_SETTINGS}
      />
    );
    expect(screen.queryByTestId('qr-generator-section')).toBeNull();
    expect(fetchAdminGymPassesMock).not.toHaveBeenCalled();
  });
});

describe('QR Elite — Flujo completo de cuenta dueña con 2FA (MFA_REQUIRED)', () => {
  it('1) Dueña SIN 2FA activado: si el servidor responde MFA_REQUIRED, lo explica en español y lleva a Seguridad', async () => {
    const mfaErr = Object.assign(new Error('Se requiere verificación 2FA.'), {
      code: 'MFA_REQUIRED',
    });
    fetchAdminGymPassesMock.mockResolvedValue([]);
    createAdminGymPassMock.mockRejectedValue(mfaErr);
    const onOpenSecurity = vi.fn();

    render(
      <OwnerStaffManagementSection
        userEmail={ADMIN_EMAIL}
        currentUid="owner-no-2fa"
        userRole="admin"
        monetizationSettings={BASE_SETTINGS}
        mfaConfig={{
          userId: 'owner-no-2fa',
          enabled: false,
          totpEnabled: false,
          biometricEnabled: false,
          recoveryCodesRemaining: 0,
          requireOnSensitiveActions: true,
        }}
        onOpenSecurity={onOpenSecurity}
      />
    );

    const generateBtn = await screen.findByRole('button', { name: /Generar código QR Elite/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(
        screen.getAllByText(/activar la verificación en dos pasos \(2FA\) en Seguridad/i).length
      ).toBeGreaterThan(0);
    });

    const goSecurityBtn = screen.getByRole('button', { name: /Activar 2FA en Seguridad/i });
    fireEvent.click(goSecurityBtn);
    expect(onOpenSecurity).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('mock-mfa-challenge-modal')).toBeNull();
  });

  it('2) Dueña CON 2FA sin verificar: ante MFA_REQUIRED abre el modal 2FA y al verificar reintenta y genera el QR', async () => {
    const mfaErr = Object.assign(new Error('Se requiere verificación 2FA reciente.'), {
      code: 'MFA_REQUIRED',
    });
    fetchAdminGymPassesMock.mockResolvedValue([]);
    createAdminGymPassMock
      .mockRejectedValueOnce(mfaErr)
      .mockResolvedValueOnce({
        code: 'ALBA-2FA1-8899-7766',
        label: 'Recepción Verificada',
        gymId: 'alba-hq',
        active: true,
        status: 'disponible',
      });
    qrToDataUrlMock.mockResolvedValue('data:image/png;base64,iVBORw0KGgo=');

    render(
      <OwnerStaffManagementSection
        userEmail={ADMIN_EMAIL}
        currentUid="owner-2fa-unverified"
        userRole="admin"
        monetizationSettings={BASE_SETTINGS}
        mfaConfig={{
          userId: 'owner-2fa-unverified',
          enabled: true,
          totpEnabled: true,
          biometricEnabled: false,
          recoveryCodesRemaining: 5,
          requireOnSensitiveActions: true,
        }}
        onOpenSecurity={vi.fn()}
      />
    );

    const generateBtn = await screen.findByRole('button', { name: /Generar código QR Elite/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(screen.getByTestId('mock-mfa-challenge-modal')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirmar 2FA de prueba/i }));

    await waitFor(() => {
      expect(createAdminGymPassMock).toHaveBeenCalledTimes(2);
      expect(screen.getAllByText('ALBA-2FA1-8899-7766').length).toBeGreaterThan(0);
      expect(screen.getByAltText('Código QR exclusivo Alba Fitness Elite')).toBeTruthy();
    });
  });

  it('3) Dueña CON 2FA verificado: genera el pase QR Elite y muestra la imagen sin bloqueos', async () => {
    fetchAdminGymPassesMock.mockResolvedValue([]);
    createAdminGymPassMock.mockResolvedValue({
      code: 'ALBA-OK2F-3344-5566',
      label: 'Pase Directo 2FA',
      gymId: 'alba-hq',
      active: true,
      status: 'disponible',
    });
    qrToDataUrlMock.mockResolvedValue('data:image/png;base64,iVBORw0KGgo=');

    render(
      <OwnerStaffManagementSection
        userEmail={ADMIN_EMAIL}
        currentUid="owner-2fa-ok"
        userRole="admin"
        monetizationSettings={BASE_SETTINGS}
        mfaConfig={{
          userId: 'owner-2fa-ok',
          enabled: true,
          totpEnabled: true,
          biometricEnabled: false,
          recoveryCodesRemaining: 5,
          requireOnSensitiveActions: true,
        }}
        onOpenSecurity={vi.fn()}
      />
    );

    const generateBtn = await screen.findByRole('button', { name: /Generar código QR Elite/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(createAdminGymPassMock).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText('ALBA-OK2F-3344-5566').length).toBeGreaterThan(0);
      expect(screen.getByAltText('Código QR exclusivo Alba Fitness Elite')).toBeTruthy();
    });
    expect(screen.queryByTestId('mock-mfa-challenge-modal')).toBeNull();
  });
});

