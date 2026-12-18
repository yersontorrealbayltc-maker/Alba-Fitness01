import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { Timestamp } from 'firebase-admin/firestore';
import {
  changeUserMembershipOnServer,
  createFirestoreAccountAdapter,
  deleteUserAccountCompletions,
  exportUserAccountData,
  extractQrPassCodeServer,
} from '../../server/accountService';
import {
  buildSafePubMedQuery,
  extractEnglishScientificKeywords,
  extractVerifiedGeminiGroundingSources,
  parsePubMedSummaryResponse,
  sanitizeExternalHttpUrl,
  searchPubMedSafely,
} from '../../server/scientificSourcesService';

// --- Mocked Firestore & Auth for accountService ---
type DocStore = Map<string, Record<string, unknown>>;

function makeSnap(id: string, data: Record<string, unknown> | undefined) {
  return {
    id,
    exists: data !== undefined,
    data: () => data,
    ref: { path: id },
  };
}

function createMockFirestore(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store: DocStore = new Map(Object.entries(initialDocs));
  const deletedPaths: string[] = [];
  const batchDeletedRefs: string[] = [];

  const getSubDocs = (prefix: string) => {
    const docs: Array<{ id: string; ref: { path: string }; data: () => Record<string, unknown> }> = [];
    for (const [k, v] of store.entries()) {
      if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
        const id = k.slice(prefix.length);
        docs.push({
          id,
          ref: { path: k },
          data: () => v,
        });
      }
    }
    return { empty: docs.length === 0, docs };
  };

  const makeDocRef = (path: string): any => ({
    path,
    id: path.split('/').pop(),
    get: async () => makeSnap(path.split('/').pop() || '', store.get(path)),
    set: async (data: Record<string, unknown>) => {
      store.set(path, data);
    },
    update: async (data: Record<string, unknown>) => {
      const cur = store.get(path) || {};
      store.set(path, { ...cur, ...data });
    },
    collection: (sub: string) => ({
      get: async () => getSubDocs(`${path}/${sub}/`),
      doc: (id: string) => makeDocRef(`${path}/${sub}/${id}`),
    }),
  });

  const db: any = {
    collection: (col: string) => ({
      doc: (id: string) => makeDocRef(`${col}/${id}`),
      where: (field: string, _op: string, val: unknown) => ({
        get: async () => {
          const docs: Array<{ id: string; ref: { path: string }; data: () => Record<string, unknown> }> = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(`${col}/`) && !k.slice(col.length + 1).includes('/') && v[field] === val) {
              docs.push({ id: k.slice(col.length + 1), ref: { path: k }, data: () => v });
            }
          }
          return { empty: docs.length === 0, docs };
        },
      }),
    }),
    batch: () => {
      const pending: Array<{ path: string }> = [];
      return {
        delete: (ref: { path: string }) => pending.push(ref),
        commit: async () => {
          for (const ref of pending) {
            store.delete(ref.path);
            batchDeletedRefs.push(ref.path);
          }
        },
      };
    },
    recursiveDelete: async (ref: { path: string }) => {
      deletedPaths.push(ref.path);
      for (const k of Array.from(store.keys())) {
        if (k === ref.path || k.startsWith(`${ref.path}/`)) {
          store.delete(k);
        }
      }
    },
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: { path: string }) => makeSnap(ref.path.split('/').pop() || '', store.get(ref.path)),
        update: (ref: { path: string }, data: Record<string, unknown>) => {
          const cur = store.get(ref.path) || {};
          store.set(ref.path, { ...cur, ...data });
        },
        set: (ref: { path: string }, data: Record<string, unknown>) => {
          store.set(ref.path, data);
        },
      };
      return fn(tx);
    },
    _store: store,
    _deletedPaths: deletedPaths,
    _batchDeletedRefs: batchDeletedRefs,
  };

  return db;
}

describe('accountService with mocked Firebase Admin', () => {
  it('extracts QR pass code cleanly from URL or raw string', () => {
    expect(extractQrPassCodeServer('')).toBe('');
    expect(extractQrPassCodeServer('https://albafitness.com/join?code=ALBA-ELITE-123456')).toBe(
      'ALBA-ELITE-123456'
    );
    expect(extractQrPassCodeServer('code=PASS_9999_ABCD!')).toBe('PASS_9999_ABCD');
    expect(extractQrPassCodeServer('  RAW-PASS-000111222  ')).toBe('RAW-PASS-000111222');
  });

  it('exports full account data as JSON and CSV via Firestore adapter', async () => {
    const mockDb = createMockFirestore({
      'users/u1': {
        displayName: 'Alba Test',
        username: 'albatest',
        bio: 'Bio\r\nLine 2',
        goal: 'strength',
        level: 'advanced',
        weeklyTargetDays: 5,
        inactivityThresholdDays: 4,
        membershipTier: 'pro',
        heightCm: 175.4,
      },
      'users/u1/attendance/2026-01-10': {
        dateKey: '2026-01-10',
        routineName: 'Empuje Pesado',
        durationMinutes: 60,
        feeling: 'optimo',
      },
      'users/u1/weights/2026-01-10': {
        dateKey: '2026-01-10',
        weightKg: 74.24,
      },
      'users/u1/liftLogs/l1': {
        exerciseName: 'Press Banca',
        muscleGroup: 'Pecho',
        weightKg: 90,
        sets: 4,
        reps: 5,
        rpe: 8.5,
        dateKey: '2026-01-10',
      },
      'users/u1/routines/r1': {
        title: 'Torso A',
        focus: 'strength',
        discipline: 'strength',
        phaseLabel: 'acumulacion',
        scheduledDays: ['lun', 'jue'],
        estimatedMinutes: 65,
        exercises: [{ id: 'e1', name: 'Press Banca', muscleGroup: 'Pecho', sets: 4, reps: '5', weightKg: 90, restSeconds: 180 }],
      },
    });
    const mockAuth = { deleteUser: vi.fn(async () => {}) } as any;
    const adapter = createFirestoreAccountAdapter(mockDb, mockAuth);

    const jsonExport = await exportUserAccountData(adapter, { uid: 'u1', format: 'json', nowMs: 1000 });
    expect(jsonExport.ok).toBe(true);
    expect(jsonExport.mimeType).toContain('application/json');
    expect(jsonExport.content).toContain('Alba Test');
    expect(jsonExport.content).toContain('Press Banca');

    const csvExport = await exportUserAccountData(adapter, { uid: 'u1', format: 'csv', nowMs: 2000 });
    expect(csvExport.ok).toBe(true);
    expect(csvExport.mimeType).toContain('text/csv');
    expect(csvExport.content).toContain('Empuje Pesado');

    await expect(
      exportUserAccountData(adapter, { uid: '../bad', format: 'json' })
    ).rejects.toThrow('INVALID_INPUT');
    await expect(
      exportUserAccountData(adapter, { uid: 'missing_user', format: 'json' })
    ).rejects.toThrow('ACCOUNT_NOT_FOUND');
  });

  it('deletes account collections, community items, and Auth user safely', async () => {
    const mockDb = createMockFirestore({
      'users/u2': { displayName: 'Delete Me' },
      'users/u2/attendance/a1': { dateKey: '2026-01-01' },
      'publicProfiles/u2': { displayName: 'Delete Me' },
      'stories/s1': { authorId: 'u2' },
      'communityPosts/p1': { authorId: 'u2' },
      'follows/f1': { followerId: 'u2', targetId: 'u9' },
      'follows/f2': { followerId: 'u9', targetId: 'u2' },
      'adRewardClaims/c1': { userId: 'u2' },
    });
    const mockAuth = {
      deleteUser: vi.fn(async (uid: string) => {
        if (uid === 'u3') {
          const e = new Error('not found') as Error & { code?: string };
          e.code = 'auth/user-not-found';
          throw e;
        }
      }),
    } as any;
    const adapter = createFirestoreAccountAdapter(mockDb, mockAuth);
    const purgeMfaFn = vi.fn(async () => {});

    const res = await deleteUserAccountCompletions(adapter, { uid: 'u2', purgeMfaFn, nowMs: 5000 });
    expect(res.ok).toBe(true);
    expect(res.deletedFirestoreCollections).toBe(true);
    expect(res.deletedAuthUser).toBe(true);
    expect(purgeMfaFn).toHaveBeenCalledTimes(1);
    expect(mockDb._batchDeletedRefs).toHaveLength(5);
    expect(mockDb._deletedPaths).toContain('users/u2');
    expect(mockDb._deletedPaths).toContain('publicProfiles/u2');

    // auth/user-not-found is tolerated gracefully
    const resNotFound = await deleteUserAccountCompletions(adapter, { uid: 'u3', purgeMfaFn });
    expect(resNotFound.deletedAuthUser).toBe(true);

    // Unexpected auth error bubbles up
    mockAuth.deleteUser.mockRejectedValueOnce(Object.assign(new Error('auth failure'), { code: 'auth/internal-error' }));
    await expect(
      deleteUserAccountCompletions(adapter, { uid: 'u2', purgeMfaFn })
    ).rejects.toThrow('auth failure');
  });

  it('handles membership changes (QR pass redeem, Pro request, cancel with/without period end)', async () => {
    const futureMs = Date.now() + 86_400_000 * 10;
    const pastMs = Date.now() - 86_400_000;
    const mockDb = createMockFirestore({
      'users/u1': { membershipTier: 'promedio', proStatus: 'none' },
      'publicProfiles/u1': { membershipTier: 'promedio', isVerifiedPro: false },
      'users/u_pro': {
        membershipTier: 'pro',
        proStatus: 'active',
        proExpiresAt: Timestamp.fromMillis(futureMs),
      },
      'publicProfiles/u_pro': { membershipTier: 'pro', isVerifiedPro: true },
      'gymPasses/ALBA_PASS_VALID_1': {
        active: true,
        status: 'disponible',
        gymId: 'gym-madrid-1',
        singleUse: true,
        expiresAt: futureMs,
      },
      'gymPasses/ALBA_PASS_MULTI_2': {
        active: true,
        status: 'disponible',
        gymId: 'gym-bcn-1',
        singleUse: false,
      },
      'gymPasses/ALBA_PASS_USED_3': { active: false, status: 'utilizado' },
      'gymPasses/ALBA_PASS_REVOKED_4': { active: false, status: 'revocado' },
      'gymPasses/ALBA_PASS_EXPIRED_5': { active: true, status: 'disponible', expiresAt: pastMs },
    });
    const mockAuth = { deleteUser: vi.fn() } as any;
    const adapter = createFirestoreAccountAdapter(mockDb, mockAuth);

    // Invalid uid / short QR / empty reference
    await expect(changeUserMembershipOnServer(adapter, { uid: 'bad/id', action: 'cancel_membership' })).rejects.toThrow('INVALID_INPUT');
    await expect(changeUserMembershipOnServer(adapter, { uid: 'u1', action: 'redeem_qr', qrCode: 'short' })).rejects.toThrow('INVALID_PASS');
    await expect(changeUserMembershipOnServer(adapter, { uid: 'u1', action: 'request_pro', reference: '   ' })).rejects.toThrow('INVALID_INPUT');

    // Non-existent / used / revoked / expired passes
    await expect(changeUserMembershipOnServer(adapter, { uid: 'u1', action: 'redeem_qr', qrCode: 'ALBA_PASS_MISSING_99' })).rejects.toThrow('NOT_FOUND');
    await expect(changeUserMembershipOnServer(adapter, { uid: 'u1', action: 'redeem_qr', qrCode: 'ALBA_PASS_USED_3' })).rejects.toThrow('CONFLICT');
    await expect(changeUserMembershipOnServer(adapter, { uid: 'u1', action: 'redeem_qr', qrCode: 'ALBA_PASS_REVOKED_4' })).rejects.toThrow('INVALID_PASS');
    await expect(changeUserMembershipOnServer(adapter, { uid: 'u1', action: 'redeem_qr', qrCode: 'ALBA_PASS_EXPIRED_5' })).rejects.toThrow('INVALID_PASS');

    // Request Pro works on promedio user
    const proReq = await changeUserMembershipOnServer(adapter, {
      uid: 'u1',
      action: 'request_pro',
      reference: 'BIZUM-998877',
      nowMs: 10000,
    });
    expect(proReq.proStatus).toBe('pending');
    expect(proReq.proReference).toBe('BIZUM-998877');

    // Request Pro conflicts on active Pro user
    await expect(
      changeUserMembershipOnServer(adapter, { uid: 'u_pro', action: 'request_pro', reference: 'REF-1' })
    ).rejects.toThrow('CONFLICT');

    // Redeem single-use QR upgrades user & publicProfile to elite
    const redeemed = await changeUserMembershipOnServer(adapter, {
      uid: 'u1',
      action: 'redeem_qr',
      qrCode: 'ALBA_PASS_VALID_1',
      nowMs: 11000,
    });
    expect(redeemed.membershipTier).toBe('elite');
    expect(redeemed.gymId).toBe('gym-madrid-1');
    expect((mockDb._store.get('gymPasses/ALBA_PASS_VALID_1') as any).status).toBe('utilizado');

    // Multi-use QR does not exhaust pass
    const multi = await changeUserMembershipOnServer(adapter, {
      uid: 'u1',
      action: 'redeem_qr',
      qrCode: 'ALBA_PASS_MULTI_2',
      nowMs: 12000,
    });
    expect(multi.gymId).toBe('gym-bcn-1');

    // Cancel Pro keeping period end
    const cancelKeep = await changeUserMembershipOnServer(adapter, {
      uid: 'u_pro',
      action: 'cancel_membership',
      keepAccessUntilPeriodEnd: true,
      nowMs: 13000,
    });
    expect(cancelKeep.keptPeriodEnd).toBe(true);
    expect(cancelKeep.membershipTier).toBe('pro');

    // Immediate downgrade when keepAccessUntilPeriodEnd is false
    const cancelNow = await changeUserMembershipOnServer(adapter, {
      uid: 'u1',
      action: 'cancel_membership',
      keepAccessUntilPeriodEnd: false,
      nowMs: 14000,
    });
    expect(cancelNow.keptPeriodEnd).toBe(false);
    expect(cancelNow.membershipTier).toBe('promedio');
  });
});

describe('firebaseAdmin module', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...origEnv };
  });

  afterEach(() => {
    process.env = { ...origEnv };
    vi.resetModules();
  });

  it('reports unconfigured when firebase-applet-config has remix placeholders or is missing', async () => {
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;

    const mod = await import('../../server/firebaseAdmin');
    mod.setFirebaseAppletConfigOverrideForTests({
      projectId: 'remixed-project-id',
      firestoreDatabaseId: 'remixed-firestore-database-id',
    });
    expect(mod.isEmulatorEnvironment()).toBe(false);
    expect(mod.isAdminSdkConfigured()).toBe(false);
    expect(mod.getAdminApp()).toBeNull();
    expect(mod.getAdminFirestore()).toBeNull();
    expect(mod.getAdminAuth()).toBeNull();
    const status = mod.getAdminStatus();
    expect(status.configured).toBe(false);
    expect(status.authConfigured).toBe(false);
    mod.setFirebaseAppletConfigOverrideForTests(undefined);
  });

  it('initializes app, named firestore database, and auth via Application Default Credentials', async () => {
    const fakeApp = { name: 'mock-adc-app' };
    const fakeDb = { settings: vi.fn() };
    const fakeAuth = { verifyIdToken: vi.fn() };
    const initAppMock = vi.fn(() => fakeApp);
    const getFirestoreMock = vi.fn(() => fakeDb);

    vi.doMock('firebase-admin/app', () => ({
      getApp: vi.fn(() => fakeApp),
      getApps: vi.fn(() => []),
      initializeApp: initAppMock,
    }));
    vi.doMock('firebase-admin/firestore', () => ({
      getFirestore: getFirestoreMock,
    }));
    vi.doMock('firebase-admin/auth', () => ({
      getAuth: vi.fn(() => fakeAuth),
    }));

    const mod = await import('../../server/firebaseAdmin');
    mod.setFirebaseAppletConfigOverrideForTests({
      projectId: 'fifth-ability-d7cdj',
      firestoreDatabaseId: 'ai-studio-26611a43-0069-4d7c-9220-ef6e7f278f61',
    });

    expect(mod.isAdminSdkConfigured()).toBe(true);
    expect(mod.getAdminApp()).toBe(fakeApp);
    expect(initAppMock).toHaveBeenCalledWith({ projectId: 'fifth-ability-d7cdj' });
    expect(mod.getAdminFirestore()).toBe(fakeDb);
    expect(getFirestoreMock).toHaveBeenCalledWith(
      fakeApp,
      'ai-studio-26611a43-0069-4d7c-9220-ef6e7f278f61'
    );
    expect(mod.getAdminAuth()).toBe(fakeAuth);
    const status = mod.getAdminStatus();
    expect(status.configured).toBe(true);
    expect(status.authConfigured).toBe(true);
    expect(status.error).toBeNull();
    mod.setFirebaseAppletConfigOverrideForTests(undefined);
  });

  it('reuses existing app via getApp() and surfaces Firestore initialization errors cleanly', async () => {
    const fakeApp = { name: 'existing-app' };
    const getAppMock = vi.fn(() => fakeApp);
    vi.doMock('firebase-admin/app', () => ({
      getApp: getAppMock,
      getApps: vi.fn(() => [fakeApp]),
      initializeApp: vi.fn(),
    }));
    vi.doMock('firebase-admin/firestore', () => ({
      getFirestore: vi.fn(() => {
        throw new Error('firestore init failed');
      }),
    }));
    vi.doMock('firebase-admin/auth', () => ({
      getAuth: vi.fn(() => ({})),
    }));

    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';

    const mod = await import('../../server/firebaseAdmin');
    mod.setFirebaseAppletConfigOverrideForTests({
      projectId: 'fifth-ability-d7cdj',
      firestoreDatabaseId: 'ai-studio-26611a43-0069-4d7c-9220-ef6e7f278f61',
    });
    expect(mod.isEmulatorEnvironment()).toBe(true);
    expect(mod.getAdminApp()).toBe(fakeApp);
    expect(getAppMock).toHaveBeenCalledTimes(1);
    expect(mod.getAdminFirestore()).toBeNull();
    expect(mod.getAdminStatus().error).toContain('firestore init failed');
    mod.setFirebaseAppletConfigOverrideForTests(undefined);
  });
});

describe('scientificSourcesService', () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    process.env = { ...origEnv };
  });

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
  });

  it('sanitizes external HTTPS URLs and blocks HTTP or private/local hosts', () => {
    expect(sanitizeExternalHttpUrl('https://pubmed.ncbi.nlm.nih.gov/12345678/')).toBe(
      'https://pubmed.ncbi.nlm.nih.gov/12345678/'
    );
    expect(sanitizeExternalHttpUrl('http://pubmed.ncbi.nlm.nih.gov/123/')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://localhost:3000/test')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://192.168.1.50/secret')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://10.0.0.1/internal')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://user:pass@example.com/resource')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://[::ffff:127.0.0.1]/admin')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://[::ffff:7f00:1]/admin')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://[fc00::1]/internal')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://[fe80::1]/link-local')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://100.64.0.1/cgnat')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://metadata.google.internal/computeMetadata/v1/')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://service.local/api')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://2130706433/')).toBeNull();
    expect(sanitizeExternalHttpUrl('https://0x7f000001/')).toBeNull();
    expect(sanitizeExternalHttpUrl('not-a-url')).toBeNull();
    expect(sanitizeExternalHttpUrl(null)).toBeNull();
  });

  it('extracts English scientific keywords and builds safe PubMed queries', () => {
    const kws = extractEnglishScientificKeywords('Tomar ibuprofeno y creatina afecta la testosterona y el sueño');
    expect(kws).toContain('ibuprofen NSAIDs');
    expect(kws).toContain('creatine');
    expect(kws).toContain('testosterone');
    expect(kws).toContain('sleep');

    expect(buildSafePubMedQuery('creatina y cafeina en fuerza', 'supplementation')).toContain('systematic review');
    expect(buildSafePubMedQuery('la creatina ayuda?', 'supplementation')).toContain('creatine');
    expect(buildSafePubMedQuery('duda general entrenamiento', 'hypertrophy')).toContain('hypertrophy');
    expect(buildSafePubMedQuery('hi', 'unknown_topic' as any)).toBe(
      'exercise physiology human health systematic review'
    );
  });

  it('parses PubMed esummary response and ignores invalid IDs/titles', () => {
    const parsed = parsePubMedSummaryResponse(['12345678', 'bad', '99999999'], {
      result: {
        '12345678': {
          title: '<b>Creatine</b> supplementation in strength athletes',
          source: 'JISSN',
          pubdate: '2024 Mar 12',
        },
        '99999999': { title: '   ' },
      },
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe('Creatine supplementation in strength athletes');
    expect(parsed[0].year).toBe('2024');
    expect(parsed[0].kind).toBe('pubmed');
  });

  it('searches PubMed via fetch and gracefully falls back on HTTP/network errors or disabled flag', async () => {
    process.env.ALBA_DISABLE_EXTERNAL_LOOKUP = '1';
    const disabled = await searchPubMedSafely('creatina', 'supplementation');
    expect(disabled.length).toBeGreaterThan(0);
    delete process.env.ALBA_DISABLE_EXTERNAL_LOOKUP;

    // Success path
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ esearchresult: { idlist: ['38111222'] } }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            result: {
              '38111222': {
                title: 'Resistance training systematic review',
                fulljournalname: 'Sports Medicine',
                pubdate: '2023 Jan',
              },
            },
          }),
          { status: 200 }
        )
      ) as any;

    const okRes = await searchPubMedSafely('creatina', 'hypertrophy', 2);
    expect(okRes.some((c) => c.kind === 'pubmed')).toBe(true);

    // Non-OK esearch fallback
    globalThis.fetch = vi.fn().mockResolvedValueOnce(new Response('err', { status: 503 })) as any;
    const errRes = await searchPubMedSafely('creatina', 'hypertrophy');
    expect(errRes.every((c) => c.kind !== 'pubmed')).toBe(true);

    // Network failure fallback
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('ECONNREFUSED')) as any;
    const netRes = await searchPubMedSafely('creatina', 'hypertrophy');
    expect(netRes.length).toBeGreaterThan(0);
  });

  it('extracts verified HTTPS grounding citations and deduplicates', () => {
    const sources = extractVerifiedGeminiGroundingSources({
      candidates: [
        {
          groundingMetadata: {
            groundingChunks: [
              { web: { uri: 'https://www.acsm.org/guidelines', title: 'ACSM Guidelines' } },
              { web: { uri: 'https://www.acsm.org/guidelines', title: 'Duplicate' } },
              { web: { uri: 'http://insecure.example.com/a', title: 'Insecure' } },
              { web: { uri: 'https://localhost/internal', title: 'Local' } },
              { web: { uri: 'https://ods.od.nih.gov/factsheets/Creatine', title: 'NIH ODS' } },
            ],
          },
        },
      ],
    });
    expect(sources).toHaveLength(2);
    expect(sources[0].publisher).toBe('acsm.org');
    expect(sources[1].kind).toBe('web_grounding');
  });
});
