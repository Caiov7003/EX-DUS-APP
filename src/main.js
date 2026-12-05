import { isConfigured } from './firebase-config.js';
import { isProfileComplete, normalizeNickname, validateNickname } from './domain/profile.js';
import {
  currentUser, describeSignInError, logout, observeSession, signInWithGoogle
} from './services/auth.js';
import { fetchProfile, saveAvatar, saveGenres, saveNickname } from './services/users.js';
import { createAudiusSearch } from './services/audius.js';
import { createArchiveSearch } from './services/archive.js';
import { createCcMixterSearch, createHearThisSearch, createJamendoSearch } from './services/open-sources.js';
import { initRadio } from './ui/radio.js';
import { goOffline, initFriends, refreshSelf, setSocialUser } from './ui/friends.js';
import { resizeAvatar } from './ui/avatar.js';
import { initCommunity, setCommunityUser } from './ui/community.js';
import { initDirect } from './ui/direct.js';
import { initCast } from './ui/cast.js';
import { createAudioSearch } from './services/audio-search.js';
import { initLocal, setLocalUser } from './ui/local.js';
import { read, write } from './services/storage.js';
import { cleanGenres } from './domain/genres.js';
import { $, setError, showScreen, toast } from './ui/screens.js';
import { renderHeader } from './ui/header.js';
import { clearSearch, initSearch } from './ui/search.js';
import { initPlayer, onPlayer, resetPlayer, restoreSession } from './ui/player.js';
import { markPlaying } from './ui/rows.js';
import { initLibrary, setLibraryUser, showView } from './ui/library.js';
import { initLyrics, setLyricsUser } from './ui/lyrics.js';
import { initHome, resetSuggestions, showSuggestions } from './ui/home.js';
import { initGenres, openGenres } from './ui/genres.js';

// Substituído pelo script de build (scripts/bundle.js).

// Tempo mínimo da logo na abertura.
const SPLASH_MS = 900;

// Descarta respostas atrasadas quando a sessão muda no meio de um carregamento.
let routeId = 0;
let activeProfile = null;

const skippedKey = () => `${activeProfile.uid}.pulouEstilos`;

function showApp() {
  showScreen('app');
  showSuggestions(cleanGenres(activeProfile.generosMusicais));
}

function chooseGenres() {
  $('profile-menu').open = false;
  openGenres(activeProfile.generosMusicais);
  showScreen('genres');
}

function openHome(profile) {
  activeProfile = profile;
  renderHeader(profile);
  setLibraryUser(profile.uid);
  setLocalUser(profile.uid);
  setLyricsUser(profile.uid);
  setSocialUser(profile);
  setCommunityUser(profile);
  restoreSession(profile.uid);
  // Quem ainda não tem estilos vê a escolha uma vez (pode pular).
  if (!cleanGenres(profile.generosMusicais).length && !read(skippedKey())) chooseGenres();
  else showApp();
}

/** Limpa tudo o que pertence à pessoa que saiu. */
function resetApp() {
  activeProfile = null;
  resetPlayer();
  clearSearch();
  setLibraryUser(null);
  setLocalUser(null);
  setLyricsUser(null);
  setSocialUser(null);
  setCommunityUser(null);
  resetSuggestions();
}

/** Troca a foto: salva no perfil privado e republica o perfil público (amigos e chat veem na hora). */
async function changeAvatar(file) {
  const profile = activeProfile;
  try {
    const avatarUrl = await resizeAvatar(file);
    await saveAvatar(profile.uid, avatarUrl);
    if (activeProfile !== profile) return;
    profile.avatarUrl = avatarUrl;
    renderHeader(profile);
    refreshSelf(profile);
    toast('Foto atualizada!');
  } catch (error) {
    console.warn(error);
    toast(error?.code === 'permission-denied'
      ? 'O Firestore recusou. Publique o firestore.rules atualizado.'
      : 'Não foi possível trocar a foto. Tente outra imagem.');
  }
}

function initAvatarPicker() {
  $('btn-avatar').addEventListener('click', () => $('avatar-file').click());
  $('avatar-file').addEventListener('change', () => {
    const [file] = $('avatar-file').files;
    $('avatar-file').value = '';
    $('profile-menu').open = false;
    if (file) changeAvatar(file);
  });
}

async function handleGenres(genres) {
  const profile = activeProfile;
  await saveGenres(profile.uid, genres);
  if (activeProfile !== profile) return;
  profile.generosMusicais = genres;
  showView('home');
  clearSearch();
  showApp();
}

function skipGenres() {
  write(skippedKey(), true);
  showApp();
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
    resetApp();
    showScreen('login');
    return;
  }

  showScreen('splash');
  const splash = new Promise(resolve => setTimeout(resolve, SPLASH_MS));
  try {
    const profile = await fetchProfile(user.uid);
    await splash;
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
    await goOffline();
    await logout();
  } catch (error) {
    console.error(error);
    toast('Não foi possível sair. Tente de novo.');
  }
}

function start() {
  const search = createAudioSearch([
    createArchiveSearch(), createAudiusSearch(), createJamendoSearch(),
    createHearThisSearch(), createCcMixterSearch()
  ]);
  initPlayer();
  initSearch(search);
  initHome(search);
  initLibrary({ onHome: clearSearch });
  initLyrics();
  initLocal();
  initRadio();
  initFriends();
  initCommunity();
  initDirect();
  initCast();
  initAvatarPicker();
  initGenres({ onSave: handleGenres, onSkip: skipGenres });
  onPlayer('track', track => markPlaying(track?.id));
  $('btn-genres').addEventListener('click', chooseGenres);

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
