// Estado mostrado na TV: o que está tocando agora (música, rádio ao vivo ou playlist).
const safeCover = url => (typeof url === 'string' && /^https:\/\//.test(url) && url.length <= 2048 ? url : '');
const clip = (text, max = 200) => String(text ?? '').slice(0, max);

/** track: faixa atual; queue: { index, length }; clock: { time, duration }. Nunca lança. */
export function buildCastState(track, queue = { index: 0, length: 0 }, playing = false, clock = { time: 0, duration: 0 }) {
  if (!track) {
    return { kind: 'idle', label: 'Exôdus', title: 'Nada tocando', subtitle: 'Escolha algo para tocar no aparelho', cover: '', playing: false, time: 0, duration: 0 };
  }
  const live = track.live === true;
  const many = queue.length > 1;
  const kind = live ? 'radio' : many ? 'playlist' : 'music';
  const label = live ? 'Rádio ao vivo' : many ? `Playlist · faixa ${queue.index + 1} de ${queue.length}` : 'Música';
  return {
    kind,
    label,
    title: clip(track.title),
    subtitle: clip(track.channel),
    cover: safeCover(track.thumbnail),
    playing: Boolean(playing),
    time: live ? 0 : Math.max(0, Math.floor(clock.time || 0)),
    duration: live ? 0 : Math.max(0, Math.floor(clock.duration || 0))
  };
}

/** Valida o que chega por mensagem (a janela da TV não confia em ninguém). */
export function parseCastState(value) {
  if (!value || typeof value !== 'object') return null;
  const kinds = ['idle', 'music', 'radio', 'playlist'];
  if (!kinds.includes(value.kind)) return null;
  return {
    kind: value.kind,
    label: clip(value.label, 80),
    title: clip(value.title),
    subtitle: clip(value.subtitle),
    cover: safeCover(value.cover),
    playing: value.playing === true,
    time: Number.isFinite(value.time) ? Math.max(0, value.time) : 0,
    duration: Number.isFinite(value.duration) ? Math.max(0, value.duration) : 0
  };
}
