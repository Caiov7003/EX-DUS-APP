import { $, toast } from './screens.js';
import { formatTime } from '../domain/tracks.js';
import { getYouTubePlayer } from '../services/youtube-player.js';
import { read, write } from '../services/storage.js';
import { keepScreenOn, startBackgroundAudio, stopBackgroundAudio } from '../services/native-playback.js';

// Estados informados pela API do YouTube.
const YT_ENDED = 0;
const YT_PLAYING = 1;
const YT_PAUSED = 2;
const YT_CUED = 5;
const MAX_SKIPS = 3;

const audio = new Audio();
audio.preload = 'metadata';

let queue = [];
let index = -1;
let youtube = null;     // instância pronta do player do YouTube
let ticket = 0;         // invalida carregamentos antigos
let playing = false;
let failed = false;
let seeking = false;
let skips = 0;          // faixas puladas seguidas por erro
let progressTimer = null;
let suggested = [];     // resultados atuais, usados se tocar sem escolher faixa
let repeat = false;     // repetir a mesma faixa
let started = false;    // a faixa atual já começou a tocar
let pausedByBackground = false;
const listeners = { track: [], start: [], tick: [] };

/** 'track' (escolhida), 'start' (começou a tocar) e 'tick' (posição mudou). */
export function onPlayer(event, listener) {
  listeners[event].push(listener);
}

const emit = (event, value) => listeners[event].forEach(listener => listener(value));

const current = () => queue[index] ?? null;

function setPlaying(value) {
  playing = value;
  // Vídeo: a tela não apaga sozinha. Áudio comum: serviço em segundo plano.
  keepScreenOn(value && current()?.kind === 'youtube');
  if (value && current()?.kind === 'audio') startBackgroundAudio(current().title);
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
}

function position() {
  if (current()?.kind === 'audio') return { time: audio.currentTime, duration: audio.duration };
  if (youtube && current()) {
    return { time: youtube.getCurrentTime?.() ?? 0, duration: youtube.getDuration?.() ?? 0 };
  }
  return { time: 0, duration: 0 };
}

function showProgress(time, duration) {
  const ratio = duration > 0 ? Math.min(time / duration, 1) : 0;
  $('seek').value = Math.round(ratio * 1000);
  $('seek').style.setProperty('--progress', `${ratio * 100}%`);
  $('time-current').textContent = formatTime(time);
  $('time-total').textContent = formatTime(duration);
}

function refreshProgress() {
  if (seeking) return;
  const { time, duration } = position();
  showProgress(time, duration);
  emit('tick');
}

function stopEngines() {
  audio.pause();
  audio.removeAttribute('src');
  youtube?.stopVideo();
  clearInterval(progressTimer);
  setPlaying(false);
  showProgress(0, 0);
}

function fail(message, { skip = false } = {}) {
  failed = true;
  setPlaying(false);
  toast(message);
  if (skip && index < queue.length - 1 && skips < MAX_SKIPS) {
    skips += 1;
    playAt(index + 1);
  } else {
    stopBackgroundAudio();
  }
}

function onYouTubeState(state) {
  if (current()?.kind !== 'youtube') return;
  if (state === YT_PLAYING) setPlaying(true);
  else if (state === YT_PAUSED || state === YT_CUED) setPlaying(false);
  else if (state === YT_ENDED) onEnded();
  // Vídeo que termina de carregar com o app minimizado não pode tocar.
  if (state === YT_PLAYING && document.hidden) pauseForBackground();
}

function onYouTubeError(code) {
  if (current()?.kind !== 'youtube') return;
  if ([100, 101, 150].includes(code)) {
    fail('Este vídeo não pode tocar no app.', { skip: true });
  } else {
    fail(`O YouTube não conseguiu tocar este vídeo (erro ${code}).`);
  }
}

function onEnded() {
  if (repeat) restart();
  else if (index < queue.length - 1) playAt(index + 1);
  else {
    setPlaying(false);
    stopBackgroundAudio();
  }
}

function playAudio() {
  audio.play().catch(error => {
    // AbortError acontece quando outra faixa é escolhida antes de carregar.
    if (error.name !== 'AbortError') fail('Não foi possível tocar. Verifique a internet.');
  });
}

function showVideo(visible) {
  $('video-box').hidden = !visible;
  // Com o vídeo na tela o cabeçalho passa a rolar junto, liberando espaço.
  document.body.classList.toggle('video-on', visible);
}

function restart() {
  if (current()?.kind === 'audio') {
    audio.currentTime = 0;
    playAudio();
  } else {
    youtube?.seekTo(0, true);
    youtube?.playVideo();
  }
}

export function seekTo(time) {
  if (current()?.kind === 'audio') audio.currentTime = time;
  else youtube?.seekTo(time, true);
  emit('tick');
}

export function pauseVideo() {
  if (current()?.kind === 'youtube' && playing) youtube?.pauseVideo();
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

async function playAt(nextIndex) {
  const track = queue[nextIndex];
  if (!track) return;
  const mine = ++ticket;
  index = nextIndex;
  failed = false;
  seeking = false;
  started = false;
  pausedByBackground = false;
  $('background-note').hidden = true;
  stopEngines();
  // Entre faixas de áudio o serviço continua: o Android não deixa reiniciá-lo
  // com a tela desligada.
  if (track.kind !== 'audio') stopBackgroundAudio();

  $('now-title').textContent = track.title;
  $('now-channel').textContent = track.channel;
  showVideo(track.kind === 'youtube');
  emit('track', track);
  progressTimer = setInterval(refreshProgress, 500);

  if (track.kind === 'audio') {
    audio.src = track.url;
    playAudio();
    return;
  }

  try {
    const player = await getYouTubePlayer({ onState: onYouTubeState, onError: onYouTubeError });
    youtube = player;
    // Outra faixa foi escolhida (ou a pessoa saiu) enquanto carregava.
    if (mine !== ticket) {
      if (current()?.kind !== 'youtube') player.stopVideo();
      return;
    }
    player.loadVideoById(track.videoId);
  } catch (error) {
    console.warn(error);
    if (mine === ticket) fail('Não foi possível abrir o player do YouTube. Verifique a internet.');
  }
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
  const track = current();
  if (!track) {
    if (suggested.length) playFrom(suggested, 0);
    else toast('Busque uma música primeiro.');
  } else if (failed) {
    playAt(index);
  } else if (track.kind === 'audio') {
    if (audio.paused) {
      playAudio();
    } else {
      audio.pause();
      stopBackgroundAudio();
    }
  } else if (playing) {
    youtube?.pauseVideo();
  } else {
    youtube?.playVideo(); // sem efeito enquanto o player ainda carrega
  }
}

function skipBy(step) {
  if (!queue.length) return;
  skips = 0;
  playAt((index + step + queue.length) % queue.length);
}

/** Para tudo e limpa o player (usado ao sair da conta). */
export function resetPlayer() {
  ticket += 1;
  stopEngines();
  stopBackgroundAudio();
  queue = [];
  suggested = [];
  index = -1;
  failed = false;
  showVideo(false);
  $('background-note').hidden = true;
  emit('track', null);
  $('now-title').textContent = 'Nada tocando';
  $('now-channel').textContent = 'Busque e toque em uma música';
}

export function initPlayer() {
  setRepeat(read('repetir') === true);
  $('btn-repeat').addEventListener('click', () => {
    setRepeat(!repeat);
    write('repetir', repeat);
    toast(repeat ? 'Repetindo esta música.' : 'Repetição desligada.');
  });

  $('btn-play').addEventListener('click', togglePlay);
  $('btn-prev').addEventListener('click', () => skipBy(-1));
  $('btn-next').addEventListener('click', () => skipBy(1));

  $('seek').addEventListener('input', () => {
    seeking = true;
    const ratio = $('seek').value / 1000;
    const { duration } = position();
    $('seek').style.setProperty('--progress', `${ratio * 100}%`);
    $('time-current').textContent = formatTime(ratio * (duration || 0));
  });

  $('seek').addEventListener('change', () => {
    const { duration } = position();
    if (duration > 0) {
      const time = ($('seek').value / 1000) * duration;
      seekTo(time);
    }
    seeking = false;
  });

  audio.addEventListener('playing', () => setPlaying(true));
  audio.addEventListener('pause', () => { if (current()?.kind === 'audio') setPlaying(false); });
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('timeupdate', refreshProgress); // também em segundo plano
  audio.addEventListener('error', () => {
    if (current()?.kind === 'audio' && audio.getAttribute('src')) {
      fail('Áudio indisponível. Verifique a internet.');
    }
  });

  // O YouTube não permite tocar com o app minimizado ou a tela bloqueada:
  // pausamos e avisamos na volta. O áudio comum (demonstração) segue tocando.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (current()?.kind === 'youtube' && playing) pauseForBackground();
    } else if (pausedByBackground) {
      pausedByBackground = false;
      $('background-note').hidden = false;
      toast('O vídeo foi pausado ao sair do app.');
    }
  });

  // O vídeo aumenta o player; a lista precisa continuar rolando até o fim.
  new ResizeObserver(() => {
    const height = $('bottom').offsetHeight;
    if (!height) return;
    $('main').style.paddingBottom = `${height + 16}px`;
    document.documentElement.style.setProperty('--bottom-height', `${height}px`);
  }).observe($('bottom'));
}
