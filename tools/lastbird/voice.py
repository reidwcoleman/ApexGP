"""Sparrow, on the radio: the lines in src/lastbird/mission.ts read by Kokoro (Apache 2.0; its voices too), then put through a small speaker.
   node -e "import('./src/lastbird/mission.ts').then(m=>console.log(JSON.stringify(m.SAY)))" > W/say.json;  python voice.py W (needs kokoro-onnx, W/k.onnx, W/v.bin)"""
import sys, json, subprocess, os, numpy as np
from kokoro_onnx import Kokoro
W = sys.argv[1]; OUT = 'public/lastbird/snd'; say = json.load(open(f'{W}/say.json')); k = Kokoro(f'{W}/k.onnx', f'{W}/v.bin'); rng = np.random.default_rng(3); tot = 0; lens = {}
FAST = {'breach': 1.22, 'run': 1.16, 'scuttle': 1.1, 'ready': 1.18, 'loud': 1.1, 'half': 1.12}
for n, s in say.items():
    a, R = k.create(s, voice='bf_emma', speed=FAST.get(n, 1.04), lang='en-gb'); a = np.asarray(a, np.float32); q = np.where(np.abs(a) > .01)[0]; a = a[max(0, q[0] - 400):q[-1] + 1500]
    f = np.fft.rfft(a); h = np.fft.rfftfreq(len(a), 1 / R); f *= 1 / (1 + (330 / np.maximum(h, 1)) ** 6) / (1 + (h / 3500) ** 8) * (1 + 1.1 * np.exp(-((h - 1900) / 800) ** 2)); a = np.fft.irfft(f, len(a)); a = np.tanh(a / np.abs(a).max() * 3.2) * .8
    hiss = lambda m: np.convolve(rng.normal(size=m), [1, -.7], 'same') * .05; p = int(R * .09); o = np.concatenate([hiss(p) * 1.6, a + hiss(len(a)) * .35, hiss(int(R * .12)) * 1.8 * np.linspace(1, .3, int(R * .12))]); b = np.sin(2 * np.pi * 1450 * np.arange(int(R * .045)) / R) * .16; o[:len(b)] += b * np.hanning(len(b)) * 2; lens[n] = round(len(o) / R, 2)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k', f'{OUT}/v_{n}.mp3'], input=(o * .85).astype(np.float32).tobytes(), check=True); tot += os.path.getsize(f'{OUT}/v_{n}.mp3')
print(tot // 1024, 'KB', lens)
