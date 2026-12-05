// Histórico recente, playlists, abas e o seletor "adicionar à playlist".
import { $, toast } from './screens.js';
import { actionButton, element, itemRow, markPlaying, trackRow } from './rows.js';
import { currentTrack, currentTrackId, onPlayer, playFrom } from './player.js';
import { read, write } from '../services/storage.js';
import {
  addRecent, addToPlaylist, cleanPlaylists, cleanRecent, createPlaylist,
  normalizePlaylistName, removeFromPlaylist, toTrack
} from '../domain/library.js';

let uid = null;
let recent = [];
let playlists = [];
let openId = null;
let pending = null; // faixa esperando a escolha de uma playlist

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const count = n => (n === 1 ? '1 música' : `${n} músicas`);

function save(name, value) {
  if (uid && !write(`${uid}.${name}`, value)) toast('Não foi possível salvar neste aparelho.');
}

function setPlaylists(next) {
  playlists = next;
  save('playlists', playlists);
  renderPlaylists();
}

// Arquivo escolhido no navegador some ao fechar: não pode ir para playlist.
const canSave = track => toTrack(track) !== null;

export const addButton = track => (canSave(track)
  ? actionButton('+', `Adicionar à playlist: ${track.title}`, () => openPicker(track))
  : null);

function renderRecent() {
  $('recent-section').hidden = recent.length === 0;
  $('recent-list').replaceChildren(...recent.map((track, index) =>
    trackRow(track, { onPlay: () => playFrom(recent.slice(), index), action: addButton(track) })));
  markPlaying(currentTrackId());
}

function playlistRow(playlist, onClick) {
  return itemRow({
    visual: element('span', 'cover', '≡'),
    title: playlist.name,
    subtitle: count(playlist.tracks.length),
    onClick
  });
}

function renderPlaylists() {
  const open = playlists.find(p => p.id === openId);
  $('playlists-overview').hidden = Boolean(open);
  $('playlist-detail').hidden = !open;

  $('playlist-list').replaceChildren(...playlists.map(p => playlistRow(p, () => {
    openId = p.id;
    renderPlaylists();
  })));
  $('empty-playlists').hidden = playlists.length > 0;

  $('detail-title').textContent = open?.name ?? '';
  $('detail-list').replaceChildren(...(open?.tracks ?? []).map((track, index) => trackRow(track, {
    onPlay: () => playFrom(open.tracks, index),
    action: actionButton('×', `Remover da playlist: ${track.title}`,
      () => setPlaylists(removeFromPlaylist(playlists, open.id, track.id)))
  })));
  $('empty-detail').hidden = Boolean(open?.tracks.length);
  $('btn-play-all').hidden = !open?.tracks.length;
  markPlaying(currentTrackId());
}

function closePicker() {
  pending = null;
  $('modal').hidden = true;
}

function choose(playlist) {
  if (playlist.tracks.some(t => t.id === pending.id)) {
    toast('Essa música já está na playlist.');
  } else {
    setPlaylists(addToPlaylist(playlists, playlist.id, pending));
    toast(`Adicionada a ${playlist.name}`);
  }
  closePicker();
}

export function openPicker(track, directPlaylistId) {
  if (!track) {
    toast('Toque uma música primeiro.');
    return;
  }
  if (!canSave(track)) {
    toast('Este arquivo vale só até fechar o app e não entra em playlists.');
    return;
  }
  pending = track;
  const direct = directPlaylistId && playlists.find(p => p.id === directPlaylistId);
  if (direct) {
    choose(direct);
    return;
  }
  $('modal-name').value = '';
  $('modal-list').replaceChildren(...playlists.map(p => playlistRow(p, () => choose(p))));
  $('modal').hidden = false;
}

export const listPlaylists = () => playlists;

/** Salva uma cópia (ex.: playlist recebida de um amigo) nas playlists da pessoa. */
export function importPlaylist(name, tracks) {
  let next = createPlaylist(playlists, name, newId());
  const created = next[next.length - 1];
  if (!created) return false;
  for (const track of tracks) next = addToPlaylist(next, created.id, track);
  setPlaylists(next);
  return true;
}

/** Playlist aberta no detalhe (ou undefined). */
export const openPlaylist = () => playlists.find(p => p.id === openId);

export function showView(name) {
  $('view-home').hidden = name !== 'home';
  $('view-playlists').hidden = name !== 'playlists';
  $('view-local').hidden = name !== 'local';
  $('view-radio').hidden = name !== 'radio';
  $('view-friends').hidden = name !== 'friends';
  $('view-community').hidden = name !== 'community';
  $('search-area').hidden = name !== 'home';
  for (const tab of document.querySelectorAll('.tab')) {
    tab.classList.toggle('active', tab.dataset.view === name);
  }
  openId = null;
  renderPlaylists();
  window.scrollTo(0, 0);
}

export function setLibraryUser(nextUid) {
  uid = nextUid;
  recent = cleanRecent(uid && read(`${uid}.recentes`));
  playlists = cleanPlaylists(uid && read(`${uid}.playlists`));
  closePicker();
  showView('home');
  renderRecent();
}

export function initLibrary({ onHome }) {
  onPlayer('start', track => {
    recent = addRecent(recent, track);
    save('recentes', recent);
    renderRecent();
  });

  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => {
      const alreadyHome = tab.dataset.view === 'home' && !$('view-home').hidden;
      showView(tab.dataset.view);
      if (alreadyHome) onHome();
    });
  }

  $('playlist-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = normalizePlaylistName($('playlist-name').value);
    if (!name) return;
    setPlaylists(createPlaylist(playlists, name, newId()));
    $('playlist-name').value = '';
    $('playlist-name').blur();
  });

  $('modal-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = normalizePlaylistName($('modal-name').value);
    if (!name || !pending) return;
    const id = newId();
    playlists = createPlaylist(playlists, name, id);
    $('modal-name').blur();
    choose(playlists.find(p => p.id === id));
  });

  $('modal-close').addEventListener('click', closePicker);
  $('btn-add').addEventListener('click', () => openPicker(currentTrack()));
  $('btn-back').addEventListener('click', () => { openId = null; renderPlaylists(); });
  $('btn-play-all').addEventListener('click', () => {
    const open = playlists.find(p => p.id === openId);
    if (open?.tracks.length) playFrom(open.tracks, 0);
  });
  $('btn-delete').addEventListener('click', () => {
    if (!confirm('Excluir esta playlist?')) return;
    const next = playlists.filter(p => p.id !== openId);
    openId = null;
    setPlaylists(next);
  });
}
