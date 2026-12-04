// Biblioteca pública no Firestore (coleção publicTracks) e denúncias (reports).
import {
  collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc
} from 'firebase/firestore';
import { getServices } from './firebase.js';
import { MAX_COMMUNITY, buildCommunityDoc, parseCommunityDoc } from '../domain/community.js';

const db = () => getServices().db;
const millis = value => (typeof value?.toMillis === 'function' ? value.toMillis() : 0);

/** Lista ao vivo, da mais nova para a mais antiga. */
export function watchCommunity(callback) {
  const q = query(collection(db(), 'publicTracks'), orderBy('criadoEm', 'desc'), limit(MAX_COMMUNITY));
  return onSnapshot(q, snapshot => callback(snapshot.docs
    .map(d => parseCommunityDoc(d.id, { ...d.data(), atMs: millis(d.data().criadoEm) })).filter(Boolean)),
  error => console.warn(error));
}

/** Compartilha uma faixa. Lança 'invalid' se ela não puder ir para a comunidade; 'permission-denied' se já foi compartilhada. */
export async function shareTrack(track, profile) {
  const entry = buildCommunityDoc(track, profile);
  if (!entry) throw Object.assign(new Error('invalid'), { code: 'invalid' });
  await setDoc(doc(db(), 'publicTracks', entry.id), { ...entry.data, criadoEm: serverTimestamp() });
}

export const removeShared = docId => deleteDoc(doc(db(), 'publicTracks', docId));

/** Denúncia (só quem administra o projeto lê, pelo console do Firebase). */
export function reportShared(docId, uid, reason = 'conteudo') {
  return setDoc(doc(db(), 'reports', `${docId}_${uid}`),
    { trackId: docId, by: uid, motivo: reason, criadoEm: serverTimestamp() });
}


