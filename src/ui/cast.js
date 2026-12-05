// Botão de TV (Cast): mostra na TV um bloco com o que está tocando; o controle fica neste aparelho.
// Caminhos (usa o que o ambiente suportar): saída de mídia nativa (Remote Playback), Presentation API
// (Chromecast no Chrome), janela da TV (segundo monitor, PC) ou bloco na própria tela para espelhar.
import { $, toast } from './screens.js';
import { currentTrack, isPlaying, onPlayer, playbackPosition, promptRemotePlayback, queueInfo } from './player.js';
import { buildCastState } from '../domain/cast.js';

const RECEIVER = 'cast.html';
const isNative = () => Boolean(window.Capacitor?.isNativePlatform?.());

let tvWindow = null;
let connection = null;
let overlayOpen = false;
let lastKey = '';

const hasTarget = () => overlayOpen || Boolean(connection) || Boolean(tvWindow && !tvWindow.closed);

function state() {
  return buildCastState(currentTrack(), queueInfo(), isPlaying(), playbackPosition());
}

function paintOverlay(s) {
  $('tv-label').textContent = s.label;
  $('tv-title').textContent = s.title;
  $('tv-subtitle').textContent = s.subtitle;
  $('tv-state').textContent = s.kind === 'idle' ? '' : s.playing ? '▶ Tocando' : '⏸ Pausado';
  $('tv-fill').style.transform = `scaleX(${s.duration > 0 ? Math.min(s.time / s.duration, 1) : 0})`;
  $('tv-view').dataset.kind = s.kind;
  const cover = $('tv-cover');
  if (s.cover) {
    const image = document.createElement('img');
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => cover.replaceChildren(Object.assign(document.createElement('span'), { textContent: '♪' })));
    image.src = s.cover;
    cover.replaceChildren(image);
  } else {
    cover.replaceChildren(Object.assign(document.createElement('span'), { textContent: s.kind === 'radio' ? '📻' : '♪' }));
  }
}

/** Envia o estado para todos os destinos abertos. Só trabalha se houver algum. */
function push(force = false) {
  if (!hasTarget()) return;
  const s = state();
  // Evita refazer o desenho (e a mensagem) quando nada visível mudou.
  const key = `${s.kind}|${s.title}|${s.subtitle}|${s.cover}|${s.playing}|${s.time}|${s.duration}|${s.label}`;
  if (!force && key === lastKey) return;
  lastKey = key;
  if (overlayOpen) paintOverlay(s);
  if (tvWindow && !tvWindow.closed) tvWindow.postMessage({ exodusCast: s }, '*');
  try { connection?.send(JSON.stringify({ exodusCast: s })); } catch { connection = null; }
}

const status = text => { $('cast-status').textContent = text; };

function openOverlay() {
  overlayOpen = true;
  $('cast-modal').hidden = true;
  $('tv-view').hidden = false;
  document.body.classList.add('tv-on');
  push(true);
}

function closeOverlay() {
  overlayOpen = false;
  $('tv-view').hidden = true;
  document.body.classList.remove('tv-on');
}

function openWindow() {
  $('cast-modal').hidden = true;
  tvWindow = window.open(RECEIVER, 'exodus-tv', 'popup,width=1280,height=720');
  if (!tvWindow) {
    toast('O navegador bloqueou a janela. Permita pop-ups ou use “Mostrar o bloco aqui”.');
    return;
  }
  tvWindow.addEventListener?.('load', () => push(true));
  setTimeout(() => push(true), 600);
  toast('Arraste a janela “Exôdus TV” para a TV (Win + P para estender a tela).');
}

async function chooseTv() {
  try {
    const request = new PresentationRequest([new URL(RECEIVER, location.href).href]);
    connection = await request.start();
    connection.addEventListener('close', () => { connection = null; });
    connection.addEventListener('terminate', () => { connection = null; });
    connection.addEventListener('connect', () => push(true));
    $('cast-modal').hidden = true;
    push(true);
    toast('Transmitindo para a TV. Controle por aqui.');
  } catch (error) {
    if (error?.name !== 'NotAllowedError' && error?.name !== 'AbortError') {
      status('Nenhuma TV compatível foi encontrada nesta rede. Use “Mostrar o bloco aqui” e espelhe a tela.');
    }
  }
}

async function sendAudio() {
  try {
    if (!await promptRemotePlayback()) throw new Error('sem suporte');
  } catch (error) {
    if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') return;
    status('Este aparelho não consegue enviar só o áudio. Use o espelhamento de tela.');
  }
}

function openModal() {
  const presentation = 'PresentationRequest' in window && /^https?:$/.test(location.protocol);
  $('cast-tv').hidden = !presentation;
  $('cast-audio').hidden = isNative() || !('remote' in HTMLMediaElement.prototype);
  $('cast-window').hidden = isNative();
  status(currentTrack() ? '' : 'Toque uma música ou rádio para aparecer na TV.');
  $('cast-modal').hidden = false;
}

export function initCast() {
  $('btn-cast').addEventListener('click', openModal);
  $('cast-close').addEventListener('click', () => { $('cast-modal').hidden = true; });
  $('cast-here').addEventListener('click', openOverlay);
  $('cast-window').addEventListener('click', openWindow);
  $('cast-tv').addEventListener('click', chooseTv);
  $('cast-audio').addEventListener('click', sendAudio);
  $('tv-close').addEventListener('click', closeOverlay);
  onPlayer('track', () => push());
  onPlayer('state', () => push());
  onPlayer('tick', () => push());
}
