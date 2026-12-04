// Biblioteca pública: músicas que as pessoas compartilham para outras descobrirem.
// Só entram faixas das fontes livres do app; os limites precisam bater com firestore.rules.
import { shareableTrack } from './social.js';

export const MAX_COMMUNITY = 100;
const SOURCE_ID = /^(au|ia|jm|ht|cc|rb)-/;
const FREE_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(audius\.co|archive\.org|jamendo\.com|hearthis\.at|ccmixter\.org)\//i;

/** Hash curto e estável do id da faixa (FNV-1a, 32 bits, em base 36). */
export function trackKey(id) {
  let hash = 0x811c9dc5;
  for (const char of String(id)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(6, '0');
}

/** Faixa pode ir para a comunidade? Fonte livre conhecida e link da própria fonte (rádios: qualquer host). */
export function communityTrack(value) {
  const track = shareableTrack(value);
  if (!track || !SOURCE_ID.test(track.id)) return null;
  if (track.live) return track;
  return FREE_HOSTS.test(track.url) ? track : null;
}

/** Documento publicTracks/{uid_key}; criadoEm é preenchido por quem grava. */
export function buildCommunityDoc(track, profile) {
  const clean = communityTrack(track);
  if (!clean) return null;
  return {
    id: `${profile.uid}_${trackKey(clean.id)}`,
    data: {
      addedBy: profile.uid,
      addedByName: String(profile.nickname).slice(0, 40),
      key: trackKey(clean.id),
      id: clean.id,
      title: clean.title,
      channel: clean.channel,
      thumbnail: clean.thumbnail,
      url: clean.url,
      live: Boolean(clean.live)
    }
  };
}

/** Lê um documento vindo do servidor (de outra pessoa): refaz e valida tudo. */
export function parseCommunityDoc(docId, data) {
  const track = communityTrack({ id: data?.id, title: data?.title, channel: data?.channel,
    thumbnail: data?.thumbnail, kind: 'audio', url: data?.url, live: data?.live === true });
  if (!track) return null;
  return { docId, track, addedBy: String(data.addedBy ?? ''), addedByName: String(data.addedByName ?? '').slice(0, 40),
    at: Number(data.atMs) || 0 };
}

export function filterCommunity(items, term) {
  const text = String(term ?? '').trim().toLowerCase();
  if (!text) return items;
  return items.filter(({ track, addedByName }) =>
    `${track.title} ${track.channel} ${addedByName}`.toLowerCase().includes(text));
}
