"""Surfaces for the Venice game: fetches CC0 scans (Poly Haven), makes the masegni paving, packs albedo + normal/rough layers."""
import os, sys, json, subprocess, concurrent.futures as cf
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '../../assets-src/venice/tex'); OUT = os.path.join(HERE, '../../assets-src/venice/surf')
os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)
N = 1024
# name: (scan, metres a tile covers)
SCANS = dict(plaster='painted_plaster_wall', worn='plastered_wall_03', brick='medieval_red_brick', istrian='worn_mossy_plasterwall', roof='clay_roof_tiles_02', planks='raw_plank_wall',
             ply='plywood', paint='distressed_painted_planks', gate='weathered_planks', shutter='green_rough_planks', pit='rough_plasterbrick_05', rust='rusty_metal_02', algae='mossy_brick',
             cloth='fabric_pattern_07', broken='rough_plaster_broken', slab='stone_pavers', patch='red_brick_plaster_patch_02')
def get(n):
    d = json.loads(subprocess.run(['curl', '-s', '-A', 'map-tool/1.0', f'https://api.polyhaven.com/files/{n}'], capture_output=True, text=True).stdout)
    for k, m in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('Displacement', 'h'), ('AO', 'a')):
        f = f'{SRC}/{n}_{m}.jpg'
        if os.path.exists(f) or k not in d: continue
        res = '2k' if '2k' in d[k] else '1k'; subprocess.run(['curl', '-s', '-A', 'map-tool/1.0', '-o', f, d[k][res]['jpg']['url']])
def im(n, m, size=N, g=False):
    a = cv2.imread(f'{SRC}/{SCANS[n]}_{m}.jpg', 0 if g else 1)
    if a is None: a = np.full((size, size) if g else (size, size, 3), 255 if m == 'a' else 128, np.uint8)
    return cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
def nrm(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-gx, gy, np.ones_like(h)]); return v / np.linalg.norm(v, axis=2, keepdims=True)
def save(name, c, n, r):
    """c: bgr 0..1 · n: unit normal (x right, y up) · r: roughness"""
    cv2.imwrite(f'{OUT}/{name}_c.png', (np.clip(c, 0, 1) * 255).astype(np.uint8))
    cv2.imwrite(f'{OUT}/{name}_n.png', (np.clip(np.dstack([r, n[..., 1] * .5 + .5, n[..., 0] * .5 + .5]), 0, 1) * 255).astype(np.uint8))   # R = nx, G = ny, B = rough
def dec(n): a = im(n, 'n')[..., ::-1] * 2 - 1; return a / np.maximum(np.linalg.norm(a, axis=2, keepdims=True), .01)
def flat(c, sig=120):
    """takes the slow light and dark out of a scan, so it does not show as a repeat"""
    b = cv2.GaussianBlur(np.tile(c, (3, 3, 1)), (0, 0), sig)[N:2 * N, N:2 * N]; return c / np.maximum(b, .02) * b.mean((0, 1))
def noise(size, cells, seed, oct=4):
    r = np.random.default_rng(seed); o = np.zeros((size, size), np.float32); a = 1; t = 0
    for k in range(oct):
        g = r.random((cells, cells)).astype(np.float32); g = np.pad(g, 3, 'wrap'); s = size // cells
        o += a * cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)[3 * s:3 * s + size, 3 * s:3 * s + size]; t += a; a *= .5; cells *= 2
    return np.clip(o / t, 0, 1)
def masegni():
    """3.2 m of Venetian street: courses of grey trachyte, worn round at the edges, no two slabs alike"""
    M = 2048; r = np.random.default_rng(7); H = np.zeros((M, M), np.float32); C = np.zeros((M, M, 3), np.float32); Rg = np.zeros((M, M), np.float32)
    sc = [cv2.resize(im(k, 'c', 2048), (M, M)) for k in ('worn', 'plaster', 'pit')]; sh = [im(k, 'h', M, True) for k in ('worn', 'plaster', 'pit')]
    sc = [c / c.mean((0, 1)) for c in sc]; wob = (noise(M, 16, 3) - .5) * 9; wob2 = (noise(M, 32, 4) - .5) * 7
    yy, xx = np.mgrid[0:M, 0:M].astype(np.float32); y = 0; rows = [231, 262, 248, 281, 239, 270, 255, 262]; rows[-1] = M - sum(rows[:-1])
    for h in rows:
        x = int(r.integers(0, 300)); x0 = x; lens = []
        while sum(lens) < M - 260: lens.append(int(r.integers(330, 640)))
        lens = np.array(lens) * M / sum(lens)
        for w in lens:
            Y = np.arange(y, y + h) % M; X = (np.arange(int(x), int(x + w))) % M; g = np.ix_(Y, X); hh, ww = len(Y), len(X)
            ly, lx = np.mgrid[0:hh, 0:ww].astype(np.float32); lx += wob[g]; ly += wob2[g]
            d = np.minimum(np.minimum(lx, ww - lx), np.minimum(ly, hh - ly)); rad = 26
            c = np.clip(d / rad, 0, 1); qx = np.minimum(lx, ww - lx); qy = np.minimum(ly, hh - ly)
            cor = np.where((qx < rad) & (qy < rad), rad - np.hypot(rad - qx, rad - qy), d); e = np.clip(cor / 15, -.4, 1)
            k = int(r.choice(3, p=[.45, .35, .2])); oy, ox = r.integers(0, M, 2); s2 = np.ix_((np.arange(hh) + oy) % M, (np.arange(ww) + ox) % M)
            tone = r.normal(1, .1); warm = r.normal(.004, .008); base = np.array([.262 - warm, .262, .264 + warm]) * tone
            C[g] = base * np.clip(sc[k][s2].mean(2, keepdims=True) * .75 + sc[k][s2] * .25, .5, 1.6) ** (1.5 if k < 2 else 1.)
            tilt = (lx / ww - .5) * r.normal(0, .12) + (ly / hh - .5) * r.normal(0, .12)
            H[g] = np.where(e > 0, 1 - (1 - e) ** 2.4, 0) + (sh[k][s2] - .5) * .32 + tilt + r.normal(0, .08); Rg[g] = np.clip(r.normal(.5, .06) + (sh[k][s2] - .5) * -.25, .25, .9)
            j = (np.clip(1 - cor / 7, 0, 1))[..., None]; C[g] = C[g] * (1 - j) + np.array([.085, .098, .105]) * j; Rg[g] = np.where(j[..., 0] > .5, .95, Rg[g])
            H[g] -= np.clip(1 - cor / 6, 0, 1) * .55
            x += w
        y += h
    st = noise(M, 8, 9, 5); C *= (.86 + .3 * st)[..., None]; gum = np.zeros((M, M), np.float32)
    for _ in range(70): cv2.circle(gum, tuple(int(v) for v in r.integers(0, M, 2)), int(r.integers(5, 13)), float(r.uniform(.2, .5)), -1)
    C *= (1 - cv2.GaussianBlur(gum, (0, 0), 1.5) * .5)[..., None]
    n = nrm(cv2.GaussianBlur(H, (0, 0), .8), 3.4); f = lambda a: cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA)
    n = f(n.astype(np.float32)); n /= np.linalg.norm(n, axis=2, keepdims=True); save('masegni', f(C) ** (1 / 1.0) * 1.0 + .06, n, f(Rg))
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(8) as e: list(e.map(get, set(SCANS.values())))
    masegni()
    if 'paving' in sys.argv: sys.exit()
    def std(out, src, sat=1., gain=1., rough=None, fl=True, up=1.):
        c = im(src, 'c'); c = flat(c) if fl else c; g = c.mean(2, keepdims=True); c = (g + (c - g) * sat) * gain; n = dec(src); n = n * [up, up, 1]; n /= np.linalg.norm(n, axis=2, keepdims=True)
        r = im(src, 'r', N, True); save(out, c * (.7 + .3 * im(src, 'a', N, True))[..., None], n, r if rough is None else np.clip(r * rough, 0, 1))
    def grey(out, src, mean=.72, con=1., up=1., hue=1.):   # to be tinted: only its light and dark is kept
        c = flat(im(src, 'c')); g = c.mean(2); g = mean + (g / g.mean() - 1) * mean * con; c2 = np.dstack([g] * 3) * np.clip(c / c.mean(2, keepdims=True) / (c.mean((0, 1)) / c.mean()), 1 - .2 * hue, 1 + .2 * hue)
        n = dec(src) * [up, up, 1]; n /= np.linalg.norm(n, axis=2, keepdims=True); save(out, c2, n, im(src, 'r', N, True))
    grey('plaster', 'plaster', .78, 1.6, 1.5); grey('worn', 'worn', .72, 1.3, 1.5); std('brick', 'brick', 1.05, 1.35, up=1.2); grey('istrian', 'istrian', .78, .55, 1., .35)
    std('roof', 'roof', .95, 1.25); std('planks', 'planks', .9, 1.15); std('ply', 'ply', .9, 1.15); grey('paint', 'paint', .75, 1.1); std('gate', 'gate', 1, 1.3); std('rust', 'rust'); std('algae', 'algae', .8, 2.2); grey('cloth', 'cloth', .8, .6)
    names = sorted(f[:-6] for f in os.listdir(OUT) if f.endswith('_c.png')); sheet = np.vstack([np.hstack([cv2.resize(cv2.imread(f'{OUT}/{n}_{m}.png'), (230, 230)) for n in names[a:a + 7]] + [np.zeros((230, 230 * (7 - len(names[a:a + 7])), 3), np.uint8)]) for a in range(0, len(names), 7) for m in 'cn'])
    cv2.imwrite(sys.argv[1] if len(sys.argv) > 1 else 'sheet.jpg', sheet); print(names)
