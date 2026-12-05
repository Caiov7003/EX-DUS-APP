// Biblioteca pública no Firestore (coleção publicTracks) e denúncias (reports).
import {
  collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch
} from 'firebase/firestore';
import { getServices } from './firebase.js';
import {
  MAX_COMMUNITY, MAX_PUBLIC_PLAYLISTS, buildCommunityDoc, buildPlaylistDoc, parseCommunityDoc, parsePlaylistHeader,
  parsePlaylistTracks
} from '../domain/community.js';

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



// ---------- Playlists públicas: publicPlaylists/{uid_chave} + subcoleção tracks/{00..49} ----------

export function watchPlaylists(callback) {
  const q = query(collection(db(), 'publicPlaylists'), orderBy('criadoEm', 'desc'), limit(MAX_PUBLIC_PLAYLISTS));
  return onSnapshot(q, snapshot => callback(snapshot.docs
    .map(d => parsePlaylistHeader(d.id, { ...d.data(), atMs: millis(d.data().criadoEm) })).filter(Boolean)),
  error => console.warn(error));
}

/** Publica (tudo ou nada). Lança 'invalid' sem faixas válidas; 'permission-denied' se já existe uma com esse nome. */
export async function sharePlaylist(playlist, profile) {
  const entry = buildPlaylistDoc(playlist, profile);
  if (!entry) throw Object.assign(new Error('invalid'), { code: 'invalid' });
  const batch = writeBatch(db());
  batch.set(doc(db(), 'publicPlaylists', entry.id), { ...entry.header, criadoEm: serverTimestamp() });
  for (const track of entry.tracks) batch.set(doc(db(), 'publicPlaylists', entry.id, 'tracks', track.docId), track.data);
  await batch.commit();
}

const trackDocs = docId => getDocs(query(collection(db(), 'publicPlaylists', docId, 'tracks'), orderBy('pos')));

/** Faixas já validadas, prontas para tocar ou salvar. */
export async function fetchPlaylistTracks(docId) {
  const rows = await trackDocs(docId);
  return parsePlaylistTracks(rows.docs.map(d => d.data()));
}

export async function removePlaylist(docId) {
  const rows = await trackDocs(docId);
  const batch = writeBatch(db());
  rows.docs.forEach(d => batch.delete(doc(db(), 'publicPlaylists', docId, 'tracks', d.id)));
  batch.delete(doc(db(), 'publicPlaylists', docId));
  await batch.commit();
}
