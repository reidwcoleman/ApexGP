"""Boats for the bay: bow toward +z, waterline at y = 0.  blender -b --python boats.py -- [name]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from hard import *
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
gel = lambda m, c='#f1f2f1', own=0: m.mat(c, PLASTIC, 0, .16, 0, own); teak = lambda m: m.mat('#b98a56', DECK, 0, .6, 0, 0); dark = lambda m, lit=0: m.mat('#0b1015', PLASTIC, .3, .05, G['cabin'] if lit else 0, 0); vinyl = lambda m, c='#eceae4': m.mat(c, CLOTH, 0, .55, 0, 0)
def plan(L, B, n, sharp=2.6, stern=.86):
    """half beam along the length, stern (0) to bow (1)"""
    s = np.linspace(0, 1, n); return s, B / 2 * np.where(s < .45, stern + (1 - stern) * np.sin(s / .45 * math.pi / 2), np.clip(1 - ((s - .45) / .55) ** sharp, 0, 1) ** .8)
def hull(m, L, B, free, bow, draft=.5, stripe=None, chine=.80, flare=.16, own=1, sharp=2.6, col='#f1f2f1', boot='#8a1f22'):
    """a planing hull: keel, chine, flared topsides with rounded sheer; returns rail points (one side) for decks and rails"""
    n = {0: 25, 1: 13, 2: 8}[m.lod]; s, b = plan(L, B, n, sharp); z = -L / 2 + s * L; sheer = free + (bow - free) * s ** 2.2; rake = np.clip((s - .7) / .3, 0, 1) ** 2; keel = -draft * (1 - np.clip((s - .6) / .4, 0, 1) ** 2.4) ; wl = b * (chine + .06) * (1 - rake * .25); ch = b * chine * (1 - rake * .45)
    rows = [(0 * b, keel, z - rake * L * .05), (ch, np.full(n, -.02) + rake * free * .35, z - rake * L * .035), (wl, .10 + rake * free * .42, z - rake * L * .03), (b * (1 - flare * .55) , sheer * .62 + .02, z - rake * L * .012), (b, sheer - .05, z), (b - .035, sheer, z)]
    for sd in (1, -1):
        P = np.stack([np.stack([sd * r[0], r[1], r[2]], 1) for r in rows], 1); m.mat(boot, PAINT, 0, .5); m.grid(P[:, :2], flip=sd > 0); gel(m, '#eceded'); m.grid(P[:, 1:3], flip=sd > 0); gel(m, col, own); m.grid(P[:, 2:5], flip=sd > 0); gel(m, '#fafafa'); m.grid(P[:, 4:], flip=sd > 0)
        if stripe: q = P[:, 3:5]; u = q[:, 0] * .45 + q[:, 1] * .55; v = q[:, 0] * .3 + q[:, 1] * .7; o = V(sd * .006, 0, 0); m.mat(stripe, PLASTIC, 0, .2); m.grid(np.stack([u + o, v + o], 1), flip=sd > 0)
    T = np.array([(r[0][0], r[1][0], -L / 2) for r in rows[1:]]); poly = [(x, y) for x, y, _ in T] + [(-x, y) for x, y, _ in T[::-1]]; gel(m, col, own); q = np.array(poly); tr = ear(q); P = np.c_[q, np.full(len(q), -L / 2)]; m.raw(P, np.repeat([[0, 0, -1.]], len(q), 0), q, tr); return z, b, sheer
def flat(m, z, b, y, inset=.05, i0=0, i1=None):
    """a deck between the sides"""
    z, b = z[i0:i1], np.maximum(b[i0:i1] - inset, 0); y = np.broadcast_to(y, z.shape) if np.ndim(y) == 0 else y[i0:i1]; P = np.stack([np.stack([-b, y, z], 1), np.stack([b, y, z], 1)], 1); m.grid(P, N=np.broadcast_to(V(0, 1, 0), P.shape), uv=np.stack([P[..., 0], P[..., 2]], 2), flip=False)
def rail(m, z, b, y, h=.65, i0=0, i1=None, wires=1, every=2, close=True):
    steel(m, '#dfe2e3', .15); z, b, y = z[i0:i1], np.maximum(b[i0:i1] - .1, .02), y[i0:i1]
    for sd in (1, -1): P = np.stack([sd * b, y + h, z], 1); m.tube(P, .016, 6, False); m.lod == 0 and wires and m.tube(P - V(0, h * .45, 0), .007, 4, False); m.lod < 2 and [m.rod(P[i] - V(0, h, 0), P[i], .012, 5, False) for i in range(0, len(P), every)]
def tier(m, z0, z1, w, y0, y1, fr=.5, br=.1, band=(.35, .8), nose=.75, lit=1, roof=.25, tum=.06, col='#f6f7f7', over=(0, 0), n=None):
    """one storey of a superstructure: rounded front, a dark window band all the way round, a roof that oversails"""
    k = {0: 9, 1: 6, 2: 4}[m.lod]; a = np.linspace(-math.pi / 2, math.pi / 2, k * 2 - 1); H = y1 - y0; Lz = z1 - z0; f = min(Lz * .5, w * nose)
    def ring(t): ww = w / 2 * (1 - tum * t); zf = z1 - fr * H * t; zb = z0 + br * H * t; front = np.stack([np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .62 * ww, np.full(len(a), y0 + H * t), zf - f + f * np.cos(a) ** .75], 1); return np.vstack([[(-ww, y0 + H * t, zb)], front, [(ww, y0 + H * t, zb)], [(-ww, y0 + H * t, zb)]])
    r = [ring(t) for t in (0, band[0], band[1], 1)]
    for i, d in enumerate((0, 1, 0)): (dark(m, lit) if d else gel(m, col)); m.grid(np.stack([r[i], r[i + 1]], 0), flip=False)
    if m.lod == 0 and Lz > 2: gel(m, col); Q = [r[1] + unit(r[1] * V(1, 0, 0) + 1e-6) * .01, r[2] + unit(r[2] * V(1, 0, 0) + 1e-6) * .01]; [m.rod(Q[0][i], Q[1][i], .022, 4, False) for i in (len(a) // 4, len(a) * 3 // 4)]; [m.rod((s * w / 2 * (1 - tum * band[0]), y0 + H * band[0], z), (s * w / 2 * (1 - tum * band[1]), y0 + H * band[1], z), .03, 4, False) for s in (-1, 1) for z in np.arange(z0 + 1.2, z1 - f, 1.5)]
    top = ring(1)[:-1]; c = np.array([(z0 + z1) / 2]); g = top.copy(); g[:, 0] *= 1 + roof / (w / 2); g[:, 2] = np.where(g[:, 2] > c, g[:, 2] + roof * 1.4 + over[1], g[:, 2] - roof - over[0]); th = max(.07, H * .055); q = np.c_[g[:, 0], -g[:, 2]]; gel(m, col); m.prism(q[::-1] if np.cross(q[1] - q[0], q[2] - q[1]) < 0 else q, th, (0, y1 + th / 2, 0), RX(-90), b=th * .3); return y1 + th
def seat(m, c, size, back=None, col='#eceae4'):
    vinyl(m, col); m.box(c, size, .04)
    if back: x, z = back; m.box((c[0], c[1] + .32, c[2] + z * size[2] / 2), (size[0], .5, .12), .04) if z else m.box((c[0] + x * size[0] / 2, c[1] + .32, c[2]), (.12, .5, size[2]), .04)
def outboard(m, x, z, y=.35, k=1., col='#e9eaea'):
    m.push((x, y, z), None, k); gel(m, col); m.box((0, .52, -.28), (.42, .5, .62), .08); m.mat('#26292c', PAINT, 0, .3); m.box((0, .24, -.28), (.44, .06, .64), .02); gel(m, '#cfd2d2'); m.box((0, -.05, -.26), (.2, .56, .3), .04); m.box((0, -.55, -.24), (.1, .6, .34), .03); m.pop()
def B(name, **meta):
    def d(f):
        if not only or any(name.startswith(o) for o in only): make(name, built(f), 3, rays=14, reach=1.2, **meta)
        return f
    return d
def fender(m, x, y, z): m.mat('#f2f2ee', PLASTIC, 0, .4); m.lathe([(0, -.3), (.08, -.28), (.1, -.2), (.1, .2), (.08, .28), (.02, .32), (0, .33)], 10, at=(x, y, z)); m.mat('#e8e4d4', CLOTH, 0, .8); m.rod((x, y + .3, z), (x * .97, y + .8, z), .008, 4, False)
@B('boat_console', L=8.6)
def _(m):  # centre console with a T-top and two outboards
    z, b, sh = hull(m, 8.2, 2.7, .82, 1.25, .5, '#1f2c38'); flat(m, z, b, sh, .02); m.c[-1][:, :3] *= .98; gel(m, '#dfe2e0'); flat(m, z, b * .84, sh + .004, .12, 1, -3); gel(m, '#fafafa'); m.box((0, 1.15, -.4), (1.0, 1.0, 1.15), .07); m.push((0, 1.95, .12), RX(-28)); m.mat('#1a242b', PLASTIC, .2, .05); m.box((0, 0, 0), (.95, .55, .02), 0); m.pop(); m.mat('#17191b', PLASTIC, 0, .3); m.push((0, 1.62, -1.0), RX(35)); m.box((0, 0, 0), (.85, .34, .05), .01); glow(m, 'screen', '#2a4a58'); m.box((0, .02, -.03), (.5, .22, .01), 0); m.pop(); steel(m); t = np.linspace(0, 6.283, 13); m.push((0, 1.5, -1.12), RX(60)); m.tube(np.stack([.18 * np.cos(t), .18 * np.sin(t), 0 * t], 1), .013, 5); m.pop()
    alu(m, '#dfe3e4', .25); [m.tube([(s * .5, .85, zz), (s * .62, 1.9, zz * .9), (s * .75, 2.72, zz * .85 - .05)], .024, 7) for s in (-1, 1) for zz in (.25, -1.25)]; m.mat('#22405c', CLOTH, 0, .7, 0, 1); m.box((0, 2.77, -.55), (1.95, .06, 2.3), .03); alu(m, '#dfe3e4', .25); [m.rod((s * .8, 2.8, -1.65), (s * .85, 3.5, -2.0), .018, 6) for s in (-1, 0, 1)]; seat(m, (0, 1.12, -2.0), (1.1, .55, .55), (0, -1)); seat(m, (0, 1.08, .6), (.85, .4, .7)); seat(m, (0, 1.0, -3.4), (1.9, .32, .5)); seat(m, (-.62, 1.12, 2.0), (.5, .3, 1.6)); seat(m, (.62, 1.12, 2.0), (.5, .3, 1.6)); [outboard(m, x, -4.15) for x in (-.4, .4)]; rail(m, z, b, sh, .28, int(len(z) * .55), None, 0); steel(m); glow(m, 'anchor'); m.lathe([(0, 2.82), (.03, 2.84), (.03, 2.9), (0, 2.92)], 6); m.lod < 2 and fender(m, 1.38, .5, -1.5)
@B('boat_bow', L=6.6)
def _(m):  # small runabout
    z, b, sh = hull(m, 6.4, 2.35, .7, .95, .4, '#c7352b'); gel(m, '#fafafa'); flat(m, z, b, sh, .02); vinyl(m, '#d8cdb8'); k = len(z); flat(m, z, b * .8, sh + .005, .1, 1, int(k * .85)); m.push((0, 1.12, .4), RX(-48)); m.mat('#1a242b', PLASTIC, .2, .05); m.box((0, .12, 0), (1.95, .5, .02), .0); m.pop(); alu(m, '#dfe3e4', .25); m.tube([(-1.0, .8, .35), (-.98, 1.3, -.02), (.98, 1.3, -.02), (1.0, .8, .35)], .018, 6); [seat(m, (x, .95, -.6), (.55, .35, .55), (0, -1), '#f2efe6') for x in (-.5, .5)]; seat(m, (0, .92, -2.3), (1.9, .35, .6), (0, -1), '#f2efe6'); [seat(m, (x, .95, 1.4), (.45, .25, 1.3), None, '#f2efe6') for x in (-.5, .5)]; alu(m, '#dfe3e4', .25); m.tube([(-1.08, .75, -1.6), (-1.0, 1.95, -1.9), (1.0, 1.95, -1.9), (1.08, .75, -1.6)], .022, 7); m.mat('#22405c', CLOTH, 0, .8, 0, 1); m.push((0, 1.98, -1.55), RX(5)); m.box((0, 0, .05), (2.0, .05, 1.5), .02); m.pop(); outboard(m, 0, -3.25, .25, .9, '#1b1d20')
@B('boat_sail', L=11)
def _(m):  # a 11 m sloop, sails furled
    L = 10.8; z, b, sh = hull(m, L, 3.4, .95, 1.25, .6, '#20344f', .72, .05, 1, 2.0, '#f5f5f3', '#16324f'); teak(m); flat(m, z, b, sh, .03); y = tier(m, -1.2, 3.0, 2.0, 1.02, 1.55, 1.8, .3, (.3, .78), .9, 1, .03, .12); gel(m, '#f1f1ee'); m.box((0, 1.05, -2.7), (2.3, .5, 2.6), .06); m.mat('#7e868c', PLASTIC, 0, .5); m.box((0, 1.31, -2.7), (1.1, .02, 2.2), 0); steel(m, '#dfe2e3', .15); t = np.linspace(0, 6.283, 17); m.tube(np.stack([.5 * np.cos(t), 1.75 + .5 * np.sin(t), 0 * t - 3.6], 1), .016, 5); m.rod((0, 1.0, -3.6), (0, 1.75, -3.6), .05, 6)
    H = 14.6; alu(m, '#cfd3d4', .3); m.lathe([(.09, 1.5), (.085, H - 2), (.06, H), (0, H + .02)], 10, at=(0, 0, 1.0), squash=(1, 1.4)); m.rod((0, 2.35, .95), (0, 2.3, -3.6), .06, 8); [m.rod((-1.05 * k, yy, 1.0), (1.05 * k, yy, 1.0), .02, 5) for yy, k in ((6.2, 1), (10.4, .75))]; m.mat('#22405c', CLOTH, 0, .85, 0, 1); q = np.linspace(0, 1, 9); m.tube(np.stack([0 * q, 2.52 + .05 * np.sin(q * 9), .8 - 4.3 * q], 1), .13 * (1 - .45 * q) + .03, 8)
    steel(m, '#c9cdcf', .3); [m.rod(a_, b_, .007, 3, False) for a_, b_ in [((0, H, 1.0), (0, 1.2, L / 2 - .15)), ((0, H, 1.0), (0, .98, -L / 2 + .1))] + [((s * 1.05, 6.2, 1.0), (s * 1.62, 1.0, .9)) for s in (-1, 1)] + [((0, H - .4, 1.0), (s * .79, 10.4, 1.0)) for s in (-1, 1)] + [((s * .79, 10.4, 1.0), (s * 1.05, 6.2, 1.0)) for s in (-1, 1)]]; m.mat('#f3f1ea', CLOTH, 0, .8); m.rod((0, 1.6, L / 2 - .3), (0, H - .8, 1.12), .05, 7); rail(m, z, b, sh, .6, 0, None, 1, 3); glow(m, 'anchor'); m.lathe([(0, H + .02), (.04, H + .05), (0, H + .14)], 6, at=(0, 0, 1.0)); m.lod < 2 and [fender(m, 1.74, .55, zz) for zz in (-2, .5)]
@B('jetski', L=3.2)
def _(m):
    z, b, sh = hull(m, 3.1, 1.15, .42, .62, .22, '#17191b', .8, .1, 1, 2.0); m.mat('#22262a', RUBBER, 0, .8); flat(m, z, b, sh, .02); gel(m, '#f1f2f1', 1); q = np.linspace(0, 1, 7); prof_ = [(-.55, .5), (-.2, .78), (.25, .86), (.6, .92), (.95, .78), (1.3, .6)]; g = []
    for zz, h in prof_: w = .30 * (1 - .35 * abs(zz - .4)); g.append([(math.sin(a) * w, .42 + (h - .42) * math.cos(a) ** .6 if abs(a) < 1.57 else .42, zz) for a in np.linspace(-1.57, 1.57, 9)])
    m.grid(g, flip=True); m.mat('#1b1d20', CLOTH, 0, .5); m.box((0, .78, -.62), (.36, .22, 1.35), .08); m.box((0, .95, -1.0), (.34, .12, .5), .05); m.mat('#1b1d20', RUBBER, 0, .6); m.rod((-.38, 1.05, .28), (.38, 1.05, .28), .022, 7); m.box((0, 1.0, .36), (.24, .1, .18), .03); [m.box((s * .3, .98, .5), (.12, .08, .04), .01) for s in (-1, 1)]
def yacht(m, L, W, free, bow, tiers, stripe=None, own=1):
    z, b, sh = hull(m, L, W, free, bow, 1.0, stripe, .84, .12, own, 2.3); teak(m); flat(m, z, b, sh - .12, .06); gel(m, '#fafafa'); n = len(z)
    if m.lod < 2: dark(m, 1); [m.box((s * (np.interp(-L / 2 + L * t, z, b) * (.955)), np.interp(-L / 2 + L * t, z, sh) * .60, -L / 2 + L * t), (.07, free * .20, L * .055), .02) for s in (-1, 1) for t in np.arange(.22, .72, .085)]
    y = sh[0] - .12; tops = []
    for (z0, z1, w, h, fr, over) in tiers: yy = max(y, np.interp((z0 + z1) / 2 * L, z, sh) - .12) if not tops else y; y = tier(m, z0 * L, z1 * L, w * W, yy, yy + h, fr, .05, (.32, .86), .8, 1, .22, .07, over=over); tops.append((z0 * L, z1 * L, w * W, y, over))
    rail(m, z, b, sh, .75, int(n * .45), None, 1, 2 if L > 20 else 3); return z, b, sh, tops
def mast(m, y, z, k=1.):
    gel(m, '#fafafa'); m.push((0, y, z), None, k); m.prism([(-.9, 0), (.5, 0), (-.05, 1.3), (-.55, 1.3)], .12, (-.95, 0, 0), RY(-90), b=.02); m.prism([(-.9, 0), (.5, 0), (-.05, 1.3), (-.55, 1.3)], .12, (.95, 0, 0), RY(-90), b=.02); m.box((0, 1.33, -.3), (2.1, .12, .6), .04); m.lathe([(.1, 1.38), (.1, 1.55), (0, 1.56)], 10, at=(0, 0, -.3)); m.box((0, 1.62, -.3), (1.3, .1, .14), .03); [m.lathe([(0, 1.36), (.2, 1.42), (.24, 1.56), (.17, 1.72), (0, 1.8)], 14, at=(x, 0, -.3)) for x in (-.75, .75)]; steel(m); [m.rod((x, 1.4, -.45), (x * 1.1, 3.0, -.6), .012, 4) for x in (-.5, .5)]; glow(m, 'anchor'); m.lathe([(0, 1.9), (.04, 1.94), (0, 2.02)], 6, at=(0, 0, -.3)); m.pop()
def aft(m, L, W, y, z0, name):
    """swim platform, stairs, name on the transom, sun pads, table"""
    teak(m); m.box((0, .38, -L / 2 - L * .03), (W * .82, .1, L * .07), .03); picture(m, UV(name), rect(W * .34, W * .053), (0, y * .62, -L / 2 - .012), RY(180)); seat(m, (0, y + .22, z0), (W * .5, .42, .8), (0, -1)); m.mat('#c59b6a', WOOD, 0, .3); m.box((0, y + .7, z0 + 1.15), (W * .32, .05, .75), .01); steel(m); m.rod((0, y, z0 + 1.15), (0, y + .7, z0 + 1.15), .05, 6); glow(m, 'pool'); [m.box((x * W, .0, -L / 2 - .02), (.3, .12, .03), .01) for x in (-.28, 0, .28)]
def lights(m, L, W, y): glow(m, 'navgreen'); m.box((-W * .3, y, L * .22), (.05, .1, .18), .01); glow(m, 'navred'); m.box((W * .3, y, L * .22), (.05, .1, .18), .01)
@B('yacht_s', L=14)
def _(m):  # 14 m sport cruiser
    L, W = 13.6, 4.2; z, b, sh, t = yacht(m, L, W, 1.35, 1.95, [(-.20, .20, .76, 1.25, 1.35, (1.3, 0))], '#1a2733'); aft(m, L, W, sh[0] - .12, -5.6, 'boat1'); vinyl(m); m.box((0, np.interp(3.6, z, sh) + .02, 3.8), (1.9, .16, 2.0), .06); y = t[0][3]; mast(m, y, -1.6, .62); m.push((0, y + .22, .35), RX(-40)); m.mat('#1a242b', PLASTIC, .2, .05); m.box((0, 0, 0), (2.0, .5, .02), 0); m.pop(); seat(m, (0, y + .25, -.7), (1.6, .3, .6), (0, -1)); lights(m, L, W, 2.4); m.lod < 2 and [fender(m, W / 2 + .06, .9, zz) for zz in (-3.5, -1, 1.5)]
@B('yacht_m', L=22)
def _(m):  # 22 m flybridge motor yacht
    L, W = 21.6, 5.6; z, b, sh, t = yacht(m, L, W, 1.9, 2.9, [(-.24, .20, .78, 1.95, 1.0, (2.6, .2)), (-.12, .08, .60, 1.0, 1.0, (3.2, 0))], None); aft(m, L, W, sh[0] - .12, -9.2, 'boat3'); vinyl(m); m.box((0, np.interp(6.4, z, sh) + .05, 6.4), (2.8, .2, 2.4), .08); y = t[1][3]; mast(m, y, -.8, .95); y0 = t[0][3]; steel(m, '#dfe2e3', .15); w = 4.4; P = [(-w / 2, y0 + .8, -2), (-w / 2, y0 + .8, -7.9), (w / 2, y0 + .8, -7.9), (w / 2, y0 + .8, -2)]; m.tube(P, .02, 6); [m.rod((p[0], y0, p[2]), p, .015, 5) for p in P]; seat(m, (-1.2, y0 + .25, -5.2), (1.2, .4, 2.4)); seat(m, (1.1, y0 + .25, -6.8), (1.6, .4, 1.2)); lights(m, L, W, 4.2); m.lod < 2 and [fender(m, W / 2 + .1, 1.0, zz) for zz in (-6, -2, 2)]
@B('yacht_l', L=38)
def _(m):  # 38 m superyacht, three decks
    L, W = 37.5, 7.8; z, b, sh, t = yacht(m, L, W, 2.6, 4.4, [(-.28, .22, .84, 2.5, .8, (4.2, .3)), (-.20, .13, .70, 2.3, .9, (4.8, .3)), (-.08, .03, .50, 1.9, .9, (4.5, .2))], None); aft(m, L, W, sh[0] - .12, -16.4, 'boat3'); y = t[2][3]; mast(m, y, -2.4, 1.35)
    for i, (y0, za, zb, w) in enumerate(((t[0][3], -14.4, -7.6, 6.4), (t[1][3], -12.0, -3.2, 5.2))): steel(m, '#dfe2e3', .15); P = [(-w / 2, y0 + .95, zb), (-w / 2, y0 + .95, za), (w / 2, y0 + .95, za), (w / 2, y0 + .95, zb)]; m.tube(P, .022, 6); m.lod == 0 and [m.rod((x, y0, q), (x, y0 + .95, q), .014, 4) for x in (-w / 2, w / 2) for q in np.linspace(za, zb, 7)]; pane(m, '#9fc4c4'); [m.box((s * w / 2, y0 + .45, (za + zb) / 2), (.012, .8, zb - za), 0) for s in (-1, 1)]; teak(m); m.box((0, y0 + .012, (za + zb) / 2), (w - .1, .02, zb - za), 0); seat(m, (0, y0 + .28, za + 1.0), (w * .6, .45, 1.0), (0, -1)); [seat(m, (s * 1.3, y0 + .28, za + 3.2), (1.0, .35, 1.9)) for s in (-1, 1)]
    vinyl(m); m.box((0, np.interp(11.5, z, sh) + .05, 11.2), (3.6, .28, 2.6), .08); lights(m, L, W, 6.6); gel(m, '#e9eaea'); m.push((0, np.interp(14, z, sh) + .1, 14.2), RY(90)); m.box((0, .3, 0), (1.6, .5, .9), .15); m.pop(); m.lod < 2 and [fender(m, W / 2 + .12, 1.4, zz) for zz in (-10, -5, 0, 5)]
