// Tela de escolha de até 3 estilos musicais.
import { $, setError, toast } from './screens.js';
import { element } from './rows.js';
import { GENRES, cleanGenres } from '../domain/genres.js';
import { MAX_GENEROS } from '../domain/profile.js';

let selected = new Set();

function update() {
  for (const chip of $('genre-options').children) {
    const on = selected.has(chip.textContent);
    chip.classList.toggle('selected', on);
    chip.setAttribute('aria-pressed', String(on));
  }
  $('genre-count').textContent = `${selected.size} de ${MAX_GENEROS} escolhidos`;
}

export function openGenres(current) {
  selected = new Set(cleanGenres(current));
  setError('genre-error', null);
  update();
}

export function initGenres({ onSave, onSkip }) {
  $('genre-options').replaceChildren(...GENRES.map(genre => {
    const chip = element('button', 'chip', genre);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      if (selected.has(genre)) selected.delete(genre);
      else if (selected.size < MAX_GENEROS) selected.add(genre);
      else toast(`Escolha no máximo ${MAX_GENEROS} estilos.`);
      update();
    });
    return chip;
  }));

  $('btn-save-genres').addEventListener('click', async () => {
    if (!selected.size) {
      setError('genre-error', 'Escolha pelo menos um estilo ou toque em "Agora não".');
      return;
    }
    const button = $('btn-save-genres');
    button.disabled = true;
    setError('genre-error', null);
    try {
      await onSave([...selected]);
    } catch (error) {
      console.error(error);
      setError('genre-error', 'Não foi possível salvar. Verifique a internet e tente de novo.');
    } finally {
      button.disabled = false;
    }
  });
  $('btn-skip-genres').addEventListener('click', onSkip);
}
