import { toTrack } from './library.js';

const MAX_RUN = 200;
const MAX_RUN_BEFORE = 50;

/**
 * Trecho contínuo de faixas de áudio em torno de "index": é a fila que o player
 * nativo consegue tocar sozinho (vídeos do YouTube interrompem o trecho).
 */
export function audioRun(queue, index) {
  let start = index;
  let end = index;
  // Bibliotecas grandes vão em blocos; o player carrega o próximo ao terminar.
  while (start > 0 && index - start < MAX_RUN_BEFORE && queue[start - 1].kind === 'audio') start -= 1;
  while (end < queue.length - 1 && end - start + 1 < MAX_RUN && queue[end + 1].kind === 'audio') end += 1;
  return { tracks: queue.slice(start, end + 1), index: index - start };
}

const MAX_SAVED = 100;

/** O que é guardado para retomar o player ao reabrir o app. */
export function snapshotPlayer(queue, index, position) {
  const first = Math.max(0, Math.min(index - 20, queue.length - MAX_SAVED));
  return {
    queue: queue.slice(first, first + MAX_SAVED),
    index: index - first,
    position: Math.floor(position) || 0
  };
}

export function restorePlayer(saved) {
  const current = toTrack(saved?.queue?.[saved.index]);
  if (!current) return null;
  const queue = saved.queue.map(toTrack).filter(Boolean);
  return {
    queue,
    index: queue.findIndex(track => track.id === current.id),
    position: Math.max(0, Number(saved.position) || 0)
  };
}

