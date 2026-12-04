// Trocar a foto de perfil: escolhe uma imagem, recorta no centro e reduz
// para um quadrado pequeno (cabe no Firestore, sem precisar de armazenamento de arquivos).
import { AVATAR_MAX_CHARS } from '../domain/social.js';

const SIZE = 160;

function load(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem inválida')); };
    image.src = url;
  });
}

/** Retorna um data URL JPEG quadrado (160x160) com até AVATAR_MAX_CHARS caracteres. */
export async function resizeAvatar(file) {
  if (!file?.type?.startsWith('image/')) throw new Error('não é imagem');
  const image = await load(file);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const context = canvas.getContext('2d');
  context.fillStyle = '#1E1E1E';
  context.fillRect(0, 0, SIZE, SIZE);
  context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= AVATAR_MAX_CHARS) return data;
  }
  throw new Error('imagem grande demais');
}
