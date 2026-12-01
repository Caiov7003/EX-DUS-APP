import { isConfigured } from './firebase-config.js';
import { isProfileComplete, normalizeNickname, validateNickname } from './domain/profile.js';
import {
  currentUser, describeSignInError, logout, observeSession, signInWithGoogle
} from './services/auth.js';
import { fetchProfile, saveNickname } from './services/users.js';
import { $, setError, showScreen, toast } from './ui/screens.js';
import { renderHeader } from './ui/header.js';
import { initSearch, resetSearch } from './ui/search.js';

// Substituído pelo script de build (scripts/bundle.js).
const YOUTUBE_API_KEY = typeof __YOUTUBE_API_KEY__ === 'string' ? __YOUTUBE_API_KEY__ : '';

// Descarta respostas atrasadas quando a sessão muda no meio de um carregamento.
let routeId = 0;

function openHome(profile) {
  renderHeader(profile);
  showScreen('app');
}

function openNickname(user, profile) {
  const suggestion = (profile?.nickname || user.displayName?.split(' ')[0] || '')
    .replace(/[^\p{L}\p{N}_.]/gu, '');
  $('nickname-input').value = [...suggestion].slice(0, 20).join('');
  setError('nickname-error', null);
  showScreen('nickname');
}

/** Decide a tela a partir da sessão: Entrar, Nickname ou Início. */
async function route(user) {
  const id = ++routeId;
  $('profile-menu').open = false;

  if (!user) {
    renderHeader(null);
    resetSearch();
    showScreen('login');
    return;
  }

  showScreen('splash');
  try {
    const profile = await fetchProfile(user.uid);
    if (id !== routeId) return;
    if (isProfileComplete(profile)) openHome(profile);
    else openNickname(user, profile);
  } catch (error) {
    console.error(error);
    if (id === routeId) showScreen('error');
  }
}

async function handleSignIn() {
  const button = $('btn-google');
  button.disabled = true;
  setError('login-error', null);
  try {
    await signInWithGoogle(); // observeSession cuida do redirecionamento
  } catch (error) {
    console.error(error);
    setError('login-error', describeSignInError(error));
  } finally {
    button.disabled = false;
  }
}

async function handleNickname(event) {
  event.preventDefault();
  const user = currentUser();
  if (!user) return;

  const nickname = normalizeNickname($('nickname-input').value);
  const problem = validateNickname(nickname);
  setError('nickname-error', problem);
  if (problem) return;

  const button = $('btn-save-nickname');
  button.disabled = true;
  button.textContent = 'Salvando…';
  const id = routeId;
  try {
    const profile = await saveNickname(user, nickname);
    if (id === routeId) openHome(profile);
  } catch (error) {
    console.error(error);
    setError('nickname-error', error.code === 'permission-denied'
      ? 'O banco recusou a gravação. Publique o arquivo firestore.rules.'
      : 'Não foi possível salvar. Verifique a internet e tente de novo.');
  } finally {
    button.disabled = false;
    button.textContent = 'Continuar';
  }
}

async function handleLogout() {
  try {
    await logout();
  } catch (error) {
    console.error(error);
    toast('Não foi possível sair. Tente de novo.');
  }
}

function start() {
  initSearch({ apiKey: YOUTUBE_API_KEY });
  // Sem isto, enviar o formulário recarrega o app (playlists ficam para depois).
  $('playlist-form').addEventListener('submit', event => event.preventDefault());

  if (!isConfigured) {
    showScreen('setup');
    return;
  }

  $('btn-google').addEventListener('click', handleSignIn);
  $('nickname-form').addEventListener('submit', handleNickname);
  $('btn-retry').addEventListener('click', () => route(currentUser()));
  for (const button of document.querySelectorAll('[data-logout]')) {
    button.addEventListener('click', handleLogout);
  }

  try {
    observeSession(route);
  } catch (error) {
    console.error(error);
    showScreen('setup');
  }
}

start();
