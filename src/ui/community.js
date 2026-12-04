// Aba "Pública": biblioteca da comunidade (músicas e rádios compartilhadas por usuários).
import { $, toast } from './screens.js';
import { actionButton, element, itemRow, markPlaying, trackRow } from './rows.js';
import { addButton, listPlaylists } from './library.js';
import { currentTrack, playFrom } from './player.js';
import * as api from '../services/community.js';
import { communityTrack, filterCommunity } from '../domain/community.js';

let self = null;
let items = [];
let stop = null;
let filter = '';
let loaded = false;

function render() {
  const visible = filterCommunity(items, filter);
  const tracks = visible.map(item => item.track);
  $('community-list').replaceChildren(...visible.map((item, index) => {
    const mine = item.addedBy === self?.uid;
    const row = trackRow({ ...item.track, channel: `${item.track.channel} · por ${item.addedByName || 'alguém'}` }, {
      onPlay: () => playFrom(tracks, index),
      action: addButton(item.track)
    });
    row.append(mine
      ? actionButton('🗑', 'Remover da comunidade', () => remove(item))
      : actionButton('⚑', 'Denunciar', () => report(item)));
    return row;
  }));
  markPlaying(currentTrack()?.id);
  $('community-status').textContent = !loaded ? 'Carregando…'
    : (!items.length ? 'Ainda não há nada por aqui. Seja o primeiro a compartilhar!'
      : (!visible.length ? 'Nada encontrado com esse filtro.' : ''));
}

async function remove(item) {
  if (!confirm('Remover esta música da comunidade?')) return;
  try {
    await api.removeShared(item.docId);
    toast('Removida da comunidade.');
  } catch (error) {
    console.warn(error);
    toast('Não foi possível remover.');
  }
}

async function report(item) {
  if (!confirm('Denunciar esta faixa? Ela será analisada pela administração.')) return;
  try {
    await api.reportShared(item.docId, self.uid);
    toast('Denúncia enviada. Obrigado!');
  } catch (error) {
    console.warn(error);
    toast(error?.code === 'permission-denied' ? 'Você já denunciou esta faixa.' : 'Não foi possível denunciar.');
  }
}

async function share(track) {
  $('share-sheet').hidden = true;
  try {
    await api.shareTrack(track, self);
    toast('Compartilhada com a comunidade!');
  } catch (error) {
    console.warn(error);
    if (error?.code === 'invalid') toast('Só músicas e rádios das fontes livres do Êxodus podem ser compartilhadas.');
    else if (error?.code === 'permission-denied') toast('Esta música já foi compartilhada por você (ou o Firestore recusou).');
    else toast('Não foi possível compartilhar.');
  }
}

function openShare() {
  const rows = [];
  const seen = new Set();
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

/** Entrar (profile) ou sair (null): liga e desliga a lista ao vivo. */
export function setCommunityUser(profile) {
  stop?.();
  stop = null;
  items = [];
  loaded = false;
  self = profile;
  filter = '';
  $('community-filter').value = '';
  render();
  if (!self) return;
  stop = api.watchCommunity(list => { items = list; loaded = true; render(); });
}

export function initCommunity() {
  $('community-filter').addEventListener('input', () => { filter = $('community-filter').value; render(); });
  $('community-share').addEventListener('click', () => (self ? openShare() : null));
}
