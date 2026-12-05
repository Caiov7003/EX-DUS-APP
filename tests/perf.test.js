import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coalesce } from '../src/ui/rows.js';

const css = readFileSync(new URL('../www/theme.css', import.meta.url), 'utf8');

test('coalesce junta várias chamadas seguidas numa só', async () => {
  let runs = 0;
  const render = coalesce(() => { runs += 1; });
  render(); render(); render();
  assert.equal(runs, 0);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(runs, 1);
  render();
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(runs, 2);
});

test('tema leve: sem backdrop-filter nem fundo fixo repintando', () => {
  assert.doesNotMatch(css, /backdrop-filter/);
  assert.doesNotMatch(css, /background-attachment:\s*fixed/);
});

test('tema leve: keyframes só animam transform e opacity', () => {
  for (const [, name, body] of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
    if (name === 'eq') continue; // equalizador: barras minúsculas de 14x12 px
    assert.doesNotMatch(body, /box-shadow|filter|width|height/, name);
  }
});

test('listas longas usam content-visibility', () => {
  assert.match(css, /content-visibility:\s*auto/);
});
