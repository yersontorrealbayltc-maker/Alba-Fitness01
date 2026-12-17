import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { markAppBootStart } from './utils/perf';
import { applyLightModeDocumentClass } from './utils/lightModePreference';
import { installGlobalClientErrorHandlers } from './utils/clientErrorReporter';

markAppBootStart();
applyLightModeDocumentClass();
installGlobalClientErrorHandlers();

let cleanupOnlineListener: (() => void) | null = null;

if (import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      cleanupOnlineListener?.();
      if (!registration) return;
      const checkForUpdate = () => {
        registration.update().catch(() => {});
      };
      window.addEventListener('online', checkForUpdate);
      cleanupOnlineListener = () => {
        window.removeEventListener('online', checkForUpdate);
      };
    },
    onRegisterError(error) {
      console.warn('Service Worker registration error:', error);
    },
  });
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      registrations.forEach((registration) => {
        registration.unregister().catch(() => {});
      });
    })
    .catch(() => {});
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    cleanupOnlineListener?.();
    cleanupOnlineListener = null;
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
