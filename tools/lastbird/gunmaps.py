# The close-up surface of the arms: scratches, smudges, grain and the moulded skin of polymer, drawn from nothing.  python3 tools/lastbird/gunmaps.py
import numpy as np
from PIL import Image, ImageDraw
N = 1024; R = np.random.default_rng(5)
def fft(beta, lo=1, hi=1e9, sx=1, sy=1):
    f = np.fft.fftfreq(N) * N; X, Y = np.meshgrid(f * sx, f * sy); r = np.hypot(X, Y); r[0, 0] = 1; a = r ** -beta * (r >= lo) * (r <= hi); a[0, 0] = 0
    v = np.fft.ifft2(np.fft.fft2(R.normal(size=(N, N))) * a).real; return (v - v.mean()) / v.std()
def soft(v, s): f = np.fft.fftfreq(N); X, Y = np.meshgrid(f, f); return np.fft.ifft2(np.fft.fft2(v) * np.exp(-2 * (np.pi * s) ** 2 * (X * X + Y * Y))).real
def lines(n, L, w, ang, spread, a0, a1, bend=.05):
    S = 2; im = np.zeros((N * S, N * S), np.float32)
    layer = Image.new('L', (N * S, N * S)); d = ImageDraw.Draw(layer)
    for _ in range(n):
        x, y = R.uniform(0, N * S, 2); l = R.exponential(L) * S + 6; t = ang + R.normal() * spread; c = R.normal() * bend; v = int(R.uniform(a0, a1) * 255); pts = []
        for k in range(9): u = k / 8; pts.append((x, y)); x += np.cos(t + c * u) * l / 8; y += np.sin(t + c * u) * l / 8
        for ox in (-N * S, 0, N * S):
            for oy in (-N * S, 0, N * S):
                q = [(a + ox, b + oy) for a, b in pts]
                if max(a for a, _ in q) < 0 or min(a for a, _ in q) > N * S or max(b for _, b in q) < 0 or min(b for _, b in q) > N * S: continue
                d.line(q, fill=v, width=max(1, int(R.exponential(w) * S)))
    return np.asarray(layer.resize((N, N), Image.BOX), np.float32) / 255
hair = np.maximum(lines(900, 60, .5, 0, .25, .15, .6), lines(420, 45, .5, 1.1, .9, .1, .5)); deep = lines(46, 70, 1.3, .2, .8, .5, 1, .15); nick = lines(260, 3, 1.5, 0, 3, .4, 1); patch = np.clip(fft(1.4, 2, 40) * .5 + .45, 0, 1)
scr = np.clip(hair * (.35 + .9 * patch) + deep + nick * .8, 0, 1)
smu = np.clip(.5 + .2 * fft(1.7, 1, 30) + .1 * fft(1.2, 6, 120) + .07 * fft(1, 2, 200, 1, 5), 0, 1); gr = np.clip(.5 + .17 * fft(.15, 60, 480) + .06 * fft(1, 8, 200), 0, 1)
Image.fromarray((np.stack([scr, smu, gr], -1) * 255).astype(np.uint8)).save('public/lastbird/gun_d.webp', quality=86)
def nrm(h, k):
    x = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; y = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; z = 1 / np.sqrt(1 + x * x + y * y); return -x * z, -y * z
bead = fft(.1, 70, 420); bead = soft(bead, .7); mx, my = nrm(bead * .22 - scr * 1.1, .8)
# polymer: a pebbled mould, as sharp little islands
q = fft(.0, 40, 88); q = np.clip(q * 1.5, -1, 1); q = soft(q, .9); px, py = nrm(q, .62)
enc = lambda v: np.clip(v * .5 + .5, 0, 1)
Image.fromarray((np.concatenate([np.stack([enc(mx), enc(my), .5 + 0 * mx], -1)], 1) * 255).astype(np.uint8)).save('public/lastbird/gun_n.webp', quality=88)
Image.fromarray((np.stack([enc(px), enc(py), enc(q)], -1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save('public/lastbird/poly_n.webp', quality=88)

