// Regras do perfil, sem dependência de Firebase ou DOM (testáveis no Node).
// Os limites daqui precisam ser os mesmos do arquivo firestore.rules.

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 20;
export const MAX_GENEROS = 3;
export const MAX_HISTORICO = 50;

export const PREFERENCIAS_PADRAO = Object.freeze({
  idioma: 'pt-BR',
  tema: 'escuro',
  salvarHistorico: true
});

const NICKNAME_PATTERN = /^[\p{L}\p{N}_.]+$/u;

export function normalizeNickname(value) {
  return String(value ?? '').normalize('NFC').trim();
}

/** Retorna a mensagem de erro ou null quando o nickname é válido. */
export function validateNickname(value) {
  const nickname = normalizeNickname(value);
  // Conta caracteres (code points), como o Firestore.
  const length = [...nickname].length;
  if (length < NICKNAME_MIN) return `Use pelo menos ${NICKNAME_MIN} caracteres.`;
  if (length > NICKNAME_MAX) return `Use no máximo ${NICKNAME_MAX} caracteres.`;
  if (!NICKNAME_PATTERN.test(nickname)) return 'Use apenas letras, números, ponto ou _ (sem espaços).';
  return null;
}

export function isProfileComplete(profile) {
  return Boolean(profile) && typeof profile.nickname === 'string'
    && validateNickname(profile.nickname) === null;
}

/**
 * Monta o documento users/{uid}, preservando o que já existir.
 * Os campos de data são adicionados por quem grava (horário do servidor).
 */
export function buildProfile(existing, user, nickname) {
  const previous = existing ?? {};
  const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);
  return {
    uid: user.uid,
    email: user.email ?? '',
    nickname: normalizeNickname(nickname),
    avatarUrl: previous.avatarUrl || user.photoURL || '',
    generosMusicais: list(previous.generosMusicais, MAX_GENEROS),
    // Itens: { termo: string, em: number (ms) }, do mais recente ao mais antigo.
    historicoPesquisas: list(previous.historicoPesquisas, MAX_HISTORICO),
    preferencias: { ...PREFERENCIAS_PADRAO, ...previous.preferencias }
  };
}
