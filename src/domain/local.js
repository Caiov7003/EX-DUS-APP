// Faixas do aparelho no formato do player.

const UNKNOWN_ARTIST = 'Neste aparelho';

/** "01_minha-musica.mp3" vira "01 minha-musica". */
export const titleFromFile = name =>
  String(name ?? '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_+/g, ' ').trim() || 'Sem nome';

/** item: { url, title?, name?, artist? } */
export function toLocalTrack({ url, title, name, artist }) {
  const known = artist && artist !== '<unknown>';
  return {
    id: `local-${url}`,
    title: title?.trim() || titleFromFile(name),
    channel: known ? artist : UNKNOWN_ARTIST,
    thumbnail: '',
    kind: 'audio',
    url
  };
}

/** Junta listas sem repetir faixa; a primeira ocorrência vale. */
export function mergeTracks(...lists) {
  const byId = new Map();
  for (const track of lists.flat()) {
    if (!byId.has(track.id)) byId.set(track.id, track);
  }
  return [...byId.values()];
}
