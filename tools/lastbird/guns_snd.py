"""One shot of each gun, cut from the Free Firearm Sound Library (CC0) and given some weight.  python3 tools/lastbird/guns_snd.py LIB_DIR"""
import subprocess, sys, os, numpy as np
R, OUT, L = 48000, 'public/lastbird/snd', sys.argv[1]
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).copy()
def save(a, n, br=96):
    a = (np.clip(a, -1, 1) * 32767).astype(np.int16); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{br}k', f'{OUT}/{n}.mp3'], input=a.tobytes(), check=True)
def band(a, lo, hi):
    f = np.fft.rfft(a); q = np.fft.rfftfreq(len(a), 1 / R); f *= (1 / (1 + (lo / np.maximum(q, 1)) ** 4)) * (1 / (1 + (q / hi) ** 4)); return np.fft.irfft(f, len(a))
rng = np.random.default_rng(4); N = lambda s: int(s * R)
def dress(a, body, thump, tail, drive, bright):
    """body: seconds kept; thump (hz, how much); tail: the echo off steel and water"""
    n = N(body + .35); a = np.pad(a, (0, max(0, n - len(a))))[:n]; a = a / np.abs(a).max(); t = np.arange(n) / R
    a = a * np.where(t < body, 1, np.exp(-(t - body) * 14)); a = a + bright * band(a, 2600, 16000)
    f0, k = thump; a = a + k * np.sin(2 * np.pi * np.cumsum(f0 * (.55 + 1.9 * np.exp(-t * 30))) / R) * np.exp(-t * 15) * (1 - np.exp(-t * 900))
    ir = rng.normal(size=N(.6)) * np.exp(-np.arange(N(.6)) / R * 7); ir[:N(.012)] = 0; w = np.fft.irfft(np.fft.rfft(a, n + len(ir)) * np.fft.rfft(ir, n + len(ir)))[:n]; w = band(w, 180, 3600); a = a + tail * w / np.abs(w).max()
    a = np.tanh(a * drive) / np.tanh(drive); a[-N(.08):] *= np.linspace(1, 0, N(.08)); return band(a, 32, 18000) * .96
G = {  # which takes: file, when
 'ar': ([('AR-15/D_24P', .54), ('AR-15/D_24P', 3.91), ('AR-15/D_32P', .7)], .34, (74, .75), .34, 2.3, .5),
 'ak': ([('AK-47/C_28P', .61), ('AK-47/C_28P', 3.25), ('AK-47/C_31P', 4.41)], .36, (64, .95), .38, 2.5, .3),
 'smg': ([('Carl Gustav M45/G_20P', 5.26), ('Carl Gustav M45/G_31P', .31), ('Carl Gustav M45/G_31P', 3.5)], .26, (92, .6), .28, 2.1, .5),
 'pistol': ([('../ppq', 1.08), ('../ppq', 5.24)], .3, (86, .7), .34, 2.2, .45),
 'shotgun': ([('Mossberg/N_30P', 1.69), ('Nova/O_21P', .43)], .5, (50, 1.25), .5, 2.8, .25),
 'sniper': ([('Tikka/W_29P', .57), ('Savage 10 .300 Blackout/T_17P', .86)], .7, (44, 1.4), .7, 3.0, .35),
 'dmr': ([('SKS/U_19P', 2.61), ('SKS/U_19P', 8.01)], .45, (58, 1.0), .48, 2.5, .35)}
for k, (takes, body, th, tail, dr, br) in G.items():
    for i, (f, at) in enumerate(takes):
        a = load(f'{L}/{f}.wav'); s = N(at - .03); w = a[s:s + N(1.3)]; on = np.argmax(np.abs(w) > .3 * np.abs(w).max()); save(dress(w[max(0, on - 30):], body, th, tail, dr, br), f'{k}{i + 1}')
# ---- small mechanical things: struck steel, worked out as a few ringing notes and a tick
def strike(notes, ring, tick, n=.22, bright=5200):
    t = np.arange(N(n)) / R; a = sum(k * np.sin(2 * np.pi * f * t + rng.random() * 6) * np.exp(-t * ring * (.7 + f / 4000)) for f, k in notes); h = band(rng.normal(size=len(t)), 900, bright) * np.exp(-t * 170); return a * .4 + h / np.abs(h).max() * tick
def seq(parts, n):
    o = np.zeros(N(n))
    for at, a, g in parts: i = N(at); m = min(len(a), len(o) - i); o[i:i + m] += a[:m] * g
    return np.tanh(o / np.abs(o).max() * 1.6) * .8
def slide(n, lo, hi): t = np.arange(N(n)) / R; a = band(rng.normal(size=len(t)), lo, hi) * np.sin(np.pi * t / n) ** 1.4; return a / np.abs(a).max()
poly, steel, big = [(620, 1), (1130, .7), (1910, .5)], [(1450, 1), (2310, .8), (3720, .6), (5100, .3)], [(410, 1), (760, .8), (1290, .6), (2500, .4)]
save(seq([(0, strike(steel, 55, .9), .8), (.03, slide(.13, 900, 5000), .35)], .24), 'magout'); save(seq([(0, slide(.09, 800, 4200), .3), (.085, strike(poly, 42, 1), 1), (.1, strike(steel, 60, .7), .55)], .32), 'magin')
save(seq([(0, strike(steel, 48, 1), .8), (.02, slide(.08, 1200, 6500), .5), (.105, strike(big, 36, 1), 1), (.112, strike(steel, 44, .8), .7)], .36), 'bolt'); save(seq([(0, strike(steel, 50, 1), .9), (.07, slide(.12, 1000, 6000), .5), (.2, strike(steel, 46, 1), 1), (.33, strike(big, 40, 1), .9)], .55), 'rebolt')
save(seq([(0, slide(.1, 600, 4000), .5), (.09, strike(big, 32, 1), 1), (.24, slide(.09, 700, 4600), .5), (.32, strike(big, 30, 1.1), 1)], .5), 'pump'); save(seq([(0, strike(poly, 50, .8), 1), (.05, strike(steel, 70, .5), .5)], .2), 'shell'); save(strike(steel, 70, .5, .12), 'dry')
save(seq([(0, strike([(3100, 1), (4700, .8), (6900, .5)], 22, .2, .3), 1), (.11, strike([(3300, 1), (5100, .6)], 26, .15, .2), .5), (.19, strike([(3250, 1), (5000, .6)], 30, .1, .15), .3)], .42), 'brass')
for i in range(3): save(strike([(700 + 240 * i + 90 * k * k, 1 / (k + 1)) for k in range(6)], 17, 1.2, .5, 9000), f'clang{i + 1}', 80)     # a round on plate
for i in range(4): a = strike([(118 + 22 * i, 1), (236 + 30 * i, .7), (410, .45), (980, .2)], 19, .5, .3, 2600); save(a / np.abs(a).max() * .8, f'step{i + 1}', 64)     # a boot on deck plate
def boom(n, f, g): t = np.arange(N(n)) / R; a = band(rng.normal(size=len(t)), 24, 900) * np.exp(-t * 2.2) * 1.0; a = a / np.abs(a).max() + 1.2 * np.sin(2 * np.pi * np.cumsum(f * (.5 + 2 * np.exp(-t * 9))) / R) * np.exp(-t * 3.2); c = band(rng.normal(size=len(t)), 700, 9000) * np.exp(-t * 11); a = a + c / np.abs(c).max() * .7; a = np.tanh(a * g); a[-N(.3):] *= np.linspace(1, 0, N(.3)); return a * .95
save(boom(2.2, 42, 1.8), 'boom', 96); save(boom(4.5, 30, 2.4), 'bigboom', 96)
print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB', len(os.listdir(OUT)), 'files')
