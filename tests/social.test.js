import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import {
  buildMessage, buildPublicProfile, emailHash, isOnline, listeningText, pairId, parseMessage,
  presenceLabel, relation, shareablePlaylist, shareableTrack
} from '../src/domain/social.js';

const song = { id: 'au-1', title: 'Um', channel: 'Ana', thumbnail: 'https://i/1.jpg', kind: 'audio', url: 'https://s/1' };

test('id da dupla é igual para os dois lados', () => {
  assert.equal(pairId('b', 'a'), 'a_b');
  assert.equal(pairId('a', 'b'), 'a_b');
});

test('hash do e-mail ignora maiúsculas e não revela o e-mail', async () => {
  const a = await emailHash('Ana@Exemplo.com', webcrypto.subtle);
  assert.equal(a, await emailHash(' ana@exemplo.com ', webcrypto.subtle));
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(await emailHash('x@y.z', null), '');
});

test('perfil público não leva e-mail e zera "ouvindo" quando offline', () => {
  const profile = { uid: 'u', nickname: 'Ana_1', email: 'a@b.c', avatarUrl: '', generosMusicais: ['Rock'] };
  const on = buildPublicProfile(profile, { online: true, listening: 'Um — Ana', hash: 'h' });
  assert.equal(on.nicknameLower, 'ana_1');
  assert.equal(on.ouvindoAgora, 'Um — Ana');
  assert.equal('email' in on, false);
  assert.equal(buildPublicProfile(profile, { online: false, listening: 'x', hash: '' }).ouvindoAgora, '');
});

test('presença: online só com sinal recente; texto de rádio e privacidade', () => {
  const now = 1_000_000;
  assert.equal(isOnline({ online: true, lastSeenMs: now - 60_000 }, now), true);
  assert.equal(isOnline({ online: true, lastSeenMs: now - 600_000 }, now), false);
  assert.equal(presenceLabel({ online: true, lastSeenMs: now, ouvindoAgora: 'Um' }, now), 'Ouvindo: Um');
  assert.equal(presenceLabel({ online: false }, now), 'Offline');
  assert.equal(listeningText({ title: 'Rádio X', live: true }), '📻 Rádio X');
  assert.equal(listeningText(song, { show: false }), '');
});

test('relação do pedido vista por cada lado', () => {
  const f = { status: 'pending', from: 'a', to: 'b', users: ['a', 'b'] };
  assert.equal(relation(f, 'a'), 'outgoing');
  assert.equal(relation(f, 'b'), 'incoming');
  assert.equal(relation({ ...f, status: 'accepted' }, 'a'), 'friend');
});

test('só músicas da internet são enviadas; arquivos locais não', () => {
  assert.deepEqual(shareableTrack(song), song);
  assert.equal(shareableTrack({ ...song, url: 'content://m/1' }), null);
  assert.equal(shareableTrack({ ...song, thumbnail: 'javascript:alert(1)' }).thumbnail, '');
  const playlist = shareablePlaylist({ name: 'P', tracks: [song, { ...song, id: 'l', url: 'exodus-file://local/x' }] });
  assert.equal(playlist.tracks.length, 1);
  assert.equal(shareablePlaylist({ name: 'Vazia', tracks: [] }), null);
});

test('mensagens: texto vazio é descartado; cartões são validados ao receber', () => {
  assert.equal(buildMessage('texto', '   '), null);
  assert.equal(buildMessage('texto', ' oi ').texto, 'oi');
  assert.equal(buildMessage('musica', song).tipo, 'musica');
  assert.equal(parseMessage('1', { from: 'a', tipo: 'musica', track: { ...song, url: 'file:///etc/passwd' } }), null);
  assert.equal(parseMessage('2', { from: 'a', tipo: 'playlist', playlist: { name: 'P', tracks: [song] } }).kind, 'playlist');
  assert.equal(parseMessage('3', { from: 'a', tipo: 'texto', texto: 'oi', atMs: 5 }).text, 'oi');
  assert.equal(parseMessage('4', { tipo: 'outro' }), null);
});

test('firestore.rules cobre perfis, amizades e chat com checagem de login', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  for (const part of ['match /users/{uid}', 'match /publicProfiles/{uid}', 'match /friendships/{pairId}',
    'match /chats/{pairId}/messages/{messageId}', "get(path).data.status == 'accepted'",
    'request.auth.uid in resource.data.users', 'request.auth.uid == resource.data.to']) {
    assert.ok(rules.includes(part), part);
  }
  assert.equal((rules.match(/\{/g) ?? []).length, (rules.match(/\}/g) ?? []).length);
  assert.ok(!/allow [a-z, ]+: if true/.test(rules));
});
