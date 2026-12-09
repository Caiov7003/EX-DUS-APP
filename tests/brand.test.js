import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');

test('nome oficial é Exôdus nos textos da interface', () => {
  for (const file of ['../www/index.html', '../src/ui/community.js', '../src/ui/friends.js']) {
    assert.doesNotMatch(read(file), /Êxodus/);
  }
  assert.match(read('../www/index.html'), /pessoas do Exôdus compartilharam/);
});

test('abertura anima só transform e opacity e o splash tem raios', () => {
  const css = read('../www/theme.css');
  assert.match(read('../www/index.html'), /splash-rays/);
  for (const name of ['logo-spin', 'rays-spin', 'glow-pulse', 'rays-in']) {
    const body = css.match(new RegExp(`@keyframes ${name}[^\\n]*`))[0];
    assert.doesNotMatch(body, /box-shadow|filter|width|height/, name);
  }
});

test('botão e modal de TV foram removidos do player', () => {
  const html = read('../www/index.html');
  assert.doesNotMatch(html, /btn-cast|cast-modal|tv-view/);
});
