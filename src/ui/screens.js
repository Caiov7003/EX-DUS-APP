export const $ = id => document.getElementById(id);

const SCREENS = ['splash', 'login', 'nickname', 'genres', 'error', 'setup', 'app'];

function apply(name) {
  for (const screen of SCREENS) {
    $(`screen-${screen}`).hidden = screen !== name;
  }
  window.scrollTo(0, 0);
}

// A logo da abertura gira por SPLASH_MS e para firme; a tela principal só entra quando ela terminou.
// Ao sair da abertura o elemento fica hidden e a animação e os raios deixam de existir.
const SPLASH_MS = 1700;
const bootAt = typeof performance === 'undefined' ? 0 : performance.now();
let waiting = null;
let waitingFor = null;

export function showScreen(name) {
  const splashUp = !$('screen-splash').hidden;
  const remaining = SPLASH_MS - (performance.now() - bootAt);
  if (name === 'splash') {
    clearTimeout(waiting);
    waiting = null;
    apply(name);
    return;
  }
  if (splashUp && remaining > 0) {
    waitingFor = name;
    if (!waiting) {
      waiting = setTimeout(() => {
        waiting = null;
        apply(waitingFor);
      }, remaining);
    }
    return;
  }
  apply(name);
}

let toastTimer;

export function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}

export function setError(id, message) {
  $(id).textContent = message ?? '';
  $(id).hidden = !message;
}
