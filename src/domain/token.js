// Leitura (sem validar) do conteúdo de um idToken do Google, só para diagnóstico.

/** Devolve { aud, iss } do token, ou null se não parecer um JWT. */
export function tokenClaims(idToken) {
  try {
    const payload = String(idToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = new TextDecoder().decode(Uint8Array.from(atob(payload), c => c.charCodeAt(0)));
    const { aud, iss } = JSON.parse(json);
    return typeof aud === 'string' ? { aud, iss: String(iss ?? '') } : null;
  } catch {
    return null;
  }
}

/** Número do projeto Google Cloud dono do ID de cliente ("123-abc.apps..." -> "123"). */
export const clientProject = clientId => String(clientId).split('-')[0];
