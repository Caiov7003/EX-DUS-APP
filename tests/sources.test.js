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
  assert.equal(a.channel, 'Neste aparelho');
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
