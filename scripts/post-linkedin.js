#!/usr/bin/env node
// Publica um post de texto no perfil do LinkedIn (API ugcPosts). Só usa o fetch nativo do Node 18+.
// Uso:  LINKEDIN_ACCESS_TOKEN=... LINKEDIN_PERSON_URN=urn:li:person:XXXX node scripts/post-linkedin.js "Texto do post"

import { authorCandidates, parseAuthor } from './linkedin-author.js';

const API_URL = process.env.LINKEDIN_API_URL || 'https://api.linkedin.com/v2/ugcPosts';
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

try {
  let result;
  for (const [index, author] of candidates.entries()) {
    console.log(`Tentando autor no formato ${author.split(':')[2]} (${author.length} caracteres)…`);
    result = await publish(author);
    // 422 por causa do autor: tenta o outro formato (person <-> member) uma vez.
    const authorRejected = result.response.status === 422 && result.raw.includes('/author');
    if (!authorRejected || index === candidates.length - 1) break;
  }
  const { response, raw } = result;
  if (!response.ok) {
    const hints = {
      401: 'token inválido ou expirado — gere um novo access token.',
      403: 'sem permissão — o token precisa do escopo w_member_social.',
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
