// Letras do LRCLIB (https://lrclib.net), base colaborativa gratuita e sem chave.
const ENDPOINT = 'https://lrclib.net/api/search';
const TIMEOUT_MS = 12000;

async function request(params, fetchFn) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchFn(`${ENDPOINT}?${new URLSearchParams(params)}`, { signal: controller.signal });
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`lrclib ${response.status}`);
    const body = await response.json();
    return (Array.isArray(body) ? body : [])
      .filter(item => item.plainLyrics || item.syncedLyrics)
      .map(item => ({
        title: item.trackName ?? item.name ?? '',
        artist: item.artistName ?? '',
        duration: Number(item.duration) || 0,
        plain: item.plainLyrics ?? '',
        synced: item.syncedLyrics ?? ''
      }));
  } finally {
    clearTimeout(timer);
  }
}

export function createLyricsApi(fetchFn = (...args) => fetch(...args)) {
  return {
    searchText: query => request({ q: query }, fetchFn),
    async searchSong({ song, artist }) {
      if (artist) {
        const exact = await request({ track_name: song, artist_name: artist }, fetchFn);
        if (exact.length) return exact;
      }
      return request({ q: `${artist} ${song}`.trim() }, fetchFn);
    }
  };
}
