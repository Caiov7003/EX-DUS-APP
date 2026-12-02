// Busca no Internet Archive (acervo aberto: domínio público, Creative Commons,
// shows ao vivo). Sem chave. Cada item vira até 5 faixas MP3/Ogg com stream direto.
import { fromArchiveFiles } from '../domain/tracks.js';

const API = 'https://archive.org';
const ITEMS = 6;
const TIMEOUT_MS = 9000;

// Caracteres que têm sentido especial na sintaxe de busca do Archive.
const clean = term => term.replace(/["\\()[\]{}:^~*?!&|+\-/]/g, ' ').replace(/\s+/g, ' ').trim();

/** Mesmo contrato das outras buscas: nunca lança, "notice" explica falhas. */
export function createArchiveSearch({ fetchFn = (...args) => fetch(...args) } = {}) {
  const cache = new Map();
  const failure = notice => ({ source: 'archive', tracks: [], notice });

  async function getJson(url, signal) {
    const response = await fetchFn(url, { signal });
    if (!response.ok) throw new Error(`archive ${response.status}`);
    return response.json();
  }

  return async function search(term) {
    const words = clean(term);
    if (!words) return failure(null);
    const key = words.toLowerCase();
    if (cache.has(key)) return cache.get(key);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const params = new URLSearchParams({ q: `(${words}) AND mediatype:audio`, rows: String(ITEMS), output: 'json', sort: 'downloads desc' });
      for (const field of ['identifier', 'title', 'creator']) params.append('fl[]', field);
      const found = await getJson(`${API}/advancedsearch.php?${params}`, controller.signal);
      const items = found?.response?.docs;
      if (!Array.isArray(items)) throw new Error('archive formato');

      // Um item sem resposta não derruba os outros.
      const lists = await Promise.all(items.map(async item => {
        try {
          const meta = await getJson(`${API}/metadata/${encodeURIComponent(item.identifier)}`, controller.signal);
          return fromArchiveFiles(item, meta?.files);
        } catch {
          return [];
        }
      }));
      const result = { source: 'archive', tracks: lists.flat(), notice: null };
      cache.set(key, result);
      return result;
    } catch (error) {
      console.warn(error);
      return failure('Sem conexão com o Internet Archive.');
    } finally {
      clearTimeout(timer);
    }
  };
}
