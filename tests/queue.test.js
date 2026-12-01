import test from 'node:test';
import assert from 'node:assert/strict';
import { audioRun, restorePlayer, snapshotPlayer } from '../src/domain/queue.js';
import { DEMO_TRACKS } from '../src/domain/tracks.js';

const video = { id: 'yt-1', videoId: '1', title: 'V', channel: 'C', thumbnail: '', kind: 'youtube' };

test('fila nativa para nos vídeos', () => {
  const queue = [DEMO_TRACKS[0], video, DEMO_TRACKS[1], DEMO_TRACKS[2], video];
  assert.deepEqual(audioRun(queue, 3), { tracks: [DEMO_TRACKS[1], DEMO_TRACKS[2]], index: 1 });
  assert.equal(audioRun(queue, 0).tracks.length, 1);
});

test('guarda e restaura o player', () => {
  const queue = Array.from({ length: 150 }, (_, i) => ({ ...video, id: `yt-${i}` }));
  const saved = snapshotPlayer(queue, 140, 61.7);
  assert.equal(saved.queue.length, 100);
  const restored = restorePlayer(saved);
  assert.equal(restored.queue[restored.index].id, 'yt-140');
  assert.equal(restored.position, 61);
  assert.equal(restorePlayer(null), null);
  assert.equal(restorePlayer({ queue: [{}], index: 0 }), null);
});
