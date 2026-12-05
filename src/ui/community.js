// Aba "Pública": biblioteca da comunidade (músicas, rádios e playlists compartilhadas).
import { $, toast } from './screens.js';
import { actionButton, coalesce, element, itemRow, markPlaying, trackRow } from './rows.js';
import { addButton, importPlaylist, listPlaylists, openPlaylist } from './library.js';
import { avatar } from './friends.js';
import { currentTrack, playFrom } from './player.js';
import * as api from '../services/community.js';
import { getPublicProfile } from '../services/social.js';
import {
  communityPlaylist, communityTrack, directCount, filterCommunity, filterPlaylists
} from '../domain/community.js';
import { isDirect } from '../domain/direct.js';

const DIRECT_WARNING = 'Links diretos: publique só áudios que você tem o direito de compartilhar (seus, domínio público ou licença livre).';

let self = null;
let items = [];        // músicas e rádios
let playlists = [];    // cabeçalhos das playlists públicas
let stopTracks = null;
let stopPlaylists = null;
let filter = '';
let kind = 'all';      // all | music | radio | playlist
let loaded = { tracks: false, playlists: false };
const creators = new Map(); // uid -> perfil público (ou null enquanto carrega)

function creator(uid) {
  if (!uid || creators.has(uid)) return creators.get(uid) ?? { nickname: '?' };
  creators.set(uid, null);
  getPublicProfile(uid).then(profile => { creators.set(uid, profile); render(); }).catch(() => {});
  return { nickname: '?' };
}

// ---------- Playlists ----------

function playlistCard(pl) {
  const mine = pl.addedBy === self?.uid;
  const who = creator(pl.addedBy);
  const card = element('li', 'pl-card');

  const cover = element('button', 'pl-cover');
  cover.type = 'button';
  cover.setAttribute('aria-label', `Ouvir agora: ${pl.name}`);
  if (pl.cover) {
    const image = element('img');
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.replaceWith(element('span', 'pl-note', '♪')));
    image.src = pl.cover;
    cover.append(image);
  } else {
    cover.append(element('span', 'pl-note', '♪'));
  }
  cover.addEventListener('click', () => listen(pl));

  const body = element('div', 'pl-body');
  const title = element('button', 'pl-title', pl.name);
  title.type = 'button';
  title.addEventListener('click', () => listen(pl));
  const by = element('div', 'pl-by');
  by.append(avatar({ nickname: pl.addedByName || who?.nickname || '?', avatarUrl: who?.avatarUrl }, 'cover person mini'),
    element('span', '', `${pl.addedByName || who?.nickname || 'alguém'} · ${pl.count} ${pl.count === 1 ? 'faixa' : 'faixas'}`));

  const actions = element('div', 'pl-actions');
  const play = element('button', 'btn btn-sm', '▶ Ouvir agora');
  play.type = 'button';
  play.addEventListener('click', () => listen(pl));
  const save = element('button', 'btn btn-sm btn-ghost', 'Salvar');
  save.type = 'button';
  save.addEventListener('click', () => savePlaylist(pl));
  actions.append(play, save, mine
    ? actionButton('🗑', 'Remover da comunidade', () => removeFromCommunity(pl))
    : actionButton('⚑', 'Denunciar', () => report(pl, `pl-${pl.docId}`)));

  body.append(title, by, actions);
  card.append(cover, body);
  return card;
}

async function loadTracks(pl) {
  const tracks = await api.fetchPlaylistTracks(pl.docId);
  if (!tracks.length) throw Object.assign(new Error('vazia'), { code: 'empty' });
  return tracks;
}

const loadFailure = error => (error?.code === 'empty'
  ? 'Esta playlist não tem faixas válidas.' : 'Não foi possível carregar a playlist. Verifique a internet.');

async function listen(pl) {
  toast('Carregando playlist…');
  try {
    playFrom(await loadTracks(pl), 0);
  } catch (error) {
    console.warn(error);
    toast(loadFailure(error));
  }
}

async function savePlaylist(pl) {
  try {
    const tracks = await loadTracks(pl);
    toast(importPlaylist(pl.name, tracks)
      ? `Playlist “${pl.name}” salva nas suas playlists.` : 'Não foi possível salvar.');
  } catch (error) {
    console.warn(error);
    toast(loadFailure(error));
  }
}

/** Publica uma playlist do usuário (botão em Playlists e opção em "+ Compartilhar"). */
export async function publishPlaylist(playlist) {
  if (!self || !playlist) return;
  const { name, tracks, skipped, trimmed } = communityPlaylist(playlist);
  if (!tracks.length) {
    toast('Nenhuma faixa desta playlist vem das fontes livres do Exôdus. Arquivos do aparelho não podem ser publicados.');
    return;
  }
  const notes = [
    skipped ? `${skipped} faixa(s) do seu aparelho ou de outra origem ficam de fora (não existem para outras pessoas).` : '',
    trimmed ? `${trimmed} faixa(s) passam do limite de 50 e ficam de fora.` : '',
    directCount(tracks) ? `${directCount(tracks)} faixa(s) são links diretos. ${DIRECT_WARNING}` : ''
  ].filter(Boolean).join('\n');
  if (!confirm(`Publicar “${name}” na aba Pública com ${tracks.length} faixa(s)?${notes ? `\n\n${notes}` : ''}`)) return;
  try {
    await api.sharePlaylist(playlist, self);
    toast(skipped ? `Playlist publicada. ${skipped} faixa(s) locais ficaram de fora.` : 'Playlist publicada na aba Pública!');
  } catch (error) {
    console.warn(error);
    toast(error?.code === 'permission-denied'
      ? 'Você já publicou uma playlist com esse nome (ou o Firestore recusou). Remova a antiga ou renomeie.'
      : 'Não foi possível publicar a playlist.');
  }
}

// ---------- Músicas e rádios ----------

function visibleTracks() {
  const wanted = items.filter(item => (kind === 'radio' ? item.track.live : kind === 'music' ? !item.track.live : true));
  return filterCommunity(wanted, filter);
}

const render = coalesce(renderNow);

function renderNow() {
  const showPlaylists = kind === 'all' || kind === 'playlist';
  const showTracks = kind !== 'playlist';

  const pls = filterPlaylists(playlists, filter);
  $('community-playlists-section').hidden = !showPlaylists || pls.length === 0;
  $('community-playlists').replaceChildren(...pls.map(playlistCard));

  const visible = showTracks ? visibleTracks() : [];
  const tracks = visible.map(item => item.track);
  $('community-tracks-section').hidden = !showTracks || visible.length === 0;
  $('community-tracks-title').textContent = kind === 'radio' ? 'Rádios' : kind === 'music' ? 'Músicas' : 'Músicas e rádios';
  $('community-list').replaceChildren(...visible.map((item, index) => {
    const mine = item.addedBy === self?.uid;
    const row = trackRow({ ...item.track, channel: `${item.track.channel}${isDirect(item.track) ? ' · link direto' : ''} · por ${item.addedByName || 'alguém'}` }, {
      onPlay: () => playFrom(tracks, index),
      action: addButton(item.track)
    });
    row.append(mine
      ? actionButton('🗑', 'Remover da comunidade', () => removeFromCommunity(item))
      : actionButton('⚑', 'Denunciar', () => report(item, item.docId)));
    return row;
  }));
  markPlaying(currentTrack()?.id);

  const shown = (showPlaylists ? pls.length : 0) + visible.length;
  const ready = loaded.tracks && loaded.playlists;
  const total = (showPlaylists ? playlists.length : 0) + (showTracks ? items.length : 0);
  $('community-status').textContent = !ready && !shown ? 'Carregando…'
    : (!shown ? (total ? 'Nada encontrado com esse filtro.' : 'Ainda não há nada nesta seção. Seja o primeiro a compartilhar!') : '');
}

async function removeFromCommunity(item) {
  if (!confirm('Remover da comunidade?')) return;
  try {
    await (item.count !== undefined ? api.removePlaylist(item.docId) : api.removeShared(item.docId));
    toast('Removida da comunidade.');
  } catch (error) {
    console.warn(error);
    toast('Não foi possível remover.');
  }
}

async function report(item, reportKey) {
  if (!confirm('Denunciar? Será analisado pela administração.')) return;
  try {
    await api.reportShared(reportKey, self.uid);
    toast('Denúncia enviada. Obrigado!');
  } catch (error) {
    console.warn(error);
    toast(error?.code === 'permission-denied' ? 'Você já denunciou isto.' : 'Não foi possível denunciar.');
  }
}

async function share(track) {
  $('share-sheet').hidden = true;
  if (isDirect(track) && !confirm(`Compartilhar este link direto?\n\n${DIRECT_WARNING}`)) return;
  try {
    await api.shareTrack(track, self);
    toast('Compartilhada com a comunidade!');
  } catch (error) {
    console.warn(error);
    if (error?.code === 'invalid') toast('Só músicas e rádios das fontes livres do Exôdus podem ser compartilhadas.');
    else if (error?.code === 'permission-denied') toast('Você já compartilhou esta música (ou o Firestore recusou).');
    else toast('Não foi possível compartilhar.');
  }
}

function openShare() {
  const rows = [];
  const seen = new Set();
  for (const playlist of listPlaylists()) {
    const { tracks, skipped } = communityPlaylist(playlist);
    if (!tracks.length) continue;
    rows.push(itemRow({
      visual: element('span', 'cover', '≡'), title: `Playlist: ${playlist.name}`,
      subtitle: `${tracks.length} faixas${skipped ? ` · ${skipped} local(is) de fora` : ''}`,
      onClick: () => { $('share-sheet').hidden = true; publishPlaylist(playlist); }
    }));
  }
  const add = (track, title, subtitle) => {
    const ok = communityTrack(track);
    if (!ok || seen.has(ok.id)) return;
    seen.add(ok.id);
    rows.push(itemRow({ visual: element('span', 'cover', '♪'), title, subtitle, onClick: () => share(ok) }));
  };
  const now = currentTrack();
  if (now) add(now, 'Tocando agora', now.title);
  for (const playlist of listPlaylists()) {
    for (const track of playlist.tracks) add(track, track.title, `${track.channel} · ${playlist.name}`);
  }
  if (!rows.length) {
    toast('Toque ou salve uma música da internet (Audius, Archive, Jamendo…) para poder compartilhar.');
    return;
  }
  $('share-title').textContent = 'Compartilhar com a comunidade';
  $('share-list').replaceChildren(...rows);
  $('share-sheet').hidden = false;
}

/** Entrar (profile) ou sair (null): liga e desliga as listas ao vivo. */
export function setCommunityUser(profile) {
  stopTracks?.();
  stopPlaylists?.();
  stopTracks = null;
  stopPlaylists = null;
  items = [];
  playlists = [];
  loaded = { tracks: false, playlists: false };
  creators.clear();
  self = profile;
  filter = '';
  $('community-filter').value = '';
  render();
  if (!self) return;
  stopTracks = api.watchCommunity(list => { items = list; loaded.tracks = true; render(); });
  stopPlaylists = api.watchPlaylists(list => { playlists = list; loaded.playlists = true; render(); });
}

export function initCommunity() {
  $('community-filter').addEventListener('input', () => { filter = $('community-filter').value; render(); });
  $('community-share').addEventListener('click', () => (self ? openShare() : null));
  $('btn-publish').addEventListener('click', () => publishPlaylist(openPlaylist()));
  for (const button of document.querySelectorAll('#community-kinds .segment')) {
    button.addEventListener('click', () => {
      kind = button.dataset.kind;
      for (const other of document.querySelectorAll('#community-kinds .segment')) {
        other.classList.toggle('selected', other === button);
      }
      render();
    });
  }
}
