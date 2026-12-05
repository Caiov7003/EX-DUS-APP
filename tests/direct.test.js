import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIRECT_ERRORS, directId, isDirect, isPublicHost, parseDirectTrack } from '../src/domain/direct.js';
import { toTrack } from '../src/domain/library.js';
import { communityTrack, directCount } from '../src/domain/community.js';

const ok = (url, extra = {}) => parseDirectTrack({ url, title: 'Faixa', ...extra }, extra.opts);

test('aceita link de áudio https com artista padrão', () => {
  const r = ok('https://exemplo.com/a/musica.mp3');
  assert.equal(r.ok, true);
  assert.equal(r.track.kind, 'audio');
  assert.equal(r.track.channel, 'Link direto');
  assert.ok(isDirect(r.track));
});

test('usa o artista informado e remove espaços', () => {
  const r = parseDirectTrack({ url: ' https://exemplo.com/x.ogg ', title: '  Oi ', artist: ' Eu ' });
  assert.equal(r.track.title, 'Oi');
  assert.equal(r.track.channel, 'Eu');
});

test('rejeita entradas inválidas', () => {
  assert.equal(parseDirectTrack({ url: 'abc', title: 'x' }).ok, false);
  assert.equal(parseDirectTrack({ url: 'ftp://a.com/x.mp3', title: 'x' }).error, 'protocolo');
  assert.equal(parseDirectTrack({ url: 'https://u:p@a.com/x.mp3', title: 'x' }).error, 'credenciais');
  assert.equal(parseDirectTrack({ url: `https://a.com/${'a'.repeat(2100)}.mp3`, title: 'x' }).error, 'longa');
  assert.equal(parseDirectTrack({ url: 'https://a.com/x.mp3', title: '  ' }).error, 'titulo');
  assert.equal(parseDirectTrack({ url: 'https://a.com/pagina.html', title: 'x' }).error, 'extensao');
  for (const key of ['url', 'protocolo', 'credenciais', 'longa', 'titulo', 'extensao']) assert.ok(DIRECT_ERRORS[key]);
});

test('allowAnyExtension libera links sem extensão', () => {
  assert.equal(parseDirectTrack({ url: 'https://a.com/stream?id=1', title: 'x' }, { allowAnyExtension: true }).ok, true);
});

test('id é estável e muda com a URL', () => {
  assert.equal(directId('https://a.com/x.mp3'), directId('https://a.com/x.mp3'));
  assert.notEqual(directId('https://a.com/x.mp3'), directId('https://a.com/y.mp3'));
  assert.match(directId('https://a.com/x.mp3'), /^url-/);
});

test('isPublicHost bloqueia endereços locais e privados', () => {
  for (const u of ['http://localhost/a.mp3', 'http://192.168.0.2/a.mp3', 'http://10.0.0.1/a.mp3', 'http://127.0.0.1/a.mp3',
    'http://[::1]/a.mp3', 'http://nas.local/a.mp3', 'http://servidor/a.mp3', 'http://169.254.1.1/a.mp3']) {
    assert.equal(isPublicHost(u), false, u);
  }
  assert.equal(isPublicHost('https://cdn.exemplo.com/a.mp3'), true);
});

test('toTrack aceita http só para links diretos e rádios', () => {
  const direct = ok('http://exemplo.com/a.mp3').track;
  assert.equal(toTrack(direct)?.url, 'http://exemplo.com/a.mp3');
  assert.equal(toTrack({ ...direct, id: 'x-1' }), null);
});

test('comunidade aceita link direto público e recusa privado', () => {
  const pub = ok('https://cdn.exemplo.com/a.mp3').track;
  assert.ok(communityTrack(pub));
  const priv = ok('http://192.168.0.5/a.mp3').track;
  assert.equal(communityTrack(priv), null);
  assert.equal(directCount([pub, { id: 'au-1' }]), 1);
});

test('regras do Firestore conhecem o prefixo url-', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /url/);
  assert.ok(rules.includes("'^url-.+'"));
});
