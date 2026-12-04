import { $ } from './screens.js';
import { safeAvatar } from '../domain/social.js';

let defaultAvatar;

export function renderHeader(profile) {
  const face = $('avatar-face');
  defaultAvatar ??= face.firstElementChild.cloneNode(true);
  face.replaceChildren(defaultAvatar.cloneNode(true));

  if (safeAvatar(profile?.avatarUrl)) {
    const image = new Image();
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    // Só troca o ícone padrão se a foto realmente carregar.
    image.onload = () => face.replaceChildren(image);
    image.src = safeAvatar(profile.avatarUrl);
  }

  $('profile-name').textContent = profile?.nickname ?? '';
  $('profile-email').textContent = profile?.email ?? '';
  $('greeting').textContent = profile ? `Olá, ${profile.nickname}! O que vamos ouvir hoje?` : '';
}
