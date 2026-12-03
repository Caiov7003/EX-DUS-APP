import test from 'node:test';
import assert from 'node:assert/strict';
import * as lib from '../src/domain/library.js';
import { activeLine, guessSong, parseLrc, sameSong, syncFits } from '../src/domain/lyrics.js';
import { cleanGenres } from '../src/domain/genres.js';

const track = n => ({ id: `t-${n}`, title: `T${n}`, channel: 'C', thumbnail: '', kind: 'audio', url: `https://x/${n}.mp3` });

test('histórico sem repetição e limitado', () => {
  let list = [];
  for (let i = 0; i < 25; i += 1) list = lib.addRecent(list, track(i));
  list = lib.addRecent(list, track(20));
  assert.equal(list.length, lib.MAX_RECENT);
  assert.equal(list[0].id, 't-20');
  assert.equal(list.filter(t => t.id === 't-20').length, 1);
  assert.deepEqual(lib.cleanRecent([null, { id: 'x' }, { ...track(1), kind: 'audio', url: 'javascript:1' }]), []);
});

test('playlists: criar, adicionar uma vez e remover', () => {
  let all = lib.createPlaylist([], '  Louvor ', 'p1');
  assert.equal(lib.createPlaylist(all, '   ', 'p2').length, 1);
  all = lib.addToPlaylist(lib.addToPlaylist(all, 'p1', track(1)), 'p1', track(1));
  assert.equal(all[0].name, 'Louvor');
  assert.equal(all[0].tracks.length, 1);
  assert.equal(lib.removeFromPlaylist(all, 'p1', 't-1')[0].tracks.length, 0);
});

test('letra: LRC, verso ativo, título e duração', () => {
  const lines = parseLrc('[ar:x]\n[00:10.50] dois\n[00:01.00] um\n[01:00.00][01:30.00] refrão');
  assert.deepEqual(lines.map(l => l.time), [1, 10.5, 60, 90]);
  assert.equal(activeLine(lines, 0), -1);
  assert.equal(activeLine(lines, 11), 1);
  assert.deepEqual(guessSong('Banda X - Canção Azul (Official Video) | 2020', 'Qualquer'), { artist: 'Banda X', song: 'Canção Azul' });
  assert.deepEqual(guessSong('Canção Azul', 'Banda X - Topic'), { artist: 'Banda X', song: 'Canção Azul' });
  assert.ok(sameSong('Cancao azul', 'Canção Azul'));
  assert.ok(!sameSong('Canção Azul', 'Outra'));
  assert.ok(syncFits({ synced: 'a', duration: 200 }, 202));
  assert.ok(!syncFits({ synced: 'a', duration: 200 }, 230));
});

test('estilos: só os conhecidos, no máximo 3', () => {
  assert.deepEqual(cleanGenres(['Rock', 'Rock', 'x', 'Pop', 'MPB', 'Gospel']), ['Rock', 'Pop', 'MPB']);
});
