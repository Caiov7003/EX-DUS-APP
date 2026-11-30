'use strict';

const BASE = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-';

// As faixas são instrumentais; as letras são textos originais de demonstração.
const SONGS = [
  { id: 1, title: 'Travessia', lyrics: 'Abro a porta, vejo a estrada\nO sol me chama pra seguir\nDeixo o peso na calçada\nHoje eu começo a partir' },
  { id: 2, title: 'Deserto Laranja', lyrics: 'Areia quente sob os pés\nO céu em brasa no horizonte\nEu sigo firme, passo a passo\nAté achar a minha fonte' },
  { id: 3, title: 'Mar Aberto', lyrics: 'A onda grande se levanta\nMeu coração não vai parar\nQuem tem coragem e esperança\nEncontra um jeito de passar' },
  { id: 4, title: 'Noite de Fogo', lyrics: 'Na escuridão brilha uma chama\nQue não me deixa me perder\nÉ luz que guia e que me chama\nAté o dia amanhecer' },
  { id: 5, title: 'Nova Terra', lyrics: 'Depois de tanto caminhar\nJá sinto o cheiro do jardim\nHá um lugar pra descansar\nE um recomeço para mim' },
  { id: 6, title: 'Liberdade', lyrics: 'Soltei as velhas correntes\nO vento agora é meu irmão\nCanto bem alto, sigo em frente\nCom o futuro em minhas mãos' }
].map(song => ({ ...song, artist: 'SoundHelix (demo)', url: BASE + song.id + '.mp3' }));

const STORAGE_KEY = 'exodus.playlists.v1';
const $ = id => document.getElementById(id);
const audio = $('audio');

let playlists = loadPlaylists();
let queue = SONGS.map(s => s.id);
let currentId = null;
let openPlaylistId = null;
let seeking = false;
let toastTimer = null;

/* ---------- Utilidades ---------- */

function loadPlaylists() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

function savePlaylists() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(playlists));
  } catch (e) {
    toast('Não foi possível salvar a playlist.');
  }
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2500);
}

function normalize(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = String(Math.floor(seconds % 60)).padStart(2, '0');
  return m + ':' + s;
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function createRow(icon, title, subtitle, onClick) {
  const li = element('li', 'item');
  const main = element('button', 'item-main');
  const info = element('div', 'info');
  info.append(element('strong', '', title), element('span', '', subtitle));
  main.append(element('div', 'cover', icon), info);
  main.addEventListener('click', onClick);
  li.append(main);
  return li;
}

function createAction(label, ariaLabel, onClick) {
  const button = element('button', 'icon-btn', label);
  button.setAttribute('aria-label', ariaLabel);
  button.addEventListener('click', onClick);
  return button;
}

function createSongRow(song, getQueue, action) {
  const row = createRow('♪', song.title, song.artist, () => playSong(song.id, getQueue()));
  row.dataset.songId = song.id;
  row.classList.toggle('playing', song.id === currentId);
  row.append(action);
  return row;
}

/* ---------- Telas ---------- */

function renderSongs() {
  const term = normalize($('search').value.trim());
  const found = SONGS.filter(s => normalize(s.title + ' ' + s.artist).includes(term));
  $('song-list').replaceChildren(...found.map(song =>
    createSongRow(
      song,
      () => found.map(s => s.id),
      createAction('+', 'Adicionar à playlist', () => openModal(song.id))
    )
  ));
  $('empty-search').hidden = found.length > 0;
}

function renderPlaylists() {
  const playlist = playlists.find(p => p.id === openPlaylistId);
  $('playlists-overview').hidden = Boolean(playlist);
  $('playlist-detail').hidden = !playlist;

  if (!playlist) {
    $('playlist-list').replaceChildren(...playlists.map(p =>
      createRow('≡', p.name, p.songs.length + ' música(s)', () => {
        openPlaylistId = p.id;
        renderPlaylists();
      })
    ));
    $('empty-playlists').hidden = playlists.length > 0;
    return;
  }

  $('detail-title').textContent = playlist.name;
  const songs = playlist.songs.map(id => SONGS.find(s => s.id === id)).filter(Boolean);
  $('detail-list').replaceChildren(...songs.map(song =>
    createSongRow(
      song,
      () => songs.map(s => s.id),
      createAction('×', 'Remover da playlist', () => {
        playlist.songs = playlist.songs.filter(id => id !== song.id);
        savePlaylists();
        renderPlaylists();
      })
    )
  ));
  $('empty-detail').hidden = songs.length > 0;
}

function openModal(songId) {
  if (playlists.length === 0) {
    toast('Crie uma playlist primeiro.');
    showView('playlists');
    return;
  }
  $('modal-list').replaceChildren(...playlists.map(p =>
    createRow('≡', p.name, p.songs.length + ' música(s)', () => {
      if (p.songs.includes(songId)) {
        toast('Essa música já está na playlist.');
      } else {
        p.songs.push(songId);
        savePlaylists();
        renderPlaylists();
        toast('Adicionada a ' + p.name);
      }
      $('modal').hidden = true;
    })
  ));
  $('modal').hidden = false;
}

function showView(name) {
  $('view-home').hidden = name !== 'home';
  $('view-playlists').hidden = name !== 'playlists';
  document.querySelectorAll('.tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.view === name);
  });
  if (name === 'playlists') {
    openPlaylistId = null;
    renderPlaylists();
  }
  window.scrollTo(0, 0);
}

/* ---------- Player ---------- */

function playSong(id, newQueue) {
  const song = SONGS.find(s => s.id === id);
  if (!song) return;
  if (newQueue) queue = newQueue;
  currentId = id;
  audio.src = song.url;
  $('now-title').textContent = song.title;
  $('now-artist').textContent = song.artist;
  $('lyrics-title').textContent = song.title;
  $('lyrics-text').textContent = song.lyrics;
  $('time-total').textContent = '0:00';
  updateProgress(0, 0);
  document.querySelectorAll('[data-song-id]').forEach(row => {
    row.classList.toggle('playing', Number(row.dataset.songId) === id);
  });
  startAudio();
}

function startAudio() {
  audio.play().catch(error => {
    if (error.name !== 'AbortError') toast('Não foi possível tocar. Verifique a internet.');
  });
}

function togglePlay() {
  if (currentId === null) {
    playSong(queue[0]);
  } else if (audio.error) {
    playSong(currentId);
  } else if (audio.paused) {
    startAudio();
  } else {
    audio.pause();
  }
}

function skip(step) {
  if (queue.length === 0) return;
  const index = queue.indexOf(currentId);
  const next = index === -1 ? 0 : (index + step + queue.length) % queue.length;
  playSong(queue[next]);
}

function updatePlayIcon() {
  $('icon-play').style.display = audio.paused ? '' : 'none';
  $('icon-pause').style.display = audio.paused ? 'none' : '';
  $('btn-play').setAttribute('aria-label', audio.paused ? 'Tocar' : 'Pausar');
}

function updateProgress(current, duration) {
  const ratio = duration > 0 ? current / duration : 0;
  $('seek').value = Math.round(ratio * 1000);
  $('seek').style.setProperty('--progress', ratio * 100 + '%');
  $('time-current').textContent = formatTime(current);
}

/* ---------- Eventos ---------- */

$('search').addEventListener('input', () => {
  showView('home');
  renderSongs();
});

document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => showView(tab.dataset.view));
});

$('playlist-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('playlist-name').value.trim();
  if (!name) return;
  playlists.push({ id: Date.now(), name, songs: [] });
  savePlaylists();
  $('playlist-name').value = '';
  $('playlist-name').blur();
  renderPlaylists();
});

$('btn-back').addEventListener('click', () => {
  openPlaylistId = null;
  renderPlaylists();
});

$('btn-delete').addEventListener('click', () => {
  if (!confirm('Excluir esta playlist?')) return;
  playlists = playlists.filter(p => p.id !== openPlaylistId);
  openPlaylistId = null;
  savePlaylists();
  renderPlaylists();
});

$('modal-close').addEventListener('click', () => { $('modal').hidden = true; });

$('btn-play').addEventListener('click', togglePlay);
$('btn-prev').addEventListener('click', () => skip(-1));
$('btn-next').addEventListener('click', () => skip(1));

$('btn-lyrics').addEventListener('click', () => {
  const open = $('lyrics-panel').classList.toggle('open');
  $('btn-lyrics').textContent = open ? 'Letra ▼' : 'Letra ▲';
  $('btn-lyrics').setAttribute('aria-expanded', String(open));
});

$('seek').addEventListener('input', () => {
  seeking = true;
  const ratio = $('seek').value / 1000;
  $('seek').style.setProperty('--progress', ratio * 100 + '%');
  if (Number.isFinite(audio.duration)) {
    $('time-current').textContent = formatTime(ratio * audio.duration);
  }
});

$('seek').addEventListener('change', () => {
  if (Number.isFinite(audio.duration)) {
    audio.currentTime = ($('seek').value / 1000) * audio.duration;
  }
  seeking = false;
});

audio.addEventListener('play', updatePlayIcon);
audio.addEventListener('pause', updatePlayIcon);
audio.addEventListener('ended', () => skip(1));
audio.addEventListener('error', () => toast('Áudio indisponível. Verifique a internet.'));
audio.addEventListener('loadedmetadata', () => {
  $('time-total').textContent = formatTime(audio.duration);
});
audio.addEventListener('timeupdate', () => {
  if (!seeking) updateProgress(audio.currentTime, audio.duration);
});

renderSongs();
renderPlaylists();
