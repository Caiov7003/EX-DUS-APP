// Normaliza o autor do post. Aceita "urn:li:person:ID", "urn:li:member:ID" ou só "ID".
// Remove espaços, quebras de linha, caracteres invisíveis e aspas coladas junto com o secret,
// e nunca duplica o prefixo.
const KINDS = ['person', 'member', 'organization', 'company'];

export function parseAuthor(raw) {
  const clean = String(raw ?? '')
    .replace(/[​-‍⁠﻿ ]/g, '')
    .replace(/\s+/g, '')
    .replace(/^["'`]+|["'`]+$/g, '');
  if (!clean) return null;
  const match = clean.match(/^urn:li:([a-z]+):(.+)$/i);
  if (!match) return /^[\w-]+$/.test(clean) ? { kind: 'person', id: clean } : null;
  const kind = match[1].toLowerCase();
  const id = match[2];
  if (!KINDS.includes(kind) || !/^[\w-]+$/.test(id)) return null;
  return { kind, id };
}

/** Formatos a tentar, em ordem. Pessoa e membro são intercambiáveis para o mesmo ID. */
export function authorCandidates(parsed) {
  if (!parsed) return [];
  const { kind, id } = parsed;
  const order = kind === 'person' ? ['person', 'member'] : kind === 'member' ? ['member', 'person'] : [kind];
  return order.map(k => `urn:li:${k}:${id}`);
}
