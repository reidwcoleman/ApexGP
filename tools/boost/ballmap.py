# The ball's surface, worked out from pictures of the real game's (its layout and proportions measured, nothing of
# its files used): three stitched panels round the middle, three dark mesh bands between them with a light in a
# four-winged bracket on each, a three-armed bracket round a light at either pole.
#   python3 tools/boost/ballmap.py <folder> [size]     ->  <folder>/ball_n.png, ball_c.png, then
#   cwebp -q 88 -m 6 ball_n.png -o public/boost/ball_n.webp   (and ball_c, both; _s at half size for Chromebook mode)
# Everything repeats: a sixth of the way round, top half, folded over itself (render/ball.ts folds the same way), so
# the picture is only that piece: corners at the middle of a panel, the middle of a band, and the pole.
# n: which way the surface faces (the ball's own axes). c: red how pale (square root), green shade in the hollows,
# blue how far it stands out (0.5 = the ball's radius, +- 0.05 of it).
import sys
import numpy as np
from PIL import Image
OUT, N = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024
S3 = 3 ** 0.5 / 2
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t
smax = lambda a, b, k: (lambda h: mix(b, a, h) + k * h * (1 - h))(np.clip(0.5 + 0.5 * (a - b) / k, 0, 1))
on = lambda sd, w=0.004: 1 - st(-w, w, sd)                       # inside a shape
bevel = lambda sd, w: st(0, w, -sd)                              # up from its edge


def hexes(x, y, p):
    """how far from the nearest cell's wall, cells p apart, the same six ways round about 0, 0"""
    s = np.stack([x / p, y / p / (2 * S3)])
    a = np.stack([(s[0] - np.round(s[0])), (s[1] - np.round(s[1])) * 2 * S3])
    b = np.stack([(s[0] - 0.5 - np.round(s[0] - 0.5)), (s[1] - 0.5 - np.round(s[1] - 0.5)) * 2 * S3])
    m = np.where((a ** 2).sum(0) < (b ** 2).sum(0), a, b)
    m = np.abs(m)
    return (0.5 - np.maximum(m[0], m[0] * 0.5 + m[1] * S3)) * p


def poly(px, py, pts):
    """signed distance to a polygon"""
    d, s = np.full_like(px, 9.0), np.ones_like(px)
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        ex, ey, wx, wy = bx - ax, by - ay, px - ax, py - ay
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c1, c2, c3 = py >= ay, py < by, ex * wy > ey * wx
        s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)


rng = np.random.default_rng(4)
G3 = rng.random((32, 32, 32)).astype(np.float32)


def noise(P, f):
    q = P * f + 100
    i = np.floor(q).astype(int)
    t = (lambda u: u * u * (3 - 2 * u))(q - i)
    v = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                v = v + G3[(i[0] + a) % 32, (i[1] + b) % 32, (i[2] + c) % 32] * (t[0] if a else 1 - t[0]) * (t[1] if b else 1 - t[1]) * (t[2] if c else 1 - t[2])
    return v


def fold(d):
    x, y, z = d[0], np.abs(d[1]), np.abs(d[2])
    k = np.minimum(S3 * x * -1 * -1 - 0.5 * y, 0)               # (over the line 60 degrees round)
    x, y = x - 2 * k * S3, y + 2 * k * 0.5
    return np.stack([x, np.abs(y), z])


def surface(d, paint=False):
    """how far out the surface stands at d (a share of the radius); its paleness too"""
    d = fold(d / np.sqrt((d ** 2).sum(0)))
    x, y, z = d
    r = np.sqrt(x * x + y * y)
    a, b = x, y                                                    # along the arm (over a panel's middle), and off it
    p, a2 = np.abs(S3 * x - 0.5 * y), 0.5 * x + S3 * y             # off the band's middle, and out toward it
    q = z
    phi = np.arctan2(y, x)
    grain = noise(d, 70) * 0.5 + noise(d, 31) * 0.5 - 0.5
    # the dark leather everything's let into
    h = -0.013 + 0.0012 * grain
    c = 0.088 + 0.03 * grain

    def lay(m, hh, cc):
        nonlocal h, c
        h, c = mix(h, hh, m), mix(c, cc, m)
    # ---- the stitched panels
    w = 0.525 - 0.165 * (np.abs(z) / 0.69) ** 2.2
    top = 0.695 - 0.30 * y * y - 0.055 * np.exp(-(y / 0.085) ** 4)
    sp = np.where(x > 0.2, smax(y - w, (z - top) * 0.95, 0.07), 0.5)
    h = h + 0.007 * np.exp(-((sp - 0.026) / 0.009) ** 2)           # (piping round it)
    h = h - 0.006 * np.exp(-((sp - 0.007) / 0.006) ** 2)
    row = np.floor((z + 0.1) / 0.2)
    f = (z + 0.1) / 0.2 - row                                      # (0 at a seam, 1 at the next one up)
    e = np.minimum(f, 1 - f) * 0.2
    body = z < 0.585
    puff = np.where(body, 0.0055 * (1 - np.exp(-e / 0.022)), 0.004)
    seam = np.where(body, np.exp(-((e - 0.0065) / 0.0032) ** 2), 0)
    u = y / 0.185 + 0.5 * (row % 2)
    wv = np.sin(2 * np.pi * u)
    wave = 0.5 + 0.38 * np.tanh(2.4 * wv) / np.tanh(2.4)
    slope = np.sqrt(1 + (0.38 * 2.4 / np.tanh(2.4) * (1 - np.tanh(2.4 * wv) ** 2) * 2 * np.pi * np.cos(2 * np.pi * u) / 0.185 * 0.2) ** 2)
    curl = np.where(body, np.exp(-((f - wave) * 0.2 / slope / 0.0042) ** 2) * st(0.012, 0.03, e), 0)
    k = (np.abs(((y / 0.185 + 0.25) % 0.5) - 0.25) * 0.185)
    tick = np.where(body, np.exp(-((np.abs(k - 0.012)) / 0.0032) ** 2) * (1 - st(0.017, 0.022, e)), 0)
    lip = np.exp(-((z - 0.60 + 0.12 * y * y) / 0.006) ** 2)
    hp = 0.0 + puff - 0.0075 * seam - 0.0034 * curl - 0.004 * tick - 0.010 * lip + 0.0006 * grain - 0.024 * np.exp(sp / 0.02) * (sp < 0) - 0.024 * (sp >= 0)
    cp = 0.31 * (1 + 0.12 * grain) * (1 - 0.42 * seam) * (1 - 0.2 * curl) * (1 - 0.4 * tick) * (1 - 0.5 * lip) * mix(0.55, 1, st(0, 0.045, -sp)) * (0.93 + 0.14 * noise(d, 5))
    lay(on(sp, 0.003), hp, cp)
    # the buckle where the frame comes down over a panel's end
    bk = np.maximum(np.abs(y) - 0.034, np.abs(z - 0.713) - 0.036)
    lay(on(bk), -0.004 + 0.007 * bevel(bk, 0.008), 0.11)
    bk2 = np.maximum(np.abs(y) - 0.014, np.abs(z - 0.713) - 0.021)
    lay(on(bk2), -0.014, 0.03)
    # ---- mesh: on the bands, and round the poles
    ms = smax(smax(p - 0.36, q - 0.62, 0.03), (p + 0.75 * q - 0.735) * 0.8, 0.05)
    ms = np.where(a2 > 0.2, ms, 0.5)
    rp = 0.635 + 0.075 * (1 - np.cos(3 * phi)) / 2
    mp = r - rp
    mp = np.where(z > 0.4, mp, 0.5)
    eq = np.sqrt(np.maximum(2 - 2 * z, 0)) / np.maximum(r, 1e-6)
    for m, hx in ((ms, hexes(q, np.arcsin(np.clip(p, 0, 1)), 0.052)), (mp, hexes(x * eq, y * eq, 0.052))):
        web = 1 - st(0.004, 0.0105, hx)
        lay(on(m), -0.026 + 0.010 * web - 0.004 * np.exp(m / 0.012), (0.05 + 0.085 * web) * mix(0.6, 1, st(0, 0.03, -m)))
        h = h + 0.0065 * np.exp(-((m - 0.014) / 0.007) ** 2)
    pole = z > 0.4
    # ---- the poles: three arms, pale plates between them, the light in its housing
    wa = 0.070 + 0.034 * np.clip((a - 0.17) / 0.46, 0, 1)
    arm = np.where(pole, smax(smax(b - wa, a - 0.635, 0.03), 0.15 - a, 0.01), 0.5)
    ro = 0.485 + 0.145 * st(0.02, 0.26, p)
    plate = np.where(pole, smax(smax(0.036 - arm, 0.305 - r, 0.02), r - ro, 0.035), 0.5)
    cut = np.exp(-((p - 0.165 - 0.25 * (a2 - 0.4)) / 0.0042) ** 2) + 0.6 * np.exp(-((r - ro + 0.055) / 0.004) ** 2) * (p < 0.16)
    lay(on(plate), -0.012 + 0.033 * bevel(plate, 0.026) - 0.006 * cut, 0.31 * (1 + 0.1 * grain) * (1 - 0.45 * cut) * mix(0.6, 1, bevel(plate, 0.03)))
    chan = np.where(pole, smax(arm - 0.034, r - 0.66, 0.02), 0.5)
    lay(on(chan) * (1 - on(arm)), -0.024, 0.022)
    slot = np.maximum(np.maximum(np.abs(((a - 0.345) / 0.044 + 0.5) % 1 - 0.5) * 0.044 - 0.0125, b - 0.034 - 0.05 * (a - 0.34)), np.maximum(0.325 - a, a - 0.565))
    tray = np.maximum(b - 0.047 - 0.05 * (a - 0.34), np.maximum(0.305 - a, a - 0.585))
    ha = -0.012 + 0.042 * bevel(arm, 0.02) - 0.005 * on(tray, 0.005) - 0.009 * on(slot, 0.004)
    lay(on(arm), ha, 0.27 * (1 + 0.1 * grain) * mix(0.5, 1, bevel(arm, 0.018)) * (1 - 0.55 * on(slot)) * (1 - 0.15 * on(tray)))
    pad = np.where(pole, smax(smax(r - 0.295, 0.14 - r, 0.02), 0.022 - arm, 0.015), 0.5)
    lay(on(pad), -0.014 + 0.036 * bevel(pad, 0.022), 0.125 * (1 + 0.2 * grain) * mix(0.6, 1.1, bevel(pad, 0.02)))
    box = np.where(pole, np.minimum(r - 0.158, np.maximum(b - 0.034, a - 0.236)), 0.5)
    lay(on(box), 0.012 + 0.014 * bevel(box, 0.012), 0.032)
    # ---- the bands: the bracket's four wings, the collar, the housing
    rho = np.sqrt(p * p + q * q)
    side = a2 > 0.5
    wing = np.where(side, poly(p, q, [(0.045, 0.135), (0.135, 0.055), (0.222, 0.205), (0.196, 0.292), (0.150, 0.262)]), 0.5)
    rib = np.exp(-(poly(p, q, [(0.07, 0.10), (0.10, 0.08), (0.19, 0.235), (0.18, 0.25)]) / 0.004) ** 2)
    lay(on(wing), -0.022 + 0.040 * bevel(wing, 0.024) - 0.004 * rib, 0.15 * (1 + 0.2 * grain) * mix(0.55, 1.15, bevel(wing, 0.02)) * (1 - 0.3 * rib))
    col = np.where(side, rho - 0.152, 0.5)
    lay(on(col), -0.016 + 0.040 * bevel(col, 0.03), 0.17 * mix(0.6, 1, bevel(col, 0.02)))
    hs = np.where(side, (np.sqrt((p / 0.107) ** 2 + (q / 0.228) ** 2) - 1) * 0.107, 0.5)
    lay(on(hs), 0.012 + 0.016 * bevel(hs, 0.014), 0.032)
    # ---- the lights: a lens in each housing, small ones beside it
    for c0, rr, hh in ((np.where(pole, r, 9), 0.105, 0.030), (np.where(side, rho, 9), 0.088, 0.032), (np.where(pole, np.hypot(a - 0.200, b), 9), 0.017, 0.031), (np.where(side, np.hypot(p, q - 0.176), 9), 0.017, 0.031)):
        g = c0 - rr
        h = h - 0.007 * np.exp(-((g - 0.004) / 0.005) ** 2)
        lay(on(g, 0.002), hh + 0.010 * (1 - np.clip(c0 / rr, 0, 1) ** 2), 0.8)
    return (h, c) if paint else h


def blur(a, s):
    k = np.exp(-0.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2)
    k /= k.sum()
    for ax in (0, 1):
        a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3 * s, 'edge'), k, 'valid'), ax, a)
    return a


M = N * 2
u, v = np.meshgrid((np.arange(M) + 0.5) / M, (np.arange(M) + 0.5) / M)
D = (u * np.array([1, 0, 0])[:, None, None] + v * np.array([0, 0, 1])[:, None, None] + (1 - u - v) * np.array([0.5, S3, 0])[:, None, None])
D = (D / np.sqrt((D ** 2).sum(0))).astype(np.float64)
h, c = surface(D, True)
E = 1.2e-3
grad = np.stack([(surface(D + E * np.eye(3)[i][:, None, None]) - surface(D - E * np.eye(3)[i][:, None, None])) / (2 * E) for i in range(3)])
grad -= (grad * D).sum(0) * D
n = D * (1 + h) - grad
n /= np.sqrt((n ** 2).sum(0))
px = M / 1.7                                                       # (texels to the radius, near enough)
ao = np.clip(1 - 26 * np.clip(blur(h, max(1, int(px * 0.016))) - h, 0, 1) - 9 * np.clip(blur(h, max(1, int(px * 0.045))) - h, 0, 1), 0.22, 1)
half = lambda a: a.reshape(N, 2, N, 2, *a.shape[2:]).mean((1, 3))
nn = np.stack([half(k) for k in n], -1)
nn /= np.sqrt((nn ** 2).sum(-1))[..., None]
Image.fromarray(np.round((nn * 0.5 + 0.5) * 255).astype(np.uint8)).save(f'{OUT}/ball_n.png')
Image.fromarray(np.round(np.clip(np.stack([np.sqrt(half(c)), half(ao), half(h) * 10 + 0.5], -1), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/ball_c.png')
print('stands out', h.min().round(4), h.max().round(4))
