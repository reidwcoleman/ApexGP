"""What the Keys' ground is told beforehand, as round-ended strokes per 256 m tile: public/biscayne/ground/k_keys.binz (read by src/biscayne/ground/masks.ts).
  sort 1 yard (round the homes, and the lot of the house), 2 wheel track (the two ruts of the drive), 3 bare (under houses and before shops: nothing grows).
  (Sort 0, the fallen leaves under the trees, the game works out itself from the places of the trees it has fetched anyway: 140 KB not sent twice.)
  Only changes with the buildings or the lot: venv python tools/biscayne/ground/keysmask.py"""
import os, sys, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); sys.path.insert(0, ROOT + '/tools/biscayne'); import bx
PUB = ROOT + '/public/biscayne/'; T = 256
LOT = np.array([(-2951.6, 5760.7), (-2935.4, 5749.1), (-2917.3, 5774.2), (-2933.5, 5785.9)])
LANE_END, DRIVE_YAW = np.array([-2920.0, 5778.0]), -2.518   # (docs/biscayne/KEYS.md: the drive runs from the lane's end toward the water)
HOMES = (5, 6, 18, 19)   # house, villa, stilt house, trailer (tools/biscayne/geo: building types)
SHOPS = (0, 1, 2, 4, 11)   # what the Keys draw as a shop or a works (src/biscayne/build/keys_look.ts), under 2300 m2

def rng(x, z, k=0):
    """a number of 0..1 that belongs to the place"""
    v = np.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453
    return v - np.floor(v)

def homes():
    B = bx.read(PUB + 'geo/buildings.binz')[0]; pts, start, kind = B['pts'].reshape(-1, 2).astype(float), B['start'], B['type']
    out = []
    for i in range(len(start) - 1):
        if int(kind[i]) not in HOMES: continue
        p = pts[start[i]:start[i + 1]]
        if len(p) < 3 or p[:, 1].mean() < 4200: continue
        c = p.mean(0); u, s, vt = np.linalg.svd(p - c, full_matrices=False); a = vt[0]; b = np.array([-a[1], a[0]])
        la, lb = (p - c) @ a, (p - c) @ b; c = c + a * (la.max() + la.min()) / 2 + b * (lb.max() + lb.min()) / 2; L, W = np.ptp(la) / 2, np.ptp(lb) / 2
        h = max(L - W, 0.)
        # the yard: round the house, lopsided as yards are
        q = rng(c[0], c[1]); side = b * (q - .5) * 5.
        out.append((*(c - a * h + side), *(c + a * h + side), W + 4.2 + 2.6 * rng(c[0], c[1], 2), 1))
        out.append((*(c - a * h), *(c + a * h), max(W - .35, .8), 3))
    return out

def shops():
    """before a shop: crushed rock from wall to road, driven on, no grass at the door; thin grass round the rest"""
    B = bx.read(PUB + 'geo/buildings.binz')[0]; pts, start, kind = B['pts'].reshape(-1, 2).astype(float), B['start'], B['type']; out = []
    for i in range(len(start) - 1):
        if int(kind[i]) not in SHOPS: continue
        p = pts[start[i]:start[i + 1]]
        if len(p) < 3 or p[:, 1].mean() < 4200: continue
        q = np.roll(p, -1, 0); area = (p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum() / 2
        if abs(area) > 2300: continue
        L = np.hypot(*(q - p).T); e = int(np.argmax(B['front'][start[i]:start[i + 1]] * 30. + np.minimum(L, 25) + np.minimum(B['gap'][start[i]:start[i + 1]], 20) * .4))   # (the front keys_look.ts takes)
        a, b = p[e], q[e]; u = (b - a) / L[e]; n = np.array([u[1], -u[0]]) * (1 if area > 0 else -1); c = p.mean(0); r = rng(c[0], c[1])
        out.append((*(a + n * 1.2), *(b + n * 1.2), 1.9 + .5 * r, 3))
        out.append((*(a + u * L[e] * .1 + n * (3.4 + r)), *(b - u * L[e] * (.05 + .2 * r) + n * (3.8 + r)), 3.4 + 1.2 * r, 3))
        out.append((*(a + n * 2.), *(b + n * 2.), 8. + 2. * r, 1))
    return out

def lot():
    """the house's lot: a yard up to its edges, two ruts from the lane to where the truck stands"""
    out = []
    u = (LOT[2] - LOT[1]) / np.linalg.norm(LOT[2] - LOT[1]); c = LOT.mean(0); wide = np.linalg.norm(LOT[1] - LOT[0]) / 2; long = np.linalg.norm(LOT[2] - LOT[1]) / 2
    for off in (-.42, 0, .42):
        o = np.array([-u[1], u[0]]) * off * wide
        out.append((*(c + o - u * (long - wide * .7)), *(c + o + u * (long - wide * .7)), wide * .62, 1))
    f = np.array([np.sin(DRIVE_YAW), np.cos(DRIVE_YAW)]); r = np.array([-f[1], f[0]])
    for side in (-.82, .82):
        t = -5.
        while t < 24.:
            L = 1.6 + 2.4 * rng(t, side)
            p0 = LANE_END + f * t + r * (side + .12 * np.sin(t * .31 + side)); p1 = LANE_END + f * (t + L) + r * (side + .12 * np.sin((t + L) * .31 + side))
            out.append((*p0, *p1, .24 + .10 * rng(t, side, 3), 2))
            t += L + (.0 if rng(t, side, 4) < .7 else .5)
    # under the house (on stilts) nothing grows
    at = np.array([-2934.78, 5769.57]); yaw = .624; a = np.array([np.cos(yaw), -np.sin(yaw)])
    out.append((*(at - a * 2.), *(at + a * 2.), 3.2, 3))
    return out

def write():
    S = homes() + shops() + lot(); tiles = {}
    for q, (x0, z0, x1, z1, r, c) in enumerate(S):
        R = r + 1.
        for ix in range(int(np.floor((min(x0, x1) - R) / T)), int(np.floor((max(x0, x1) + R) / T)) + 1):
            for iz in range(int(np.floor((min(z0, z1) - R) / T)), int(np.floor((max(z0, z1) + R) / T)) + 1):
                tiles.setdefault((ix, iz), []).append(q)
    seg, w, at, n = [], [], {}, 0
    for (ix, iz), L in sorted(tiles.items()):
        at[f'{ix}_{iz}'] = [n, len(L)]; n += len(L); L.sort(key=lambda q: (S[q][5], round(S[q][1] / 8), S[q][0]))   # (near ones side by side: the file packs small)
        for q in L:
            x0, z0, x1, z1, r, c = S[q]; seg.append((x0 - ix * T, z0 - iz * T, x1 - ix * T, z1 - iz * T)); w.append((min(r, 15.9), c))
    seg = np.round(np.array(seg) * 16).astype(np.int16); w = np.array(w); w = np.stack([np.round(w[:, 0] * 16), w[:, 1]], 1).astype(np.uint8)
    fn = PUB + 'ground/k_keys.binz'; bx.write(fn + '.part', dict(seg=seg, w=w), dict(tiles=at), small=dict(seg=[1] * 4, w=[1] * 2)); os.replace(fn + '.part', fn)
    print('k_keys', len(S), 'strokes', len(at), 'tiles', os.path.getsize(fn) // 1024, 'KB')

if __name__ == '__main__':
    write()
