import { initializeApp } from 'firebase/app';
import {
  AuthError,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updatePassword,
  updateProfile,
  UserCredential,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const storage = getStorage(app);
auth.languageCode = 'es';

setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore if browser restricts storage persistence
});

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGmail(emailHint?: string): Promise<UserCredential | null> {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');

  const trimmedHint = (emailHint || '').trim();
  if (trimmedHint && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedHint)) {
    provider.setCustomParameters({
      prompt: 'select_account',
      login_hint: trimmedHint,
    });
  } else {
    provider.setCustomParameters({
      prompt: 'select_account',
    });
  }

  try {
    return await signInWithPopup(auth, provider);
  } catch (error) {
    const authErr = error as AuthError | undefined;
    if (
      authErr?.code === 'auth/popup-blocked' ||
      authErr?.code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw error;
  }
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<UserCredential> {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName: string
): Promise<UserCredential> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim().slice(0, 80);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
  }
  await sendEmailVerification(cred.user).catch(() => {});
  return cred;
}

export async function sendPasswordResetForEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export function userHasPasswordProvider(): boolean {
  const user = auth.currentUser;
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export async function updateOrLinkUserPassword(
  currentPassword: string,
  newPassword: string
): Promise<'updated' | 'linked'> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Debes iniciar sesión para configurar o cambiar tu contraseña.');
  }
  if (newPassword.length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }

  const hasPassword = user.providerData.some((p) => p.providerId === 'password');
  if (hasPassword) {
    if (!currentPassword) {
      throw new Error('Ingresa tu contraseña actual para confirmar el cambio.');
    }
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
    return 'updated';
  }

  const cred = EmailAuthProvider.credential(user.email, newPassword);
  try {
    await linkWithCredential(user, cred);
    return 'linked';
  } catch (error) {
    const code = (error as AuthError | undefined)?.code;
    if (code === 'auth/requires-recent-login') {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ login_hint: user.email });
      await reauthenticateWithPopup(user, provider);
      await linkWithCredential(user, cred);
      return 'linked';
    }
    throw error;
  }
}

export async function reauthenticateCurrentUser(currentPassword?: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No hay una sesión activa.');
  }
  const hasPassword = user.providerData.some((p) => p.providerId === 'password');
  if (hasPassword && currentPassword && user.email) {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    return;
  }
  if (user.providerData.some((p) => p.providerId === 'google.com')) {
    const provider = new GoogleAuthProvider();
    if (user.email) provider.setCustomParameters({ login_hint: user.email });
    await reauthenticateWithPopup(user, provider);
    return;
  }
  if (hasPassword && user.email) {
    throw new Error('Ingresa tu contraseña actual para confirmar la eliminación de cuenta.');
  }
}

export async function deleteCurrentAuthUser(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('No hay una sesión activa.');
  await deleteUser(user);
}

export async function completeGmailRedirect(): Promise<UserCredential | null> {
  return getRedirectResult(auth);
}

export function requireVerifiedSession(expectedUid?: string): void {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Debes mantener una sesión verificada para realizar esta acción.');
  }
  if (expectedUid !== undefined && !/^[a-zA-Z0-9_\-]{1,128}$/.test(expectedUid)) {
    throw new Error('Identificador de usuario no válido.');
  }
}

export function authErrorToSpanish(error: unknown): string {
  const code = (error as AuthError | undefined)?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos desde este dispositivo. Espera unos minutos antes de volver a intentarlo.';
    case 'auth/user-disabled':
      return 'Esta cuenta ha sido deshabilitada temporalmente.';
    case 'auth/popup-blocked':
      return 'Tu navegador bloqueó la ventana de Google. Permite las ventanas emergentes o intenta de nuevo.';
    case 'auth/network-request-failed':
      return 'Sin conexión a internet. Revisa tu red e intenta nuevamente.';
    case 'auth/unauthorized-domain':
      return 'Este dominio aún no está autorizado en Firebase Authentication.';
    case 'auth/account-exists-with-different-credential':
      return 'Ya existe una cuenta registrada con ese correo usando otro método de acceso.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos. Verifica tus datos e intenta nuevamente.';
    case 'auth/weak-password':
      return 'La contraseña es muy débil. Usa al menos 6 caracteres combinando letras y números.';
    case 'auth/email-already-in-use':
      return 'Ese correo ya tiene una cuenta registrada. Inicia sesión o usa Google.';
    case 'auth/requires-recent-login':
      return 'Por seguridad, vuelve a confirmar tu identidad reciente para realizar este cambio.';
    case 'auth/operation-not-allowed':
      return 'El acceso con correo y contraseña aún no está habilitado en Firebase Authentication. Usa Continuar con Gmail o habilita Correo/Contraseña en Firebase Console.';
    case 'auth/provider-already-linked':
      return 'Tu cuenta ya tiene una contraseña vinculada.';
    default:
      if (error instanceof Error && error.message && !error.message.includes('Firebase:')) {
        return error.message;
      }
      return 'No pudimos completar el acceso. Intenta nuevamente.';
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Por favor revisa tu configuración de Firebase (cliente sin conexión).');
    }
  }
}
