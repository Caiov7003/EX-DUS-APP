// Lógica do desktop sem depender do Electron (assim dá para testar com Node puro).
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'flac', 'ogg', 'oga', 'opus', 'm4a', 'aac'];
const SCHEME = 'exodus-file';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.map': 'application/json'
};

const isAudioPath = file => AUDIO_EXTENSIONS.includes(path.extname(file).slice(1).toLowerCase());

/** Caminho do disco -> endereço que o player (e as playlists) guardam. */
const toFileUrl = file => `${SCHEME}://local/${encodeURIComponent(file)}`;

/** Inverso de toFileUrl; null se não for um endereço nosso. */
function fromFileUrl(address) {
  try {
    const url = new URL(address);
    if (url.protocol !== `${SCHEME}:` || url.hostname !== 'local') return null;
    return decodeURIComponent(url.pathname.slice(1)) || null;
  } catch {
    return null;
  }
}

/** Lista arquivos de áudio de uma pasta, com limites para não travar. */
function scanFolder(root, { maxFiles = 2000, maxDepth = 6 } = {}) {
  const found = [];
  const walk = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // pasta sem permissão
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (found.length >= maxFiles) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (depth < maxDepth) walk(full, depth + 1); }
      else if (entry.isFile() && isAudioPath(full)) found.push(full);
    }
  };
  walk(root, 0);
  return found;
}

/** Servidor local dos arquivos do app (a página precisa de uma origem http estável). */
function createStaticServer(root) {
  const base = path.resolve(root);
  return http.createServer((request, response) => {
    let name;
    try {
      name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const file = path.resolve(base, `.${name === '/' ? '/index.html' : name}`);
    if (file !== base && !file.startsWith(base + path.sep)) {
      response.writeHead(403).end();
      return;
    }
    fs.readFile(file, (error, data) => {
      if (error) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache'
      }).end(data);
    });
  });
}

/** Tenta a porta preferida (origem estável mantém o login salvo); senão qualquer uma. */
function listen(server, preferred) {
  return new Promise(resolve => {
    const done = () => resolve(server.address().port);
    server.once('error', () => { server.listen(0, '127.0.0.1', done); });
    server.listen(preferred, '127.0.0.1', done);
  });
}

const base64url = buffer => buffer.toString('base64url');

function createPkce() {
  const verifier = base64url(crypto.randomBytes(32));
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge, state: base64url(crypto.randomBytes(16)) };
}

function authUrl({ clientId, redirectUri, challenge, state }) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    prompt: 'select_account'
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/**
 * Login do Google pelo navegador do sistema (o Google bloqueia login dentro de
 * janelas embutidas). Devolve { idToken, accessToken } para o Firebase.
 * Rejeita com 'cancelled', 'timeout' ou 'desktop-not-configured'.
 */
function googleSignIn({ clientId, clientSecret, openBrowser, fetchFn = fetch, timeoutMs = 180000 }) {
  if (!clientId || !clientSecret) return Promise.reject(new Error('desktop-not-configured'));
  const { verifier, challenge, state } = createPkce();

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (request, response) => {
      const url = new URL(request.url, 'http://127.0.0.1');
      if (url.pathname !== '/') { response.writeHead(404).end(); return; }
      const code = url.searchParams.get('code');
      const ok = code && url.searchParams.get('state') === state;
      response.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><meta charset="utf-8"><body style="background:#0D0D0D;color:#fff;font-family:sans-serif;text-align:center;padding-top:20vh"><h2 style="color:#FF6B00">EXÔDUS</h2><p>${ok ? 'Pronto! Pode fechar esta aba e voltar ao app.' : 'Login cancelado. Pode fechar esta aba.'}</p>`);
      finish(ok ? code : null);
    });
    let timer;
    let port;

    async function finish(code) {
      clearTimeout(timer);
      server.close();
      if (!code) { reject(new Error('cancelled')); return; }
      try {
        const reply = await fetchFn('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            code_verifier: verifier,
            redirect_uri: `http://127.0.0.1:${port}`,
            grant_type: 'authorization_code'
          })
        });
        const body = await reply.json();
        if (!reply.ok || !body.id_token) throw new Error(body.error || 'token');
        resolve({ idToken: body.id_token, accessToken: body.access_token });
      } catch (error) {
        reject(error);
      }
    }

    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      timer = setTimeout(() => { server.close(); reject(new Error('timeout')); }, timeoutMs);
      openBrowser(authUrl({ clientId, redirectUri: `http://127.0.0.1:${port}`, challenge, state }));
    });
  });
}

/** Mica (janela translúcida) existe a partir do Windows 11 22H2 (build 22621). */
function supportsMica(platform, release) {
  if (platform !== 'win32') return false;
  const build = Number.parseInt(String(release).split('.')[2], 10);
  return Number.isFinite(build) && build >= 22621;
}

module.exports = {
  AUDIO_EXTENSIONS, supportsMica, SCHEME, authUrl, createPkce, createStaticServer, fromFileUrl,
  googleSignIn, isAudioPath, listen, scanFolder, toFileUrl
};
