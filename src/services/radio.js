// Radio Browser (https://api.radio-browser.info): diretório aberto, sem chave.
// Tenta os servidores espelho em ordem; nunca lança.
import { fromStations } from '../domain/radio.js';

export const RADIO_SERVERS = [
  'https://de1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info'
];
const TIMEOUT_MS = 8000;
const REVERSE = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

export function createRadioService({ fetchFn = (...args) => fetch(...args), servers = RADIO_SERVERS } = {}) {
  const cache = new Map();

  async function getJson(path) {
    if (cache.has(path)) return cache.get(path);
    let last = null;
    for (const server of servers) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const response = await fetchFn(`${server}${path}`, { signal: controller.signal });
        if (!response.ok) throw new Error(`radio ${response.status}`);
        const body = await response.json();
        cache.set(path, body);
        return body;
      } catch (error) {
        last = error;
      } finally {
        clearTimeout(timer);
      }
    }
    throw last ?? new Error('radio indisponível');
  }

  return {
    /** { stations, error }: filtros opcionais country (ISO), state, tag, name. */
    async stations({ country, state, tag, name, limit = 30 } = {}) {
      const params = new URLSearchParams({
        hidebroken: 'true', order: 'clickcount', reverse: 'true', limit: String(limit * 2)
      });
      if (country) params.set('countrycode', country);
      if (state) params.set('state', state);
      if (tag) params.set('tag', tag);
      if (name) params.set('name', name);
      try {
        const body = await getJson(`/json/stations/search?${params}`);
        return { stations: fromStations(body).slice(0, limit), error: false };
      } catch (error) {
        console.warn(error);
        return { stations: [], error: true };
      }
    },
    /** [{code, name}] ordenado por nº de estações. */
    async countries() {
      try {
        const body = await getJson('/json/countries?hidebroken=true');
        return body.filter(c => c.iso_3166_1 && c.name && c.stationcount > 0)
          .sort((a, b) => b.stationcount - a.stationcount)
          .map(c => ({ code: c.iso_3166_1, name: c.name }));
      } catch (error) {
        console.warn(error);
        return [];
      }
    },
    /** Pedido pelo guia do Radio Browser: conta a escuta, sem esperar resposta. */
    click(stationuuid) {
      const id = String(stationuuid).replace(/^rb-/, '');
      fetchFn(`${servers[0]}/json/url/${encodeURIComponent(id)}`).catch(() => {});
    }
  };
}

/** Pede a posição ao aparelho (só depois do toque da pessoa) e converte em país/estado/cidade. */
export async function locate({ fetchFn = (...args) => fetch(...args), geo = globalThis.navigator?.geolocation } = {}) {
  if (!geo) throw new Error('sem geolocalização');
  const position = await new Promise((resolve, reject) =>
    geo.getCurrentPosition(resolve, reject, { timeout: 10000, maximumAge: 600000 }));
  const { latitude, longitude } = position.coords;
  const params = new URLSearchParams({ latitude, longitude, localityLanguage: 'pt' });
  const response = await fetchFn(`${REVERSE}?${params}`);
  if (!response.ok) throw new Error('geocodificação falhou');
  const body = await response.json();
  if (!body.countryCode) throw new Error('local desconhecido');
  return { country: body.countryCode, state: body.principalSubdivision || '', city: body.city || body.locality || '' };
}
