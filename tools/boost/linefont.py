"""The HUD's own lettering, drawn as single lines with rounded corners and given a thickness:
  python3 tools/boost/linefont.py   (needs fonttools, brotli, shapely)  ->  public/fonts/bb-*.woff2
  bb-thin / bb-line: narrow capitals and figures for messages and tables;  bb-wide: broad figures for the score, the
  clock and the boost; bb-board: the same, heavier, for the stadium's screens."""
import math
import os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, MultiPolygon, Point
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

OUT = os.path.join(os.path.dirname(__file__), '../../public/fonts')
H = 700


def bend(pts, r):
    """a line through pts, its corners rounded by r (a point given as (x, y, r) has its own)"""
    closed = pts[0][:2] == pts[-1][:2]
    P = pts[:-1] if closed else pts
    n, out = len(P), []
    for i, p in enumerate(P):
        if not closed and i in (0, n - 1):
            out.append(p[:2])
            continue
        a, b, c = P[i - 1][:2], p[:2], P[(i + 1) % n][:2]
        q = p[2] if len(p) > 2 else r
        u, v = (a[0] - b[0], a[1] - b[1]), (c[0] - b[0], c[1] - b[1])
        lu, lv = math.hypot(*u), math.hypot(*v)
        q = min(q, lu * 0.5, lv * 0.5)
        if q < 1:
            out.append(b)
            continue
        s, e = (b[0] + u[0] / lu * q, b[1] + u[1] / lu * q), (b[0] + v[0] / lv * q, b[1] + v[1] / lv * q)
        for k in range(7):
            t = k / 6
            # (between a circle's arc and the corner's own curve: squarer, like a bent tube)
            w = ((1 - t) ** 2, 2.5 * t * (1 - t), t * t)
            m = sum(w)
            out.append(tuple((w[0] * s[j] + w[1] * b[j] + w[2] * e[j]) / m for j in (0, 1)))
    return out + [out[0]] if closed else out


def letters(W, r, slash):
    """every sign as lines in a box W wide (or its own width) and H high"""
    m, h = H / 2, H
    box = lambda w: [(0, 0), (0, h), (w, h), (w, 0), (0, 0)]
    N, D = W * 0.94, W * 0.96
    g = {
        'A': (W, [[(0, 0), (W * 0.42, h, 30), (W * 0.58, h, 30), (W, 0)], [(W * 0.16, 200), (W * 0.84, 200)]]),
        'B': (N, [[(0, 0), (0, h), (N * 0.94, h), (N * 0.94, m), (0, m, 0)], [(N * 0.5, m), (N, m), (N, 0), (0, 0, 0), (0, 60)]]),
        'C': (N, [[(N, h - 130), (N, h), (0, h), (0, 0), (N, 0), (N, 130)]]),
        'D': (D, [[(0, 0, 0), (0, h, 0), (D, h, r * 1.5), (D, 0, r * 1.5), (0, 0, 0)]]),
        'E': (W * 0.84, [[(W * 0.84, h), (0, h, 0), (0, 0, 0), (W * 0.84, 0)], [(0, m), (W * 0.76, m)]]),
        'F': (W * 0.8, [[(W * 0.8, h), (0, h, 0), (0, 0)], [(0, m - 10), (W * 0.72, m - 10)]]),
        'G': (W, [[(W, h - 130), (W, h), (0, h), (0, 0), (W, 0), (W, m, 0), (W * 0.56, m)]]),
        'H': (W, [[(0, 0), (0, h)], [(W, 0), (W, h)], [(0, m), (W, m)]]),
        'I': (0, [[(0, 0), (0, h)]]),
        'J': (W * 0.78, [[(0, 130), (0, 0), (W * 0.78, 0), (W * 0.78, h)]]),
        'K': (W * 0.94, [[(0, 0), (0, h)], [(W * 0.9, h), (W * 0.3, m, 0), (W * 0.94, 0)], [(0, m), (W * 0.3, m)]]),
        'L': (W * 0.78, [[(0, h), (0, 0, 0), (W * 0.78, 0)]]),
        'M': (W * 1.16, [[(0, 0), (0, h, 20), (W * 0.58, 190, 20), (W * 1.16, h, 20), (W * 1.16, 0)]]),
        'N': (W, [[(0, 0), (0, h, 20), (W, 0, 20), (W, h)]]),
        'O': (W, [box(W)]),
        'P': (N, [[(0, 0), (0, h, 0), (N, h), (N, 300), (0, 300)]]),
        'Q': (W, [box(W), [(W * 0.6, 150), (W * 1.06, -50)]]),
        'R': (N, [[(0, 0), (0, h, 0), (N, h), (N, 310), (0, 310)], [(N * 0.5, 310), (N, 0)]]),
        'S': (N, [[(N, h - 120), (N, h), (0, h), (0, m), (N, m), (N, 0), (0, 0), (0, 120)]]),
        'T': (W, [[(0, h), (W, h)], [(W / 2, h), (W / 2, 0)]]),
        'U': (W, [[(0, h), (0, 0), (W, 0), (W, h)]]),
        'V': (W, [[(0, h), (W * 0.44, 0, 24), (W * 0.56, 0, 24), (W, h)]]),
        'W': (W * 1.4, [[(0, h), (W * 0.33, 0, 20), (W * 0.7, h * 0.72, 20), (W * 1.07, 0, 20), (W * 1.4, h)]]),
        'X': (W, [[(0, 0), (W, h)], [(0, h), (W, 0)]]),
        'Y': (W, [[(0, h), (W / 2, 300, 0), (W, h)], [(W / 2, 300), (W / 2, 0)]]),
        'Z': (W * 0.94, [[(0, h), (W * 0.94, h, 20), (0, 0, 20), (W * 0.94, 0)]]),
        '0': (W, [box(W)] + ([[(W * 0.1, 40), (W * 0.9, h - 40)]] if slash else [])),
        '1': (W * 0.34, [[(0, h - 110), (W * 0.34, h, 10), (W * 0.34, 0)]]),
        '2': (N, [[(0, h - 110, 0), (0, h), (N, h), (N, m), (0, m), (0, 0), (N, 0)]] if slash else [[(0, h), (N, h), (N, m), (0, m), (0, 0), (N, 0)]]),
        '3': (N, [[(0, h), (N, h), (N, 0), (0, 0)], [(N * 0.16, m), (N, m)]]),
        '4': (W, [[(W * 0.78, 0), (W * 0.78, h, 10), (0, 190, 10), (W, 190)]] if slash else [[(0, h), (0, 290), (W, 290)], [(W, h), (W, 0)]]),
        '5': (N, [[(N, h), (0, h, 0), (0, m + 30, 0), (N, m + 30), (N, 0), (0, 0)]]),
        '6': (N, [[(N * 0.92, h), (0, h), (0, 0), (N, 0), (N, m + 10), (0, m + 10)]]),
        '7': (W * 0.92, [[(0, h), (W * 0.92, h, 50), (W * 0.24, 0)]]),
        '8': (N, [box(N), [(0, m), (N, m)]]),
        '9': (N, [[(N * 0.08, 0), (N, 0), (N, h), (0, h), (0, m - 10), (N, m - 10)]]),
        '!': (0, [[(0, 210), (0, h)], [(0, 0), (0, 70)]]),
        '.': (0, [[(0, 0), (0, 70)]]), ',': (20, [[(20, 70), (20, 0), (0, -90)]]),
        ':': (0, [[(0, 130), (0, 215)], [(0, 445), (0, 530)]]),
        "'": (0, [[(0, h), (0, h - 170)]]), '"': (110, [[(0, h), (0, h - 170)], [(110, h), (110, h - 170)]]),
        '-': (W * 0.5, [[(0, m), (W * 0.5, m)]]), '–': (W * 0.7, [[(0, m), (W * 0.7, m)]]), '_': (W, [[(0, -40), (W, -40)]]),
        '+': (W * 0.84, [[(0, m), (W * 0.84, m)], [(W * 0.42, m - W * 0.42), (W * 0.42, m + W * 0.42)]]),
        '/': (W * 0.7, [[(0, -40), (W * 0.7, h + 40)]]), '(': (110, [[(110, h + 60), (0, h - 60), (0, 60), (110, -60)]]), ')': (110, [[(0, h + 60), (110, h - 60), (110, 60), (0, -60)]]),
        '[': (120, [[(120, h + 40), (0, h + 40, 0), (0, -40, 0), (120, -40)]]), ']': (120, [[(0, h + 40), (120, h + 40, 0), (120, -40, 0), (0, -40)]]),
        '?': (N, [[(0, h - 110), (0, h), (N, h), (N, m), (N * 0.48, m), (N * 0.48, 200)], [(N * 0.48, 0), (N * 0.48, 70)]]),
        '%': (W * 1.2, [[(W * 0.2, 0), (W, h)], [(0, 450), (0, h), (W * 0.42, h), (W * 0.42, 450), (0, 450)], [(W * 0.78, 0), (W * 0.78, 250), (W * 1.2, 250), (W * 1.2, 0), (W * 0.78, 0)]]),
        '&': (W, [[(W, 0), (W * 0.1, h * 0.72), (W * 0.1, h), (W * 0.7, h), (W * 0.7, h * 0.66), (0, h * 0.36), (0, 0), (W * 0.66, 0), (W, h * 0.4)]]),
    }
    return g


def make(file, name, W, r, t, gap, slash, fixed=False):
    from fontTools.ttLib import TTFont  # noqa
    L = letters(W, r, slash)
    pen0 = TTGlyphPen(None)
    glyphs, adv, cmap = {'.notdef': pen0.glyph(), 'space': TTGlyphPen(None).glyph()}, {'.notdef': (300, 0), 'space': (int(W * 0.62), 0)}, {32: 'space', 160: 'space'}
    for ch, (w, lines) in L.items():
        # (figures in a fixed set stand in cells of one width, so a clock doesn't shuffle; but for the 1, whose air
        # would push the whole clock off its middle)
        cell = W + gap + t if fixed and ch.isdigit() and ch != '1' else w + gap + t
        dx = (cell - w) / 2
        # the lines run down the middle of the stroke: pulled in so a letter stands exactly H high
        k = (H - t) / H
        parts = []
        for p in lines:
            q = bend([(x, *(y,), *c) for x, y, *c in p], r)
            q = [(x + dx, y * k + t / 2) for x, y in q]
            shut = p[0][:2] == p[-1][:2]
            s = LineString(q).buffer(t / 2, cap_style='flat', join_style='round' if shut else 'mitre', mitre_limit=2.2, quad_segs=6)
            if shut:
                s = s.union(Point(q[0]).buffer(t / 2, quad_segs=6))
            parts.append(s)
        shape = unary_union(parts).simplify(0.7)
        pen = TTGlyphPen(None)
        for poly in (shape.geoms if isinstance(shape, MultiPolygon) else [shape]):
            poly = orient(poly, -1)
            for ring in (poly.exterior, *poly.interiors):
                c = [(round(x), round(y)) for x, y in ring.coords][:-1]
                pen.moveTo(c[0])
                for q in c[1:]:
                    pen.lineTo(q)
                pen.closePath()
        n = f'u{ord(ch):04x}'
        glyphs[n] = pen.glyph()
        adv[n] = (round(cell), 0)
        cmap[ord(ch)] = n
        if ch.isalpha():
            cmap[ord(ch.lower())] = n
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    gl = fb.font['glyf']
    fb.setupHorizontalMetrics({n: (a, getattr(gl[n], 'xMin', 0) or 0) for n, (a, _) in adv.items()})
    fb.setupHorizontalHeader(ascent=850, descent=-150)
    fb.setupNameTable({'familyName': name, 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=850, sTypoDescender=-150, sTypoLineGap=0, usWinAscent=850, usWinDescent=150, sCapHeight=700, sxHeight=700)
    fb.setupPost()
    fb.font.flavor = 'woff2'
    fb.font.save(os.path.join(OUT, file))
    print(file, os.path.getsize(os.path.join(OUT, file)), 'bytes')


make('bb-thin.woff2', 'BB Thin', 440, 105, 42, 120, True)
make('bb-line.woff2', 'BB Line', 430, 105, 74, 110, True)
make('bb-wide.woff2', 'BB Wide', 790, 120, 74, 130, False, True)
make('bb-board.woff2', 'BB Board', 640, 130, 124, 110, False, True)
