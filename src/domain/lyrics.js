// Interpretação de letras e de títulos de vídeo, sem DOM nem rede.

/** Converte o formato LRC ("[01:02.50] verso") em [{ time, text }]. */
export function parseLrc(text) {
  const lines = [];
  for (const raw of String(text ?? '').split('\n')) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{2}(?:[.:]\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    const words = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const [, min, sec] of stamps) {
      lines.push({ time: Number(min) * 60 + Number(sec.replace(':', '.')), text: words });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

/** Índice do verso que está sendo cantado, ou -1 antes do primeiro. */
export function activeLine(lines, time) {
  let found = -1;
  for (let i = 0; i < lines.length && lines[i].time <= time + 0.25; i += 1) found = i;
  return found;
}

const NOISE = /official|oficial|v[ií]deo|video|clipe|lyric|letra|[áa]udio|audio|visualizer|\bhd\b|\b4k\b|ao vivo|\blive\b|remaster|legendado|tradu/i;

/** Tenta extrair artista e música de um título ("Artista - Música"). */
export function guessSong(title, channel) {
  const clean = String(title ?? '')
    .replace(/[([{][^)\]}]*[)\]}]/g, part => (NOISE.test(part) ? ' ' : part))
    .split('|')[0]
    .replace(/\s+/g, ' ')
    .trim();
  const artistFromChannel = String(channel ?? '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/vevo$/i, '')
    .replace(/\b(oficial|official)\b/ig, '')
    .trim();
  const parts = clean.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), song: parts[1].trim() };
  return { artist: artistFromChannel, song: clean };
}

const plain = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();

/** Evita mostrar sozinho a letra de outra música. */
export function sameSong(wanted, found) {
  const a = plain(wanted);
  const b = plain(found);
  return Boolean(a && b) && (a.includes(b) || b.includes(a));
}

/** A sincronia só vale se a gravação da letra tiver quase a mesma duração. */
export function syncFits(lyrics, duration) {
  if (!lyrics?.synced) return false;
  if (!lyrics.duration) return true; // colada pela própria pessoa
  return duration > 0 && Math.abs(duration - lyrics.duration) <= 4;
}

export const stripStamps = text => String(text ?? '').replace(/^(\[[^\]]*\])+\s?/gm, '');
