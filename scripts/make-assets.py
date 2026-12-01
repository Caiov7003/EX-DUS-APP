#!/usr/bin/env python3
"""Gera, a partir de www/assets/logo.jpg e nome.jpg, as versões sem o fundo
cinza e os ícones/splash do Android. Rode de novo se trocar as imagens
(precisa de Pillow e numpy; o resultado é versionado, o build não roda isto)."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'www/assets'
RES = ROOT / 'native/res'
BG = (13, 13, 13, 255)  # #0D0D0D


def distance_from_background(image):
    pixels = np.asarray(image.convert('RGB'), dtype=float)
    return np.sqrt(((pixels - pixels[4, 4]) ** 2).sum(axis=2))


def wordmark():
    """Letras laranja sobre fundo transparente."""
    image = Image.open(ASSETS / 'nome.jpg').convert('RGB')
    pixels = np.asarray(image, dtype=float)
    orange = np.array([255, 99, 0], dtype=float)
    # A transparência acompanha o quanto o pixel se afasta do cinza.
    alpha = np.clip((pixels[..., 0] - 45) / (235 - 45), 0, 1)
    rgba = np.dstack([np.broadcast_to(orange, pixels.shape), alpha * 255])
    out = Image.fromarray(rgba.astype(np.uint8), 'RGBA')
    return out.crop(out.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())


def emblem():
    """A palheta recortada: remove só o cinza ligado às bordas."""
    image = Image.open(ASSETS / 'logo.jpg').convert('RGB')
    near = Image.fromarray(np.where(distance_from_background(image) < 14, 255, 0).astype(np.uint8)).copy()
    ImageDraw.floodfill(near, (0, 0), 128)
    mask = near.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(3))
    out = image.convert('RGBA')
    out.putalpha(mask.filter(ImageFilter.GaussianBlur(0.8)))
    return out.crop(mask.getbbox())


def centered(art, width, height, scale, background=(0, 0, 0, 0)):
    """Centraliza a arte ocupando "scale" da menor dimensão."""
    canvas = Image.new('RGBA', (width, height), background)
    ratio = min(width, height) * scale / max(art.size)
    resized = art.resize((round(art.width * ratio), round(art.height * ratio)), Image.LANCZOS)
    canvas.alpha_composite(resized, ((width - resized.width) // 2, (height - resized.height) // 2))
    return canvas


def save(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


def main():
    logo = emblem()
    name = wordmark()
    save(name.resize((720, round(720 * name.height / name.width)), Image.LANCZOS), ASSETS / 'nome.png')
    save(centered(logo, 640, 640, 1.0), ASSETS / 'logo.png')

    densities = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
    for density, factor in densities.items():
        size, adaptive = round(48 * factor), round(108 * factor)
        folder = RES / f'mipmap-{density}'
        icon = centered(logo, size, size, 0.92, BG)
        save(icon, folder / 'ic_launcher.png')
        circle = Image.new('L', (size * 4, size * 4), 0)
        ImageDraw.Draw(circle).ellipse((0, 0, size * 4, size * 4), fill=255)
        rounded = centered(logo, size, size, 0.78, BG)
        rounded.putalpha(circle.resize((size, size), Image.LANCZOS))
        save(rounded, folder / 'ic_launcher_round.png')
        # Zona segura do ícone adaptativo: 66 de 108.
        save(centered(logo, adaptive, adaptive, 0.62), folder / 'ic_launcher_foreground.png')

    # Android 12+: ícone da splash dentro de um círculo de 2/3 da área.
    save(centered(logo, 1152, 1152, 0.54), RES / 'drawable-nodpi/splash_icon.png')

    # Android 11 e anteriores: imagem inteira (mesmas pastas do Capacitor).
    sizes = {'mdpi': (320, 480), 'hdpi': (480, 800), 'xhdpi': (720, 1280),
             'xxhdpi': (960, 1600), 'xxxhdpi': (1280, 1920)}
    save(centered(logo, 480, 320, 0.7, BG).convert('RGB'), RES / 'drawable/splash.png')
    for density, (width, height) in sizes.items():
        save(centered(logo, width, height, 0.65, BG).convert('RGB'), RES / f'drawable-port-{density}/splash.png')
        save(centered(logo, height, width, 0.65, BG).convert('RGB'), RES / f'drawable-land-{density}/splash.png')


if __name__ == '__main__':
    main()
