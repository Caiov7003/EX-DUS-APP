// Aba "Amigos": busca, pedidos, lista com presença e chat 1 para 1 com cards de música.
import { $, toast } from './screens.js';
import { coalesce, element, itemRow, markPlaying, trackRow } from './rows.js';
import { addButton, importPlaylist, listPlaylists } from './library.js';
import { currentTrack, onPlayer, playFrom } from './player.js';
import * as api from '../services/social.js';
import {
  HEARTBEAT_MS, buildMessage, formatFriendId, isOnline, listeningText, otherUid, presenceLabel, relation,
  safeAvatar, shareablePlaylist, shareableTrack
} from '../domain/social.js';
import { read, write } from '../services/storage.js';

let self = null;              // perfil de quem está logado
let friendships = [];
const profiles = new Map();   // uid -> perfil público
const profileWatchers = new Map();
let stopFriendships = null;
let heartbeat = null;
let chat = null;              // { id, other, stop }
let results = [];
let searched = false;

const showListening = () => read('social.mostrarOuvindo') !== false;

function publish(online = true) {
  if (!self) return Promise.resolve();
  const listening = listeningText(currentTrack(), { show: showListening() });
  return api.publishProfile(self, { online, listening }).catch(error => console.warn(error));
}

/** Foto redonda do usuário; sem foto (ou foto quebrada) mostra a inicial do apelido. */
export function avatar(profile, className = 'cover person') {
  const initial = [...(profile?.nickname ?? '?')][0].toUpperCase();
  const url = safeAvatar(profile?.avatarUrl);
  if (!url) return element('span', `${className} initial`, initial);
  const image = element('img', className);
  image.alt = '';
  image.referrerPolicy = 'no-referrer';
  image.addEventListener('error', () => image.replaceWith(element('span', `${className} initial`, initial)));
  image.src = url;
  return image;
}

/** Copia para a área de transferência (com plano B para WebViews sem a API moderna). */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = element('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;opacity:0';
    document.body.append(field);
    field.select();
    const ok = document.execCommand?.('copy') ?? false;
    field.remove();
    return ok;
  }
}

function showFriendId() {
  const code = self?.amigoId ? formatFriendId(self.amigoId) : '';
  for (const id of ['friend-id-value', 'profile-friend-id']) $(id).textContent = code || 'indisponível';
  for (const id of ['friend-id-copy', 'profile-friend-copy']) $(id).disabled = !code;
}

async function copyFriendId() {
  if (!self?.amigoId) return;
  toast(await copyText(formatFriendId(self.amigoId)) ? 'ID copiado!' : `Seu ID: ${formatFriendId(self.amigoId)}`);
}

const profileOf = uid => profiles.get(uid) ?? { uid, nickname: 'Usuário do Êxodus' };

function presenceRow(profile, subtitle, onClick) {
  const row = itemRow({ visual: avatar(profile), title: profile.nickname, subtitle, onClick });
  return row;
}

function pair(row, ...buttons) {
  const box = element('span', 'row-actions');
  box.append(...buttons);
  row.classList.add('with-actions');
  row.append(box);
  return row;
}

const small = (label, onClick, outline = false) => {
  const button = element('button', `btn btn-sm${outline ? ' btn-ghost' : ''}`, label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
};

async function guarded(action, failure) {
  try {
    await action();
  } catch (error) {
    console.warn(error);
    toast(error?.code === 'permission-denied'
      ? 'O Firestore recusou. Publique o arquivo firestore.rules (veja o README).' : failure);
  }
}

const renderFriends = coalesce(renderFriendsNow);

function renderFriendsNow() {
  if (!self) return;
  const incoming = friendships.filter(f => relation(f, self.uid) === 'incoming');
  const outgoing = friendships.filter(f => relation(f, self.uid) === 'outgoing');
  const friends = friendships.filter(f => relation(f, self.uid) === 'friend');
  const now = Date.now();

  $('friends-badge').hidden = incoming.length === 0;
  $('friends-badge').textContent = String(incoming.length);

  $('friend-incoming-section').hidden = incoming.length === 0;
  $('friend-incoming').replaceChildren(...incoming.map(f => {
    const who = profileOf(otherUid(f, self.uid));
    return pair(presenceRow(who, 'quer ser seu amigo', () => {}),
      small('Aceitar', () => guarded(() => api.acceptRequest(f.id), 'Não foi possível aceitar.')),
      small('Recusar', () => guarded(() => api.removeFriendship(f.id), 'Não foi possível recusar.'), true));
  }));

  $('friend-outgoing-section').hidden = outgoing.length === 0;
  $('friend-outgoing').replaceChildren(...outgoing.map(f =>
    pair(presenceRow(profileOf(otherUid(f, self.uid)), 'aguardando resposta', () => {}),
      small('Cancelar', () => guarded(() => api.removeFriendship(f.id), 'Não foi possível cancelar.'), true))));

  $('friend-empty').hidden = friends.length > 0;
  $('friend-list').replaceChildren(...friends.map(f => {
    const who = profileOf(otherUid(f, self.uid));
    const row = presenceRow(who, presenceLabel(who, now), () => openChat(f));
    row.querySelector('.info span').prepend(element('i', `dot${isOnline(who, now) ? ' on' : ''}`));
    return row;
  }));

  renderResults();
  if (chat) renderChatHeader();
}

function renderResults() {
  const rows = results.map(profile => {
    const existing = friendships.find(f => otherUid(f, self.uid) === profile.uid);
    const state = existing ? relation(existing, self.uid) : null;
    const label = { friend: 'Já é seu amigo', outgoing: 'Pedido enviado', incoming: 'Quer ser seu amigo' }[state];
    const row = presenceRow(profile, label ?? presenceLabel(profile), () => {});
    return label ? row : pair(row, small('Adicionar', () => guarded(async () => {
      await api.sendRequest(self.uid, profile.uid);
      toast(`Pedido enviado a ${profile.nickname}`);
    }, 'Não foi possível enviar o pedido.')));
  });
  $('friend-results').replaceChildren(...rows);
  $('friend-status').textContent = searched && !results.length ? 'Ninguém encontrado.' : '';
}

function watchFriendProfiles() {
  const wanted = new Set(friendships.map(f => otherUid(f, self.uid)));
  for (const [uid, stop] of profileWatchers) {
    if (!wanted.has(uid)) { stop(); profileWatchers.delete(uid); profiles.delete(uid); }
  }
  for (const uid of wanted) {
    if (profileWatchers.has(uid)) continue;
    profileWatchers.set(uid, api.watchProfile(uid, profile => {
      if (profile) profiles.set(uid, profile);
      renderFriends();
    }));
  }
}

// ---------- Chat ----------

function renderChatHeader() {
  const who = profileOf(chat.other);
  $('chat-avatar').replaceChildren(avatar(who));
  $('chat-name').textContent = who.nickname;
  $('chat-name').title = who.nickname;
  $('chat-presence').textContent = presenceLabel(who);
}

function shareCard(message) {
  if (message.kind === 'musica') {
    const { track } = message;
    const list = element('ul', 'list');
    list.append(trackRow(track, { onPlay: () => playFrom([track], 0), action: addButton(track) }));
    return list;
  }
  const { playlist } = message;
  const card = element('div', 'share-card');
  const preview = playlist.tracks.slice(0, 3).map(t => t.title).join(' · ');
  card.append(
    element('span', 'share-title', `♪ ${playlist.name}`),
    element('span', 'share-sub', `${playlist.tracks.length} músicas — ${preview}`),
    (() => {
      const actions = element('div', 'share-actions');
      actions.append(
        small('▶ Tocar', () => playFrom(playlist.tracks, 0)),
        small('Salvar nas minhas playlists', () => {
          toast(importPlaylist(playlist.name, playlist.tracks)
            ? `Playlist “${playlist.name}” salva.` : 'Não foi possível salvar.');
        }, true));
      return actions;
    })());
  return card;
}

function renderMessages(messages) {
  $('chat-messages').replaceChildren(...messages.map(message => {
    const item = element('li', `msg${message.from === self.uid ? ' mine' : ''}`);
    if (message.kind === 'texto') item.textContent = message.text;
    else item.append(shareCard(message));
    return item;
  }));
  markPlaying(currentTrack()?.id);
  window.scrollTo(0, document.body.scrollHeight);
}

function openChat(friendship) {
  closeChat();
  const other = otherUid(friendship, self.uid);
  chat = { id: friendship.id, other, stop: null };
  chat.stop = api.watchMessages(friendship.id, renderMessages);
  $('friends-main').hidden = true;
  $('chat-view').hidden = false;
  $('chat-messages').replaceChildren();
  renderChatHeader();
  window.scrollTo(0, 0);
}

function closeChat() {
  chat?.stop?.();
  chat = null;
  $('chat-view').hidden = true;
  $('friends-main').hidden = false;
}

function send(body) {
  if (!chat || !body) return Promise.resolve();
  return guarded(() => api.sendMessage(chat.id, self.uid, body), 'Não foi possível enviar.');
}

function openShare() {
  const rows = [];
  const track = shareableTrack(currentTrack());
  if (track) {
    rows.push(itemRow({
      visual: element('span', 'cover', '♪'), title: 'Música tocando agora', subtitle: track.title,
      onClick: () => { send(buildMessage('musica', track)); $('share-sheet').hidden = true; }
    }));
  }
  for (const playlist of listPlaylists()) {
    const shared = shareablePlaylist(playlist);
    if (!shared) continue;
    rows.push(itemRow({
      visual: element('span', 'cover', '≡'), title: `Playlist: ${playlist.name}`,
      subtitle: `${shared.tracks.length} músicas`,
      onClick: () => { send(buildMessage('playlist', shared)); $('share-sheet').hidden = true; }
    }));
  }
  if (!rows.length) {
    toast('Toque uma música da internet ou crie uma playlist para enviar.');
    return;
  }
  $('share-title').textContent = 'Enviar ao amigo';
  $('share-list').replaceChildren(...rows);
  $('share-sheet').hidden = false;
}

// ---------- Ciclo de vida ----------

function teardown() {
  closeChat();
  stopFriendships?.();
  stopFriendships = null;
  for (const stop of profileWatchers.values()) stop();
  profileWatchers.clear();
  profiles.clear();
  clearInterval(heartbeat);
  friendships = [];
  results = [];
  searched = false;
}

/** Marca como offline antes de sair da conta (as regras exigem estar logado). */
export async function goOffline() {
  if (!self) return;
  clearInterval(heartbeat);
  await Promise.race([publish(false), new Promise(resolve => setTimeout(resolve, 3000))]);
}

/** Chamado ao entrar (profile) e ao sair (null). */
export function setSocialUser(profile) {
  teardown();
  self = profile ? { ...profile, amigoId: '' } : null;
  showFriendId();
  $('friend-results').replaceChildren();
  $('friend-search').value = '';
  $('friend-status').textContent = '';
  $('friends-badge').hidden = true;
  if (!self) return;
  $('friend-show-listening').checked = showListening();
  const mine = self;
  api.ensureFriendId(mine.uid).then(code => {
    if (self !== mine) return;
    self.amigoId = code;
    showFriendId();
    publish(true);
  }).catch(error => {
    console.warn(error);
    if (self === mine) toast('Não foi possível criar seu ID de amigo. Publique o firestore.rules atualizado.');
  });
  heartbeat = setInterval(() => publish(true), HEARTBEAT_MS);
  stopFriendships = api.watchFriendships(self.uid, list => {
    friendships = list;
    watchFriendProfiles();
    renderFriends();
    if (chat && !friendships.some(f => f.id === chat.id && f.status === 'accepted')) {
      closeChat();
      toast('Esta conversa não está mais disponível.');
    }
  });
  renderFriends();
}

/** Foto ou dados do perfil mudaram: republica o perfil público. */
export function refreshSelf(profile) {
  if (!self) return;
  self = { ...profile, amigoId: self.amigoId };
  publish(true);
}

export function initFriends() {
  $('friend-id-copy').addEventListener('click', copyFriendId);
  $('profile-friend-copy').addEventListener('click', copyFriendId);
  onPlayer('start', () => publish(true));
  onPlayer('track', () => markPlaying(currentTrack()?.id));

  $('friend-form').addEventListener('submit', async event => {
    event.preventDefault();
    const term = $('friend-search').value.trim();
    if (!self || [...term].length < 2) {
      $('friend-status').textContent = 'Digite pelo menos 2 caracteres.';
      return;
    }
    $('friend-search').blur();
    $('friend-status').textContent = 'Buscando…';
    try {
      results = await api.searchUsers(term, self.uid);
      searched = true;
      renderResults();
    } catch (error) {
      console.warn(error);
      $('friend-status').textContent = 'Não foi possível buscar. Verifique a internet.';
    }
  });
  $('friend-search').addEventListener('input', () => {
    if (!$('friend-search').value) { results = []; searched = false; renderResults(); }
  });
  $('friend-show-listening').addEventListener('change', () => {
    write('social.mostrarOuvindo', $('friend-show-listening').checked);
    publish(true);
  });

  $('chat-back').addEventListener('click', closeChat);
  $('chat-unfriend').addEventListener('click', () => {
    if (!chat || !confirm('Desfazer a amizade? A conversa deixa de aparecer para vocês dois.')) return;
    const { id } = chat;
    guarded(() => api.removeFriendship(id), 'Não foi possível desfazer.');
  });
  $('chat-form').addEventListener('submit', event => {
    event.preventDefault();
    const body = buildMessage('texto', $('chat-input').value);
    $('chat-input').value = '';
    send(body);
  });
  $('chat-attach').addEventListener('click', openShare);
  $('share-close').addEventListener('click', () => { $('share-sheet').hidden = true; });
}
