// Fontes abertas de música com stream direto: Jamendo, HearThis e ccMixter.
// Mesmo contrato das outras buscas: nunca lançam, "notice" explica falhas e
// uma fonte que falha (rede, CORS, chave ausente) simplesmente não entrega faixas.
import { fromCcMixterItems, fromHearThisItems, fromJamendoItems } from '../domain/tracks.js';
import { JAMENDO_CLIENT_ID } from '../jamendo-config.js';

const TIMEOUT_MS = 8000;

function createSource({ source, label, buildUrl, parse, fetchFn }) {
  const cache = new Map();
  return async function search(term) {
    const query = term.trim();
    if (!query) return { source, tracks: [], notice: null };
    const key = query.toLowerCase();
    if (cache.has(key)) return cache.get(key);
    const url = buildUrl(query);
    if (!url) return { source, tracks: [], notice: null };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetchFn(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`${source} ${response.status}`);
      const tracks = parse(await response.json());
      const result = { source, tracks, notice: null };
      cache.set(key, result);
      return result;
    } catch (error) {
      console.warn(error);
      return { source, tracks: [], notice: `${label} não respondeu.` };
    } finally {
      clearTimeout(timer);
    }
  };
}

const defaultFetch = (...args) => fetch(...args);

/** Jamendo (CC). Sem clientId a fonte fica desligada, sem avisos. */
export function createJamendoSearch({ clientId = JAMENDO_CLIENT_ID, fetchFn = defaultFetch } = {}) {
  return createSource({
    source: 'jamendo',
    label: 'O Jamendo',
    fetchFn,
    buildUrl: query => (clientId
      ? `https://api.jamendo.com/v3.0/tracks/?${new URLSearchParams({
        client_id: clientId, format: 'json', limit: '12', search: query,
        audioformat: 'mp32', imagesize: '300', order: 'popularity_total'
      })}`
      : null),
    parse: body => {
      if (body?.headers?.status !== 'success') throw new Error('jamendo recusou');
      return fromJamendoItems(body.results);
    }
  });
}

/** HearThis.at: artistas independentes, stream em MP3. */
export function createHearThisSearch({ fetchFn = defaultFetch } = {}) {
  return createSource({
    source: 'hearthis',
    label: 'O HearThis',
    fetchFn,
    buildUrl: query => `https://api-v2.hearthis.at/search?${new URLSearchParams({ t: query, page: '1', count: '12' })}`,
    parse: fromHearThisItems
  });
}

/** ccMixter: remixes e músicas com licença Creative Commons. */
export function createCcMixterSearch({ fetchFn = defaultFetch } = {}) {
  return createSource({
    source: 'ccmixter',
    label: 'O ccMixter',
    fetchFn,
    buildUrl: query => `https://ccmixter.org/api/query?${new URLSearchParams({
      f: 'json', search: query, search_type: 'all', limit: '12', sort: 'rank', ord: 'desc'
    })}`,
    parse: fromCcMixterItems
  });
}
