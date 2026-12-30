import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export interface FirebaseAppletConfigShape {
  projectId?: string;
  firestoreDatabaseId?: string;
}

const REMIX_PROJECT_PLACEHOLDER = 'remixed-project-id';
const REMIX_DB_PLACEHOLDER = 'remixed-firestore-database-id';

let configOverrideForTests: FirebaseAppletConfigShape | null | undefined = undefined;
let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;
let cachedInitError: string | null = null;

function loadFirebaseAppletConfig(): FirebaseAppletConfigShape | null {
  if (configOverrideForTests !== undefined) {
    return configOverrideForTests;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      return null;
    }
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfigShape;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resolveValidFirebaseConfig(): {
  projectId: string;
  firestoreDatabaseId: string;
} | null {
  const cfg = loadFirebaseAppletConfig();
  const projectId = typeof cfg?.projectId === 'string' ? cfg.projectId.trim() : '';
  const firestoreDatabaseId =
    typeof cfg?.firestoreDatabaseId === 'string' ? cfg.firestoreDatabaseId.trim() : '';

  if (
    !projectId ||
    projectId === REMIX_PROJECT_PLACEHOLDER ||
    firestoreDatabaseId === REMIX_DB_PLACEHOLDER
  ) {
    return null;
  }

  return {
    projectId,
    firestoreDatabaseId,
  };
}

const initialConfig = resolveValidFirebaseConfig();
export const FIREBASE_PROJECT_ID = initialConfig?.projectId || '';
export const FIRESTORE_DATABASE_ID = initialConfig?.firestoreDatabaseId || '';

export function isEmulatorEnvironment(): boolean {
  return Boolean(
    process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST
  );
}

export function isAdminSdkConfigured(): boolean {
  return resolveValidFirebaseConfig() !== null;
}

export function getAdminApp(): App | null {
  if (cachedApp) return cachedApp;

  const config = resolveValidFirebaseConfig();
  if (!config) {
    cachedInitError =
      'Firebase no está provisionado en firebase-applet-config.json (projectId ausente o placeholder).';
    return null;
  }

  try {
    cachedApp = getApps().length
      ? getApp()
      : initializeApp({
          projectId: config.projectId,
        });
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
  if (
    process.env.VITEST === 'true' &&
    !process.env.GOOGLE_APPLICATION_CREDENTIALS &&
    !process.env.FIRESTORE_EMULATOR_HOST &&
    configOverrideForTests === undefined
  ) {
    return null;
  }
  const config = resolveValidFirebaseConfig();
  const app = getAdminApp();
  if (!app || !config) return null;
  try {
    const db =
      config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)'
        ? getFirestore(app, config.firestoreDatabaseId)
        : getFirestore(app);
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
  const config = resolveValidFirebaseConfig();
  const configured = config !== null;
  const auth = configured ? getAdminAuth() : null;
  return {
    configured,
    authConfigured: Boolean(auth),
    projectId: config?.projectId || '',
    databaseId: config?.firestoreDatabaseId || '(default)',
    emulator: isEmulatorEnvironment(),
    error: configured
      ? cachedInitError
      : 'Firebase no está provisionado en firebase-applet-config.json.',
  };
}

/**
 * Test-only helper to override firebase-applet-config.json resolution and reset cached Admin SDK handles.
 */
export function setFirebaseAppletConfigOverrideForTests(
  override: FirebaseAppletConfigShape | null | undefined
): void {
  configOverrideForTests = override;
  cachedApp = null;
  cachedDb = null;
  cachedAuth = null;
  cachedInitError = null;
}
