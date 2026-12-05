// Faixas por link direto de áudio (http/https), sem enviar arquivo nenhum:
// o app só guarda o endereço. Valida o link, o título e o artista.
export const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba|webm)$/i;
export const MAX_URL = 2048;
export const MAX_TEXT = 200;
export const DIRECT_ARTIST = 'Link direto';

export const isDirect = track => typeof track?.id === 'string' && track.id.startsWith('url-');

/** Hash de 32 bits (FNV-1a) em base 36, com a ordem normal e a invertida para reduzir colisões. */
function hash(text) {
  let h = 0x811c9dc5;
  for (const char of text) {
    h ^= char.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

export const directId = url => `url-${hash(url)}${hash([...url].reverse().join(''))}`;

/** Endereço que outras pessoas também conseguem abrir (não é localhost nem rede interna). */
export function isPublicHost(value) {
  let host;
  try {
    host = new URL(value).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (host === 'localhost' || /\.(local|internal|lan|home|localdomain)$/.test(host)) return false;
  if (host.startsWith('[')) return !/^\[(::1?|f[cd]|fe80)/i.test(host); // IPv6 local/privado
  const ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    return !(a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224);
  }
  return host.includes('.');
}

const clean = (value, max) => [...String(value ?? '').replace(/\s+/g, ' ').trim()].slice(0, max).join('');

/**
 * { ok: true, track } ou { ok: false, error }, com error em:
 * 'url' (inválida), 'protocolo' (não é http/https), 'credenciais', 'longa', 'titulo', 'extensao' (não parece áudio).
 * allowAnyExtension aceita links sem extensão conhecida (depois de testados no aparelho).
 */
export function parseDirectTrack({ url, title, artist }, { allowAnyExtension = false } = {}) {
  const raw = String(url ?? '').trim();
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: 'url' };
  }
  if (!/^https?:$/.test(parsed.protocol)) return { ok: false, error: 'protocolo' };
  if (parsed.username || parsed.password) return { ok: false, error: 'credenciais' };
  if (raw.length > MAX_URL) return { ok: false, error: 'longa' };
  const name = clean(title, MAX_TEXT);
  if (!name) return { ok: false, error: 'titulo' };
  if (!allowAnyExtension && !AUDIO_EXT.test(parsed.pathname)) return { ok: false, error: 'extensao' };
  return {
    ok: true,
    track: {
      id: directId(parsed.href), title: name, channel: clean(artist, MAX_TEXT) || DIRECT_ARTIST,
      thumbnail: '', kind: 'audio', url: parsed.href
    }
  };
}

export const DIRECT_ERRORS = {
  url: 'Esse endereço não parece um link válido.',
  protocolo: 'Use um link que comece com http:// ou https://.',
  credenciais: 'Links com usuário e senha não são aceitos.',
  longa: 'O link é longo demais (máximo de 2048 caracteres).',
  titulo: 'Digite um título para a faixa.',
  extensao: 'O link precisa apontar direto para um arquivo de áudio (.mp3, .ogg, .wav, .m4a, .flac…).'
};
