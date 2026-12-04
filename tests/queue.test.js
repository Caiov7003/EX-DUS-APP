import test from 'node:test';
import assert from 'node:assert/strict';
import { audioRun, restorePlayer, snapshotPlayer } from '../src/domain/queue.js';
import { DEMO_TRACKS } from '../src/domain/tracks.js';

const song = { id: 't-1', title: 'V', channel: 'C', thumbnail: '', kind: 'audio', url: 'https://x/1.mp3' };

test('fila nativa leva a fila toda, em blocos quando é enorme', () => {
  const queue = [...DEMO_TRACKS];
  assert.deepEqual(audioRun(queue, 3), { tracks: queue, index: 3 });
});

test('guarda e restaura o player', () => {
  const queue = Array.from({ length: 150 }, (_, i) => ({ ...song, id: `t-${i}` }));
  const saved = snapshotPlayer(queue, 140, 61.7);
  assert.equal(saved.queue.length, 100);
  const restored = restorePlayer(saved);
  assert.equal(restored.queue[restored.index].id, 't-140');
  assert.equal(restored.position, 61);
  assert.equal(restorePlayer(null), null);
  assert.equal(restorePlayer({ queue: [{}], index: 0 }), null);
});
