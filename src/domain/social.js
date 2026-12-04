// Regras do lado social (amigos, presença, chat) sem Firebase nem DOM.
// Os limites daqui precisam ser os mesmos do arquivo firestore.rules.
import { toTrack } from './library.js';

export const MAX_MESSAGE = 500;
export const MAX_SHARED_TRACKS = 50;
export const MAX_LISTENING = 120;
export const ONLINE_WINDOW_MS = 5 * 60 * 1000; // sem sinal por 5 min = offline
export const HEARTBEAT_MS = 2 * 60 * 1000;

/** Id estável da dupla (mesmo para os dois lados): uids em ordem, ligados por "_". */
export const sortedUsers = (a, b) => (a < b ? [a, b] : [b, a]);
export const pairId = (a, b) => sortedUsers(a, b).join('_');

export const normalizeSearch = term => String(term ?? '').normalize('NFC').trim().toLowerCase();

/** Hash do e-mail: permite achar alguém pelo e-mail sem publicar o e-mail. */
export async function emailHash(email, subtle = globalThis.crypto?.subtle) {
  const value = normalizeSearch(email);
  if (!value || !subtle) return '';
  const bytes = await subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Texto do "ouvindo agora" (vazio quando nada toca ou a pessoa não quer mostrar). */
export function listeningText(track, { show = true } = {}) {
  if (!show || !track?.title) return '';
  const text = track.live ? `📻 ${track.title}` : `${track.title}${track.channel ? ` — ${track.channel}` : ''}`;
  return [...text].slice(0, MAX_LISTENING).join('');
}

/** Documento publicProfiles/{uid}; lastSeen é preenchido por quem grava (horário do servidor). */
export function buildPublicProfile(profile, { online, listening, hash }) {
  return {
    uid: profile.uid,
    nickname: profile.nickname,
    nicknameLower: normalizeSearch(profile.nickname),
    avatarUrl: String(profile.avatarUrl ?? ''),
    emailHash: hash ?? '',
    generosMusicais: Array.isArray(profile.generosMusicais) ? profile.generosMusicais.slice(0, 5) : [],
    online: Boolean(online),
    ouvindoAgora: online ? String(listening ?? '') : ''
  };
}

export function isOnline(profile, now = Date.now()) {
  return Boolean(profile?.online) && now - (profile.lastSeenMs ?? 0) < ONLINE_WINDOW_MS;
}

export function presenceLabel(profile, now = Date.now()) {
  if (!isOnline(profile, now)) return 'Offline';
  return profile.ouvindoAgora ? `Ouvindo: ${profile.ouvindoAgora}` : 'Online';
}

/** Relação vista por "selfUid": amigo, pedido recebido ou enviado. */
export function relation(friendship, selfUid) {
  if (friendship.status === 'accepted') return 'friend';
  return friendship.to === selfUid ? 'incoming' : 'outgoing';
}

export const otherUid = (friendship, selfUid) => friendship.users.find(uid => uid !== selfUid);

/** Só músicas da internet podem ser enviadas: arquivos do aparelho não existem para o amigo. */
const isWeb = url => /^https?:\/\//.test(String(url ?? ''));

export function shareableTrack(value) {
  const track = toTrack(value);
  if (!track || !isWeb(track.url)) return null;
  const clean = { id: track.id, title: track.title.slice(0, 200), channel: track.channel.slice(0, 200),
    thumbnail: isWeb(track.thumbnail) ? track.thumbnail : '', kind: 'audio', url: track.url };
  if (track.album) clean.album = track.album.slice(0, 200);
  if (track.live) clean.live = true;
  return clean;
}

export function shareablePlaylist(playlist) {
  const tracks = (playlist?.tracks ?? []).map(shareableTrack).filter(Boolean).slice(0, MAX_SHARED_TRACKS);
  const name = String(playlist?.name ?? '').slice(0, 40);
  return name && tracks.length ? { name, tracks } : null;
}

const EMPTY = Object.freeze({});

/** Corpo da mensagem pronto para gravar (sem from/criadoEm, que o serviço acrescenta). */
export function buildMessage(kind, payload) {
  if (kind === 'texto') {
    const texto = String(payload ?? '').trim();
    return texto ? { tipo: 'texto', texto: [...texto].slice(0, MAX_MESSAGE).join(''), track: EMPTY, playlist: EMPTY } : null;
  }
  if (kind === 'musica') {
    const track = shareableTrack(payload);
    return track ? { tipo: 'musica', texto: '', track, playlist: EMPTY } : null;
  }
  if (kind === 'playlist') {
    const playlist = shareablePlaylist(payload);
    return playlist ? { tipo: 'playlist', texto: '', track: EMPTY, playlist } : null;
  }
  return null;
}

/** Mensagem recebida: tudo vem de outra pessoa, então é refeito e validado. */
export function parseMessage(id, data) {
  const base = { id, from: String(data?.from ?? ''), at: Number(data?.atMs) || 0 };
  if (data?.tipo === 'texto' && typeof data.texto === 'string') return { ...base, kind: 'texto', text: data.texto };
  if (data?.tipo === 'musica') {
    const track = shareableTrack(data.track);
    return track ? { ...base, kind: 'musica', track } : null;
  }
  if (data?.tipo === 'playlist') {
    const playlist = shareablePlaylist(data.playlist);
    return playlist ? { ...base, kind: 'playlist', playlist } : null;
  }
  return null;
}
