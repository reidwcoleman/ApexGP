"""Every recorded sound of Biscayne, made here from nothing: five radio stations, surf, gulls, rain, the murmur of a terrace.
   assets-src/biscayne/venv/bin/python tools/biscayne/audio/make.py [night|house|calle|bass|soul|surf|gulls|rain|crowd ...]   -> public/biscayne/audio/*.m4a (all tunes are our own)"""
import sys, os, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')); OUT = ROOT + '/public/biscayne/audio'; TMP = ROOT + '/assets-src/biscayne/play'; rng = np.random.default_rng(7)
def hz(n): return 440 * 2 ** ((n - 69) / 12)
def filt(x, kind, f, o=2): return sosfilt(butter(o, np.array(f) / (SR / 2) if np.ndim(f) else f / (SR / 2), kind, output='sos'), x, axis=0)
def env(n, a, d, s, r, hold):
    """attack, decay, sustain level, release; hold = seconds the key is down"""
    t = np.arange(n) / SR; e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4))); h = min(hold, n / SR); at = e[min(n - 1, int(h * SR))]; return np.where(t < h, e, at * np.exp(-(t - h) / max(r, 1e-4)))
CACHE = {}
def saw(f, dur, cut, cutenv=0., cutdec=.2, res=0., detune=(0,), kind='saw', seed=0, vib=0.):
    """a note out of its harmonics; the filter is worked out harmonic by harmonic, so it can move freely without artefacts"""
    k = (round(f, 3), round(dur, 4), cut, cutenv, cutdec, res, detune, kind, seed, vib)
    if k in CACHE: return CACHE[k]
    n = int(dur * SR); t = np.arange(n) / SR; tc = np.arange(0, n + 64, 64) / SR; fc = cut + cutenv * np.exp(-tc / cutdec); out = np.zeros((n, 2)); r = np.random.default_rng(int(f * 10) + seed)
    for i, d in enumerate(detune):
        fr = f * 2 ** (d / 1200); ph = 2 * np.pi * fr * (t + vib * np.sin(2 * np.pi * 5.2 * t) / (2 * np.pi * 5.2) * np.clip(t * 2 - .3, 0, 1)) + r.uniform(0, 6.28); pan = .5 if len(detune) == 1 else i / (len(detune) - 1); H = int(min(140, 16000 / fr)); y = np.zeros(n)
        for h in range(1, H + 1):
            if kind == 'square' and h % 2 == 0: continue
            g = 1 / np.sqrt(1 + (h * fr / fc) ** 6) * (1 + res * np.exp(-((h * fr / fc - 1) / .16) ** 2)); a = 1 / h
            if g.max() * a < 2e-4: break
            y += np.sin(ph * h) * np.interp(t, tc, g) * a
        out[:, 0] += y * np.cos(pan * np.pi / 2); out[:, 1] += y * np.sin(pan * np.pi / 2)
    out /= np.sqrt(len(detune)); CACHE[k] = out; return out
class Song:
    def __init__(s, bpm, bars, tail=4): s.b = 60 / bpm; s.bars = bars; s.n = int(bars * 4 * s.b * SR); s.m = s.n + int(tail * SR); s.bus = {}
    def track(s, name): return s.bus.setdefault(name, np.zeros((s.m, 2)))
    def put(s, name, beat, x, g=1., pan=0.):
        i = int(beat * s.b * SR); T = s.track(name)
        if x.ndim == 1: x = np.stack([x, x], 1)
        k = min(len(x), s.m - i)
        if k > 0: T[i:i + k] += x[:k] * g * np.array([np.sqrt(.5 * (1 - pan)) * 1.414, np.sqrt(.5 * (1 + pan)) * 1.414])
    def duck(s, name, beats, depth=.75, rel=.22):
        g = np.ones(s.m); w = int(rel * 3 * SR); c = 1 - depth * np.exp(-np.arange(w) / SR / rel); c[:int(.004 * SR)] = np.linspace(1, c[int(.004 * SR)], int(.004 * SR))
        for b in beats: i = int(b * s.b * SR); k = min(w, s.m - i); g[i:i + k] = np.minimum(g[i:i + k], c[:k])
        s.bus[name] *= g[:, None]
    def wrap(s, x): y = x[:s.n].copy(); t = x[s.n:]; y[:len(t)] += t; return y  # what rings on at the end rings over the start: it loops
def hall(x, sec, lo=250, hi=6500, pre=.02):
    n = int(sec * 2.2 * SR); t = np.arange(n) / SR; ir = rng.normal(size=(n, 2)) * np.exp(-t / sec * 3.45)[:, None]; ir = filt(filt(ir, 'low', hi, 1), 'high', lo, 1); ir[:int(.003 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0)).mean(); p = np.zeros((int(pre * SR), 2)); y = np.stack([fftconvolve(x[:, c], np.concatenate([p[:, c], ir[:, c]]))[:len(x)] for c in (0, 1)], 1); return y
def echo(x, sec, fb=.4, n=6, lp=3500):
    y = np.zeros_like(x); d = int(sec * SR); g = 1.; z = x
    for i in range(n):
        g *= fb; z = filt(z, 'low', lp, 1); k = d * (i + 1)
        if k >= len(x): break
        y[k:] += (z[:-k] if i % 2 else z[:-k, ::-1]) * g
    return y
def kick(f0=170, f1=48, dec=.32, click=.25, punch=.035):
    n = int(.6 * SR); t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t / punch); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / dec) ; x += click * filt(rng.normal(size=n), 'high', 2500) * np.exp(-t / .004); x[-400:] *= np.linspace(1, 0, 400); return np.tanh(x * 1.6) / 1.1
def snare(tone=185, dec=.13, bright=1800, body=.7):
    n = int(.5 * SR); t = np.arange(n) / SR; x = body * np.sin(2 * np.pi * tone * t * (1 + .25 * np.exp(-t / .012))) * np.exp(-t / .07) + filt(rng.normal(size=n), 'high', bright) * np.exp(-t / dec) * .55 + filt(rng.normal(size=n), 'band', [300, 1500]) * np.exp(-t / (dec * .5)) * .4; return np.tanh(x * 1.5)
def clap():
    n = int(.45 * SR); t = np.arange(n) / SR; e = sum(np.where(t > d, np.exp(-(t - d) / .009), 0) for d in (0, .011, .023)) * .7 + np.where(t > .032, np.exp(-(t - .032) / .11), 0); x = np.stack([filt(rng.normal(size=n), 'band', [900, 4200]) for _ in (0, 1)], 1); return x * e[:, None] * 1.1
def hat(dec=.035, hi=7500):
    n = int(max(.12, dec * 6) * SR); t = np.arange(n) / SR; x = sum(np.sign(np.sin(2 * np.pi * f * t + f)) for f in (3217, 4421, 5539, 6857, 7993, 9311)) / 6 + rng.normal(size=n) * .5; return filt(x, 'high', hi, 4) * np.exp(-t / dec)
def shaker(dec=.05): n = int(.16 * SR); t = np.arange(n) / SR; return filt(rng.normal(size=n), 'band', [5200, 11000]) * np.minimum(t / .02, 1) * np.exp(-np.maximum(t - .02, 0) / dec)
def drum(f, dec=.14, slap=.3): n = int(.5 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * f * t * (1 + .12 * np.exp(-t / .02))) * np.exp(-t / dec) + .35 * np.sin(2 * np.pi * f * 1.59 * t) * np.exp(-t / (dec * .5)) + slap * filt(rng.normal(size=n), 'band', [1500, 5000]) * np.exp(-t / .008)
def bell(f, dur, bright=1.6): t = np.arange(int(dur * SR)) / SR; return np.sin(2 * np.pi * f * t + bright * np.exp(-t / .12) * np.sin(2 * np.pi * f * 3.01 * t)) * np.exp(-t / (dur * .28)) + .18 * np.sin(2 * np.pi * f * 4.02 * t) * np.exp(-t / .05)
def balance(x):
    """pulls the mix towards the balance of finished dance records, octave by octave"""
    c = np.array([40, 80, 160, 315, 630, 1250, 2500, 5000, 10000.]); want = np.array([-7, -5, -9.5, -11.5, -13.5, -15, -17, -19, -20.5]); X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR); P = (np.abs(X) ** 2).sum(1); g = np.zeros(9)
    for _ in range(4): W = P * 10 ** (np.interp(np.log2(np.maximum(f, 10)), np.log2(c), g) / 10); have = np.array([10 * np.log10(W[(f > q / 1.414) & (f < q * 1.414)].sum() / W.sum()) for q in c]); g += np.clip(want - have, -8, 8) * .6
    g = np.clip(g, -9, 9); return np.fft.irfft(X * 10 ** (np.interp(np.log2(np.maximum(f, 10)), np.log2(c), g) / 20)[:, None], len(x), axis=0)
def master(x, name, loud=-13., rate='112k'):
    x = balance(x)
    x = filt(x, 'high', 32); x = x / np.abs(x).max(); e = np.sqrt(filt(np.mean(x, 1) ** 2, 'low', 8, 1).clip(1e-9)); x *= (np.minimum(1, (.22 / np.maximum(e, .05)) ** .35))[:, None]; x /= np.percentile(np.abs(x), 99.7); x = np.tanh(x * 1.05) * .86; save(x, name, rate, loud)
def save(x, name, rate='96k', loud=None):
    os.makedirs(OUT, exist_ok=True); w = f'{TMP}/{name}.wav'; from scipy.io import wavfile; wavfile.write(w, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16)); af = ['-af', f'loudnorm=I={loud}:TP=-1.2:LRA=9', '-ar', '44100'] if loud else []; subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, *af, '-c:a', 'aac_at', '-b:a', rate, f'{OUT}/{name}.m4a'], check=True); print(name, round(len(x) / SR, 1), 's', os.path.getsize(f'{OUT}/{name}.m4a') // 1024, 'KB')

def night():
    """Night Drive: 98 bpm, A minor. Pumping bass in eighths, sixteenth arpeggio, wide pads, gated snare, a slow lead over the second half"""
    S = Song(98, 40); b4 = range(S.bars * 4); PRO = [(57, [57, 64, 69, 72, 76]), (53, [53, 60, 65, 69, 76]), (48, [55, 60, 64, 67, 74]), (55, [55, 59, 62, 67, 74])]; ALT = [(50, [57, 62, 65, 69, 76]), (53, [53, 60, 65, 69, 72]), (57, [57, 60, 64, 69, 71]), (52, [52, 59, 64, 68, 71])]
    ch = lambda bar: (ALT if 24 <= bar < 32 else PRO)[bar % 4]; K, SN, H, O = kick(150, 46, .30, .2), snare(178, .2, 1500, .8), hat(.028), hat(.16, 6500)
    for bar in range(S.bars):
        root, notes = ch(bar); full = bar >= 8; quiet = 24 <= bar < 28; B = bar * 4
        for i, x in enumerate(notes): S.put('pad', B, saw(hz(x), 4 * S.b + 1.2, 900 + 700 * (bar % 8) / 8 + (900 if full else 0), detune=(-11, -4, 3, 10), seed=i) * env(int((4 * S.b + 1.2) * SR), .35, 9, 1, .5, 4 * S.b)[:, None], .055)
        ar = [notes[1], notes[2], notes[3], notes[4], notes[3], notes[2], notes[4], notes[3]]
        for q in range(16): c = 900 + 2600 * (.5 - .5 * np.cos(2 * np.pi * (bar % 8 + q / 16) / 8)); S.put('arp', B + q / 4, saw(hz(ar[q % 8] + 12), .34, round(c, -2), 1600, .07, .5, detune=(-5, 5), kind='square') * env(int(.34 * SR), .002, .10, .12, .05, .16)[:, None], .085 * (1 if q % 4 == 0 else .78), .5 * np.sin(q * 1.7))
        if bar >= 4 and not quiet:
            for q in range(8): o = 0 if q % 8 != 6 else 12; S.put('bass', B + q / 2, saw(hz(root - 24 + o), .30, 420, 1500, .07, .7, detune=(-4, 4)) * env(int(.30 * SR), .003, .3, .6, .02, .24)[:, None], .34)
        if full and not quiet:
            for q in range(4): S.put('kick', B + q, K, .9)
            for q in (1, 3): S.put('snare', B + q, SN, .55)
            for q in range(8): S.put('hats', B + q / 2, H if q % 2 == 0 else O, .10 if q % 2 == 0 else .085, .2)
            for q in range(16): S.put('hats', B + q / 4, H, .035, -.35)
        if bar % 8 == 7 and full:
            for i, q in enumerate((2, 2.5, 2.75, 3, 3.25, 3.5, 3.75)): S.put('snare', B + q, drum([210, 180, 160, 140, 120, 105, 95][i], .2, .15), .5, (i - 3) / 5)
    LEAD = [(0, 76, 1.5), (1.5, 74, .5), (2, 72, 1), (3, 74, 1), (4, 69, 2.5), (7, 72, 1), (8, 74, 1.5), (9.5, 72, .5), (10, 71, 1), (11, 67, 1), (12, 71, 3), (16, 76, 1.5), (17.5, 77, .5), (18, 76, 1), (19, 72, 1), (20, 77, 2), (22, 76, 1), (23, 72, 1), (24, 79, 2), (26, 76, 1), (27, 74, 1), (28, 74, 1.5), (29.5, 76, .5), (30, 71, 2)]
    for start in (16, 32):
        for at, n, d in LEAD: S.put('lead', start * 4 + at, saw(hz(n), d * S.b + .5, 2600, 1500, .25, .25, detune=(-7, 0, 7), vib=.006) * env(int((d * S.b + .5) * SR), .02, .6, .7, .14, d * S.b * .95)[:, None], .13)
    for at, n, d in [(0, 81, 4), (4, 81, 4), (8, 84, 4), (12, 83, 4), (16, 81, 4), (20, 84, 4), (24, 88, 4), (28, 83, 4)]: S.put('bell', 96 + at, bell(hz(n), 2.6), .07, .3)
    beats = [b for b in b4 if b >= 32 and not 96 <= b < 112]
    for n, d in (('pad', .6), ('arp', .35), ('bass', .7)): S.duck(n, beats, d, .16)
    t = S.bus; gate = hall(t['snare'], .9, 300, 7000, .005); mix = t['pad'] + t['arp'] + t['bass'] + t['kick'] + t['snare'] * .8 + gate * .28 + t['hats'] + t['lead'] + t['bell']; send = t['arp'] * .35 + t['lead'] * .5 + t['pad'] * .35 + t['bell']; mix += hall(send, 2.6) * .30 + echo(t['lead'] + t['arp'] * .4 + t['bell'], S.b * .75, .42) * .55; master(S.wrap(mix), 'night')

def house():
    """Collins House: 121 bpm, D minor ninths. Four on the floor, offbeat bass, organ stabs through an echo, a voice made of vowels"""
    S = Song(121, 48); K, C, H, O, SH = kick(185, 50, .26, .3, .028), clap(), hat(.022), hat(.11, 7000), shaker(); CH = [[50, 60, 64, 65, 69], [46, 57, 62, 65, 72], [43, 58, 62, 65, 69], [45, 55, 61, 64, 70]]; stab = [(.5, 1), (1.75, .8), (2.5, .95), (3.25, .7)]; stab2 = [(0, .9), (.75, .75), (1.5, .95), (2.75, .8), (3.5, .7)]
    def organ(n, d, br): return (saw(hz(n), d + .25, 700 + br, 2200, .06, .3, detune=(-6, 6)) * .7 + np.stack([np.sin(2 * np.pi * hz(n + 12) * np.arange(int((d + .25) * SR)) / SR)] * 2, 1) * .25) * env(int((d + .25) * SR), .002, .13, .25, .05, d)[:, None]
    def vowel(n, d, seq):
        t = np.arange(int(d * SR)) / SR; f = hz(n) * (1 + .012 * np.sin(2 * np.pi * 5.4 * t) * np.clip(t * 4 - .5, 0, 1) - .04 * np.exp(-t / .03)); ph = 2 * np.pi * np.cumsum(f) / SR; y = np.zeros(len(t)); F = {'a': (800, 1150, 2900), 'o': (450, 800, 2830), 'e': (400, 1700, 2600), 'u': (325, 700, 2530)}; k = np.linspace(0, len(seq) - 1, len(t)); fm = [np.interp(k, range(len(seq)), [F[c][j] for c in seq]) for j in range(3)]
        for h in range(1, int(7000 / hz(n))): fh = h * hz(n); g = sum(a / (1 + ((fh - m) / w) ** 2) for m, w, a in zip(fm, (90, 110, 170), (1, .55, .22))); y += np.sin(ph * h) * g / h ** .6
        e = env(len(t), .03, 1, .9, .06, d - .12); y = y * e + filt(rng.normal(size=len(t)), 'band', [2000, 7000]) * .02 * e; return y / np.abs(y).max()
    for bar in range(S.bars):
        B = bar * 4; c = CH[(bar // 2) % 4]; brk = 24 <= bar < 30; drums = bar >= 2 and not brk
        for q in range(4):
            if drums or (bar < 2): S.put('kick', B + q, K, .95)
            if bar >= 4 and not brk: S.put('hats', B + q + .5, O, .12, .1)
        if bar >= 4 and not brk:
            for q in (1, 3): S.put('clap', B + q, C, .42)
        if bar >= 8 or brk:
            for q in range(16): S.put('hats', B + q / 4 + (.02 if q % 2 else 0), SH, (.10 if q % 4 == 2 else .055), -.3)
        for q in range(16):
            if drums and q % 4 in (0, 3): S.put('hats', B + q / 4, H, .05, .35)
        if bar >= 4 and not brk:
            for q, o, l in ((.5, 0, .30), (1.5, 0, .25), (1.75, 12, .12), (2.5, 0, .30), (3.25, -5 if bar % 2 else 7, .16), (3.5, 0, .25)): S.put('bass', B + q, saw(hz(c[0] - 12 + o), l + .15, 260, 900, .08, .9, detune=(0,), kind='square') * env(int((l + .15) * SR), .004, .25, .55, .03, l)[:, None], .42)
        br = 400 + 2600 * (.5 - .5 * np.cos(2 * np.pi * bar / 16)) + (1500 if brk else 0)
        for q, v in (stab2 if bar % 4 == 3 else stab):
            for i, n in enumerate(c[1:]): S.put('stab', B + q, organ(n, .16, round(br, -2)), .10 * v, (i - 1.5) * .25)
        if bar >= 16:
            for i, n in enumerate(c[1:]): S.put('pad', B, saw(hz(n + 12), 4 * S.b + .8, 1500, detune=(-9, 0, 9), seed=i) * env(int((4 * S.b + .8) * SR), .5, 9, 1, .4, 4 * S.b)[:, None], .022)
        if brk and bar >= 28:
            for q in range(4 if bar == 28 else 8): S.put('clap', B + q * (1 if bar == 28 else .5), C, .2 + .03 * q)
        for q, f, v in ((.75, 330, .4), (1.5, 247, .5), (2.25, 330, .35), (3, 392, .35), (3.75, 247, .5)):
            if bar >= 12: S.put('perc', B + q, drum(f, .09, .25), .16 * v * 2, .45 if f > 300 else -.4)
    A = vowel(69, .55, 'ao'), vowel(72, .4, 'ea'), vowel(74, .9, 'oaa'), vowel(65, .7, 'ue')
    for bar in list(range(16, 24, 2)) + list(range(26, 48, 2)): B = bar * 4; S.put('vox', B + .5, A[0], .13, -.2); S.put('vox', B + 1.5, A[1], .11, .2); S.put('vox', B + 2.5, A[2], .13); S.put('vox', B + 5, A[3], .11, .1)
    beats = [b for b in range(S.bars * 4) if not 96 <= b < 120]
    for n, d in (('bass', .8), ('stab', .55), ('pad', .8), ('vox', .3)): S.duck(n, beats, d, .13)
    t = S.bus; mix = t['kick'] + t['clap'] * .9 + t['hats'] + t['bass'] + t['stab'] + t['pad'] + t['perc'] + t['vox'] + hall(t['clap'] * .4 + t['stab'] * .5 + t['vox'] + t['perc'] * .7 + t['pad'], 1.9) * .26 + echo(t['stab'] + t['vox'] * .8, S.b * .75, .5, 7, 2800) * .5; master(S.wrap(mix), 'house')

def calle():
    """Calle Ocho: 95 bpm, E minor. The dembow under a plucked tune, marimba answers, deep bass, timbales into the turns"""
    S = Song(95, 38); S.bars = 38; K, SN, H, SH = kick(140, 45, .34, .25), snare(235, .075, 2400, .75), hat(.024), shaker(.035); CH = [(40, [55, 59, 64]), (48, [55, 60, 64]), (43, [55, 59, 62]), (50, [54, 57, 62])]
    def pluck(n, d=.5, b=2600): return (saw(hz(n), d, 700, b, .07, .25, detune=(-3, 3)) * .8) * env(int(d * SR), .002, .16, .05, .08, d * .6)[:, None]
    T1 = [(0, 71), (.75, 71), (1.5, 74), (2, 76), (2.75, 74), (3.5, 71), (4, 72), (4.75, 72), (5.5, 71), (6, 67), (7, 69), (7.5, 71), (8, 71), (8.75, 71), (9.5, 74), (10, 79), (10.75, 78), (11.5, 74), (12, 74), (12.75, 76), (13.5, 74), (14, 69), (15, 66), (15.5, 69)]; T2 = [(0, 83), (.5, 79), (1, 76), (2.5, 79), (3, 83), (4, 84), (4.5, 79), (5, 76), (6.5, 79), (7, 81), (8, 83), (8.5, 79), (9, 74), (10.5, 79), (11, 83), (12, 81), (12.5, 78), (13, 74), (14.5, 78), (15, 81)]
    for bar in range(S.bars):
        B = bar * 4; root, tri = CH[bar % 4]; brk = 18 <= bar < 22; on = bar >= 2 and not brk
        for q in range(4):
            if on: S.put('kick', B + q, K, .95)
        if on or bar >= 20:
            for q in (.75, 1.5, 2.75, 3.5): S.put('snare', B + q, SN, .55 if q in (1.5, 3.5) else .45)
        for q in range(16):
            if bar >= 6 and not brk: S.put('hats', B + q / 4, SH, [.11, .05, .08, .05][q % 4], .3)
            if on and q % 2 == 0: S.put('hats', B + q / 4, H, .06, -.3)
        if on:
            for q, l, o in ((0, .6, 0), (.75, .55, 0), (1.5, .4, 7), (2, .6, 0), (2.75, .55, 0), (3.5, .35, 12)): S.put('bass', B + q, saw(hz(root - 12 + o + (12 if root < 34 else 0)), l * S.b + .1, 190, 420, .07, .5, detune=(0,)) * env(int((l * S.b + .1) * SR), .005, .5, .7, .03, l * S.b)[:, None], .62)
        for q in (.75, 1.5, 2.75, 3.5):
            for i, n in enumerate(tri): S.put('chop', B + q, saw(hz(n), .22, 1100, 900, .06, .2, detune=(-7, 7), seed=i) * env(int(.22 * SR), .003, .10, .2, .04, .12)[:, None], .085, (i - 1) * .4)
        for i, n in enumerate(tri): S.put('pad', B, saw(hz(n), 4 * S.b + .7, 700 + (600 if brk else 0), detune=(-8, 0, 8), seed=i) * env(int((4 * S.b + .7) * SR), .3, 9, 1, .3, 4 * S.b)[:, None], .035)
        if bar % 8 == 1 or bar == 21:
            for i, (q, f) in enumerate([(2, 520), (2.25, 520), (2.5, 410), (2.75, 520), (3, 410), (3.25, 410), (3.5, 330), (3.75, 330)]): S.put('perc', B + q, drum(f, .16, .5), .22 + .02 * i, .3 if f > 450 else -.2)
    for bar in range(2, S.bars, 4):
        if 18 <= bar < 22 or bar in (34,):
            for at, n in T2: S.put('mar', bar * 4 + at, bell(hz(n - 12), 1.0, 1.1), .16, .25 * np.sin(at))
        else:
            for at, n in T1: S.put('pluck', bar * 4 + at, pluck(n), .30)
            if bar >= 10:
                for at, n in T2: S.put('mar', bar * 4 + at, bell(hz(n), .8, 1.0), .085, .4 * np.sin(at * 2))
    beats = [b for b in range(S.bars * 4) if b >= 8 and not 72 <= b < 88]
    for n, d in (('bass', .55), ('chop', .35), ('pad', .6), ('pluck', .2)): S.duck(n, beats, d, .11)
    t = S.bus; mix = t['kick'] + t['snare'] * .9 + t['hats'] + t['bass'] + t['chop'] + t['pad'] + t['pluck'] + t['mar'] + t['perc'] + hall(t['snare'] * .35 + t['pluck'] * .5 + t['mar'] + t['perc'] + t['chop'] * .4, 1.6) * .28 + echo(t['pluck'] * .6 + t['mar'], S.b * .75, .4, 5, 3200) * .5; master(S.wrap(mix), 'calle')

def bass():
    """Port Bass: 126 bpm, G minor. A long low drum that bends, dry snare and clap, a cowbell figure, cut chords like an old video game, a voice machine that spells"""
    S = Song(126, 48); SN, C, H, O = snare(205, .10, 2100, .55), clap(), hat(.02, 8200), hat(.13, 6800); CH = [(43, [55, 58, 62, 65]), (43, [55, 58, 62, 67]), (39, [55, 58, 63, 67]), (41, [53, 57, 60, 65])]
    def boom(f, d): t = np.arange(int(d * SR)) / SR; x = np.sin(2 * np.pi * np.cumsum(f + 120 * np.exp(-t / .018)) / SR) * np.exp(-t / (d * .42)); return np.tanh(x * 1.7) * .8 * np.minimum(1, (d - t) / .03)
    def cow(v=1.): t = np.arange(int(.32 * SR)) / SR; return filt(np.sign(np.sin(2 * np.pi * 562 * t)) + np.sign(np.sin(2 * np.pi * 845 * t)), 'band', [620, 3800]) * (np.exp(-t / .018) * .6 + np.exp(-t / .09) * .4) * v
    def robot(n, d, seq): # a buzz through a throat, all on one note, gated in eighths
        t = np.arange(int(d * SR)) / SR; ph = 2 * np.pi * hz(n) * t; F = {'a': (780, 1150, 2700), 'e': (430, 1950, 2600), 'i': (300, 2250, 2950), 'o': (440, 820, 2700)}; y = np.zeros(len(t)); T = np.linspace(0, len(seq) - .001, len(t)).astype(int); fm = [np.array([F[q][j] for q in seq])[T] for j in range(3)]
        for h in range(1, int(5200 / hz(n))): fh = h * hz(n); y += np.sin(ph * h) * sum(a / (1 + ((fh - m) / w) ** 2) for m, w, a in zip(fm, (80, 100, 160), (1, .7, .35))) / h ** .35
        g = .5 + .5 * np.sign(np.sin(2 * np.pi * t / (S.b / 2) * 1. - .6)); return y / np.abs(y).max() * filt(g, 'low', 60, 1) * env(len(t), .01, 1, 1, .03, d - .05)
    BD = [(0, 1), (1.5, .8), (2.75, .7), (4, 1), (5.5, .8), (6, .9), (6.75, .6)]; CB = [(0, 1), (.5, .5), (1.25, .8), (1.75, .5), (2.5, .9), (3.25, .6), (3.5, .8)]
    for bar in range(S.bars):
        B = bar * 4; root, ch = CH[(bar // 2) % 4]; brk = 24 <= bar < 28; on = bar >= 2 and not brk
        if on and bar % 2 == 0:
            for q, v in BD: S.put('boom', B + q, boom(hz(root - 12), 1.05 if q in (0, 4) else .5), .85 * v)
        for q in (1, 3):
            if on: S.put('snare', B + q, SN, .62)
            if bar >= 8: S.put('snare', B + q, C, .30)
        for q in range(16):
            if on or bar < 2: S.put('hats', B + q / 4, H, [.13, .05, .09, .06][q % 4], .25)
        if on: S.put('hats', B + 2.5, O, .10, -.2)
        if bar >= 4 and (bar // 4) % 2 == 1 or brk:
            for q, v in CB: S.put('cow', B + q, cow(v), .16, -.3)
        if bar >= 8:
            for q, l in ((0, .22), (.75, .22), (1.5, .30), (2.75, .2), (3.25, .2)):
                for i, n in enumerate(ch): S.put('stab', B + q, saw(hz(n), l + .15, 800 + 900 * (bar % 8) / 8, 2400, .05, .5, detune=(-8, 8), seed=i, kind='square') * env(int((l + .15) * SR), .002, .12, .3, .04, l)[:, None], .075, (i - 1.5) * .3)
        for i, n in enumerate(ch[:3]): S.put('pad', B, saw(hz(n + 12), 4 * S.b + .8, 700 + (800 if brk else 0), detune=(-10, 0, 10), seed=i) * env(int((4 * S.b + .8) * SR), .4, 9, 1, .4, 4 * S.b)[:, None], .022)
    RIFF = [(0, 79), (.5, 77), (.75, 74), (1.5, 70), (2, 74), (2.5, 72), (3.25, 70), (4, 67), (5, 70), (5.5, 72), (6, 74), (6.75, 72), (7.25, 70)]
    for bar in list(range(16, 24, 2)) + list(range(32, 48, 2)):
        for at, n in RIFF: S.put('lead', bar * 4 + at, saw(hz(n), .34, 1900, 2600, .08, .4, detune=(-6, 6), kind='square') * env(int(.34 * SR), .003, .14, .35, .05, .2)[:, None], .13)
    for bar in list(range(12, 16, 2)) + list(range(24, 32, 2)): S.put('vox', bar * 4 + .5, robot(43, S.b * 3, 'oaeia'), .20); S.put('vox', bar * 4 + 4.5, robot(46 if bar % 4 else 41, S.b * 2, 'eoa'), .18, .15)
    beats = [b + q for b in range(8, S.bars * 4, 8) if not 96 <= b < 112 for q, _ in BD]
    for n, d in (('stab', .35), ('pad', .7), ('lead', .2)): S.duck(n, beats, d, .12)
    t = S.bus; gate = hall(t['snare'], .7, 300, 8000, .004); mix = t['boom'] * 1.1 + t['snare'] + gate * .22 + t['hats'] + t['cow'] + t['stab'] + t['pad'] + t['lead'] + t['vox'] + hall(t['cow'] * .4 + t['stab'] * .4 + t['vox'] * .6 + t['lead'] * .5, 1.5) * .24 + echo(t['lead'] + t['vox'] * .7 + t['cow'] * .4, S.b * .75, .45, 6, 3000) * .45; master(S.wrap(mix), 'bass')

def soul():
    """Low Tide: 78 bpm, E flat major with sevenths and ninths. Electric piano that trembles from side to side, a round bass, brushes, a muted horn that takes its time"""
    S = Song(78, 32); K, SN, H, SH = kick(120, 52, .20, .08), snare(200, .12, 1500, .35), hat(.03, 7000), shaker(.06); CH = [(39, [58, 62, 65, 67]), (36, [58, 63, 65, 70]), (41, [56, 60, 63, 67]), (34, [56, 60, 62, 67]), (43, [58, 62, 65, 70]), (36, [58, 63, 64, 70]), (41, [56, 60, 63, 67]), (34, [57, 60, 64, 67])]; sw = .07
    def rhodes(n, d, v): t = np.arange(int((d + .5) * SR)) / SR; f = hz(n); x = np.sin(2 * np.pi * f * t + (1.1 * v) * np.exp(-t / .35) * np.sin(2 * np.pi * f * t) + .35 * v * np.exp(-t / .05) * np.sin(2 * np.pi * f * 14 * t)) * np.exp(-t / 1.5); return x * np.where(t < d, 1, np.exp(-(t - d) / .09)) * np.minimum(1, t / .003) * v
    def horn(n, d): t = np.arange(int((d + .25) * SR)) / SR; return filt(saw(hz(n), d + .25, 1300, 900, .08, .5, detune=(-3, 3), vib=.007), 'band', [350, 2600]) * env(len(t), .055, .5, .75, .10, d)[:, None]
    for bar in range(S.bars):
        B = bar * 4; root, ch = CH[bar % 8]; brk = 16 <= bar < 18
        for i, n in enumerate(ch): S.put('keys', B + .012 * i, rhodes(n, 1.4 * S.b, .8), .15, (i - 1.5) * .15); S.put('keys', B + 1.5 + sw + .01 * i, rhodes(n, .5 * S.b, .5), .12); S.put('keys', B + 2.5 + sw + .008 * i, rhodes(n + (12 if i == 0 and bar % 2 else 0), 1.2 * S.b, .65), .14)
        if bar >= 2 and not brk:
            for q, v in ((0, 1), (1.75 + sw, .6), (2.5 + sw, .85)): S.put('kick', B + q, K, .75 * v)
            for q in (1, 3): S.put('snare', B + q, SN, .34)
            S.put('snare', B + 3.75 + sw, SN, .09)
            for q in range(8): S.put('hats', B + q / 2 + (sw if q % 2 else 0), H, [.10, .055][q % 2], .3)
            for q in range(4): S.put('hats', B + q + .5 + sw, SH, .09, -.35)
        for q, o, l in ((0, 0, 1.3), (1.75 + sw, 0, .5), (2.5 + sw, 7, .8), (3.5 + sw, 12 if bar % 2 else 10, .4)):
            if bar >= 1: S.put('bass', B + q, saw(hz(root + o - (12 if root + o > 48 else 0)), l * S.b + .12, 260, 300, .08, .3, detune=(0,)) * env(int((l * S.b + .12) * SR), .008, .5, .7, .05, l * S.b)[:, None], .50)
        for i, n in enumerate(ch[1:]): S.put('pad', B, saw(hz(n + 12), 4 * S.b + 1, 900, detune=(-9, -3, 3, 9), seed=i) * env(int((4 * S.b + 1) * SR), .8, 9, 1, .5, 4 * S.b)[:, None], .016 if bar >= 8 else .008)
    TUNE = [(1, 70, .9), (2, 74, .45), (2.5 + sw, 75, 1.2), (4.5 + sw, 74, .4), (5, 72, .4), (5.5 + sw, 70, 1.8), (9, 67, .4), (9.5 + sw, 70, .4), (10, 72, 1.6), (12.5 + sw, 70, .4), (13, 68, .4), (13.5 + sw, 67, 1.9), (17, 77, 1), (18.5 + sw, 75, .4), (19, 74, 1.2), (20.5 + sw, 72, .4), (21, 70, 1.8), (24.5 + sw, 72, .4), (25, 75, .9), (26, 74, .4), (26.5 + sw, 70, 1.4), (29, 69, .9), (30, 67, 1.4)]
    for start in (8, 18, 24):
        for at, n, d in TUNE:
            if start * 4 + at < S.bars * 4 - 1: S.put('horn', start * 4 + at, horn(n, d * S.b), .17, -.1)
    t = S.bus; w = np.arange(S.m) / SR; tr = .30 * np.sin(2 * np.pi * 4.6 * w); t['keys'] *= np.stack([1 + tr, 1 - tr], 1); mix = t['keys'] + t['kick'] + t['snare'] + t['hats'] + t['bass'] + t['pad'] + t['horn'] + hall(t['snare'] * .4 + t['keys'] * .4 + t['horn'] + t['pad'], 1.8, 250, 5000) * .26 + echo(t['horn'], S.b * .75, .35, 4, 2400) * .3; master(S.wrap(mix), 'soul', -14.)

def loop(x, over=2.):
    n = int(over * SR); a = x[:n] * np.sin(np.linspace(0, np.pi / 2, n))[:, None] + x[-n:] * np.cos(np.linspace(0, np.pi / 2, n))[:, None]; return np.concatenate([a, x[n:-n]])
def surf():
    """small waves on sand: each one swells, breaks from one side to the other, and runs out with a hiss"""
    D = 30; n = int(D * SR); t = np.arange(n) / SR; x = np.stack([filt(rng.normal(size=n), 'band', [60, 420]) for _ in (0, 1)], 1) * .22; at = -3.
    while at < D:
        L = rng.uniform(5.5, 8); a = rng.uniform(.55, 1); s = t - at; pan = rng.uniform(-.7, .7); brk = L * .38; sw = np.clip(s / brk, 0, 1) ** 3 * np.exp(-np.clip(s - brk, 0, None) / 1.1); wash = np.where(s > brk * .9, np.clip((s - brk * .9) / .5, 0, 1) * np.exp(-np.clip(s - brk * 1.2, 0, None) / 2.0), 0)
        for c in (0, 1): g = 1 + (pan if c else -pan) * .5; dl = .10 * (pan if c else -pan); m = np.roll(sw, int(dl * SR)); w = np.roll(wash, int(dl * 2 * SR)); x[:, c] += a * g * (filt(rng.normal(size=n), 'band', [90, 900]) * m * .9 + filt(rng.normal(size=n), 'band', [900, 7000]) * (m * .22 + w * .20 * (1 + .25 * filt(rng.normal(size=n), 'low', 9) * 8)))
        at += rng.uniform(3.2, 5.6)
    x = loop(x); save(x / np.abs(x).max() * .8, 'surf', '80k')
def gulls():
    """laughing gulls: falling cries with a rasp, single and in rows; six of them, two seconds each"""
    out = []
    for k in range(6):
        n = int(2.2 * SR); y = np.zeros(n); cries = [1, 3, 5, 2, 4, 1][k]; at = .05; f0 = rng.uniform(950, 1250)
        for i in range(cries):
            d = rng.uniform(.30, .5) if cries < 3 else rng.uniform(.13, .22); m = int(d * SR); s = np.arange(m) / m; f = f0 * (1.25 - .55 * s ** 1.4 + .18 * np.exp(-s * 14)) * (1 - .03 * i); ph = 2 * np.pi * np.cumsum(f) / SR; rasp = 1 + .55 * np.sin(2 * np.pi * rng.uniform(55, 80) * s * d); c = sum(np.sin(ph * h + h) * a for h, a in ((1, .55), (2, 1), (3, .7), (4, .35), (5, .2))) * rasp * np.sin(np.pi * np.clip(s * 1.02, 0, 1)) ** .5; j = int(at * SR)
            if j + m < n: y[j:j + m] += c
            at += d + rng.uniform(.05, .12)
        out.append(y)
    x = np.concatenate(out); x = np.stack([x, x], 1); x = filt(x, 'band', [700, 7500]); x = x + hall(x, 1.4, 500, 5000, .06) * .25; save(x / np.abs(x).max() * .8, 'gulls', '64k')
def rain():
    D = 14; n = int(D * SR); x = np.stack([filt(rng.normal(size=n), 'high', 1400, 1) * .10 + filt(rng.normal(size=n), 'band', [250, 1200]) * .05 for _ in (0, 1)], 1)
    for _ in range(5200): # drops: small, near and far, on stone and on tin
        i = rng.integers(0, n - 3000); m = int(rng.uniform(.004, .03) * SR); s = np.arange(m) / SR; f = rng.uniform(900, 6500); d = np.sin(2 * np.pi * f * s * (1 + s * 20)) * np.exp(-s / (m / SR / 5)) * rng.uniform(.02, 1) ** 3 * .55; p = rng.uniform(.15, .85); x[i:i + m, 0] += d * (1 - p); x[i:i + m, 1] += d * p
    x = loop(x, 1.5); save(x / np.abs(x).max() * .85, 'rain', '80k')
def crowd():
    """a terrace at some distance: forty people talking at once, each a buzz through a throat that keeps changing shape; now and then a laugh, a glass"""
    D = 24; n = int(D * SR); x = np.zeros((n, 2)); V = [(730, 1090, 2440), (570, 840, 2410), (300, 870, 2240), (440, 1020, 2240), (530, 1840, 2480), (390, 1990, 2550), (270, 2290, 3010), (490, 1350, 1690), (660, 1720, 2410)]
    for p in range(40):
        fem = rng.random() < .5; base = rng.uniform(175, 235) if fem else rng.uniform(95, 140); sc = 1.16 if fem else 1.; y = np.zeros(n); at = rng.uniform(-3, 2); g = rng.uniform(.25, 1) ** 1.5
        while at < D:
            for _ in range(rng.integers(4, 16)): # syllables of one sentence
                d = rng.uniform(.10, .24); i = int(at * SR); m = int(d * SR); at += d * rng.uniform(.95, 1.25)
                if i < 0 or i + m >= n: continue
                s = np.arange(m) / m; f = base * (1 + .16 * np.sin(at * 1.9 + p) + rng.uniform(-.08, .08)) * (1 + rng.uniform(-.12, .12) * s); ph = 2 * np.pi * np.cumsum(f) / SR; A, B = V[rng.integers(9)], V[rng.integers(9)]; c = np.zeros(m); fm = base
                for h in range(1, int(3600 / base)): fh = h * fm; ga = sum(a / (1 + ((fh - q * sc) / 95) ** 2) for q, a in zip(A, (1, .6, .25))); gb = sum(a / (1 + ((fh - q * sc) / 95) ** 2) for q, a in zip(B, (1, .6, .25))); c += np.sin(ph * h) * (ga * (1 - s) + gb * s) / h ** .45
                c *= np.sin(np.pi * s) ** .6 * rng.uniform(.4, 1); y[i:i + m] += c
                if rng.random() < .35: k = int(.05 * SR); y[i:i + k] += filt(rng.normal(size=k), 'band', [2500, 7000]) * .5 * np.hanning(k)
            at += rng.uniform(.4, 3.5)
        pn = rng.uniform(.1, .9); y = filt(y, 'low', rng.uniform(1500, 5000), 1) * g; x[:, 0] += y * np.sqrt(1 - pn); x[:, 1] += y * np.sqrt(pn)
    for _ in range(26): i = rng.integers(0, n - SR); m = int(.35 * SR); s = np.arange(m) / SR; f = rng.uniform(2300, 4800); c = (np.sin(2 * np.pi * f * s) + .6 * np.sin(2 * np.pi * f * 2.71 * s)) * np.exp(-s / rng.uniform(.03, .09)) * rng.uniform(.3, 1.3); p = rng.uniform(.1, .9); x[i:i + m, 0] += c * (1 - p); x[i:i + m, 1] += c * p
    x = x + hall(x, .7, 200, 4000, .01) * .5; x = filt(x, 'high', 140); x = loop(x); save(x / np.percentile(np.abs(x), 99.9) * .7, 'crowd', '80k')
if __name__ == '__main__':
    for n in (sys.argv[1:] or ['night', 'house', 'calle', 'bass', 'soul', 'surf', 'gulls', 'rain', 'crowd']): globals()[n]()
