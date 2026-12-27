"""Rain and thunder out of free recordings (docs/biscayne/credits/play.md): cut, cleaned, levelled, looped.
   assets-src/biscayne/venv/bin/python -I tools/biscayne/audio/weather.py    reads assets-src/biscayne/wet/audio, writes public/biscayne/audio/{rain_soft,rain_hard,rain_roof,thunder_0..5}.m4a"""
import os, subprocess, sys, numpy as np
from scipy.signal import butter, sosfiltfilt
SR = 44100; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); SRC = ROOT + '/assets-src/biscayne/wet/audio/'; OUT = ROOT + '/public/biscayne/audio/'
def read(f, at, sec, ch=2): p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(max(0, at)), '-t', str(sec), '-i', SRC + f, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True); return np.frombuffer(p.stdout, np.float32).reshape(-1, ch).astype(float)
def filt(x, kind, f, o=2): return sosfiltfilt(butter(o, np.array(f) / (SR / 2) if np.ndim(f) else f / (SR / 2), kind, output='sos'), x, axis=0)
def rms(x): return np.sqrt((x ** 2).mean())
def loop(x, sec, fade=1.5):
    n, m = int(sec * SR), int(fade * SR); y = x[:n + m].copy(); k = np.linspace(0, 1, m)[:, None]; y[:m] = y[:m] * np.sqrt(k) + y[n:n + m] * np.sqrt(1 - k); return y[:n]
def even(x, w=.6):
    """takes gusts and passing cars out of a loop: the level follows the middle one"""
    n = int(w * SR); e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(n) / n, 'same')) + 1e-6; return x * np.clip(np.median(e) / e, .4, 2.5)[:, None]
def save(name, x, level=None, peak=.9, rate=72):
    if level: x = x * level / rms(x)
    x = np.tanh(x / peak * .9) * peak if np.abs(x).max() > peak else x; p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'aac', '-b:a', f'{rate}k', '-movflags', '+faststart', OUT + name + '.m4a'], stdin=subprocess.PIPE); p.communicate(x.astype(np.float32).tobytes()); print(name, round(len(x) / SR, 1), 's  level', round(20 * np.log10(rms(x)), 1), ' peak', round(float(np.abs(x).max()), 2), os.path.getsize(OUT + name + '.m4a') // 1024, 'KB')
# rain: light on leaves and pavement; a downpour (two places of a long steady one laid over each other, one of them slower: larger drops, more body); on cloth and sheet over the head
save('rain_soft', loop(even(filt(read('lightrain.wav', 60, 16), 'high', 160)), 13), .10)
a, b = read('fall.oga', 250, 18), read('fall.oga', 135, 18); s = np.arange(int(16.6 * SR)) * .72; low = np.stack([np.interp(s, np.arange(len(b)), b[:, c]) for c in (0, 1)], 1); n = min(len(a), len(low)); hard = filt(a[:n], 'high', 120) + 1.5 * filt(low[:n][:, ::-1], 'band', [90, 5200]); save('rain_hard', loop(even(hard), 14), .13)
save('rain_roof', loop(even(filt(read('tent.ogg', 104, 16), 'high', 90)), 13), .12)
# thunder: [file, about where, length, how it is heard]
def strike(i, f, at, sec, lp=None, level=.8, back=.05):
    x = read(f, at - 1.2, sec + 2.4); e = np.abs(filt(x, 'high', 40)).max(1); w = int(.01 * SR); k = e[:len(e) // w * w].reshape(-1, w).max(1); top = k[:int(3.2 / .01)].max(); on = int(np.argmax(k > top * (.22 if lp is None else .10)) * w); x = x[max(0, on - int(back * SR)):][:int(sec * SR)]; x = filt(x, 'high', 24)
    if lp: x = filt(x, 'low', lp, 1)
    n = len(x); f0 = int((.004 if lp is None else .5) * SR); x[:f0] *= np.linspace(0, 1, f0)[:, None]; t = np.arange(n) / n; x *= (np.clip((1 - t) / .45, 0, 1) ** 1.5)[:, None]; save(f'thunder_{i}', x / np.abs(x).max() * level, None, .95, 64)
strike(0, 'thunderstorm_rh.ogg', 44, 9); strike(1, 'thunderstorm_rh.ogg', 85, 9); strike(2, 'clap_rh.wav', 3, 11)
strike(3, 'thunderstorm_rh.ogg', 155, 12, 1500, .6); strike(4, 'after3.ogg', 194, 13, 700, .6); strike(5, 'dist.flac', 111, 11, 900, .6)
