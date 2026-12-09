#!/usr/bin/env node
// Publica um post de texto no perfil do LinkedIn (API ugcPosts). Só usa o fetch nativo do Node 18+.
// Uso:  LINKEDIN_ACCESS_TOKEN=... LINKEDIN_PERSON_URN=urn:li:person:XXXX node scripts/post-linkedin.js "Texto do post"

import { authorCandidates, parseAuthor } from './linkedin-author.js';

const API_URL = process.env.LINKEDIN_API_URL || 'https://api.linkedin.com/v2/ugcPosts';
const API_ORIGIN = new URL(API_URL).origin;
const MAX_CHARS = 3000; // limite do LinkedIn para o texto de um post

function fail(message) {
  console.error(`Erro: ${message}`);
  process.exit(1);
}

const token = process.env.LINKEDIN_ACCESS_TOKEN?.trim();
const rawUrn = process.env.LINKEDIN_PERSON_URN?.trim();
const text = process.argv.slice(2).join(' ').trim();

if (!token) fail('defina a variável de ambiente LINKEDIN_ACCESS_TOKEN.');
if (!rawUrn) fail('defina a variável de ambiente LINKEDIN_PERSON_URN (ex.: urn:li:person:AbCdEf123).');
if (!text) fail('informe o texto do post como argumento. Ex.: node scripts/post-linkedin.js "Olá, LinkedIn!"');
if (text.length > MAX_CHARS) fail(`o texto tem ${text.length} caracteres; o limite é ${MAX_CHARS}.`);

const parsed = parseAuthor(rawUrn);
if (!parsed) fail('LINKEDIN_PERSON_URN inválido. Use urn:li:person:ID ou só o ID (letras, números, - e _).');
const candidates = authorCandidates(parsed);

const buildBody = author => ({
  author,
  lifecycleState: 'PUBLISHED',
  specificContent: {
    'com.linkedin.ugc.ShareContent': {
      shareCommentary: { text },
      shareMediaCategory: 'NONE'
    }
  },
  visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' }
});

async function publish(author) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Restli-Protocol-Version': '2.0.0'
    },
    body: JSON.stringify(buildBody(author))
  });
  return { response, raw: await response.text() };
}

// O LinkedIn recusa o post quando o ID do secret não pertence ao dono do token (403/422 em /author).
const isAuthorError = ({ response, raw }) => [403, 422].includes(response.status) && raw.includes('/author');

/** Pergunta ao próprio LinkedIn qual é o ID do dono do token (OpenID: sub; perfil básico: id). */
async function discoverIds() {
  const sources = [
    ['userinfo', `${API_ORIGIN}/v2/userinfo`, body => body.sub],
    ['me', `${API_ORIGIN}/v2/me`, body => body.id]
  ];
  const ids = [];
  for (const [name, url, pick] of sources) {
    try {
      const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) {
        console.log(`Consulta /${name}: HTTP ${response.status} (o token não tem esse escopo).`);
        continue;
      }
      const id = pick(await response.json());
      if (id) ids.push(String(id));
    } catch (error) {
      console.log(`Consulta /${name} falhou: ${error.message}`);
    }
  }
  return [...new Set(ids)];
}

try {
  let result;
  const tried = new Set();
  const attempt = async author => {
    tried.add(author);
    console.log(`Tentando autor no formato ${author.split(':')[2]} (${author.length} caracteres)…`);
    result = await publish(author);
    return !isAuthorError(result);
  };

  let done = false;
  for (const author of candidates) {
    if (await attempt(author)) { done = true; break; }
  }

  if (!done) {
    console.log('O LinkedIn recusou o autor do secret. Consultando o ID do dono do token…');
    const ids = await discoverIds();
    if (!ids.length) console.log('Não foi possível descobrir o ID pelo token (faltam os escopos openid/profile).');
    for (const id of ids) {
      console.log(id === parsed.id ? 'O ID do token é igual ao do secret.' : 'O ID do token é DIFERENTE do secret LINKEDIN_PERSON_URN — corrija o secret.');
      const author = `urn:li:person:${id}`;
      if (tried.has(author)) continue;
      if (await attempt(author)) break;
    }
  }
  const { response, raw } = result;
  if (!response.ok) {
    const hints = {
      401: 'token inválido ou expirado — gere um novo access token.',
      403: 'sem permissão — o token precisa do escopo w_member_social e o ID do autor deve ser do dono do token.',
      422: 'o LinkedIn recusou o conteúdo (texto repetido ou URN incorreto?).',
      429: 'limite de requisições atingido — tente mais tarde.'
    };
    console.error(`Erro ${response.status} ao publicar.${hints[response.status] ? ` Dica: ${hints[response.status]}` : ''}`);
    console.error(raw);
    process.exit(1);
  }

  let id = response.headers.get('x-restli-id');
  if (!id) {
    try { id = JSON.parse(raw).id; } catch { /* corpo vazio */ }
  }
  console.log(`Post publicado com sucesso${id ? ` (id: ${id})` : ''}.`);
} catch (error) {
  fail(`falha de rede ao falar com o LinkedIn: ${error.message}`);
}
