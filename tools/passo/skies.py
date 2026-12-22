"""Photographed skies (Poly Haven, CC0) as the game's skies: python3 tools/passo/skies.py -> public/passo/sky/<id>.webp + src/passo/skies.json
Rows run from the horizon (top of the file) to straight up; stored as sqrt(radiance / 6), radiance scaled so the sky without its sun averages 1.
The json holds where the sun stands and the colours the light is made of, so sky, haze and lamplight agree."""
import os, json, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); SRC = open(f'{ROOT}/tools/passo/sky.py').read().split('def hdr(p):')[1].split('\na = hdr(')[0]; exec('def hdr(p):' + SRC)
SKIES = dict(cumulus='kloofendal_48d_partly_cloudy', clear='kloofendal_43d_clear', low='table_mountain_2', gold='wasteland_clouds', dusk='belfast_sunset', grey='kloofendal_overcast', storm='overcast_soil', desert='qwantani_late_afternoon', morning='kloppenheim_06', night='qwantani_night')
def one(kv):
    k, n = kv; a = hdr(f'{ROOT}/assets-src/passo/hdri4k/{n}_puresky.hdr'); H, W = a.shape[:2]; u = a[:H // 2][::-1].copy(); l = u.mean(2); el = np.linspace(0, np.pi / 2, H // 2)[:, None]; w = np.cos(el) * np.ones((1, W))
    y, x = np.unravel_index((l * (l > np.percentile(l, 99.9))).argmax(), l.shape); m = l > np.percentile(l, 99.9); ys, xs = np.nonzero(m); near = np.abs(((xs - x + W / 2) % W) - W / 2) < W / 24; xc = x + (((xs[near] - x + W / 2) % W) - W / 2).mean(); yc = ys[near].mean()
    cap = np.percentile(l, 98.5) * 1.6; u *= np.minimum(1, cap / np.maximum(l, 1e-5))[..., None]; mean = (u.mean(2) * w).sum() / w.sum(); u /= mean
    if k == 'night': u = u.mean(2, keepdims=True) * np.array((.72, .92, 1.3)); g = np.linspace(0, 1, H // 2)[:, None, None]; hz = np.median(u[H // 2 // 3:], axis=(0, 1)); u = np.maximum(u - hz * .75, 0) * (g > .02) * 1.6 * np.clip(g * 5, 0, 1) + hz * (.25 + .9 * np.exp(-g * 6)); u = np.minimum(u, 6); u /= (u.mean(2) * w).sum() / w.sum()
    avg = lambda e0, e1: [round(float(v), 3) for v in (u * (w * ((el >= e0) & (el < e1)))[..., None]).sum((0, 1)) / (w * ((el >= e0) & (el < e1))).sum()]
    os.makedirs(f'{ROOT}/public/passo/sky', exist_ok=True); q = np.sqrt(np.clip(u / 6, 0, 1)) * 255; q += np.random.default_rng(1).random(q.shape[:2])[..., None] * .8 - .4   # a grain too fine to see, so that a clear sky has no steps in it
    im = Image.fromarray(np.uint8(np.clip(q + .5, 0, 255))).resize((4096, 1024), Image.LANCZOS); p = f'{ROOT}/public/passo/sky/{k}.webp'; im.save(p, quality=93, method=6)
    return k, dict(u=round(float(xc / W % 1), 4), el=round(float(yc / (H // 2) * 90), 1), zen=avg(.6, 1.6), hor=avg(.02, .22)), os.path.getsize(p) // 1024
if __name__ == '__main__':
    with ProcessPoolExecutor(5) as ex: R = list(ex.map(one, SKIES.items()))
    json.dump({k: v for k, v, _ in R}, open(f'{ROOT}/src/passo/skies.json', 'w'), separators=(',', ':'))
    for k, v, z in R: print(k, v, z, 'KB')
