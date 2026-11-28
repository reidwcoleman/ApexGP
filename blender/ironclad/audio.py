"""Synthesized soundtracks for the story films: an original score (drone, frame drums, reedy
flute theme) plus sound effects placed on the shot timeline. python3 post/audio.py <film> <seconds> <events.json>"""
import sys, json, math, wave, os
import numpy as np

SR = 44100
rng = np.random.default_rng(7)

def env(n, a, d, sus=1.0):
    e = np.ones(n) * sus
    na = max(1, int(a * SR)); nd = max(1, int(d * SR))
    e[:na] = np.linspace(0, 1, na) if na < n else np.linspace(0, 1, n)[:n]
    if nd < n:
        e[-nd:] *= np.linspace(1, 0, nd)
    return e

def lowpass(x, fc):
    # one-pole, run twice
    a = math.exp(-2 * math.pi * fc / SR)
    y = np.empty_like(x); s = 0.0
    for _ in range(2):
        for i in range(len(x)):
            s = (1 - a) * x[i] + a * s
            y[i] = s
        x = y.copy()
    return y

def lp_fast(x, fc):
    # FFT brick-ish lowpass for long buffers
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (f / fc) ** 4)
    return np.fft.irfft(X, len(x))

def bp_fast(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (f / hi) ** 4) * (1 - 1 / (1 + (f / lo) ** 4))
    return np.fft.irfft(X, len(x))

def noise(sec):
    return rng.standard_normal(int(sec * SR))

def place(buf, x, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= buf.shape[0]:
        return
    n = min(len(x), buf.shape[0] - i)
    l = math.cos((pan + 1) * math.pi / 4); r = math.sin((pan + 1) * math.pi / 4)
    buf[i:i + n, 0] += x[:n] * gain * l * 1.41
    buf[i:i + n, 1] += x[:n] * gain * r * 1.41

# ------------------------------------------------------------------ instruments

def flute(f, d):
    n = int(d * SR); t = np.arange(n) / SR
    vib = np.minimum(1, t / 0.4) * 0.012 * f * np.sin(2 * math.pi * 5.2 * t)
    ph = 2 * math.pi * np.cumsum(f + vib) / SR
    x = 0.8 * (2 / math.pi) * np.arcsin(np.sin(ph)) + 0.15 * np.sin(2 * ph)
    br = bp_fast(rng.standard_normal(n), f * 1.5, f * 3) * 0.08
    return (x + br) * env(n, 0.07, min(0.25, d * 0.3), 0.85)

def drum(f=70, d=0.6):
    n = int(d * SR); t = np.arange(n) / SR
    fr = f * 0.6 + f * 1.2 * np.exp(-t * 18)
    x = np.sin(2 * math.pi * np.cumsum(fr) / SR) * np.exp(-t * 7)
    return x

def slap(d=0.12):
    n = int(d * SR)
    return bp_fast(rng.standard_normal(n), 900, 3000) * np.exp(-np.arange(n) / SR * 40)

def drone(sec, root=73.42, bright=300):
    n = int(sec * SR); t = np.arange(n) / SR
    x = np.zeros(n)
    for f, det in ((root, -0.004), (root, 0.0035), (root * 1.5, 0.002), (root / 2, 0)):
        ph = 2 * math.pi * f * (1 + det) * t
        x += 2 * ((ph / (2 * math.pi)) % 1) - 1
    x = lp_fast(x, bright) * 0.25
    return x * env(n, 3, 3)

def pad(sec, freqs, gain=0.2):
    n = int(sec * SR); t = np.arange(n) / SR
    x = sum(np.sin(2 * math.pi * f * t + 0.3 * np.sin(2 * math.pi * 0.2 * t)) for f in freqs)
    return x / len(freqs) * gain * env(n, 2.5, 3)

THEME = [(0, 4), (1, 2), (4, 6), (3, 2), (1, 2), (0, 6), (None, 2), (7, 4), (8, 2), (7, 2), (4, 4), (3, 2), (1, 2), (0, 8), (None, 4),
         (-5, 2), (0, 2), (4, 4), (7, 6), (8, 2), (10, 4), (8, 2), (7, 2), (4, 4), (1, 2), (0, 10), (None, 6)]

def theme(buf, t0, bpm=84, gain=0.22, octave=0, upto=None):
    s16 = 60 / bpm / 4
    t = t0
    for n, L in THEME:
        if upto and t > upto:
            break
        if n is not None:
            place(buf, flute(293.66 * 2 ** ((n + 12 * octave) / 12), L * s16 * 1.05), t, gain)
        t += L * s16

def drums(buf, t0, t1, bpm=84, gain=0.5, busy=False):
    s16 = 60 / bpm / 4
    t = t0; i = 0
    while t < t1:
        b = i % 16
        if b in (0, 10) or (busy and b == 6):
            place(buf, drum(), t, gain)
        if b in (4, 12):
            place(buf, slap(), t, gain * 0.35)
        if busy and b % 2 == 1:
            place(buf, slap(0.06), t, gain * 0.1)
        t += s16; i += 1

# ------------------------------------------------------------------ sfx

def wind(sec, g=0.08):
    return lp_fast(noise(sec), 350) * g * (1 + 0.4 * np.sin(np.arange(int(sec * SR)) / SR * 0.5))

def roar(sec, fc=500, rise=True):
    x = lp_fast(noise(sec), fc) + 0.3 * bp_fast(noise(sec), 60, 140)
    n = len(x)
    e = np.linspace(0.2, 1, n) if rise else np.linspace(1, 0.1, n)
    return x * e * env(n, 0.5, 1.0)

def thud(g=1.0):
    return drum(45, 1.2) * g + lp_fast(noise(1.2), 200) * np.exp(-np.arange(int(1.2 * SR)) / SR * 4) * 0.6

def hydraulic(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    return (bp_fast(noise(sec), 300, 900) * 0.4 + 0.2 * np.sin(2 * math.pi * (120 + 40 * t / sec) * t)) * env(n, 0.1, 0.3)

def step(metal=False):
    n = int(0.12 * SR)
    x = lp_fast(rng.standard_normal(n), 900 if not metal else 2500) * np.exp(-np.arange(n) / SR * 35)
    if metal:
        x += 0.15 * np.sin(2 * math.pi * 1800 * np.arange(n) / SR) * np.exp(-np.arange(n) / SR * 30)
    return x

def static(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    x = bp_fast(noise(sec), 2000, 6000) * 0.05 * (0.6 + 0.4 * (np.sin(t * 37) > 0.7))
    x += 0.04 * np.sin(2 * math.pi * 60 * t) + 0.02 * np.sin(2 * math.pi * 120 * t)
    return x * env(n, 0.2, 0.4)

def chirp(kind='happy'):
    notes = {'happy': [880, 1175, 1480], 'curious': [740, 990, 880], 'fierce': [660, 990, 1320, 990]}[kind]
    out = np.zeros(int(0.6 * SR))
    for i, f in enumerate(notes):
        n = int(0.13 * SR); t = np.arange(n) / SR
        fr = f * (1 + 0.15 * t / 0.13) + 18 * np.sin(2 * math.pi * 28 * t)
        x = np.sin(2 * math.pi * np.cumsum(fr) / SR) * env(n, 0.01, 0.06)
        j = int(i * 0.1 * SR); out[j:j + n] += x[:len(out) - j]
    return out * 0.5

def whoosh(sec=0.8, lo=200, hi=3000):
    n = int(sec * SR)
    x = noise(sec)
    # sweep by crossfading three bands
    a = bp_fast(x, lo, lo * 3); b = bp_fast(x, lo * 3, hi); k = np.linspace(0, 1, n)
    return (a * (1 - k) + b * k) * env(n, sec * 0.4, sec * 0.5)

def boom(g=1.0):
    n = int(2.5 * SR); t = np.arange(n) / SR
    x = lp_fast(noise(2.5), 1200) * np.exp(-t * 2.2) + drum(40, 2.5) * 1.2
    return x * g

def crackle(sec):
    n = int(sec * SR); x = np.zeros(n)
    for _ in range(int(sec * 30)):
        i = rng.integers(0, n - 2000)
        x[i:i + 2000] += rng.standard_normal(2000) * np.exp(-np.arange(2000) / 200) * rng.random() * 0.3
    return x + lp_fast(noise(sec), 300) * 0.15

# ------------------------------------------------------------------ films

def build(film, total, ev):
    buf = np.zeros((int((total + 1) * SR), 2))
    place(buf, wind(total + 1, 0.07 if film != 'interlude' else 0.09), 0, 1.0)
    if film == 'prologue':
        place(buf, pad(total, [146.83, 220.0, 293.66], 0.12), 0)
        place(buf, drone(total, 73.42, 260), 0, 0.6)
        theme(buf, 0.8, gain=0.2)
        theme(buf, 26.5, gain=0.12, octave=0)
        drums(buf, ev['descent'], ev['holo'], gain=0.45)
        drums(buf, ev['walkoff'], total - 1, gain=0.55, busy=True)
        place(buf, whoosh(2.2, 150, 2500), ev['space'] + 0.6, 0.6, -0.3)
        place(buf, roar(ev['landing'] - ev['descent'], 700), ev['descent'], 0.5)
        place(buf, roar(3.6, 900, rise=False), ev['landing'], 0.6)
        place(buf, thud(0.9), ev['landing'] + 3.3, 0.8)
        place(buf, hydraulic(2.4), ev['landing'] + 3.8, 0.6)
        for k in range(10):
            place(buf, step(k < 4), ev['ramp'] + 0.4 + k * 0.55, 0.35)
        place(buf, static(ev['pip'] - ev['holo']), ev['holo'] + 0.4, 1.0)
        place(buf, chirp('curious'), ev['pip'] + 1.0, 0.9, -0.2)
        place(buf, chirp('happy'), ev['pip'] + 2.4, 0.9, -0.2)
        for k in range(12):
            place(buf, step(), ev['walkoff'] + 0.3 + k * 0.55, 0.3)
    elif film == 'interlude':
        place(buf, drone(total, 69.3, 220), 0, 0.8)
        place(buf, pad(total, [138.6, 164.8, 207.65], 0.1), 0)
        drums(buf, ev['kreelholo'], ev['pulse'], gain=0.35)
        drums(buf, ev['gateopen'], total, gain=0.6, busy=True)
        for k in range(10):
            place(buf, step(), ev['gatewide'] + 0.3 + k * 0.55, 0.3)
        place(buf, roar(ev['kaelno'] - ev['kreelholo'], 300) * 0.3, ev['kreelholo'], 0.5)
        place(buf, static(ev['kaelno'] - ev['kreelholo'] - 2.4), ev['kreelholo'] + 2.4, 1.2)
        place(buf, step(True), ev['kaelno'] + 1.6, 0.6)
        place(buf, chirp('fierce'), ev['pulse'] + 0.7, 1.0, -0.2)
        place(buf, whoosh(0.7, 200, 4000), ev['pulse'] + 1.25, 0.9)
        place(buf, boom(0.9), ev['pulse'] + 1.3 + 31 / 24, 0.8, 0.3)
        place(buf, hydraulic(6.0) * 1.5, ev['gateopen'] + 1.0, 0.7)
        place(buf, thud(0.5), ev['gateopen'] + 1.0, 0.6)
    elif film == 'taken':
        place(buf, drone(total, 65.4, 240), 0, 0.9)
        place(buf, pad(total, [130.8, 155.6, 196.0], 0.12), 0)
        place(buf, roar(ev['sky'] - ev['beam'] + 2, 400) * 0.6, ev['beam'], 0.6)
        place(buf, hydraulic(ev['sky'] - ev['beam']) * 0.6, ev['beam'], 0.5)
        for k in range(8):
            place(buf, step(), ev['beam'] + 0.5 + k * 0.33, 0.4)
        place(buf, roar(1.6, 1200), ev['reach'] + 0.3, 0.6)
        place(buf, chirp('fierce'), ev['beam'] + 2.0, 0.9)
        place(buf, chirp('curious'), ev['reach'] + 1.2, 0.6)
        place(buf, roar(5, 300, rise=False), ev['sky'], 0.5)
        theme(buf, ev['alone'] + 0.5, bpm=66, gain=0.16)
        place(buf, static(ev['launch'] - ev['alone'] - 1), ev['alone'] + 0.5, 0.8)
        place(buf, roar(total - ev['launch'], 900), ev['launch'], 0.9)
        drums(buf, ev['launch'], total, bpm=96, gain=0.6, busy=True)
    elif film == 'finale':
        place(buf, drone(total, 55.0, 200), 0, 1.0)
        place(buf, pad(total, [110.0, 116.5, 164.8], 0.12), 0)
        hum = np.sin(2 * np.pi * 110 * np.arange(int(ev['turn'] * SR)) / SR) * 0.08
        place(buf, hum, 0, 1.0)
        for k in range(8):
            place(buf, step(True), ev['enter'] + 0.3 + k * 0.5, 0.35)
        theme(buf, ev['token'] + 4.0, bpm=60, gain=0.22)
        place(buf, chirp('happy'), ev['turn'] + 1.0, 1.0)
        place(buf, whoosh(2.5, 100, 5000), ev['turn'] + 0.5, 0.9)
        for k in range(6):
            place(buf, boom(0.8), ev['turn'] + 3.4 + k * 0.17, 0.6, (k % 3 - 1) * 0.5)
        drums(buf, ev['escape'], ev['breakup'], bpm=120, gain=0.7, busy=True)
        for k in range(7):
            place(buf, boom(0.7), ev['escape'] + 0.2 + k * 0.5, 0.5, (k % 3 - 1) * 0.5)
        for k in range(10):
            place(buf, boom(1.0), ev['breakup'] + 0.25 + k * 0.37, 0.6, (k % 3 - 1) * 0.4)
        place(buf, pad(total - ev['breakup'] - 5, [293.66, 369.99, 440.0, 587.33], 0.25), ev['breakup'] + 5.4, 1.0)
    elif film == 'ending':
        place(buf, pad(total, [146.83, 185.0, 220.0, 293.66], 0.16), 0)
        theme(buf, 0.8, bpm=72, gain=0.2)
        place(buf, static(ev['ring'] - ev['holt'] - 0.5), ev['holt'] + 0.3, 0.7)
        place(buf, chirp('happy'), ev['ring'] + 3.4, 1.0)
        place(buf, chirp('happy'), ev['ring'] + 5.0, 0.8)
        place(buf, roar(total - ev['depart'], 800), ev['depart'], 0.8)
        drums(buf, ev['depart'], total, bpm=72, gain=0.45)
        theme(buf, ev['depart'] + 1.0, bpm=72, gain=0.24, octave=0)
    # normalize + fades
    peak = np.max(np.abs(buf)) + 1e-9
    buf = buf / peak * 0.85
    n = buf.shape[0]
    fi = int(1.0 * SR); fo = int(2.0 * SR)
    buf[:fi] *= np.linspace(0, 1, fi)[:, None]
    buf[-fo:] *= np.linspace(1, 0, fo)[:, None]
    return buf

def write(path, buf):
    x = (np.clip(buf, -1, 1) * 32767).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(x.tobytes())

if __name__ == '__main__':
    film, total, evp = sys.argv[1], float(sys.argv[2]), sys.argv[3]
    ev = json.load(open(evp))
    buf = build(film, total, ev)
    out = os.path.join(os.path.expanduser('~/Ironclad/render/post'), f'{film}.wav')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    write(out, buf)
    print('wrote', out, total)
