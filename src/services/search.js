import { fromYouTubeItems, searchDemo } from '../domain/tracks.js';

const ENDPOINT = 'https://www.googleapis.com/youtube/v3/search';
const TIMEOUT_MS = 10000;

function failureReason(status, body) {
  const reasons = JSON.stringify(body?.error ?? '').toLowerCase();
  if (status === 429 || /quota|ratelimit|rate_limit/.test(reasons)) {
    return 'O limite diário de buscas no YouTube acabou.';
  }
  if (status === 400 || status === 403) return 'A chave do YouTube foi recusada.';
  return 'O YouTube não respondeu.';
}

/**
 * Cria a busca: YouTube quando possível, catálogo de demonstração como reserva.
 * Nunca lança erro; "notice" explica por que caiu na reserva.
 */
export function createSearch({ apiKey, fetchFn = (...args) => fetch(...args) }) {
  // Cada busca gasta a cota diária, então repetições vêm da memória.
  const cache = new Map();

  const demo = (term, reason) => ({
    source: 'demo',
    tracks: searchDemo(term),
    notice: `${reason} Mostrando o catálogo de demonstração.`
  });

  return async function search(term) {
    const query = term.trim();
    const key = query.toLowerCase();
    if (!apiKey) return demo(query, 'Busca do YouTube não configurada.');
    if (cache.has(key)) return cache.get(key);

    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      videoSyndicated: 'true',
      videoCategoryId: '10', // Música
      regionCode: 'BR',
      maxResults: '24',
      q: query,
      key: apiKey
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetchFn(`${ENDPOINT}?${params}`, { signal: controller.signal });
      const body = await response.json().catch(() => null);
      if (!response.ok) return demo(query, failureReason(response.status, body));
      if (!Array.isArray(body?.items)) return demo(query, 'O YouTube não respondeu.');
      const result = { source: 'youtube', tracks: fromYouTubeItems(body.items), notice: null };
      cache.set(key, result);
      return result;
    } catch (error) {
      console.warn(error);
      return demo(query, 'Sem conexão com o YouTube.');
    } finally {
      clearTimeout(timer);
    }
  };
}
