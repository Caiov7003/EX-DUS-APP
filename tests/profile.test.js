import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProfile, isProfileComplete, validateNickname } from '../src/domain/profile.js';

const user = { uid: 'u1', email: 'a@b.com', photoURL: 'https://x/y.png' };

test('valida nickname', () => {
  for (const ok of ['Ana', 'joão_2', 'a.b.c', 'x'.repeat(20)]) assert.equal(validateNickname(ok), null, ok);
  for (const bad of ['', 'ab', 'x'.repeat(21), 'com espaço', '<script>', null]) {
    assert.notEqual(validateNickname(bad), null, String(bad));
  }
});

test('perfil incompleto', () => {
  assert.equal(isProfileComplete(null), false);
  assert.equal(isProfileComplete({}), false);
  assert.equal(isProfileComplete({ nickname: 'a' }), false);
  assert.equal(isProfileComplete({ nickname: 'Ana' }), true);
});

test('cria perfil novo com os campos padrão', () => {
  const profile = buildProfile(null, user, '  Ana ');
  assert.equal(profile.nickname, 'Ana');
  assert.equal(profile.avatarUrl, user.photoURL);
  assert.deepEqual(profile.generosMusicais, []);
  assert.deepEqual(profile.historicoPesquisas, []);
  assert.equal(profile.preferencias.salvarHistorico, true);
});

test('preserva dados existentes e limita a 3 gêneros', () => {
  const profile = buildProfile(
    { generosMusicais: ['1', '2', '3', '4', '5', '6'], preferencias: { salvarHistorico: false } },
    user, 'Ana'
  );
  assert.equal(profile.generosMusicais.length, 3);
  assert.equal(profile.preferencias.salvarHistorico, false);
  assert.equal(profile.preferencias.idioma, 'pt-BR');
});
