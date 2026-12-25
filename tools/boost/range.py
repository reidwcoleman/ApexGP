# Poplar Park's mountains are real ones: the Teton Range, from the U.S. Geological Survey (public domain).
#   python3 tools/boost/range.py <folder> public/boost
# <folder> holds elev.npy (3DEP elevation, metres, a square of -110.98..-110.62 by 43.60..43.90, north at the top) and
# photo.png (USGSImageryOnly tiles of the same square). Seen from the valley floor looking west, turned to stand
# behind the orange end, drawn to a tenth of its size and as far off as that makes it.
# Out: range.bin (a grid of 16-bit heights) and range.webp (the ground's colour with its own light divided out,
# the crevices darkened) with range_n.webp (its slopes, finer than the grid).
import sys, json, struct, gzip, subprocess, os
import numpy as np, cv2
src, out = sys.argv[1], sys.argv[2]
e = np.load(src + '/elev.npy').astype(np.float32)
H = e.shape[0]
ph = cv2.imread(src + '/photo.png')[:, :, ::-1].astype(np.float32) / 255
# metres: the square is 29.0 km across, 33.3 km tall. Kept: the wall itself, its east face and what stands behind
x0, x1, y0, y1 = 0.16, 0.72, 0.02, 0.98
W, D = 2048, 1024          # along the range (north-south), and up toward it (east to west)
ys = np.linspace(y0, y1, W, dtype=np.float32)       # left to right as seen from the valley looking west: south to north
xs = np.linspace(x1, x0, D, dtype=np.float32)       # near (east) to far (west)
def sample(im, wx, wy, w, d):
    a = np.linspace(y1, y0, w, dtype=np.float32) * (im.shape[0] - 1)
    b = np.linspace(x1, x0, d, dtype=np.float32) * (im.shape[1] - 1)
    mx, my = np.meshgrid(b, a, indexing='ij')
    return cv2.remap(im, mx, my, cv2.INTER_LINEAR if w >= 1024 else cv2.INTER_AREA)
s = max(1, ph.shape[0] / W)
el = sample(cv2.GaussianBlur(e, (0, 0), 0.7), 0, 0, W, D)
col = sample(cv2.GaussianBlur(ph, (0, 0), s * 0.45), 0, 0, W, D)
floor = 2070.0
h = np.maximum(el - floor, 0)
span = ((y1 - y0) * 33300, (x1 - x0) * 29000)       # metres on the ground
dx, dy = span[0] / W, span[1] / D
# slopes: along the range, and up away from the valley
gx = cv2.Sobel(el, cv2.CV_32F, 1, 0) / 8 / dx
gy = cv2.Sobel(el, cv2.CV_32F, 0, 1) / 8 / dy
n = np.dstack([-gx, -gy, np.ones_like(gx)])
n /= np.linalg.norm(n, axis=2, keepdims=True)
# the photo's own sunlight taken out: the light on it guessed by fitting its brightness to the slopes
lin = np.clip(col, 0.004, 1) ** 2.2
L = lin @ np.float32([0.2126, 0.7152, 0.0722])
rock = (h > 700) & (L > 0.03)
A = np.c_[n.reshape(-1, 3)[rock.ravel()][::97], np.ones(int(rock.sum()))[::97]]
fit, *_ = np.linalg.lstsq(A, np.log(L.ravel()[rock.ravel()][::97]), rcond=None)
shade = np.exp(np.clip((n @ fit[:3]) - float(np.median(n[rock] @ fit[:3])), -1.1, 1.0))
alb = lin / shade[:, :, None]
# the darkest patches left are cast shadows: filled from the colour round about
La = alb @ np.float32([0.2126, 0.7152, 0.0722])
soft = cv2.GaussianBlur(alb, (0, 0), 14)
Ls = soft @ np.float32([0.2126, 0.7152, 0.0722])
dark = np.clip((0.5 * Ls - La) / (0.4 * Ls + 1e-4), 0, 1)[:, :, None]
dark = cv2.GaussianBlur(dark, (0, 0), 1.2)
dark = dark[:, :, None] if dark.ndim == 2 else dark
hue = soft / np.maximum(Ls, 1e-4)[:, :, None]
alb = alb * (1 - dark) + hue * (Ls * 0.8)[:, :, None] * dark
# crevices: how much of the sky each place sees, near and far
ao = np.ones_like(el)
for r, k in ((3, 0.35), (10, 0.35), (32, 0.4)):
    m = cv2.GaussianBlur(el, (0, 0), r)
    ao *= 1 - k * np.clip((m - el) / (r * dx * 0.45), 0, 1)
rgb = np.clip(alb * ao[:, :, None], 0, 1)
print('albedo mean', rgb[rock].mean(0), 'fit', fit)
def save(name, im, q, size=None):
    if size: im = cv2.resize(im, size, interpolation=cv2.INTER_AREA)
    p = f'{out}/{name}.png'
    cv2.imwrite(p, im)
    subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '6', p, '-o', f'{out}/{name}.webp'], check=True)
    os.remove(p)
c8 = (np.clip(rgb / 0.6, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)[:, :, ::-1]
n8 = np.dstack([n[:, :, 0] * 0.5 + 0.5, n[:, :, 1] * 0.5 + 0.5, np.zeros_like(gx)])
n8 = (n8 * 255 + 0.5).astype(np.uint8)[:, :, ::-1]
save('range', c8, 80)
# (Chromebook mode's: what range() in surround.ts does to the colour, done here once)
c = np.clip(rgb / 0.6, 0, 1) * 0.6
g = (c @ np.float32([0.3, 0.5, 0.2]))[:, :, None]
green = np.clip((c[:, :, 1] - np.maximum(c[:, :, 0], c[:, :, 2])) / 0.05, 0, 1)[:, :, None]
green = green * green * (3 - 2 * green) * 0.8
c = (g * 0.45 + c * 0.55) * (1 - green) + c * np.float32([0.55, 0.72, 0.6]) * green
save('range_low', (np.clip(c / 0.6, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)[:, :, ::-1], 76, (1024, 512))
save('range_n', n8, 82)
# the grid: closer together where it's steep and near is no use from the pitch: evenly spaced will do
for tag, gw, gd in (('', 320, 104), ('_low', 120, 22)):
    big = cv2.resize(h, (gw * 4, gd * 4), interpolation=cv2.INTER_AREA)
    # (each point the mean of its cell pulled halfway to the cell's top, or the summits are planed off)
    c = big.reshape(gd, 4, gw, 4)
    g = c.mean((1, 3)) * 0.4 + c.max((1, 3)) * 0.6
    q = np.round(g / 2200 * 65535).clip(0, 65535).astype(np.uint16)
    dq = np.diff(q.astype(np.int32), axis=1, prepend=0) & 65535
    raw = struct.pack('<II', gw, gd) + (dq & 255).astype(np.uint8).tobytes() + (dq >> 8).astype(np.uint8).tobytes()
    open(f'{out}/range{tag}.bin', 'wb').write(gzip.compress(raw, 9))
print('span m', span, 'top', h.max())
os.system(f'ls -la {out}/range*')
cv2.imwrite(src + '/range_prev.jpg', np.vstack([c8, n8]))
