"""The leaf atlas from photographs: real beech leaves (ambientCG LeafSet024), fir twigs, fern fronds, grass, nettles and shrub leaves
(Poly Haven), all CC0, laid along grown branches one by one, each leaning its own way and shading what is under it.
python3 tools/passo/leaves.py  ->  public/passo/forest/leaf_{c,n}.webp (4 x 4 cells; colour sRGB + alpha, normal)"""
import os, math, random, subprocess, io, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); A = f'{ROOT}/assets-src/passo/alpha'; L = os.path.expanduser('~/ApexGP/assets-src/ambientcg/LeafSet024_1K-PNG'); O = f'{ROOT}/public/passo/forest'; N = 1024
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
def cutouts(col, al, minpx, grow=3):
    """every separate thing in a sheet, upright, as straight-alpha linear pictures"""
    c = np.asarray(Image.open(col).convert('RGB'), np.float32) / 255; a = np.asarray(Image.open(al).convert('L').resize((c.shape[1], c.shape[0])), np.float32) / 255; lab, n = nd.label(nd.binary_dilation(a > .3, iterations=grow)); out = []
    for i, s in enumerate(nd.find_objects(lab)):
        m = lab[s] == i + 1
        if (m & (a[s] > .3)).sum() < minpx: continue
        out.append(np.dstack([lin(c[s]), np.where(m, a[s], 0)]))
    return out
def green(L, k=1.08): return [g for g in L if (lambda m: m[1] > m[0] * k and m[1] > m[2])(g[..., :3][g[..., 3] > .5].mean(0))]
def fit(im, h): # to a given height
    k = h / im.shape[0]; w = max(2, round(im.shape[1] * k)); h = max(2, round(h)); a = im[..., 3:]; p = np.dstack([im[..., :3] * a, a]); r = np.dstack([np.asarray(Image.fromarray(p[..., j]).resize((w, h), Image.LANCZOS if k < 1 else Image.BICUBIC)) for j in range(4)]); al = np.clip(r[..., 3:], 0, 1); return np.dstack([np.clip(r[..., :3] / np.maximum(al, .02), 0, 2), al])
class Cell:
    def __init__(s, seed): s.c = np.zeros((N, N, 3), np.float32); s.a = np.zeros((N, N), np.float32); s.n = np.zeros((N, N, 3), np.float32); s.n[..., 2] = 1; s.r = random.Random(seed)
    def stamp(s, im, x, y, ang, h, tint=(1, 1, 1), sx=1., tilt=.5, shade=.45, fold=.35):
        """im's foot at (x, y) (0..1, y up), growing along ang (0 = up, + = to the right), h tall"""
        g = fit(im, h * N); ih, iw = g.shape[:2]; ca, sa = math.cos(ang), math.sin(ang); R = int(math.hypot(ih, iw * sx)) + 6; cx, cy = x * N, (1 - y) * N; x0, x1, y0, y1 = max(0, int(cx - R)), min(N, int(cx + R)), max(0, int(cy - R)), min(N, int(cy + R))
        if x1 <= x0 or y1 <= y0: return
        Y, X = np.mgrid[y0:y1, x0:x1].astype(np.float32); dx, dy = X - cx, cy - Y; u = (dx * ca - dy * sa) / sx + iw / 2; v = ih - (dx * sa + dy * ca); q = [nd.map_coordinates(g[..., j], [v, u], order=1, cval=0) for j in range(4)]; al = q[3]
        if al.max() < .1: return
        S = (slice(y0, y1), slice(x0, x1)); sh = nd.gaussian_filter(nd.shift(al, (N * .006, N * .003), order=0), N * .006); s.c[S] *= (1 - shade * sh)[..., None]; r = s.r; b = r.uniform(.72, 1.22); col = np.dstack(q[:3]) * np.array(tint) * b; s.c[S] = s.c[S] * (1 - al[..., None]) + col * al[..., None]; s.a[S] = np.maximum(s.a[S], al)
        side = (u - iw / 2) / max(1, iw / 2); t = np.array([r.gauss(0, tilt), r.gauss(0, tilt)]); lx, ly = -np.sign(side) * np.minimum(1, np.abs(side) * 2) * fold, .0; nx = t[0] + lx * ca; ny = t[1] + lx * -sa * -1 * 0 + ly; nn = np.dstack([nx, np.full_like(nx, ny), np.ones_like(nx)]); nn /= np.linalg.norm(nn, axis=2, keepdims=True); s.n[S] = s.n[S] * (1 - al[..., None]) + nn * al[..., None]
    def stick(s, p, q, w0, w1, col=(.085, .062, .045)):
        x0, y0, x1, y1 = p[0] * N, (1 - p[1]) * N, q[0] * N, (1 - q[1]) * N; m = max(w0, w1) * N + 3; a0, a1, b0, b1 = int(max(0, min(x0, x1) - m)), int(min(N, max(x0, x1) + m)), int(max(0, min(y0, y1) - m)), int(min(N, max(y0, y1) + m))
        if a1 <= a0 or b1 <= b0: return
        Y, X = np.mgrid[b0:b1, a0:a1].astype(np.float32); dx, dy = x1 - x0, y1 - y0; L2 = dx * dx + dy * dy + 1e-6; t = np.clip(((X - x0) * dx + (Y - y0) * dy) / L2, 0, 1); d = np.hypot(X - x0 - t * dx, Y - y0 - t * dy); w = (w0 + (w1 - w0) * t) * N; al = np.clip(w - d + .7, 0, 1); S = (slice(b0, b1), slice(a0, a1)); e = np.clip(d / np.maximum(w, .5), 0, 1); s.c[S] = s.c[S] * (1 - al[..., None]) + np.array(col) * (1.25 - .7 * e)[..., None] * al[..., None]; s.a[S] = np.maximum(s.a[S], al)

def beech(seed, T):
    k = Cell(seed); r = k.r; jobs = []
    def shoot(p, a0, LL, w, ls, sub):
        n = max(3, int(LL / (ls * .50))); x, y = p
        for i in range(n):
            t = (i + 1) / n; a0 += r.uniform(-.09, .09); a = a0 + (.10 if i % 2 else -.10); X, Y = x + math.sin(a) * LL / n, y + math.cos(a) * LL / n; k.stick((x, y), (X, Y), w * (1 - i / n * .7), w * (1 - t * .7)); x, y = X, Y; sg = 1 if i % 2 else -1
            if sub and 0 < i < n - 1 and r.random() < .95: shoot((x, y), a0 + sg * r.uniform(.62, .92), r.uniform(.30, .43) * (1 - .62 * abs(t - .38) / .62), w * .55, ls * r.uniform(.85, 1.05), sub - 1)
            if (sub and t < .5) or abs(x - .5) > .47 or y > .95: continue
            s = ls * r.uniform(.85, 1.25) * (.8 + .35 * math.sin(math.pi * t)); jobs.append((r.random(), x, y, a0 + sg * r.uniform(.7, 1.1), s))
        jobs.append((r.random() + .4, x, y, a0, ls * 1.1))
    shoot((.5, .01), r.uniform(-.06, .06), .88, .0055, r.uniform(.088, .102), 1); jobs.sort()
    for _, x, y, a, s in jobs: g = r.choice(T['beech']); k.stamp(g, x, y, a, s, (r.uniform(.85, 1.2), 1, r.uniform(.7, 1.1)), r.uniform(.62, 1.0))
    return k
def fir(seed, T):
    k = Cell(seed); r = k.r; big = T['fir']; n = 9; pts = [(.5, .01)]; a = 0.
    for i in range(n): a += r.uniform(-.05, .05); pts.append((pts[-1][0] + math.sin(a) * .088, pts[-1][1] + math.cos(a) * .088))
    for i in range(n): k.stick(pts[i], pts[i + 1], .0065 * (1 - i / n * .75), .0065 * (1 - (i + 1) / n * .75), (.10, .07, .05))
    for i in range(1, n):
        t = i / n
        for sg in ((-1, 1) if i % 2 else (1, -1)): h = (.50 * (1 - t) ** .75 + .14) * r.uniform(.82, 1.08); k.stamp(r.choice(big), pts[i][0], pts[i][1], sg * r.uniform(.72, 1.0) * (1 - .25 * t), h, (r.uniform(.9, 1.1), 1, r.uniform(.85, 1.1)), r.uniform(.8, 1.05), .3, .5, .15)
    k.stamp(max(big, key=lambda g: g.shape[0]), pts[-2][0], pts[-2][1], a, .22, tilt=.2, fold=.1); return k
def fern(seed, T):
    k = Cell(seed); g = T['fern'][3]; asp = g.shape[1] / g.shape[0]; k.stamp(g, .5, .01, 0, .97, sx=(3.0 if seed % 2 else 2.4), tilt=.1, fold=.45); return k
def broad(seed, T, which='shrub', ls=.19, stems=((.5, .01),)):
    k = Cell(seed); r = k.r; jobs = []
    def br(x, y, a, LL, w, d):
        n = 5
        for i in range(n):
            X, Y = x + math.sin(a) * LL / n, y + math.cos(a) * LL / n; k.stick((x, y), (X, Y), w * (1 - i / n * .6), w * (1 - (i + 1) / n * .6)); x, y = X, Y; a += r.uniform(-.16, .16)
            for sg in (-1, 1):
                if (i == 0 and d == 0) or abs(x - .5) > .44 or y > .93: continue
                jobs.append((r.random(), x, y, a + sg * r.uniform(.7, 1.15), ls * r.uniform(.7, 1.12)))
        jobs.append((1.2, x, y, a, ls))
    for sx, sy in stems: br(sx, sy, r.uniform(-.1, .1), .74, .006, 0)
    if len(stems) == 1:
        for y, sg in ((.12, 1), (.2, -1), (.32, 1), (.42, -1), (.55, 1), (.6, -1)): br(.5, y, sg * r.uniform(.75, 1.1), r.uniform(.28, .42) * (1.05 - y * .55), .004, 1)
    jobs.sort()
    for _, x, y, a, s in jobs: k.stamp(r.choice(T[which]), x, y, a, s, (r.uniform(.85, 1.1), 1, r.uniform(.8, 1.1)), r.uniform(.7, 1.))
    return k
def tuft(seed, T):
    k = Cell(seed); r = k.r; B = T['grass']
    for i in range(150): x = .5 + r.gauss(0, .085); lean = (x - .5) * 2.0 + r.gauss(0, .16); k.stamp(r.choice(B), x, r.uniform(-.02, .01), lean, r.uniform(.40, .97) * (1 - .35 * abs(lean)), (r.uniform(.8, 1.1),) * 3, r.uniform(.26, .42), .25, .22, .2)
    y = np.linspace(1, 0, N)[:, None, None]; k.c *= np.clip(.42 + 1.5 * y, 0, 1); return k
def herb(seed, T, flowers):
    k = broad(seed, T, 'nettle', .20, ((.40, .0), (.52, .0), (.62, .0))) if not flowers else broad(seed, T, 'shrub4', .15, ((.36, .0), (.48, .0), (.58, .0), (.68, .0)))
    if flowers:
        for _ in range(9): x, y, a = k.r.uniform(.25, .78), k.r.uniform(.72, .95), k.r.uniform(0, 6); [k.stamp(T['beech'][0], x, y, a + j * 1.257, .030, (3.2, 1.9, 5.), 1., .1, .1, 0) for j in range(5)]
    return k
def build(i, T):
    k = beech(100 + i, T) if i < 4 else fir(100 + i, T) if i < 8 else fern(i, T) if i < 10 else broad(100 + i, T) if i < 12 else tuft(100 + i, T) if i < 14 else herb(100 + i, T, i == 15); a = k.a; w = a > .35; idx = nd.distance_transform_edt(~w, return_distances=False, return_indices=True); c = k.c / np.maximum(a, .35)[..., None] if False else k.c; c = c[idx[0], idx[1]]; n = k.n[idx[0], idx[1]]
    f = lambda z: z.reshape(512, 2, 512, 2, -1).mean((1, 3)); return i, f(c), f(a[..., None])[..., 0], f(n)
def main():
    T = dict(beech=[g for g in cutouts(L + '_Color.png', L + '_Opacity.png', 3000)], fir=[g for g in cutouts(f'{A}/fir_tree_01__twig_alpha__diff.jpg', f'{A}/fir_tree_01__twig_alpha.png', 9000, 2) if .35 < g.shape[1] / g.shape[0] < 1.6], fern=[g for g in cutouts(f'{A}/fern_02__Alpha__diff.jpg', f'{A}/fern_02__Alpha.png', 9000, 5) if g.shape[0] > 700], shrub=green([g for g in cutouts(f'{A}/shrub_03__Alpha__diff.jpg', f'{A}/shrub_03__Alpha.png', 40000) if .7 < g.shape[1] / g.shape[0] < 1.3], 1.12), shrub4=green([g for g in cutouts(f'{A}/shrub_04__Alpha__diff.jpg', f'{A}/shrub_04__Alpha.png', 9000) if .3 < g.shape[1] / g.shape[0] < .7 and g.shape[0] < 1000], 1.04), nettle=[g for g in cutouts(f'{A}/nettle_plant__Alpha__diff.jpg', f'{A}/nettle_plant__Alpha.png', 9000) if .6 < g.shape[1] / g.shape[0] < 1.1], grass=[g for g in cutouts(f'{A}/grass_medium_02__Alpha__diff.jpg', f'{A}/grass_medium_02__Alpha.png', 5000) if g.shape[0] > g.shape[1] * 3 and g.shape[1] > 110 and g[:30, :, 3].sum() < 1400])
    print({k: [g.shape[:2] for g in v] for k, v in T.items()}); assert all(T.values()); old = np.asarray(Image.open(io.BytesIO(subprocess.check_output(['git', '-C', ROOT, 'show', '4ee0000:public/passo/forest/leaf_c.webp'] if False else ['git', '-C', ROOT, 'show', '41152b24:public/passo/forest/leaf_c.webp']))).convert('RGBA'), np.float32) / 255
    C = np.zeros((2048, 2048, 4), np.float32); Nn = np.zeros((2048, 2048, 3), np.float32)
    with ProcessPoolExecutor(5) as ex:
        for i, c, a, n in ex.map(build, range(16), [T] * 16):
            s = (slice(i // 4 * 512, i // 4 * 512 + 512), slice(i % 4 * 512, i % 4 * 512 + 512)); o = old[s]; w = o[..., 3] > .5; m0 = lin(o[..., :3])[w].mean(0); m1 = c[a > .5].mean(0); lum = m0.mean() / m1.mean(); hue = (m0 / m0.mean()) / (m1 / m1.mean()); c = c * lum * hue ** .45; C[s][..., :3] = srgb(np.clip(c, 0, 1)); C[s][..., 3] = a; Nn[s] = n * .5 + .5; print(i, 'cover %.2f was %.2f' % ((a > .5).mean(), w.mean()))
    Image.fromarray(np.uint8(np.clip(C, 0, 1) * 255 + .5)).save(f'{O}/leaf_c.webp', quality=88, exact=True, method=6); Image.fromarray(np.uint8(np.clip(Nn, 0, 1) * 255 + .5)).save(f'{O}/leaf_n.webp', quality=82, method=6); bg = Image.new('RGBA', (2048, 2048), (150, 170, 190, 255)); bg.alpha_composite(Image.open(f'{O}/leaf_c.webp').convert('RGBA')); bg.convert('RGB').resize((1400, 1400)).save(sys.argv[1] if len(sys.argv) > 1 else '/tmp/leaf.jpg')
if __name__ == '__main__': main()
