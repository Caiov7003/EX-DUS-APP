// Adicionar uma faixa por link direto de áudio (http/https): valida, testa e coloca numa playlist.
import { $, toast } from './screens.js';
import { openPicker, openPlaylist } from './library.js';
import { playFrom } from './player.js';
import { DIRECT_ERRORS, parseDirectTrack } from '../domain/direct.js';

const PROBE_MS = 8000;

/** Tenta abrir o áudio no aparelho (não precisa de CORS). Resolve true/false; nunca falha. */
export function probeAudio(url) {
  return new Promise(resolve => {
    const audio = new Audio();
    audio.preload = 'metadata';
    const finish = ok => {
      clearTimeout(timer);
      audio.removeAttribute('src');
      audio.load();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), PROBE_MS);
    audio.addEventListener('loadedmetadata', () => finish(true), { once: true });
    audio.addEventListener('error', () => finish(false), { once: true });
    audio.src = url;
  });
}

const status = text => { $('direct-status').textContent = text; };
const values = () => ({ url: $('direct-url').value, title: $('direct-title').value, artist: $('direct-artist').value });

/** Retorna a faixa validada ou null (já mostrando o motivo). */
async function validate() {
  const input = values();
  let result = parseDirectTrack(input);
  const unknownExt = !result.ok && result.error === 'extensao';
  if (!result.ok && !unknownExt) {
    status(DIRECT_ERRORS[result.error]);
    return null;
  }
  if (unknownExt) result = parseDirectTrack(input, { allowAnyExtension: true });
  if (!result.ok) {
    status(DIRECT_ERRORS[result.error]);
    return null;
  }
  const { track } = result;
  // http não abre dentro de página https (celular); o player nativo aceita, então só avisamos.
  const testable = !(location.protocol === 'https:' && track.url.startsWith('http:'));
  if (testable) {
    status('Testando o link…');
    const works = await probeAudio(track.url);
    if (!works) {
      status(unknownExt ? DIRECT_ERRORS.extensao : '');
      if (unknownExt) return null;
      if (!confirm('Não consegui abrir esse áudio agora (o servidor pode bloquear testes ou o link pode estar errado). Adicionar mesmo assim?')) {
        status('Link não adicionado.');
        return null;
      }
    }
  } else if (unknownExt) {
    status(DIRECT_ERRORS.extensao);
    return null;
  }
  status('');
  return track;
}

function open() {
  $('direct-form').reset();
  status('');
  $('direct-modal').hidden = false;
  $('direct-url').focus();
}

const close = () => { $('direct-modal').hidden = true; };

async function run(action) {
  const buttons = ['direct-add', 'direct-play'].map($);
  buttons.forEach(b => { b.disabled = true; });
  try {
    const track = await validate();
    if (!track) return;
    close();
    action(track);
  } finally {
    buttons.forEach(b => { b.disabled = false; });
  }
}

export function initDirect() {
  $('btn-add-link').addEventListener('click', open);
  $('btn-add-link-detail').addEventListener('click', open);
  $('direct-cancel').addEventListener('click', close);
  $('direct-form').addEventListener('submit', event => {
    event.preventDefault();
    run(track => {
      const current = openPlaylist();
      // Dentro de uma playlist aberta, o botão adiciona direto a ela; senão escolhe a playlist.
      if (current && !$('playlist-detail').hidden) {
        openPicker(track, current.id);
      } else {
        openPicker(track);
      }
    });
  });
  $('direct-play').addEventListener('click', () => run(track => {
    playFrom([track], 0);
    toast('Tocando o link. Use + no player para guardar numa playlist.');
  }));
}
