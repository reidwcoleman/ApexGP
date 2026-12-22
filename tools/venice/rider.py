"""The arm's own pictures (kept by blender/venice/bike.py), the sleeve dyed, seams and shade put in -> public/venice/t/rider_c.webp, rider_n.webp"""
import numpy as np, cv2, os
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); z = np.load(R + '/assets-src/venice/build/arm_tex.npz'); N = 2048
up = lambda a: cv2.resize(a, (N, N), interpolation=cv2.INTER_CUBIC); c, r, n = (up(np.clip(z[k], 0, 1).astype(np.float32)) for k in 'crn')
m = np.zeros((N, N), np.uint8); t = z['slv_uv'].copy(); t[..., 1] = 1 - t[..., 1]; cv2.fillPoly(m, [np.round(q * N).astype(np.int32) for q in t], 255) if False else [cv2.fillConvexPoly(m, np.round(q * N).astype(np.int32), 255) for q in t]
m = cv2.GaussianBlur(cv2.dilate(m, np.ones((9, 9))), (0, 0), 1.5).astype(np.float32)[..., None] / 255; l = c.mean(2, keepdims=True); mean = float((l * m).sum() / m.sum()); k = np.clip(l / mean, .25, 2.4) ** .45
rng = np.random.default_rng(2); fuzz = cv2.GaussianBlur(rng.normal(0, 1, (N, N)).astype(np.float32), (0, 0), 1.1); fuzz = (fuzz / fuzz.std())[..., None]; cloud = cv2.resize(rng.normal(0, 1, (24, 24)).astype(np.float32), (N, N), interpolation=cv2.INTER_CUBIC)[..., None]
dye = np.array([.205, .245, .275]); jersey = dye * k * (1 + .05 * fuzz + .05 * cloud); yy = np.linspace(0, 1, N)[:, None, None]
skin = np.clip((c[..., :1] - c[..., 2:]) / .12, 0, 1); glove = np.clip(c * 1.25 + .045, 0, 1) * (1 + .10 * fuzz); s2 = c * (1 + .018 * fuzz) * np.array([.97, .93, .92]); out = glove * (1 - skin) + s2 * skin; out = out * (1 - m) + jersey * m
ao = np.clip(r[..., :1], 0, 1); out *= (.62 + .38 * ao); ro = np.clip(r[..., 1:2] * (1 - m) + .88 * m, 0, 1); ro = np.where(skin > .5, np.clip(ro, .42, .62), ro)
nn = np.dstack([n[..., 0], n[..., 1], ro[..., 0]]); T = R + '/public/venice/t/'
for a, f, q in ((out, 'rider_c', 88), (nn, 'rider_n', 92)):
    b = (np.clip(a, 0, 1)[..., ::-1] * 255 + .5).astype(np.uint8); cv2.imwrite(T + f + '.webp', b, [cv2.IMWRITE_WEBP_QUALITY, q]); cv2.imwrite(T + 'low/' + f + '.webp', cv2.resize(b, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q - 6]); print(f, os.path.getsize(T + f + '.webp') // 1024, 'KB')
