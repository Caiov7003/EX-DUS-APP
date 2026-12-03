// Faixas do aparelho no formato do player, e como agrupá-las.

export const UNKNOWN_ARTIST = 'Artista desconhecido';
export const UNKNOWN_ALBUM = 'Sem álbum';

/** "01_minha-musica.mp3" vira "01 minha-musica". */
export const titleFromFile = name =>
  String(name ?? '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' ').trim() || 'Sem nome';

/**
 * item: { url, title?, name?, artist?, album? }. Sem etiquetas, usa o nome do
 * arquivo e entende "Artista - Música".
 */
export function toLocalTrack({ url, title, name, artist, album }) {
  let song = title?.trim() || titleFromFile(name);
  let by = artist && artist !== '<unknown>' ? artist.trim() : '';
  if (!title && !by) {
    const parts = song.match(/^(.+?)\s+-\s+(.+)$/);
    if (parts) [, by, song] = parts;
  }
  const track = {
    id: `local-${url}`,
    title: song,
    channel: by || UNKNOWN_ARTIST,
    thumbnail: '',
    kind: 'audio',
    url
  };
  const disc = album && album !== '<unknown>' ? album.trim() : '';
  if (disc) track.album = disc;
  return track;
}

/** Junta listas sem repetir faixa; a primeira ocorrência vale. */
export function mergeTracks(...lists) {
  const byId = new Map();
  for (const track of lists.flat()) {
    if (!byId.has(track.id)) byId.set(track.id, track);
  }
  return [...byId.values()];
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/** Agrupa por 'artists' ou 'albums': [{ key, name, tracks }] em ordem alfabética. */
export function groupTracks(tracks, mode) {
  const groups = new Map();
  for (const track of tracks) {
    const name = (mode === 'albums' ? track.album : track.channel) || (mode === 'albums' ? UNKNOWN_ALBUM : UNKNOWN_ARTIST);
    if (!groups.has(name)) groups.set(name, { key: name, name, tracks: [] });
    groups.get(name).tracks.push(track);
  }
  return [...groups.values()].sort((a, b) => collator.compare(a.name, b.name));
}
