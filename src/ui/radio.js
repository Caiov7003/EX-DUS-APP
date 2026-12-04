// Aba "Rádios": estações ao vivo do Radio Browser, com região, filtros e localização.
import { $, toast } from './screens.js';
import { addButton } from './library.js';
import { element, markPlaying, trackRow } from './rows.js';
import { currentTrackId, playFrom } from './player.js';
import { LocateError, createRadioService, locate } from '../services/radio.js';
import { GENRES, countryFromLocale } from '../domain/radio.js';
import { read, write } from '../services/storage.js';

const service = createRadioService();
const REGION_KEY = 'radio.regiao';
const LOCAL_MIN = 3; // menos que isso no estado: mostra só o país todo
const isDesktop = () => Boolean(window.exodusDesktop);

let region = { country: '', state: '', city: '' };
let countries = [];
let tag = '';
let name = '';
let loadedOnce = false;
let request = 0;
let stateTimer = null;

function fill(listId, stations) {
  $(listId).replaceChildren(...stations.map((track, index) => trackRow(track, {
    onPlay: () => { service.click(track.id); playFrom(stations, index); },
    action: addButton(track)
  })));
  markPlaying(currentTrackId());
}

function sortByCity(stations) {
  const city = region.city.toLowerCase();
  if (!city) return stations;
  const score = s => Number(s.title.toLowerCase().includes(city));
  return [...stations].sort((a, b) => score(b) - score(a));
}

const countryName = code => countries.find(c => c.code === code)?.name ?? code;
const genreLabel = () => GENRES.find(([, value]) => value === tag)?.[0] ?? '';

function describe() {
  const parts = [countryName(region.country), region.state, region.city, genreLabel(), name && `“${name}”`];
  $('radio-region-label').textContent = parts.filter(Boolean).join(' · ');
  $('radio-clear').hidden = !(tag || name || region.state);
}

async function refresh() {
  const mine = ++request;
  const filtering = Boolean(tag || name);
  describe();
  $('radio-status').textContent = 'Carregando rádios…';

  const [local, popular] = await Promise.all([
    region.state
      ? service.stations({ country: region.country, state: region.state, tag, name, limit: 20 })
      : { stations: [], error: false },
    service.stations({ country: region.country, tag, name, limit: 30 })
  ]);
  if (mine !== request) return;

  const nearby = local.stations.length >= LOCAL_MIN ? sortByCity(local.stations) : [];
  const place = [region.city, region.state].filter(Boolean).join(', ');
  $('radio-local-section').hidden = nearby.length === 0;
  $('radio-local-title').textContent = place ? `Rádios locais · ${place}` : 'Rádios locais';
  fill('radio-local', nearby);

  const ids = new Set(nearby.map(s => s.id));
  const rest = popular.stations.filter(s => !ids.has(s.id));
  $('radio-title').textContent = filtering ? 'Resultados' : `Populares${region.country ? ` · ${countryName(region.country)}` : ''}`;
  fill('radio-list', rest);

  if (popular.error && local.error) {
    $('radio-status').textContent = 'Não foi possível carregar as rádios. Verifique a internet.';
  } else if (!nearby.length && !rest.length) {
    $('radio-status').textContent = 'Nenhuma rádio encontrada com esses filtros.';
  } else if (region.state && !nearby.length) {
    $('radio-status').textContent = `Poucas rádios cadastradas em “${region.state}”; mostrando as do país.`;
  } else {
    $('radio-status').textContent = '';
  }
}

const saveRegion = () => write(REGION_KEY, region);

async function loadStates() {
  const states = await service.states(countryName(region.country));
  $('radio-states').replaceChildren(...states.map(state => {
    const option = element('option');
    option.value = state;
    return option;
  }));
}

async function loadCountries() {
  countries = await service.countries();
  if (!countries.some(c => c.code === region.country)) countries.unshift({ code: region.country, name: region.country });
  $('radio-country').replaceChildren(...countries.map(c => {
    const option = element('option', '', c.name);
    option.value = c.code;
    return option;
  }));
  $('radio-country').value = region.country;
  loadStates();
}

function setRegion(next) {
  region = next;
  $('radio-state').value = region.state;
  saveRegion();
}

const LOCATE_HELP = {
  denied: 'A permissão de localização foi negada. Libere em Configurações → Apps → EXÔDUS → Permissões, ou use a localização aproximada (pelo seu IP), ou escolha país e estado acima.',
  network: 'Sem internet para descobrir sua região. Escolha país e estado acima.',
  unknown: 'Não foi possível identificar sua região. Escolha país e estado acima.'
};

async function useLocation({ approximate = false } = {}) {
  $('radio-locate').disabled = true;
  $('radio-locate-ip').disabled = true;
  $('radio-locate-help').textContent = 'Procurando sua região…';
  try {
    // No Windows (Electron) o navegador não tem localização do sistema: vai direto para a aproximada.
    const found = await locate({ approximate: approximate || isDesktop() });
    setRegion({ country: found.country, state: found.state, city: found.city });
    $('radio-locate-ip').hidden = true;
    $('radio-locate-help').textContent = found.precise ? ''
      : 'Localização aproximada (pelo seu IP). Ajuste país e estado se estiver errada.';
    await loadCountries();
    toast(`Região: ${[found.city, found.state, found.country].filter(Boolean).join(', ')}`);
  } catch (error) {
    console.warn(error);
    const code = error instanceof LocateError ? error.code : 'unknown';
    $('radio-locate-help').textContent = LOCATE_HELP[code] ?? LOCATE_HELP.unknown;
    $('radio-locate-ip').hidden = code !== 'denied';
  } finally {
    $('radio-locate').disabled = false;
    $('radio-locate-ip').disabled = false;
  }
  refresh();
}

function renderGenres() {
  $('radio-genres').replaceChildren(...GENRES.map(([label, value]) => {
    const chip = element('button', `chip${tag === value ? ' selected' : ''}`, label);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', String(tag === value));
    chip.addEventListener('click', () => {
      tag = tag === value ? '' : value;
      renderGenres();
      refresh();
    });
    return chip;
  }));
}

function clearFilters() {
  tag = '';
  name = '';
  $('radio-name').value = '';
  setRegion({ ...region, state: '', city: '' });
  renderGenres();
  refresh();
}

function applyState() {
  clearTimeout(stateTimer);
  const state = $('radio-state').value.trim();
  if (state === region.state) return;
  setRegion({ ...region, state, city: '' });
  refresh();
}

/** Chamada quando a aba é aberta; carrega só na primeira vez. */
async function open() {
  if (loadedOnce) return;
  loadedOnce = true;
  await loadCountries();
  refresh();
}

export function initRadio() {
  const saved = read(REGION_KEY);
  region = saved?.country ? saved : { country: countryFromLocale(navigator.language), state: '', city: '' };
  $('radio-state').value = region.state;
  renderGenres();

  $('radio-country').addEventListener('change', () => {
    setRegion({ country: $('radio-country').value, state: '', city: '' });
    loadStates();
    refresh();
  });
  // Aplica o estado ao digitar (com pausa), ao escolher da lista ou ao apertar Enter.
  $('radio-state').addEventListener('input', () => { clearTimeout(stateTimer); stateTimer = setTimeout(applyState, 700); });
  $('radio-state').addEventListener('change', applyState);
  $('radio-state').addEventListener('keydown', event => { if (event.key === 'Enter') { applyState(); $('radio-state').blur(); } });

  $('radio-form').addEventListener('submit', event => {
    event.preventDefault();
    name = $('radio-name').value.trim();
    $('radio-name').blur();
    refresh();
  });
  $('radio-name').addEventListener('input', () => {
    if (!$('radio-name').value && name) { name = ''; refresh(); }
  });
  $('radio-locate').addEventListener('click', () => useLocation());
  $('radio-locate-ip').addEventListener('click', () => useLocation({ approximate: true }));
  $('radio-clear').addEventListener('click', clearFilters);
  document.querySelector('.tab[data-view="radio"]').addEventListener('click', open);
}
