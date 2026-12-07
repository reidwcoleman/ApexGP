# Saltwater cars: original designs. A body is lofted from side/plan/section profiles (keyed
# along the length), Catmull-Clark smoothed, wheel arches cut with booleans and lined, then
# glass / pillars / roof / trim assigned by region; lights, grille, bumpers, mirrors, handles,
# plates, a simple cabin and separate wheels (tyre with sidewall, spoked rim, disc, caliper).
# Frame: Blender z up, metres, the car's nose at -Y, centred on the wheelbase, ground at z=0.
#   blender -b --python blender/saltwater/cars.py -- [names] [--preview] [--export]
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from lib import MB, V, material
import bpy, bmesh

UP = V((0, 0, 1))
lib.MAT_SPECS.update({
    'paint': (None, 1, (0.6, 0.05, 0.05), 0.25, 0.4),
    'paint2': (None, 1, (0.95, 0.95, 0.95), 0.3, 0.2),
    'chrome': (None, 1, (0.9, 0.9, 0.92), 0.08, 1.0),
    'blackgloss': (None, 1, (0.015, 0.015, 0.018), 0.15, 0.2),
    'plastic': (None, 1, (0.03, 0.03, 0.032), 0.65, 0.0),
    'light': (None, 1, (1.0, 0.97, 0.9), 0.1, 0.0),
    'lightr': (None, 1, (0.85, 0.02, 0.02), 0.15, 0.0),
    'lighto': (None, 1, (1.0, 0.45, 0.02), 0.15, 0.0),
    'lightrev': (None, 1, (0.95, 0.95, 0.95), 0.15, 0.0),
    'rubber': (None, 1, (0.035, 0.035, 0.037), 0.9, 0.0),
    'rim': (None, 1, (0.72, 0.73, 0.75), 0.25, 1.0),
    'disc': (None, 1, (0.4, 0.4, 0.42), 0.5, 0.9),
    'interior': (None, 1, (0.08, 0.075, 0.07), 0.8, 0.0),
    'plate': (None, 1, (0.92, 0.92, 0.88), 0.4, 0.0),
    'cglass': (None, 1, (0.05, 0.06, 0.065), 0.03, 0.0),
    'seam': (None, 1, (0.012, 0.012, 0.012), 0.7, 0.0),
    'reflector': (None, 1, (0.85, 0.86, 0.88), 0.12, 1.0),
    'lensred': (None, 1, (0.35, 0.02, 0.02), 0.1, 0.0),
    'siren_r': (None, 1, (1.0, 0.05, 0.05), 0.2, 0.0),
    'siren_b': (None, 1, (0.05, 0.25, 1.0), 0.2, 0.0),
})
lib.MAT_SPECS.update({
    'leather': ('fabric_leather_02', 0.6, (0.11, 0.095, 0.085), 0.6, 0.0),
    'headliner': (None, 1, (0.55, 0.52, 0.48), 0.9, 0.0),
    'gauge': (None, 1, (0.05, 0.06, 0.08), 0.2, 0.0),
    'screen': (None, 1, (0.02, 0.03, 0.05), 0.08, 0.0),
    'plateink': (None, 1, (0.05, 0.12, 0.35), 0.5, 0.0),
    'plateink2': (None, 1, (0.85, 0.2, 0.35), 0.5, 0.0),
    'tread': (None, 1, (0.018, 0.018, 0.02), 0.95, 0.0),
})
lib.PAINT_KEYS.add('paint')
# light groups (4th material byte): 1 head, 2 tail/brake, 3 indicator, 5 reverse, 6 siren red, 7 siren blue
lib.LIGHT_GROUP.update({'light': 1, 'lightr': 2, 'lighto': 3, 'lightrev': 5, 'siren_r': 6, 'siren_b': 7})


def keyed(keys):
    """piecewise smooth interpolation through (t, value) keys"""
    def f(t):
        if t <= keys[0][0]:
            return keys[0][1]
        for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
            if t <= t1:
                u = (t - t0) / max(1e-6, t1 - t0)
                u = u * u * (3 - 2 * u)
                return v0 + (v1 - v0) * u
        return keys[-1][1]
    return f


# --------------------------------------------------------------------------------- car specs
# t = 0 front bumper ... 1 rear bumper. Heights in metres above the ground.
CARS = {
    'sedan': dict(flare=0.035, sill=0.035, L=4.75, W=1.84, wb=2.80, fo=0.95, wr=0.335, tread=0.06,
                  bottom=[(0, 0.36), (0.06, 0.2), (0.94, 0.21), (1, 0.38)],
                  belt=[(0, 0.6), (0.04, 0.74), (0.2, 0.83), (0.33, 0.9), (0.7, 0.97), (0.86, 0.99), (0.96, 0.93), (1, 0.72)],
                  gh=(0.33, 0.83), roof=1.44, ws=0.16, rw=0.13, crown=0.03,
                  half=[(0, 0.72), (0.05, 0.86), (0.2, 0.92), (0.75, 0.92), (0.95, 0.88), (1, 0.76)], tumble=0.8,
                  bpillar=0.55, cpillar=0.08, lights='slim', grille='wide'),
    'coupe': dict(flare=0.05, sill=0.035, L=4.55, W=1.88, wb=2.70, fo=0.92, wr=0.345, tread=0.06,
                  bottom=[(0, 0.32), (0.06, 0.16), (0.94, 0.17), (1, 0.34)],
                  belt=[(0, 0.55), (0.05, 0.68), (0.25, 0.78), (0.4, 0.84), (0.72, 0.92), (0.9, 0.95), (0.97, 0.88), (1, 0.66)],
                  gh=(0.38, 0.86), roof=1.30, ws=0.2, rw=0.26, crown=0.03,
                  half=[(0, 0.74), (0.06, 0.88), (0.25, 0.93), (0.7, 0.95), (0.92, 0.9), (1, 0.78)], tumble=0.74,
                  bpillar=None, cpillar=0.0, lights='slim', grille='wide', spoiler=True),
    'suv': dict(flare=0.04, sill=0.03, L=4.85, W=1.95, wb=2.86, fo=0.92, wr=0.37, tread=0.07,
                bottom=[(0, 0.48), (0.06, 0.3), (0.94, 0.31), (1, 0.5)],
                belt=[(0, 0.82), (0.05, 0.98), (0.22, 1.06), (0.3, 1.1), (0.7, 1.14), (0.97, 1.12), (1, 0.95)],
                gh=(0.3, 0.97), roof=1.78, ws=0.15, rw=0.03, crown=0.03,
                half=[(0, 0.8), (0.05, 0.92), (0.2, 0.96), (0.8, 0.96), (0.97, 0.94), (1, 0.86)], tumble=0.85,
                bpillar=0.52, cpillar=0.08, lights='square', grille='tall', rails=True),
    'pickup': dict(flare=0.045, sill=0.02, L=5.4, W=1.98, wb=3.4, fo=0.98, wr=0.38, tread=0.08,
                   bottom=[(0, 0.5), (0.05, 0.33), (0.95, 0.34), (1, 0.52)],
                   belt=[(0, 0.9), (0.05, 1.05), (0.22, 1.1), (1, 1.12)],
                   gh=(0.27, 0.58), roof=1.86, ws=0.1, rw=0.015, crown=0.02,
                   half=[(0, 0.86), (0.04, 0.96), (0.2, 0.99), (1, 0.99)], tumble=0.88,
                   bpillar=0.43, cpillar=0.02, lights='square', grille='tall', bed=(0.6, 0.99)),
    'compact': dict(flare=0.03, sill=0.03, L=4.05, W=1.76, wb=2.55, fo=0.82, wr=0.315, tread=0.05,
                    bottom=[(0, 0.34), (0.07, 0.2), (0.93, 0.21), (1, 0.36)],
                    belt=[(0, 0.62), (0.06, 0.78), (0.22, 0.86), (0.33, 0.9), (0.85, 0.99), (0.97, 0.98), (1, 0.8)],
                    gh=(0.33, 0.95), roof=1.47, ws=0.17, rw=0.06, crown=0.03,
                    half=[(0, 0.72), (0.06, 0.84), (0.2, 0.88), (0.85, 0.88), (1, 0.82)], tumble=0.82,
                    bpillar=0.6, cpillar=0.08, lights='round', grille='small'),
    'sports': dict(flare=0.06, sill=0.04, L=4.5, W=1.96, wb=2.65, fo=1.0, wr=0.35, tread=0.09,
                   bottom=[(0, 0.22), (0.07, 0.12), (0.93, 0.13), (1, 0.28)],
                   belt=[(0, 0.5), (0.08, 0.64), (0.22, 0.72), (0.36, 0.76), (0.62, 0.86), (0.82, 0.9), (0.95, 0.86), (1, 0.66)],
                   gh=(0.36, 0.72), roof=1.16, ws=0.24, rw=0.2, crown=0.02, arch_gap=0.04,
                   half=[(0, 0.74), (0.08, 0.9), (0.35, 0.94), (0.68, 0.99), (0.9, 0.97), (1, 0.84)], tumble=0.66,
                   bpillar=None, cpillar=0.0, lights='slim', grille='splitter', spoiler=True, intakes=True),
    'van': dict(flare=0.012, sill=0.015, L=5.3, W=2.0, wb=3.3, fo=0.9, wr=0.36, tread=0.06,
                bottom=[(0, 0.45), (0.05, 0.3), (0.95, 0.3), (1, 0.45)],
                belt=[(0, 0.85), (0.06, 1.05), (0.16, 1.12), (1, 1.14)],
                gh=(0.17, 0.995), roof=2.3, ws=0.08, rw=0.0, crown=0.03,
                half=[(0, 0.86), (0.05, 0.97), (0.15, 1.0), (1, 1.0)], tumble=0.97,
                bpillar=0.32, cpillar=0.02, lights='square', grille='tall', side_windows=False),
    # ---- added 2026-12-04: more cars on the road
    'muscle': dict(flare=0.06, sill=0.03, L=4.95, W=1.96, wb=2.9, fo=0.95, wr=0.36, tread=0.09,
                   bottom=[(0, 0.3), (0.06, 0.15), (0.94, 0.16), (1, 0.34)],
                   belt=[(0, 0.66), (0.04, 0.78), (0.15, 0.84), (0.4, 0.88), (0.75, 0.92), (0.9, 0.94), (0.97, 0.9), (1, 0.72)],
                   gh=(0.42, 0.86), roof=1.33, ws=0.15, rw=0.24, crown=0.02,
                   half=[(0, 0.8), (0.05, 0.92), (0.25, 0.95), (0.75, 0.97), (0.95, 0.94), (1, 0.84)], tumble=0.76,
                   bpillar=None, cpillar=0.0, lights='round', grille='wide', spoiler=True),
    'hatch': dict(flare=0.045, sill=0.03, L=4.25, W=1.8, wb=2.63, fo=0.85, wr=0.33, tread=0.07,
                  bottom=[(0, 0.3), (0.07, 0.16), (0.93, 0.17), (1, 0.34)],
                  belt=[(0, 0.6), (0.06, 0.76), (0.22, 0.84), (0.33, 0.88), (0.88, 0.98), (0.97, 0.97), (1, 0.8)],
                  gh=(0.32, 0.96), roof=1.44, ws=0.18, rw=0.05, crown=0.03,
                  half=[(0, 0.74), (0.06, 0.86), (0.2, 0.9), (0.85, 0.9), (1, 0.84)], tumble=0.8,
                  bpillar=0.58, cpillar=0.08, lights='slim', grille='splitter', spoiler=True, intakes=True),
    'wagon': dict(flare=0.035, sill=0.035, L=4.85, W=1.84, wb=2.85, fo=0.95, wr=0.335, tread=0.06,
                  bottom=[(0, 0.36), (0.06, 0.2), (0.94, 0.21), (1, 0.38)],
                  belt=[(0, 0.6), (0.04, 0.74), (0.2, 0.83), (0.33, 0.9), (0.7, 0.95), (0.9, 0.97), (0.97, 0.95), (1, 0.8)],
                  gh=(0.33, 0.97), roof=1.48, ws=0.16, rw=0.04, crown=0.03,
                  half=[(0, 0.72), (0.05, 0.86), (0.2, 0.92), (0.8, 0.92), (0.97, 0.9), (1, 0.82)], tumble=0.82,
                  bpillar=0.5, cpillar=0.08, lights='slim', grille='wide', rails=True),
    'drift': dict(flare=0.05, sill=0.04, L=4.4, W=1.76, wb=2.55, fo=0.9, wr=0.335, tread=0.08,
                  bottom=[(0, 0.26), (0.07, 0.13), (0.93, 0.14), (1, 0.3)],
                  belt=[(0, 0.55), (0.06, 0.68), (0.25, 0.76), (0.4, 0.8), (0.72, 0.88), (0.9, 0.92), (0.97, 0.86), (1, 0.66)],
                  gh=(0.38, 0.84), roof=1.27, ws=0.2, rw=0.17, crown=0.02,
                  half=[(0, 0.74), (0.06, 0.9), (0.25, 0.94), (0.7, 0.95), (0.92, 0.9), (1, 0.8)], tumble=0.76,
                  bpillar=None, cpillar=0.0, lights='slim', grille='splitter', spoiler=True, intakes=True),
    'limo': dict(flare=0.03, sill=0.035, L=6.9, W=1.88, wb=4.95, fo=0.95, wr=0.345, tread=0.06,
                 bottom=[(0, 0.36), (0.04, 0.2), (0.96, 0.21), (1, 0.38)],
                 belt=[(0, 0.6), (0.03, 0.74), (0.14, 0.83), (0.25, 0.9), (0.75, 0.97), (0.9, 0.99), (0.97, 0.93), (1, 0.72)],
                 gh=(0.25, 0.86), roof=1.46, ws=0.11, rw=0.09, crown=0.02,
                 half=[(0, 0.72), (0.04, 0.86), (0.14, 0.92), (0.82, 0.92), (0.96, 0.88), (1, 0.76)], tumble=0.8,
                 bpillar=0.4, cpillar=0.06, lights='slim', grille='wide'),
    'jeep': dict(flare=0.07, sill=0.02, L=4.4, W=1.95, wb=2.6, fo=0.85, wr=0.42, tread=0.11,
                 bottom=[(0, 0.56), (0.06, 0.42), (0.94, 0.43), (1, 0.58)],
                 belt=[(0, 1.0), (0.05, 1.1), (0.25, 1.14), (0.3, 1.16), (1, 1.18)],
                 gh=(0.29, 0.995), roof=1.92, ws=0.06, rw=0.0, crown=0.02,
                 half=[(0, 0.86), (0.04, 0.97), (0.2, 1.0), (1, 1.0)], tumble=0.92,
                 bpillar=0.55, cpillar=0.03, lights='round', grille='tall', rails=True),
    # ---- added 2026-12-07: drift and race cars
    'rally': dict(flare=0.085, sill=0.04, L=4.3, W=1.86, wb=2.62, fo=0.86, wr=0.34, tread=0.1,
                  bottom=[(0, 0.32), (0.07, 0.19), (0.93, 0.2), (1, 0.36)],
                  belt=[(0, 0.6), (0.06, 0.76), (0.22, 0.84), (0.33, 0.88), (0.86, 0.97), (0.97, 0.96), (1, 0.8)],
                  gh=(0.32, 0.93), roof=1.45, ws=0.18, rw=0.06, crown=0.03,
                  half=[(0, 0.74), (0.06, 0.88), (0.2, 0.93), (0.85, 0.93), (1, 0.85)], tumble=0.8,
                  bpillar=0.58, cpillar=0.08, lights='round', grille='splitter', spoiler=True, intakes=True, rails=True),
    'gt': dict(flare=0.055, sill=0.04, L=4.52, W=1.84, wb=2.6, fo=0.98, wr=0.345, tread=0.09,
               bottom=[(0, 0.25), (0.07, 0.13), (0.93, 0.14), (1, 0.3)],
               belt=[(0, 0.52), (0.08, 0.64), (0.3, 0.72), (0.45, 0.77), (0.72, 0.86), (0.9, 0.9), (0.97, 0.85), (1, 0.66)],
               gh=(0.4, 0.86), roof=1.25, ws=0.18, rw=0.17, crown=0.02,
               half=[(0, 0.74), (0.07, 0.9), (0.3, 0.94), (0.7, 0.96), (0.92, 0.92), (1, 0.8)], tumble=0.72,
               bpillar=None, cpillar=0.0, lights='slim', grille='splitter', spoiler=True, intakes=True),
    'classic': dict(flare=0.05, sill=0.03, L=4.72, W=1.9, wb=2.8, fo=0.98, wr=0.35, tread=0.09,
                    bottom=[(0, 0.3), (0.06, 0.16), (0.94, 0.17), (1, 0.33)],
                    belt=[(0, 0.66), (0.04, 0.76), (0.2, 0.8), (0.45, 0.84), (0.75, 0.88), (0.92, 0.9), (0.98, 0.86), (1, 0.72)],
                    gh=(0.42, 0.92), roof=1.28, ws=0.16, rw=0.26, crown=0.02,
                    half=[(0, 0.82), (0.04, 0.93), (0.25, 0.95), (0.75, 0.97), (0.96, 0.95), (1, 0.86)], tumble=0.74,
                    bpillar=None, cpillar=0.0, lights='round', grille='wide', spoiler=True),
    'ta': dict(flare=0.1, sill=0.05, L=4.6, W=2.0, wb=2.66, fo=1.02, wr=0.35, tread=0.11, arch_gap=0.03,
               bottom=[(0, 0.2), (0.07, 0.1), (0.93, 0.11), (1, 0.26)],
               belt=[(0, 0.48), (0.08, 0.62), (0.24, 0.7), (0.38, 0.74), (0.66, 0.84), (0.86, 0.88), (0.96, 0.84), (1, 0.64)],
               gh=(0.36, 0.82), roof=1.2, ws=0.2, rw=0.16, crown=0.02,
               half=[(0, 0.76), (0.08, 0.92), (0.35, 0.95), (0.68, 1.0), (0.9, 0.98), (1, 0.86)], tumble=0.68,
               bpillar=None, cpillar=0.0, lights='slim', grille='splitter', spoiler=True, intakes=True),
}
# variants (same body, different dress)
VARIANTS = {
    'taxi': ('sedan', dict(taxi=True)),
    'police': ('sedan', dict(police=True)),
}


def build_body(spec):
    L, W = spec['L'], spec['W']
    zb, zbelt, half = keyed(spec['bottom']), keyed(spec['belt']), keyed(spec['half'])
    ta, tb = spec['gh']
    ws, rw = spec['ws'], spec['rw']
    roofz = spec['roof']

    def zroof(t):
        if t <= ta or t >= tb:
            return zbelt(t) + 0.015
        if t < ta + ws:  # windshield rises
            u = (t - ta) / ws
            return zbelt(ta) + (roofz - zbelt(ta)) * (math.sin(u * math.pi / 2) ** 1.4)
        if t > tb - max(rw, 0.015):
            u = (tb - t) / max(rw, 0.015)
            return zbelt(tb) + (roofz - zbelt(tb)) * (math.sin(u * math.pi / 2) ** (1.2 if rw > 0.1 else 0.5))
        mid = (ta + ws + tb - rw) / 2
        return roofz + spec['crown'] * (1 - ((t - mid) / ((tb - rw - ta - ws) / 2 + 1e-6)) ** 2) * 0.5

    def wroof(t):
        w = half(t) * W / 2 * spec['tumble']
        if ta < t < tb:
            if t < ta + ws:
                w *= 0.92 + 0.08 * (t - ta) / ws
        return w

    arch_top = spec['wr'] * 2 + spec.get('arch_gap', 0.05) + 0.06
    ax = [(spec['fo']) / L, (spec['fo'] + spec['wb']) / L]
    aw = (spec['wr'] + 0.2) / L

    def fender(t):
        ta_, tb_ = spec['gh']
        if ta_ - 0.015 < t < tb_ + 0.01:
            return 0.0
        best = 0.0
        for a in ax:
            u = abs(t - a) / (aw * 1.25)
            if u < 1:
                best = max(best, arch_top * (1 - u * u) ** 0.5 if u < 0.62 else arch_top * (1 - (u - 0.62) / 0.38 * 0.25))
        return best

    # sculpting: flared arches (stronger over the rear wheels: the haunches), a tucked sill and a
    # shoulder line, all keyed off the wheel centres
    fl_amt = spec.get('flare', 0.035)
    def flare(t):
        f = 0.0
        for k, a in enumerate(ax):
            amp = fl_amt * (1.35 if k == 1 else 1.0)
            u = (t - a) / (aw * 1.7)
            f = max(f, amp * math.exp(-u * u))
        return f

    N = 72
    rings = []
    ts = []
    for i in range(N + 1):
        t = i / N
        ts.append(t)
        w = half(t) * W / 2
        b = zb(t)
        e = max(zbelt(t), fender(t) if fender(t) > 0 else 0)
        r = zroof(t)
        wr = wroof(t) if r > e + 0.03 else w * 0.9
        endk = min(1.0, max(0.0, min(t, 1 - t) - 0.05) / 0.06)  # fade out at the bumpers
        fx = flare(t) * endk
        sill = spec.get('sill', 0.035) * endk
        lo = [(0.0, b), (w * 0.8, b), (w * 0.97 - sill + fx * 0.4, b + 0.09), (w + fx, b + (e - b) * 0.5), (w * 0.99 + fx * 0.55, e - 0.07)]
        if r <= zbelt(t) + 0.03:  # no greenhouse: the hood/deck centre sits at the raw belt, fenders stand above it
            side = lo + [(w * 0.955, e),
                    (w * 0.9, e + 0.005), (w * 0.8, (e + r) / 2 + 0.01), (w * 0.62, r + 0.005), (0.0, r + 0.02)]
        else:
            side = lo + [(w * 0.955, e),
                    (min(w * 0.93, wr + (w * 0.93 - wr) * 0.0), e + 0.015), (wr, max(e + 0.02, r - 0.07)), (wr * 0.8, r), (0.0, r + 0.01)]
        ring = [side[0]] + side[1:] + [(-y, z) for (y, z) in reversed(side[1:-1])]
        s = t * L
        rings.append([V((y, s - spec['fo'] - spec['wb'] / 2, z)) for (y, z) in ring])
    bm = bmesh.new()
    vr = [[bm.verts.new(p) for p in ring] for ring in rings]
    K = len(rings[0])
    for i in range(N):
        for k in range(K):
            l = (k + 1) % K
            bm.faces.new([vr[i][k], vr[i + 1][k], vr[i + 1][l], vr[i][l]])
    def inset(ring, dy, sc):
        cen = sum((v.co for v in ring), V()) / K
        return [bm.verts.new(V((cen.x + (v.co.x - cen.x) * sc, v.co.y + dy, cen.z + (v.co.z - cen.z) * sc))) for v in ring]
    caps = []
    for end, sgn in ((vr[0], -1), (vr[-1], 1)):
        r1 = inset(end, sgn * 0.012, 0.94)
        r2 = inset(end, sgn * 0.02, 0.55)
        for a, b in ((end, r1), (r1, r2)):
            for k in range(K):
                l = (k + 1) % K
                if sgn < 0:
                    bm.faces.new([a[l], a[k], b[k], b[l]])
                else:
                    bm.faces.new([a[k], a[l], b[l], b[k]])
        c = bm.verts.new(sum((v.co for v in r2), V()) / K)
        for k in range(K):
            l = (k + 1) % K
            bm.faces.new([r2[l], r2[k], c] if sgn < 0 else [r2[k], r2[l], c])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    try:
        cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
        sharp = {5: 1.0, 4: 0.8, 6: 0.7, 2: 0.6, K - 5: 1.0, K - 4: 0.8, K - 6: 0.7, K - 2: 0.6}
        for i in range(N):
            for k, cv in sharp.items():
                e = bm.edges.get([vr[i][k], vr[i + 1][k]])
                if e:
                    e[cl] = cv
        for ring in (vr[0], vr[-1]):
            for k in range(K):
                e = bm.edges.get([ring[k], ring[(k + 1) % K]])
                if e:
                    e[cl] = 0.5
    except Exception as ex:
        print('crease', ex)
    me = bpy.data.meshes.new('body')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('body', me)
    bpy.context.scene.collection.objects.link(o)
    if not lib.LOD:
        sub = o.modifiers.new('sub', 'SUBSURF')
        sub.levels = sub.render_levels = 1
        apply_mods(o)
    return o, dict(zb=zb, zbelt=zbelt, zroof=zroof, wroof=wroof, half=half)


def apply_mods(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def cut_arches(o, spec, centres):
    for (y, r) in centres:
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=spec['W'] * 1.4, location=(0, y, spec['wr']), rotation=(0, math.pi / 2, 0))
        c = bpy.context.active_object
        # keep the arch above the sill: a box removes nothing below; the cylinder alone is fine
        m = o.modifiers.new('arch', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.solver = 'EXACT'
        m.object = c
        apply_mods(o)
        bpy.data.objects.remove(c)


def assign_regions(o, spec, f, extra):
    """material per face by where it is on the body"""
    L, W = spec['L'], spec['W']
    ta, tb = spec['gh']
    ws, rw = spec['ws'], spec['rw']
    y0 = -spec['fo'] - spec['wb'] / 2
    names = ['paint', 'cglass', 'blackgloss', 'plastic', 'paint2']
    mats = [material(n, f'car.{n}') for n in names]
    o.data.materials.clear()
    for m in mats:
        o.data.materials.append(m)
    for p in o.data.polygons:
        c = p.center
        t = (c.y - y0) / L
        e = f['zbelt'](t)
        r = f['zroof'](t)
        wr = f['wroof'](t)
        ax = abs(c.x)
        idx = 0
        if p.normal.z < -0.86:
            idx = 3  # underside: black plastic
        elif ta - 0.01 < t < tb + 0.01 and c.z > e + 0.025:
            rwz = max(rw, 0.02)
            if p.normal.z > 0.72 and ta + ws * 0.8 < t < tb - rwz * 0.8 and c.z > e + 0.2:
                idx = 0  # roof
            elif t < ta + ws:
                idx = 1 if ax < wr * 0.84 else 2  # windshield, A pillar
            elif t > tb - rwz and rw > 0.02:
                idx = 1 if ax < wr * 0.8 else 2  # rear glass, C pillar
            elif p.normal.z > 0.45:
                idx = 2  # cantrail
            else:
                idx = 1  # side glass
                bp = spec.get('bpillar')
                if bp is not None and abs(t - (ta + (tb - ta) * bp)) < 0.018:
                    idx = 2
                if spec.get('side_windows', True) is False and t > ta + 0.22:
                    idx = 0
                if spec.get('cpillar') and t > tb - rwz - spec['cpillar']:
                    idx = 2
                if c.z < e + 0.05:
                    idx = 2  # window seal
        if spec.get('bed') and t > spec['bed'][0] and c.z > e - 0.02 and p.normal.z > 0.7:
            idx = 3
        if extra.get('police') and idx == 0 and c.z < e - 0.02 and ta - 0.05 < t < tb + 0.02:
            idx = 4  # white doors
        if extra.get('police') and idx == 0 and c.z > r - 0.05 and ta < t < tb:
            idx = 4  # white roof
        p.material_index = idx
        p.use_smooth = True
    o.data.shade_smooth()


def lathe(mb, profile, mat, n=32, x0=0.0, axis_x=True, smooth=True, cap=False):
    """revolve (r, x) profile points about the X axis"""
    rings = []
    for (r, x) in profile:
        rings.append([V((x, r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n))) for k in range(n)])
    for i in range(len(rings) - 1):
        for k in range(n):
            l = (k + 1) % n
            mid = (rings[i][k] + rings[i][l] + rings[i + 1][k] + rings[i + 1][l]) / 4
            dr = profile[i + 1][0] - profile[i][0]
            dx = profile[i + 1][1] - profile[i][1]
            radial = V((0, mid.y, mid.z)).normalized()
            nrm = radial * dx - V((1, 0, 0)) * dr  # perpendicular to the profile segment
            mb.quad(rings[i][k], rings[i][l], rings[i + 1][l], rings[i + 1][k], mat, smooth=smooth, nrm=nrm)


def build_wheel(name, spec, style=0):
    """tyre with a rounded sidewall and tread, a spoked rim, disc and caliper; axle along X,
    outside face at +X"""
    r = spec['wr']
    tw = 0.24 + spec['tread']
    rr = r * 0.66  # rim radius
    mb = MB()
    h = tw / 2
    tyre = [(rr, -h * 0.95), (rr + 0.02, -h), (r - 0.04, -h * 0.98), (r - 0.01, -h * 0.86), (r, -h * 0.6), (r, h * 0.6), (r - 0.01, h * 0.86), (r - 0.04, h * 0.98), (rr + 0.02, h), (rr, h * 0.95)]
    NW = 14 if lib.LOD else 36
    lathe(mb, tyre, 'rubber', n=NW)
    # tread: three circumferential grooves and staggered sipes across the blocks
    seg = 0 if lib.LOD else 36
    for gx in (-h * 0.32, 0.0, h * 0.32):
        for k in range(seg):
            a0, a1 = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
            rr2 = r + 0.002
            mb.quad(V((gx - 0.008, math.cos(a0) * rr2, math.sin(a0) * rr2)), V((gx + 0.008, math.cos(a0) * rr2, math.sin(a0) * rr2)),
                    V((gx + 0.008, math.cos(a1) * rr2, math.sin(a1) * rr2)), V((gx - 0.008, math.cos(a1) * rr2, math.sin(a1) * rr2)), 'tread', nrm=V((0, math.cos(a0), math.sin(a0))))
    for k in range(seg * 2):
        a = 2 * math.pi * k / (seg * 2)
        rr2 = r + 0.0025
        x0_, x1_ = (-h * 0.58, -h * 0.34) if k % 2 else (h * 0.34, h * 0.58)
        da = 0.012
        mb.quad(V((x0_, math.cos(a - da) * rr2, math.sin(a - da) * rr2)), V((x1_, math.cos(a - da) * rr2, math.sin(a - da) * rr2)),
                V((x1_, math.cos(a + da) * rr2, math.sin(a + da) * rr2)), V((x0_, math.cos(a + da) * rr2, math.sin(a + da) * rr2)), 'tread', nrm=V((0, math.cos(a), math.sin(a))))
    # rim barrel + lip
    lathe(mb, [(rr, h * 0.95), (rr - 0.01, h * 0.97), (rr - 0.015, h * 0.5), (rr - 0.02, -h * 0.8), (rr - 0.005, -h * 0.95)][::-1], 'rim', n=NW)
    # spokes and hub (on the outer face)
    nsp = 5 if style == 0 else 10 if style == 1 else 6
    xo = h * 0.8
    for k in range(nsp):
        a = 2 * math.pi * k / nsp
        ca, sa = math.cos(a), math.sin(a)
        w = 0.035 if style != 1 else 0.018
        p0 = V((xo, ca * 0.06, sa * 0.06))
        p1 = V((xo - 0.02, ca * (rr - 0.02), sa * (rr - 0.02)))
        perp = V((0, -sa, ca)) * w
        mb.quad(p0 - perp, p1 - perp, p1 + perp, p0 + perp, 'rim', nrm=V((1, 0, 0)))
        mb.quad(p0 - perp + V((-0.05, 0, 0)), p1 - perp + V((-0.04, 0, 0)), p1 - perp, p0 - perp, 'rim', nrm=-perp)
        mb.quad(p0 + perp, p1 + perp, p1 + perp + V((-0.04, 0, 0)), p0 + perp + V((-0.05, 0, 0)), 'rim', nrm=perp)
    lathe(mb, [(0.0, xo + 0.02), (0.05, xo + 0.015), (0.075, xo - 0.01), (0.08, xo - 0.06)], 'rim', n=16)
    # five lug nuts and a centre cap
    for k in range(0 if lib.LOD else 5):
        a = 2 * math.pi * k / 5 + 0.3
        mb.tube([(xo + 0.012, math.cos(a) * 0.058, math.sin(a) * 0.058), (xo + 0.035, math.cos(a) * 0.058, math.sin(a) * 0.058)], 0.011, 'chrome', n=6)
    mb.tube([(xo + 0.02, 0, 0), (xo + 0.03, 0, 0)], 0.032, 'blackgloss', n=10)
    # dark inner face so the rim reads (the brake disc behind)
    lathe(mb, [(rr - 0.03, -0.02), (0.08, -0.02)], 'plastic', n=24)
    lathe(mb, [(rr - 0.06, 0.0), (0.09, 0.0)], 'disc', n=24)
    # caliper (fixed in the game? it spins with the wheel here; small enough not to matter)
    cal = MB()
    mb.box((0.02, 0.0, rr - 0.1), (0.07, 0.12, 0.08), 'lightr' if style == 2 else 'plastic')
    mats = {k: material(k, f'{name}.{k}') for k in {f[1] for f in mb.faces}}
    return mb.build(name, mats)


def details(mb, spec, f, extra):
    """lights, grille, bumpers, mirrors, handles, plates, exhaust, cabin"""
    L, W = spec['L'], spec['W']
    y0 = -spec['fo'] - spec['wb'] / 2
    y1 = y0 + L
    ta, tb = spec['gh']
    hw = lambda t: f['half'](t) * W / 2
    ef = f['zbelt'](0.03)
    for s in (-1, 1):
        # door handles
        for tt in ([ta + 0.12, ta + (tb - ta) * (spec.get('bpillar') or 0.5) + 0.08] if spec.get('bpillar') else [ta + 0.2]):
            if tt > tb - 0.02:
                continue
            mb.box((s * (hw(tt) - 0.005), y0 + tt * L, f['zbelt'](tt) - 0.08), (0.03, 0.15, 0.03), 'chrome')
    # plates
    mb.box((0, y0 - 0.03, f['zb'](0.02) + 0.2), (0.5, 0.02, 0.11), 'plate')
    mb.box((0, y1 + 0.03, f['zbelt'](0.985) - 0.3), (0.5, 0.02, 0.11), 'plate')
    # rear bumper diffuser + exhaust
    mb.box((0, y1 - 0.1, f['zb'](0.98) + 0.06), (W * 0.8, 0.16, 0.08), 'plastic')
    for s in ((-1, 1) if spec.get('spoiler') else (1,)):
        mb.cyl((s * 0.45, y1 - 0.05, f['zb'](0.98) + 0.08), 0.045, 0.01, 'chrome', n=10)
        mb.tube([(s * 0.45, y1 - 0.25, f['zb'](0.98) + 0.08), (s * 0.45, y1 + 0.02, f['zb'](0.98) + 0.08)], 0.045, 'chrome', n=10)
    # spoiler
    if spec.get('spoiler'):
        ts = 0.95
        z = f['zbelt'](ts) + 0.03
        mb.box((0, y0 + ts * L, z + 0.08), (W * 0.82, 0.22, 0.03), 'blackgloss')
        for s in (-1, 1):
            mb.box((s * W * 0.32, y0 + ts * L, z + 0.03), (0.04, 0.12, 0.1), 'blackgloss')
    if spec.get('intakes'):
        for s in (-1, 1):
            t = 0.6
            mb.box((s * (hw(t) - 0.01), y0 + t * L, f['zbelt'](t) - 0.25), (0.04, 0.5, 0.16), 'blackgloss')
    if spec.get('rails'):
        for s in (-1, 1):
            z = f['zroof']((ta + tb) / 2)
            wr = f['wroof']((ta + tb) / 2)
            mb.tube([(s * wr * 0.8, y0 + (ta + 0.15) * L, z + 0.06), (s * wr * 0.8, y0 + (tb - 0.05) * L, z + 0.06)], 0.02, 'chrome', n=6)
    if spec.get('bed'):
        b0, b1 = spec['bed']
        e = f['zbelt'](0.8)
        wb = hw(0.8)
        # bed floor + inner walls + tailgate
        mb.boxp(-wb + 0.08, y0 + b0 * L + 0.05, e - 0.55, wb - 0.08, y1 - 0.08, e - 0.5, 'plastic')
        for s in (-1, 1):
            mb.boxp(s * (wb - 0.08) - 0.03, y0 + b0 * L + 0.05, e - 0.55, s * (wb - 0.08) + 0.03, y1 - 0.08, e + 0.01, 'paint')
        mb.boxp(-wb + 0.05, y0 + b0 * L, e - 0.55, wb - 0.05, y0 + b0 * L + 0.06, e + 0.01, 'paint')
        mb.boxp(-wb + 0.05, y1 - 0.1, e - 0.6, wb - 0.05, y1 - 0.04, e + 0.01, 'paint')
    if lib.LOD:
        ya = y0 + (ta + spec['ws'] * 0.9) * L
        e = min(f['zbelt'](ta + 0.1), spec['roof'] - 0.62)
        cw = hw(0.5) * 0.85
        mb.boxp(-cw, ya, e - 0.45, cw, y0 + (tb - 0.04) * L, e + 0.2, 'interior')
        cabin_and_trim = False
    else:
        cabin_and_trim = True
    if cabin_and_trim:
      details_cabin(mb, spec, f, extra, y0, y1, L, W, ta, tb, hw)
    details_dress(mb, spec, f, extra, y0, y1, L, W, ta, tb, hw)


def details_cabin(mb, spec, f, extra, y0, y1, L, W, ta, tb, hw):
    # --- cabin (seen through the glass): dash with gauges and a screen, shaped leather seats,
    # door cards, a console, the mirror and visors
    ya = y0 + (ta + spec['ws'] * 0.9) * L
    e = min(f['zbelt'](ta + 0.1), spec['roof'] - 0.62)
    cw = hw(0.5) * 0.85
    rz = f['zroof']((ta + tb) / 2)
    # dash: a sloped top, a binnacle with two gauge rings, a centre screen, vents
    mb.boxp(-cw, ya - 0.05, e - 0.3, cw, ya + 0.42, e - 0.02, 'interior')
    mb.quad(V((-cw, ya - 0.05, e - 0.02)), V((cw, ya - 0.05, e - 0.02)), V((cw, ya + 0.42, e + 0.06)), V((-cw, ya + 0.42, e + 0.06)), 'interior', nrm=V((0, -0.2, 1)))
    bx = cw * 0.5
    mb.boxp(bx - 0.2, ya + 0.3, e + 0.02, bx + 0.2, ya + 0.44, e + 0.16, 'plastic')
    for gx in (bx - 0.09, bx + 0.09):
        ring = [V((gx + math.cos(2 * math.pi * k / 12) * 0.055, ya + 0.441, e + 0.09 + math.sin(2 * math.pi * k / 12) * 0.055)) for k in range(13)]
        mb.tube(ring, 0.006, 'chrome', n=4, caps=False)
        mb.quad(V((gx - 0.04, ya + 0.442, e + 0.06)), V((gx + 0.04, ya + 0.442, e + 0.06)), V((gx + 0.04, ya + 0.442, e + 0.12)), V((gx - 0.04, ya + 0.442, e + 0.12)), 'gauge', nrm=V((0, 1, 0)))
    mb.quad(V((-0.14, ya + 0.43, e - 0.02)), V((0.14, ya + 0.43, e - 0.02)), V((0.14, ya + 0.4, e + 0.15)), V((-0.14, ya + 0.4, e + 0.15)), 'screen', nrm=V((0, 1, 0.15)))
    for vx in (-cw * 0.7, -0.22, 0.22, cw * 0.7):
        mb.quad(V((vx - 0.07, ya + 0.425, e - 0.12)), V((vx + 0.07, ya + 0.425, e - 0.12)), V((vx + 0.07, ya + 0.425, e - 0.06)), V((vx - 0.07, ya + 0.425, e - 0.06)), 'blackgloss', nrm=V((0, 1, 0)))
    # centre console + shifter
    mb.boxp(-0.13, ya + 0.42, e - 0.45, 0.13, ya + 1.45, e - 0.22, 'interior')
    mb.cyl((0, ya + 0.75, e - 0.22), 0.025, 0.14, 'chrome', n=6)
    mb.cyl((0, ya + 0.75, e - 0.08), 0.04, 0.05, 'plastic', n=8)
    # seats: a cushion with bolsters, a raked back, a headrest
    def seat(sx, sy, wdt):
        hwd = wdt / 2
        z0 = e - 0.45
        rake = 0.16
        # keep the back and headrest under the roof (and the sloping rear glass) where they stand
        hy_ = sy + 0.55 + rake
        roof_here = f['zroof']((hy_ - y0) / L) - 0.09
        hr1 = min(e + 0.47, roof_here)
        hr0 = min(e + 0.3, hr1 - 0.15)
        bt = min(e + 0.26, hr0 - 0.03)
        mb.boxp(sx - hwd, sy, z0, sx + hwd, sy + 0.5, z0 + 0.14, 'leather')
        for b in (-1, 1):
            mb.boxp(sx + b * hwd - (0.07 if b > 0 else 0), sy, z0 + 0.14, sx + b * hwd + (0.07 if b < 0 else 0), sy + 0.5, z0 + 0.2, 'leather')
        bk = [V((sx - hwd, sy + 0.46, z0 + 0.14)), V((sx + hwd, sy + 0.46, z0 + 0.14)), V((sx + hwd * 0.92, sy + 0.46 + rake, bt)), V((sx - hwd * 0.92, sy + 0.46 + rake, bt))]
        off = V((0, 0.12, 0))
        mb.quad(*bk, 'leather', nrm=V((0, -1, rake)))
        mb.quad(*[p + off for p in bk[::-1]], 'leather', nrm=V((0, 1, -rake)))
        for (i, j) in ((0, 3), (1, 2)):
            mb.quad(bk[i], bk[j], bk[j] + off, bk[i] + off, 'leather')
        mb.quad(bk[3], bk[2], bk[2] + off, bk[3] + off, 'leather', nrm=UP)
        for b in (-1, 1):
            p0 = V((sx + b * hwd * 0.95, sy + 0.44, z0 + 0.2))
            mb.tube([p0, p0 + V((0, rake * 0.8, bt - 0.11 - z0 - 0.2))], 0.05, 'leather', n=6)
        mb.boxp(sx - 0.12, sy + 0.5 + rake, hr0, sx + 0.12, sy + 0.6 + rake, hr1, 'leather', bottom=True)
        mb.cyl((sx - 0.06, sy + 0.55 + rake, bt), 0.012, hr0 - bt, 'chrome', n=4)
        mb.cyl((sx + 0.06, sy + 0.55 + rake, bt), 0.012, hr0 - bt, 'chrome', n=4)
    cab = y0 + tb * L - ya
    for s_ in (-1, 1):
        seat(s_ * cw * 0.5, ya + min(0.85, 0.36 * cab), 0.5)
    sy = ya + 1.75
    if (spec['gh'][1] - spec['gh'][0]) * L > 2.4 and not spec.get('spoiler') and sy + 0.6 < y0 + spec['gh'][1] * L - 0.15:
        mb.boxp(-cw * 0.9, sy, e - 0.45, cw * 0.9, sy + 0.5, e - 0.3, 'leather')
        mb.quad(V((-cw * 0.9, sy + 0.45, e - 0.3)), V((cw * 0.9, sy + 0.45, e - 0.3)), V((cw * 0.88, sy + 0.6, e + 0.22)), V((-cw * 0.88, sy + 0.6, e + 0.22)), 'leather', nrm=V((0, -1, 0.3)))
        mb.boxp(-cw * 0.9, sy + 0.6, e - 0.3, cw * 0.9, sy + 0.7, e + 0.22, 'leather')
    # door cards (so the glass shows a cabin side, not a void) with an armrest
    for s_ in (-1, 1):
        x = s_ * (cw + 0.04)
        yb0, yb1 = y0 + (ta + spec['ws']) * L, y0 + (tb - 0.04) * L
        mb.quad(V((x, yb0, e - 0.5)), V((x, yb1, e - 0.5)), V((x, yb1, e + 0.05)), V((x, yb0, e + 0.05)), 'interior', nrm=V((-s_, 0, 0)))
        mb.boxp(min(x, x - s_ * 0.08), ya + 0.7, e - 0.2, max(x, x - s_ * 0.08), ya + 1.3, e - 0.13, 'leather')
    # headliner, mirror, visors
    zl = rz - 0.06
    mb.quad(V((-cw, ya + 0.3, zl)), V((-cw, y0 + (tb - 0.05) * L, zl)), V((cw, y0 + (tb - 0.05) * L, zl)), V((cw, ya + 0.3, zl)), 'headliner', nrm=-UP)
    ym = y0 + (ta + spec['ws'] * 0.95) * L
    mb.box((0, ym + 0.08, zl - 0.06), (0.24, 0.03, 0.07), 'blackgloss')
    mb.cyl((0, ym + 0.1, zl - 0.03), 0.01, 0.03, 'plastic', n=4)
    for s_ in (-1, 1):
        mb.box((s_ * cw * 0.5, ym + 0.12, zl - 0.03), (0.34, 0.16, 0.02), 'headliner', 0.0)
    # steering wheel (left-hand drive: facing -Y the driver's left is +X), with three spokes
    sw = V((cw * 0.5, ya + 0.42, e + 0.08))
    ring = [sw + V((math.cos(2 * math.pi * k / 20) * 0.19, math.sin(2 * math.pi * k / 20) * 0.19 * 0.4, math.sin(2 * math.pi * k / 20) * 0.19 * 0.92)) for k in range(21)]
    mb.tube(ring, 0.02, 'leather', n=6, caps=False)
    for a in (0.0, math.pi, -math.pi / 2):
        mb.tube([sw, sw + V((math.cos(a) * 0.17, math.sin(a) * 0.17 * 0.4, math.sin(a) * 0.17 * 0.92))], 0.015, 'plastic', n=4, caps=False)
    mb.cyl((sw.x, sw.y - 0.02, sw.z - 0.03), 0.055, 0.05, 'plastic', n=10)
    mb.tube([sw + V((0, 0.02, 0)), sw + V((0, -0.25, -0.12))], 0.035, 'plastic', n=6)
    # --- outside: wipers on the cowl, a shark-fin aerial, the fuel door, plate text, a badge
    tw = ta + spec['ws'] * 0.06
    yw = y0 + tw * L - 0.02
    zw = f['zbelt'](tw) + 0.03
    mb.boxp(-hw(tw) * 0.85, yw - 0.06, zw - 0.02, hw(tw) * 0.85, yw + 0.04, zw + 0.005, 'blackgloss')
    for wx in (-0.55, 0.15):
        mb.tube([(wx, yw, zw + 0.01), (wx + 0.55, yw + 0.06, zw + 0.06)], 0.012, 'plastic', n=4)
        mb.tube([(wx + 0.02, yw - 0.01, zw + 0.02), (wx + 0.58, yw + 0.05, zw + 0.08)], 0.006, 'rubber', n=3)
    tf = tb - spec.get('rw', 0.1) * 0.6 - 0.04
    if not spec.get('side_windows', True) is False:
        zf = f['zroof'](tf)
        yf = y0 + tf * L
        fin = [V((0, yf - 0.1, zf)), V((0, yf + 0.06, zf)), V((0, yf + 0.04, zf + 0.06)), V((0, yf - 0.02, zf + 0.065))]
        for s_ in (-1, 1):
            off = V((s_ * 0.025, 0, 0))
            mb.quad(*[p + off for p in fin], 'blackgloss', nrm=V((s_, 0, 0)))
        mb.quad(fin[3] + V((-0.025, 0, 0)), fin[2] + V((-0.025, 0, 0)), fin[2] + V((0.025, 0, 0)), fin[3] + V((0.025, 0, 0)), 'blackgloss', nrm=UP)
    tq = min(0.86, tb + 0.03)
    xq = hw(tq) + 0.004
    zq = f['zbelt'](tq) - 0.17
    mb.poly([V((xq, y0 + tq * L + math.cos(2 * math.pi * k / 12) * 0.08, zq + math.sin(2 * math.pi * k / 12) * 0.08)) for k in range(12)], 'seam')
    mb.poly([V((xq + 0.002, y0 + tq * L + math.cos(-2 * math.pi * k / 12) * 0.065, zq + math.sin(-2 * math.pi * k / 12) * 0.065)) for k in range(12)][::-1], 'paint')
    pz_f, pz_r = f['zb'](0.02) + 0.2, f['zbelt'](0.985) - 0.3
    plate = extra.get('police') and 'CBPD 117' or extra.get('taxi') and 'TX 4418' or 'CRL 7%02d' % (len(spec['belt']) * 7 + int(spec['L'] * 10) % 50)
    lib.text_mesh(mb, plate, V((0, y0 - 0.041, pz_f - 0.035)), V((1, 0, 0)), 0.065, 'plateink', depth=0.004)
    lib.text_mesh(mb, plate, V((0, y1 + 0.041, pz_r - 0.035)), V((-1, 0, 0)), 0.065, 'plateink', depth=0.004)
    lib.text_mesh(mb, 'CORAL BAY', V((0, y1 + 0.041, pz_r + 0.025)), V((-1, 0, 0)), 0.022, 'plateink2', depth=0.003)
    lib.text_mesh(mb, 'SALT', V((-0.45, y1 + 0.01, pz_r + 0.22)), V((-1, 0, 0)), 0.045, 'chrome', depth=0.006)


def details_dress(mb, spec, f, extra, y0, y1, L, W, ta, tb, hw):
    ef = f['zbelt'](0.03)
    # --- taxi / police dress
    if extra.get('taxi'):
        z = f['zroof']((ta + tb) / 2 - 0.05)
        mb.box((0, y0 + ((ta + tb) / 2 - 0.05) * L, z + 0.13), (0.7, 0.24, 0.22), 'light')
        mb.box((0, y0 + ((ta + tb) / 2 - 0.05) * L, z + 0.025), (0.5, 0.18, 0.05), 'plastic')
    if extra.get('police'):
        tm = (ta + tb) / 2 - 0.08
        z = f['zroof'](tm)
        yc = y0 + tm * L
        mb.box((0, yc, z + 0.04), (1.2, 0.3, 0.06), 'plastic')
        mb.box((-0.33, yc, z + 0.12), (0.52, 0.26, 0.11), 'siren_r')
        mb.box((0.33, yc, z + 0.12), (0.52, 0.26, 0.11), 'siren_b')
        mb.box((0, yc, z + 0.12), (0.12, 0.27, 0.11), 'chrome')
        # push bar
        zlo = f['zb'](0.02) + 0.12
        mb.boxp(-0.42, y0 - 0.14, zlo, 0.42, y0 - 0.09, zlo + 0.07, 'blackgloss')
        for s in (-0.36, 0.36):
            mb.boxp(s - 0.03, y0 - 0.14, zlo, s + 0.03, y0 - 0.06, ef - 0.12, 'blackgloss')


def arch_liners(mb, spec, centres, f=None):
    W = spec['W']
    for (y, r) in centres:
        n = 20
        pts = []
        for k in range(n + 1):
            a = math.pi * k / n
            pts.append((math.cos(a) * r, math.sin(a) * r))
        for side in (-1, 1):
            ww = f['half']((y + spec['fo'] + spec['wb'] / 2) / spec['L']) * W / 2 if f else W / 2
            x0, x1 = side * (ww - 0.04), side * W * 0.18
            for k in range(n):
                (a0, b0), (a1, b1) = pts[k], pts[k + 1]
                p0 = V((x0, y + a0, spec['wr'] + b0 * 0.98))
                p1 = V((x0, y + a1, spec['wr'] + b1 * 0.98))
                mb.quad(p0, p1, V((x1, y + a1, spec['wr'] + b1 * 0.98)), V((x1, y + a0, spec['wr'] + b0 * 0.98)), 'plastic', nrm=-V((0, a0 + a1, b0 + b1)))


def build_car(name, base, extra=None):
    extra = extra or {}
    spec = CARS[base]
    body, f = build_body(spec)
    yfa = -spec['wb'] / 2
    yra = spec['wb'] / 2
    ar = spec['wr'] + spec.get('arch_gap', 0.05)
    cut_arches(body, spec, [(yfa, ar), (yra, ar)])
    assign_regions(body, spec, f, extra)
    mb = MB()
    details(mb, spec, f, extra)
    arch_liners(mb, spec, [(yfa, ar - 0.01), (yra, ar - 0.01)], f)
    if not lib.LOD:
        seams(mb, body, spec, f)
    skin(mb, body, spec, f, extra)
    mats = {k: material(k, f'car.{k}') for k in {x[1] for x in mb.faces}}
    det = mb.build(name + '_det', mats)
    # merge details into the body; split glass off into its own object
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    det.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = name
    glass = split_material(body, 'car.cglass', name + '_glass')
    # paint tint for taxi/police defaults is decided in the game; store wheel positions
    track = spec['W'] / 2 - 0.12 - spec['tread'] / 2
    meta = dict(wheels=[[-track, yfa], [track, yfa], [-track, yra], [track, yra]], wr=spec['wr'], L=spec['L'], W=spec['W'],
                H=spec['roof'], wb=spec['wb'], seat=[0.38, (spec['gh'][0] + spec['ws'] + 0.2) * spec['L'] - spec['fo'] - spec['wb'] / 2, f['zbelt'](0.5) - 0.35])
    body['car_json'] = json.dumps(meta)
    return body, glass


def skin(mb, body, spec, f, extra):
    """lights, grille, intakes and mirrors shaped onto the body itself: a grid of rays from a
    point inside the nose (or tail) finds the surface, so clusters wrap the corners like real ones"""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(body, dg)
    L, W = spec['L'], spec['W']
    y0 = -spec['fo'] - spec['wb'] / 2
    y1 = y0 + L
    ta, tb = spec['gh']
    zb, zbelt = f['zb'], f['zbelt']
    hw = lambda t: f['half'](t) * W / 2

    def patch(cx, cy, back, s, phis, zs, inside, off, mat, nu=14, nv=6):
        """rays from around (cx, cy) at heights zs(u); phi measured from straight ahead (-Y at the
        front, +Y at the back) towards side s. inside(u, v) masks the outline"""
        P = {}
        for i in range(nu + 1):
            u = i / nu
            ph = phis[0] + (phis[1] - phis[0]) * u
            z0, z1 = zs(u)
            for j in range(nv + 1):
                v = j / nv
                z = z0 + (z1 - z0) * v
                d = V((s * math.sin(ph), (1 if back else -1) * math.cos(ph), 0))
                o = V((cx, cy, z)) + d * 4
                hit, n, _, _ = bvh.ray_cast(o, -d, 6)
                if hit is not None:
                    P[i, j] = (hit + n * off, u, v)
        for i in range(nu):
            for j in range(nv):
                q = [P.get((i, j)), P.get((i + 1, j)), P.get((i + 1, j + 1)), P.get((i, j + 1))]
                if None in q:
                    continue
                uc, vc = (q[0][1] + q[2][1]) / 2, (q[0][2] + q[2][2]) / 2
                if not inside(uc, vc):
                    continue
                pts = [x[0] for x in q]
                # face outward: compare with the ray direction
                nrm = (pts[1] - pts[0]).cross(pts[3] - pts[0])
                mid = sum(pts, V()) / 4
                out = mid - V((cx, cy, mid.z))
                if nrm.dot(out) < 0:
                    pts = [pts[0], pts[3], pts[2], pts[1]]
                mb.quad(*pts, mat, uvs=[(q[0][1], q[0][2]), (q[1][1], q[1][2]), (q[2][1], q[2][2]), (q[3][1], q[3][2])] if nrm.dot(out) >= 0 else None)

    rounded = lambda r: (lambda u, v: (min(u, 1 - u) > r or min(v, 1 - v) > r or (min(u, 1 - u) - r) ** 2 + (min(v, 1 - v) - r) ** 2 < r * r))
    shrink = lambda m, k: (lambda u, v: k < u < 1 - k and k < v < 1 - k and m(u, v))
    style = spec['lights']
    ef = zbelt(0.03)
    zfront = zb(0.0)
    cyf = y0 + 0.6
    cyr = y1 - 0.6
    for s in (-1, 1):
        cx = s * W * 0.16
        # ---- headlight cluster
        if style == 'round':
            zc = (ef + zfront) / 2 + 0.06
            circ = lambda u, v: (u - 0.5) ** 2 + (v - 0.5) ** 2 < 0.22
            for k, (pa, pb) in enumerate(((0.32, 0.52), (0.55, 0.74))):
                patch(cx, cyf, False, s, (pa, pb), lambda u: (zc - 0.09, zc + 0.09), lambda u, v: True, 0.004, 'chrome', 8, 6)
                patch(cx, cyf, False, s, (pa + 0.02, pb - 0.02), lambda u: (zc - 0.075, zc + 0.075), circ, 0.008, 'light', 8, 6)
        else:
            tall = 0.15 if style == 'square' else 0.085
            zt = ef - 0.035
            zs = lambda u, zt=zt, tall=tall: (zt - tall + 0.035 * u, zt + 0.012 * u)
            patch(cx, cyf, False, s, (0.22, 1.05), zs, rounded(0.25), 0.004, 'blackgloss', 18, 7)
            patch(cx, cyf, False, s, (0.27, 1.0), zs, shrink(rounded(0.25), 0.1), 0.007, 'reflector', 18, 7)
            # projector lamps and a daytime light strip along the top edge
            for pc in (0.45, 0.68):
                patch(cx, cyf, False, s, (pc - 0.07, pc + 0.07), lambda u, zs=zs: (lambda a: ((a[0] + a[1]) / 2 - 0.028, (a[0] + a[1]) / 2 + 0.028))(zs(0.5)),
                      lambda u, v: (u - 0.5) ** 2 + (v - 0.5) ** 2 < 0.2, 0.011, 'light', 6, 6)
            patch(cx, cyf, False, s, (0.3, 0.98), lambda u, zs=zs: (zs(u)[1] - 0.022, zs(u)[1] - 0.008), lambda u, v: True, 0.011, 'light', 16, 1)
        # ---- tail light cluster
        zr = zbelt(0.97)
        tz = (0.32 if style == 'square' else 0.12)
        zsr = lambda u, zr=zr, tz=tz: (zr - tz - 0.06 + 0.02 * u, zr - 0.04 + 0.01 * u)
        rp = (0.3, 1.15) if style != 'square' else (0.75, 1.2)
        patch(cx, cyr, True, s, rp, zsr, rounded(0.2), 0.004, 'blackgloss', 16, 7)
        patch(cx, cyr, True, s, (rp[0] + 0.03, rp[1] - 0.03), zsr, shrink(rounded(0.2), 0.08), 0.007, 'lensred', 16, 7)
        patch(cx, cyr, True, s, (rp[0] + 0.1, rp[1] - 0.12), lambda u, zsr=zsr: (lambda a: (a[0] + (a[1] - a[0]) * 0.35, a[0] + (a[1] - a[0]) * 0.7))(zsr(u)), lambda u, v: True, 0.01, 'lightr', 12, 2)
        # reverse lamp at the inner end
        patch(cx, cyr, True, s, (rp[0] + 0.02, rp[0] + 0.12), lambda u, zsr=zsr: (lambda a: (a[0] + 0.01, a[0] + (a[1] - a[0]) * 0.33))(zsr(u)), lambda u, v: True, 0.011, 'lightrev', 3, 2)
        # ---- door mirror: on a stalk from the door at the foot of the A pillar
        tm = ta + spec['ws'] * 0.5
        ym = y0 + tm * L
        zm = zbelt(tm) + 0.06
        hit, n, _, _ = bvh.ray_cast(V((s * 3, ym, zm)), V((-s, 0, 0)), 4)
        if hit is not None:
            base = hit
            tip = base + V((s * 0.11, 0.06, 0.07))
            mb.tube([base - V((s * 0.01, 0, 0)), base + V((s * 0.05, 0.03, 0.03)), tip], 0.022, 'blackgloss', n=6)
            # housing: a squashed, rounded shell, glass on the rear face
            c = tip + V((s * 0.09, 0.02, 0.02))
            rx, ry, rz = 0.115, 0.055, 0.075
            ring = lambda yy, k: [c + V((math.cos(a) * rx * k, yy, math.sin(a) * rz * k)) for a in [2 * math.pi * q / 14 for q in range(14)]]
            rings = [ring(-ry, 0.5), ring(-ry * 0.6, 0.92), ring(0, 1.0), ring(ry * 0.8, 0.97)]
            for r0, r1 in zip(rings, rings[1:]):
                for q in range(14):
                    w = (q + 1) % 14
                    pts = [r0[q], r0[w], r1[w], r1[q]]
                    nrm = (pts[1] - pts[0]).cross(pts[3] - pts[0])
                    if nrm.dot(sum(pts, V()) / 4 - c) < 0:
                        pts = pts[::-1]
                    mb.quad(*pts, 'paint', smooth=True)
            front = rings[0]
            ctr = c + V((0, -ry * 1.05, 0))
            for q in range(14):
                w = (q + 1) % 14
                mb.poly([front[w], front[q], ctr], 'paint', smooth=True)
            back = rings[-1]
            for q in range(14):
                w = (q + 1) % 14
                mb.poly([back[q], back[w], c + V((0, ry * 0.8, 0))], 'chrome')
    # ---- grille and lower intake, between the headlights
    gs = spec['grille']
    if gs != 'splitter':
        gh = {'wide': (0.06, 0.2), 'tall': (0.03, 0.34), 'small': (0.08, 0.16)}[gs]
        gwid = {'wide': 0.55, 'tall': 0.62, 'small': 0.38}[gs]
        zg1 = ef - gh[0] - (0.05 if gs != 'tall' else 0.0)
        zg0 = max(zfront + 0.1, zg1 - gh[1])
        for s in (-1, 1):
            patch(0, cyf, False, s, (0.0, gwid), lambda u: (zg0, zg1), lambda u, v: u < 0.97 or 0.1 < v < 0.9, 0.006, 'blackgloss', 10, 4)
            # horizontal slats
            for k in range(3 if gs != 'tall' else 5):
                zz = zg0 + (zg1 - zg0) * (k + 0.5) / (3 if gs != 'tall' else 5)
                patch(0, cyf, False, s, (0.0, gwid * 0.95), lambda u, zz=zz: (zz - 0.008, zz + 0.008), lambda u, v: True, 0.012, 'chrome' if gs != 'small' else 'plastic', 10, 1)
    # lower intake (all cars) and the splitter car's big mouth
    zi1 = zfront + (0.16 if gs == 'splitter' else 0.12)
    for s in (-1, 1):
        patch(0, cyf, False, s, (0.0, 0.62 if gs == 'splitter' else 0.5), lambda u: (zfront + 0.03, zi1), rounded(0.2), 0.005, 'plastic', 10, 3)
    if gs == 'splitter':
        mb.box((0, y0 + 0.08, zb(0.02) + 0.03), (W * 0.9, 0.3, 0.025), 'blackgloss')


def seams(mb, body, spec, f):
    """panel gaps traced onto the body: rays find the surface, a 4 mm dark tube follows it"""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(body, dg)
    L, W = spec['L'], spec['W']
    y0 = -spec['fo'] - spec['wb'] / 2
    ta, tb = spec['gh']
    Y = lambda t: y0 + t * L

    def side_line(t, z0, z1, side, mat='seam', r=0.0045, steps=14):
        pts = []
        for k in range(steps + 1):
            z = z0 + (z1 - z0) * k / steps
            hit, nrm, _, _ = bvh.ray_cast(V((side * 3, Y(t), z)), V((-side, 0, 0)), 4)
            if hit is not None:
                pts.append(hit + nrm * 0.002)
        if len(pts) > 2:
            mb.tube(pts, r, mat, n=4, caps=False, smooth=False)

    def long_line(t0, t1, z, side, mat='seam', r=0.0045, steps=24):
        pts = []
        for k in range(steps + 1):
            t = t0 + (t1 - t0) * k / steps
            hit, nrm, _, _ = bvh.ray_cast(V((side * 3, Y(t), z)), V((-side, 0, 0)), 4)
            if hit is not None:
                pts.append(hit + nrm * 0.002)
        if len(pts) > 2:
            mb.tube(pts, r, mat, n=4, caps=False, smooth=False)

    def top_line(t, x0, x1, mat='seam', steps=20):
        pts = []
        for k in range(steps + 1):
            x = x0 + (x1 - x0) * k / steps
            hit, nrm, _, _ = bvh.ray_cast(V((x, Y(t), 4)), V((0, 0, -1)), 6)
            if hit is not None:
                pts.append(hit + nrm * 0.002)
        if len(pts) > 2:
            mb.tube(pts, 0.0045, mat, n=4, caps=False, smooth=False)

    def top_long(t0, t1, x, steps=16):
        pts = []
        for k in range(steps + 1):
            t = t0 + (t1 - t0) * k / steps
            hit, nrm, _, _ = bvh.ray_cast(V((x, Y(t), 4)), V((0, 0, -1)), 6)
            if hit is not None and hit.z > f['zbelt'](t) - 0.12:
                pts.append(hit + nrm * 0.002)
        if len(pts) > 2:
            mb.tube(pts, 0.0045, 'seam', n=4, caps=False, smooth=False)

    hw = lambda t: f['half'](t) * W / 2
    for side in (-1, 1):
        zlo = lambda t: f['zb'](t) + 0.1
        doors = [ta + 0.015]
        if spec.get('bpillar'):
            doors.append(ta + (tb - ta) * spec['bpillar'])
            if (tb - ta) * L > 2.4 and not spec.get('bed') and not spec.get('spoiler'):
                doors.append(tb - max(spec['rw'], 0.02) - 0.03)
        else:
            doors.append(ta + (tb - ta) * 0.55)
        for t in doors:
            side_line(t, zlo(t), f['zbelt'](t) - 0.015, side)
        # door bottoms along the sill
        long_line(doors[0], doors[-1], f['zb'](0.5) + 0.12, side, steps=20)
        # chrome along the waistline under the glass
        long_line(ta + 0.03, tb - 0.03, f['zbelt'](0.5) + 0.004, side, mat='chrome', r=0.007, steps=28)
        # bumper joins: front and rear
        side_line(0.075, f['zb'](0.075) + 0.05, f['zbelt'](0.075) - 0.06, side, steps=8)
        side_line(0.93, f['zb'](0.93) + 0.05, f['zbelt'](0.93) - 0.06, side, steps=8)
        # hood edges
        top_long(0.05, ta - 0.01, side * hw(0.2) * 0.78)
    top_line(ta - 0.012, -hw(ta) * 0.8, hw(ta) * 0.8)
    top_line(0.05, -hw(0.05) * 0.75, hw(0.05) * 0.75)
    if not spec.get('bed') and spec['gh'][1] < 0.95:
        top_line(tb + 0.012, -hw(tb) * 0.8, hw(tb) * 0.8)
        top_line(0.965, -hw(0.965) * 0.75, hw(0.965) * 0.75)


def split_material(o, matname, newname):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    idx = o.data.materials.find(matname)
    if idx < 0 or not any(pp.material_index == idx for pp in o.data.polygons):
        print('NOGLASS', o.name, [ (m.name if m else None) for m in o.data.materials], sorted({pp.material_index for pp in o.data.polygons}))
        return None
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    o.active_material_index = idx
    bpy.ops.object.material_slot_select()
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    g = [x for x in bpy.context.selected_objects if x is not o][0]
    g.name = newname
    return g


ALL = ['sedan', 'coupe', 'suv', 'pickup', 'compact', 'sports', 'van', 'taxi', 'police', 'muscle', 'hatch', 'wagon', 'drift', 'limo', 'jeep', 'rally', 'gt', 'classic', 'ta']

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = [a for a in argv if not a.startswith('--')] or ALL
    lib.reset()
    objs = []
    for i, n in enumerate(names):
        base, extra = VARIANTS.get(n, (n, {}))
        b, g = build_car(n, base, extra)
        w = build_wheel(f'{n}_wheel', CARS[base], style={'sports': 2, 'coupe': 1, 'police': 0}.get(n, i % 3))
        objs += [b] + ([g] if g else []) + [w]
    for o in objs:
        me = o.data
        print('STATS', o.name, sum(len(p.vertices) - 2 for p in me.polygons), 'tris')
    if '--preview' in argv:
        # line them up and render
        for i, n in enumerate(names):
            for o in objs:
                if o.name == n or o.name == n + '_glass':
                    o.location.x = (i - len(names) / 2) * 2.6
            spec = CARS[VARIANTS.get(n, (n, {}))[0]]
            meta = json.loads(bpy.data.objects[n]['car_json'])
            wsrc = bpy.data.objects[f'{n}_wheel']
            for k, (wx, wy) in enumerate(meta['wheels']):
                wo = wsrc.copy()
                bpy.context.scene.collection.objects.link(wo)
                wo.location = ((i - len(names) / 2) * 2.6 + wx, wy, spec['wr'])
                if wx < 0:
                    wo.rotation_euler = (0, 0, math.pi)
            wsrc.location.z = -10
        for o in bpy.data.objects:
            if o.name.endswith('_glass'):
                for m in o.data.materials:
                    if not m:
                        continue
                    b = m.node_tree.nodes['Principled BSDF']
                    b.inputs['Transmission Weight'].default_value = 0.85
        if any(o.get('car_json') for o in objs):
            for m in bpy.data.materials:
                if m.name == 'car.paint':
                    m.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 1.0
        for i, n in enumerate(names):
            cx = (i - len(names) / 2) * 2.6
            for o in bpy.data.objects:
                o.hide_render = not (o.name.startswith('Preview') or abs(o.location.x - cx) < 1.3 and o.location.z > -5)
            lib.preview(os.path.join(lib.SRC, 'renders', f'carf_{n}.png'), lib.V((cx, 0, 0.7)), 7.2, yaw=0.62, pitch=0.13, lens=42, res=(800, 520), samples=48, engine='BLENDER_EEVEE')
            lib.preview(os.path.join(lib.SRC, 'renders', f'carr_{n}.png'), lib.V((cx, 0, 0.7)), 7.2, yaw=math.pi - 0.62, pitch=0.13, lens=42, res=(800, 520), samples=48, engine='BLENDER_EEVEE')
        if len(names) == 1:
            lib.preview(os.path.join(lib.SRC, 'renders', f'car_{names[0]}.png'), lib.V((-1.3 * 0, 0, 0.7)), 6.5, yaw=0.7, pitch=0.12, lens=45, res=(1280, 800), samples=96)
