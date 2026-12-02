import { $ } from './screens.js';
import { currentTrackId, playFrom, setSuggestedTracks } from './player.js';
import { addButton } from './library.js';
import { markPlaying, trackRow } from './rows.js';
import { read, write } from '../services/storage.js';

const INITIAL_STATUS = 'Busque uma música para começar.';

const TITLES = { youtube: 'Resultados do YouTube', audio: 'Áudio', demo: 'Demonstração' };
const STORED = 'fonte';

let searches;   // { audio, video }
let chosen = 'audio';
let request = 0; // descarta respostas de buscas antigas

function render(tracks) {
  if (tracks.length) setSuggestedTracks(tracks);
  // Com resultados na tela, o destaque dá lugar à lista.
  $('view-home').classList.toggle('has-results', tracks.length > 0);
  $('result-list').replaceChildren(...tracks.map((track, position) =>
    trackRow(track, { onPlay: () => playFrom(tracks, position), action: addButton(track) })));
  markPlaying(currentTrackId());
}

/** Créditos obrigatórios das fontes que realmente entregaram faixas. */
function showCredits(sources = []) {
  for (const name of ['audius', 'archive']) $(`credit-${name}`).hidden = !sources.includes(name);
  $('audius-legal').hidden = !sources.length;
}

function chooseSource(name) {
  chosen = name;
  for (const chip of document.querySelectorAll('[data-source]')) {
    const active = chip.dataset.source === name;
    chip.classList.toggle('selected', active);
    chip.setAttribute('aria-pressed', String(active));
  }
}

async function handleSubmit(event) {
  event?.preventDefault();
  const term = $('search').value.trim();
  if (!term) {
    $('status').textContent = 'Digite o nome de uma música ou artista.';
    return;
  }
  $('search').blur(); // fecha o teclado
  const mine = ++request;
  $('status').textContent = 'Buscando…';
  render([]);
  showCredits();

  const { source, sources, tracks, notice } = await searches[chosen](term);
  if (mine !== request) return;

  $('results-title').textContent = TITLES[source];
  showCredits(sources);
  const count = tracks.length === 1 ? '1 resultado' : `${tracks.length} resultados`;
  $('status').textContent = notice
    ?? (tracks.length ? `${count} para “${term}”` : `Nada encontrado para “${term}”.`);
  render(tracks);
  window.scrollTo(0, 0);
}

/** Volta a tela inicial para histórico e sugestões. */
export function clearSearch() {
  request += 1;
  render([]);
  showCredits();
  $('search').value = '';
  $('results-title').textContent = 'Resultados';
  $('status').textContent = INITIAL_STATUS;
}

export function initSearch(sources) {
  searches = sources;
  chooseSource(read(STORED) === 'video' ? 'video' : 'audio');
  for (const chip of document.querySelectorAll('[data-source]')) {
    chip.addEventListener('click', () => {
      chooseSource(chip.dataset.source);
      write(STORED, chosen);
      // Já havia uma busca: repete na nova fonte.
      if ($('search').value.trim()) handleSubmit();
    });
  }
  $('search-form').addEventListener('submit', handleSubmit);
  // O "x" do campo de busca (ou apagar tudo) volta ao início.
  $('search').addEventListener('input', () => { if (!$('search').value) clearSearch(); });
}
