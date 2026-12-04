import { $ } from './screens.js';
import { currentTrackId, playFrom, setSuggestedTracks } from './player.js';
import { addButton } from './library.js';
import { markPlaying, trackRow } from './rows.js';

const INITIAL_STATUS = 'Busque uma música para começar.';

let search;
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
  for (const name of ['audius', 'archive', 'jamendo', 'hearthis', 'ccmixter']) $(`credit-${name}`).hidden = !sources.includes(name);
  $('audius-legal').hidden = !sources.length;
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

  const { sources, tracks, notice } = await search(term);
  if (mine !== request) return;

  $('results-title').textContent = 'Resultados';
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

export function initSearch(searchFn) {
  search = searchFn;
  $('search-form').addEventListener('submit', handleSubmit);
  // O "x" do campo de busca (ou apagar tudo) volta ao início.
  $('search').addEventListener('input', () => { if (!$('search').value) clearSearch(); });
}
