// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import type { AppTab } from '../app/lazyViews';
import {
  getEnabledChannelsForTab,
  useTabScopedFirestoreSubscriptions,
  type TabScopedSubscribersApi,
} from '../app/useTabScopedFirestoreSubscriptions';
import {
  getActiveSharedSubscriptionKeys,
  getSharedSubscriptionRefCount,
  resetSharedSubscriptionsForTests,
  subscribeSharedChannel,
} from '../services/sharedFirestoreSubscriptions';
import {
  getActiveWebGLInstanceCount,
  getRegisteredWebGLSlotCount,
  isConstrained3DDevice,
  isLowCpuDevice,
  isLowMemoryDevice,
  isMobile3DViewport,
  prefersReducedMotion3D,
  resetWebGLGuardForTests,
} from './webglContextGuard';

// ---------------------------------------------------------------------------
// Mock Three.js + RoomEnvironment + OrbitControls + EquipmentRig so we can
// deterministically inspect WebGLRenderer creation, pixelRatio, shadows,
// visibilitychange pause, single-instance concurrency, and dispose/forceContextLoss.
// ---------------------------------------------------------------------------
interface MockRendererRecord {
  pixelRatio: number;
  shadowMap: { enabled: boolean; type: number };
  dispose: ReturnType<typeof vi.fn>;
  forceContextLoss: ReturnType<typeof vi.fn>;
  render: ReturnType<typeof vi.fn>;
  setPixelRatio: ReturnType<typeof vi.fn>;
  setSize: ReturnType<typeof vi.fn>;
  domElement: HTMLCanvasElement;
}

const rendererTelemetry = vi.hoisted(() => ({
  created: [] as MockRendererRecord[],
  liveCount: 0,
  maxConcurrentLive: 0,
}));

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');

  class MockWebGLRenderer {
    domElement: HTMLCanvasElement;
    shadowMap = { enabled: false, type: 0 };
    outputColorSpace = '';
    toneMapping = 0;
    toneMappingExposure = 1;
    pixelRatio = 1;
    renderLists = { dispose: vi.fn() };
    private isDisposed = false;

    setPixelRatio = vi.fn((dpr: number) => {
      this.pixelRatio = dpr;
    });
    setSize = vi.fn();
    render = vi.fn();
    getContext = vi.fn(() => ({
      getExtension: () => null,
      getParameter: () => '',
    }));
    dispose = vi.fn(() => {
      if (!this.isDisposed) {
        this.isDisposed = true;
        rendererTelemetry.liveCount = Math.max(0, rendererTelemetry.liveCount - 1);
      }
    });
    forceContextLoss = vi.fn();

    constructor() {
      this.domElement = document.createElement('canvas');
      rendererTelemetry.liveCount += 1;
      rendererTelemetry.maxConcurrentLive = Math.max(
        rendererTelemetry.maxConcurrentLive,
        rendererTelemetry.liveCount
      );
      rendererTelemetry.created.push(this as unknown as MockRendererRecord);
    }
  }

  class MockPMREMGenerator {
    fromScene = vi.fn(() => ({ texture: {}, dispose: vi.fn() }));
    dispose = vi.fn();
  }

  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
    PMREMGenerator: MockPMREMGenerator,
  };
});

vi.mock('three/examples/jsm/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: class MockRoomEnvironment {
    dispose = vi.fn();
  },
}));

vi.mock('three/examples/jsm/controls/OrbitControls.js', () => ({
  OrbitControls: class MockOrbitControls {
    target = { set: vi.fn() };
    enableDamping = false;
    dampingFactor = 0;
    enableZoom = false;
    enablePan = false;
    minPolarAngle = 0;
    maxPolarAngle = 0;
    update = vi.fn();
    dispose = vi.fn();
  },
}));

vi.mock('./threeEquipmentRig', async () => {
  const THREE = await vi.importActual<typeof import('three')>('three');
  return {
    createThreeEquipmentRig: () => ({
      root: new THREE.Group(),
      update: vi.fn(),
      dispose: vi.fn(),
    }),
  };
});

import { AlbaMascot3D } from '../components/AlbaMascot3D';
import { AlbaMascot3DCanvas } from '../components/AlbaMascot3DCanvas';

// ---------------------------------------------------------------------------
// Helpers to control device capability / viewport / visibility mocks safely
// ---------------------------------------------------------------------------
function setNavigatorHardware(opts: { deviceMemory?: number; hardwareConcurrency?: number }) {
  if ('deviceMemory' in opts) {
    Object.defineProperty(navigator, 'deviceMemory', {
      configurable: true,
      value: opts.deviceMemory,
    });
  }
  if ('hardwareConcurrency' in opts) {
    Object.defineProperty(navigator, 'hardwareConcurrency', {
      configurable: true,
      value: opts.hardwareConcurrency,
    });
  }
}

function setMatchMediaMock(opts: { reducedMotion?: boolean; coarsePointer?: boolean }) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches:
        query.includes('prefers-reduced-motion')
          ? Boolean(opts.reducedMotion)
          : query.includes('pointer: coarse')
            ? Boolean(opts.coarsePointer)
            : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

function setDocumentVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

// ---------------------------------------------------------------------------
// 1. Firestore listener lifecycle, tab scoping, shared hub & limit() audit
// ---------------------------------------------------------------------------
describe('Sección C — Escuchas Firestore acotadas por pestaña y compartidas', () => {
  afterEach(() => {
    cleanup();
    resetSharedSubscriptionsForTests();
  });

  function createTrackedSubscribersMock() {
    const active = new Map<string, number>();
    const totalSubCalls = new Map<string, number>();
    const totalUnsubCalls = new Map<string, number>();

    const makeSub = (name: string) =>
      vi.fn(() => {
        active.set(name, (active.get(name) || 0) + 1);
        totalSubCalls.set(name, (totalSubCalls.get(name) || 0) + 1);
        let closed = false;
        return () => {
          if (closed) return;
          closed = true;
          const next = (active.get(name) || 0) - 1;
          if (next <= 0) active.delete(name);
          else active.set(name, next);
          totalUnsubCalls.set(name, (totalUnsubCalls.get(name) || 0) + 1);
        };
      });

    const api: TabScopedSubscribersApi = {
      subscribeUserProfile: makeSub('userProfile') as unknown as TabScopedSubscribersApi['subscribeUserProfile'],
      subscribeMonetizationSettings: makeSub('monetizationSettings') as unknown as TabScopedSubscribersApi['subscribeMonetizationSettings'],
      subscribeMyAdRewardClaims: makeSub('myAdRewardClaims') as unknown as TabScopedSubscribersApi['subscribeMyAdRewardClaims'],
      subscribeNotifications: makeSub('notifications') as unknown as TabScopedSubscribersApi['subscribeNotifications'],
      subscribeUserConversations: makeSub('userConversations') as unknown as TabScopedSubscribersApi['subscribeUserConversations'],
      subscribeSecurityMfa: makeSub('securityMfa') as unknown as TabScopedSubscribersApi['subscribeSecurityMfa'],
      subscribeAttendance: makeSub('attendance') as unknown as TabScopedSubscribersApi['subscribeAttendance'],
      subscribeRoutines: makeSub('routines') as unknown as TabScopedSubscribersApi['subscribeRoutines'],
      subscribeTrainingPrograms: makeSub('trainingPrograms') as unknown as TabScopedSubscribersApi['subscribeTrainingPrograms'],
      subscribeWeights: makeSub('weights') as unknown as TabScopedSubscribersApi['subscribeWeights'],
      subscribeLiftLogs: makeSub('liftLogs') as unknown as TabScopedSubscribersApi['subscribeLiftLogs'],
      subscribeNutritionLogs: makeSub('nutritionLogs') as unknown as TabScopedSubscribersApi['subscribeNutritionLogs'],
      subscribeCoachMemory: makeSub('coachMemory') as unknown as TabScopedSubscribersApi['subscribeCoachMemory'],
      subscribeCoachThreads: makeSub('coachThreads') as unknown as TabScopedSubscribersApi['subscribeCoachThreads'],
      subscribeCoachLibrary: makeSub('coachLibrary') as unknown as TabScopedSubscribersApi['subscribeCoachLibrary'],
      subscribeAllPublicProfiles: makeSub('allPublicProfiles') as unknown as TabScopedSubscribersApi['subscribeAllPublicProfiles'],
      subscribeAllFollows: makeSub('allFollows') as unknown as TabScopedSubscribersApi['subscribeAllFollows'],
      subscribeBlockedUsers: makeSub('blockedUsers') as unknown as TabScopedSubscribersApi['subscribeBlockedUsers'],
      subscribeActiveStories: makeSub('activeStories') as unknown as TabScopedSubscribersApi['subscribeActiveStories'],
      subscribeUserHighlights: makeSub('userHighlights') as unknown as TabScopedSubscribersApi['subscribeUserHighlights'],
      subscribeCommunityPosts: makeSub('communityPosts') as unknown as TabScopedSubscribersApi['subscribeCommunityPosts'],
      ensureDefaultAlbaGym: vi.fn(async () => {}) as unknown as TabScopedSubscribersApi['ensureDefaultAlbaGym'],
    };

    return { active, totalSubCalls, totalUnsubCalls, api };
  }

  const noop = () => {};

  const SubscriptionsHarness: React.FC<{
    activeTab: AppTab;
    keepTrainingLive?: boolean;
    subscribers: TabScopedSubscribersApi;
  }> = ({ activeTab, keepTrainingLive = false, subscribers }) => {
    useTabScopedFirestoreSubscriptions({
      uid: 'user-1',
      userEmail: 'athlete@alba.test',
      ready: true,
      hasProfile: true,
      canViewProPosts: true,
      activeTab,
      keepTrainingLive,
      setProfile: noop,
      setLogs: noop,
      setRoutines: noop,
      setTrainingPrograms: noop,
      setCoachMemory: noop,
      setCoachThreads: noop,
      setCoachLibrary: noop,
      setNotifications: noop,
      setNotificationsLoaded: noop,
      setUserConversations: noop,
      setWeights: noop,
      setLiftLogs: noop,
      setNutritionLogs: noop,
      setMfaConfig: noop,
      setMfaLoaded: noop,
      setMfaUnlocked: noop,
      setMonetizationSettings: noop,
      setAllPublicProfiles: noop,
      setAllFollows: noop,
      setBlockedUsers: noop,
      setActiveStories: noop,
      setMyHighlights: noop,
      setAdRewardClaims: noop,
      setPosts: noop,
      setLoadingPosts: noop,
      subscribers,
    });
    return null;
  };

  it('al salir de una pestaña cancela todas sus escuchas específicas y mantiene solo las globales compartidas', () => {
    const tracker = createTrackedSubscribersMock();

    const { rerender, unmount } = render(
      <SubscriptionsHarness activeTab="community" subscribers={tracker.api} />
    );

    // En community están activas las sociales y ninguna de entrenamiento/coach
    expect(tracker.active.has('communityPosts')).toBe(true);
    expect(tracker.active.has('activeStories')).toBe(true);
    expect(tracker.active.has('userHighlights')).toBe(true);
    expect(tracker.active.has('allPublicProfiles')).toBe(true);
    expect(tracker.active.has('allFollows')).toBe(true);
    expect(tracker.active.has('blockedUsers')).toBe(true);
    expect(tracker.active.has('routines')).toBe(false);
    expect(tracker.active.has('coachThreads')).toBe(false);

    // Al cambiar a notifications, TODAS las escuchas de community se cancelan
    rerender(<SubscriptionsHarness activeTab="notifications" subscribers={tracker.api} />);

    expect(tracker.active.has('communityPosts')).toBe(false);
    expect(tracker.active.has('activeStories')).toBe(false);
    expect(tracker.active.has('userHighlights')).toBe(false);
    expect(tracker.active.has('allPublicProfiles')).toBe(false);
    expect(tracker.active.has('allFollows')).toBe(false);
    expect(tracker.active.has('blockedUsers')).toBe(false);
    expect(tracker.active.has('liftLogs')).toBe(false);

    // Notificaciones y conversaciones no leídas siguen activas con 1 sola suscripción cada una
    expect(tracker.active.get('notifications')).toBe(1);
    expect(tracker.active.get('userConversations')).toBe(1);
    expect(tracker.totalSubCalls.get('notifications')).toBe(1);
    expect(tracker.totalSubCalls.get('userConversations')).toBe(1);

    // Al desmontar por completo no queda ni una sola escucha activa
    unmount();
    expect(tracker.active.size).toBe(0);
  });

  it('preserva todas las escuchas de entrenamiento mientras hay una sesión activa en segundo plano', () => {
    const tracker = createTrackedSubscribersMock();

    const { rerender, unmount } = render(
      <SubscriptionsHarness
        activeTab="training"
        keepTrainingLive={true}
        subscribers={tracker.api}
      />
    );

    expect(tracker.active.has('routines')).toBe(true);
    expect(tracker.active.has('trainingPrograms')).toBe(true);
    expect(tracker.active.has('coachThreads')).toBe(true);
    expect(tracker.active.has('coachLibrary')).toBe(true);
    expect(tracker.active.has('liftLogs')).toBe(true);

    // Cambiar a messages con sesión activa NO corta ninguna escucha de la sesión
    rerender(
      <SubscriptionsHarness
        activeTab="messages"
        keepTrainingLive={true}
        subscribers={tracker.api}
      />
    );

    expect(tracker.active.has('attendance')).toBe(true);
    expect(tracker.active.has('routines')).toBe(true);
    expect(tracker.active.has('weights')).toBe(true);
    expect(tracker.active.has('trainingPrograms')).toBe(true);
    expect(tracker.active.has('coachMemory')).toBe(true);
    expect(tracker.active.has('liftLogs')).toBe(true);
    expect(tracker.active.has('nutritionLogs')).toBe(true);
    expect(tracker.active.has('coachThreads')).toBe(true);
    expect(tracker.active.has('coachLibrary')).toBe(true);

    // Al terminar la sesión fuera de Entrenamiento, las escuchas exclusivas se cierran de inmediato
    rerender(
      <SubscriptionsHarness
        activeTab="messages"
        keepTrainingLive={false}
        subscribers={tracker.api}
      />
    );

    expect(tracker.active.has('routines')).toBe(false);
    expect(tracker.active.has('trainingPrograms')).toBe(false);
    expect(tracker.active.has('coachThreads')).toBe(false);
    expect(tracker.active.has('coachLibrary')).toBe(false);
    expect(tracker.active.has('liftLogs')).toBe(false);
    expect(tracker.active.has('nutritionLogs')).toBe(false);
    // Solo siguen activas las de messages + globales
    expect(tracker.active.has('allPublicProfiles')).toBe(true);
    expect(tracker.active.has('userConversations')).toBe(true);
    expect(tracker.active.has('notifications')).toBe(true);

    unmount();
    expect(tracker.active.size).toBe(0);
  });

  it('comparte una sola escucha onSnapshot entre múltiples consumidores y se cancela al desmontar el último', () => {
    let sourceAttachCount = 0;
    let sourceUnsubCount = 0;
    const captured: { emit: ((items: string[]) => void) | null } = { emit: null };

    const attach = (emit: (items: string[]) => void) => {
      sourceAttachCount += 1;
      captured.emit = emit;
      return () => {
        sourceUnsubCount += 1;
      };
    };

    const consumerA = vi.fn();
    const consumerB = vi.fn();
    const consumerC = vi.fn();

    const unsubA = subscribeSharedChannel('nutritionLogs:u1', attach, consumerA);
    const unsubB = subscribeSharedChannel('nutritionLogs:u1', attach, consumerB);

    expect(sourceAttachCount).toBe(1);
    expect(getSharedSubscriptionRefCount('nutritionLogs:u1')).toBe(2);

    captured.emit?.(['meal-1', 'meal-2']);
    expect(consumerA).toHaveBeenCalledWith(['meal-1', 'meal-2']);
    expect(consumerB).toHaveBeenCalledWith(['meal-1', 'meal-2']);

    // Un tercer consumidor que se suscribe después recibe el último snapshot sin abrir otro onSnapshot
    const unsubC = subscribeSharedChannel('nutritionLogs:u1', attach, consumerC);
    expect(sourceAttachCount).toBe(1);
    expect(consumerC).toHaveBeenCalledWith(['meal-1', 'meal-2']);
    expect(getSharedSubscriptionRefCount('nutritionLogs:u1')).toBe(3);

    unsubA();
    unsubB();
    expect(sourceUnsubCount).toBe(0);
    expect(getSharedSubscriptionRefCount('nutritionLogs:u1')).toBe(1);

    unsubC();
    expect(sourceUnsubCount).toBe(1);
    expect(getActiveSharedSubscriptionKeys()).toEqual([]);
  });

  it('garantiza que ninguna consulta de colección onSnapshot en src/services carezca de limit()', () => {
    const servicesDir = path.resolve(process.cwd(), 'src/services');
    const walk = (dir: string, acc: string[] = []): string[] => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, acc);
        else if (full.endsWith('.ts') && !full.endsWith('.test.ts')) acc.push(full);
      }
      return acc;
    };

    const unbounded: string[] = [];
    let totalOnSnapshot = 0;

    for (const file of walk(servicesDir)) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        if (!/\bonSnapshot\s*\(/.test(line)) return;
        totalOnSnapshot += 1;
        const ctx = lines.slice(Math.max(0, idx - 16), Math.min(lines.length, idx + 6)).join('\n');
        const isSingleDoc = /\bdoc\s*\(/.test(ctx) && !/\bcollection\s*\(/.test(ctx);
        const hasLimit = /\blimit\s*\(/.test(ctx);
        if (!isSingleDoc && !hasLimit) {
          unbounded.push(`${path.relative(process.cwd(), file)}:${idx + 1}`);
        }
      });
    }

    expect(totalOnSnapshot).toBe(45);
    expect(unbounded).toEqual([]);
  });

  it('confirma conteos exactos de canales del shell por pestaña', () => {
    expect(getEnabledChannelsForTab('home', false).size).toBe(12);
    expect(getEnabledChannelsForTab('training', false).size).toBe(14);
    expect(getEnabledChannelsForTab('nutrition', false).size).toBe(9);
    expect(getEnabledChannelsForTab('progress', false).size).toBe(10);
    expect(getEnabledChannelsForTab('community', false).size).toBe(13);
    expect(getEnabledChannelsForTab('messages', false).size).toBe(8);
    expect(getEnabledChannelsForTab('notifications', false).size).toBe(6);
    expect(getEnabledChannelsForTab('profile', false).size).toBe(14);
    expect(getEnabledChannelsForTab('settings_hub', false).size).toBe(7);
  });
});

// ---------------------------------------------------------------------------
// 2. 3D Mascot: constrained devices, mobile limits, visibilitychange,
//    strict single active WebGL instance, and dispose() + forceContextLoss().
// ---------------------------------------------------------------------------
describe('Sección C — Mascota 3D (guardias de dispositivo, WebGL único y limpieza)', () => {
  const originalInnerWidth = window.innerWidth;
  const originalDpr = window.devicePixelRatio;
  let rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];
  let nextRafId = 1;
  let cancelRafSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    rendererTelemetry.created = [];
    rendererTelemetry.liveCount = 0;
    rendererTelemetry.maxConcurrentLive = 0;
    resetWebGLGuardForTests();

    setNavigatorHardware({ deviceMemory: 8, hardwareConcurrency: 8 });
    setMatchMediaMock({ reducedMotion: false, coarsePointer: false });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2 });
    setDocumentVisibility('visible');

    rafQueue = [];
    nextRafId = 1;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    });
    cancelRafSpy = vi.fn((id: number) => {
      rafQueue = rafQueue.filter((item) => item.id !== id);
    });
    vi.stubGlobal('cancelAnimationFrame', cancelRafSpy);
  });

  afterEach(() => {
    cleanup();
    resetWebGLGuardForTests();
    vi.unstubAllGlobals();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: originalDpr });
  });

  it('no inicializa WebGL cuando navigator.deviceMemory <= 4 y muestra imagen estática', () => {
    setNavigatorHardware({ deviceMemory: 4, hardwareConcurrency: 8 });
    expect(isLowMemoryDevice()).toBe(true);
    expect(isConstrained3DDevice()).toBe(true);

    render(<AlbaMascot3D pose="idle" compact ariaLabel="Mascota Alba" />);

    const fallback = screen.getByTestId('alba-3d-low-memory-fallback');
    expect(fallback).toBeTruthy();
    expect(fallback.querySelector('img')).toBeTruthy();
    expect(rendererTelemetry.created.length).toBe(0);
    expect(getActiveWebGLInstanceCount()).toBe(0);
  });

  it('no inicializa WebGL cuando navigator.hardwareConcurrency <= 4', () => {
    setNavigatorHardware({ deviceMemory: 8, hardwareConcurrency: 4 });
    expect(isLowMemoryDevice()).toBe(false);
    expect(isLowCpuDevice()).toBe(true);
    expect(isConstrained3DDevice()).toBe(true);

    render(<AlbaMascot3D pose="greeting" ariaLabel="Alba Coach" />);

    expect(screen.getByTestId('alba-3d-low-memory-fallback')).toBeTruthy();
    expect(rendererTelemetry.created.length).toBe(0);
    expect(getActiveWebGLInstanceCount()).toBe(0);
  });

  it('no inicializa WebGL cuando prefers-reduced-motion: reduce está activo', () => {
    setNavigatorHardware({ deviceMemory: 8, hardwareConcurrency: 8 });
    setMatchMediaMock({ reducedMotion: true, coarsePointer: false });
    expect(prefersReducedMotion3D()).toBe(true);
    expect(isConstrained3DDevice()).toBe(true);

    render(<AlbaMascot3D pose="cheering" compact ariaLabel="Alba Reducida" />);

    expect(screen.getByTestId('alba-3d-low-memory-fallback')).toBeTruthy();
    expect(rendererTelemetry.created.length).toBe(0);
    expect(getActiveWebGLInstanceCount()).toBe(0);
  });

  it('nunca permite dos instancias WebGL activas simultáneas y libera la cedida con dispose + forceContextLoss', async () => {
    const { rerender, unmount } = render(
      <div>
        <AlbaMascot3D pose="idle" compact ariaLabel="Coach fondo" />
      </div>
    );

    await waitFor(() => {
      expect(getActiveWebGLInstanceCount()).toBe(1);
    });
    expect(rendererTelemetry.created.length).toBe(1);
    expect(rendererTelemetry.maxConcurrentLive).toBe(1);

    // Ahora se monta una segunda instancia de mayor prioridad (interactive modal)
    rerender(
      <div>
        <AlbaMascot3D pose="idle" compact ariaLabel="Coach fondo" />
        <AlbaMascot3D pose="motivation" interactive ariaLabel="Visor interactivo" />
      </div>
    );

    await waitFor(() => {
      expect(rendererTelemetry.created.length).toBe(2);
      expect(getActiveWebGLInstanceCount()).toBe(1);
    });

    // La primera instancia tuvo que desmontarse liberando GPU antes/al ceder el slot
    expect(rendererTelemetry.created[0].dispose).toHaveBeenCalledTimes(1);
    expect(rendererTelemetry.created[0].forceContextLoss).toHaveBeenCalledTimes(1);
    expect(rendererTelemetry.maxConcurrentLive).toBe(1);
    expect(getActiveWebGLInstanceCount()).toBe(1);
    expect(screen.getByTestId('alba-3d-slot-standby')).toBeTruthy();

    // Al desmontar todo, también se libera la segunda instancia con dispose + forceContextLoss
    unmount();
    expect(rendererTelemetry.created[1].dispose).toHaveBeenCalledTimes(1);
    expect(rendererTelemetry.created[1].forceContextLoss).toHaveBeenCalledTimes(1);
    expect(getActiveWebGLInstanceCount()).toBe(0);
    expect(getRegisteredWebGLSlotCount()).toBe(0);
  });

  it('en móvil limita pixelRatio a <= 1.5, desactiva sombras, pausa con visibilitychange y libera al desmontar', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 3 });
    setMatchMediaMock({ reducedMotion: false, coarsePointer: true });
    expect(isMobile3DViewport()).toBe(true);

    const { unmount } = render(
      <AlbaMascot3DCanvas
        slotId="mobile-slot-1"
        pose="idle"
        phase={0}
        interactive={true}
        compact={false}
        cameraAngle="three_quarter"
        exerciseSpec={null}
        paused={false}
        loop={true}
        playbackSpeed={1}
        restartSignal={0}
        controlledProgress01={null}
        onWebGLFailed={vi.fn()}
        ariaLabel="Visor móvil"
      />
    );

    expect(rendererTelemetry.created.length).toBe(1);
    const renderer = rendererTelemetry.created[0];
    expect(renderer.pixelRatio).toBeLessThanOrEqual(1.5);
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(rafQueue.length).toBe(1);

    // Ocultar pestaña -> pausa inmediata y cancelAnimationFrame
    act(() => {
      setDocumentVisibility('hidden');
    });
    expect(cancelRafSpy).toHaveBeenCalled();
    expect(rafQueue.length).toBe(0);

    // Volver a visible -> reanuda el bucle
    act(() => {
      setDocumentVisibility('visible');
    });
    expect(rafQueue.length).toBe(1);

    // Al desmontar -> dispose() + forceContextLoss() + 0 instancias vivas
    unmount();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(getActiveWebGLInstanceCount()).toBe(0);
  });
});
