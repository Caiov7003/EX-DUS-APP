// Aba "Minhas Músicas": biblioteca do aparelho (app) e arquivos escolhidos.
import { $, toast } from './screens.js';
import { element, itemRow, markPlaying, trackRow } from './rows.js';
import { addButton } from './library.js';
import { currentTrackId, playFrom } from './player.js';
import { localMusic } from '../services/local-music.js';
import { read, write } from '../services/storage.js';
import { cleanLocal } from '../domain/library.js';
import { groupTracks, mergeTracks, toLocalTrack } from '../domain/local.js';

// O Android limita quantos arquivos um app guarda permissão para reabrir.
const MAX_PICKED = localMusic?.pickAudioFolder ? 1000 : 100;

let uid = null;
let device = []; // biblioteca do Android
let picked = []; // escolhidos pela pessoa
let blobs = [];  // endereços temporários criados no navegador
let session = 0; // descarta respostas depois de trocar de conta
let mode = 'songs'; // 'songs' | 'artists' | 'albums'
let group = null;   // nome do artista ou álbum aberto

const allTracks = () => mergeTracks(picked, device);
const key = () => `${uid}.locais`;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function groupRow({ name, tracks }) {
  const visual = element('span', 'cover initial', [...name][0].toUpperCase());
  return itemRow({
    visual, title: name, subtitle: plural(tracks.length, 'música', 'músicas'),
    onClick: () => { group = name; render(); window.scrollTo(0, 0); }
  });
}

function render(message) {
  const everything = allTracks();
  const groups = mode === 'songs' ? [] : groupTracks(everything, mode);
  const open = groups.find(item => item.name === group);
  if (group && !open) group = null; // o grupo deixou de existir
  const visible = open ? open.tracks : everything;

  for (const button of document.querySelectorAll('[data-local-mode]')) {
    const active = button.dataset.localMode === mode;
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', String(active));
  }
  $('local-back').hidden = !open;
  $('local-group-title').textContent = open?.name ?? '';

  const listing = mode !== 'songs' && !open;
  $('local-list').replaceChildren(...(listing
    ? groups.map(groupRow)
    : visible.map((track, index) =>
      trackRow(track, { onPlay: () => playFrom(visible, index), action: addButton(track) }))));
  $('btn-play-local').hidden = listing || !visible.length;
  $('btn-play-local').onclick = () => playFrom(visible, 0);

  const summary = listing ? plural(groups.length, mode === 'albums' ? 'álbum' : 'artista', mode === 'albums' ? 'álbuns' : 'artistas')
    : plural(visible.length, 'música', 'músicas');
  $('local-status').textContent = message ?? (everything.length ? summary : (localMusic?.listDeviceMusic
    ? 'Toque em "Buscar no aparelho" para listar suas músicas.'
    : localMusic ? 'Escolha arquivos ou uma pasta com suas músicas (MP3, WAV, FLAC, OGG…).'
    : 'Escolha arquivos de áudio. No navegador eles valem até fechar a página.'));
  markPlaying(currentTrackId());
}

/** prompt: false só lista se a permissão já foi dada (ao abrir a aba). */
async function scan({ prompt }) {
  const mine = session;
  if (prompt) render('Procurando músicas…');
  try {
    const result = await localMusic.listDeviceMusic({ prompt });
    if (mine !== session) return;
    if (!result.granted) {
      if (prompt) render('Sem permissão. Libere "Música e áudio" nas configurações do app ou use "Escolher arquivos".');
      return;
    }
    device = result.tracks.map(toLocalTrack);
    render(device.length || picked.length ? undefined : 'Nenhuma música encontrada no aparelho.');
  } catch (error) {
    console.warn(error);
    if (mine === session) render('Não foi possível ler as músicas do aparelho.');
  }
}

function addPicked(tracks) {
  if (!tracks.length) return;
  picked = mergeTracks(tracks, picked).slice(0, MAX_PICKED);
  const lasting = cleanLocal(picked);
  if (uid && lasting.length && !write(key(), lasting)) toast('Não foi possível salvar neste aparelho.');
  render();
}

// No app, o seletor nativo devolve endereços que o player em segundo plano lê.
async function pickNative(method) {
  const mine = session;
  try {
    const { tracks } = await localMusic[method]();
    if (mine === session) addPicked(tracks.map(toLocalTrack));
  } catch (error) {
    console.warn(error);
    toast('Não foi possível abrir os arquivos.');
  }
}

function handleFiles(event) {
  const tracks = [...event.target.files].map(file => {
    const url = URL.createObjectURL(file);
    blobs.push(url);
    return toLocalTrack({ url, name: file.name });
  });
  event.target.value = ''; // permite escolher o mesmo arquivo de novo
  addPicked(tracks);
}

export function setLocalUser(nextUid) {
  if (uid === nextUid) return;
  session += 1;
  uid = nextUid;
  blobs.forEach(url => URL.revokeObjectURL(url));
  blobs = [];
  device = [];
  picked = uid ? cleanLocal(read(key())) : [];
  render();
}

export function initLocal() {
  $('btn-scan').hidden = !localMusic?.listDeviceMusic;
  $('btn-folder').hidden = !localMusic?.pickAudioFolder;
  $('btn-scan').addEventListener('click', () => scan({ prompt: true }));
  $('btn-folder').addEventListener('click', () => pickNative('pickAudioFolder'));
  $('btn-pick').addEventListener('click', () =>
    (localMusic ? pickNative('pickAudioFiles') : $('local-input').click()));
  $('local-input').addEventListener('change', handleFiles);
  for (const button of document.querySelectorAll('[data-local-mode]')) {
    button.addEventListener('click', () => { mode = button.dataset.localMode; group = null; render(); });
  }
  $('btn-local-back').addEventListener('click', () => { group = null; render(); });
  document.querySelector('.tab[data-view="local"]').addEventListener('click', () => {
    if (localMusic?.listDeviceMusic) scan({ prompt: false });
    markPlaying(currentTrackId());
  });
  render();
}
