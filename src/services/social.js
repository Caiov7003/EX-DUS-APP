// Amigos, presença e chat no Firestore (coleções publicProfiles, friendships, chats).
import {
  collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp,
  setDoc, updateDoc, where, addDoc
} from 'firebase/firestore';
import { getServices } from './firebase.js';
import {
  buildPublicProfile, emailHash, generateFriendId, normalizeSearch, pairId, parseFriendId, parseMessage, safeAvatar,
  sortedUsers
} from '../domain/social.js';

const db = () => getServices().db;
const MAX_HISTORY = 100;
const MAX_RESULTS = 10;

const millis = value => (typeof value?.toMillis === 'function' ? value.toMillis() : 0);

const readProfile = snapshot => (snapshot.exists()
  ? { ...snapshot.data(), avatarUrl: safeAvatar(snapshot.data().avatarUrl), lastSeenMs: millis(snapshot.data().lastSeen) }
  : null);

/**
 * ID único do usuário. O documento friendIds/{código} só pode ser criado uma vez
 * (as regras negam atualizar), então dois usuários nunca ficam com o mesmo ID.
 */
export async function ensureFriendId(uid) {
  const own = await getDoc(doc(db(), 'publicProfiles', uid));
  if (own.exists() && own.data().amigoId) return own.data().amigoId;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateFriendId();
    try {
      await setDoc(doc(db(), 'friendIds', code), { uid, criadoEm: serverTimestamp() });
      return code;
    } catch (error) {
      if (error?.code !== 'permission-denied') throw error; // código já existe: sorteia outro
    }
  }
  throw new Error('sem ID');
}

/** Perfil dono de um ID de amigo (ou null). */
async function findByFriendId(code) {
  const owner = await getDoc(doc(db(), 'friendIds', code));
  if (!owner.exists()) return null;
  return readProfile(await getDoc(doc(db(), 'publicProfiles', owner.data().uid)));
}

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
  const code = parseFriendId(term);
  if (code) {
    const [byId, byName] = await Promise.all([findByFriendId(code), searchByNickname(text)]);
    const all = [byId, ...byName].filter(p => p && p.uid !== selfUid);
    return all.filter((p, i) => all.findIndex(o => o.uid === p.uid) === i);
  }
  return searchByNickname(text, selfUid);
}

async function searchByNickname(text, selfUid) {
  const profiles = collection(db(), 'publicProfiles');
  let q;
  if (text.includes('@')) {
    const hash = await emailHash(text);
    if (!hash) return [];
    q = query(profiles, where('emailHash', '==', hash), limit(MAX_RESULTS));
  } else {
    q = query(profiles, where('nicknameLower', '>=', text), where('nicknameLower', '<=', `${text}\uf8ff`),
      orderBy('nicknameLower'), limit(MAX_RESULTS));
  }
  const found = await getDocs(q);
  return found.docs.map(readProfile).filter(p => p && p.uid !== selfUid);
}

/** Perfil público de uma pessoa (ou null). */
export async function getPublicProfile(uid) {
  return readProfile(await getDoc(doc(db(), 'publicProfiles', uid)));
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


