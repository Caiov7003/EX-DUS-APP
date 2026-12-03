import test from 'node:test';
import assert from 'node:assert/strict';
import { fromAudiusItems } from '../src/domain/tracks.js';
import { mergeTracks, titleFromFile, toLocalTrack } from '../src/domain/local.js';
import { addToPlaylist, cleanLocal } from '../src/domain/library.js';
import { audioRun } from '../src/domain/queue.js';
import { createAudiusSearch } from '../src/services/audius.js';

test('faixas do Audius viram áudio e as não tocáveis são descartadas', () => {
  const tracks = fromAudiusItems([
    { id: 'a1', title: 'Um', user: { name: 'Ana' }, artwork: { '480x480': 'https://img/1.jpg' } },
    { id: 'a2', title: 'Bloqueada', is_streamable: false },
    { title: 'sem id' }
  ], id => `https://x/${id}`);
  assert.deepEqual(tracks, [{
    id: 'au-a1', title: 'Um', channel: 'Ana', thumbnail: 'https://img/1.jpg',
    kind: 'audio', url: 'https://x/a1'
  }]);
});

test('busca do Audius não lança erro quando a rede falha', async () => {
  const search = createAudiusSearch({ fetchFn: async () => { throw new Error('offline'); } });
  const result = await search('x');
  assert.equal(result.tracks.length, 0);
  assert.match(result.notice, /Audius/);
});

test('arquivos locais: nome, artista desconhecido e sem repetição', () => {
  assert.equal(titleFromFile('minha_musica.mp3'), 'minha musica');
  const a = toLocalTrack({ url: 'content://m/1', title: 'A', artist: '<unknown>' });
  assert.equal(a.channel, 'Artista desconhecido');
  assert.equal(mergeTracks([a], [a]).length, 1);
});

test('content:// é guardado; blob: não entra em armazenamento nem playlist', () => {
  const saved = toLocalTrack({ url: 'content://m/1', name: 'a.mp3' });
  const temporary = toLocalTrack({ url: 'blob:https://x/1', name: 'b.mp3' });
  assert.deepEqual(cleanLocal([saved, temporary]), [saved]);
  const lists = [{ id: 'p', name: 'P', tracks: [] }];
  assert.deepEqual(addToPlaylist(lists, 'p', temporary), lists);
});

test('fila grande vai ao player em blocos que contêm a faixa escolhida', () => {
  const queue = Array.from({ length: 600 }, (_, i) => ({ id: String(i), kind: 'audio' }));
  const run = audioRun(queue, 300);
  assert.equal(run.tracks.length, 200);
  assert.equal(run.tracks[run.index].id, '300');
});

import { fromArchiveFiles } from '../src/domain/tracks.js';
import { createArchiveSearch } from '../src/services/archive.js';
import { createAudioSearch, interleave } from '../src/services/audio-search.js';

const item = { identifier: 'hinos-1', title: 'Hinos', creator: ['Coral'] };
const files = [
  { name: 'a.flac', format: 'Flac' },
  { name: 'a.mp3', format: 'VBR MP3' },
  { name: 'a_64kb.mp3', format: '64Kbps MP3' },
  { name: 'sub dir/b faixa.mp3', format: 'MP3', title: 'Segunda' },
  { name: 'c_sample.mp3', format: 'MP3' },
  { name: 'capa.jpg', format: 'JPEG' }
];

test('Archive: um arquivo por faixa, no melhor formato, com endereço e capa', () => {
  const tracks = fromArchiveFiles(item, files);
  assert.deepEqual(tracks.map(t => t.title), ['a', 'Segunda']);
  assert.equal(tracks[0].url, 'https://archive.org/download/hinos-1/a.mp3');
  assert.equal(tracks[1].url, 'https://archive.org/download/hinos-1/sub%20dir/b%20faixa.mp3');
  assert.equal(tracks[0].channel, 'Coral');
  assert.equal(tracks[0].thumbnail, 'https://archive.org/services/img/hinos-1');
  assert.ok(tracks.every(t => t.kind === 'audio' && toTrackOk(t)));
  assert.deepEqual(fromArchiveFiles(item, undefined), []);
});
const toTrackOk = t => addToPlaylist([{ id: 'p', name: 'P', tracks: [] }], 'p', t)[0].tracks.length === 1;

test('Archive: busca monta as chamadas, ignora item que falha e nunca lança', async () => {
  const urls = [];
  const fetchFn = async url => {
    urls.push(String(url));
    if (url.includes('advancedsearch')) return { ok: true, json: async () => ({ response: { docs: [item, { identifier: 'quebrado' }] } }) };
    if (url.includes('quebrado')) throw new Error('rede');
    return { ok: true, json: async () => ({ files }) };
  };
  const result = await createArchiveSearch({ fetchFn })('rock "forte" (ao vivo)');
  assert.equal(result.tracks.length, 2);
  assert.match(decodeURIComponent(urls[0].replace(/\+/g, ' ')), /q=\(rock forte ao vivo\) AND mediatype:audio/);
  const off = await createArchiveSearch({ fetchFn: async () => { throw new Error('offline'); } })('x');
  assert.deepEqual([off.tracks.length, /Archive/.test(off.notice)], [0, true]);
});

test('Áudio unificado: intercala fontes e o Audius segue se o Archive falhar', async () => {
  assert.deepEqual(interleave([[1, 2, 3], ['a']]), [1, 'a', 2, 3]);
  const ok = (source, ids) => async () => ({ source, tracks: ids.map(id => ({ id })), notice: null });
  const down = source => async () => ({ source, tracks: [], notice: `${source} fora` });

  const both = await createAudioSearch([ok('archive', ['x', 'y']), ok('audius', ['z'])])('t');
  assert.deepEqual([both.tracks.map(t => t.id), both.sources, both.notice], [['x', 'z', 'y'], ['archive', 'audius'], null]);
  const reserve = await createAudioSearch([down('archive'), ok('audius', ['z'])])('t');
  assert.deepEqual([reserve.tracks.length, reserve.sources, reserve.notice], [1, ['audius'], null]);
  const none = await createAudioSearch([down('archive'), down('audius')])('t');
  assert.deepEqual([none.tracks.length, none.notice], [0, 'archive fora']);
});

import { groupTracks } from '../src/domain/local.js';

test('arquivos sem etiqueta: "Artista - Música" e pasta como álbum', () => {
  const a = toLocalTrack({ url: 'exodus-file://local/a', name: 'Legião Urbana - Tempo Perdido.mp3', album: 'Dois' });
  assert.deepEqual([a.title, a.channel, a.album], ['Tempo Perdido', 'Legião Urbana', 'Dois']);
  const b = toLocalTrack({ url: 'content://m/2', title: 'Faixa', artist: '<unknown>', album: '<unknown>' });
  assert.deepEqual([b.channel, b.album], ['Artista desconhecido', undefined]);
});

test('agrupa por artista e por álbum em ordem alfabética', () => {
  const list = [
    toLocalTrack({ url: 'u1', title: 'x', artist: 'Zeca', album: 'B' }),
    toLocalTrack({ url: 'u2', title: 'y', artist: 'Ana', album: 'B' }),
    toLocalTrack({ url: 'u3', title: 'z', artist: 'Zeca' })
  ];
  assert.deepEqual(groupTracks(list, 'artists').map(g => [g.name, g.tracks.length]), [['Ana', 1], ['Zeca', 2]]);
  assert.deepEqual(groupTracks(list, 'albums').map(g => [g.name, g.tracks.length]), [['B', 2], ['Sem álbum', 1]]);
});

test('o álbum é mantido ao guardar a faixa', () => {
  const saved = addToPlaylist([{ id: 'p', name: 'P', tracks: [] }], 'p', toLocalTrack({ url: 'content://m/1', title: 'A', album: 'Disco' }));
  assert.equal(saved[0].tracks[0].album, 'Disco');
});
