import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export const FIREBASE_PROJECT_ID = 'fifth-ability-d7cdj';
export const FIRESTORE_DATABASE_ID = 'ai-studio-26611a43-0069-4d7c-9220-ef6e7f278f61';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;
let cachedInitError: string | null = null;

function parseServiceAccountJson(raw: string): ServiceAccount | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'MY_FIREBASE_SERVICE_ACCOUNT_JSON') {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed) as ServiceAccount & {
      project_id?: string;
      private_key?: string;
      client_email?: string;
    };
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    if (!parsed.client_email || !parsed.private_key) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isEmulatorEnvironment(): boolean {
  return Boolean(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
  );
}

export function isAdminSdkConfigured(): boolean {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '';
  return parseServiceAccountJson(raw) !== null || isEmulatorEnvironment();
}

export function getAdminApp(): App | null {
  if (cachedApp) return cachedApp;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '';
  const serviceAccount = parseServiceAccountJson(raw);

  if (!serviceAccount && !isEmulatorEnvironment()) {
    cachedInitError =
      'FIREBASE_SERVICE_ACCOUNT_JSON no configurado o inválido (faltan credenciales de cuenta de servicio).';
    return null;
  }

  try {
    const existingApps = getApps();
    if (existingApps.length > 0) {
      cachedApp = existingApps[0];
    } else if (serviceAccount) {
      cachedApp = initializeApp({
        credential: cert(serviceAccount),
        projectId: FIREBASE_PROJECT_ID,
      });
    } else {
      cachedApp = initializeApp({
        projectId: FIREBASE_PROJECT_ID,
      });
    }
    cachedInitError = null;
    return cachedApp;
  } catch (err) {
    cachedInitError =
      err instanceof Error ? err.message : 'Error inicializando Firebase Admin SDK.';
    return null;
  }
}

export function getAdminFirestore(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = getAdminApp();
  if (!app) return null;
  try {
    const db = getFirestore(app, FIRESTORE_DATABASE_ID);
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Ignore if Firestore settings were already frozen on an existing instance
    }
    cachedDb = db;
    cachedInitError = null;
    return cachedDb;
  } catch (err) {
    cachedInitError =
      err instanceof Error ? err.message : 'Error inicializando Firestore Admin SDK.';
    return null;
  }
}

export function getAdminAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = getAdminApp();
  if (!app) return null;
  try {
    cachedAuth = getAuth(app);
    return cachedAuth;
  } catch (err) {
    cachedInitError =
      err instanceof Error ? err.message : 'Error inicializando Auth Admin SDK.';
    return null;
  }
}

export function getAdminStatus(): {
  configured: boolean;
  authConfigured: boolean;
  projectId: string;
  databaseId: string;
  emulator: boolean;
  error: string | null;
} {
  const configured = isAdminSdkConfigured();
  const auth = configured ? getAdminAuth() : null;
  return {
    configured,
    authConfigured: Boolean(auth),
    projectId: FIREBASE_PROJECT_ID,
    databaseId: FIRESTORE_DATABASE_ID,
    emulator: isEmulatorEnvironment(),
    error: configured ? cachedInitError : 'FIREBASE_SERVICE_ACCOUNT_JSON no configurado.',
  };
}
