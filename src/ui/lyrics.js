// Painel de letra: busca, sincronia verso a verso, escolha manual e edição.
import { $, toast } from './screens.js';
import { element, itemRow } from './rows.js';
import {
  currentTrack, onPlayer, playbackPosition, seekTo
} from './player.js';
import { UNKNOWN_ARTIST } from '../domain/local.js';
import { createLyricsApi } from '../services/lyrics.js';
import { read, write } from '../services/storage.js';
import {
  activeLine, guessSong, parseLrc, sameSong, stripStamps, syncFits
} from '../domain/lyrics.js';

const api = createLyricsApi();

let uid = null;
let track = null;
let lyrics = null;   // { plain, synced, duration }
let lines = [];      // versos sincronizados em exibição
let active = -1;
let request = 0;

const isOpen = () => !$('lyrics-panel').hidden;
const storageKey = id => `${uid}.letra.${id}`;

/** "view" (letra), "search" (escolher outra) ou "edit" (colar/editar). */
function mode(name) {
  $('lyrics-view').hidden = name !== 'view';
  $('lyrics-search').hidden = name !== 'search';
  $('lyrics-editor').hidden = name !== 'edit';
  $('lyrics-panel').classList.toggle('editing', name === 'edit');
}

function status(message) {
  $('lyrics-status').textContent = message;
  $('lyrics-status').hidden = !message;
}

function render() {
  active = -1;
  const synced = syncFits(lyrics, playbackPosition().duration);
  lines = synced ? parseLrc(lyrics.synced) : [];
  const box = $('lyrics-lines');
  if (lines.length) {
    box.replaceChildren(...lines.map(line => {
      const button = element('button', 'lyric-line', line.text || '♪');
      button.type = 'button';
      button.addEventListener('click', () => seekTo(line.time));
      return button;
    }));
  } else {
    const text = lyrics?.plain || stripStamps(lyrics?.synced);
    box.replaceChildren(...(text ? [element('p', 'lyric-plain', text)] : []));
  }
  box.scrollTop = 0;
  highlight();
}

function highlight() {
  if (!isOpen() || !lyrics) return;
  // A duração do vídeo pode chegar depois da letra.
  if (!lines.length && syncFits(lyrics, playbackPosition().duration) && parseLrc(lyrics.synced).length) {
    render();
    return;
  }
  const next = activeLine(lines, playbackPosition().time);
  if (next === active) return;
  const box = $('lyrics-lines');
  box.children[active]?.classList.remove('active');
  active = next;
  const line = box.children[active];
  if (line) {
    line.classList.add('active');
    box.scrollTo({ top: line.offsetTop - box.clientHeight / 2 + line.offsetHeight / 2, behavior: 'smooth' });
  }
}

function use(value, { persist }) {
  lyrics = value;
  if (persist && !write(storageKey(track.id), value)) toast('Não foi possível salvar a letra.');
  status('');
  mode('view');
  render();
}

async function load() {
  const mine = ++request;
  lyrics = null;
  lines = [];
  $('lyrics-lines').replaceChildren();
  mode('view');
  $('lyrics-title').textContent = track?.title ?? 'Letra';
  $('btn-lyrics-search').disabled = !track;
  $('btn-lyrics-edit').disabled = !track;

  if (!track) return status('Toque uma música para ver a letra.');
  const saved = read(storageKey(track.id));
  if (saved?.plain || saved?.synced) return use(saved, { persist: false });
  if (track.id.startsWith('demo-')) {
    return status('Faixa instrumental de demonstração. Você pode colar um texto em "Editar".');
  }

  status('Procurando a letra…');
  const wanted = guessSong(track.title, artistOf(track));
  try {
    const results = await api.searchSong(wanted);
    if (mine !== request) return;
    const matches = results.filter(item => sameSong(wanted.song, item.title));
    const duration = playbackPosition().duration;
    const best = matches.find(item => item.synced && duration && Math.abs(item.duration - duration) <= 4)
      ?? matches[0];
    if (best) use({ plain: best.plain, synced: best.synced, duration: best.duration }, { persist: true });
    else status('Letra não encontrada. Use "Buscar" com outro nome ou "Editar" para colar.');
  } catch (error) {
    console.warn(error);
    if (mine === request) status('Não foi possível buscar a letra. Verifique a internet.');
  }
}

async function searchByText(event) {
  event.preventDefault();
  const query = $('lyrics-query').value.trim();
  if (!query) return;
  $('lyrics-query').blur();
  const mine = ++request;
  $('lyrics-results').replaceChildren();
  status('Procurando…');
  try {
    const results = await api.searchText(query);
    if (mine !== request) return;
    status(results.length ? '' : 'Nada encontrado.');
    $('lyrics-results').replaceChildren(...results.slice(0, 12).map(item => itemRow({
      visual: element('span', 'cover', '♪'),
      title: item.title,
      subtitle: item.synced ? `${item.artist} · sincronizada` : item.artist,
      onClick: () => use({ plain: item.plain, synced: item.synced, duration: item.duration }, { persist: true })
    })));
  } catch (error) {
    console.warn(error);
    if (mine === request) status('Não foi possível buscar. Verifique a internet.');
  }
}

/** Artista para procurar a letra; arquivos sem artista não entram na busca. */
const artistOf = track => (track.channel === UNKNOWN_ARTIST ? '' : track.channel);

function openSearch() {
  request += 1;
  const guess = guessSong(track.title, artistOf(track));
  $('lyrics-query').value = `${guess.artist} ${guess.song}`.trim();
  $('lyrics-results').replaceChildren();
  status('');
  mode('search');
}

function openEditor() {
  request += 1;
  $('lyrics-text').value = lyrics?.synced || lyrics?.plain || '';
  status('');
  mode('edit');
}

function saveEdit() {
  const text = $('lyrics-text').value.trim();
  if (!text) {
    write(storageKey(track.id), null);
    lyrics = null;
    load();
    return;
  }
  const synced = parseLrc(text).length ? text : '';
  use({ plain: synced ? '' : text, synced, duration: 0 }, { persist: true });
}

function setOpen(open) {
  $('lyrics-panel').hidden = !open;
  document.body.classList.toggle('lyrics-open', open);
  $('btn-lyrics').textContent = open ? 'Fechar letra ▼' : 'Letra ▲';
  $('btn-lyrics').setAttribute('aria-expanded', String(open));
  if (open) {
    track = currentTrack();
    load();
  } else {
    request += 1;
  }
}

export function setLyricsUser(nextUid) {
  uid = nextUid;
  track = null;
  setOpen(false);
}

export function initLyrics() {
  $('btn-lyrics').addEventListener('click', () => setOpen(!isOpen()));
  $('btn-lyrics-close').addEventListener('click', () => setOpen(false));
  $('btn-lyrics-search').addEventListener('click', openSearch);
  $('btn-lyrics-edit').addEventListener('click', openEditor);
  $('btn-lyrics-save').addEventListener('click', saveEdit);
  $('btn-lyrics-cancel').addEventListener('click', () => { mode('view'); if (!lyrics) load(); });
  $('lyrics-search-form').addEventListener('submit', searchByText);
  onPlayer('track', next => {
    if (!isOpen()) return;
    // Não descarta o que está sendo digitado quando a faixa avança sozinha.
    if (!$('lyrics-editor').hidden) return;
    track = next;
    load();
  });
  onPlayer('tick', highlight);
}
