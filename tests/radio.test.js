import test from 'node:test';
import assert from 'node:assert/strict';
import { fromCcMixterItems, fromHearThisItems, fromJamendoItems } from '../src/domain/tracks.js';
import { countryFromLocale, fromStations } from '../src/domain/radio.js';
import { toTrack } from '../src/domain/library.js';
import { createCcMixterSearch, createHearThisSearch, createJamendoSearch } from '../src/services/open-sources.js';
import { createRadioService, locate } from '../src/services/radio.js';
import { createAudioSearch } from '../src/services/audio-search.js';

const ok = body => async () => ({ ok: true, json: async () => body });

test('Jamendo: faixas com stream viram áudio; sem stream são descartadas', () => {
  const tracks = fromJamendoItems([
    { id: '1', name: 'Um', artist_name: 'Ana', album_name: 'Disco', image: 'http://i/1.jpg', audio: 'https://a/1.mp3' },
    { id: '2', name: 'Sem áudio', audio: '' }
  ]);
  assert.deepEqual(tracks, [{
    id: 'jm-1', title: 'Um', channel: 'Ana', thumbnail: 'https://i/1.jpg', album: 'Disco',
    kind: 'audio', url: 'https://a/1.mp3'
  }]);
});

test('Jamendo sem chave fica desligado, sem erro nem rede', async () => {
  let called = false;
  const search = createJamendoSearch({ clientId: '', fetchFn: async () => { called = true; } });
  const result = await search('rock');
  assert.deepEqual(result, { source: 'jamendo', tracks: [], notice: null });
  assert.equal(called, false);
});

test('Jamendo com chave consulta a API e lê results', async () => {
  let url = '';
  const search = createJamendoSearch({
    clientId: 'K',
    fetchFn: async u => { url = u; return { ok: true, json: async () => ({ headers: { status: 'success' }, results: [{ id: '9', name: 'X', audio: 'https://a/x.mp3' }] }) }; }
  });
  const result = await search('rock');
  assert.match(url, /client_id=K/);
  assert.equal(result.tracks[0].id, 'jm-9');
});

test('HearThis e ccMixter: conversão e escolha do MP3', () => {
  assert.equal(fromHearThisItems([{ id: 1, title: 'T', user: { username: 'u' }, stream_url: 'http://s/1.mp3' }, { id: 2, title: 'Perfil' }])[0].url, 'https://s/1.mp3');
  const cc = fromCcMixterItems([
    { upload_id: 5, upload_name: 'Remix', user_name: 'dj', files: [{ download_url: 'http://x/a.zip' }, { download_url: 'http://x/a.mp3' }] },
    { upload_id: 6, upload_name: 'Só zip', files: [{ download_url: 'http://x/b.zip' }] }
  ]);
  assert.deepEqual(cc.map(t => [t.id, t.url, t.channel]), [['cc-5', 'https://x/a.mp3', 'dj']]);
});

test('fonte que falha não derruba a busca unificada', async () => {
  const bad = createHearThisSearch({ fetchFn: async () => { throw new Error('cors'); } });
  const good = createCcMixterSearch({ fetchFn: ok([{ upload_id: 1, upload_name: 'A', user_name: 'b', files: [{ download_url: 'https://x/a.mp3' }] }]) });
  const result = await createAudioSearch([bad, good])('x');
  assert.deepEqual(result.sources, ['ccmixter']);
  assert.equal(result.notice, null);
});

test('estações: sem HLS, sem quebradas, sem repetidas; viram faixas ao vivo', () => {
  const stations = fromStations([
    { stationuuid: 'a', name: ' Rádio A ', url_resolved: 'http://r/a', state: 'Ceará', country: 'Brasil', favicon: 'http://f/a.png' },
    { stationuuid: 'b', name: 'HLS', url_resolved: 'https://r/b.m3u8' },
    { stationuuid: 'c', name: 'Hls flag', url_resolved: 'https://r/c', hls: 1 },
    { stationuuid: 'd', name: 'Rádio A', url_resolved: 'https://r/d' },
    { stationuuid: 'e', name: 'Fora', url_resolved: 'https://r/e', lastcheckok: 0 }
  ]);
  assert.deepEqual(stations, [{
    id: 'rb-a', title: 'Rádio A', channel: 'Rádio · Ceará, Brasil', thumbnail: 'https://f/a.png',
    kind: 'audio', live: true, url: 'http://r/a'
  }]);
});

test('rádio http ao vivo é guardada; http comum não', () => {
  const live = { id: 'rb-a', title: 'A', kind: 'audio', live: true, url: 'http://r/a' };
  assert.equal(toTrack(live).live, true);
  assert.equal(toTrack({ ...live, live: false }), null);
});

test('país vem do idioma do aparelho', () => {
  assert.equal(countryFromLocale('pt-BR'), 'BR');
  assert.equal(countryFromLocale('en'), 'BR');
  assert.equal(countryFromLocale('en-US'), 'US');
});

test('Radio Browser: usa filtros, cai para o próximo servidor e não lança', async () => {
  const urls = [];
  const fetchFn = async url => {
    urls.push(url);
    if (url.startsWith('https://s1')) throw new Error('fora');
    return { ok: true, json: async () => [{ stationuuid: 'a', name: 'A', url_resolved: 'https://r/a' }] };
  };
  const radio = createRadioService({ fetchFn, servers: ['https://s1', 'https://s2'] });
  const { stations } = await radio.stations({ country: 'BR', state: 'Ceará', tag: 'reggae' });
  assert.equal(stations.length, 1);
  assert.match(urls[1], /countrycode=BR/);
  assert.match(urls[1], /state=Cear%C3%A1/);
  assert.match(urls[1], /tag=reggae/);
  const down = createRadioService({ fetchFn: async () => { throw new Error('x'); }, servers: ['https://s1'] });
  assert.deepEqual(await down.stations(), { stations: [], error: true });
});

test('localização converte coordenadas em país, estado e cidade', async () => {
  const geo = { getCurrentPosition: success => success({ coords: { latitude: -3.7, longitude: -38.5 } }) };
  const fetchFn = ok({ countryCode: 'BR', principalSubdivision: 'Ceará', city: 'Fortaleza' });
  assert.deepEqual(await locate({ geo, fetchFn }), { country: 'BR', state: 'Ceará', city: 'Fortaleza', precise: true });
  await assert.rejects(locate({ geo: null, fetchFn: async () => { throw new Error('rede'); } }));
});
