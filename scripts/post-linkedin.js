#!/usr/bin/env node
// Publica um post de texto no perfil do LinkedIn (API ugcPosts). Só usa o fetch nativo do Node 18+.
// Uso:  LINKEDIN_ACCESS_TOKEN=... LINKEDIN_PERSON_URN=urn:li:person:XXXX node scripts/post-linkedin.js "Texto do post"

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

// Aceita o URN completo ou só o identificador.
const author = rawUrn.startsWith('urn:li:') ? rawUrn : `urn:li:person:${rawUrn}`;

const body = {
  author,
  lifecycleState: 'PUBLISHED',
  specificContent: {
    'com.linkedin.ugc.ShareContent': {
      shareCommentary: { text },
      shareMediaCategory: 'NONE'
    }
  },
  visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' }
};

try {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Restli-Protocol-Version': '2.0.0'
    },
    body: JSON.stringify(body)
  });
  const raw = await response.text();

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
