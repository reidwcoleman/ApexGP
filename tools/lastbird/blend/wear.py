# What the steel looks like close to, out of Poly Haven's scans (CC0), a kilobyte or two at a time.  python3 wear.py TEXS
#   wear.webp   R paint's own unevenness, G where rust has come through, B where paint has chipped off a floor
#   rust_c/_n, paint_n, tread (normal in RG, height in B), planks from Flatline's
import sys, numpy as np
from PIL import Image, ImageFilter
T, OUT = sys.argv[1], 'public/lastbird/'; P = 1024
def im(n): return Image.open(f'{T}/{n}.jpg').convert('RGB').resize((P, P), Image.LANCZOS)
def arr(n): return np.asarray(im(n)).astype(np.float32) / 255
def flat(a, r=90): b = np.asarray(Image.fromarray((np.clip(np.pad(a, P // 4, 'wrap'), 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[P // 4:-P // 4, P // 4:-P // 4] / 255; return a - b
lum = lambda a: a @ np.array([.3, .59, .11], np.float32)
paint = np.clip(.5 + flat(lum(arr('green_metal_rust_c'))) * 2.2 + flat(lum(arr('blue_metal_plate_c'))) * 1.2, 0, 1)
r = arr('rusty_painted_metal_c'); rust = np.clip((r[..., 0] - r[..., 2] * 1.05) * 3.2, 0, 1)
chip = np.clip((lum(arr('concrete_floor_painted_c')) - .2) * 3.2, 0, 1)
Image.fromarray((np.stack([paint, rust, chip], -1) * 255).astype(np.uint8)).save(OUT + 'wear.webp', quality=88, method=6)
im('rusty_metal_02_c').save(OUT + 'rust_c.webp', quality=82, method=6)
def nrm(a, b, f):
    n = np.asarray(im(a)).astype(np.float32); o = n.copy(); o[..., 2] = lum(arr(b)) * 255; Image.fromarray(o.astype(np.uint8)).save(OUT + f, quality=88, method=6)
nrm('rusty_painted_metal_n', 'rusty_painted_metal_c', 'rust_n.webp'); nrm('green_metal_rust_n', 'green_metal_rust_c', 'paint_n.webp'); nrm('metal_plate_n', 'metal_plate_c', 'tread_n.webp'); nrm('painted_concrete_02_n', 'painted_concrete_02_c', 'floor_n.webp')
print('rust covers', rust.mean().round(3), 'chips', chip.mean().round(3))
