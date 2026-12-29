"""Scanned surfaces -> texture layers of the ground: public/biscayne/ground/s_<n>.webp (colour as a ratio to its mean) and n_<n>.webp (four grey planes one below the other: normal x, normal z, roughness, height).
Decals: d_<n>.webp / dn_<n>.webp in the same way, fourth plane = shape.   Colours are neutral on purpose: the shader gives each surface its own tone.
Run from the repo root: tools/biscayne/heavy.sh cpu assets-src/biscayne/venv/bin/python tools/biscayne/ground/textures.py"""
import glob, os, sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
SRC, OUT, N = 'assets-src/biscayne/ground/tex/', 'public/biscayne/ground/', 1024
lin = lambda s: np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4); srgb = lambda l: np.where(l <= .0031308, l * 12.92, 1.055 * np.clip(l, 0, 1) ** (1 / 2.4) - .055)
MID = .22       # the stored value of a surface's mean: must match TEX_MID in src/biscayne/ground/mats.ts
def pic(d, *names, mode='RGB'):
    for n in names:
        f = glob.glob(f'{SRC}{d}/*{n}*.jpg')
        if f: return Image.open(f[0]).convert(mode)
def arr(im, n=N, m=None): return np.asarray(im.resize((n, m or n), Image.LANCZOS)).astype('f4') / 255
def save(name, rgb, a, nx, nz, r, q=(78, 74)):
    """a = height of a surface, shape of a decal: the fourth grey plane"""
    im = Image.fromarray((np.clip(srgb(np.clip(rgb, 0, 1)), 0, 1) * 255 + .5).astype('u1')); im.save(f'{OUT}{name[0]}_{name[1]}.webp', quality=q[0], method=6)
    pl = (np.clip(np.concatenate([nx * .5 + .5, nz * .5 + .5, r, a]), 0, 1) * 255 + .5).astype('u1'); Image.fromarray(pl).save(f'{OUT}{name[2]}_{name[1]}.webp', quality=q[1], method=6)
    print(name, os.path.getsize(f'{OUT}{name[0]}_{name[1]}.webp') // 1024, os.path.getsize(f'{OUT}{name[2]}_{name[1]}.webp') // 1024, 'KB', flush=True)
def flat(x, s):
    """takes the slow changes out, so that the tile does not show"""
    return x if not s else x / np.maximum(nd.gaussian_filter(x, (s, s, 0) if x.ndim == 3 else s, mode='wrap'), 1e-4) * x.mean((0, 1))
# name, how much of the hue differences stay, blur for flattening (0 = keep as it is), contrast of the colour
LAYERS = [('Asphalt015', .8, 60, 1.), ('tarred_gravel', .8, 60, 1.), ('Concrete047A', .35, 90, .9), ('dirty_concrete', .7, 0, .9), ('Ground054', .8, 120, 1.1), ('Ground055S', .8, 120, 1.), ('damp_beach_sand', .6, 100, .8),
          ('Grass004', 1., 100, 1.), ('withered_grass', .9, 140, 1.), ('red_brick_pavers', .9, 120, 1.), ('concrete_pavement_02', .6, 0, .8), ('brown_planks_09', .9, 0, 1.),
          # 12 crushed limerock on grey fines (the shoulders and yards of the Keys), 13 dry broad leaves and twigs on dark soil (under the woods)
          ('rocks_ground_01', .35, 110, 1.), ('leaves_forest_ground', .55, 140, .9)]
def layer(i, d, hue, s, k):
    c = lin(arr(pic(d, '_Color', 'Diffuse'))); n = arr(pic(d, 'NormalGL', 'nor_gl')) * 2 - 1; r = arr(pic(d, 'Rough', mode='L')); h = arr(pic(d, 'Displacement', mode='L')); ao = pic(d, 'AmbientOcclusion', '/AO', mode='L'); c = flat(c, s)
    m = c.mean((0, 1)); g = c / m; l = (g * [.3, .59, .11]).sum(2, keepdims=True); g = l + (g - l) * hue; g = np.clip(1 + (g - 1) * k, .03, 4.4)
    if ao: g *= (arr(ao)[..., None] * .6 + .4) / (arr(ao).mean() * .6 + .4)
    if i in (12, 13): r = nd.gaussian_filter(r, 5, mode='wrap'); n = nd.gaussian_filter(n, (1.2, 1.2, 0), mode='wrap')   # (these two come with every start in the Keys: grain that nobody sees costs bytes)
    h = h - nd.gaussian_filter(h, 80, mode='wrap'); lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(hi - lo, 1e-4), 0, 1); nx, nz = n[..., 0], -n[..., 1]; nx -= nx.mean(); nz -= nz.mean()
    save(('s', i, 'n'), g * MID, h, nx, nz, r, (62, 52) if i < 1 else (34, 26) if i in (7, 8) else (48, 38))

D = 512
def normals(h, k):
    """slopes of a height picture (k = height of 1 in dots)"""
    return np.clip(-(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k / 2, -1, 1), np.clip(-(np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k / 2, -1, 1)
def scan(i, d, box=None, tint=1.):
    f = lambda *n, mode='RGB': pic(d, *n, mode=mode); g = lambda im: (im.crop(box) if box else im); c = lin(arr(g(f('_Color')), D)); a = arr(g(f('Opacity', mode='L')), D); n = arr(g(f('NormalGL')), D) * 2 - 1; r = arr(g(f('Rough', mode='L')), D); o = f('AmbientOcclusion', mode='L'); ao = arr(g(o), D) if o else np.ones((D, D)); save(('d', i, 'dn'), c * ao[..., None] * tint, a, n[..., 0], -n[..., 1], r, (84, 80))
rng = np.random.default_rng(5)
def noise(n, s, seed=0):
    r = np.random.default_rng(seed); return sum(nd.zoom(r.normal(size=(int(n / (s / 2 ** o)) + 1,) * 2), (n / (int(n / (s / 2 ** o)) + 1)), order=3, grid_mode=True, mode='wrap')[:n, :n] * .5 ** o for o in range(4))
def cover(i, kind):
    """cast-iron covers as they lie in Florida's streets: a waffle of raised squares with a ring and lettering"""
    S = D * 4; im = Image.new('L', (S, S), 0); g = ImageDraw.Draw(im); c = S / 2; R = S * .485; g.ellipse((c - R, c - R, c + R, c + R), fill=120)
    g.ellipse((c - R * .93, c - R * .93, c + R * .93, c + R * .93), fill=20); R2 = R * .905; g.ellipse((c - R2, c - R2, c + R2, c + R2), fill=100); m = Image.new('L', (S, S), 0); q = ImageDraw.Draw(m); st = S / (22 if kind == 0 else 16)
    for a in np.arange(-R2, R2, st):
        for b in np.arange(-R2, R2, st):
            if np.hypot(a + st / 2, b + st / 2) < R2 * .93 and not (abs(b + st / 2) < st * 1.6 and abs(a + st / 2) < R2 * .62): q.rectangle((c + a + st * .17, c + b + st * .17, c + a + st * .83, c + b + st * .83), fill=200)
    from PIL import ImageFont
    t = ['SEWER', 'STORM'][kind]; ft = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', int(st * 2.2)); w = q.textlength(t, font=ft); q.text((c - w / 2, c - st * 1.35), t, fill=210, font=ft); im.paste(m, (0, 0), m.point(lambda v: 255 if v else 0))
    for a in (0, np.pi): q = ImageDraw.Draw(im); x, y = c + np.cos(a) * R2 * .84, c + np.sin(a) * R2 * .84; q.ellipse((x - st * .5, y - st * .3, x + st * .5, y + st * .3), fill=0)
    h = np.asarray(im.resize((D, D), Image.LANCZOS)).astype('f4') / 255; yy, xx = np.mgrid[0:D, 0:D]; r = np.hypot(xx - D / 2, yy - D / 2) / (D / 2); al = np.clip((.985 - r) * 40, 0, 1); h = nd.gaussian_filter(h, .8); no = noise(D, 90, i) ; fine = rng.normal(size=(D, D)); fine = nd.gaussian_filter(fine, .8)
    top = np.clip((h - .3) * 2.5, 0, 1); wear = np.clip(top * .8 + no * .15, 0, 1)[..., None]; rust = np.array([.115, .062, .036]); iron = np.array([.17, .155, .145]); c3 = rust * (1 - wear) + iron * wear; c3 = c3 * (1 + fine[..., None] * .25 + no[..., None] * .12); dirt = np.clip(1 - h * 3.2, 0, 1)[..., None]; c3 = c3 * (1 - dirt) + np.array([.055, .05, .042]) * dirt
    con = np.clip((r - .93) * 60, 0, 1)[..., None]; c3 = c3 * (1 - con) + np.array([.10, .095, .085]) * con; nx, nz = normals(h + fine * .015, 5); save(('d', i, 'dn'), c3, al, nx, nz, .8 - top * .38 + fine * .04, (84, 80))
def blank(i):
    """a layer nobody looks at any more: repairs, tar and cracks (5 to 9, 11) are worked out in src/biscayne/ground/roads.ts"""
    Image.new('RGB', (D, D), (60, 60, 60)).save(f'{OUT}d_{i}.webp', quality=50, method=6); Image.new('L', (D, D * 4), 128).save(f'{OUT}dn_{i}.webp', quality=50, method=6)
def grate(i):
    """storm grate at the kerb: bars across a dark pit, in a concrete collar"""
    yy, xx = np.mgrid[0:D, 0:D] / D; h = np.full((D, D), .55); fr = (abs(xx - .5) < .42) & (abs(yy - .5) < .40); h[fr] = .8; pit = (abs(xx - .5) < .37) & (abs(yy - .5) < .35); h[pit] = 0; bar = pit & ((((xx - .13) * 15) % 1) < .42); h[bar] = .78; cr = pit & (abs(yy - .5) < .03); h[cr] = .76; h = nd.gaussian_filter(h, .7); fine = nd.gaussian_filter(rng.normal(size=(D, D)), .8); no = noise(D, 80, 9)
    iron = np.array([.12, .09, .07]); con = np.array([.30, .285, .255]); c = np.where((h > .66)[..., None], iron, np.where((h > .35)[..., None], con, [.006, .006, .006])) * (1 + fine[..., None] * .22 + no[..., None] * .12); nx, nz = normals(h + fine * .01, 7); save(('d', i, 'dn'), c, np.ones((D, D)), nx, nz, np.where(h > .66, .5, .88) + fine * .04, (84, 80))
def foam():
    """two nets of foam as they float on the sea (red, green) and fine bubbles (blue)"""
    a, b = (arr(pic(n, 'Opacity', mode='L'), 768) for n in ('Foam001', 'Foam003')); f = lambda x: np.clip(x / np.percentile(x, 99.3), 0, 1) ** .7; bub = nd.gaussian_filter(rng.random((768, 768)), 1.6, mode='wrap'); bub = (bub - bub.min()) / np.ptp(bub); Image.fromarray((np.dstack([f(a), f(b), bub]) * 255).astype('u1')).save(OUT + 'foam.webp', quality=72, method=6); print('foam', os.path.getsize(OUT + 'foam.webp') // 1024)
def spare(i):
    """a surface no look asks for any more (1 tar: repairs take the grain of the road; 10 pavers: every stone is worked out in roads.ts)"""
    Image.new('RGB', (N, N), (127, 127, 127)).save(f'{OUT}s_{i}.webp', quality=40, method=6); Image.new('L', (N, N * 4), 128).save(f'{OUT}n_{i}.webp', quality=40, method=6)
def main():
    os.makedirs(OUT, exist_ok=True); w = sys.argv[1:] or ['s', 'd', 'f']; only = [int(a) for a in w if a.isdigit()]  # (e.g. `s 12 13`: those layers alone)
    if 's' in w:
        for i, l in enumerate(LAYERS):
            if not only or i in only: spare(i) if i in (1, 10) else layer(i, *l)
    if 'f' in w: foam()
    if 'd' in w: cover(0, 0); cover(1, 1); scan(2, 'ManholeCover005', tint=.7); scan(3, 'ManholeCover011', tint=.8); grate(4); scan(10, 'ManholeCover007', (0, 0, 1024, 1024), .85); [blank(i) for i in (5, 6, 7, 8, 9, 11)]
if __name__ == '__main__': main()
