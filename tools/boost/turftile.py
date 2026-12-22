# The turf tile for the pitch: blender/boostturf.py's two pictures into public/boost/turf.webp.
#   python3 tools/boost/turftile.py <folder> [orbit|reef]
# (or of blender/boostdeck.py's, the other arenas' floors, wear worked into them here: same numbers, 512 cm)
# rgb: each spot's colour as a share of the turf's own average, over 3.2 (so 80 = the same, and the smaller
# versions a graphics chip makes of it average out right), with
# anything broader than a tuft taken out so the tile can't be seen repeating; how high the grass stands follows its brightness.
import sys
import numpy as np
from PIL import Image
d = sys.argv[1]
which = sys.argv[2] if len(sys.argv) > 2 else 'turf'
def load(f):
    import subprocess
    a = np.array(Image.open(f))
    if a.dtype == np.uint8:  # (PIL drops 16-bit RGB to 8: read it raw through ffmpeg)
        w, h = Image.open(f).size
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb48le', '-'], capture_output=True).stdout
        a = np.frombuffer(raw, '<u2').reshape(h, w, 3)
    return a[..., :3].astype(np.float64) / 65535
c = load(f'{d}/{which}_rgb.png')
n = c.shape[0]
f = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n))
low = lambda x, k: np.fft.ifft2(np.fft.fft2(x) * np.exp(-(f / k) ** 2)).real
lum = c @ [0.2126, 0.7152, 0.0722]
if which == 'turf':
    c = c / np.maximum(low(lum, 7), 1e-4)[..., None]          # (no patch bigger than ~45 cm)
else:
    r = np.random.default_rng(5)
    band = lambda lo, hi, sx=1, sy=1: (lambda q: q / q.std())(np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n))) * (lambda g: np.exp(-(g / hi) ** 2) - np.exp(-(g / lo) ** 2))(np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n / sx, np.fft.fftfreq(n) * n / sy)))).real)
    if which == 'orbit':                                       # (brushed one way, a few scuffs)
        k = 1 + 0.018 * band(20, 200, 1, 0.12) + 0.02 * band(4, 14) + 0.012 * band(80, 300)
    else:                                                      # (stone: grain, pits, broad stains)
        pit = np.clip(band(60, 160) - 1.7, 0, 1.2)
        k = 1 + 0.045 * band(30, 200) + 0.05 * band(5, 18) - 0.22 * pit
    c = c * np.clip(k, 0.4, 1.6)[..., None]
c = c / c.reshape(-1, 3).mean(0)                               # each channel's average is exactly 1
v = np.clip(c, 0, 3.2)
for _ in range(6):                                             # (what's cut off the top given back, so far off it's still 1)
    v = np.clip(v / v.reshape(-1, 3).mean(0), 0, 3.2)
out = v / 3.2
Image.fromarray(np.round(out * 255).astype(np.uint8)).save(f'{d}/{which}.png')
print('mean', v.reshape(-1, 3).mean(0), 'spread', v.std())
