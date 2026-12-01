// Busca no Audius: catálogo aberto de música independente com stream direto de
// áudio, que o player nativo toca em segundo plano. Leitura não exige chave.
import { fromAudiusItems } from '../domain/tracks.js';

export const AUDIUS_API = 'https://api.audius.co/v1';
const APP_NAME = 'EXODUS';
const TIMEOUT_MS = 10000;

/** Mesmo contrato da busca do YouTube: nunca lança, "notice" explica falhas. */
export function createAudiusSearch({ fetchFn = (...args) => fetch(...args) } = {}) {
  const cache = new Map();
  const failure = notice => ({ source: 'audius', tracks: [], notice });
  const streamUrl = id => `${AUDIUS_API}/tracks/${encodeURIComponent(id)}/stream?app_name=${APP_NAME}`;

  return async function search(term) {
    const query = term.trim();
    const key = query.toLowerCase();
    if (cache.has(key)) return cache.get(key);

    const params = new URLSearchParams({ query, app_name: APP_NAME });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetchFn(`${AUDIUS_API}/tracks/search?${params}`, { signal: controller.signal });
      const body = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(body?.data)) {
        return failure('O Audius não respondeu. Tente de novo ou busque em Vídeo.');
      }
      const result = { source: 'audius', tracks: fromAudiusItems(body.data, streamUrl), notice: null };
      cache.set(key, result);
      return result;
    } catch (error) {
      console.warn(error);
      return failure('Sem conexão com o Audius.');
    } finally {
      clearTimeout(timer);
    }
  };
}
