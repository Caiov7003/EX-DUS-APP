// Amigos, presença e chat no Firestore (coleções publicProfiles, friendships, chats).
import {
  collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp,
  setDoc, updateDoc, where, addDoc
} from 'firebase/firestore';
import { getServices } from './firebase.js';
import {
  buildPublicProfile, emailHash, normalizeSearch, pairId, parseMessage, sortedUsers
} from '../domain/social.js';

const db = () => getServices().db;
const MAX_HISTORY = 100;
const MAX_RESULTS = 10;

const millis = value => (typeof value?.toMillis === 'function' ? value.toMillis() : 0);

const readProfile = snapshot => (snapshot.exists()
  ? { ...snapshot.data(), lastSeenMs: millis(snapshot.data().lastSeen) } : null);

let hashCache = { email: null, hash: '' };

/** Cria ou atualiza o perfil público e a presença da pessoa. */
export async function publishProfile(profile, { online, listening }) {
  if (hashCache.email !== profile.email) hashCache = { email: profile.email, hash: await emailHash(profile.email) };
  const data = buildPublicProfile(profile, { online, listening, hash: hashCache.hash });
  await setDoc(doc(db(), 'publicProfiles', profile.uid), { ...data, lastSeen: serverTimestamp() });
}

/** Busca por apelido (começa com) ou e-mail completo (comparado pelo hash). */
export async function searchUsers(term, selfUid) {
  const text = normalizeSearch(term);
  if (!text) return [];
  const profiles = collection(db(), 'publicProfiles');
  let q;
  if (text.includes('@')) {
    const hash = await emailHash(text);
    if (!hash) return [];
    q = query(profiles, where('emailHash', '==', hash), limit(MAX_RESULTS));
  } else {
    q = query(profiles, where('nicknameLower', '>=', text), where('nicknameLower', '<=', `${text}`),
      orderBy('nicknameLower'), limit(MAX_RESULTS));
  }
  const found = await getDocs(q);
  return found.docs.map(readProfile).filter(p => p && p.uid !== selfUid);
}

export function watchProfile(uid, callback) {
  return onSnapshot(doc(db(), 'publicProfiles', uid), snapshot => callback(readProfile(snapshot)),
    error => console.warn(error));
}

/** Todos os pedidos e amizades da pessoa, ao vivo. */
export function watchFriendships(uid, callback) {
  const q = query(collection(db(), 'friendships'), where('users', 'array-contains', uid));
  return onSnapshot(q, snapshot => callback(snapshot.docs.map(d => ({ id: d.id, ...d.data() }))),
    error => console.warn(error));
}

export function sendRequest(selfUid, otherId) {
  const id = pairId(selfUid, otherId);
  return setDoc(doc(db(), 'friendships', id), {
    users: sortedUsers(selfUid, otherId), from: selfUid, to: otherId, status: 'pending',
    criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp()
  });
}

export const acceptRequest = id => updateDoc(doc(db(), 'friendships', id),
  { status: 'accepted', atualizadoEm: serverTimestamp() });

/** Recusar, cancelar um pedido ou desfazer a amizade. */
export const removeFriendship = id => deleteDoc(doc(db(), 'friendships', id));

export function watchMessages(chatId, callback) {
  const q = query(collection(db(), 'chats', chatId, 'messages'), orderBy('criadoEm', 'desc'), limit(MAX_HISTORY));
  return onSnapshot(q, snapshot => {
    const list = snapshot.docs.map(d => parseMessage(d.id, { ...d.data(), atMs: millis(d.data().criadoEm) }))
      .filter(Boolean).reverse();
    callback(list);
  }, error => console.warn(error));
}

export function sendMessage(chatId, selfUid, body) {
  return addDoc(collection(db(), 'chats', chatId, 'messages'),
    { ...body, from: selfUid, criadoEm: serverTimestamp() });
}


