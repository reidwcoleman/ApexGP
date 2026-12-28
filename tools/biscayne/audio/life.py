"""The sounds of the streets for src/biscayne/life/ambience.ts: assets-src/biscayne/venv/bin/python tools/biscayne/audio/life.py  ->  public/biscayne/audio/life_*.m4a and src/biscayne/life/talk.json
Recordings (docs/biscayne/credits/life.md): National Park Service sound gallery (public domain), LibriVox readings (public domain), a restaurant (public domain). The guitar, the pneumatic hammer, the blower and the machines are made here."""
import numpy as np, subprocess, json, os; from scipy import signal as sg
SR = 32000; R = 'assets-src/biscayne/life/sound/'; OUT = 'public/biscayne/audio/'; rnd = np.random.default_rng(11)
def load(f, a=0, d=None, sr=SR): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), *(['-t', str(d)] if d else []), '-i', R + f, '-ar', str(sr), '-ac', '1', '-f', 'f32le', '-'], capture_output=True).stdout, 'f4').astype(float)
def save(n, x, kb=48, sr=SR): x = np.clip(x, -1, 1); p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', f'{kb}k', OUT + f'life_{n}.m4a'], input=x.astype('f4').tobytes()); print(n, round(len(x) / sr, 1), 's', os.path.getsize(OUT + f'life_{n}.m4a') // 1000, 'KB', 'peak', round(np.abs(x).max(), 2), 'rms', round(float(np.sqrt((x * x).mean())), 3))
def norm(x, p=.8): return x / (np.abs(x).max() + 1e-9) * p
def band(x, lo, hi, n=2):
    if lo: x = sg.sosfiltfilt(sg.butter(n, lo, 'hp', fs=SR, output='sos'), x)
    if hi: x = sg.sosfiltfilt(sg.butter(n, hi, 'lp', fs=SR, output='sos'), x)
    return x
def loop(x, f=.5): k = int(f * SR); a = np.sin(np.linspace(0, np.pi / 2, k)); y = x[:-k].copy(); y[:k] = x[:k] * a + x[-k:] * a[::-1]; return y          # its end runs into its beginning
def even(x, sec=.4): k = int(sec * SR); e = np.sqrt(np.convolve(x * x, np.ones(k) / k, 'same')) + 1e-4; return x / e * np.median(e)
import sys; ONLY = sys.argv[1:]
_save = save
def save(n, x, *a): return _save(n, x, *a) if not ONLY or any(n.startswith(o) for o in ONLY) else None
# ---- the park service
save('frogs', norm(loop(band(load('nps/green-treefrog.mp3'), 300, 9000), 1.0), .7)); save('pigfrog', norm(band(load('nps/pigfrog.mp3'), 90, 6000), .7), 40); save('crickets', norm(loop(band(load('nps/crickets.mp3', 4, 15), 1500, 12000), 1.2), .5)); save('osprey', norm(band(load('nps/osprey.mp3'), 900, 11000), .7), 40)
save('killdeer', norm(band(load('nps/killdeer.mp3'), 900, 11000), .6), 40); save('flicker', norm(band(load('nps/northern-flicker.mp3', 0, 5), 700, 10000), .6), 40); save('anhinga', norm(band(load('nps/anhinga.mp3', 0, 6), 300, 9000), .6), 40)
save('heli', norm(loop(even(band(load('nps/helicopter.mp3'), 25, 5000), 1.0), .6), .8), 48); save('prop', norm(loop(even(band(load('nps/propeller.mp3', .5, 7), 40, 5000), 1.5), 1.0), .7)); save('jet', norm(band(np.r_[(q := loop(even(load('nps/jet.mp3', .3, 4.8), 1.2), .8)), q, q], 40, 6000), .7), 40); save('boat', norm(loop(even(band(load('nps/motorboat.mp3', .2, 3.4), 50, 7000), .8), .6), .7), 40); save('wail', norm(band(load('nps/siren.mp3', .5, 8), 300, 6000), .6), 40)
# ---- a full restaurant
x = band(load('restaurant.ogg', 6, 50), 120, 9000); save('terrace', norm(np.tanh(loop(x, 1.5) / x.std() * .22), .8), 48)
# ---- a steel-string guitar, plucked string by string (a burst of noise that runs round a loop and grows dull)
def string(f, sec, bright=.5, amp=1.):
    n = int(sec * SR); P = SR / f; N = int(P); b = rnd.uniform(-1, 1, N); b = sg.lfilter([1 - .55 * (1 - bright)], [1, -.55 * (1 - bright)], b); m = int(N * .19); b = b - np.roll(b, m) * .9; x = np.zeros(n + N + 2); x[:N] = b; fr = P - N; a = np.r_[np.zeros(N), 1]; g = .9965 if f > 200 else .9978          # the ring is filtered as a whole: y[n] = g * (.5 + s) y[n-N] + ...
    den = np.zeros(N + 3); den[0] = 1; s = .5 - .32 * bright; den[N] = -g * (1 - s) * (1 - fr); den[N + 1] = -g * ((1 - s) * fr + s * (1 - fr)); den[N + 2] = -g * s * fr; inp = np.zeros(n); inp[:N] = b; return sg.lfilter([1], den, inp)[:n] * amp
hz = lambda m: 440 * 2 ** ((m - 69) / 12); CH = {'Am': [45, 52, 57, 60, 64], 'G': [43, 50, 55, 59, 62, 67], 'F': [41, 48, 53, 57, 60, 65], 'E': [40, 47, 52, 56, 59, 64], 'Dm': [50, 57, 62, 65], 'C': [48, 52, 55, 60, 64]}
bpm = 104; q = 60 / bpm; bars = ['Am', 'G', 'F', 'E', 'Am', 'Dm', 'E', 'Am', 'C', 'G', 'F', 'E']; T = len(bars) * 4 * q; x = np.zeros(int((T + 3) * SR)); mel = {4: [(0, 76), (1, 74), (1.5, 72), (2, 71), (3, 69)], 5: [(0, 69), (.5, 72), (1, 77), (2, 76), (3, 74)], 6: [(0, 74), (1, 72), (2, 71), (2.5, 68), (3, 71)], 7: [(0, 69), (2, 64)], 8: [(0, 72), (1, 76), (2, 79), (3, 76)], 9: [(0, 74), (1, 71), (2, 74), (3, 79)], 10: [(0, 77), (1, 76), (1.5, 74), (2, 72), (3, 69)], 11: [(0, 71), (1, 68), (2, 64)]}
def add(t, y): i = int(max(0, t) * SR); y = y[:len(x) - i]; x[i:i + len(y)] += y
for b, c in enumerate(bars):
    N = CH[c]; t0 = b * 4 * q; add(t0 + rnd.normal() * .004, string(hz(N[0]), 2.2, .35, .9)); add(t0 + 2 * q, string(hz(N[0] + (7 if N[0] < 45 else 0)), 1.4, .3, .6))
    for e, (u, a) in enumerate([(1, .5), (1.5, .3), (2.5, .42), (3, .5), (3.5, .34)]):
        up = e % 2; M = N[1:][::-1] if up else N[1:]
        for i, m in enumerate(M): add(t0 + u * q + i * (.011 + rnd.random() * .004) + rnd.normal() * .004, string(hz(m), .85 if u < 3 else 1.2, .55, a * (.8 if up else 1) * (1 - .06 * i)))
    for u, m in mel.get(b, []): add(t0 + u * q + rnd.normal() * .006, string(hz(m), 1.3, .8, .75))
n = int(T * SR); x[:len(x) - n] += x[n:]; x = x[:n]; wood = sg.lfilter(*sg.iirpeak(105, 3, SR), x) * .9 + sg.lfilter(*sg.iirpeak(210, 4, SR), x) * .5; save('guitar', norm(np.tanh(band(x + wood, 70, 9000) / x.std() * .25), .8), 56)
# ---- machines
t = np.arange(int(6 * SR)) / SR
def knock(f0, dur, rate, on): # blows of steel on stone
    y = np.zeros(int(dur * SR)); k = int(.05 * SR); e = np.exp(-np.arange(k) / SR * 90); tt = 0
    while tt < dur - .06:
        if on(tt): i = int(tt * SR); h = rnd.normal(size=k) * e * .8 + np.sin(2 * np.pi * (f0 + rnd.normal() * 20) * np.arange(k) / SR) * np.exp(-np.arange(k) / SR * 55) + np.sin(2 * np.pi * 88 * np.arange(k) / SR) * np.exp(-np.arange(k) / SR * 40) * 1.2; y[i:i + k] += h * rnd.uniform(.8, 1.1)
        tt += 1 / rate * rnd.uniform(.97, 1.03)
    return y
y = knock(1900, 9, 19, lambda s: s % 9 < 3.6 or 4.7 < s % 9 < 7.4); save('drill', norm(np.tanh(band(y, 60, 8500) * 1.3), .85), 48)
def motor(f, sec, rough, hiss, lo, hi, wob=.0): t = np.arange(int(sec * SR)) / SR; ph = 2 * np.pi * np.cumsum(f * (1 + wob * np.sin(2 * np.pi * t / sec) + .004 * np.sin(2 * np.pi * 7 * t))) / SR; s = sum(np.sin(ph * k + k * k) / k ** rough for k in range(1, 26)); return band(s / s.std() + rnd.normal(size=len(t)) * hiss, lo, hi)
save('blower', norm(loop(motor(118, 7, .55, 1.6, 90, 9000, .11), .8), .7), 48); save('compressor', norm(loop(motor(34, 5, .8, .5, 30, 2400), .7), .7), 40); save('hum', norm(loop(motor(60, 5, 1.4, .55, 50, 1800), .7), .6), 32)
# ---- what people say to each other: short pieces between two breaths
def speech(f, spans=None, a=20, d=300, want=8, shift=1.0):
    x = load(f, a, d); e = np.convolve(np.abs(x), np.ones(960) / 960, 'same'); th = np.percentile(e, 70) * .16; P = []
    if spans: P = [(s - a, u - a) for s, u in spans]
    else:
        on = e > th; i = 0; gaps = []; run = 0; start = None
        for k in range(0, len(on), 320):
            if on[k]: start = k if start is None else start; run = 0
            else:
                run += 320
                if run >= .22 * SR and start is not None: P.append((start / SR, (k - run) / SR + .06)); start = None
        P = [p for p in P if 1.3 < p[1] - p[0] < 3.9]; P = P[::max(1, len(P) // want)][:want]
    o = []
    for s, u in P: y = x[int(max(0, s - .03) * SR):int(u * SR)].copy(); y = band(y, 170, 8000); y = sg.resample_poly(y, 100, round(100 * shift)) if shift != 1 else y; y = y / (np.sqrt((y * y).mean()) + 1e-6) * .13; y = np.tanh(y * 2.1) / 2.1; k = 260; y[:k] *= np.linspace(0, 1, k); y[-k * 3:] *= np.linspace(1, 0, k * 3); o.append(y)
    return o
def pitch(y): F = [];
def f0(y):
    y = sg.resample_poly(y, 1, 2); F = []
    for i in range(0, len(y) - 1024, 512):
        w = y[i:i + 1024] * np.hanning(1024); a = np.correlate(w, w, 'full')[1023:]; k = np.argmax(a[40:230]) + 40
        if a[k] > .5 * a[0] > 1e-3: F.append(16000 / k)
    return float(np.median(F)) if F else 0
B = 95; EN = [(2 * 60 + 57.4, 3 * 60 + 1), (3 * 60 + 11.3, 3 * 60 + 14.3), (3 * 60 + 44.4, 3 * 60 + 47.4), (3 * 60 + 47.5, 3 * 60 + 51.7), (3 * 60 + 56, 3 * 60 + 59.8), (4 * 60, 4 * 60 + 4.9), (4 * 60 + 23, 4 * 60 + 29.1), (4 * 60 + 33.8, 4 * 60 + 36.9), (4 * 60 + 40.2, 4 * 60 + 43.8), (5 * 60 + 33.2, 5 * 60 + 35.1), (5 * 60 + 39.5, 5 * 60 + 45.4), (5 * 60 + 53.1, 5 * 60 + 57.3), (6 * 60 + 37.4, 6 * 60 + 40.2), (24, 30), (46.4, 52.8)]; meta = {}
for lang, S in (('en', speech('vox/parlor.mp3', [(a + B, b + B) for a, b in EN], B, 420) + speech('vox/excuse40.mp3', None, 60, 230, 7)), ('es', speech('vox/es_cuentosdelaselva_03_quiroga_64kb.mp3', None, 40, 300, 8) + speech('vox/jardin3.mp3', None, 60, 500, 8) + speech('vox/es_paisdelplacer_02_wharton_64kb.mp3', None, 60, 280, 5))):
    o = []; at = 0; M = []
    for y in S: f = f0(y); M.append([round(at / SR, 3), round(len(y) / SR, 3), 1 if f > 162 else 0]); o += [y, np.zeros(int(.12 * SR))]; at += len(y) + int(.12 * SR)
    save('talk_' + lang, np.concatenate(o), 48); meta[lang] = M; print(lang, [(m[1], m[2]) for m in M])
json.dump(meta, open('src/biscayne/life/talk.json', 'w'), separators=(',', ':'))
# ---- music out of open car windows: some bars of our own stations, low and in mono
for n, bpm, bars, at in (('house', 121, 8, 16), ('calle', 95, 4, 16), ('bass', 126, 8, 16), ('soul', 78, 4, 8)):
    b = 60 / bpm * 4; raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(at * b), '-t', str(bars * b + .04), '-i', OUT + n + '.m4a', '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True).stdout; x = np.frombuffer(raw, 'f4').astype(float); save('car_' + n, norm(loop(band(x, 35, 4200), .04), .8), 40)
