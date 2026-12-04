// Aba "Rádios": estações ao vivo do Radio Browser, com região e filtros.
import { $, toast } from './screens.js';
import { addButton } from './library.js';
import { element, markPlaying, trackRow } from './rows.js';
import { currentTrackId, playFrom } from './player.js';
import { createRadioService, locate } from '../services/radio.js';
import { GENRES, countryFromLocale } from '../domain/radio.js';
import { read, write } from '../services/storage.js';

const service = createRadioService();
const REGION_KEY = 'radio.regiao';
const LOCAL_MIN = 3; // menos que isso no estado: mostra o país todo

let region = { country: '', state: '', city: '' };
let tag = '';
let name = '';
let loadedOnce = false;
let request = 0;

function fill(listId, stations) {
  $(listId).replaceChildren(...stations.map((track, index) => trackRow(track, {
    onPlay: () => { service.click(track.id); playFrom(stations, index); },
    action: addButton(track)
  })));
  markPlaying(currentTrackId());
}

const sortByCity = stations => (region.city
  ? [...stations].sort((a, b) => Number(b.title.toLowerCase().includes(region.city.toLowerCase()))
    - Number(a.title.toLowerCase().includes(region.city.toLowerCase())))
  : stations);

async function refresh() {
  const mine = ++request;
  const filtering = Boolean(tag || name);
  $('radio-status').textContent = 'Carregando rádios…';
  const place = [region.city, region.state].filter(Boolean).join(', ');

  const [local, popular] = await Promise.all([
    region.state
      ? service.stations({ country: region.country, state: region.state, tag, name, limit: 20 })
      : { stations: [], error: false },
    service.stations({ country: region.country, tag, name, limit: 30 })
  ]);
  if (mine !== request) return;

  const nearby = local.stations.length >= LOCAL_MIN ? sortByCity(local.stations) : [];
  $('radio-local-section').hidden = nearby.length === 0;
  $('radio-local-title').textContent = place ? `Rádios locais · ${place}` : 'Rádios locais';
  fill('radio-local', nearby);

  const ids = new Set(nearby.map(s => s.id));
  const rest = popular.stations.filter(s => !ids.has(s.id));
  $('radio-title').textContent = filtering ? 'Resultados' : 'Populares';
  fill('radio-list', rest);

  $('radio-status').textContent = popular.error && local.error
    ? 'Não foi possível carregar as rádios. Verifique a internet.'
    : (!nearby.length && !rest.length ? 'Nenhuma rádio encontrada com esses filtros.' : '');
}

function saveRegion() {
  write(REGION_KEY, region);
}

async function loadCountries() {
  const countries = await service.countries();
  const select = $('radio-country');
  const options = countries.map(c => {
    const option = element('option', '', c.name);
    option.value = c.code;
    return option;
  });
  if (!options.length) {
    // Sem lista, ainda dá para usar o país detectado.
    const option = element('option', '', region.country);
    option.value = region.country;
    options.push(option);
  } else if (!countries.some(c => c.code === region.country)) {
    const option = element('option', '', region.country);
    option.value = region.country;
    options.unshift(option);
  }
  select.replaceChildren(...options);
  select.value = region.country;
}

async function useLocation() {
  const button = $('radio-locate');
  button.disabled = true;
  $('radio-status').textContent = 'Procurando sua região…';
  try {
    region = await locate();
    saveRegion();
    $('radio-state').value = region.state;
    await loadCountries();
    toast(`Região: ${[region.city, region.state].filter(Boolean).join(', ') || region.country}`);
  } catch (error) {
    console.warn(error);
    toast('Não foi possível obter sua localização. Escolha o país e o estado à mão.');
  } finally {
    button.disabled = false;
  }
  refresh();
}

function renderGenres() {
  $('radio-genres').replaceChildren(...GENRES.map(([label, value]) => {
    const chip = element('button', `chip${tag === value ? ' on' : ''}`, label);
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

/** Chamada quando a aba é aberta; carrega na primeira vez. */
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
    region = { country: $('radio-country').value, state: '', city: '' };
    $('radio-state').value = '';
    saveRegion();
    refresh();
  });
  $('radio-state').addEventListener('change', () => {
    region = { ...region, state: $('radio-state').value.trim(), city: '' };
    saveRegion();
    refresh();
  });
  $('radio-form').addEventListener('submit', event => {
    event.preventDefault();
    name = $('radio-name').value.trim();
    $('radio-name').blur();
    refresh();
  });
  $('radio-name').addEventListener('input', () => {
    if (!$('radio-name').value && name) { name = ''; refresh(); }
  });
  $('radio-locate').addEventListener('click', useLocation);
  document.querySelector('.tab[data-view="radio"]').addEventListener('click', open);
}
