import { $ } from './screens.js';
import { createSearch } from '../services/search.js';
import { currentTrackId, initPlayer, playFrom, resetPlayer, setSuggestedTracks } from './player.js';

const INITIAL_STATUS = 'Busque uma música para começar.';

let search;
let request = 0; // descarta respostas de buscas antigas
let results = [];

function markPlaying() {
  const id = currentTrackId();
  for (const row of $('result-list').children) {
    const active = row.dataset.trackId === id;
    row.classList.toggle('playing', active);
    row.firstElementChild.setAttribute('aria-current', String(active));
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function cover(track) {
  if (!track.thumbnail) return element('span', 'cover', '♪');
  const image = element('img', 'cover');
  image.alt = '';
  image.loading = 'lazy';
  image.src = track.thumbnail;
  return image;
}

// textContent em tudo: títulos vêm de terceiros e não podem virar HTML.
function resultRow(track, position) {
  const row = element('li', 'item');
  row.dataset.trackId = track.id;
  const button = element('button', 'item-main');
  button.type = 'button';
  const info = element('span', 'info');
  info.append(element('strong', '', track.title), element('span', '', track.channel));
  button.append(cover(track), info);
  button.addEventListener('click', () => playFrom(results, position));
  row.append(button);
  return row;
}

function render(tracks) {
  results = tracks;
  // Com resultados na tela, o destaque dá lugar à lista.
  $('view-home').classList.toggle('has-results', tracks.length > 0);
  setSuggestedTracks(tracks);
  $('result-list').replaceChildren(...tracks.map(resultRow));
  markPlaying();
}

async function handleSubmit(event) {
  event.preventDefault();
  const term = $('search').value.trim();
  if (!term) {
    $('status').textContent = 'Digite o nome de uma música ou artista.';
    return;
  }
  $('search').blur(); // fecha o teclado
  const mine = ++request;
  $('status').textContent = 'Buscando…';
  render([]);

  const { source, tracks, notice } = await search(term);
  if (mine !== request) return;

  $('results-title').textContent = source === 'youtube' ? 'Resultados do YouTube' : 'Demonstração';
  const count = tracks.length === 1 ? '1 resultado' : `${tracks.length} resultados`;
  $('status').textContent = notice
    ?? (tracks.length ? `${count} para “${term}”` : `Nada encontrado para “${term}”.`);
  render(tracks);
  window.scrollTo(0, 0);
}

export function initSearch({ apiKey }) {
  search = createSearch({ apiKey });
  initPlayer({ onChange: markPlaying });
  $('search-form').addEventListener('submit', handleSubmit);
}

/** Limpa busca e player quando a sessão termina. */
export function resetSearch() {
  request += 1;
  resetPlayer();
  render([]);
  $('search').value = '';
  $('results-title').textContent = 'Resultados';
  $('status').textContent = INITIAL_STATUS;
}
