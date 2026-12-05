// Biblioteca pública: músicas que as pessoas compartilham para outras descobrirem.
// Só entram faixas das fontes livres do app; os limites precisam bater com firestore.rules.
import { shareableTrack } from './social.js';
import { isDirect, isPublicHost } from './direct.js';

export const MAX_COMMUNITY = 100;
const SOURCE_ID = /^(au|ia|jm|ht|cc|rb|url)-/;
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
  // Link direto de áudio (adicionado pela pessoa): qualquer host público, não rede interna.
  if (isDirect(track)) return isPublicHost(track.url) ? track : null;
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

/** Quantas faixas da lista são links diretos (a pessoa precisa confirmar que pode compartilhá-los). */
export const directCount = tracks => tracks.filter(isDirect).length;

export function filterCommunity(items, term) {
  const text = String(term ?? '').trim().toLowerCase();
  if (!text) return items;
  return items.filter(({ track, addedByName }) =>
    `${track.title} ${track.channel} ${addedByName}`.toLowerCase().includes(text));
}

// ---------- Playlists públicas ----------
export const MAX_PUBLIC_PLAYLISTS = 50;
export const MAX_PLAYLIST_TRACKS = 50;
export const PLAYLIST_NAME_MAX = 40;

/**
 * Faixas de uma playlist que podem ir para a comunidade (fontes livres), no máximo 50.
 * "skipped" conta as que ficaram de fora (arquivos do aparelho ou fontes desconhecidas);
 * "trimmed" as válidas que passaram do limite.
 */
export function communityPlaylist(playlist) {
  const seen = new Set();
  const tracks = [];
  let skipped = 0;
  let trimmed = 0;
  for (const value of playlist?.tracks ?? []) {
    const track = communityTrack(value);
    if (!track) skipped += 1;
    else if (seen.has(track.id)) continue;
    else if (tracks.length >= MAX_PLAYLIST_TRACKS) trimmed += 1;
    else { seen.add(track.id); tracks.push(track); }
  }
  const name = [...String(playlist?.name ?? '').trim()].slice(0, PLAYLIST_NAME_MAX).join('');
  return { name, tracks, skipped, trimmed };
}

const trackFields = (track, pos) => ({
  pos, id: track.id, title: track.title, channel: track.channel,
  thumbnail: track.thumbnail, url: track.url, live: Boolean(track.live)
});

/** Cabeçalho + faixas (uma por documento, para as regras validarem cada uma). */
export function buildPlaylistDoc(playlist, profile) {
  const { name, tracks } = communityPlaylist(playlist);
  if (!name || !tracks.length) return null;
  const key = trackKey(name.toLowerCase());
  return {
    id: `${profile.uid}_${key}`,
    header: {
      addedBy: profile.uid,
      addedByName: String(profile.nickname).slice(0, 40),
      key,
      name,
      cover: tracks.find(t => t.thumbnail)?.thumbnail ?? '',
      count: tracks.length
    },
    tracks: tracks.map((track, index) => ({ docId: String(index).padStart(2, '0'), data: trackFields(track, index) }))
  };
}

/** Cabeçalho vindo do servidor (de outra pessoa): revalida tudo. */
export function parsePlaylistHeader(docId, data) {
  const name = typeof data?.name === 'string' ? data.name.trim().slice(0, PLAYLIST_NAME_MAX) : '';
  const count = Number(data?.count);
  if (!name || !(count >= 1 && count <= MAX_PLAYLIST_TRACKS)) return null;
  const cover = /^https:\/\//.test(data.cover ?? '') ? data.cover : '';
  return { docId, name, count, cover, addedBy: String(data.addedBy ?? ''),
    addedByName: String(data.addedByName ?? '').slice(0, 40), at: Number(data.atMs) || 0 };
}

/** Faixas de uma playlist pública, na ordem de "pos"; descarta o que não for válido. */
export function parsePlaylistTracks(rows) {
  return [...rows].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0))
    .map(row => communityTrack({ id: row.id, title: row.title, channel: row.channel, thumbnail: row.thumbnail,
      kind: 'audio', url: row.url, live: row.live === true }))
    .filter(Boolean);
}

export function filterPlaylists(items, term) {
  const text = String(term ?? '').trim().toLowerCase();
  if (!text) return items;
  return items.filter(item => `${item.name} ${item.addedByName}`.toLowerCase().includes(text));
}
