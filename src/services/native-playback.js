// Recursos nativos do Android (native/android). No navegador não fazem nada.
import { Capacitor, registerPlugin } from '@capacitor/core';

const plugin = Capacitor.isNativePlatform() ? registerPlugin('ExodusPlayback') : null;

function call(method, options) {
  // Falhar aqui nunca pode interromper o player.
  plugin?.[method](options).catch(error => console.warn(error));
}

let screenOn = false;
let serviceTitle = null;

export function startBackgroundAudio(title) {
  if (serviceTitle === title) return;
  serviceTitle = title;
  call('start', { title });
}

export function stopBackgroundAudio() {
  if (serviceTitle === null) return;
  serviceTitle = null;
  call('stop');
}

export function keepScreenOn(enabled) {
  if (screenOn === enabled) return;
  screenOn = enabled;
  call('keepScreenOn', { enabled });
}
