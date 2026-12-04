// Busca de Áudio: consulta as fontes ao mesmo tempo e junta os resultados.
// Se uma falhar ou vier vazia, as outras seguem (o Audius é a reserva).

/** Alterna as faixas das fontes: 1ª de A, 1ª de B, 2ª de A... */
export function interleave(lists) {
  const merged = [];
  for (let i = 0; lists.some(list => i < list.length); i += 1) {
    for (const list of lists) if (i < list.length) merged.push(list[i]);
  }
  return merged;
}

export function createAudioSearch(searches) {
  return async function search(term) {
    const results = await Promise.all(searches.map(run => run(term)));
    const tracks = interleave(results.map(result => result.tracks));
    const sources = results.filter(result => result.tracks.length).map(result => result.source);
    // Só avisa de erro quando nenhuma fonte entregou nada.
    const notice = tracks.length ? null : (results.map(result => result.notice).find(Boolean) ?? null);
    return { source: 'audio', sources, tracks, notice };
  };
}
