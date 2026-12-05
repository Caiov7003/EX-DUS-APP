// Motor de áudio com duas implementações e a mesma interface:
// nativa (serviço Android, toca em segundo plano) e <audio> (navegador).
// onState recebe { id, playing, ended, error, position, duration }.
import { nativePlayback } from './native-playback.js';

const EMPTY = { id: '', playing: false, ended: false, error: false, position: 0, duration: 0 };

function nativeEngine(plugin, onState) {
  let generation = 0; // descarta estados de filas antigas
  let state = EMPTY;
  const fail = error => {
    console.warn(error);
    onState({ ...state, playing: false, error: true });
  };
  const apply = next => {
    if (!generation || next.generation !== generation) return;
    state = next;
    onState(state);
  };

  plugin.addListener('state', apply);

  return {
    load(tracks, index, position, repeat) {
      generation = Math.max(Date.now(), generation + 1);
      state = { ...EMPTY, id: tracks[index].id, position };
      const queue = tracks.map(({ id, url, title, channel, thumbnail }) =>
        ({ id, url, title, channel, artwork: thumbnail }));
      plugin.load({ tracks: queue, index, position, repeat, generation }).catch(fail);
    },
    play: () => plugin.play().catch(fail),
    pause: () => plugin.pause().catch(fail),
    seek(position) {
      state = { ...state, position };
      plugin.seek({ position }).catch(fail);
    },
    setRepeat: repeat => plugin.setRepeat({ repeat }).catch(console.warn),
    stop() {
      if (!generation) return;
      generation = 0;
      state = EMPTY;
      plugin.stop().catch(console.warn);
    },
    /** Lê o estado atual (posição, troca de faixa feita na notificação). */
    refresh() {
      if (generation) plugin.getState().then(apply).catch(console.warn);
    },
    /** Reassume uma fila que ficou tocando no serviço depois do app fechar. */
    async attach() {
      const found = await plugin.getState();
      if (!found.id || !found.generation || found.ended) return null;
      generation = found.generation;
      state = found;
      return found;
    },
    position: () => ({ time: state.position, duration: state.duration })
  };
}

function webEngine(onState) {
  const audio = new Audio();
  audio.preload = 'metadata';
  let queue = [];
  let index = 0;
  let repeating = false;

  const report = (extra = {}) => queue.length && onState({
    id: queue[index].id,
    playing: !audio.paused && !audio.ended,
    ended: false,
    error: false,
    position: audio.currentTime,
    duration: Number.isFinite(audio.duration) ? audio.duration : 0,
    ...extra
  });
  const play = () => audio.play().catch(error => {
    // AbortError: outra faixa foi escolhida antes de carregar.
    if (error.name !== 'AbortError') report({ playing: false, error: true });
  });
  const start = position => {
    audio.src = queue[index].url;
    audio.currentTime = position;
    play();
  };

  audio.addEventListener('playing', () => report());
  audio.addEventListener('pause', () => { if (!audio.ended) report(); });
  audio.addEventListener('timeupdate', () => report());
  audio.addEventListener('error', () => { if (audio.getAttribute('src')) report({ playing: false, error: true }); });
  audio.addEventListener('ended', () => {
    if (repeating) start(0);
    else if (index < queue.length - 1) { index += 1; start(0); }
    else report({ playing: false, ended: true });
  });

  return {
    load(tracks, startIndex, position, repeat) {
      queue = tracks;
      index = startIndex;
      repeating = repeat;
      start(position);
    },
    play,
    pause: () => audio.pause(),
    seek: position => { audio.currentTime = position; },
    setRepeat: repeat => { repeating = repeat; },
    stop() {
      queue = [];
      audio.pause();
      audio.removeAttribute('src');
    },
    refresh() {},
    attach: async () => null,
    remotePrompt: () => (audio.remote?.prompt ? audio.remote.prompt() : Promise.reject(new Error('sem suporte'))),
    position: () => ({
      time: audio.currentTime,
      duration: Number.isFinite(audio.duration) ? audio.duration : 0
    })
  };
}

export const createAudioEngine = onState => (nativePlayback
  ? nativeEngine(nativePlayback, onState)
  : webEngine(onState));
