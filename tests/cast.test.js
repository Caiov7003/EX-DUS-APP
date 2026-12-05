import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCastState, parseCastState } from '../src/domain/cast.js';

const song = { id: 'au-1', title: 'Canção', channel: 'Ana', thumbnail: 'https://i.test/c.jpg', url: 'https://x/s' };
const radio = { id: 'rb-1', title: 'Litoral FM', channel: 'Rádio · Ceará', thumbnail: '', url: 'http://r/1', live: true };

test('sem faixa o bloco da TV fica em espera', () => {
  const s = buildCastState(null);
  assert.equal(s.kind, 'idle');
  assert.equal(s.playing, false);
});

test('música, rádio ao vivo e playlist são distinguidas', () => {
  assert.equal(buildCastState(song, { index: 0, length: 1 }, true).kind, 'music');
  const pl = buildCastState(song, { index: 1, length: 5 }, true, { time: 12.9, duration: 200 });
  assert.equal(pl.kind, 'playlist');
  assert.equal(pl.label, 'Playlist · faixa 2 de 5');
  assert.equal(pl.time, 12);
  const live = buildCastState(radio, { index: 0, length: 3 }, true, { time: 50, duration: 100 });
  assert.equal(live.kind, 'radio');
  assert.equal(live.duration, 0);
  assert.equal(live.subtitle, 'Rádio · Ceará');
});

test('capa só https; textos são cortados', () => {
  assert.equal(buildCastState({ ...song, thumbnail: 'http://x/c.jpg' }).cover, '');
  assert.equal(buildCastState({ ...song, title: 'a'.repeat(500) }).title.length, 200);
});

test('parseCastState rejeita lixo e saneia o que chega', () => {
  assert.equal(parseCastState(null), null);
  assert.equal(parseCastState({ kind: 'hack' }), null);
  const ok = parseCastState({ kind: 'music', title: 'T', cover: 'javascript:alert(1)', playing: 'sim', time: -5 });
  assert.equal(ok.cover, '');
  assert.equal(ok.playing, false);
  assert.equal(ok.time, 0);
});

test('nome oficial é Exôdus nos textos da interface', () => {
  for (const file of ['../www/index.html', '../src/ui/community.js', '../src/ui/friends.js']) {
    assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /Êxodus/);
  }
  assert.match(readFileSync(new URL('../www/index.html', import.meta.url), 'utf8'), /pessoas do Exôdus compartilharam/);
});

test('abertura anima só transform e opacity e o splash tem raios', () => {
  const css = readFileSync(new URL('../www/theme.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');
  assert.match(html, /splash-rays/);
  for (const name of ['logo-spin', 'rays-spin', 'glow-pulse', 'rays-in']) {
    const body = css.match(new RegExp(`@keyframes ${name}[^\\n]*`))[0];
    assert.doesNotMatch(body, /box-shadow|filter|width|height/, name);
  }
});
