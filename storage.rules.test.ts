import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteApp as deleteAdminApp,
  initializeApp as initializeAdminApp,
  type App as AdminApp,
} from 'firebase-admin/app';
import {
  getFirestore as getAdminFirestore,
  Timestamp as AdminTimestamp,
  type Firestore as AdminFirestore,
} from 'firebase-admin/firestore';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'fifth-ability-d7cdj';
const ADMIN_EMAIL = 'yersontorrealbayltc@gmail.com';
const FIRESTORE_HOST = '127.0.0.1';
const FIRESTORE_PORT = 8080;

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
) as { firestoreDatabaseId?: string };

const FIRESTORE_DATABASE_ID =
  firebaseConfig.firestoreDatabaseId || 'ai-studio-26611a43-0069-4d7c-9220-ef6e7f278f61';

let testEnv: RulesTestEnvironment;
let adminApp: AdminApp;
let namedDb: AdminFirestore;

const PNG_BYTES = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MP4_BYTES = Uint8Array.from([0, 0, 0, 24, 102, 116, 121, 112]);
const AUDIO_BYTES = Uint8Array.from([26, 69, 223, 163, 1, 2, 3, 4]);
const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');

async function clearNamedFirestoreDatabase(): Promise<void> {
  const hostPort = process.env.FIRESTORE_EMULATOR_HOST || `${FIRESTORE_HOST}:${FIRESTORE_PORT}`;
  const resp = await fetch(
    `http://${hostPort}/emulator/v1/projects/${PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents`,
    { method: 'DELETE' }
  );
  if (!resp.ok) {
    throw new Error(`Failed clearing named Firestore database ${FIRESTORE_DATABASE_ID}: ${await resp.text()}`);
  }
}

describe('Firebase Storage Security Rules - Alba Fitness', () => {
  beforeAll(async () => {
    process.env.FIRESTORE_EMULATOR_HOST ||= `${FIRESTORE_HOST}:${FIRESTORE_PORT}`;

    const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');

    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: firestoreRules,
        host: FIRESTORE_HOST,
        port: FIRESTORE_PORT,
      },
      storage: {
        rules: storageRules,
        host: '127.0.0.1',
        port: 9199,
      },
    });

    adminApp = initializeAdminApp({ projectId: PROJECT_ID }, 'storage-rules-named-db-seed');
    namedDb = getAdminFirestore(adminApp, FIRESTORE_DATABASE_ID);
  }, 30000);

  afterAll(async () => {
    if (adminApp) {
      await deleteAdminApp(adminApp);
    }
    if (testEnv) {
      await testEnv.cleanup();
    }
  }, 15000);

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await clearNamedFirestoreDatabase();
    await testEnv.clearStorage();

    const now = AdminTimestamp.now();
    const futurePro = AdminTimestamp.fromMillis(Date.now() + 30 * 86400 * 1000);

    await namedDb.collection('users').doc('userProm').set({
      uid: 'userProm',
      displayName: 'Promedio',
      goal: 'hypertrophy',
      level: 'beginner',
      weeklyTargetDays: 3,
      inactivityThresholdDays: 3,
      notificationsEnabled: true,
      reminderHour: '08:00',
      lastAttendanceDate: '',
      membershipTier: 'promedio',
      role: 'user',
      proStatus: 'none',
      createdAt: now,
      updatedAt: now,
    });

    await namedDb.collection('users').doc('userPro').set({
      uid: 'userPro',
      displayName: 'Pro',
      goal: 'hypertrophy',
      level: 'advanced',
      weeklyTargetDays: 5,
      inactivityThresholdDays: 3,
      notificationsEnabled: true,
      reminderHour: '08:00',
      lastAttendanceDate: '',
      membershipTier: 'pro',
      role: 'user',
      proStatus: 'active',
      proExpiresAt: futurePro,
      createdAt: now,
      updatedAt: now,
    });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const storage = ctx.storage();
      await uploadBytes(ref(storage, 'users/userPro/public/photos/avatar1.png'), PNG_BYTES, {
        contentType: 'image/png',
      });
      await uploadBytes(ref(storage, 'users/userPro/private/photos/secret_check.png'), PNG_BYTES, {
        contentType: 'image/png',
      });
      await uploadBytes(ref(storage, 'users/userPro/food-scans/lunch.png'), PNG_BYTES, {
        contentType: 'image/png',
      });
      await uploadBytes(ref(storage, 'users/userPro/public/videos/lift.mp4'), MP4_BYTES, {
        contentType: 'video/mp4',
      });
      await uploadBytes(ref(storage, 'users/userPro/private/videos/form_private.mp4'), MP4_BYTES, {
        contentType: 'video/mp4',
      });
      await uploadBytes(ref(storage, 'users/userProm/audios/voice_public.webm'), AUDIO_BYTES, {
        contentType: 'audio/webm',
      });
      await uploadBytes(ref(storage, 'users/userPro/private/audios/voice_private.webm'), AUDIO_BYTES, {
        contentType: 'audio/webm',
      });
      await uploadBytes(ref(storage, 'conversations/userProm__userPro/media/note.webm'), AUDIO_BYTES, {
        contentType: 'audio/webm',
      });
      await uploadBytes(ref(storage, 'users/userPro/private/documents/medical.pdf'), PDF_BYTES, {
        contentType: 'application/pdf',
      });
    });
  }, 20000);

  const storageFor = (uid: string, email: string, verified = true) =>
    testEnv.authenticatedContext(uid, { email, email_verified: verified }).storage();

  it('1. Fotografías públicas: Pro sube y otros usuarios autenticados leen; Promedio no puede subir ni borrar ajenas', async () => {
    const proStorage = storageFor('userPro', 'pro@test.com');
    const promStorage = storageFor('userProm', 'prom@test.com');
    const anonStorage = testEnv.unauthenticatedContext().storage();

    await assertSucceeds(
      uploadBytes(ref(proStorage, 'users/userPro/public/photos/new_pic.png'), PNG_BYTES, {
        contentType: 'image/png',
      })
    );
    await assertSucceeds(getBytes(ref(promStorage, 'users/userPro/public/photos/avatar1.png')));
    await assertFails(getBytes(ref(anonStorage, 'users/userPro/public/photos/avatar1.png')));
    await assertFails(
      uploadBytes(ref(promStorage, 'users/userProm/public/photos/blocked.png'), PNG_BYTES, {
        contentType: 'image/png',
      })
    );
    await assertFails(deleteObject(ref(promStorage, 'users/userPro/public/photos/avatar1.png')));
  });

  it('2. Fotografías privadas y food-scans: SOLO propietario o admin leen; otro usuario es denegado', async () => {
    const proStorage = storageFor('userPro', 'pro@test.com');
    const promStorage = storageFor('userProm', 'prom@test.com');
    const adminStorage = storageFor('adminUid', ADMIN_EMAIL);

    // Owner and Admin can read private photos & food-scans
    await assertSucceeds(getBytes(ref(proStorage, 'users/userPro/private/photos/secret_check.png')));
    await assertSucceeds(getBytes(ref(adminStorage, 'users/userPro/private/photos/secret_check.png')));
    await assertSucceeds(getBytes(ref(proStorage, 'users/userPro/food-scans/lunch.png')));

    // Cross-user read MUST FAIL (fixes old blanket allow read bug!)
    await assertFails(getBytes(ref(promStorage, 'users/userPro/private/photos/secret_check.png')));
    await assertFails(getBytes(ref(promStorage, 'users/userPro/food-scans/lunch.png')));

    // Signed-in user CAN upload their own food-scan image and strictly private progress photo
    await assertSucceeds(
      uploadBytes(ref(promStorage, 'users/userProm/food-scans/my_plate.png'), PNG_BYTES, {
        contentType: 'image/png',
      })
    );
    await assertSucceeds(
      uploadBytes(ref(promStorage, 'users/userProm/private/photos/my_progress.png'), PNG_BYTES, {
        contentType: 'image/png',
      })
    );
  });

  it('3. Vídeos: públicos legibles por usuarios verificados, privados aislados al propietario y Promedio bloqueado al subir', async () => {
    const proStorage = storageFor('userPro', 'pro@test.com');
    const promStorage = storageFor('userProm', 'prom@test.com');

    await assertSucceeds(getBytes(ref(promStorage, 'users/userPro/public/videos/lift.mp4')));
    await assertSucceeds(getBytes(ref(proStorage, 'users/userPro/private/videos/form_private.mp4')));
    await assertFails(getBytes(ref(promStorage, 'users/userPro/private/videos/form_private.mp4')));

    await assertSucceeds(
      uploadBytes(ref(proStorage, 'users/userPro/public/videos/pr.mp4'), MP4_BYTES, {
        contentType: 'video/mp4',
      })
    );
    await assertFails(
      uploadBytes(ref(promStorage, 'users/userProm/public/videos/nope.mp4'), MP4_BYTES, {
        contentType: 'video/mp4',
      })
    );
  });

  it('4. Audios: Promedio puede subir audio público pero privados están bloqueados a terceros', async () => {
    const proStorage = storageFor('userPro', 'pro@test.com');
    const promStorage = storageFor('userProm', 'prom@test.com');

    await assertSucceeds(
      uploadBytes(ref(promStorage, 'users/userProm/audios/comment_note.webm'), AUDIO_BYTES, {
        contentType: 'audio/webm',
      })
    );
    await assertSucceeds(getBytes(ref(proStorage, 'users/userProm/audios/voice_public.webm')));
    await assertFails(getBytes(ref(promStorage, 'users/userPro/private/audios/voice_private.webm')));
    await assertSucceeds(getBytes(ref(proStorage, 'users/userPro/private/audios/voice_private.webm')));
  });

  it('5. Mensajes privados: participantes leen/suben (Promedio solo audio, Pro imagen+audio); terceros denegados', async () => {
    const proStorage = storageFor('userPro', 'pro@test.com');
    const promStorage = storageFor('userProm', 'prom@test.com');
    const outsiderStorage = storageFor('userOutsider', 'outsider@test.com');

    await assertSucceeds(
      getBytes(ref(promStorage, 'conversations/userProm__userPro/media/note.webm'))
    );
    await assertSucceeds(
      getBytes(ref(proStorage, 'conversations/userProm__userPro/media/note.webm'))
    );
    await assertFails(
      getBytes(ref(outsiderStorage, 'conversations/userProm__userPro/media/note.webm'))
    );

    // Promedio can send voice DM, cannot send photo DM
    await assertSucceeds(
      uploadBytes(ref(promStorage, 'conversations/userProm__userPro/media/dm2.webm'), AUDIO_BYTES, {
        contentType: 'audio/webm',
      })
    );
    await assertFails(
      uploadBytes(ref(promStorage, 'conversations/userProm__userPro/media/dm_pic.png'), PNG_BYTES, {
        contentType: 'image/png',
      })
    );
    // Pro can send photo DM
    await assertSucceeds(
      uploadBytes(ref(proStorage, 'conversations/userProm__userPro/media/dm_pic.png'), PNG_BYTES, {
        contentType: 'image/png',
      })
    );
  });

  it('6. Documentos personales: propietario/admin acceden; terceros denegados y ejecutables rechazados', async () => {
    const proStorage = storageFor('userPro', 'pro@test.com');
    const promStorage = storageFor('userProm', 'prom@test.com');
    const adminStorage = storageFor('adminUid', ADMIN_EMAIL);

    await assertSucceeds(getBytes(ref(proStorage, 'users/userPro/private/documents/medical.pdf')));
    await assertSucceeds(getBytes(ref(adminStorage, 'users/userPro/private/documents/medical.pdf')));
    await assertFails(getBytes(ref(promStorage, 'users/userPro/private/documents/medical.pdf')));

    // Reject disallowed MIME type like application/javascript
    await assertFails(
      uploadBytes(ref(proStorage, 'users/userPro/private/documents/payload.js'), PDF_BYTES, {
        contentType: 'application/javascript',
      })
    );
  });

  it('7. Default-deny bloquea rutas arbitrarias de secretos MFA, monetización o roles incluso para dueño o admin cliente', async () => {
    const proStorage = storageFor('userPro', 'pro@test.com');
    const adminStorage = storageFor('adminUid', ADMIN_EMAIL);

    await assertFails(
      uploadBytes(ref(proStorage, 'userMfaSecrets/userPro.json'), PDF_BYTES, {
        contentType: 'application/pdf',
      })
    );
    await assertFails(
      uploadBytes(ref(proStorage, 'users/userPro/security/mfa.json'), PDF_BYTES, {
        contentType: 'application/pdf',
      })
    );
    await assertFails(
      uploadBytes(ref(adminStorage, 'monetization/balances.pdf'), PDF_BYTES, {
        contentType: 'application/pdf',
      })
    );
  });

  it('8. Aislamiento de base nombrada: un perfil Pro en (default) NO autoriza subidas si no existe en la base nombrada', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const defaultDb = ctx.firestore();
      const now = Timestamp.now();
      await setDoc(doc(defaultDb, 'users', 'userDefaultOnly'), {
        uid: 'userDefaultOnly',
        displayName: 'Default Only Pro',
        membershipTier: 'pro',
        role: 'user',
        proStatus: 'active',
        createdAt: now,
        updatedAt: now,
      });
    });

    const defaultOnlyStorage = storageFor('userDefaultOnly', 'defaultonly@test.com');
    await assertFails(
      uploadBytes(ref(defaultOnlyStorage, 'users/userDefaultOnly/public/photos/bypass.png'), PNG_BYTES, {
        contentType: 'image/png',
      })
    );
  });
});

