import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { toTrack } from '../src/domain/library.js';

const lib = createRequire(import.meta.url)('../desktop/lib.cjs');

test('caminho do disco vai e volta pelo endereço exodus-file', () => {
  for (const file of ['C:\\Músicas\\Hino #1 & Cia.mp3', '/home/a/b c.flac']) {
    const url = lib.toFileUrl(file);
    assert.equal(lib.fromFileUrl(url), file);
    assert.ok(toTrack({ id: 'x', title: 't', kind: 'audio', url }), 'o app guarda esse endereço');
  }
  assert.equal(lib.fromFileUrl('https://x/y.mp3'), null);
  assert.equal(lib.fromFileUrl('exodus-file://outro/x'), null);
});

test('janela translúcida (Mica) só no Windows 11 22H2 ou mais novo', () => {
  assert.equal(lib.supportsMica('win32', '10.0.22631'), true);
  assert.equal(lib.supportsMica('win32', '10.0.22000'), false);
  assert.equal(lib.supportsMica('win32', '10.0.19045'), false);
  assert.equal(lib.supportsMica('linux', '6.1.0'), false);
  assert.equal(lib.supportsMica('win32', 'x'), false);
});

test('só formatos de áudio são aceitos', () => {
  for (const ok of ['a.MP3', 'a.wav', 'a.flac', 'a.ogg', 'a.opus', 'a.m4a']) assert.ok(lib.isAudioPath(ok), ok);
  for (const no of ['a.exe', 'a.txt', 'senha', 'a.mp3.bat']) assert.ok(!lib.isAudioPath(no), no);
});

test('varre pastas em profundidade e respeita o limite', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'exo-'));
  fs.mkdirSync(path.join(root, 'sub'));
  for (const f of ['b.mp3', 'a.flac', 'nota.txt', 'sub/c.ogg']) fs.writeFileSync(path.join(root, f), 'x');
  assert.deepEqual(lib.scanFolder(root).map(f => path.relative(root, f)), ['a.flac', 'b.mp3', path.join('sub', 'c.ogg')]);
  assert.equal(lib.scanFolder(root, { maxFiles: 1 }).length, 1);
  fs.rmSync(root, { recursive: true });
});

test('servidor local entrega o app e bloqueia saída da pasta', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'exo-'));
  fs.writeFileSync(path.join(root, 'index.html'), '<p>oi</p>');
  fs.writeFileSync(path.join(root, '..segredo.txt'), 'nao');
  const server = lib.createStaticServer(root);
  const port = await lib.listen(server, 0);
  const get = target => new Promise(resolve => http.get({ port, host: '127.0.0.1', path: target, agent: false }, res => {
    let body = ''; res.on('data', c => { body += c; }); res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
  }));
  assert.deepEqual(await get('/'), { status: 200, type: 'text/html; charset=utf-8', body: '<p>oi</p>' });
  assert.equal((await get('/nada.js')).status, 404);
  assert.equal((await get('/..%2f..%2fetc/passwd')).status, 403);
  server.close();
  fs.rmSync(root, { recursive: true });
});

test('login: PKCE, troca do código por token e falhas', async () => {
  const pkce = lib.createPkce();
  assert.equal(pkce.challenge.length, 43);
  await assert.rejects(lib.googleSignIn({ openBrowser() {} }), /desktop-not-configured/);

  let tokenBody;
  const fetchFn = async (url, init) => { tokenBody = new URLSearchParams(init.body); return { ok: true, json: async () => ({ id_token: 'TOKEN', access_token: 'ACCESS' }) }; };
  const base = { clientId: 'id', clientSecret: 'sec', fetchFn };

  const answer = (query) => url => {
    const auth = new URL(url);
    assert.equal(auth.searchParams.get('code_challenge_method'), 'S256');
    const redirect = auth.searchParams.get('redirect_uri');
    http.get(`${redirect}/?${query(auth.searchParams.get('state'))}`, { agent: false }, r => r.resume());
  };

  assert.deepEqual(await lib.googleSignIn({ ...base, openBrowser: answer(state => `code=abc&state=${state}`) }), { idToken: 'TOKEN', accessToken: 'ACCESS' });
  assert.equal(tokenBody.get('code'), 'abc');
  assert.ok(tokenBody.get('code_verifier'));
  await assert.rejects(lib.googleSignIn({ ...base, openBrowser: answer(() => 'code=abc&state=errado') }), /cancelled/);
  await assert.rejects(lib.googleSignIn({ ...base, timeoutMs: 50, openBrowser() {} }), /timeout/);
});

test('diagnóstico do idToken: lê o cliente e o projeto', async () => {
  const { tokenClaims, clientProject } = await import('../src/domain/token.js');
  const payload = Buffer.from(JSON.stringify({ aud: '593994750969-abc.apps.googleusercontent.com', iss: 'https://accounts.google.com' })).toString('base64url');
  const claims = tokenClaims(`x.${payload}.y`);
  assert.equal(claims.aud, '593994750969-abc.apps.googleusercontent.com');
  assert.equal(clientProject(claims.aud), '593994750969');
  assert.equal(tokenClaims('lixo'), null);
});
