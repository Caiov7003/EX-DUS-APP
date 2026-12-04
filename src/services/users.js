import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { getServices } from './firebase.js';
import { buildProfile } from '../domain/profile.js';

const TIMEOUT_MS = 15000;

function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const userRef = uid => doc(getServices().db, 'users', uid);

/**
 * Retorna o perfil ou null se ainda não existir.
 * Falhas de rede lançam erro: não podem ser confundidas com primeiro acesso.
 */
export async function fetchProfile(uid) {
  const snapshot = await withTimeout(getDoc(userRef(uid)));
  if (snapshot.exists()) return snapshot.data();
  if (snapshot.metadata.fromCache) throw new Error('offline');
  return null;
}

export async function saveGenres(uid, generosMusicais) {
  return withTimeout(runTransaction(getServices().db, async transaction => {
    const ref = userRef(uid);
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('perfil inexistente');
    transaction.update(ref, { generosMusicais, atualizadoEm: serverTimestamp() });
  }));
}

/** Troca a foto (link https ou imagem pequena embutida) no perfil privado. */
export async function saveAvatar(uid, avatarUrl) {
  return withTimeout(runTransaction(getServices().db, async transaction => {
    const ref = userRef(uid);
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('perfil inexistente');
    transaction.update(ref, { avatarUrl, atualizadoEm: serverTimestamp() });
  }));
}

export async function saveNickname(user, nickname) {
  // Transação: exige conexão e não sobrescreve dados salvos em outro aparelho.
  return withTimeout(runTransaction(getServices().db, async transaction => {
    const ref = userRef(user.uid);
    const snapshot = await transaction.get(ref);
    const existing = snapshot.exists() ? snapshot.data() : null;
    const profile = buildProfile(existing, user, nickname);
    transaction.set(ref, {
      ...profile,
      criadoEm: existing?.criadoEm ?? serverTimestamp(),
      atualizadoEm: serverTimestamp()
    });
    return profile;
  }));
}
