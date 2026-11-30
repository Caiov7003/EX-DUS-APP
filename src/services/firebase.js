import { Capacitor } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver
} from 'firebase/auth';
import { initializeFirestore, persistentLocalCache } from 'firebase/firestore';
import { firebaseConfig } from '../firebase-config.js';

export const isNative = Capacitor.isNativePlatform();

let services = null;

export function getServices() {
  if (services) return services;
  const app = initializeApp(firebaseConfig);
  // initializeAuth (e não getAuth) evita carregar o fluxo de popup no WebView.
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    ...(isNative ? {} : { popupRedirectResolver: browserPopupRedirectResolver })
  });
  // Cache em disco: quem já entrou abre o app mesmo sem internet.
  const db = initializeFirestore(app, { localCache: persistentLocalCache() });
  services = { auth, db };
  return services;
}
