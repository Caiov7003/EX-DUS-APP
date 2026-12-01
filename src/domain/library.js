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
  if (value.kind === 'youtube' && value.videoId) return { ...base, kind: 'youtube', videoId: String(value.videoId) };
  if (value.kind === 'audio' && /^https:\/\//.test(value.url)) return { ...base, kind: 'audio', url: value.url };
  return null;
}

const tracks = list => (Array.isArray(list) ? list : []).map(toTrack).filter(Boolean);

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
  return playlists.map(p => (p.id !== playlistId || p.tracks.some(t => t.id === track.id)
    ? p : { ...p, tracks: [...p.tracks, toTrack(track)] }));
}

export function removeFromPlaylist(playlists, playlistId, trackId) {
  return playlists.map(p => (p.id !== playlistId
    ? p : { ...p, tracks: p.tracks.filter(t => t.id !== trackId) }));
}
