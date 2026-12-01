import { $, toast } from './screens.js';
import { formatTime } from '../domain/tracks.js';
import { getYouTubePlayer } from '../services/youtube-player.js';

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
let onTrackChange = () => {};

const current = () => queue[index] ?? null;

function setPlaying(value) {
  playing = value;
  if (value) { failed = false; skips = 0; }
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
  }
}

function onYouTubeState(state) {
  if (current()?.kind !== 'youtube') return;
  if (state === YT_PLAYING) setPlaying(true);
  else if (state === YT_PAUSED || state === YT_CUED) setPlaying(false);
  else if (state === YT_ENDED) onEnded();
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
  if (index < queue.length - 1) playAt(index + 1);
  else setPlaying(false);
}

function playAudio() {
  audio.play().catch(error => {
    // AbortError acontece quando outra faixa é escolhida antes de carregar.
    if (error.name !== 'AbortError') fail('Não foi possível tocar. Verifique a internet.');
  });
}

async function playAt(nextIndex) {
  const track = queue[nextIndex];
  if (!track) return;
  const mine = ++ticket;
  index = nextIndex;
  failed = false;
  seeking = false;
  stopEngines();

  $('now-title').textContent = track.title;
  $('now-channel').textContent = track.channel;
  $('video-box').hidden = track.kind !== 'youtube';
  onTrackChange(track);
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
    if (audio.paused) playAudio();
    else audio.pause();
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
  queue = [];
  suggested = [];
  index = -1;
  failed = false;
  $('video-box').hidden = true;
  $('now-title').textContent = 'Nada tocando';
  $('now-channel').textContent = 'Busque e toque em uma música';
}

export function initPlayer({ onChange } = {}) {
  onTrackChange = onChange ?? onTrackChange;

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
      if (current()?.kind === 'audio') audio.currentTime = time;
      else youtube?.seekTo(time, true);
    }
    seeking = false;
  });

  audio.addEventListener('playing', () => setPlaying(true));
  audio.addEventListener('pause', () => { if (current()?.kind === 'audio') setPlaying(false); });
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('error', () => {
    if (current()?.kind === 'audio' && audio.getAttribute('src')) {
      fail('Áudio indisponível. Verifique a internet.');
    }
  });

  // O YouTube não permite tocar vídeo com o app em segundo plano.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && current()?.kind === 'youtube') youtube?.pauseVideo();
  });

  // O vídeo aumenta o player; a lista precisa continuar rolando até o fim.
  new ResizeObserver(() => {
    const height = $('bottom').offsetHeight;
    if (height) $('main').style.paddingBottom = `${height + 16}px`;
  }).observe($('bottom'));
}
