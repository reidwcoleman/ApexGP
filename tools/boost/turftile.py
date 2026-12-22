# The turf tile for the pitch: blender/boostturf.py's two pictures into public/boost/turf.webp.
#   python3 tools/boost/turftile.py <folder>
# rgb: each spot's colour as a share of the turf's own average, over 3.2 (so 80 = the same, and the smaller
# versions a graphics chip makes of it average out right), with
# anything broader than a tuft taken out so the tile can't be seen repeating; how high the grass stands follows its brightness.
import sys
import numpy as np
from PIL import Image
d = sys.argv[1]
def load(f):
    import subprocess
    a = np.array(Image.open(f))
    if a.dtype == np.uint8:  # (PIL drops 16-bit RGB to 8: read it raw through ffmpeg)
        w, h = Image.open(f).size
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb48le', '-'], capture_output=True).stdout
        a = np.frombuffer(raw, '<u2').reshape(h, w, 3)
    return a[..., :3].astype(np.float64) / 65535
c = load(f'{d}/turf_rgb.png')
n = c.shape[0]
f = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n))
low = lambda x, k: np.fft.ifft2(np.fft.fft2(x) * np.exp(-(f / k) ** 2)).real
lum = c @ [0.2126, 0.7152, 0.0722]
c = c / np.maximum(low(lum, 7), 1e-4)[..., None]              # (no patch bigger than ~45 cm)
c = c / c.reshape(-1, 3).mean(0)                               # each channel's average is exactly 1
v = np.clip(c, 0, 3.2)
for _ in range(6):                                             # (what's cut off the top given back, so far off it's still 1)
    v = np.clip(v / v.reshape(-1, 3).mean(0), 0, 3.2)
out = v / 3.2
Image.fromarray(np.round(out * 255).astype(np.uint8)).save(f'{d}/turf.png')
print('mean', v.reshape(-1, 3).mean(0), 'spread', v.std())
