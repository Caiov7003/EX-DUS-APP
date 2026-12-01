export const $ = id => document.getElementById(id);

const SCREENS = ['splash', 'login', 'nickname', 'genres', 'error', 'setup', 'app'];

export function showScreen(name) {
  for (const screen of SCREENS) {
    $(`screen-${screen}`).hidden = screen !== name;
  }
  window.scrollTo(0, 0);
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
