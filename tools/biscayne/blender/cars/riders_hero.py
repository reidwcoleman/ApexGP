"""The player's own figure at the wheel of the old pickup: put together from the pieces the walking man is made of (head 'player', lashes, cropped hair, the clothes of the outfit he wears, watch), posed at the wheel in numpy,
his colours baked into a picture of his own as people/material.ts works them out (skin tone, dye, print, painted crop, brows, stubble, tattoo, sun).
    heavy.sh cpu <cars venv>/python riders_pack.py hero      -> public/biscayne/cars/mule_driver.binz/.webp (head, hair, watch: always) and mule_driver0..5.binz/.webp (clothes and arms: by outfit, play/home.ts)
Car frame as everywhere: x to the driver's left, y up, z ahead. The corners in the files are measured from the hips (meta.at)."""
import os, sys, json, numpy as np; H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(H, 'mule')]
import kit as K, bx; from PIL import Image; from places import EYE, WHEEL, TILT, RIM, GASP, BRKP
PEOPLE = K.ROOT + '/assets-src/biscayne/people'; TEX = K.ROOT + '/public/biscayne/people/t/'
# ---------------------------------------------------------------- the skeleton (bones.mjs)
F = '0 01 02 1 11 12 2 21 22 3 31 32 4 41 42'.split()
BONES = ['Bip01', 'Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LEye', 'REye'] + [f'{s}_{b}' for s in 'LR' for b in ('Thigh', 'Calf', 'Foot', 'Toe0')] + [f'{s}_{b}' for s in 'LR' for b in ('Clavicle', 'UpperArm', 'Forearm', 'Hand')] + [f'{s}_Finger{f}' for s in 'LR' for f in F]; IX = {b: i for i, b in enumerate(BONES)}
def parent(b):
    if b == 'Bip01': return -1
    s = b[:2]; p = dict(Pelvis='Bip01', Spine='Bip01', Spine1='Spine', Spine2='Spine1', Neck='Spine2', Head='Neck', LEye='Head', REye='Head').get(b)
    if p is None and 'Finger' in b: n = b.split('Finger')[1]; p = s + 'Hand' if len(n) == 1 else s + 'Finger' + (n[0] if n[1] == '1' else n[0] + '1')
    if p is None: p = dict(Thigh='Pelvis', Calf=s + 'Thigh', Foot=s + 'Calf', Toe0=s + 'Foot', Clavicle='Spine2', UpperArm=s + 'Clavicle', Forearm=s + 'UpperArm', Hand=s + 'Forearm')[b[2:]]
    return IX[p]
PAR = [parent(b) for b in BONES]; SCALE = 1.005
BIND = np.array([b['p'] for b in json.load(open(PEOPLE + '/raw/skel_m.json'))['bind']], float) * SCALE
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
def rot(axis, a): x, y, z = unit(np.asarray(axis, float)); c, s = np.cos(a), np.sin(a); C = 1 - c; return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def align(a, b):
    """the smallest turn that takes direction a to direction b"""
    a, b = unit(a), unit(b); v = np.cross(a, b); n = np.linalg.norm(v); return np.eye(3) if n < 1e-9 else rot(v / n, np.arctan2(n, a @ b))
X, Y, Z = np.eye(3)
# ---------------------------------------------------------------- the wheel (the same measures as cabin.py)
WH = np.array(WHEEL); R, TUBE = RIM; EX, EY, EZ = X, np.array([0, np.cos(TILT), np.sin(TILT)]), np.array([0, -np.sin(TILT), np.cos(TILT)])
rim = lambda th, r=R: WH + r * (np.cos(th) * EX + np.sin(th) * EY)
def rimfar(p): q = p - WH; a = q @ EZ; return np.hypot(np.linalg.norm(q - a * EZ) - R, a)
class Pose:
    def __init__(s): s.R = [np.eye(3)] * len(BONES); s.P = [None] * len(BONES); s.own = {}
    def solve(s, hips):
        """joints from the root out: a bone not told otherwise turns as its parent does"""
        for i, b in enumerate(BONES):
            p = PAR[i]; s.P[i] = hips + (BIND[i] - BIND[IX['Pelvis']]) if p < 0 else s.P[p] + s.R[p] @ (BIND[i] - BIND[p]); up = np.eye(3) if p < 0 else s.R[p]; f = s.own.get(b); s.R[i] = up if f is None else f(up, i)
        return s
def child(a, b): return BIND[IX[b]] - BIND[IX[a]]
def aim(a, b, d): v = child(a, b); return lambda up, i: align(up @ v, d) @ up
def reach(S, T, a, b, pole):
    """two bones from S to T: where the joint between them goes"""
    d = T - S; L = min(np.linalg.norm(d), (a + b) * .995); d = unit(d); x = (a * a - b * b + L * L) / (2 * L); y = np.sqrt(max(a * a - x * x, 0)); po = unit(pole - d * (pole @ d)); return S + d * x + po * y
def frame3(a, u): a = unit(a); u = unit(u - a * (u @ a)); return np.stack([a, np.cross(u, a), u], 1)
HAND = {'L': (np.radians(22), 1), 'R': (np.radians(158), -1)}
def posed(hips, lean=-18., say=False):
    p = Pose(); own = p.own
    own['Pelvis'] = lambda up, i: rot(X, np.radians(-22)) @ up # (slouched into an old bench)
    for b, k in (('Spine', lean * .55), ('Spine1', lean * .35), ('Spine2', lean * .10)): own[b] = lambda up, i, k=k: rot(X, np.radians(k)) @ up
    own['Neck'] = lambda up, i: rot(X, np.radians(-lean * .55)) @ up; own['Head'] = lambda up, i: rot(X, np.radians(-lean * .45)) @ up
    p.solve(hips)
    for S, s in (('L', 1), ('R', -1)):
        T, C, Ft, To = (f'{S}_{n}' for n in ('Thigh', 'Calf', 'Foot', 'Toe0'))
        own[T] = aim(T, C, np.array([.17 * s, .10, .98])); p.solve(hips)
        ankle = np.array([GASP[0] + .01, GASP[1] + .035, GASP[2] - .105]) if s < 0 else np.array([.555, .60, .715]); knee = p.P[IX[C]]
        own[C] = aim(C, Ft, ankle - knee); own[Ft] = aim(Ft, To, np.array([.04 * s, -.34, .94])); p.solve(hips)
    for S, s in (('L', 1), ('R', -1)):
        th = HAND[S][0]; Ua, Fa, Ha = (f'{S}_{n}' for n in ('UpperArm', 'Forearm', 'Hand'))
        r = np.cos(th) * EX + np.sin(th) * EY; t = -np.sin(th) * EX + np.cos(th) * EY; n = -EZ; u = unit(-r * .80 - n * .60) # (into the rim, from outside and from the driver's side)
        a = unit(np.cross(u, t)); a = a if a @ EZ > 0 else -a
        w0 = BIND[IX[Ha]]; m0 = BIND[IX[f'{S}_Finger2']]; a0 = unit(m0 - w0); k0 = BIND[IX[f'{S}_Finger1']] - BIND[IX[f'{S}_Finger4']]; u0 = unit(s * np.cross(a0, k0)); c0 = w0 + (m0 - w0) * .72 + u0 * .012
        B0 = frame3(a0, u0); B1 = frame3(a, u); Rh = B1 @ B0.T
        k1 = Rh @ k0
        if k1 @ t * s < 0: print('  (the thumb of', S, 'would be underneath)')
        W = rim(th) - u * (TUBE + .020) - Rh @ (c0 - w0)
        sh = p.P[IX[Ua]]; la, lb = np.linalg.norm(child(Ua, Fa)), np.linalg.norm(child(Fa, Ha)); E = reach(sh, W, la, lb, np.array([.62 * s, -.75, -.15]))
        own[Ua] = aim(Ua, Fa, E - sh); p.solve(hips)
        # the forearm takes half of the hand's turn about itself, or the wrist is wrung like a cloth
        def fore(up, i, E=E, W=W, Rh=Rh, Fa=Fa, Ha=Ha):
            base = align(up @ child(Fa, Ha), W - E) @ up; ax = unit(W - E); Q = Rh @ base.T; ang = np.arctan2(ax @ np.array([Q[2, 1] - Q[1, 2], Q[0, 2] - Q[2, 0], Q[1, 0] - Q[0, 1]]) , np.trace(Q) - 1)
            return rot(ax, ang * .55) @ base
        own[Fa] = fore; own[Ha] = lambda up, i, Rh=Rh: Rh.copy(); p.solve(hips)
        if say: print('  hand', S, 'wrist wanted', W.round(3), 'got', p.P[IX[Ha]].round(3), 'shoulder to wrist', round(float(np.linalg.norm(W - sh)), 3), 'arm', round(float(la + lb), 3))
        # fingers round the tube: each joint bends until the next one lies on the rubber
        knuck = unit(Rh @ k0)
        for fi in '1234':
            names = [f'{S}_Finger{fi}', f'{S}_Finger{fi}1', f'{S}_Finger{fi}2']
            for j, nm in enumerate(names):
                here = p.P[IX[nm]]; v = child(nm, names[j + 1]) if j < 2 else child(names[1], nm) * .95; up = p.R[PAR[IX[nm]]]; cur = up @ v
                sign = 1 if np.cross(knuck, cur) @ u > 0 else -1; best = None
                for deg in range(-10, 101, 2):
                    tip = here + rot(knuck, sign * np.radians(deg)) @ cur; e = abs(rimfar(tip) - (TUBE + (.010, .008, .006)[j])) - deg * 2e-6
                    if best is None or e < best[0]: best = (e, deg)
                own[nm] = lambda up, i, ax=knuck, a=sign * np.radians(best[1]): rot(ax, a) @ up; p.solve(hips)
        # the thumb lies along the top of the rim, on the driver's side of it
        names = [f'{S}_Finger0', f'{S}_Finger01', f'{S}_Finger02']
        for j, nm in enumerate(names):
            here = p.P[IX[nm]]; goal = rim(th + np.radians((4, 10, 17)[j]) * s) + (n * .80 - r * .25) * (TUBE + (.017, .010, .008)[j]); v = child(nm, names[j + 1]) if j < 2 else child(names[1], nm)
            own[nm] = lambda up, i, v=v, d=goal - here: align(up @ v, d) @ up; p.solve(hips)
        if say: print('  fingertips from the rim', [round(float(rimfar(p.P[IX[f'{S}_Finger{f}2']])), 3) for f in '01234'])
    return p
def stance():
    """the hips go where the eyes come out where the driver's eyes are in first person"""
    hips = np.array([EYE[0], .89, .0]); want = np.array([EYE[0], EYE[1] + .062, EYE[2] + .03]) # (a hand above the first-person eye: his head is under the roof with 2 cm to spare, his seat on the seat)
    for _ in range(4):
        p = posed(hips); eye = (p.P[IX['LEye']] + p.P[IX['REye']]) / 2; hips = hips + (want - eye) * np.array([1, 1, 1])
    p = posed(hips, say=True); eye = (p.P[IX['LEye']] + p.P[IX['REye']]) / 2; print('hips', hips.round(3), 'eyes', eye.round(3), 'knees', p.P[IX['L_Calf']].round(3), p.P[IX['R_Calf']].round(3)); return p, hips
# ---------------------------------------------------------------- the pieces and their colours
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - .055)
hexc = lambda h: lin(np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
mix = lambda a, b, t: a + (b - a) * t
LUM = np.array([.2126, .7152, .0722]); T0 = np.array([.420, .245, .165]); SKIN = np.array([[.640, .440, .345], [.545, .345, .250], [.450, .268, .180], [.355, .196, .122], [.262, .137, .079]])
_t = .39 * 7; SKC = SKIN[int(_t)] + (SKIN[int(_t) + 1] - SKIN[int(_t)]) * (_t % 1); HAIRC = hexc(0x2c1c12); STUBBLE = .8; EYES = np.array([.032 * SCALE, 1.686 * SCALE, .094 * SCALE])
OUTFITS = [dict(top='Sports_Male_04', legs='Male_Adult_11', feet='Construction_Male_07', c=(0xc9c5b9, 0x55708c, 0x6a4c34)), dict(top='Male_Adult_08', legs='Male_Adult_11', feet='Construction_Male_07', c=(0x6f7f86, 0x4a5d73, 0x5d4230)),
    dict(top='Male_Adult_08', legs='Male_Adult_01', feet='Male_Adult_12', c=(0x9fb9b4, 0x8a8064, 0x8d8a84)), dict(top='Male_Adult_11', legs='Male_Adult_09', feet='Male_Adult_16', c=(0x2f5f66, 0x59718a, 0xb9b4a8), print_=('mule_pat5.png', 2.6, 0xe6dcc6, 0xc9694a)),
    dict(top='Male_Adult_04', legs='Male_Adult_11', feet='Construction_Male_07', c=(0x4a4f55, 0x55708c, 0x6a4c34)), dict(top='Sports_Male_01', legs='Sports_Male_01', feet='Sports_Male_01', c=(-1, 0x2f5c74, -1), legprint=('mule_pat13.png', 3., 0xd9cfb4))]
pics = {}
def picture(path, linear=False):
    if path not in pics: a = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255; pics[path] = lin(a).astype(np.float32) if linear else a
    return pics[path]
def sample(a, uv, third=None):
    h, w = a.shape[:2]; u = uv[:, 0] - np.floor(uv[:, 0]); v = uv[:, 1] - np.floor(uv[:, 1])
    if third is not None: w3 = w // 3; x = np.clip(u * w3 - .5, 0, w3 - 1.001) + third * w3
    else: x = np.clip(u * w - .5, 0, w - 1.001)
    y = np.clip(v * h - .5, 0, h - 1.001); x0, y0 = x.astype(int), y.astype(int); fx, fy = (x - x0)[:, None], (y - y0)[:, None]; A = a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx; B = a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx; return A * (1 - fy) + B * fy
def avatar(n): return json.load(open(f'{PEOPLE}/piece/{n}.json'))
def noise(p, f, seed=0):
    """value noise at places p (m), `f` lumps a metre"""
    q = p * f; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t); h = lambda a, b, c: ((((a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ (seed * 2654435761)) & 0xffffff) / 0xffffff)
    v = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): v = v + h(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz) * (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
    return v
def inside(line): return (line * 255 - 128) / 32
def jaw_of(o, kind=0):
    side = np.abs(o[:, 0]); full0 = smooth(-.028, -.080, o[:, 1] + smooth(.066, .030, side) * .026) * smooth(-.134, -.100, o[:, 1] + smooth(-.02, -.08, o[:, 2]) * -.030) * smooth(-.098, -.070, o[:, 2])
    burn = smooth(.050, .062, side) * smooth(-.104, -.090, o[:, 2]) * smooth(-.050, -.068, o[:, 2]) * smooth(.012, -.020, o[:, 1]) * smooth(-.09, -.06, o[:, 1]) * .72; full = np.maximum(full0, burn)
    lip = smooth(.019, .025, np.hypot(side * .78, (o[:, 1] + .0735) * 1.9)); return np.maximum(full, 0) ** 1.5 * lip
def albedo(piece, O, uv, bind, nrm, zone, ao):
    """what people/material.ts would say the colour is here (linear)"""
    L = piece['layer']; n = len(uv); head = np.isin(zone, (3, 8)); eye = zone == 4; mouth = zone == 5; kit = zone == 6; cloth0 = zone < 2.5; oh = zone == 3
    tx = sample(picture(TEX + L + 'c.webp', True), uv); k3 = np.stack([sample(picture(TEX + L + 'm.webp'), uv, c)[:, 0] for c in range(3)], 1)
    lum = tx @ LUM; rgb = tx.copy(); dye = np.zeros((n, 4)); mean = np.full(n, .2)
    if piece['av'] is not None:
        for z, key, ci in ((0, 'top', 0), (1, 'legs', 1), (2, 'feet', 2)):
            m = zone == z; col = (piece['av'].get(key) or {}).get('col'); mean[m] = float(np.dot(col, LUM)) if col else .2
            if O['c'][ci] >= 0: dye[m] = (*hexc(O['c'][ci]), .97)
    raw = lum / np.maximum(mean, .004); ring = (zone == 2) * smooth(.055, .072, bind[:, 1]); calm = mix(1., 1.1 / np.maximum(raw, 1.1), ring * smooth(1.7, 2.6, raw)); t = raw * calm
    skin = np.maximum(np.maximum(head, k3[:, 1] * (1 - head) * (1 - kit) * (1 - eye) * (1 - mouth)), mouth * .6).astype(float)
    base = dye[:, :3].copy()
    for key, zk in (('print_', 0), ('legprint', 1)):
        if key in O:
            P = O[key]; pr = sample(picture(H_SRC + P[0]), uv * P[1]); m = zone == zk
            base[m] = mix(mix(base[m], hexc(P[2]), pr[m, :1]), hexc(P[3]) if len(P) > 3 else base[m], pr[m, 1:2] * (len(P) > 3))
    dyed = base * np.clip(t, .12, 2.4)[:, None]; tmax = tx.max(1); trim = smooth(.06, .22, (np.maximum(tx[:, 1], tx[:, 2]) - tx[:, 0]) / (tmax + .01)) * np.clip(1 - k3[:, 1] * 1.6, 0, 1) * cloth0; taken = np.maximum(k3[:, 2], trim)
    rgb = mix(tx * calm[:, None], mix(dyed, dyed * .80, np.clip(trim - k3[:, 2], 0, 1)[:, None]), (dye[:, 3] * taken * np.maximum(cloth0, kit))[:, None])
    rgb = mix(rgb, tx * (SKC / T0), (skin * ~mouth)[:, None])
    E = EYES; q = bind - np.array([0, E[1], E[2]]); bare = skin * ~mouth * ~eye
    # the crop painted on the scalp, the brows, the shade of the beard
    cm = inside(k3[:, 2]); hairy = (cm >= -1.2) & oh; crown = smooth(.030, .066, q[:, 1] + np.clip(-q[:, 2] - .10, 0, 1) * .25)
    dens = mix(.85, .92, crown) * smooth(mix(-.55, -1.0, smooth(-.03, -.06, q[:, 1])), mix(1.5, 2.6, smooth(-.03, -.06, q[:, 1])), cm)
    comb = .25 + .6 * noise(bind * np.array([1, .45, 1]), 520, 3); root = .2 + .6 * noise(bind, 800, 5)
    scalp = smooth(0, .85, dens * 1.75 - (1 - comb) * .42 - (1 - root) * .62) * oh * hairy
    hairC = HAIRC * (noise(bind, 400, 7) * .5 + .55)[:, None] + np.array([.004, .0035, .003])
    rgb = mix(rgb, hairC * (root * .9 + .5)[:, None], (scalp * .88)[:, None]); brow = k3[:, 1] * oh * (1 - scalp)
    rgb = mix(rgb, mix(rgb, HAIRC * np.clip(lum / .10, .35, 1.5)[:, None], .72), brow[:, None])
    shaved = jaw_of(q) * STUBBLE * oh; dots = .2 + .6 * noise(bind, 700, 11)
    rgb = mix(rgb, rgb * mix(np.array([.50, .50, .54]), HAIRC * 1.5 + .12, .35), np.clip(shaved * mix(.40, smooth(.34, .62, dots), .5) * (1 - brow), 0, .8)[:, None])
    # sun on nose, cheeks, forehead, shoulders; blotches
    face = np.exp(-((np.maximum(np.abs(q[:, 0]) - .018, 0) * 24) ** 2 + ((q[:, 1] + .036) * 26) ** 2 + (np.minimum(q[:, 2] - .01, 0) * 18) ** 2)) + smooth(.02, .05, q[:, 1]) * .5 * oh; sunny = np.maximum(face * oh, smooth(.15, .8, nrm[:, 1]) * .7) * bare; blot = noise(bind, 55, 13)
    rgb = rgb * mix(1, np.array([1.10, .80, .76]), np.clip(.75 * sunny * (blot * .7 + .6), 0, 1)[:, None]) * mix(1, mix(np.array([.93, .90, .92]), np.array([1.05, 1.02, 1.0]), blot[:, None]), (bare * .8)[:, None])
    # the anchor and the palm on his left arm
    bx_ = np.abs(bind[:, 0]); along = (bx_ - .21) * .72 + (1.43 - bind[:, 1]) * .69; arm = smooth(.19, .215, bx_) * smooth(.205, .19, np.abs(along - .27) - .03) * ~head * bare
    ink = sample(picture(H_SRC + 'mule_tattoo.png'), np.stack([(bind[:, 2] + .13) * 4.2 * np.sign(bind[:, 0]), along * 2.0], 1))[:, 0] * (k3[:, 1] >= .5) * cloth0 * (bind[:, 0] > 0)
    rgb = mix(rgb, rgb * np.array([.20, .24, .28]) + np.array([.004, .007, .008]), (ink * arm * .86)[:, None])
    # eyes and mouth
    ex = np.abs(q[:, 0]) - E[0]; er = np.hypot(ex, q[:, 1]); iris = hexc(0x54301a) * (mix(1.35, .7, smooth(.0024, .0056, er)) * smooth(.0061, .0052, er) * .72 + .28)[:, None]; white = np.array([.60, .545, .50]) * mix(1, np.array([.92, .60, .54]), smooth(.0075, .0145, er)[:, None] * .65)
    ball = mix(white, mix(np.full(3, .004), iris, smooth(.0024 - .0002, .0024 + .0003, er)[:, None]), smooth(.0063, .0056, er)[:, None]); lid = (smooth(.0078, .0010, q[:, 1]) * .66 + .24) * (smooth(-.013, -.004, q[:, 1]) * .30 + .70)
    rgb = np.where(eye[:, None], ball * lid[:, None], rgb)
    rgb = np.where(mouth[:, None], mix(tx * np.array([2.1, 2.6, 2.4]) + np.array([.15, .036, .032]), np.array([.62, .57, .49]) * (smooth(0, .35, tx[:, 1]) * .5 + .5)[:, None], smooth(.06, .2, tx[:, 1])[:, None]), rgb)
    return rgb * mix(mix(np.full(3, .80), np.array([.84, .70, .66]), bare[:, None]), 1, ao[:, None])
def hair_colour(piece, O, uv, bind, nrm, zone, ao):
    """cards of strands and lashes: rgb and how much of the card is hair there"""
    strands = json.load(open(PEOPLE + '/piece/style/strands.json'))['mean']; t = sample(picture(TEX + 'strands_k.webp'), uv)[:, 0]; a = sample(picture(TEX + 'strands_ka.webp'), uv)[:, 0]
    one = np.clip(t / strands, .12, 2.1) ** .6 * (.82 + .36 * noise(bind, 340, 17)); deep = smooth(.05, .75, ao); lash = zone == 7
    rgb = np.where(lash[:, None], np.array([.010, .008, .007]), HAIRC * one[:, None] + np.array([.0025, .0021, .0019])) * mix(.42, 1, deep)[:, None]; return np.concatenate([rgb, a[:, None]], 1)
H_SRC = K.SRC + '/'
def load(path, kind, av=None, name=''):
    a, m = bx.read(f'{PEOPLE}/piece/{path}.binz'); n = len(a['pos']); tex = a['tex'].astype(int); pos = a['pos'].astype(float) * SCALE; nrm = a['nrm'].astype(float); si = a['si'].astype(int); sw = a['sw'].astype(float); sw /= sw.sum(1, keepdims=True)
    idx = a['idx1' if kind == 'hair' else 'idx'].reshape(-1, 3).astype(int); E = EYES; zone = np.full(n, dict(head=3, lash=7, hair=3, top=0, legs=1, feet=2, extra=6)[kind])
    if kind in ('head', 'top'):
        h = tex == 1; eyew = sum(sw[:, c] * np.isin(si[:, c], (IX['LEye'], IX['REye'])) for c in range(4)); x, y, d = pos[:, 0], pos[:, 1], pos[:, 2]; uv = a['uv']
        mouth = (a['cut'] == 0) & (np.abs(x) < .045) & (y < E[1] - .035) & (y > E[1] - .12) & (d > E[2] - .09) & (uv[:, 0] < .2) & (uv[:, 1] > .6); z = np.where(eyew > .5, 4, np.where(mouth, 5, 3))
        if kind == 'top': z = np.full(n, 8)
        zone = np.where(h, z, zone)
    zone = np.where(tex == 2, 6, zone); zone = np.where(tex == 4, 7, zone)
    cut = a['cut'].astype(float); s = (cut - 128) / 127 * .06; sm = s[idx].mean(1); zc = zone[idx[:, 0]]; keep = (cut[idx].max(1) < .5) | np.where(zc == 8, sm < .0112, sm > -.001)
    ao = a['ao'].astype(float) / 255
    # (the clothes' own occlusion was baked for the man standing and drops from 1 to .3 along one line of the chest; seated, seen close, that is a grey bib. The pose's own is reckoned again below)
    if kind in ('top', 'legs', 'feet'): ao = 1 - (1 - ao) * .2
    return dict(pos=pos, nrm=nrm, uv=a['uv'].astype(float), idx=idx[keep], si=si, sw=sw, zone=zone, tex=tex, ao=ao, av=av, kind=kind, name=name)
def shaped(g, hem):
    """what the corner shader does to the body at rest: his face, his build, trousers inside the shirt"""
    p, n = g['pos'].copy(), g['nrm']; E = EYES; zone = g['zone']; q = p - np.array([0, E[1], E[2]]); front = smooth(-.09, -.02, q[:, 2]); jaw = smooth(-.04, -.095, q[:, 1]) * front
    own = lambda at, by: np.exp(-(((q - at) * by) ** 2).sum(1)); nose = own((0, -.036, .022), (38, 34, 40)); mouth = own((0, -.072, .01), (30, 60, 40)); brow = own((0, .02, .015), (14, 55, 40)); f = (.30, .75, .15, .1)
    isHead = (zone >= 3) * smooth(E[1] - .115, E[1] - .075, p[:, 1]) * (zone != 6)
    p += np.stack([q[:, 0] * (f[0] * .045 + jaw * f[1] * .1 + nose * f[3] * .16), jaw * f[2] * -.0065 + nose * f[3] * -.002, nose * (f[2] * .6 + f[3]) * .0035 + mouth * (f[0] - f[1]) * .0018 + brow * f[1] * .002], 1) * isHead[:, None]
    bodyw = np.isin(zone, (0, 1, 8)) | ((zone == 6) & (np.abs(p[:, 0]) < .3)); tor = smooth(.36, .2, np.abs(p[:, 0])) * smooth(.12, .5, p[:, 1]) * smooth(E[1] - .152, E[1] - .225, p[:, 1])
    ax = np.stack([np.clip(p[:, 0] - np.sign(p[:, 0]) * .1 * smooth(.95, .8, p[:, 1]), -.19, .19), np.zeros(len(p)), np.clip(p[:, 2] - (E[2] - .08), -.15, .16)], 1); belly = np.exp(-(((p - np.array([0, E[1] - .55, E[2] + .06])) * np.array([6.5, 6.5, 6])) ** 2).sum(1))
    p += (np.array([.085, 0, .1]) * ax * .12 * tor[:, None] + np.array([0, -.012, .06]) * (belly * .03)[:, None]) * bodyw[:, None]
    m = (zone == 1) * smooth(hem - .015, hem + .02, p[:, 1]); p -= np.stack([p[:, 0], np.zeros(len(p)), p[:, 2] - (E[2] - .08)], 1) * (.085 * m)[:, None]
    p -= n * (.0016 * (zone == 8))[:, None]; g['bind'] = g['pos']; g['pos'] = p
    if (zone == 1).any(): g['idx'] = g['idx'][~((zone[g['idx'][:, 0]] == 1) & (p[g['idx']][:, :, 1].min(1) > hem + .03))]
    return g
def skin(g, pose):
    p = g['pos']; n = g['nrm']; P = np.zeros_like(p); N = np.zeros_like(n)
    M = np.stack(pose.R); T = np.stack([pose.P[i] - M[i] @ BIND[i] for i in range(len(BONES))])
    for c in range(4): i = g['si'][:, c]; w = g['sw'][:, c:c + 1]; P += w * (np.einsum('nij,nj->ni', M[i], p) + T[i]); N += w * np.einsum('nij,nj->ni', M[i], n)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); return P, N
# ---------------------------------------------------------------- one picture for all that goes into one file
def bake(W, H_, cells, O):
    """cells: {name: (piece, which of its triangles, x, y, w, h)} -> the picture (RGBA) and the pieces' new picture places"""
    final = (W, H_); W, H_ = 2 * W, 2 * H_; cells = {k: (g, tri, *(2 * v for v in c)) for k, (g, tri, *c) in cells.items()} # (drawn twice as fine and brought down, or the tattoo's lines break into moire)
    img = np.zeros((H_, W, 4), np.float32); have = np.zeros((H_, W), bool); out = {}
    for name, (g, tri, x, y, w, h) in cells.items():
        T = g['idx'][tri]; uv = g['uv'].copy(); uv[T] -= np.floor(uv[T].mean(1, keepdims=True)); lo = uv[T].reshape(-1, 2).min(0) - .003; hi = uv[T].reshape(-1, 2).max(0) + .003
        to = lambda q: np.stack([x + 4 + (q[..., 0] - lo[0]) / (hi[0] - lo[0]) * (w - 8), y + 4 + (q[..., 1] - lo[1]) / (hi[1] - lo[1]) * (h - 8)], -1)
        px, py, bar, tris = [], [], [], []
        for k, t in enumerate(T):
            a = to(uv[t]); mn = np.floor(a.min(0) - .7).astype(int); mx = np.ceil(a.max(0) + .7).astype(int); mn = np.maximum(mn, (x, y)); mx = np.minimum(mx, (x + w - 1, y + h - 1))
            d = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
            if abs(d) < 1e-9 or (mx < mn).any(): continue
            gx, gy = np.meshgrid(np.arange(mn[0], mx[0] + 1), np.arange(mn[1], mx[1] + 1)); gx, gy = gx.ravel(), gy.ravel(); cx, cy = gx + .5, gy + .5
            l0 = ((a[1, 1] - a[2, 1]) * (cx - a[2, 0]) + (a[2, 0] - a[1, 0]) * (cy - a[2, 1])) / d; l1 = ((a[2, 1] - a[0, 1]) * (cx - a[2, 0]) + (a[0, 0] - a[2, 0]) * (cy - a[2, 1])) / d; l2 = 1 - l0 - l1
            e = .8 / max(np.sqrt(abs(d)), 1); m = (l0 >= -e) & (l1 >= -e) & (l2 >= -e)
            if not m.any(): continue
            inside_ = (l0[m] >= -1e-6) & (l1[m] >= -1e-6) & (l2[m] >= -1e-6); gx, gy = gx[m], gy[m]; b = np.stack([l0[m], l1[m], l2[m]], 1); free = inside_ | ~have[gy, gx]; gx, gy, b = gx[free], gy[free], b[free]; have[gy, gx] = True
            px.append(gx); py.append(gy); bar.append(b); tris.append(np.full(len(gx), k))
        px, py, bar, tris = map(np.concatenate, (px, py, bar, tris)); V = T[tris]; at = lambda a: (a[V] * (bar if a.ndim == 1 else bar[:, :, None])).sum(1)
        f = hair_colour if g['kind'] in ('hair', 'lash') else albedo; c = f(g, O, at(uv), at(g['bind']), at(g['nrm']), g['zone'][V[:, 0]], at(g['ao']))
        img[py, px, :3] = c[:, :3]; img[py, px, 3] = c[:, 3] if c.shape[1] > 3 else 1
        new = to(uv) / np.array([W, H_]); out[name] = new
    # what lies next to a piece takes its colour, so that the smaller copies of the picture have no dark seams
    from scipy.ndimage import distance_transform_edt
    for name, (g, tri, x, y, w, h) in cells.items():
        m = have[y:y + h, x:x + w]
        if m.any() and not m.all(): d, (iy, ix) = distance_transform_edt(~m, return_indices=True); sub = img[y:y + h, x:x + w]; grown = sub[iy, ix]; a = sub[..., 3].copy(); sub[..., :3] = grown[..., :3]; sub[..., 3] = np.where(m, a, np.where(g['kind'] in ('hair', 'lash'), 0, 1))
    rgba = np.concatenate([srgb(np.clip(img[..., :3], 0, 1)), img[..., 3:]], 2); return Image.fromarray(np.round(rgba * 255).astype(np.uint8), 'RGBA').resize(final, Image.BOX), out
def soup(g, tri, uv, pose, at):
    # (tint: b = how much it shines, a = how rough: hair hides its own glint, or the crop turned grey under the sun)
    P, N = skin(g, pose); T = g['idx'][tri]; s = K.soup(P[T] - at, N[T], K.M['tex'], (0, 0, .15, 1.) if g['kind'] in ('hair', 'lash') else (0, 0, 1., .62 if g['kind'] == 'head' else .72), np.clip(uv[T], 0, 1)); ao = 1 + (g['ao'] - 1) * .6; s['ao'] = ao[T][..., None].astype(np.float32); return K.clean(s)
def pack_file(path, parts, at, tris):
    """parts: [(soup, triangles wanted)] -> mesh p (and q, the light one)"""
    full = K.join([K.budget(s, n, 0, .0002, hi=.02)[0] if n and len(s['P']) > n else s for s, n in parts])
    sh = K.Shade(full['P'], False); full = K.shaded(full, K.Shade(full['P'], False, rays=48), .12); full['ao'] = np.clip(full['ao'] * 1.15, 0, 1); q, e = K.budget(full, tris, 0, .001, hi=.04)
    K.save(path, {'p': K.pack(full, 1.2), 'q': K.pack(q, 1.2)}, dict(at=[round(float(v), 4) for v in at]))
def build():
    pose, at = stance()
    head = shaped(load('face/player_head', 'head'), 9); lash = shaped(load('face/player_hair', 'lash'), 9); hair = shaped(load('style/crop_m', 'hair'), 9); watch = shaped(load('extra/watch_m', 'extra'), 9)
    head['layer'] = 'player_h'; watch['layer'] = 'extras_x'
    every = lambda g: np.arange(len(g['idx']))
    img, uv = bake(512, 384, dict(head=(head, every(head), 0, 0, 384, 384), hair=(hair, every(hair), 384, 0, 128, 320), watch=(watch, every(watch), 384, 320, 64, 64), lash=(lash, every(lash), 448, 320, 64, 32)), dict(c=(-1, -1, -1)))
    img.save(K.OUT + '/mule_driver.webp', quality=80, method=6, alpha_quality=70)
    pack_file(K.OUT + '/mule_driver.binz', [(soup(head, every(head), uv['head'], pose, at), 4200), (soup(lash, every(lash), uv['lash'], pose, at), 0), (soup(hair, every(hair), uv['hair'], pose, at), 0), (soup(watch, every(watch), uv['watch'], pose, at), 120)], at, 1400)
    for i, O in enumerate(OUTFITS):
        av = {k: avatar(O[k]) for k in ('top', 'legs', 'feet')}
        top = load(O['top'] + '_top', 'top', av['top']); legs = load(O['legs'] + '_legs', 'legs', av['legs']); feet = load(O['feet'] + '_feet', 'feet', av['feet'])
        low = top['idx'][(top['tex'][top['idx'][:, 0]] == 0)].ravel(); low = low[np.abs(top['pos'][low, 0]) < .2]; y0 = top['pos'][low, 1].min(); hem = y0 if y0 < .955 * SCALE else 9
        top, legs, feet = shaped(top, hem), shaped(legs, hem), shaped(feet, hem)
        for g, key in ((legs, 'legs'), (feet, 'feet')): g['layer'] = O[key] + '_b'
        top['layer'] = O['top'] + '_b'; chest = dict(top, layer='chest_m_h'); part = top['tex'][top['idx'][:, 0]] == 1; body, neck = np.flatnonzero(~part), np.flatnonzero(part)
        cells = dict(top=(top, body, 0, 0, 512, 512), legs=(legs, every(legs), 512, 0, 128, 128), feet=(feet, every(feet), 512, 128, 128, 64)) # (the arms are in the top's: an anchor drawn with lines of 4 mm and the stitched armholes need the room)
        if len(neck): cells['chest'] = (chest, neck, 512, 192, 64, 64)
        img, uv = bake(640, 512, cells, O); img.convert('RGB').save(f'{K.OUT}/mule_driver{i}.webp', quality=80, method=6)
        parts = [(soup(top, body, uv['top'], pose, at), 3400), (soup(legs, every(legs), uv['legs'], pose, at), 300), (soup(feet, every(feet), uv['feet'], pose, at), 120)]
        if len(neck): parts.append((soup(top, neck, uv['chest'], pose, at), 160))
        pack_file(f'{K.OUT}/mule_driver{i}.binz', parts, at, 900)
        print('outfit', i, 'hem', round(float(hem), 3), os.path.getsize(f'{K.OUT}/mule_driver{i}.binz') // 1000, 'KB +', os.path.getsize(f'{K.OUT}/mule_driver{i}.webp') // 1000, 'KB')
    print('head file', os.path.getsize(K.OUT + '/mule_driver.binz') // 1000, 'KB +', os.path.getsize(K.OUT + '/mule_driver.webp') // 1000, 'KB')
if __name__ == '__main__': build()
