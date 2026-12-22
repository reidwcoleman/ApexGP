"""Scanned ground and bark (Poly Haven, CC0; tools/passo/fetch.py) -> the game's tiles.  python3 tools/passo/scans.py"""
import os, numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); T = f'{ROOT}/assets-src/passo/tex'; O = f'{ROOT}/public/passo/forest'
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
def rd(n, k, z=1024, mode='RGB'): return np.asarray(Image.open(f'{T}/{n}_{k}.jpg').convert(mode).resize((z, z), Image.LANCZOS), np.float32) / 255
def flat(c, z=1024): # take out the slow light and dark so the repeat does not show
    from PIL import ImageFilter
    im = Image.fromarray(np.uint8(np.clip(c.mean(2) * 255, 0, 255))); w = np.tile(np.asarray(im), (3, 3)); b = np.asarray(Image.fromarray(w).filter(ImageFilter.GaussianBlur(z / 7)), np.float32)[z:2 * z, z:2 * z] / 255; return c * ((b.mean() / np.maximum(b, .02)) ** .8)[..., None]
def go(out, src, mean, sat=1., tone=(1, 1, 1), ao=.7, h=True, contrast=1.):
    c = flat(lin(rd(src, 'c'))); g = c.mean(2, keepdims=True); c = np.maximum(g + (c - g) * sat, 0) * np.array(tone); a = rd(src, 'ao', mode='L')[..., None] if os.path.exists(f'{T}/{src}_ao.jpg') else 1; c = c * (1 - ao + ao * a); m = c.mean(); c = m * np.maximum(c / m, 1e-4) ** contrast; c *= mean / c.mean(); Image.fromarray(np.uint8(np.clip(srgb(c), 0, 1) * 255 + .5)).save(f'{O}/{out}_c.webp', quality=86, method=6)
    n = rd(src, 'n'); z = rd(src, 'h', mode='L') if h and os.path.exists(f'{T}/{src}_h.jpg') else rd(src, 'c', mode='L'); z = (z - np.percentile(z, 1)) / max(1e-6, np.percentile(z, 99) - np.percentile(z, 1)); b = np.dstack([n[..., 0], 1 - n[..., 1] if out.startswith('ground') else n[..., 1], z if h else n[..., 2]]); Image.fromarray(np.uint8(np.clip(b, 0, 1) * 255 + .5)).save(f'{O}/{out}_n.webp', quality=86, method=6); print(out, src, os.path.getsize(f'{O}/{out}_c.webp') // 1024, os.path.getsize(f'{O}/{out}_n.webp') // 1024)
def places():
    """the ground of the other places"""
    go('ground_sand', 'coast_sand_01', .27, .75, (1.10, 1.0, .84), .5); go('ground_desert', 'gravelly_sand', .24, .62, (1.02, 1.0, .92), .6); go('ground_red', 'red_laterite_soil_stones', .15, .95, (1.12, .98, .80), .6); go('ground_strata', 'cliff_side', .16, .95, (1.08, .95, .85)); go('ground_cliff', 'marble_cliff_01', .26, .7)
    go('ground_dry', 'withered_grass', .17, .9, (1.02, 1.0, .72)); go('ground_lawn', 'grass_ground', .062, .85, (.74, 1.10, .80), .6, contrast=1.15); go('ground_track', 'asphalt_track', .052, .3, ao=.5, contrast=1.2); go('ground_heath', 'sparse_grass', .055, .9, (.95, 1.05, .9))
if __name__ == '__main__' and 'places' in __import__('sys').argv: places()
elif __name__ == '__main__':
    old = {n: float(lin(np.asarray(Image.open(os.popen(f'git -C {ROOT} show HEAD:public/passo/forest/{n}_c.webp > /tmp/_o.webp; echo /tmp/_o.webp').read().strip()).convert('RGB'), np.float32) / 255).mean()) for n in ('ground_floor', 'ground_moss', 'ground_rock', 'ground_gravel', 'ground_asphalt', 'bark_beech', 'bark_spruce')}; print({k: round(v, 3) for k, v in old.items()})
    go('ground_floor', 'forest_leaves_03', old['ground_floor'] * 1.15, 1.1, (1.28, .92, .74)); go('ground_moss', 'forrest_ground_01', old['ground_moss'], 1.05, (.92, 1.05, .8)); go('ground_rock', 'mossy_rock', old['ground_rock'], .9); go('ground_gravel', 'gravel_floor_02', old['ground_gravel'], 1); go('ground_asphalt', 'asphalt_04', old['ground_asphalt'], .6, contrast=1.7)
    go('bark_beech', 'bark_brown_02', old['bark_beech'] * .9, .75, h=False); go('bark_spruce', 'pine_bark', old['bark_spruce'], .85, h=False)
