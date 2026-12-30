// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { GymPass, MonetizationSettings, UserProfile } from '../../src/types';

let mockIsOnline = true;

vi.mock('../../src/hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => mockIsOnline,
}));

const registerWithEmailPasswordMock = vi.fn();
const signInWithEmailPasswordMock = vi.fn();
const signInWithGmailMock = vi.fn();
const sendPasswordResetForEmailMock = vi.fn();
const completeGmailRedirectMock = vi.fn(async () => null);

vi.mock('../../src/firebase', () => ({
  auth: { currentUser: null },
  authErrorToSpanish: (err: unknown) => (err instanceof Error ? err.message : 'Error'),
  completeGmailRedirect: () => completeGmailRedirectMock(),
  registerWithEmailPassword: (...args: unknown[]) => registerWithEmailPasswordMock(...args),
  sendPasswordResetForEmail: (...args: unknown[]) => sendPasswordResetForEmailMock(...args),
  signInWithEmailPassword: (...args: unknown[]) => signInWithEmailPasswordMock(...args),
  signInWithGmail: (...args: unknown[]) => signInWithGmailMock(...args),
}));

const redeemEliteQrPassMock = vi.fn();
const toggleFollowUserMock = vi.fn();

vi.mock('../../src/services/gymService', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/gymService')>(
    '../../src/services/gymService'
  );
  return {
    ...actual,
    redeemEliteQrPass: (...args: unknown[]) => redeemEliteQrPassMock(...args),
    toggleFollowUser: (...args: unknown[]) => toggleFollowUserMock(...args),
    ensureUserProfile: vi.fn(async () => {}),
  };
});

const qrToDataUrlMock = vi.fn(async (..._args: unknown[]) => 'data:image/png;base64,iVBORw0KGgo=');
vi.mock('qrcode', () => ({
  toDataURL: (...args: unknown[]) => qrToDataUrlMock(...args),
}));

import { AuthScreen } from '../../src/components/AuthScreen';
import { AuthAndSecurityGates } from '../../src/components/app/AuthAndSecurityGates';
import { EliteMemberPassCard } from '../../src/components/EliteMemberPassCard';
import { MembershipModal } from '../../src/components/MembershipModal';
import { OwnerQrGeneratorCard } from '../../src/components/owner/OwnerQrGeneratorCard';
import { TrainingStatusBanners } from '../../src/components/routines/TrainingStatusBanners';
import { CommunityStatusBanner } from '../../src/components/social/CommunityStatusBanner';
import { FutureIntegrationsReadinessCard } from '../../src/components/progress/FutureIntegrationsReadinessCard';
import {
  findPrimaryValidGymPass,
  renderQrToDataUrl,
} from '../../src/utils/qrCodeRenderer';

const BASE_PROFILE: UserProfile = {
  uid: 'u-audit-1',
  displayName: 'Yerson Alba',
  username: 'yerson_alba',
  goal: 'hypertrophy',
  level: 'intermediate',
  weeklyTargetDays: 4,
  membershipTier: 'promedio',
  role: 'user',
  inactivityThresholdDays: 3,
  notificationsEnabled: true,
  reminderHour: '18:00',
  lastAttendanceDate: '',
};

const BASE_SETTINGS: MonetizationSettings = {
  adsEnabled: true,
  adTitle: 'Alba',
  adDescription: 'Desc',
  adCtaText: 'Ver',
  adTargetUrl: '',
  proPriceUsd: 7.99,
  proCheckoutUrl: '',
};

beforeEach(() => {
  mockIsOnline = true;
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('Pruebas de regresión — Auditoría Alba Fitness', () => {
  it('QR-1: renderQrToDataUrl funciona cuando qrcode solo expone toDataURL en namespace ESM y EliteMemberPassCard muestra la imagen', async () => {
    const url = await renderQrToDataUrl('ALBA-TEST-1111-2222');
    expect(url).toContain('data:image/png');

    render(
      <EliteMemberPassCard
        uid="u-elite-99"
        displayName="Atleta Elite"
        userEmail="elite@alba.app"
        tier="elite"
        isVerified
        proPrice="7.99"
        proExpired={false}
        onOpenMembership={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByAltText(/Código QR de pase Elite/i)).toBeTruthy();
    });
  });

  it('QR-2: findPrimaryValidGymPass ignora pases expirados o utilizados y OwnerQrGeneratorCard bloquea generación sin conexión', () => {
    const now = Date.now();
    const passes: GymPass[] = [
      {
        code: 'ALBA-EXP1-0000-0000',
        label: 'Expirado',
        active: true,
        status: 'disponible',
        expiresAt: now - 60_000,
      },
      {
        code: 'ALBA-USED-0000-0000',
        label: 'Usado',
        active: true,
        status: 'utilizado',
        expiresAt: now + 60_000,
      },
      {
        code: 'ALBA-OK99-1234-5678',
        label: 'Vigente',
        active: true,
        status: 'disponible',
        expiresAt: now + 3_600_000,
      },
    ];

    const primary = findPrimaryValidGymPass(passes, now);
    expect(primary?.code).toBe('ALBA-OK99-1234-5678');

    render(
      <OwnerQrGeneratorCard
        isAdmin
        isQrOwner
        isOnline={false}
        loadingPasses={false}
        primaryActivePass={primary}
        activeQrDataUrl="data:image/png;base64,abc"
        qrRenderError=""
        qrPassError=""
        qrPassNotice=""
        copiedCode={false}
        newPassLabel="Recepción"
        passGymId="alba-hq"
        passExpiryHours="72"
        passSingleUse
        creatingPass={false}
        togglingPassCode={null}
        gyms={[]}
        gymPasses={passes}
        onRetryQrImage={vi.fn()}
        onCopyCode={vi.fn()}
        onChangeLabel={vi.fn()}
        onChangeGymId={vi.fn()}
        onChangeExpiryHours={vi.fn()}
        onChangeSingleUse={vi.fn()}
        onCreatePass={vi.fn()}
        onTogglePass={vi.fn()}
      />
    );

    expect(screen.getByTestId('qr-generator-offline-banner')).toBeTruthy();
    const btn = screen.getByRole('button', { name: /Generar código QR Elite/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('QR-3: MembershipModal bloquea el canje QR sin conexión sin llamar al backend ni activar cooldown', async () => {
    mockIsOnline = false;

    render(
      <MembershipModal
        isOpen
        initialTab="qr"
        profile={BASE_PROFILE}
        settings={BASE_SETTINGS}
        onClose={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/ALBA-XXXX-XXXX-XXXX/i);
    fireEvent.change(input, { target: { value: 'ALBA-1111-2222-3333' } });
    const submitBtn = screen.getByRole('button', { name: /^Validar$/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/sin conexión/i);
    });
    expect(redeemEliteQrPassMock).not.toHaveBeenCalled();
  });

  it('REG-1: AuthScreen rechaza nombres con solo espacios en registro y muestra aviso offline cuando no hay conexión', async () => {
    const { rerender } = render(<AuthScreen />);

    fireEvent.click(screen.getByRole('button', { name: /Correo y contraseña/i }));
    fireEvent.click(screen.getByRole('button', { name: /Crear cuenta nueva/i }));

    fireEvent.change(screen.getByPlaceholderText(/Tu nombre completo/i), {
      target: { value: '   ' },
    });
    fireEvent.change(screen.getByPlaceholderText(/tu\.correo@ejemplo\.com/i), {
      target: { value: 'atleta@alba.app' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Contraseña/i), {
      target: { value: '123456' },
    });

    fireEvent.submit(screen.getByRole('button', { name: /Registrarme/i }).closest('form')!);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/mínimo 2 caracteres/i);
    });
    expect(registerWithEmailPasswordMock).not.toHaveBeenCalled();

    mockIsOnline = false;
    rerender(<AuthScreen />);
    expect(screen.getByTestId('auth-offline-banner')).toBeTruthy();
  });

  it('REG-2: AuthAndSecurityGates muestra aviso offline y deshabilita verificación de correo sin conexión', () => {
    mockIsOnline = false;

    render(
      <AuthAndSecurityGates
        authReady
        user={{ uid: 'u-1', email: 'test@alba.app', reload: vi.fn() } as never}
        emailVerifiedFlag={false}
        setEmailVerifiedFlag={vi.fn()}
        setProfileReady={vi.fn()}
        verificationFeedback=""
        setVerificationFeedback={vi.fn()}
        resendingVerification={false}
        setResendingVerification={vi.fn()}
        profile={null}
        profileError=""
        setProfileError={vi.fn()}
        mfaLoaded={false}
        mfaConfig={{
          userId: 'u-1',
          enabled: false,
          totpEnabled: false,
          biometricEnabled: false,
          recoveryCodesRemaining: 0,
          requireOnSensitiveActions: true,
        }}
        mfaUnlocked={false}
        setMfaUnlocked={vi.fn()}
      />
    );

    expect(screen.getByTestId('email-verify-offline-banner')).toBeTruthy();
    const verifyBtn = screen.getByRole('button', {
      name: /Ya verifiqué mi correo/i,
    }) as HTMLButtonElement;
    expect(verifyBtn.disabled).toBe(true);
  });

  it('ENT-1: TrainingStatusBanners muestra banner de modo sin conexión cuando isOnline=false', () => {
    render(
      <TrainingStatusBanners
        isOnline={false}
        actionNotice=""
        actionError=""
        onDismissNotice={vi.fn()}
        onDismissError={vi.fn()}
      />
    );

    expect(screen.getByTestId('training-offline-banner')).toBeTruthy();
    expect(screen.getByTestId('training-offline-banner').textContent).toMatch(/cola local/i);
  });

  it('COM-1: CommunityStatusBanner muestra banner offline cuando isOnline=false y se oculta con conexión', () => {
    const { rerender } = render(<CommunityStatusBanner isOnline={false} />);
    expect(screen.getByTestId('community-offline-banner')).toBeTruthy();

    rerender(<CommunityStatusBanner isOnline={true} />);
    expect(screen.queryByTestId('community-offline-banner')).toBeNull();
  });

  it('SIM-1: FutureIntegrationsReadinessCard oculta relojes Próximamente y CSV simulado, mostrando solo micronutrientes reales', () => {
    render(<FutureIntegrationsReadinessCard nutritionLogs={[]} />);
    expect(screen.getByText(/Micronutrientes clave/i)).toBeTruthy();
    expect(screen.queryByText(/Relojes y anillos/i)).toBeNull();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();
    expect(screen.queryByText(/Validar formato CSV/i)).toBeNull();
  });
});
