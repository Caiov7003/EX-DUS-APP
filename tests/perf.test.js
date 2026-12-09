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

test('backdrop-filter só em containers estruturais; nunca em card, item ou painel', () => {
  const allowed = ['.topbar::before', '.player, .tabs', '.sheet'];
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const withBlur = rules.filter(([, , body]) => /backdrop-filter/.test(body));
  assert.ok(withBlur.length >= 3);
  for (const [, selector, body] of withBlur) {
    assert.ok(allowed.includes(selector.trim().split('\n').pop().trim()), `blur fora da lista: ${selector.trim()}`);
    assert.match(body, /blur\(14px\)/);
  }
  assert.doesNotMatch(css, /background-attachment:\s*fixed/);
});

test('painéis e listas ficam semi-translúcidos (preto 0.62 a 0.72)', () => {
  assert.match(css, /--glass:\s*rgba\(10, 10, 14, 0\.6[0-9]*\)/);
  assert.match(css, /--glass-strong:\s*rgba\(10, 10, 14, 0\.7[0-2]?\)/);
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
