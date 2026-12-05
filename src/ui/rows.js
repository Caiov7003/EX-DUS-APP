// Linhas e cartões de faixa usados na busca, no histórico e nas playlists.
// textContent em tudo: títulos vêm de terceiros e não podem virar HTML.

/** Agrupa várias chamadas seguidas numa só por quadro: evita redesenhar a lista a cada atualização do Firestore. */
export function coalesce(fn) {
  let scheduled = false;
  return () => {
    if (scheduled) return;
    scheduled = true;
    const run = () => { scheduled = false; fn(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else setTimeout(run, 16);
  };
}

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function actionButton(label, ariaLabel, onClick) {
  const button = element('button', 'icon-btn', label);
  button.type = 'button';
  button.setAttribute('aria-label', ariaLabel);
  button.addEventListener('click', onClick);
  return button;
}

function cover(track) {
  if (!track.thumbnail) return element('span', 'cover', '♪');
  const image = element('img', 'cover');
  image.alt = '';
  image.loading = 'lazy';
  // Capa que não carrega vira a nota musical.
  image.addEventListener('error', () => image.replaceWith(element('span', 'cover', '♪')));
  image.src = track.thumbnail;
  return image;
}

export function itemRow({ visual, title, subtitle, onClick, action }) {
  const row = element('li', 'item');
  const button = element('button', 'item-main');
  button.type = 'button';
  const info = element('span', 'info');
  info.append(element('strong', '', title), element('span', '', subtitle));
  button.append(visual, info);
  button.addEventListener('click', onClick);
  row.append(button);
  if (action) row.append(action);
  return row;
}

export function trackRow(track, { onPlay, action }) {
  const row = itemRow({
    visual: cover(track), title: track.title, subtitle: track.channel, onClick: onPlay, action
  });
  row.dataset.trackId = track.id;
  return row;
}

/** Destaca a faixa atual em todas as listas da tela. */
export function markPlaying(trackId) {
  for (const row of document.querySelectorAll('[data-track-id]')) {
    const active = row.dataset.trackId === trackId;
    row.classList.toggle('playing', active);
    row.firstElementChild.setAttribute('aria-current', String(active));
  }
}
