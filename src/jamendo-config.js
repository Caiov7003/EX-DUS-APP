// Chave pública do Jamendo, injetada no build pelo secret JAMENDO_CLIENT_ID
// (scripts/bundle.js). Sem ela o Jamendo some da busca, sem erro.
/* global __JAMENDO_CLIENT_ID__ */
export const JAMENDO_CLIENT_ID = typeof __JAMENDO_CLIENT_ID__ === 'undefined' ? '' : __JAMENDO_CLIENT_ID__;
