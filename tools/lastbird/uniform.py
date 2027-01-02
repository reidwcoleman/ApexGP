"""Rocketbox's soldiers (MIT) made into a hired crew: no flags, no names, no army's pattern.  python3 tools/lastbird/uniform.py SRC_AVATARS
Writes assets-src/rocketbox/avatars/<name>; then: node tools/build_rocketbox.mjs --only Military_Male_01,Military_Male_03,Military_Male_04 --no-anims"""
import sys, os, shutil, glob, numpy as np
from PIL import Image, ImageFilter
SRC = sys.argv[1]; OUT = 'assets-src/rocketbox/avatars'
# cloth's colour, and where the sleeve's badges are (x0, y0, x1, y1) with where to take cloth from instead (dx, dy)
CREW = {'Military_Male_01': ('sm002', (.060, .066, .078), [((250, 1060, 430, 1305), (0, 232))]),
        'Military_Male_03': ('sm004', (.115, .108, .082), [((240, 1005, 470, 1235), (-175, 60))]),
        'Military_Male_04': ('sm005', (.085, .098, .088), [((250, 1060, 430, 1305), (0, 232))])}
for n, (k, tint, badges) in CREW.items():
    d = f'{OUT}/{n}'; os.makedirs(d, exist_ok=True)
    for f in glob.glob(f'{SRC}/{n}/*'):
        if f.endswith('.fbx') or 'normal' in f or 'specular' in f or 'head_color' in f: shutil.copy(f, d)
    im = Image.open(f'{SRC}/{n}/{k}_body_color_acu.tga').convert('RGB')
    for (x0, y0, x1, y1), (dx, dy) in badges:
        m = Image.new('L', (x1 - x0, y1 - y0), 0); m.paste(255, (14, 14, x1 - x0 - 14, y1 - y0 - 14)); m = m.filter(ImageFilter.GaussianBlur(7))
        im.paste(im.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy)), (x0, y0), m)
    a = np.asarray(im).astype(np.float32) / 255; hi, lo = a.max(-1), a.min(-1); sat = (hi - lo) / np.maximum(hi, 1e-3)
    skin = ((sat > .34) & (a[..., 0] > a[..., 1] * 1.12) & (a[..., 1] > a[..., 2]) & (hi > .3)).astype(np.float32); skin = np.asarray(Image.fromarray((skin * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)[..., None] / 255
    L = (a ** 2.2) @ np.array([.3, .59, .11], np.float32); t = np.array(tint, np.float32)
    web = np.clip((.22 - sat) / .22, 0, 1)[..., None]                       # webbing and plates: a touch darker and greyer
    c = (np.clip(L, .004, 1) / .2)[..., None] ** .55 * t * (1 - .25 * web)
    o = c * (1 - skin) + (a ** 2.2) * skin
    Image.fromarray((np.clip(o, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{d}/{k}_body_color.tga'); print(n)
