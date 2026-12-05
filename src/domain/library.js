// Histórico e playlists como dados puros (sem DOM nem armazenamento).

export const MAX_RECENT = 20;
export const MAX_PLAYLIST_NAME = 40;

/** Mantém só o que o app usa e descarta registros corrompidos. */
export function toTrack(value) {
  if (!value || typeof value.id !== 'string' || typeof value.title !== 'string') return null;
  const base = {
    id: value.id,
    title: value.title,
    channel: String(value.channel ?? ''),
    thumbnail: String(value.thumbnail ?? '')
  };
  if (value.album) base.album = String(value.album);
  // content:// (Android) e exodus-file:// (Windows) são arquivos do aparelho. blob: (navegador) morre ao fechar e não é guardado.
  if (value.kind === 'audio' && /^(https|content|exodus-file):\/\//.test(value.url)) return { ...base, kind: 'audio', url: value.url, ...(value.live ? { live: true } : {}) };
  // Rádios ao vivo e links diretos (id url-): podem ser http (o player nativo permite).
  if (value.kind === 'audio' && (value.live === true || value.id.startsWith('url-')) && /^http:\/\//.test(value.url)) return { ...base, kind: 'audio', url: value.url, ...(value.live ? { live: true } : {}) };
  return null;
}

const tracks = list => (Array.isArray(list) ? list : []).map(toTrack).filter(Boolean);

/** Arquivos escolhidos que continuam abrindo depois de fechar o app. */
export const cleanLocal = tracks;

export const cleanRecent = list => tracks(list).slice(0, MAX_RECENT);

export function addRecent(list, track) {
  return cleanRecent([track, ...list.filter(item => item.id !== track.id)]);
}

export function cleanPlaylists(list) {
  return (Array.isArray(list) ? list : [])
    .filter(item => item && typeof item.id === 'string' && typeof item.name === 'string')
    .map(item => ({ id: item.id, name: item.name, tracks: tracks(item.tracks) }));
}

export const normalizePlaylistName = name =>
  [...String(name ?? '').trim()].slice(0, MAX_PLAYLIST_NAME).join('');

export function createPlaylist(playlists, name, id) {
  const clean = normalizePlaylistName(name);
  return clean ? [...playlists, { id, name: clean, tracks: [] }] : playlists;
}

export function addToPlaylist(playlists, playlistId, track) {
  const saved = toTrack(track);
  if (!saved) return playlists;
  return playlists.map(p => (p.id !== playlistId || p.tracks.some(t => t.id === saved.id)
    ? p : { ...p, tracks: [...p.tracks, saved] }));
}

export function removeFromPlaylist(playlists, playlistId, trackId) {
  return playlists.map(p => (p.id !== playlistId
    ? p : { ...p, tracks: p.tracks.filter(t => t.id !== trackId) }));
}
