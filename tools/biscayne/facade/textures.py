"""Packs the CC0 surface scans into the facade layers: public/biscayne/facade/a<k>.webp (colour divided by its mean, so the vertex colour decides the paint; mean = .5 linear)
and n<k>.webp (normal x, normal y, roughness). Large blotches are flattened so repeats do not show. Order = LAYER in src/biscayne/build/types.ts"""
import os, sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
S = os.path.expanduser('~/Saltwater-src/tex/'); O = 'public/biscayne/facade/'
#        name                    chroma kept, flatten, contrast, quality
L = [('stucco', .2, .7, 1.0), ('painted_plaster_wall', .5, .6, 1.0), ('concrete_wall_008', .4, .7, 1.1), ('rectangular_facade_tiles', .4, .8, 1.0), ('painted_brick', .25, .8, .75), ('clay_roof_tiles_02', .9, .6, .9),
     ('painted_metal_shutter', .3, .7, .9), ('terrazzo_tiles', .8, .7, 1.0), ('concrete_floor_01', .6, .7, .9), ('plastered_wall_02', .5, .5, 1.0), ('wood_shutter', .7, .6, .8), ('coral_stone_wall', .6, .6, .8), ('beige_wall_001', .2, .8, 1.0),
     ('box_profile_metal_sheet', .15, .8, .8), ('concrete_pavement', .5, .7, 1.0), ('GRILLE', 0, 0, 1)]
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
def load(p, s): return np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS), 'f4') / 255
tot = 0
for k, (n, ch, fl, co) in enumerate(L):
    if n == 'GRILLE':  # louvres of an air conditioner / vent, made here: 8 fins over the picture
        s = 1024; v = (np.arange(s) / s * 16) % 1; h = np.where(v < .55, v / .55, 0); c = np.repeat((.18 + .5 * h)[:, None], s, 1)[..., None].repeat(3, 2); s2 = 512; v = (np.arange(s2) / s2 * 16) % 1; ny = np.where(v < .55, .75, .3); N = np.stack([np.full((s2, s2), .5), np.repeat(ny[:, None], s2, 1), np.full((s2, s2), .45)], 2)
    else:
        c = lin(load(S + n + '/diff.jpg', 1024)); m = c.mean((0, 1)); low = np.stack([gaussian_filter(c[..., i], 110, mode='wrap') for i in range(3)], 2); c = c / (low * fl + m * (1 - fl)); g = c.mean(2, keepdims=True); c = g + (c - g) * ch; c = np.clip(1 + (c - 1) * co, .02, 2); c = c / c.mean() * .5
        nn = load(S + n + '/nor.jpg', 512); r = load(S + n + '/rough.jpg', 512)[..., :1]; N = np.concatenate([nn[..., :2], r], 2); N[..., :2] += .5 - N[..., :2].mean((0, 1))
        print(k, n, 'mean colour', np.round(srgb(m) * 255).astype(int), 'rough', r.mean().round(2))
    Image.fromarray((np.clip(srgb(c), 0, 1) * 255).round().astype('u1')).save(f'{O}a{k}.webp', quality=82, method=6); Image.fromarray((np.clip(N, 0, 1) * 255).round().astype('u1')).save(f'{O}n{k}.webp', quality=88, method=6)
    tot += os.path.getsize(f'{O}a{k}.webp') + os.path.getsize(f'{O}n{k}.webp')
print(tot / 1e6, 'MB')
