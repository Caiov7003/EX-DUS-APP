import { $, toast } from './screens.js';
import { formatTime } from '../domain/tracks.js';
import { audioRun, restorePlayer, snapshotPlayer } from '../domain/queue.js';
import { read, write } from '../services/storage.js';
import { createAudioEngine } from '../services/audio-engine.js';
import { initMediaSession, setMediaPlaying, setMediaTrack } from '../services/media-session.js';

const MAX_SKIPS = 3;
const SAVE_EVERY_MS = 5000;

let audio = null;       // motor de áudio (nativo ou <audio>)
let uid = null;
let queue = [];
let index = -1;
let loaded = false;     // um motor está com a faixa atual
let resumeAt = 0;       // posição a retomar quando ainda não carregada
let ticket = 0;         // invalida carregamentos antigos
let playing = false;
let failed = false;
let seeking = false;
let skips = 0;          // faixas puladas seguidas por erro
let progressTimer = null;
let savedAt = 0;
let suggested = [];     // resultados atuais, usados se tocar sem escolher faixa
let repeat = false;     // repetir a mesma faixa
let started = false;    // a faixa atual já começou a tocar
let mini = false;       // painel recolhido
const listeners = { track: [], start: [], tick: [], state: [] };

/** 'track' (escolhida), 'start' (começou a tocar) e 'tick' (posição mudou). */
export function onPlayer(event, listener) {
  listeners[event].push(listener);
}

const emit = (event, value) => listeners[event].forEach(listener => listener(value));

const current = () => queue[index] ?? null;

function setPlaying(value) {
  const changed = playing !== value;
  playing = value;
  if (changed) emit('state', value);
  setMediaPlaying(value);
  if (value) {
    failed = false;
    skips = 0;
    if (!started && current()) {
      started = true;
      emit('start', current());
    }
  }
  $('icon-play').style.display = value ? 'none' : '';
  $('icon-pause').style.display = value ? '' : 'none';
  $('btn-play').setAttribute('aria-label', value ? 'Pausar' : 'Tocar');
  if (changed && !value) save();
}

function position() {
  if (!current()) return { time: 0, duration: 0 };
  if (!loaded) return { time: resumeAt, duration: 0 };
  return audio.position();
}

// Só mexe no DOM quando o valor mudou: o relógio roda toda hora, mas o texto muda 1x por segundo.
const shown = { seek: -1, now: null, total: null };

function setText(id, key, text) {
  if (shown[key] === text) return;
  shown[key] = text;
  $(id).textContent = text;
}

function showProgress(time, duration) {
  if (current()?.live) {
    if (shown.seek !== 0) {
      shown.seek = 0;
      $('seek').value = 0;
      $('seek').style.setProperty('--progress', '0%');
    }
    setText('time-current', 'now', 'AO VIVO');
    setText('time-total', 'total', '');
    return;
  }
  const ratio = duration > 0 ? Math.min(time / duration, 1) : 0;
  const step = Math.round(ratio * 1000);
  if (shown.seek !== step) {
    shown.seek = step;
    $('seek').value = step;
    $('seek').style.setProperty('--progress', `${ratio * 100}%`);
  }
  setText('time-current', 'now', formatTime(time));
  setText('time-total', 'total', formatTime(duration));
}

function updateProgress() {
  if (seeking) return;
  const { time, duration } = position();
  showProgress(time, duration);
  emit('tick');
  if (playing && Date.now() - savedAt > SAVE_EVERY_MS) save();
}

function save() {
  if (!uid || !current()) return;
  savedAt = Date.now();
  write(`${uid}.player`, snapshotPlayer(queue, index, position().time));
}

/** Capa (miniatura) do painel; sem imagem, fica a nota musical. */
function showArt(track) {
  const image = $('now-image');
  image.hidden = !track?.thumbnail;
  if (track?.thumbnail) image.src = track.thumbnail;
  else image.removeAttribute('src');
}

/** Atualiza o painel para a faixa atual. */
function showTrack() {
  const track = current();
  $('now-title').textContent = track?.title ?? 'Nada tocando';
  $('now-channel').textContent = track?.channel ?? 'Busque e toque em uma música';
  showArt(track);
  $('seek').disabled = Boolean(track?.live);
  $('bottom').classList.toggle('live', Boolean(track?.live));
  setMediaTrack(track);
  applyMini();
  emit('track', track);
}

// Sem faixa não há o que expandir: o painel fica sempre recolhido.
function applyMini() {
  const collapsed = mini || !current();
  $('bottom').classList.toggle('mini', collapsed);
  $('btn-expand').hidden = !collapsed || !current();
}

function setMini(value) {
  mini = value;
  write('mini', value);
  applyMini();
}

function stopEngines() {
  loaded = false;
  clearInterval(progressTimer);
  setPlaying(false);
  showProgress(0, 0);
}

function startTimer() {
  clearInterval(progressTimer);
  progressTimer = setInterval(() => {
    if (document.hidden) return; // sem tela, sem trabalho
    audio.refresh();
    updateProgress();
  }, 1000);
}

function fail(message, { skip = false } = {}) {
  failed = true;
  setPlaying(false);
  toast(message);
  if (skip && index < queue.length - 1 && skips < MAX_SKIPS) {
    skips += 1;
    playAt(index + 1);
  }
}

function onEnded() {
  if (index < queue.length - 1) playAt(index + 1);
  else setPlaying(false);
}

function onAudioState(state) {
  if (!loaded) return;
  // O motor avançou sozinho, ou a pessoa usou os controles da notificação.
  if (state.id && state.id !== current().id) {
    const next = queue.findIndex(track => track.id === state.id);
    if (next < 0) return;
    index = next;
    started = false;
    playing = false;
    showTrack();
    save();
  }
  if (state.error) {
    if (!failed) {
      const track = current();
      fail(track.live ? 'Esta rádio não respondeu. Tente outra.'
        : /^https?:/.test(track.url) ? 'Esta faixa não pôde ser tocada. Verifique a internet.'
          : 'Não foi possível abrir este arquivo.', { skip: !track.live });
    }
    return;
  }
  setPlaying(state.playing);
  updateProgress();
  if (state.ended) {
    loaded = false;
    resumeAt = 0;
    if (repeat) playAt(index);
    else onEnded();
  }
}

async function playAt(nextIndex, startAt = 0) {
  const track = queue[nextIndex];
  if (!track) return;
  if (track.live) startAt = 0; // ao vivo não tem posição para retomar
  const mine = ++ticket;
  index = nextIndex;
  failed = false;
  seeking = false;
  started = false;
  resumeAt = startAt;
  stopEngines();
  showTrack();
  save();
  startTimer();

  // Entre faixas a fila é só substituída, sem derrubar o serviço.
  const run = audioRun(queue, index);
  loaded = true;
  audio.load(run.tracks, run.index, startAt, repeat);
}

export function seekTo(time) {
  if (current()?.live) return;
  if (!loaded) resumeAt = time;
  else audio.seek(time);
  emit('tick');
}

function setRepeat(value) {
  repeat = value;
  $('btn-repeat').classList.toggle('on', value);
  $('btn-repeat').setAttribute('aria-pressed', String(value));
}

export function playFrom(tracks, startIndex) {
  queue = [...tracks];
  skips = 0;
  playAt(startIndex);
}

export function setSuggestedTracks(tracks) {
  suggested = [...tracks];
}

export const isPlaying = () => playing;
export const queueInfo = () => ({ index: Math.max(index, 0), length: queue.length });

/** Abre o seletor de saída de mídia do navegador (Remote Playback), quando existir. */
export async function promptRemotePlayback() {
  if (!audio?.remotePrompt) return false;
  await audio.remotePrompt();
  return true;
}

export function currentTrack() {
  return current();
}

export const playbackPosition = () => position();

export function currentTrackId() {
  return current()?.id ?? null;
}

function togglePlay() {
  if (!current()) {
    if (suggested.length) playFrom(suggested, 0);
    else toast('Busque uma música primeiro.');
  } else if (failed || !loaded) {
    playAt(index, failed ? 0 : resumeAt);
  } else if (playing) {
    audio.pause();
  } else {
    audio.play();
  }
}

function skipBy(step) {
  if (!queue.length) return;
  skips = 0;
  playAt((index + step + queue.length) % queue.length);
}

function clearPlayer() {
  ticket += 1;
  stopEngines();
  queue = [];
  index = -1;
  failed = false;
  resumeAt = 0;
  showTrack();
}

/** Para tudo e limpa o player (usado ao sair da conta). */
export function resetPlayer() {
  uid = null; // não grava a fila vazia por cima da guardada
  suggested = [];
  audio.stop();
  clearPlayer();
}

/** Recupera a fila da pessoa: reassume o que ainda toca ou fica pausado. */
export async function restoreSession(nextUid) {
  if (uid === nextUid) return;
  uid = nextUid;
  clearPlayer();
  const saved = restorePlayer(read(`${uid}.player`));
  if (!saved) {
    audio.stop();
    return;
  }
  ({ queue, index } = saved);
  resumeAt = saved.position;
  showTrack();
  showProgress(resumeAt, 0);

  const mine = ticket;
  let live = null;
  try {
    live = await audio.attach();
  } catch (error) {
    console.warn(error);
  }
  const found = live ? queue.findIndex(track => track.id === live.id) : -1;
  if (mine !== ticket || found < 0) return;
  index = found;
  loaded = true;
  started = true;
  showTrack();
  startTimer();
  onAudioState(live);
}

export function initPlayer() {
  audio = createAudioEngine(onAudioState);
  mini = read('mini') === true;
  applyMini();
  $('now-image').addEventListener('error', () => { $('now-image').hidden = true; });

  // Controles da tela de bloqueio no navegador (no Android, vêm do serviço nativo).
  initMediaSession({
    play: () => { if (!playing) togglePlay(); },
    pause: () => { if (playing) togglePlay(); },
    previoustrack: () => skipBy(-1),
    nexttrack: () => skipBy(1),
    seekto: event => seekTo(event.seekTime)
  });

  setRepeat(read('repetir') === true);
  $('btn-repeat').addEventListener('click', () => {
    setRepeat(!repeat);
    write('repetir', repeat);
    if (loaded) audio.setRepeat(repeat);
    toast(repeat ? 'Repetindo esta música.' : 'Repetição desligada.');
  });

  $('btn-play').addEventListener('click', togglePlay);
  $('btn-prev').addEventListener('click', () => skipBy(-1));
  $('btn-next').addEventListener('click', () => skipBy(1));
  $('btn-collapse').addEventListener('click', () => setMini(true));
  $('btn-expand').addEventListener('click', () => setMini(false));
  for (const id of ['now', 'now-art']) {
    $(id).addEventListener('click', () => { if (mini && current()) setMini(false); });
  }

  $('seek').addEventListener('input', () => {
    seeking = true;
    if (current()?.live) return;
    const ratio = $('seek').value / 1000;
    const { duration } = position();
    $('seek').style.setProperty('--progress', `${ratio * 100}%`);
    $('time-current').textContent = formatTime(ratio * (duration || 0));
  });

  $('seek').addEventListener('change', () => {
    shown.seek = -1; // o controle foi movido à mão: força reescrever
    shown.now = null;
    const { duration } = position();
    if (duration > 0) seekTo(($('seek').value / 1000) * duration);
    seeking = false;
  });

  // Ao minimizar ou apagar a tela o áudio segue no motor; só guardamos o ponto.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
    else if (current()) audio.refresh();
  });

  // O painel muda de altura; a lista precisa continuar rolando até o fim.
  new ResizeObserver(() => {
    const height = $('bottom').offsetHeight;
    if (!height) return;
    $('main').style.paddingBottom = `${height + 16}px`;
    document.documentElement.style.setProperty('--bottom-height', `${height}px`);
  }).observe($('bottom'));
}
