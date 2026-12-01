import { $, toast } from './screens.js';
import { formatTime } from '../domain/tracks.js';
import { audioRun, restorePlayer, snapshotPlayer } from '../domain/queue.js';
import { getYouTubePlayer } from '../services/youtube-player.js';
import { read, write } from '../services/storage.js';
import { keepScreenOn } from '../services/native-playback.js';
import { createAudioEngine } from '../services/audio-engine.js';

// Estados informados pela API do YouTube.
const YT_ENDED = 0;
const YT_PLAYING = 1;
const YT_PAUSED = 2;
const YT_CUED = 5;
const MAX_SKIPS = 3;
const SAVE_EVERY_MS = 5000;

let audio = null;       // motor de áudio (nativo ou <audio>)
let youtube = null;     // instância pronta do player do YouTube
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
let pausedByBackground = false;
const listeners = { track: [], start: [], tick: [] };

/** 'track' (escolhida), 'start' (começou a tocar) e 'tick' (posição mudou). */
export function onPlayer(event, listener) {
  listeners[event].push(listener);
}

const emit = (event, value) => listeners[event].forEach(listener => listener(value));

const current = () => queue[index] ?? null;
const isVideo = () => current()?.kind === 'youtube';

function setPlaying(value) {
  const changed = playing !== value;
  playing = value;
  // Com um vídeo visível a tela não apaga sozinha.
  keepScreenOn(value && isVideo());
  // O vídeo recolhido só aparece enquanto toca (o YouTube exige player visível).
  document.body.classList.toggle('video-playing', value && isVideo());
  if (value) {
    failed = false;
    skips = 0;
    $('background-note').hidden = true;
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
  if (!isVideo()) return audio.position();
  return { time: youtube?.getCurrentTime?.() ?? 0, duration: youtube?.getDuration?.() ?? 0 };
}

function showProgress(time, duration) {
  const ratio = duration > 0 ? Math.min(time / duration, 1) : 0;
  $('seek').value = Math.round(ratio * 1000);
  $('seek').style.setProperty('--progress', `${ratio * 100}%`);
  $('time-current').textContent = formatTime(time);
  $('time-total').textContent = formatTime(duration);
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

/** Atualiza o painel para a faixa atual. */
function showTrack() {
  const track = current();
  $('now-title').textContent = track?.title ?? 'Nada tocando';
  $('now-channel').textContent = track?.channel ?? 'Busque e toque em uma música';
  const video = isVideo();
  $('video-box').hidden = !video;
  // Com o vídeo na tela o cabeçalho passa a rolar junto, liberando espaço.
  document.body.classList.toggle('video-on', video);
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
  youtube?.stopVideo();
  setPlaying(false);
  showProgress(0, 0);
}

function startTimer() {
  clearInterval(progressTimer);
  progressTimer = setInterval(() => {
    if (!isVideo()) audio.refresh();
    updateProgress();
  }, 500);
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
  if (!loaded || isVideo()) return;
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
    if (!failed) fail('Áudio indisponível. Verifique a internet.');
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

function onYouTubeState(state) {
  if (!isVideo()) return;
  if (state === YT_PLAYING) setPlaying(true);
  else if (state === YT_PAUSED || state === YT_CUED) setPlaying(false);
  else if (state === YT_ENDED) {
    if (repeat) {
      youtube.seekTo(0, true);
      youtube.playVideo();
    } else {
      onEnded();
    }
  }
  // Vídeo que termina de carregar com o app minimizado não pode tocar.
  if (state === YT_PLAYING && document.hidden) pauseForBackground();
}

function onYouTubeError(code) {
  if (!isVideo()) return;
  if ([100, 101, 150].includes(code)) {
    fail('Este vídeo não pode tocar no app.', { skip: true });
  } else {
    fail(`O YouTube não conseguiu tocar este vídeo (erro ${code}).`);
  }
}

async function playAt(nextIndex, startAt = 0) {
  const track = queue[nextIndex];
  if (!track) return;
  const mine = ++ticket;
  index = nextIndex;
  failed = false;
  seeking = false;
  started = false;
  resumeAt = startAt;
  pausedByBackground = false;
  $('background-note').hidden = true;
  stopEngines();
  // Entre faixas de áudio a fila é só substituída, sem derrubar o serviço.
  if (track.kind !== 'audio') audio.stop();
  showTrack();
  save();
  startTimer();

  if (track.kind === 'audio') {
    const run = audioRun(queue, index);
    loaded = true;
    audio.load(run.tracks, run.index, startAt, repeat);
    return;
  }

  // Vídeo não toca escondido: se a vez dele chegar em segundo plano, espera.
  if (document.hidden) {
    pausedByBackground = true;
    return;
  }

  try {
    const player = await getYouTubePlayer({ onState: onYouTubeState, onError: onYouTubeError });
    youtube = player;
    // Outra faixa foi escolhida (ou a pessoa saiu) enquanto carregava.
    if (mine !== ticket) {
      if (!isVideo()) player.stopVideo();
      return;
    }
    loaded = true;
    player.loadVideoById({ videoId: track.videoId, startSeconds: startAt });
  } catch (error) {
    console.warn(error);
    if (mine === ticket) fail('Não foi possível abrir o player do YouTube. Verifique a internet.');
  }
}

export function seekTo(time) {
  if (!loaded) resumeAt = time;
  else if (isVideo()) youtube?.seekTo(time, true);
  else audio.seek(time);
  emit('tick');
}

export function pauseVideo() {
  if (isVideo() && playing) youtube?.pauseVideo();
}

function pauseForBackground() {
  pausedByBackground = true;
  youtube?.pauseVideo();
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
  } else if (!isVideo()) {
    if (playing) audio.pause();
    else audio.play();
  } else if (playing) {
    youtube?.pauseVideo();
  } else {
    // Mostra o vídeo antes de tocar, inclusive no modo recolhido.
    document.body.classList.add('video-playing');
    youtube?.playVideo();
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
  $('background-note').hidden = true;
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

  setRepeat(read('repetir') === true);
  $('btn-repeat').addEventListener('click', () => {
    setRepeat(!repeat);
    write('repetir', repeat);
    if (loaded && !isVideo()) audio.setRepeat(repeat);
    toast(repeat ? 'Repetindo esta música.' : 'Repetição desligada.');
  });

  $('btn-play').addEventListener('click', togglePlay);
  $('btn-prev').addEventListener('click', () => skipBy(-1));
  $('btn-next').addEventListener('click', () => skipBy(1));
  $('btn-collapse').addEventListener('click', () => setMini(true));
  $('btn-expand').addEventListener('click', () => setMini(false));
  $('now').addEventListener('click', () => { if (mini && current()) setMini(false); });

  $('seek').addEventListener('input', () => {
    seeking = true;
    const ratio = $('seek').value / 1000;
    const { duration } = position();
    $('seek').style.setProperty('--progress', `${ratio * 100}%`);
    $('time-current').textContent = formatTime(ratio * (duration || 0));
  });

  $('seek').addEventListener('change', () => {
    const { duration } = position();
    if (duration > 0) seekTo(($('seek').value / 1000) * duration);
    seeking = false;
  });

  // O YouTube não permite tocar com o app minimizado ou a tela bloqueada:
  // pausamos e avisamos na volta. O áudio comum segue no serviço nativo.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (isVideo() && playing) pauseForBackground();
      save();
      return;
    }
    if (current() && !isVideo()) audio.refresh();
    if (pausedByBackground) {
      pausedByBackground = false;
      $('background-note').hidden = false;
      toast('O vídeo foi pausado ao sair do app.');
    }
  });

  // O painel muda de altura; a lista precisa continuar rolando até o fim.
  new ResizeObserver(() => {
    const height = $('bottom').offsetHeight;
    if (!height) return;
    $('main').style.paddingBottom = `${height + 16}px`;
    document.documentElement.style.setProperty('--bottom-height', `${height}px`);
  }).observe($('bottom'));
}
