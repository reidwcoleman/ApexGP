#!/usr/bin/env python3
"""Cut the Higgsfield (GPT Image 2.6) trackside photos into the print atlas's photo cells.

Sources (git-ignored): assets-src/generated/hf3/{belt,concrete,tyretop,tyreside,tecpro}.png, 2688x1152.
Output: public/textures/wear_{belt,concrete,tyretop,tyreside,tecpro}.webp, 1024x256 (the atlas cell's 4:1,
4 m of barrier), each tiling left to right (src/world/trackside/photos.ts).

  belt, concrete   multiply maps: luminance over its 85th percentile (paint stays paint, marks
                   darken it), eased toward white by STRENGTH, the ends crossfaded so cells tile
  tyretop          two staggered rows of tyres seen from above: whole tyre periods repeated to 4:1
  tyreside         the stack's ends, four high: whole periods repeated the same way
  tecpro           white polyethylene block side, a multiply map like the belt (wraps round each block)
"""
import subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src/generated/hf3'
OUT = ROOT / 'public/textures'
W, H = 1024, 256
STRENGTH = {'belt': 0.55, 'concrete': 0.9, 'tecpro': 0.6}


def load(name):
    p = SRC / name
    w, h = map(int, subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(p)],
                                   capture_output=True, text=True, check=True).stdout.strip().split(','))
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(p), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 3).astype(np.float64) / 255


def resize(img, w, h):
    hh, ww = img.shape[:2]
    raw = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()
    out = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{ww}x{hh}', '-i', '-',
                          '-vf', f'scale={w}:{h}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         input=raw, capture_output=True, check=True).stdout
    return np.frombuffer(out, np.uint8).reshape(h, w, 3).astype(np.float64) / 255


def seam_x(img, frac):
    """Tile left to right: the last `frac` of the width crossfaded into the first."""
    w = img.shape[1]
    k = int(w * frac)
    n = w - k
    out = img[:, :n].copy()
    a = np.linspace(0, 1, k)[None, :, None]
    out[:, :k] = img[:, :k] * a + img[:, n:n + k] * (1 - a)
    return out


def period(img, lo, hi):
    """Horizontal repeat (px) of a periodic photo: the autocorrelation peak of its column profile."""
    prof = img.mean(axis=(0, 2))
    prof = prof - prof.mean()
    best, bp = -1e9, lo
    for p in range(lo, hi):
        c = np.dot(prof[:-p], prof[p:]) / (len(prof) - p)
        if c > best:
            best, bp = c, p
    return bp


def repeat_to(img, per, n_per, w, h):
    """n_per whole periods (the photo's middle ones, copied as needed), scaled to w x h: tiles if `per` is right."""
    k = img.shape[1] // per
    x0 = (img.shape[1] - k * per) // 2
    one = img[:, x0:x0 + k * per]
    strip = np.concatenate([one] * int(np.ceil(n_per / k)), axis=1)[:, :n_per * per]
    return resize(strip, w, h)


def multiply_map(img, strength):
    lum = img @ np.array([0.2126, 0.7152, 0.0722])
    ref = np.percentile(lum, 85)
    v = np.clip(lum / ref, 0, 1)
    v = 1 - strength * (1 - v)
    return np.repeat(v[:, :, None], 3, axis=2)


def save(img, name):
    from PIL import Image
    OUT.mkdir(parents=True, exist_ok=True)
    h, w = img.shape[:2]
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(OUT / name, 'WEBP', quality=86, method=4)
    print(f'{name}: {w}x{h}, mean {img.mean():.2f}, {(OUT / name).stat().st_size // 1024} KB')


# a 4:1 band of the photo (not the whole frame squeezed: that stretched the marks into wood grain);
# the belt's from low down, where the rub marks and grime are
BAND = {'belt': 0.62, 'concrete': 0.5, 'tecpro': 0.8}
for n in ('belt', 'concrete', 'tecpro'):
    img = load(f'{n}.png')
    bh = img.shape[1] // 4
    y0 = int((img.shape[0] - bh) * BAND[n])
    save(resize(multiply_map(seam_x(img[y0:y0 + bh], 0.18), STRENGTH[n]), W, H), f'wear_{n}.webp')

top = load('tyretop.png')
p = period(top, 380, 700)
print('tyretop period', p, 'px')
# ~0.5 m tyres: 8 across the 4 m cell
save(repeat_to(top, p, 8, W, H), 'wear_tyretop.webp')

side = load('tyreside.png')
p = period(side, 500, 900)
print('tyreside period', p, 'px')
# four high over the cell's height, ~0.6 m each along it: 6 to 7 across, rounded to whole periods
save(repeat_to(side, p, 6, W, H), 'wear_tyreside.webp')
