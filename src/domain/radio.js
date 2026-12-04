// Rádios (Radio Browser): estações viram faixas "ao vivo" do mesmo player.
export const GENRES = [
  ['Pop', 'pop'], ['Rock', 'rock'], ['Reggae', 'reggae'], ['Funk', 'funk'],
  ['Sertanejo', 'sertanejo'], ['Lo-Fi', 'lofi'], ['MPB', 'mpb'], ['Forró', 'forro'],
  ['Gospel', 'gospel'], ['Eletrônica', 'electronic'], ['Jazz', 'jazz'], ['Notícias', 'news']
];

/** Estações tocáveis: sem HLS (o <audio> do PC não abre) e sem link quebrado. */
export function fromStations(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).flatMap(item => {
    const url = String(item?.url_resolved || item?.url || '');
    if (!item?.stationuuid || !item.name?.trim() || !/^https?:\/\//.test(url)) return [];
    if (item.hls === 1 || item.lastcheckok === 0 || /\.m3u8?(\?|$)/i.test(url)) return [];
    const name = item.name.trim();
    if (seen.has(name.toLowerCase())) return [];
    seen.add(name.toLowerCase());
    const place = [item.state, item.country].filter(Boolean).join(', ');
    return [{
      id: `rb-${item.stationuuid}`,
      title: name,
      channel: place ? `Rádio · ${place}` : 'Rádio ao vivo',
      thumbnail: /^https?:\/\//.test(item.favicon ?? '') ? item.favicon.replace(/^http:/, 'https:') : '',
      kind: 'audio',
      live: true,
      url
    }];
  });
}

/** País (ISO) a partir do idioma do aparelho, ex.: pt-BR → BR. */
export function countryFromLocale(locale, fallback = 'BR') {
  const match = /[-_]([A-Za-z]{2})\b/.exec(String(locale ?? ''));
  return match ? match[1].toUpperCase() : fallback;
}
