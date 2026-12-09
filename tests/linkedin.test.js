import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorCandidates, parseAuthor } from '../scripts/linkedin-author.js';

test('aceita URN completo ou só o ID, sem duplicar prefixo', () => {
  assert.deepEqual(parseAuthor('urn:li:person:BF9uovGTmM'), { kind: 'person', id: 'BF9uovGTmM' });
  assert.deepEqual(parseAuthor('BF9uovGTmM'), { kind: 'person', id: 'BF9uovGTmM' });
  assert.deepEqual(parseAuthor('urn:li:member:12345'), { kind: 'member', id: '12345' });
});

test('remove espaços, quebras de linha, aspas e caracteres invisíveis do secret', () => {
  for (const raw of [' urn:li:person:BF9uovGTmM\n', '"urn:li:person:BF9uovGTmM"', 'urn:li:person:BF9uovGTmM\r\n', '﻿urn:li:person:BF9uovGTmM​', 'urn:li:person: BF9uovGTmM']) {
    assert.deepEqual(parseAuthor(raw), { kind: 'person', id: 'BF9uovGTmM' }, JSON.stringify(raw));
  }
});

test('rejeita valores inválidos', () => {
  assert.equal(parseAuthor(''), null);
  assert.equal(parseAuthor(undefined), null);
  assert.equal(parseAuthor('urn:li:foo:123'), null);
  assert.equal(parseAuthor('urn:li:person:urn:li:person:abc'), null);
});

test('candidatos: person tenta member em seguida; organização fica como está', () => {
  assert.deepEqual(authorCandidates(parseAuthor('BF9uovGTmM')), ['urn:li:person:BF9uovGTmM', 'urn:li:member:BF9uovGTmM']);
  assert.deepEqual(authorCandidates(parseAuthor('urn:li:member:77')), ['urn:li:member:77', 'urn:li:person:77']);
  assert.deepEqual(authorCandidates(parseAuthor('urn:li:organization:5')), ['urn:li:organization:5']);
});
