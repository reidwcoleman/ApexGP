"""The music, in five layers that are always in step: drone, pulse, drums, brass, rush. Eight bars of D minor at 120, worked out here.  python3 tools/lastbird/music.py
Each file holds a bar and a half more than the loop, so any sixteen seconds of it goes round without a seam (an mp3's own edges are not exact)."""
import subprocess, numpy as np
R, BPM, LEN = 44100, 120, 16.; N = int(R * LEN); rng = np.random.default_rng(11); hz = lambda n: 440 * 2 ** ((n - 69) / 12); t = np.arange(N) / R; B = 60 / BPM
def put(o, at, a, g=1, pan=0.):
    i = np.arange(len(a)) + int(at * R); o[0][i % N] += a * g * np.cos((pan + 1) * np.pi / 4) * 1.41; o[1][i % N] += a * g * np.sin((pan + 1) * np.pi / 4) * 1.41
def band(a, lo, hi, k=2): f = np.fft.rfft(a); q = np.fft.rfftfreq(len(a), 1 / R); return np.fft.irfft(f / (1 + (lo / np.maximum(q, 1)) ** (2 * k)) / (1 + (q / hi) ** (2 * k)), len(a))
def saw(f, n, det=0.): p = np.cumsum(np.full(n, f * 2 ** (det / 1200)) / R) + rng.random(); return 2 * (p % 1) - 1
def env(n, a, d, s=0.): x = np.arange(n) / R; return np.minimum(1, x / a) * (s + (1 - s) * np.exp(-np.maximum(0, x - a) / d))
def hall(o, size, wet, lo=200, hi=4200):
    n = int(R * size); out = []
    for c in range(2): ir = rng.normal(size=n) * np.exp(-np.arange(n) / R * 5.2 / size); ir = band(ir, lo, hi); ir /= np.sqrt((ir ** 2).sum()); w = np.fft.irfft(np.fft.rfft(o[c]) * np.fft.rfft(np.pad(ir, (0, N - n))), N); out.append(o[c] + w * wet)
    return np.array(out)
def save(o, name, peak, br=112):
    o = o / np.abs(o).max() * peak; o = np.tanh(o * 1.15) / np.tanh(1.15); k = int(R * 6); o = np.concatenate([o, o[:, :k]], 1); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(R), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{br}k', f'public/lastbird/snd/m_{name}.mp3'], input=(np.clip(o.T, -1, 1) * 32767).astype(np.int16).tobytes(), check=True)
Z = lambda: np.zeros((2, N)); ROOT = [26, 26, 26, 26, 22, 22, 24, 25]
# ---- drone: low strings bowed slowly, air, a high thread that will not settle
o = Z()
for b, r in enumerate(ROOT):
    n = int(R * B * 4 * 1.3)
    for k, g in ((0, 1), (7, .5), (12, .6)):
        for d, p in ((-9, -.6), (7, .6), (0, 0)): a = band(saw(hz(r + 12 + k), n, d), 40, 420 + 120 * np.sin(b)); put(o, b * 2, a * np.sin(np.pi * np.arange(n) / n) ** .7, .3 * g, p)
for d, p in ((-6, -.7), (6, .7)): put(o, 0, band(saw(hz(86), N, d), 700, 2600) * (.5 + .5 * np.sin(2 * np.pi * t / 8 - 1.5)) ** 2 * (1 + .25 * np.sin(2 * np.pi * 5.5 * t)), .05, p); put(o, 0, band(saw(hz(87), N, d), 700, 2600) * (.5 + .5 * np.sin(2 * np.pi * t / 8 + 1.6)) ** 3, .04, -p)
put(o, 0, band(rng.normal(size=N), 180, 900) * (.6 + .4 * np.sin(2 * np.pi * t / 16)), .10); save(hall(o, 2.6, .6), 'drone', .7)
# ---- pulse: short low strings, sixteen to the bar
o = Z(); pat = [0, 0, 12, 0, 0, 3, 0, 0, 1, 0, 0, 12, 0, 0, 5, 3]
for b, r in enumerate(ROOT):
    for s in range(16):
        if s % 2 and (s + b) % 3 == 0: continue
        n = int(R * .26); f = hz(r + 24 + pat[(s + (b % 2) * 2) % 16]); acc = 1 if s % 4 == 0 else .62 if s % 2 == 0 else .44
        for d, p in ((-8, -.35), (8, .35)): a = band(saw(f, n, d) + .4 * saw(f / 2, n), 60, 900 + 1900 * acc) * env(n, .004, .075); put(o, b * 2 + s * B / 4, a, .42 * acc, p)
save(hall(o, 1.2, .35), 'pulse', .72)
# ---- drums: big skins, and struck plate
def skin(f, n=.9, g=1.): m = int(R * n); x = np.arange(m) / R; a = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.6 * np.exp(-x * 34))) / R) * np.exp(-x * 6.5) + .5 * band(rng.normal(size=m), 90, 1500) * np.exp(-x * 30); return a * g
def plate(): m = int(R * .8); x = np.arange(m) / R; return sum(np.sin(2 * np.pi * f * x + rng.random() * 6) * np.exp(-x * (7 + f / 420)) / (i + 1.5) for i, f in enumerate((312, 487, 733, 1180, 1710, 2630))) + .5 * band(rng.normal(size=m), 1500, 8000) * np.exp(-x * 40)
o = Z(); P = {'a': [(0, 1), (3, .55), (6, .8), (8, .9), (11, .5), (14, .7)], 'b': [(0, 1), (2, .5), (3, .6), (6, .85), (8, .95), (10, .6), (12, .7), (13, .6), (14, .8), (15, .7)]}
for b in range(8):
    for s, g in P['b' if b % 4 == 3 else 'a']: put(o, b * 2 + s * B / 4, skin(58 if s in (0, 8) else 82 + (s % 3) * 9), g, (s % 5 - 2) * .2)
    for s in (4, 12): put(o, b * 2 + s * B / 4, plate(), .34, .3 if s == 4 else -.35); put(o, b * 2 + s * B / 4, skin(110, .5), .5, 0)
save(hall(o, 1.7, .42), 'drums', .95)
# ---- brass: a wall of it every other bar, falling away
o = Z(); CH = [[38, 45, 50, 53], [38, 45, 50, 53], [34, 41, 46, 50], [36, 43, 48, 51]]
for i, c in enumerate(CH):
    n = int(R * 4.2); x = np.arange(n) / R; sw = np.minimum(1, x / .09) * (.35 + .65 * np.exp(-x * 1.05)) * np.minimum(1, (4.2 - x) / .5)
    for k, m in enumerate([c[0] - 12] + c):
        for d, p in ((-11, -.5), (9, .5), (0, 0)): a = saw(hz(m), n, d); cut = a * 0 + band(a, 40, 520) * 1.0 + band(a, 300, 2300) * np.exp(-x * 1.7) * .9; put(o, i * 4, np.tanh(cut * 1.7) * sw, .3 if k else .55, p)
save(hall(o, 2.8, .55, 120, 3600), 'brass', .9)
# ---- rush: for when the ship is going down. High strings running, a snare that never stops, horns calling
o = Z(); run = [74, 77, 81, 77, 74, 77, 82, 77, 74, 77, 81, 77, 75, 77, 81, 82]
for b, r in enumerate(ROOT):
    up = {26: 0, 22: -4, 24: -2, 25: -1}[r]
    for s in range(16):
        n = int(R * .2); f = hz(run[s] + up); a = band(saw(f, n, 6) + saw(f, n, -7), 500, 5200) * env(n, .006, .06); put(o, b * 2 + s * B / 4, a, .2 * (1 if s % 4 == 0 else .7), .45 if s % 2 else -.45); m = int(R * .11); put(o, b * 2 + s * B / 4, band(rng.normal(size=m), 1400, 9000) * np.exp(-np.arange(m) / R * 46), .5 * (1 if s % 4 == 2 else .32 + .05 * b), .1)
for at, note, ln in ((0, 62, 1.5), (1.5, 65, .5), (2, 69, 2), (4, 70, 1.5), (5.5, 69, .5), (6, 65, 2), (8, 62, 1.5), (9.5, 65, .5), (10, 70, 2), (12, 72, 1.5), (13.5, 70, .5), (14, 69, 2)):
    n = int(R * (ln + .25)); x = np.arange(n) / R
    for d, p in ((-7, -.3), (6, .3)): put(o, at, band(np.tanh((saw(hz(note), n, d) + .6 * saw(hz(note - 12), n, -d)) * 1.2), 120, 1900) * np.minimum(1, x / .05) * np.minimum(1, (ln + .25 - x) / .25) * (1 + .1 * np.sin(2 * np.pi * 5 * x)), .3, p)
save(hall(o, 1.9, .5), 'rush', .85)
