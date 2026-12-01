// Formato único de faixa usado pela busca e pelo player, sem DOM nem rede:
// { id, title, channel, thumbnail, kind: 'youtube' | 'audio', videoId?, url? }

const DEMO_URL = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-';

// Faixas instrumentais livres para teste, usadas quando o YouTube não responde.
export const DEMO_TRACKS = Object.freeze(
  ['Travessia', 'Deserto Laranja', 'Mar Aberto', 'Noite de Fogo', 'Nova Terra', 'Liberdade']
    .map((title, index) => Object.freeze({
      id: `demo-${index + 1}`,
      title,
      channel: 'SoundHelix (demonstração)',
      thumbnail: '',
      kind: 'audio',
      url: `${DEMO_URL}${index + 1}.mp3`
    }))
);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** A API do YouTube devolve títulos com entidades HTML (ex.: &#39;). */
export function decodeEntities(text) {
  return String(text ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? match;
    const hex = code[1].toLowerCase() === 'x';
    const point = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point <= 0x10FFFF ? String.fromCodePoint(point) : match;
  });
}

export function fromYouTubeItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter(item => item?.id?.videoId && item.snippet)
    .map(({ id, snippet }) => ({
      id: `yt-${id.videoId}`,
      videoId: id.videoId,
      title: decodeEntities(snippet.title),
      channel: decodeEntities(snippet.channelTitle),
      thumbnail: snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url ?? '',
      kind: 'youtube'
    }));
}

/** Faixas do Audius; descarta as que não podem ser tocadas. */
export function fromAudiusItems(items, streamUrl) {
  return (Array.isArray(items) ? items : [])
    .filter(item => item?.id && item.title && item.is_streamable !== false && !item.is_delete)
    .map(item => ({
      id: `au-${item.id}`,
      title: String(item.title),
      channel: String(item.user?.name || item.user?.handle || 'Artista do Audius'),
      thumbnail: item.artwork?.['480x480'] ?? item.artwork?.['150x150'] ?? '',
      kind: 'audio',
      url: streamUrl(item.id)
    }));
}

const plain = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Filtra o catálogo de demonstração; sem correspondência, devolve todo ele. */
export function searchDemo(term) {
  const wanted = plain(term.trim());
  const found = DEMO_TRACKS.filter(track => plain(`${track.title} ${track.channel}`).includes(wanted));
  return found.length ? found : [...DEMO_TRACKS];
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
