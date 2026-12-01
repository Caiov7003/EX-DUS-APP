import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntities, formatTime, searchDemo } from '../src/domain/tracks.js';
import { createSearch } from '../src/services/search.js';

const reply = (status, body) => async () => ({
  ok: status < 300, status, json: async () => body
});
const item = {
  id: { videoId: 'abc' },
  snippet: { title: 'Rock &amp; Roll &#39;ao vivo&#39;', channelTitle: 'Canal', thumbnails: {} }
};

test('converte resultados do YouTube e guarda em cache', async () => {
  let calls = 0;
  const search = createSearch({
    apiKey: 'k',
    fetchFn: async url => {
      calls += 1;
      assert.equal(new URL(url).searchParams.get('q'), 'Rock');
      return reply(200, { items: [item, { id: {} }] })();
    }
  });
  const result = await search(' Rock ');
  await search('rock');
  assert.equal(calls, 1);
  assert.equal(result.source, 'youtube');
  assert.equal(result.tracks.length, 1);
  assert.equal(result.tracks[0].title, "Rock & Roll 'ao vivo'");
});

test('usa a demonstração sem chave, sem rede ou sem cota', async () => {
  const cases = [
    [{ apiKey: '' }, /não configurada/],
    [{ apiKey: 'k', fetchFn: async () => { throw new TypeError('offline'); } }, /Sem conexão/],
    [{ apiKey: 'k', fetchFn: reply(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }) }, /limite diário/],
    [{ apiKey: 'k', fetchFn: reply(400, { error: { message: 'API key not valid' } }) }, /recusada/],
    [{ apiKey: 'k', fetchFn: reply(500, null) }, /não respondeu/]
  ];
  for (const [options, expected] of cases) {
    const result = await createSearch(options)('mar');
    assert.equal(result.source, 'demo');
    assert.match(result.notice, expected);
    assert.equal(result.tracks[0].title, 'Mar Aberto');
  }
});

test('utilidades', () => {
  assert.equal(searchDemo('zzz').length, 6);
  assert.equal(decodeEntities('&#x41;&lt;&nada;'), 'A<&nada;');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3725), '1:02:05');
  assert.equal(formatTime(NaN), '0:00');
});
