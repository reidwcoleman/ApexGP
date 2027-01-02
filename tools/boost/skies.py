# The photographed skies: Poly Haven's "pure skies" (CC0), 4K .hdr files in, small pictures out.
#   python3 tools/boost/skies.py <folder with the .hdr files> <out folder> [name ...]
# Only what's over the horizon is kept (from 4 degrees under it to straight up). The sun itself is taken out (the
# game draws its own, brighter than a picture can hold), the rest stored as the square root of its share of
# the sky's top brightness. Prints what src/boost/render/skies.ts wants: where the sun stands, the top, the colours.
import sys, json, subprocess, os
import numpy as np, cv2
src, out, only = sys.argv[1], sys.argv[2], sys.argv[3:]
SKIES = {
    'day': 'kloofendal_48d_partly_cloudy', 'keys': 'rustig_koppie', 'morning': 'table_mountain_1', 'sunset': 'belfast_sunset',
    'gold': 'wasteland_clouds', 'cloudy': 'kloofendal_overcast', 'rain': 'overcast_soil', 'snow': 'aristea_wreck',
}
LOW = 4.0
info = {}
for name, f in SKIES.items():
    if only and name not in only: continue
    im = cv2.imread(f'{src}/{f}.hdr', cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
    H, W = im.shape[:2]
    L = im @ np.float32([0.2126, 0.7152, 0.0722])
    b = cv2.GaussianBlur(np.minimum(L[:H // 2 + 20], 5e4), (0, 0), W / 700)
    sy, sx = np.unravel_index(int(b.argmax()), b.shape)
    el, az = 90 - (sy + 0.5) / H * 180, (sx + 0.5) / W * 360
    # directions of every pixel, to measure by how far from the sun they are
    rows = int(round(H * (90 + LOW) / 180))
    im, L = im[:rows], L[:rows]
    y, x = np.mgrid[0:rows, 0:W].astype(np.float32)
    e, a = np.radians(90 - (y + 0.5) / H * 180), np.radians((x + 0.5) / W * 360)
    E, A = np.radians(el), np.radians(az)
    cosd = np.sin(e) * np.sin(E) + np.cos(e) * np.cos(E) * np.cos(a - A)
    away = np.degrees(np.arccos(np.clip(cosd, -1, 1)))
    w = np.cos(e) * (e > 0)
    top = float(np.percentile(L[(away > 9) & (e > 0)], 99.7)) * 1.35
    mean = [float((im[:, :, k] * np.minimum(1, top / np.maximum(L, 1e-6)) * w).sum() / w.sum()) for k in range(3)]
    # over the top: brought down keeping its colour, so the sky round the sun rolls off instead of clipping flat
    k = np.where(L > top * 0.6, (top * 0.6 + top * 0.4 * (1 - np.exp(-(L - top * 0.6) / (top * 0.4)))) / np.maximum(L, 1e-6), 1)
    im = im * k[:, :, None]
    # the last degrees of a pure sky, under the horizon, are its own mirror: held at the horizon's colour
    hz = (e > np.radians(0.5)) & (e < np.radians(6)) & (away > 25)
    zn = e > np.radians(65)
    col = lambda m: [round(float(im[:, :, c][m].mean()) / (sum(mean) / 3), 3) for c in range(3)]
    s = np.sqrt(np.clip(im / top, 0, 1))
    for tag, wd, q in (('', 4096, 90),):
        h = round(rows * wd / W)
        t = cv2.resize(s, (wd, h), interpolation=cv2.INTER_AREA) if wd != W else s
        p = f'{out}/sky_{name}{tag}'
        cv2.imwrite(p + '.png', (t[:, :, ::-1] * 255 + 0.5).astype(np.uint8))
        subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '6', '-sharp_yuv', p + '.png', '-o', p + '.webp'], check=True)
        os.remove(p + '.png')
    m = sum(mean) / 3
    info[name] = dict(el=round(el, 1), az=round(az, 1), top=round(top / m, 2), hor=col(hz), zen=col(zn), mean=[round(c / m, 3) for c in mean], kb=[os.path.getsize(f'{out}/sky_{name}{t}.webp') // 1024 for t in ('',)])
    print(name, json.dumps(info[name]), flush=True)
