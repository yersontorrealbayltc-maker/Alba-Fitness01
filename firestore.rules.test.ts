import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  setLogLevel,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'fifth-ability-d7cdj';
const ADMIN_EMAIL = 'yersontorrealbayltc@gmail.com';

let testEnv: RulesTestEnvironment;

function makeValidProfile(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    displayName: `Usuario ${uid}`,
    username: `user_${uid.toLowerCase()}`,
    goal: 'hypertrophy',
    level: 'intermediate',
    weeklyTargetDays: 4,
    inactivityThresholdDays: 3,
    notificationsEnabled: true,
    reminderHour: '08:00',
    lastAttendanceDate: '',
    membershipTier: 'promedio',
    role: 'user',
    proStatus: 'none',
    subscriptionStatus: 'inactive',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe('Firestore Security Rules - Alba Fitness', () => {
  beforeAll(async () => {
    setLogLevel('error');
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080,
      },
    });
  }, 30000);

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  }, 15000);

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const now = Timestamp.now();
      const futurePro = Timestamp.fromMillis(Date.now() + 30 * 86400 * 1000);
      const futureStory = Timestamp.fromMillis(Date.now() + 12 * 3600 * 1000);

      await setDoc(doc(db, 'users', 'userProm'), {
        ...makeValidProfile('userProm', {
          membershipTier: 'promedio',
          proStatus: 'none',
          subscriptionStatus: 'inactive',
        }),
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'userPro'), {
        ...makeValidProfile('userPro', {
          membershipTier: 'pro',
          proStatus: 'active',
          subscriptionStatus: 'active',
          proExpiresAt: futurePro,
        }),
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'userElite'), {
        ...makeValidProfile('userElite', {
          membershipTier: 'elite',
          proStatus: 'none',
          subscriptionStatus: 'active',
        }),
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'userCoach'), {
        ...makeValidProfile('userCoach', {
          membershipTier: 'pro',
          role: 'coach',
          proStatus: 'active',
          subscriptionStatus: 'active',
          proExpiresAt: futurePro,
        }),
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'adminUid'), {
        ...makeValidProfile('adminUid', {
          membershipTier: 'elite',
          role: 'admin',
        }),
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'userControlStaff', 'staff@albafitness.com'), {
        email: 'staff@albafitness.com',
        label: 'Recepción Alba',
        active: true,
        gymId: 'alba-fitness-hq',
        permissions: {
          canManageMembers: true,
          canAssignRoutines: true,
          canScanQr: true,
          canManageBilling: false,
        },
        grantedByEmail: ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'coachAthletes', 'userProm'), {
        id: 'userProm',
        coachUid: 'userCoach',
        coachEmail: 'coach@albafitness.com',
        athleteUid: 'userProm',
        athleteName: 'Usuario Promedio',
        gymId: 'alba-fitness-hq',
        active: true,
        assignedByEmail: ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'gymPasses', 'ELITE_PASS_VALID_001'), {
        code: 'ELITE_PASS_VALID_001',
        label: 'Pase Elite Mensual',
        active: true,
        gymId: 'alba-fitness-hq',
        singleUse: true,
        status: 'disponible',
        expiresAt: futurePro,
        createdBy: ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'gymSettings', 'monetization'), {
        adsEnabled: true,
        adTitle: 'Alba Pro',
        adDescription: 'Sin anuncios y con scanner IA.',
        adCtaText: 'Activar',
        adTargetUrl: 'https://albafitness.app/pro',
        proPriceUsd: 2.99,
        proCheckoutUrl: 'https://albafitness.app/checkout',
        creatorProgramEnabled: true,
        creatorMinPayoutUsd: 10,
        creatorViewsBlockSize: 1000,
        creatorGrossUsdPerBlock: 1.5,
        platformCommissionPct: 20,
        updatedAt: now,
      });

      await setDoc(doc(db, 'communityPosts', 'postAll1'), {
        authorId: 'userPro',
        authorName: 'Usuario Pro',
        authorTier: 'pro',
        authorVerified: true,
        audience: 'all_members',
        category: 'entrenamiento',
        mediaType: 'none',
        content: 'Entreno de pierna completado',
        isPinned: false,
        likesCount: 0,
        dislikesCount: 0,
        commentsCount: 0,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'communityPosts', 'postProOnly'), {
        authorId: 'userPro',
        authorName: 'Usuario Pro',
        authorTier: 'pro',
        authorVerified: true,
        audience: 'pro_elite',
        category: 'entrenamiento',
        mediaType: 'none',
        content: 'Rutina exclusiva Pro/Elite',
        isPinned: false,
        likesCount: 0,
        dislikesCount: 0,
        commentsCount: 0,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'communityStudies', 'study1'), {
        title: 'Volumen e Hipertrofia',
        authors: 'Schoenfeld et al.',
        journal: 'Sports Med',
        year: 2024,
        topic: 'hipertrofia',
        evidenceLevel: 'meta_analisis',
        audience: 'pro_elite',
        summary: 'Resumen científico.',
        practicalTakeaway: '10-20 series semanales.',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'userPro', 'creatorStats', 'monetization'), {
        userId: 'userPro',
        unsettledValidViews: 1200,
        totalValidAdViews: 1200,
        totalOrganicViews: 400,
        settledBlocksCount: 0,
        updatedAt: now,
      });

      await setDoc(doc(db, 'stories', 'storyPublic1'), {
        authorId: 'userPro',
        authorName: 'Usuario Pro',
        authorVerified: true,
        mediaType: 'text',
        caption: 'Buenos días',
        createdAt: now,
        expiresAt: futureStory,
      });

      await setDoc(doc(db, 'users', 'userProm', 'weights', '2026-11-20'), {
        userId: 'userProm',
        dateKey: '2026-11-20',
        weightKg: 76.5,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'userProm', 'security', 'mfa'), {
        userId: 'userProm',
        enabled: true,
        totpEnabled: true,
        biometricEnabled: false,
        requireOnSensitiveActions: true,
        updatedAt: now,
      });

      await setDoc(doc(db, 'conversations', 'userProm__userPro'), {
        participants: ['userProm', 'userPro'],
        user1Id: 'userProm',
        user2Id: 'userPro',
        user1Days: ['2026-11-27'],
        user2Days: [],
        streakCount: 0,
        lastCelebratedStreak: 0,
        updatedAt: now,
      });
    });
  }, 20000);

  const authed = (uid: string, email: string, emailVerified = true) =>
    testEnv.authenticatedContext(uid, { email, email_verified: emailVerified }).firestore();

  describe('1. Autenticación, Identidad y Privacidad', () => {
    it('deniega acceso no autenticado o sin correo verificado', async () => {
      const anonDb = testEnv.unauthenticatedContext().firestore();
      const unverifiedDb = authed('userProm', 'prom@test.com', false);

      await assertFails(getDoc(doc(anonDb, 'users', 'userProm')));
      await assertFails(getDoc(doc(unverifiedDb, 'users', 'userProm')));
      await assertFails(getDoc(doc(anonDb, 'communityPosts', 'postAll1')));
      await assertFails(getDocs(query(collection(anonDb, 'publicProfiles'), limit(20))));
      await assertFails(getDocs(query(collection(unverifiedDb, 'publicProfiles'), limit(20))));
      await assertFails(getDocs(query(collection(anonDb, 'follows'), limit(20))));
      await assertFails(getDocs(query(collection(unverifiedDb, 'follows'), limit(20))));
      await assertFails(getDocs(query(collection(anonDb, 'stories'), limit(20))));
      await assertFails(getDocs(query(collection(unverifiedDb, 'stories'), limit(20))));
    });

    it('permite a usuarios verificados listar publicProfiles, follows, stories y gyms acotados', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      await assertSucceeds(getDocs(query(collection(promDb, 'publicProfiles'), limit(200))));
      await assertSucceeds(getDocs(query(collection(promDb, 'follows'), limit(1000))));
      await assertSucceeds(getDocs(query(collection(promDb, 'stories'), limit(120))));
      await assertSucceeds(getDocs(query(collection(promDb, 'gyms'), limit(50))));
    });

    it('bloquea suplantación de identidad, campos sombra e IDs inválidos en perfiles', async () => {
      const dbNew = authed('newUser1', 'new1@test.com');

      await assertFails(
        setDoc(doc(dbNew, 'users', 'otherUid'), makeValidProfile('otherUid'))
      );
      await assertFails(
        setDoc(doc(dbNew, 'users', 'newUser1'), {
          ...makeValidProfile('newUser1'),
          shadowAdminFlag: true,
        })
      );
      await assertFails(
        setDoc(doc(dbNew, 'users', 'x'.repeat(130)), makeValidProfile('x'.repeat(130)))
      );
      await assertFails(
        setDoc(doc(dbNew, 'users', 'newUser1'), {
          ...makeValidProfile('newUser1'),
          photoUrl: 'javascript:alert(1)',
        })
      );
      await assertSucceeds(
        setDoc(doc(dbNew, 'users', 'newUser1'), makeValidProfile('newUser1'))
      );
    });

    it('aísla pesos, asistencia, bloquea MFA para todos los clientes (incluido dueño/admin) y bloquea scraping', async () => {
      const proDb = authed('userPro', 'pro@test.com');
      const promDb = authed('userProm', 'prom@test.com');
      const adminDb = authed('adminUid', ADMIN_EMAIL);

      await assertFails(getDoc(doc(proDb, 'users', 'userProm')));
      await assertFails(getDoc(doc(proDb, 'users', 'userProm', 'weights', '2026-11-20')));
      // MFA secrets & legacy security path must be unreadable/unwritable even for owner or admin client
      await assertFails(getDoc(doc(proDb, 'users', 'userProm', 'security', 'mfa')));
      await assertFails(getDoc(doc(promDb, 'users', 'userProm', 'security', 'mfa')));
      await assertFails(getDoc(doc(adminDb, 'users', 'userProm', 'security', 'mfa')));
      await assertFails(
        setDoc(doc(promDb, 'users', 'userProm', 'security', 'mfa'), {
          userId: 'userProm',
          enabled: true,
          totpEnabled: true,
          biometricEnabled: false,
          requireOnSensitiveActions: true,
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(getDoc(doc(promDb, 'userMfaSecrets', 'userProm')));
      await assertFails(getDoc(doc(adminDb, 'userMfaSecrets', 'userProm')));
      await assertFails(
        setDoc(doc(promDb, 'userMfaSecrets', 'userProm'), { userId: 'userProm', totpEnabled: true })
      );
      await assertFails(getDocs(collection(proDb, 'users')));
      await assertFails(getDocs(collection(proDb, 'gymPasses')));
    });
  });

  describe('2. Roles, Delegación Staff y Coaches', () => {
    it('permite a staff delegado actualizar membresía de terceros pero NO la propia ni monetization', async () => {
      const staffDb = authed('staffUid', 'staff@albafitness.com');

      await assertSucceeds(getDoc(doc(staffDb, 'users', 'userProm')));
      await assertSucceeds(
        updateDoc(doc(staffDb, 'users', 'userProm'), {
          membershipTier: 'pro',
          proStatus: 'active',
          subscriptionStatus: 'active',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(staffDb, 'gymSettings', 'monetization'), {
          proPriceUsd: 9.99,
          updatedAt: serverTimestamp(),
        })
      );
    });

    it('restringe al coach solo a sus atletas asignados en coachAthletes', async () => {
      const coachDb = authed('userCoach', 'coach@albafitness.com');

      await assertSucceeds(getDoc(doc(coachDb, 'users', 'userProm')));
      await assertFails(getDoc(doc(coachDb, 'users', 'userElite')));
      await assertSucceeds(
        setDoc(doc(coachDb, 'users', 'userProm', 'routines', 'rutCoach1'), {
          userId: 'userProm',
          title: 'Fuerza Base',
          focus: 'strength',
          scheduledDays: ['lun', 'mie'],
          estimatedMinutes: 60,
          exercises: [
            { id: 'ex1', name: 'Sentadilla', sets: 4, reps: '6' },
          ],
          assignedByCoach: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
  });

  describe('3. Membresías Server-Only, Auto-Promoción y Borrado Propietario Bloqueados', () => {
    it('impide auto-promoción, canje QR, solicitud Pro, cancelación y borrado directo desde cliente', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      const eliteDb = authed('userElite', 'elite@test.com');

      // Self-promotion must fail
      await assertFails(
        updateDoc(doc(promDb, 'users', 'userProm'), {
          membershipTier: 'pro',
          proStatus: 'active',
          updatedAt: serverTimestamp(),
        })
      );

      // Client Pro pending request must fail (now applied via /api/membership/change)
      await assertFails(
        updateDoc(doc(promDb, 'users', 'userProm'), {
          membershipTier: 'promedio',
          proStatus: 'pending',
          proReference: 'REF-12345',
          updatedAt: serverTimestamp(),
        })
      );

      // Fake QR without atomic pass update must fail
      await assertFails(
        updateDoc(doc(promDb, 'users', 'userProm'), {
          membershipTier: 'elite',
          elitePassCode: 'ELITE_PASS_FAKE_9999',
          updatedAt: serverTimestamp(),
        })
      );

      // Even atomic client batch redeeming ELITE_PASS_VALID_001 must fail (server-authoritative)
      const batch = writeBatch(promDb);
      batch.update(doc(promDb, 'users', 'userProm'), {
        membershipTier: 'elite',
        proStatus: 'none',
        subscriptionStatus: 'active',
        elitePassCode: 'ELITE_PASS_VALID_001',
        proExpiresAt: null,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(promDb, 'gymPasses', 'ELITE_PASS_VALID_001'), {
        active: false,
        status: 'utilizado',
        usedBy: 'userProm',
        usedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await assertFails(batch.commit());

      // Client voluntary downgrade Elite -> Promedio must fail (must go via /api/membership/change)
      await assertFails(
        updateDoc(doc(eliteDb, 'users', 'userElite'), {
          membershipTier: 'promedio',
          proStatus: 'none',
          subscriptionStatus: 'canceled',
          canceledAt: serverTimestamp(),
          elitePassCode: '',
          proExpiresAt: null,
          updatedAt: serverTimestamp(),
        })
      );

      // Owner cannot delete own users/{uid} document or subcollections directly (server /api/account/delete only)
      await assertFails(deleteDoc(doc(promDb, 'users', 'userProm')));
      await assertFails(deleteDoc(doc(promDb, 'users', 'userProm', 'weights', '2026-11-20')));
    });
  });

  describe('4. Comunidad, Restricciones Promedio, Reacciones Atómicas y Estudios', () => {
    it('permite a Promedio leer/publicar texto all_members pero bloquea multimedia, pro_elite y estudios', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      const proDb = authed('userPro', 'pro@test.com');

      await assertSucceeds(getDoc(doc(promDb, 'communityPosts', 'postAll1')));
      await assertFails(getDoc(doc(promDb, 'communityPosts', 'postProOnly')));
      await assertFails(getDoc(doc(promDb, 'communityStudies', 'study1')));
      await assertSucceeds(getDoc(doc(proDb, 'communityStudies', 'study1')));

      // Text-only allowed for Promedio
      await assertSucceeds(
        setDoc(doc(promDb, 'communityPosts', 'postTextProm'), {
          authorId: 'userProm',
          authorName: 'Usuario Promedio',
          authorTier: 'promedio',
          authorVerified: false,
          audience: 'all_members',
          category: 'pregunta',
          mediaType: 'none',
          content: '¿Consejos para mejorar técnica en dominadas?',
          isPinned: false,
          likesCount: 0,
          dislikesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Image upload blocked for Promedio in communityPosts
      await assertFails(
        setDoc(doc(promDb, 'communityPosts', 'postImgProm'), {
          authorId: 'userProm',
          authorName: 'Usuario Promedio',
          authorTier: 'promedio',
          authorVerified: false,
          audience: 'all_members',
          category: 'logro',
          mediaType: 'image',
          mediaUrl: 'https://example.com/photo.jpg',
          content: 'Foto bloqueada para promedio',
          isPinned: false,
          likesCount: 0,
          dislikesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Badge spoofing or pin blocked
      await assertFails(
        setDoc(doc(promDb, 'communityPosts', 'postSpoof'), {
          authorId: 'userProm',
          authorName: 'Usuario Promedio',
          authorTier: 'pro',
          authorVerified: true,
          audience: 'all_members',
          category: 'entrenamiento',
          mediaType: 'none',
          content: 'Intentando falsificar insignia pro',
          isPinned: false,
          likesCount: 0,
          dislikesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Non-atomic counter tampering blocked; paired reaction batch succeeds
      await assertFails(
        updateDoc(doc(promDb, 'communityPosts', 'postAll1'), {
          likesCount: 5,
          updatedAt: serverTimestamp(),
        })
      );

      const likeBatch = writeBatch(promDb);
      likeBatch.set(doc(promDb, 'communityPosts', 'postAll1', 'reactions', 'userProm'), {
        postId: 'postAll1',
        userId: 'userProm',
        type: 'like',
        createdAt: serverTimestamp(),
      });
      likeBatch.update(doc(promDb, 'communityPosts', 'postAll1'), {
        likesCount: 1,
        updatedAt: serverTimestamp(),
      });
      await assertSucceeds(likeBatch.commit());

      // Cross-user delete blocked
      await assertFails(deleteDoc(doc(promDb, 'communityPosts', 'postAll1')));
    });
  });

  describe('5. Mensajes Privados y Llamadas WebRTC', () => {
    it('aísla mensajes a participantes y permite texto/audio a Promedio pero no imágenes', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      const proDb = authed('userPro', 'pro@test.com');
      const outsiderDb = authed('userElite', 'elite@test.com');

      // Outsider blocked
      await assertFails(getDoc(doc(outsiderDb, 'conversations', 'userProm__userPro')));

      // Promedio sends text -> allowed
      await assertSucceeds(
        setDoc(doc(promDb, 'conversations', 'userProm__userPro', 'messages', 'msg1'), {
          conversationId: 'userProm__userPro',
          participants: ['userProm', 'userPro'],
          senderId: 'userProm',
          mediaType: 'text',
          text: 'Hola, ¿entrenamos hoy?',
          createdAt: serverTimestamp(),
        })
      );

      // Promedio sends image -> blocked
      await assertFails(
        setDoc(doc(promDb, 'conversations', 'userProm__userPro', 'messages', 'msgImgFail'), {
          conversationId: 'userProm__userPro',
          participants: ['userProm', 'userPro'],
          senderId: 'userProm',
          mediaType: 'image',
          mediaUrl: 'https://example.com/pic.jpg',
          createdAt: serverTimestamp(),
        })
      );

      // Pro sends image -> allowed
      await assertSucceeds(
        setDoc(doc(proDb, 'conversations', 'userProm__userPro', 'messages', 'msgImgPro'), {
          conversationId: 'userProm__userPro',
          participants: ['userProm', 'userPro'],
          senderId: 'userPro',
          mediaType: 'image',
          mediaUrl: 'https://example.com/pic.jpg',
          createdAt: serverTimestamp(),
        })
      );
    });
  });

  describe('6. Liquidaciones 80/20, Vistas de Creadores, Stripe Server-Only y Admin', () => {
    it('protege creatorStats, creatorLedger, payoutRequests, creatorVideoViews y colecciones Stripe', async () => {
      const proDb = authed('userPro', 'pro@test.com');
      const adminDb = authed('adminUid', ADMIN_EMAIL);

      // Non-admin blocked from creatorLedger / creatorStats / Stripe collections
      await assertFails(
        setDoc(doc(proDb, 'users', 'userPro', 'creatorLedger', 'fakeLedger'), {
          userId: 'userPro',
          kind: 'video_views',
          grossUsd: 100,
          platformCommissionPct: 20,
          commissionUsd: 20,
          netCreatorUsd: 80,
          sourceSummary: 'Auto crédito ilegal',
          createdByAdminEmail: ADMIN_EMAIL,
          createdAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(proDb, 'users', 'userPro', 'creatorStats', 'monetization'), {
          unsettledValidViews: 50000,
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(getDoc(doc(proDb, 'stripeWebhookEvents', 'evt_1')));
      await assertFails(
        setDoc(doc(adminDb, 'stripeWebhookEvents', 'evt_1'), { test: true })
      );

      // Creator cannot watch own video or create pre-approved payout request
      await assertFails(
        setDoc(doc(proDb, 'creatorVideoViews', 'vid1_userPro_2026-11-27'), {
          dedupeId: 'vid1_userPro_2026-11-27',
          videoId: 'vid1',
          creatorId: 'userPro',
          viewerUid: 'userPro',
          dateKey: '2026-11-27',
          watchSeconds: 15,
          adCompleted: true,
          viewerTier: 'pro',
          monetizable: true,
          createdAt: serverTimestamp(),
        })
      );

      await assertFails(
        setDoc(doc(proDb, 'creatorPayoutRequests', 'payBelowMin'), {
          userId: 'userPro',
          creatorName: 'Usuario Pro',
          creatorUsername: 'user_userpro',
          requestedUsd: 5, // below creatorMinPayoutUsd=10
          payoutDestination: 'paypal@test.com',
          status: 'pending_review',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Admin CAN execute 80/20 settlement
      await assertSucceeds(
        setDoc(doc(adminDb, 'users', 'userPro', 'creatorLedger', 'block_userPro_1'), {
          userId: 'userPro',
          kind: 'video_views',
          grossUsd: 1.5,
          platformCommissionPct: 20,
          commissionUsd: 0.3,
          netCreatorUsd: 1.2,
          sourceSummary: 'Bloque #1 (1000 vistas válidas)',
          blockNumber: 1,
          viewsCounted: 1000,
          idempotencyKey: 'block_userPro_1',
          createdByAdminEmail: ADMIN_EMAIL,
          createdAt: serverTimestamp(),
        })
      );
    });
  });

  describe('7. Alba Food Scanner (nutritionLogs)', () => {
    it('permite CRUD privado al dueño y bloquea lecturas o escrituras cruzadas e inválidas', async () => {
      const proDb = authed('userPro', 'pro@test.com');
      const otherDb = authed('userProm', 'prom@test.com');

      const validMeal = {
        userId: 'userPro',
        dateKey: '2026-11-27',
        mealSlot: 'almuerzo',
        dishTitle: 'Pollo con arroz integral',
        entryMethod: 'photo_ai',
        items: [
          {
            id: 'i1',
            name: 'Pechuga de pollo',
            grams: 180,
            source: 'open_food_facts',
            caloriesKcal: 297,
            proteinG: 55.8,
            carbsG: 0,
            fatG: 6.5,
            fiberG: 0,
            sodiumMg: 133,
            sugarsG: 0,
          },
        ],
        totalCalories: 297,
        totalProteinG: 55.8,
        totalCarbsG: 0,
        totalFatG: 6.5,
        totalFiberG: 0,
        totalSodiumMg: 133,
        totalSugarsG: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await assertSucceeds(
        setDoc(doc(proDb, 'users', 'userPro', 'nutritionLogs', 'nut1'), validMeal)
      );

      // Owner list query (both filtered and createdAt ordered used by subscribeNutritionLogs)
      await assertSucceeds(
        getDocs(
          query(
            collection(proDb, 'users', 'userPro', 'nutritionLogs'),
            where('userId', '==', 'userPro')
          )
        )
      );
      await assertSucceeds(
        getDocs(
          query(
            collection(proDb, 'users', 'userPro', 'nutritionLogs'),
            orderBy('createdAt', 'desc'),
            limit(60)
          )
        )
      );

      // Cross-user read, list & write blocked
      await assertFails(getDoc(doc(otherDb, 'users', 'userPro', 'nutritionLogs', 'nut1')));
      await assertFails(
        getDocs(
          query(
            collection(otherDb, 'users', 'userPro', 'nutritionLogs'),
            orderBy('createdAt', 'desc'),
            limit(60)
          )
        )
      );
      await assertFails(
        setDoc(doc(otherDb, 'users', 'userPro', 'nutritionLogs', 'nutHack'), validMeal)
      );

      // Negative macros rejected
      await assertFails(
        setDoc(doc(proDb, 'users', 'userPro', 'nutritionLogs', 'nutBad'), {
          ...validMeal,
          totalCalories: -100,
        })
      );

      // Owner cannot delete subcollection doc directly from client
      await assertFails(
        deleteDoc(doc(proDb, 'users', 'userPro', 'nutritionLogs', 'nut1'))
      );
    });
  });

  describe('8. Monetización 80/20 Autorizada, Alertas Antifraude y AI Quota (Server-Only)', () => {
    it('bloquea escrituras cliente y aísla lecturas por creador vs admin en colecciones server-only', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const now = Timestamp.now();
        await setDoc(doc(db, 'creatorAdImpressions', 'imp_pro_1'), {
          creatorId: 'userPro',
          postId: 'postProOnly',
          netCreatorUsd: 0.2,
          status: 'confirmed',
          createdAt: now,
        });
        await setDoc(doc(db, 'platformAdEvents', 'plat_1'), {
          adSlot: 'platform_ad',
          grossUsd: 0.05,
          createdAt: now,
        });
        await setDoc(doc(db, 'adFraudAlerts', 'fraud_1'), {
          creatorId: 'userPro',
          postId: 'postProOnly',
          reason: 'rapid_repeat',
          status: 'pending_review',
          createdAt: now,
        });
        await setDoc(doc(db, 'creatorPayouts', 'pay_pro_1'), {
          userId: 'userPro',
          creatorId: 'userPro',
          amountUsd: 12,
          status: 'pending_review',
          createdAt: now,
        });
        await setDoc(doc(db, 'aiQuotaState', 'userPro'), {
          uid: 'userPro',
          dayCount: 3,
        });
      });

      const proDb = authed('userPro', 'pro@test.com');
      const promDb = authed('userProm', 'prom@test.com');
      const adminDb = authed('adminUid', ADMIN_EMAIL);

      // Creator can read own impressions & payouts, NOT others or platform/fraud/aiQuota
      await assertSucceeds(getDoc(doc(proDb, 'creatorAdImpressions', 'imp_pro_1')));
      await assertSucceeds(getDoc(doc(proDb, 'creatorPayouts', 'pay_pro_1')));
      await assertFails(getDoc(doc(promDb, 'creatorAdImpressions', 'imp_pro_1')));
      await assertFails(getDoc(doc(promDb, 'creatorPayouts', 'pay_pro_1')));
      await assertFails(getDoc(doc(proDb, 'platformAdEvents', 'plat_1')));
      await assertFails(getDoc(doc(proDb, 'adFraudAlerts', 'fraud_1')));
      await assertFails(getDoc(doc(proDb, 'aiQuotaState', 'userPro')));

      // Admin can read platformAdEvents & adFraudAlerts
      await assertSucceeds(getDoc(doc(adminDb, 'platformAdEvents', 'plat_1')));
      await assertSucceeds(getDoc(doc(adminDb, 'adFraudAlerts', 'fraud_1')));

      // Even Admin client cannot directly forge server-only monetization docs or AI quota
      await assertFails(
        setDoc(doc(proDb, 'creatorAdImpressions', 'imp_hack'), { creatorId: 'userPro', netCreatorUsd: 999 })
      );
      await assertFails(
        setDoc(doc(adminDb, 'creatorPayouts', 'pay_hack'), { userId: 'userPro', amountUsd: 50 })
      );
      await assertFails(
        setDoc(doc(proDb, 'aiQuotaState', 'userPro'), { uid: 'userPro', dayCount: 0 })
      );
    });
  });

  describe('9. Alba Intelligence Training Engine (trainingPrograms)', () => {
    it('permite crear, leer y versionar trainingPrograms propios y bloquea lecturas/escrituras cruzadas o inválidas', async () => {
      const proDb = authed('userPro', 'pro@test.com');
      const otherDb = authed('userProm', 'prom@test.com');

      const validProgram = {
        userId: 'userPro',
        title: 'Calistenia Skills · Planche',
        disciplineId: 'calisthenics',
        subTrack: 'skills',
        objectiveId: 'cal_skill_planche',
        objectiveLabel: 'Progresión técnica hacia Planche',
        methodologyId: 'skill_day_split',
        methodologyLabel: 'Skill + Fuerza Específica',
        evaluatedLevel: 'intermediate',
        daysPerWeek: 4,
        sessionDurationMin: 55,
        status: 'active',
        currentVersion: 1,
        equipmentProfileJson: '{"equipment":["suelo","paralelas"]}',
        assessmentJson: '{"evaluatedLevel":"intermediate"}',
        periodizationJson: '{"model":"skill_specific"}',
        sessionsSummaryJson: '{"sessions":[]}',
        versionsJson: '[{"version":1}]',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await assertSucceeds(
        setDoc(doc(proDb, 'users', 'userPro', 'trainingPrograms', 'prog_1'), validProgram)
      );
      await assertSucceeds(getDoc(doc(proDb, 'users', 'userPro', 'trainingPrograms', 'prog_1')));

      // Owner can update version fields allowed in diff.affectedKeys
      await assertSucceeds(
        updateDoc(doc(proDb, 'users', 'userPro', 'trainingPrograms', 'prog_1'), {
          status: 'deload',
          currentVersion: 2,
          versionsJson: '[{"version":1},{"version":2}]',
          updatedAt: serverTimestamp(),
        })
      );

      // Cross-user read & write blocked
      await assertFails(
        getDoc(doc(otherDb, 'users', 'userPro', 'trainingPrograms', 'prog_1'))
      );
      await assertFails(
        setDoc(doc(otherDb, 'users', 'userPro', 'trainingPrograms', 'prog_hack'), validProgram)
      );

      // Invalid discipline blocked
      await assertFails(
        setDoc(doc(proDb, 'users', 'userPro', 'trainingPrograms', 'prog_bad'), {
          ...validProgram,
          disciplineId: 'invalid_sport',
        })
      );

      // Owner cannot delete trainingProgram doc directly from client
      await assertFails(
        deleteDoc(doc(proDb, 'users', 'userPro', 'trainingPrograms', 'prog_1'))
      );

      // Owner can create/update/archive/delete personalized routine with optional fields, while cross-user is blocked
      await assertSucceeds(
        setDoc(doc(proDb, 'users', 'userPro', 'routines', 'rut_custom_1'), {
          userId: 'userPro',
          title: 'Push Hiper',
          focus: 'hypertrophy',
          level: 'intermediate',
          folderId: 'fld_1',
          notes: 'Enfoque pectoral superior',
          archived: false,
          methodologyId: 'ppl',
          scheduledDays: ['lun', 'jue'],
          estimatedMinutes: 55,
          exercises: [
            {
              id: 'ex_1',
              name: 'Press inclinado',
              muscleGroup: 'Pecho',
              sets: 4,
              reps: '8-12',
              techniqueId: 'drop_set',
              setType: 'drop_set',
              repRange: '8-12',
              supersetGroupId: 'A',
              tempo: '3-1-1-0',
              setRows: [{ setNumber: 1, setType: 'drop_set', repRange: '8-12', restSeconds: 90 }],
            },
          ],
          assignedByCoach: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(proDb, 'users', 'userPro', 'routines', 'rut_custom_1'), {
          archived: true,
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        deleteDoc(doc(otherDb, 'users', 'userPro', 'routines', 'rut_custom_1'))
      );
      await assertSucceeds(
        deleteDoc(doc(proDb, 'users', 'userPro', 'routines', 'rut_custom_1'))
      );

      // Routine folders & customExercises owner isolation
      await assertSucceeds(
        setDoc(doc(proDb, 'users', 'userPro', 'routineFolders', 'fld_1'), {
          userId: 'userPro',
          name: 'Hipertrofia',
          color: '#F04E23',
          order: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        getDoc(doc(otherDb, 'users', 'userPro', 'routineFolders', 'fld_1'))
      );
      await assertSucceeds(
        setDoc(doc(proDb, 'users', 'userPro', 'customExercises', 'ce_1'), {
          userId: 'userPro',
          name: 'Press unilateral en polea',
          muscleGroup: 'Pecho',
          secondaryMuscles: ['Tríceps'],
          equipment: 'Polea',
          loadType: 'external_load',
          difficulty: 'intermediate',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(otherDb, 'users', 'userPro', 'customExercises', 'ce_hack'), {
          userId: 'userPro',
          name: 'Hack',
          muscleGroup: 'Pecho',
          loadType: 'external_load',
          difficulty: 'beginner',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
  });

  describe('10. Auditoría Estricta de Seguridad (Roles, Suscripciones, Invites Expirados y Monetización)', () => {
    it('bloquea escalado de roles, invites expirados, auto-delegación staff y falsificación de suscripciones', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      const staffDb = authed('staffUid', 'staff@albafitness.com');

      // Cannot escalate own role to admin, staff, or coach without valid non-expired invite
      await assertFails(
        updateDoc(doc(promDb, 'users', 'userProm'), {
          role: 'admin',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(promDb, 'users', 'userProm'), {
          role: 'coach',
          coachInviteCode: 'INV_NON_EXISTENT',
          updatedAt: serverTimestamp(),
        })
      );

      // Expired coach invite must fail
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const past = Timestamp.fromMillis(Date.now() - 60_000);
        await setDoc(doc(db, 'coachInvites', 'INV_EXPIRED_1'), {
          code: 'INV_EXPIRED_1',
          email: 'prom@test.com',
          label: 'Coach Expirado',
          gymId: 'alba-fitness-hq',
          status: 'pending',
          invitedByEmail: ADMIN_EMAIL,
          expiresAt: past,
          createdAt: past,
          updatedAt: past,
        });
      });

      const expiredBatch = writeBatch(promDb);
      expiredBatch.update(doc(promDb, 'users', 'userProm'), {
        role: 'coach',
        homeGymId: 'alba-fitness-hq',
        coachInviteCode: 'INV_EXPIRED_1',
        updatedAt: serverTimestamp(),
      });
      expiredBatch.update(doc(promDb, 'coachInvites', 'INV_EXPIRED_1'), {
        status: 'accepted',
        acceptedByUid: 'userProm',
        updatedAt: serverTimestamp(),
      });
      await assertFails(expiredBatch.commit());

      // Staff cannot grant themselves staff permissions or alter own membershipTier
      await assertFails(
        setDoc(doc(staffDb, 'userControlStaff', 'prom@test.com'), {
          email: 'prom@test.com',
          label: 'Auto-elevado',
          active: true,
          grantedByEmail: ADMIN_EMAIL,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Forged subscriptions doc (qr_gym_pass without valid pass, self_downgrade with active, stripe_webhook from client) must fail
      await assertFails(
        setDoc(doc(promDb, 'subscriptions', 'sub_fake_qr'), {
          id: 'sub_fake_qr',
          userId: 'userProm',
          tier: 'elite',
          status: 'active',
          provider: 'qr_gym_pass',
          passCode: 'NONEXISTENT_PASS_1234',
          priceUsd: 0,
          startedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(promDb, 'subscriptions', 'sub_fake_downgrade_active'), {
          id: 'sub_fake_downgrade_active',
          userId: 'userProm',
          tier: 'pro',
          status: 'active',
          provider: 'self_downgrade',
          priceUsd: 0,
          startedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(promDb, 'subscriptions', 'sub_fake_stripe'), {
          id: 'sub_fake_stripe',
          userId: 'userProm',
          tier: 'pro',
          status: 'active',
          provider: 'stripe_webhook',
          priceUsd: 2.99,
          startedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    it('bloquea auto-aprobación de payouts o escritura directa de balances/asentamientos por clientes', async () => {
      const proDb = authed('userPro', 'pro@test.com');

      await assertFails(
        setDoc(doc(proDb, 'creatorPayoutRequests', 'pay_preapproved'), {
          userId: 'userPro',
          creatorName: 'Usuario Pro',
          creatorUsername: 'user_userpro',
          requestedUsd: 10,
          payoutDestination: 'paypal@test.com',
          status: 'approved',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(proDb, 'creatorPayouts', 'pay_direct_hack'), {
          userId: 'userPro',
          creatorId: 'userPro',
          amountUsd: 50,
          status: 'paid',
          createdAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(proDb, 'creatorVideoMetrics', 'postProOnly'), {
          postId: 'postProOnly',
          creatorId: 'userPro',
          confirmedCreatorNetUsd: 999,
          updatedAt: serverTimestamp(),
        })
      );
    });

    it('exige espera mínima, tope de 24h en expiresAtMs y aislamiento en adRewardClaims', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      const proDb = authed('userPro', 'pro@test.com');

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const past10s = Timestamp.fromMillis(Date.now() - 10_000);
        await setDoc(doc(db, 'adRewardClaims', 'rew-userProm-ready'), {
          id: 'rew-userProm-ready',
          userId: 'userProm',
          source: 'rewarded_video',
          status: 'pending',
          expiresAtMs: 0,
          startedAt: past10s,
          createdAt: past10s,
        });
      });

      // Cannot forge pre-completed reward on creation
      await assertFails(
        setDoc(doc(promDb, 'adRewardClaims', 'rew-userProm-forged'), {
          id: 'rew-userProm-forged',
          userId: 'userProm',
          source: 'rewarded_video',
          status: 'completed',
          expiresAtMs: Math.floor(Date.now() + 3_600_000),
          startedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        })
      );

      // Valid pending claim creation succeeds, immediate completion (<4s) fails
      await assertSucceeds(
        setDoc(doc(promDb, 'adRewardClaims', 'rew-userProm-pending'), {
          id: 'rew-userProm-pending',
          userId: 'userProm',
          source: 'rewarded_video',
          status: 'pending',
          expiresAtMs: 0,
          startedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(promDb, 'adRewardClaims', 'rew-userProm-pending'), {
          status: 'completed',
          expiresAtMs: Math.floor(Date.now() + 3_600_000),
        })
      );

      // Excessive expiration (>24h + 60s tolerance) fails
      await assertFails(
        updateDoc(doc(promDb, 'adRewardClaims', 'rew-userProm-ready'), {
          status: 'completed',
          expiresAtMs: Math.floor(Date.now() + 7 * 86_400_000),
        })
      );

      // Valid completion after 4s within 24h cap succeeds
      await assertSucceeds(
        updateDoc(doc(promDb, 'adRewardClaims', 'rew-userProm-ready'), {
          status: 'completed',
          expiresAtMs: Math.floor(Date.now() + 12 * 3_600_000),
        })
      );

      // Cross-user read & owner delete are blocked
      await assertFails(getDoc(doc(proDb, 'adRewardClaims', 'rew-userProm-ready')));
      await assertFails(deleteDoc(doc(promDb, 'adRewardClaims', 'rew-userProm-ready')));
    });

    it('aisla progressPhotos estrictamente al propietario y permite CRUD seguro en bodyMeasurements y preferences', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      const proDb = authed('userPro', 'pro@test.com');
      const adminDb = authed('adminUid', ADMIN_EMAIL);

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const now = Timestamp.now();
        await setDoc(doc(db, 'users', 'userProm'), makeValidProfile('userProm', { createdAt: now, updatedAt: now }));
        await setDoc(doc(db, 'users', 'userPro'), makeValidProfile('userPro', { membershipTier: 'pro', createdAt: now, updatedAt: now }));
      });

      // Private progress photos: only visibility == 'private' allowed, owner can create/read/delete; others (even admin) cannot read
      await assertFails(
        setDoc(doc(promDb, 'users', 'userProm', 'progressPhotos', 'photo1'), {
          id: 'photo1',
          userId: 'userProm',
          dateKey: '2026-04-01',
          pose: 'front',
          photoUrl: 'https://example.com/p1.jpg',
          visibility: 'public',
          createdAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        setDoc(doc(promDb, 'users', 'userProm', 'progressPhotos', 'photo1'), {
          id: 'photo1',
          userId: 'userProm',
          dateKey: '2026-04-01',
          pose: 'front',
          photoUrl: 'https://example.com/p1.jpg',
          visibility: 'private',
          createdAt: serverTimestamp(),
        })
      );
      await assertSucceeds(getDoc(doc(promDb, 'users', 'userProm', 'progressPhotos', 'photo1')));
      await assertFails(getDoc(doc(proDb, 'users', 'userProm', 'progressPhotos', 'photo1')));
      await assertFails(getDoc(doc(adminDb, 'users', 'userProm', 'progressPhotos', 'photo1')));
      await assertSucceeds(deleteDoc(doc(promDb, 'users', 'userProm', 'progressPhotos', 'photo1')));

      // Body measurements & App preferences
      await assertSucceeds(
        setDoc(doc(promDb, 'users', 'userProm', 'bodyMeasurements', 'm1'), {
          id: 'm1',
          userId: 'userProm',
          dateKey: '2026-04-01',
          waistCm: 81.5,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(getDoc(doc(proDb, 'users', 'userProm', 'bodyMeasurements', 'm1')));

      await assertSucceeds(
        setDoc(doc(promDb, 'users', 'userProm', 'preferences', 'app'), {
          userId: 'userProm',
          language: 'es',
          weightUnit: 'kg',
          lengthUnit: 'cm',
          restDaysPerWeek: 2,
          restDayCodes: ['J', 'D'],
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(proDb, 'users', 'userProm', 'preferences', 'app'), {
          userId: 'userProm',
          language: 'es',
          weightUnit: 'kg',
          lengthUnit: 'cm',
          updatedAt: serverTimestamp(),
        })
      );
    });

    it('soporta interacciones de historias y reacciones seguras en DMs sin alterar el texto original', async () => {
      const promDb = authed('userProm', 'prom@test.com');
      const proDb = authed('userPro', 'pro@test.com');
      const thirdDb = authed('userThird', 'third@test.com');

      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const now = Timestamp.now();
        await setDoc(doc(db, 'stories', 'story_1'), {
          authorId: 'userPro',
          authorName: 'Usuario Pro',
          authorVerified: true,
          mediaType: 'text',
          caption: 'Entrenando',
          bgGradient: 'g1',
          audience: 'best_friends',
          pollQuestion: '¿Pierna hoy?',
          pollOptions: [{ id: 'a', text: 'Sí' }, { id: 'b', text: 'Descanso' }],
          createdAt: now,
          expiresAt: Timestamp.fromMillis(Date.now() + 3600_000),
        });
        await setDoc(doc(db, 'conversations', 'userProm__userPro'), {
          participants: ['userProm', 'userPro'],
          user1Id: 'userProm',
          user2Id: 'userPro',
          user1Days: [],
          user2Days: [],
          streakCount: 0,
          lastCelebratedStreak: 0,
          updatedAt: now,
        });
        await setDoc(doc(db, 'conversations', 'userProm__userPro', 'messages', 'msg_1'), {
          conversationId: 'userProm__userPro',
          participants: ['userProm', 'userPro'],
          senderId: 'userProm',
          text: 'Hola',
          mediaType: 'text',
          createdAt: now,
        });
      });

      await assertSucceeds(
        setDoc(doc(promDb, 'stories', 'story_1', 'interactions', 'vote_userProm'), {
          storyId: 'story_1',
          authorId: 'userPro',
          viewerId: 'userProm',
          kind: 'poll_vote',
          pollOptionId: 'a',
          createdAt: serverTimestamp(),
        })
      );
      await assertSucceeds(getDoc(doc(proDb, 'stories', 'story_1', 'interactions', 'vote_userProm')));
      await assertFails(getDoc(doc(thirdDb, 'stories', 'story_1', 'interactions', 'vote_userProm')));

      await assertSucceeds(
        updateDoc(doc(proDb, 'conversations', 'userProm__userPro', 'messages', 'msg_1'), {
          reactions: { '🔥': ['userPro'] },
        })
      );
      await assertFails(
        updateDoc(doc(proDb, 'conversations', 'userProm__userPro', 'messages', 'msg_1'), {
          text: 'Editado por otro',
          reactions: { '🔥': ['userPro'] },
        })
      );
    });
  });
});

