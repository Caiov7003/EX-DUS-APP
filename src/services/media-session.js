// MediaSession do navegador (tela de bloqueio e notificação no Chrome/PWA).
// No app Android quem cuida disso é o serviço nativo (Media3).
import { nativePlayback } from './native-playback.js';

const session = !nativePlayback && 'mediaSession' in navigator ? navigator.mediaSession : null;

export function initMediaSession(handlers) {
  for (const [action, handler] of Object.entries(handlers)) {
    try {
      session?.setActionHandler(action, handler);
    } catch (error) {
      console.warn(error); // ação não suportada neste navegador
    }
  }
}

/** Metadados da faixa de áudio atual; null limpa (inclusive para vídeos). */
export function setMediaTrack(track) {
  if (!session) return;
  session.metadata = track?.kind === 'audio'
    ? new MediaMetadata({
      title: track.title,
      artist: track.channel,
      artwork: track.thumbnail ? [{ src: track.thumbnail }] : []
    })
    : null;
}

export function setMediaPlaying(playing) {
  if (session) session.playbackState = session.metadata ? (playing ? 'playing' : 'paused') : 'none';
}
