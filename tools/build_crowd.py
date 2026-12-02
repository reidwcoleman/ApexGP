#!/usr/bin/env python3
"""Cut the Higgsfield (Mirelo SFX) crowd recordings into the game's crowd samples.

Sources (git-ignored): assets-src/generated/audio/{bed,crowd_cheer,burst,gasp}.mp3
Output: public/audio/crowd/{bed,swell,burst,gasp}.mp3, mono 44.1 kHz, levels matched.

  bed    the 10 s murmur (the game crossfades its ends into a loop after decoding: MP3 padding
         would click if the seam were baked in here)
  swell  the 8 s cheer: rises, holds, fades (the random cheers through a race)
  burst  the eruption of the 5 s cheer (lights out, overtakes, the flag)
  gasp   the rising "oooh" of the 4 s gasp, with a fade (crashes)
"""
import subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets-src/generated/audio'
OUT = ROOT / 'public/audio/crowd'
SR = 44100


def load(name):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(SRC / name), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def seg(x, t0, t1):
    return x[int(t0 * SR):int(t1 * SR)].copy()


def fade(x, fin=0.0, fout=0.0):
    n = len(x)
    if fin:
        k = int(fin * SR)
        x[:k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    if fout:
        k = int(fout * SR)
        x[n - k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    return x


def dc_hp(x, fc=40.0):
    # one-pole high-pass: rumble in the recordings would only muddy the engine
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    p = px = 0.0
    for i, v in enumerate(x):
        p = a * (p + v - px)
        px = v
        y[i] = p
    return y


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def norm(x, db):
    """Steady part to `db` dBFS RMS (the loudest second, so short peaks line up)."""
    w = SR
    loud = max(rms_db(x[i:i + w]) for i in range(0, max(1, len(x) - w), w // 4))
    return x * 10 ** ((db - loud) / 20)


def save(x, name):
    OUT.mkdir(parents=True, exist_ok=True)
    peak = np.max(np.abs(x))
    if peak > 0.97:
        x = x * (0.97 / peak)
    p = subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                        '-c:a', 'libmp3lame', '-b:a', '80k', str(OUT / name)], input=x.astype(np.float32).tobytes())
    if p.returncode:
        sys.exit(f'ffmpeg failed on {name}')
    print(f'{name}: {len(x) / SR:.2f} s, {rms_db(x):.1f} dBFS rms, {(OUT / name).stat().st_size // 1024} KB')


bed = dc_hp(load('bed.mp3'))
save(norm(bed, -20), 'bed.mp3')

swell = fade(dc_hp(load('crowd_cheer.mp3')), 0.05, 1.2)
save(norm(swell, -16), 'swell.mp3')

burst = fade(seg(dc_hp(load('burst.mp3')), 1.40, 5.0), 0.04, 1.4)
save(norm(burst, -16), 'burst.mp3')

gasp = fade(seg(dc_hp(load('gasp.mp3')), 2.30, 4.0), 0.12, 0.55)
save(norm(gasp, -16), 'gasp.mp3')
