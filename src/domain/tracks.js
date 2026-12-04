import { titleFromFile } from './local.js';
// Formato único de faixa usado pela busca e pelo player, sem DOM nem rede:
// { id, title, channel, thumbnail, kind: 'audio', url, album? }

const DEMO_URL = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-';

// Faixas instrumentais livres para teste, para testar o player.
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

// Do melhor para o pior: o Archive guarda o mesmo áudio em vários formatos.
const ARCHIVE_RANK = [/^vbr mp3$/i, /^mp3$/i, /mp3/i, /ogg vorbis/i];
const archiveRank = file => ARCHIVE_RANK.findIndex(pattern => pattern.test(file.format ?? ''));
const archiveBase = name => name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_?(64kb|vbr)$/i, '');

/**
 * Faixas de um item do Internet Archive (item: {identifier,title,creator}, files:
 * lista de /metadata). Mantém um arquivo por faixa, no melhor formato tocável.
 */
export function fromArchiveFiles(item, files, { max = 5 } = {}) {
  const best = new Map();
  for (const file of Array.isArray(files) ? files : []) {
    const rank = archiveRank(file);
    if (rank < 0 || !file.name || /sample/i.test(file.name)) continue;
    const key = archiveBase(file.name);
    if (!best.has(key) || rank < best.get(key).rank) best.set(key, { file, rank });
  }
  const creator = [].concat(item.creator ?? [])[0];
  const album = String(item.title ?? item.identifier);
  const path = name => name.split('/').map(encodeURIComponent).join('/');
  return [...best.values()].slice(0, max).map(({ file }) => ({
    id: `ia-${item.identifier}/${file.name}`,
    title: String(file.title || titleFromFile(file.name.split('/').pop())),
    channel: String(file.creator || creator || album),
    thumbnail: `https://archive.org/services/img/${encodeURIComponent(item.identifier)}`,
    album,
    kind: 'audio',
    url: `https://archive.org/download/${encodeURIComponent(item.identifier)}/${path(file.name)}`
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

const toHttps = url => String(url ?? '').replace(/^http:\/\//i, 'https://');

/** Faixas do Jamendo (/v3.0/tracks); sem stream não entram. */
export function fromJamendoItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter(item => item?.id && item.name && /^https?:\/\//.test(item.audio ?? ''))
    .map(item => ({
      id: `jm-${item.id}`,
      title: String(item.name),
      channel: String(item.artist_name || 'Artista do Jamendo'),
      thumbnail: toHttps(item.image),
      ...(item.album_name ? { album: String(item.album_name) } : {}),
      kind: 'audio',
      url: toHttps(item.audio)
    }));
}

/** Faixas do HearThis; resultados sem stream_url (usuários, listas) são ignorados. */
export function fromHearThisItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter(item => item?.id && item.title && /^https?:\/\//.test(item.stream_url ?? ''))
    .map(item => ({
      id: `ht-${item.id}`,
      title: String(item.title),
      channel: String(item.user?.username || 'Artista do HearThis'),
      thumbnail: toHttps(item.artwork_url || item.thumb),
      kind: 'audio',
      url: toHttps(item.stream_url)
    }));
}

/** Uploads do ccMixter: usa o primeiro arquivo MP3 de cada um (os demais são stems/zip). */
export function fromCcMixterItems(items) {
  return (Array.isArray(items) ? items : []).flatMap(item => {
    const file = (item?.files ?? []).find(f => /\.mp3(\?|$)/i.test(f?.download_url ?? ''));
    if (!item?.upload_id || !item.upload_name || !file) return [];
    return [{
      id: `cc-${item.upload_id}`,
      title: String(item.upload_name),
      channel: String(item.user_real_name || item.user_name || 'Artista do ccMixter'),
      thumbnail: '',
      kind: 'audio',
      url: toHttps(file.download_url)
    }];
  });
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
