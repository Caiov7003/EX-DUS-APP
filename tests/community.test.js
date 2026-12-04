import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FRIEND_ID_ALPHABET, formatFriendId, generateFriendId, parseFriendId, safeAvatar, buildPublicProfile
} from '../src/domain/social.js';
import { buildCommunityDoc, communityTrack, filterCommunity, parseCommunityDoc, trackKey } from '../src/domain/community.js';
import { LocateError, createRadioService, locate } from '../src/services/radio.js';

const ok = body => async () => ({ ok: true, json: async () => body });
const audius = { id: 'au-9', title: 'Faixa', channel: 'Ana', thumbnail: 'https://i/1.jpg', kind: 'audio', url: 'https://api.audius.co/v1/tracks/9/stream' };

test('ID de amigo: 8 caracteres do alfabeto sem ambiguidade, formatado e lido de volta', () => {
  const code = generateFriendId();
  assert.match(code, new RegExp(`^[${FRIEND_ID_ALPHABET}]{8}$`));
  assert.ok(!/[01OIL]/.test(FRIEND_ID_ALPHABET));
  assert.equal(formatFriendId('ABCD2345'), 'ABCD-2345');
  assert.equal(parseFriendId('abcd-2345'), 'ABCD2345');
  assert.equal(parseFriendId(' abcd 2345 '), 'ABCD2345');
  assert.equal(parseFriendId('ABCD-234'), null);
  assert.equal(parseFriendId('ABCD-2340'), null); // 0 não existe no alfabeto
  assert.equal(parseFriendId('aninha'), null);
  assert.deepEqual(new Set(Array.from({ length: 200 }, () => generateFriendId())).size > 195, true);
});

test('perfil público leva o ID e só aceita foto https ou imagem embutida', () => {
  const profile = { uid: 'u', nickname: 'Ana', amigoId: 'ABCD2345', avatarUrl: 'javascript:alert(1)' };
  const data = buildPublicProfile(profile, { online: true, listening: '', hash: '' });
  assert.equal(data.amigoId, 'ABCD2345');
  assert.equal(data.avatarUrl, '');
  assert.equal(safeAvatar('https://x/y.jpg'), 'https://x/y.jpg');
  assert.equal(safeAvatar('http://x/y.jpg'), '');
  assert.match(safeAvatar('data:image/jpeg;base64,AAAA'), /^data:image\/jpeg/);
  assert.equal(safeAvatar('data:image/svg+xml;base64,AAAA'), '');
  assert.equal(safeAvatar(`data:image/jpeg;base64,${'A'.repeat(40000)}`), '');
});

test('comunidade: só fontes livres e links das próprias fontes', () => {
  assert.equal(communityTrack(audius).id, 'au-9');
  assert.equal(communityTrack({ ...audius, id: 'demo-1' }), null);
  assert.equal(communityTrack({ ...audius, id: 'local-1', url: 'content://x' }), null);
  assert.equal(communityTrack({ ...audius, url: 'https://sitequalquer.com/a.mp3' }), null);
  assert.equal(communityTrack({ ...audius, url: 'https://evil.com/?x=audius.co/' }), null);
  const radio = { id: 'rb-1', title: 'Rádio', channel: 'Rádio · BR', thumbnail: '', kind: 'audio', url: 'http://r.test/live', live: true };
  assert.equal(communityTrack(radio).live, true);
  assert.equal(communityTrack({ ...radio, id: 'xx-1' }), null);
});

test('documento da comunidade: id é uid_chave e a leitura revalida tudo', () => {
  const entry = buildCommunityDoc(audius, { uid: 'u1', nickname: 'Ana' });
  assert.equal(entry.id, `u1_${trackKey('au-9')}`);
  assert.equal(entry.data.addedBy, 'u1');
  assert.equal(trackKey('au-9'), trackKey('au-9'));
  assert.notEqual(trackKey('au-9'), trackKey('au-8'));
  assert.equal(buildCommunityDoc({ ...audius, url: 'https://x.com/a' }, { uid: 'u1', nickname: 'Ana' }), null);
  assert.equal(parseCommunityDoc('d', { ...entry.data, url: 'file:///etc/passwd' }), null);
  const parsed = parseCommunityDoc('d', { ...entry.data, atMs: 7 });
  assert.equal(parsed.track.title, 'Faixa');
  assert.equal(parsed.at, 7);
  assert.equal(filterCommunity([parsed], 'ana').length, 1);
  assert.equal(filterCommunity([parsed], 'zzz').length, 0);
});

test('localização: GPS com coordenadas; indisponível cai para IP; negada não contorna', async () => {
  const urls = [];
  const fetchFn = async url => { urls.push(url); return { ok: true, json: async () => ({ countryCode: 'BR', principalSubdivision: 'Ceará', city: 'Fortaleza' }) }; };
  const gps = { getCurrentPosition: success => success({ coords: { latitude: -3.7, longitude: -38.5 } }) };
  assert.deepEqual(await locate({ geo: gps, fetchFn }), { country: 'BR', state: 'Ceará', city: 'Fortaleza', precise: true });
  assert.match(urls[0], /latitude=-3\.7/);

  const broken = { getCurrentPosition: (_, fail) => fail({ code: 2 }) };
  const viaIp = await locate({ geo: broken, fetchFn });
  assert.equal(viaIp.precise, false);
  assert.ok(!/latitude/.test(urls[1]));

  const denied = { getCurrentPosition: (_, fail) => fail({ code: 1 }) };
  await assert.rejects(locate({ geo: denied, fetchFn }), error => error instanceof LocateError && error.code === 'denied');
  assert.equal(urls.length, 2); // nenhuma consulta de IP depois da negação
  assert.equal((await locate({ geo: denied, fetchFn, approximate: true })).precise, false);
  assert.equal((await locate({ geo: null, fetchFn })).country, 'BR');

  const offline = async () => { throw new Error('rede'); };
  await assert.rejects(locate({ geo: null, fetchFn: offline }), error => error.code === 'network');
});

test('Radio Browser: lista de estados do país', async () => {
  const radio = createRadioService({
    servers: ['https://s'],
    fetchFn: ok([{ name: 'Ceará', country: 'Brazil', stationcount: 4 }, { name: 'Outro', country: 'Chile', stationcount: 9 }, { name: 'Vazio', country: 'Brazil', stationcount: 0 }])
  });
  assert.deepEqual(await radio.states('Brazil'), ['Ceará']);
  assert.deepEqual(await radio.states(''), []);
});

test('firestore.rules: ID único, foto, comunidade e denúncias', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  for (const part of ['match /friendIds/{code}', 'allow update, delete: if false', 'match /publicTracks/{docId}',
    'match /reports/{reportId}', 'isValidAvatar', "friendIds/$(d.amigoId)).data.uid == uid",
    'resource.data.addedBy == request.auth.uid', 'audius\\\\.co']) {
    assert.ok(rules.includes(part), part);
  }
  assert.equal((rules.match(/\{/g) ?? []).length, (rules.match(/\}/g) ?? []).length);
});
