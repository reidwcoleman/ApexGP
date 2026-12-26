"""A look at a source without Blender (ray casting): shot.py in.glb out.jpg yaw length [hide regex] [show regex]  -> every material in its own colour + legend.
shots are in the car's frame (nose +z)"""
import sys, re, colorsys, numpy as np; sys.path.insert(0, __file__.rsplit('/', 1)[0]); import glb
from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; from PIL import Image, ImageDraw
VIEWS = [((2.9, 1.3, 4.6), (0, .5, .2), 34), ((2.9, 1.3, -4.6), (0, .5, -.2), 34), ((6.5, .9, 0), (0, .55, 0), 42), ((.36, .98, -.35), (.3, .75, 1.2), 85), ((0, .7, 4.5), (0, .5, 0), 30), ((0, .7, -4.5), (0, .5, 0), 30)]
def cast(P, N, C, view, W=1000, H=620):
    e, t, fov = (np.array(view[0], float), np.array(view[1], float), view[2]); f = t - e; f /= np.linalg.norm(f); r = np.cross(f, (0, 1, 0)); r /= np.linalg.norm(r); u = np.cross(r, f); k = np.tan(np.radians(fov / 2)); x, y = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2); D = (f + r * x[..., None] * k + u * y[..., None] * k * H / W).reshape(-1, 3).astype(np.float32); O = np.repeat(e[None].astype(np.float32), len(D), 0)
    s = rs.EmbreeScene(); TriangleMesh(s, P.astype(np.float32)); q = s.run(O, D, output=1); h = q['primID']; ok = h >= 0; img = np.full((W * H, 3), .86); hh = h[ok]; n = N[hh].mean(1); d = D[ok] / np.linalg.norm(D[ok], axis=1, keepdims=True); fl = np.sign((n * d).sum(1)); n = -n * fl[:, None]; back = fl > 0
    L = np.array([.4, .8, .45]); sh = .35 + .5 * np.clip(n @ L, 0, 1) + .25 * np.abs((n * d).sum(1)); c = C[hh] * sh[:, None]; c[back] *= .55; img[ok] = c; return (np.clip(img, 0, 1).reshape(H, W, 3) * 255).astype(np.uint8)
def hues(n): return np.array([colorsys.hsv_to_rgb(i * .381966 % 1, (.35, .7, 1)[i % 3], (.95, .6, .8, 1)[(i * 5) % 4]) for i in range(n)])
def sheet(out, P, N, idx, names, cols=None, views=VIEWS):
    c = hues(len(names)) if cols is None else np.array(cols); im = [cast(P, N, c[idx], v) for v in views]; rows = (len(im) + 1) // 2; S = Image.new('RGB', (2000, 620 * rows + 22 * ((len(names) + 4) // 5)), (255, 255, 255)); d = ImageDraw.Draw(S)
    for i, x in enumerate(im): S.paste(Image.fromarray(x), (1000 * (i % 2), 620 * (i // 2)))
    for i, n in enumerate(names): x, y = 400 * (i % 5), 620 * rows + 22 * (i // 5); d.rectangle((x, y, x + 40, y + 18), fill=tuple(int(v * 255) for v in c[i])); d.text((x + 46, y + 4), n[:52], fill=(0, 0, 0))
    S.save(out, quality=88)
if __name__ == '__main__':
    f, out, yaw, L = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]); hide = sys.argv[5] if len(sys.argv) > 5 else ''; show = sys.argv[6] if len(sys.argv) > 6 else ''; ps = glb.Glb(f).parts(); a = np.radians(yaw); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    ps = [p for p in ps if not (hide and re.search(hide, p.name + '|' + p.mn)) and (not show or re.search(show, p.name + '|' + p.mn))]; A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T; lo, hi = A.min(0), A.max(0); k = L / (hi[2] - lo[2]); o = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); names = sorted({p.mn for p in ps}); ix = np.concatenate([np.full(len(p.P), names.index(p.mn)) for p in ps])
    sheet(out, ((A - o) * k).reshape(-1, 3, 3), np.concatenate([p.N for p in ps]) @ R.T, ix, [f'{n} {int((ix == i).sum())}' for i, n in enumerate(names)])
