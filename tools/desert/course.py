"""The desert trail as numbers: its line on the ground, how it falls, and every jump worked out from the speed a rider brings to it.
A take-off sends the bike off along an arc; the landing is laid where that arc comes down, sloping the way it comes down.
Writes public/desert/course.json and strip.binz (the ground each side of the line), which the physics rides and Blender models."""
import json, os, gzip, sys
import numpy as np
H = os.path.dirname(os.path.abspath(__file__)); OUT = H + '/../../public/desert/'; B = H + '/../../assets-src/desert/build/'
DS, W, DD = .2, 6., .3; G = 9.81; rad, deg = np.radians, np.degrees; ND = int(round(2 * W / DD)) + 1; D = np.linspace(W, -W, ND)     # from left (+) to right
DIRT, SAND, ROCK, WOOD = 6, 7, 8, 1
def noise1(n, cell, seed): r = np.random.default_rng(seed); k = int(n * DS / cell) + 4; g = r.normal(0, 1, k); x = np.arange(n) * DS / cell; i = x.astype(int); t = x - i; t = t * t * (3 - 2 * t); return g[i] * (1 - t) + g[i + 1] * t
class Trail:
    def __init__(s):
        s.a = []; s.k = []; s.v = 0.; s.vs = []; s.z = []; s.zz = 0.; s.kind = []; s.kw = []; s.tw = []; s.sl = []; s.sr = []; s.bank = []; s.jumps = []; s.marks = []; s.air = []
        s.st = dict(kind=DIRT, kw=1.7, tw=1.8, sl=.0, sr=.0); s.R = 1e9; s.P = 800
    n = property(lambda s: len(s.a)); S = property(lambda s: len(s.a) * DS)
    def put(s, ang, z=None, air=False, v=None):
        if z is None: s.zz += np.tan(ang) * DS; z = s.zz
        else: s.zz = z
        s.a.append(ang); s.z.append(z); s.k.append(0 if abs(s.R) > 1e8 else 1 / s.R); s.air.append(air)
        if v is None:
            v2 = s.v ** 2 + 2 * DS / np.cos(ang) * (-G * np.sin(ang) - .020 * G - .0032 * s.v ** 2 + s.P / 89 / max(s.v, 2.5) * np.clip((17.5 - s.v) / 4, 0, 1)); s.v = np.sqrt(max(v2, 1.)); 
            if abs(s.R) < 1e8: s.v = min(s.v, np.sqrt(abs(s.R) * G * (1.05 + .55 * min(1, abs(s.B) / 1.2))))
        else: s.v = v
        s.vs.append(s.v)
        for k in ('kind', 'kw', 'tw', 'sl', 'sr'): getattr(s, k).append(s.st[k])
        s.bank.append(s.B)
    B = 0.
    def set(s, **k): s.st.update(k); return s
    def mark(s, name): s.marks.append((s.S, name)); return s
    def go(s, L, a=None):
        """on at an angle (degrees, down is minus)"""
        if a is not None: s.to(a)
        for _ in range(int(round(L / DS))): s.put(s.a[-1])
        return s
    def to(s, a, R=None):
        a = rad(a); a0 = s.a[-1] if s.a else a; R = R or (14. if a > a0 else 42.); n = max(1, int(round(abs(a - a0) * R / DS)))
        for i in range(n): s.put(a0 + (a - a0) * (i + 1) / n)
        return s
    def turn(s, ang, R, bank=1.2, a=-5.):
        """+ is to the left; the outside is banked up"""
        L = rad(abs(ang)) * R; s.to(a); n = int(round(L / DS)); a0 = s.a[-1]
        for i in range(n):
            t = i / n; e = np.clip(min(t, 1 - t) * L / 5., 0, 1); e = e * e * (3 - 2 * e); s.R = np.sign(ang) * R / max(e, .15); s.B = -np.sign(ang) * bank * e; s.put(a0)
        s.R = 1e9; s.B = 0.; return s
    def jump(s, th, name, drop=0., fill='table', R=9., depth=1.5, wood=False, short=.84, after=-6., soft=5., steep=-34, long=1.15, out=17.):
        """th: angle of the lip. drop: how far below the lip the landing starts. short: the share of the speed that still just gets there"""
        k0 = dict(s.st)
        if wood: s.st.update(kind=WOOD, kw=1.35)
        s.to(th, R); [s.put(s.a[-1]) for _ in range(3)]; s.st.update(k0); x0, z0, v = s.S, s.zz, s.v; e = rad(th) - .03      # (the bike leaves a touch flatter than the lip)
        def arc(v, t): return v * np.cos(e) * t - .0016 * v * v * np.cos(e) * t * t, v * np.sin(e) * t - G / 2 * t * t
        t = np.linspace(0, 5, 5001); xs, zs = arc(v * short, t); i = np.argmax((zs < -drop) & (t > v * short * np.sin(max(e, 0)) / G)); X, ts = xs[i], t[i]; x1, z1 = arc(v, t)
        fall = lambda u: np.arctan2(v * u * np.sin(e) - G * t, v * u * np.cos(e)); phi = fall(.93)[i] + rad(soft); phi = max(phi, rad(-41)); n = int(round(X / DS)); X = n * DS
        lay = lambda x: max(np.interp(x, x1, fall(1.)) + rad(soft + 3.5), rad(steep)); gx = np.arange(0, 70, DS); ga = np.array([min(phi, lay(X + g)) for g in gx]); gz = -drop + np.cumsum(np.tan(ga)) * DS; land = lambda x: np.interp(x - X, gx, gz)      # it steepens as the arc does, so nobody comes down flat
        # how long the landing must be for somebody a fifth faster
        x2, z2 = arc(v * long, t); j = np.argmax((x2 > X) & (z2 < land(x2))); L = max(6., x2[j] - X + 2.); j1 = np.argmax((x1 > X) & (z1 < land(x1)))
        pe = float(np.interp(x1[j1] - X, gx, ga)); dv = np.hypot(v * np.cos(e), v * np.sin(e) - G * t[j1]) * np.sin(abs(fall(1.)[j1] - pe)); s.jumps.append(dict(name=name, s=round(x0, 1), lip=th, v=round(v, 1), gap=round(X, 1), drop=drop, at=round(x0 + x1[j1], 1), air=round(float(t[j1]), 2), slope=round(float(deg(pe)), 1), hit=round(float(dv), 1), high=round(float(z1.max()), 1), end=round(x0 + X + L, 1), fill=fill))
        vh = v * np.cos(e)
        for q in range(1, n + 1):
            u = q / n; ln = -drop * u
            if fill == 'table': face = min(1, q * DS / .9); h = ln - .32 * face * (1 - u) ** .5 * (1 if u < .97 else 0)
            elif fill == 'deck': h = ln - .30 * min(1, q * DS / .4) * (1 - u) - depth * np.sin(np.pi * u) ** .5 * 0
            else: d_ = min(1, u * X / 1.6) * min(1, (1 - u) * X / 2.4); d_ = d_ * d_ * (3 - 2 * d_); h = ln - depth * d_
            s.put(phi if u == 1 else 0, z0 + h, True, vh)
        s.a[-1] = phi; s.v = np.hypot(vh, vh * np.tan(phi)) * .985
        m = int(round(L / DS)); [s.put(ga[q]) for q in range(m)]; s.to(after, out); return s
def build():
    t = Trail(); t.v = 1.
    t.set(kind=WOOD, kw=1.8, tw=1.9, sl=-.25, sr=-.25).mark('The mesa'); t.go(5.6, 0); t.to(-30, 7); t.go(8); t.to(-4, 11); t.set(kind=DIRT, kw=1.7, sl=.1, sr=.1); t.go(10)
    t.jump(27, 'First table', drop=.3, R=9, after=0); t.go(16, 1)
    t.set(sl=.35, sr=-.25).turn(-75, 17, 1.6, -4).go(12, -5)
    t.mark('The ledge').set(kind=ROCK, sl=.2, sr=-.6); t.jump(5, 'The ledge', drop=5.5, fill='gap', depth=.1, R=16, after=2, steep=-32); t.set(kind=DIRT, sl=.1, sr=.1); t.go(20, 4)
    t.mark('Switchbacks').set(sl=.0, sr=.4).turn(150, 13.5, 2.0, -3).go(14, -5).set(sl=.4, sr=.0).turn(-150, 13.5, 2.0, -3).go(12, -6)
    t.jump(28, 'Hopper', drop=.9, R=8.5, after=0); t.go(16, 1)
    t.mark('The spine').set(kind=ROCK, kw=1.6, tw=1.75, sl=-1.25, sr=-1.25).turn(22, 62, 0, -2).turn(-36, 58, 0, -3).to(4, 20).to(-6, 24).turn(20, 62, 0, -3).set(kind=DIRT, kw=1.7, tw=1.8)
    t.jump(10, 'Off the spine', drop=4., fill='gap', depth=1.2, R=12, after=0, steep=-31); t.set(sl=.1, sr=.1); t.go(12, 2)
    t.mark('Canyon gap').turn(-40, 34, 1., -3).go(26, -11).set(sl=-.2, sr=-.2); t.go(3, -4); t.jump(28, 'Canyon gap', drop=2.2, fill='gap', depth=26., R=12.5, wood=True, short=.86, after=2, soft=2.5, steep=-37, long=1.22, out=24.); t.set(sl=.1, sr=.15); t.go(26, 4)
    t.set(sl=.5, sr=.1).turn(105, 21, 2.2, -2).go(12, -3)
    t.mark('The slot').set(kind=SAND, kw=1.2, tw=2.1, sl=9, sr=9); t.go(4, -4); t.set(kind=ROCK, kw=1.9); [t.turn(a, R, 1.0, -4) for a, R in ((-52, 17), (64, 15.5), (-58, 16))]; t.jump(17, 'In the slot', drop=.5, R=9, after=-3, steep=-24); [t.turn(a, R, 1.0, -4) for a, R in ((46, 18), (-50, 17), (40, 19))]; t.go(5)
    t.set(kind=DIRT, kw=1.7, tw=1.8, sl=.1, sr=.1); t.go(12, -7)
    t.mark('The line'); t.go(6, -5); t.jump(33, 'One', drop=.3, R=9, after=7, steep=-30, short=.87); t.go(12); t.jump(36, 'Two', drop=.3, R=10, after=8, steep=-31, short=.87); t.go(16); t.jump(36, 'Three', drop=.7, R=11, after=6, steep=-34, short=.85, long=1.18); t.go(24, 5)
    t.set(sl=.3, sr=-.1).turn(-128, 23, 2.4, -2).go(12, -5)
    t.jump(20, 'Step down', drop=4., fill='gap', depth=.6, R=10, wood=True, after=2); t.go(20, 3).set(sl=.1, sr=.4).turn(70, 24, 1.9, -3)
    t.mark('The arch').go(30, -7).set(sl=-.1, sr=-.1); t.go(13, -17); t.go(2, -5)
    t.jump(27, 'The big one', drop=5., fill='gap', depth=8., R=13, wood=True, short=.86, after=0, soft=2., steep=-39, long=1.22, out=26.); t.go(24, 1).mark('Finish'); fin = t.S; t.go(52, 0); return t, fin
def line(t):
    """the heading turned into a line on the ground"""
    k = np.convolve(np.pad(np.array(t.k), 10, 'edge'), np.ones(21) / 21, 'valid'); h = np.cumsum(k) * DS + rad(90); z = np.array(t.z); ca = 1.; x = np.cumsum(np.cos(h)) * DS * ca; y = np.cumsum(np.sin(h)) * DS * ca; return np.c_[x, y], h
def smooth(a, w): n = max(1, int(w / DS)) | 1; return np.convolve(np.pad(np.asarray(a, float), n // 2, 'edge'), np.ones(n) / n, 'valid')
def section(t):
    """the ground from side to side: tread, berms, what lies beyond"""
    n = t.n; z = np.array(t.z); air = np.array(t.air); tw = smooth(t.tw, 4); sl, sr = smooth(t.sl, 9), smooth(t.sr, 9); bank = smooth(t.bank, 2); o = np.zeros((n, ND)); rng = np.random.default_rng(5)
    from scipy.ndimage import gaussian_filter as gf
    nz = gf(rng.normal(0, 1, (n, ND)), (4, 2)); nz /= nz.std(); nf = gf(rng.normal(0, 1, (n, ND)), (1.5, .8)); nf /= nf.std(); slot = np.clip((np.maximum(sl, sr) - 1) / 6, 0, 1)
    for j, d in enumerate(D):
        a = abs(d); side = sl if d > 0 else sr; u = np.clip(a - tw, 0, None); out = np.clip(u / 1.5, 0, 1); b = np.where(bank * d > 0, np.abs(bank) * np.clip((a - .1) / 3.0, 0, 1.45) ** 1.7, -np.abs(bank) * .12 * np.clip(a / 2, 0, 1)); lip = np.where(bank * d > 0, np.clip((a - 4.7) / 1.2, 0, 1), 0); b = b * (1 - lip) + lip * np.abs(bank) * .55
        s_ = np.where(side > 1, 0, side); o[:, j] = b + s_ * u * np.where(side < -1, 1 + .25 * u, 1) + out * (.10 * nz[:, j] + .03 * nf[:, j]) * (1 - .93 * np.clip(np.abs(bank) / .5, 0, 1)) - .035 * np.exp(-(a / .7) ** 2); wl = np.clip((a - 2.95 - .22 * np.sin(np.arange(n) * DS * .37 + d) - .10 * nz[:, j]) / .9, 0, 1); o[:, j] += slot * 9.5 * wl ** .7
        o[:, j] += (1 - out) * .008 * nf[:, j] * (np.array(t.kind) != WOOD)
    for jp in t.jumps:      # beside a gap the ground is as far down as in it; beside a table it falls away like a built mound
        a, b = int(jp['s'] / DS), int(jp['s'] / DS + jp['gap'] / DS); i0 = max(0, a - 40); i1 = min(n, int(jp['end'] / DS)); base = np.interp(np.arange(i0, i1), [i0, i1 - 1], [z[i0], z[i1 - 1]]); hgt = np.clip(z[i0:i1] - base, 0, 6)
        if jp['fill'] == 'table' or jp['name'] in ('Step down',):
            for j, d in enumerate(D): u = np.clip((abs(d) - tw[i0:i1] - .15) / 2.6, 0, 1); o[i0:i1, j] -= (hgt * u * u * (3 - 2 * u)) * (1 - slot[i0:i1])
        pass
    return o
def write():
    t, fin = build(); p, h = line(t); o = section(t); z = np.array(t.z); z0 = z.min(); n = t.n; ho = np.clip(np.round(o * 500), -32767, 32767).astype(np.int16)      # 2 mm
    q = slice(0, n, 1); st = 2.5 * DS; L = p[::1]
    # the line at every half metre
    m = int((n - 1) * DS / .5) + 1; si = np.arange(m) * .5 / DS; X = np.interp(si, np.arange(n), p[:, 0]); Y = np.interp(si, np.arange(n), p[:, 1]); tw = np.array(t.tw); slot = np.array(t.sl) > 1
    walls = []; nrm = np.c_[-np.sin(h), np.cos(h)]
    for sd in (1, -1):
        for i in range(0, n - 10, 10):
            if slot[i] and slot[i + 10]: a = p[i] + nrm[i] * sd * 2.45; b = p[i + 10] + nrm[i + 10] * sd * 2.45; walls.append([round(float(v), 3) for v in (a[0], -a[1], b[0], -b[1])] + [round(float(z[i] + 8), 1), 0])
    ck = [round(s, 1) for s, _ in t.marks[1:]]; names = [q for _, q in t.marks]
    back = [1.5] + [round(s + d, 1) for s, d in ((j['s'] - 0, 0) for j in [])]
    J = dict(step=.5, ds=DS, line=[[round(float(a), 3), round(float(-b), 3)] for a, b in zip(X, Y)], left=[2.6] * m, right=[2.6] * m, base=[round(float(v), 3) for v in z], top=[], dl=[], dr=[], surf=t.kind, bank=[round(float(v), 2) for v in t.bank], wet=[], walls=walls, check=ck[:-1] + [round(fin, 1)][:0], finish=round(fin, 1), roof=0, help=.8, edge=5.7,
             kw=[round(float(v), 2) for v in smooth(t.kw, 1.)], strip=dict(w=W, dd=DD, nd=ND), names=names, jumps=t.jumps, pace=[round(float(v), 1) for v in t.vs[::5]])
    os.makedirs(OUT, exist_ok=True); os.makedirs(B, exist_ok=True); json.dump(J, open(OUT + 'course.json', 'w'), separators=(',', ':')); d = np.diff(ho, axis=0, prepend=np.zeros((1, ND), np.int16)).astype(np.int16)
    open(OUT + 'strip.binz', 'wb').write(gzip.compress(d.T.tobytes(), 9, mtime=0)); np.savez(B + 'course.npz', p=p, h=h, z=z, o=o, kind=np.array(t.kind), kw=smooth(t.kw, 1.), tw=np.array(t.tw), sl=np.array(t.sl), sr=np.array(t.sr), bank=np.array(t.bank), air=np.array(t.air), fin=fin, jumps=json.dumps(t.jumps), marks=json.dumps(t.marks), v=np.array(t.vs))
    print('long', round((n - 1) * DS), 'finish', round(fin), 'drop', round(z[0] - z[-1]), 'm  time about', round(sum(DS / max(v, 1) for v in t.vs)), 's ', os.path.getsize(OUT + 'strip.binz') // 1024, 'KB strip'); [print('  ', *(f'{k} {v}' for k, v in j.items())) for j in t.jumps]; return t, p, z, o
if __name__ == '__main__':
    t, p, z, o = write()
    if '--plot' in sys.argv:
        import cv2; M = 900; im = np.full((M + 260, M, 3), 245, np.uint8); lo, hi = p.min(0) - 20, p.max(0) + 20; sc = M / max(hi - lo); q = ((p - lo) * sc).astype(int); q[:, 1] = M - q[:, 1] - int(M - (hi - lo)[1] * sc)
        for i in range(0, len(q) - 5, 5): f = i / len(q); cv2.line(im, tuple(map(int, q[i])), tuple(map(int, q[i + 5])), (int(40 + 200 * f), 60, int(220 - 180 * f)), max(1, int(3.6 * sc)))
        for s, nme in t.marks: i = int(s / DS); cv2.putText(im, nme, tuple(map(int, q[i] + 6)), 0, .45, (0, 0, 0), 1)
        zx = (np.arange(len(z)) / len(z) * M).astype(int); zy = (M + 250 - (z - z.min()) / np.ptp(z) * 230).astype(int); [cv2.line(im, (int(a), int(b)), (int(c), int(d)), (30, 60, 180), 1) for a, b, c, d in zip(zx, zy, zx[1:], zy[1:])]; cv2.imwrite(sys.argv[-1], im)
