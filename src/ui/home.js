// Sugestões da tela inicial de acordo com os estilos escolhidos.
import { $ } from './screens.js';
import { addButton } from './library.js';
import { element, markPlaying, trackRow } from './rows.js';
import { currentTrackId, playFrom, setSuggestedTracks } from './player.js';
import { genreQuery } from '../domain/genres.js';
import { DEMO_TRACKS } from '../domain/tracks.js';
import { read, write } from '../services/storage.js';

// Cada busca gasta a cota diária: sugestões ficam guardadas por 24 horas.
const CACHE_MS = 24 * 60 * 60 * 1000;
const PER_GENRE = 8;

let search;
let request = 0;
let shown = '';

async function loadGenre(genre) {
  const key = `sugestoes.${genre}`;
  const cached = read(key);
  if (cached && Date.now() - cached.em < CACHE_MS) return { source: 'youtube', tracks: cached.tracks };
  const result = await search(genreQuery(genre));
  const tracks = result.tracks.slice(0, PER_GENRE);
  if (result.source === 'youtube') write(key, { em: Date.now(), tracks });
  return { ...result, tracks };
}

function shelf(title, tracks) {
  const section = element('section', 'shelf');
  const list = element('ul', 'list shelf-list');
  list.append(...tracks.map((track, index) =>
    trackRow(track, { onPlay: () => playFrom(tracks, index), action: addButton(track) })));
  section.append(element('h4', 'shelf-title', title), list);
  return section;
}

export function initHome(searchFn) {
  search = searchFn;
  // Áudio comum (não é vídeo): continua tocando com o app minimizado.
  const tracks = [...DEMO_TRACKS];
  $('background-list').replaceChildren(...tracks.map((track, index) =>
    trackRow(track, { onPlay: () => playFrom(tracks, index), action: addButton(track) })));
}

export async function showSuggestions(genres) {
  const signature = genres.join('|');
  if (signature && signature === shown) return;
  const mine = ++request;
  const box = $('suggestions');
  box.replaceChildren();
  $('suggestions-section').hidden = genres.length === 0;
  if (!genres.length) { shown = ''; return; }

  $('suggestions-status').textContent = 'Carregando sugestões…';
  const results = await Promise.all(genres.map(loadGenre));
  if (mine !== request) return;

  const demo = results.find(r => r.source !== 'youtube');
  const shelves = genres.flatMap((genre, i) =>
    (results[i].source === 'youtube' && results[i].tracks.length ? [shelf(genre, results[i].tracks)] : []));
  if (demo) shelves.push(shelf('Demonstração', demo.tracks));
  box.replaceChildren(...shelves);
  $('suggestions-status').textContent = demo?.notice ?? (shelves.length ? '' : 'Sem sugestões agora.');
  // Só considera pronto se tudo veio do YouTube; senão tenta de novo na próxima vez.
  shown = demo ? '' : signature;
  setSuggestedTracks(results.flatMap(r => r.tracks));
  markPlaying(currentTrackId());
}

export function resetSuggestions() {
  request += 1;
  shown = '';
  $('suggestions').replaceChildren();
  $('suggestions-section').hidden = true;
}
