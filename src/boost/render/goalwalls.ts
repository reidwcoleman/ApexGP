/**
 * What stands round the goals inside the castle's and the jungle's arenas, as the LED armour does in Neo
 * Tokyo: a curved wall just outside the glass either side of each goal, stepping down round the corners.
 *   sakura  gold-leaf folding screens under a tiled eave: the team's waves rolling in along their foot, blossom
 *           over them, a crest by the goal, paper lanterns hung from the eave
 *   jungle  the temple's own wall: carved stone in courses, a band of glyphs with the team's light running
 *           through it toward the goal, a sun-faced mask by the goal, moss, creepers hanging down it
 *   miami   a sea wall of old painted boards: the team's sun coming up behind the goal, palms, a marlin leaping out of
 *           the swell, the paint worn to the wood, a string of lamps along the top
 * Open over the crossbar, so the scoreboard behind each goal stays in sight. One-way like the rest of the
 * walls. Drawn, not modelled: a strip of quads and one shader each, so it costs a small computer next to nothing.
 */
import * as THREE from 'three';

export type WallKind = 'sakura' | 'jungle' | 'miami';
type U = Record<string, THREE.IUniform>;

/** where each step of the wall ends (cm along it from the goal's middle) and how high it stands */
const STEPS: Record<WallKind, [number, number][]> = {
  sakura: [[2070, 1290], [3220, 1080], [4370, 900], [5290, 720], [6210, 560]],
  jungle: [[1960, 1300], [2700, 1130], [3440, 980], [4180, 830], [4920, 690], [5660, 560], [6400, 450]],
  miami: [[2150, 1270], [3100, 1100], [4050, 930], [4950, 770], [5750, 630], [6450, 510]],
};
/** the eaves' upturned ends, cm */
const LIFT = 46;

const HEAD = /* glsl */ `
  uniform float uTime, uEx, uDay, uFrost, uToGoal; varying vec3 uTeam; uniform sampler2D uNoise, uRoad;
  varying vec2 vB; varying vec2 vTop; varying vec3 vN; varying vec3 vV;
  float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
  float vn(vec2 p){ return texture2D(uNoise, p / 32.0).r; }
  #define ON(d) (1.0 - smoothstep(-fw, fw, d))
  float petal(vec2 q, float r){ float c = abs(cos(atan(q.x, q.y) * 2.5)); return length(q) - r * (0.5 + 0.5 * sqrt(c) - 0.16 * smoothstep(0.985, 1.0, c)); }
`;

const BODY: Record<WallKind, string> = {
  sakura: /* glsl */ `
    float night = 1.0 - uDay;
    vec3 L = mix(vec3(0.5, 0.45, 0.5), vec3(1.25, 1.2, 1.12), uDay);
    // the screens' leaves, folded in and out
    float pu = a / 230.0, id = floor(pu), ex = (0.5 - abs(fract(pu) - 0.5)) * 230.0;
    float fold = mix(0.8, 1.06, mod(id, 2.0)) * mix(0.82, 1.0, smoothstep(0.0, 60.0, ex));
    // gold leaf, laid in squares
    vec2 sq = vec2(vB.x, z) / 78.0;
    vec2 sf = 0.5 - abs(fract(sq) - 0.5);
    float n = vn(vec2(vB.x, z) / 38.0);
    vec3 c = vec3(0.8, 0.47, 0.095) * (0.72 + 0.3 * h2(floor(sq)) + 0.4 * (n - 0.5)) * (1.0 - 0.22 * ON(min(sf.x, sf.y) * 78.0 - 1.5));
    // mist, in bars with round ends, paler gold
    float bar = vn(vec2(vB.x / 210.0 + 3.0, floor(z / 88.0) * 7.3));
    c = mix(c, vec3(0.92, 0.7, 0.32), smoothstep(0.56, 0.6, bar) * ON(abs(fract(z / 88.0) - 0.5) * 88.0 - 27.0) * 0.6);
    // blossom on a dark bough
    float by = vTop.x - 250.0 - 70.0 * sin(a * 0.0031 + 0.8) - 34.0 * sin(a * 0.0093);
    float bough = ON(abs(z - by) - 11.0 - 6.0 * n);
    float tw = ON(abs(z - by - 90.0 * sin(a * 0.017)) - 5.0) * step(0.0, sin(a * 0.017) * (z - by));
    c = mix(c, vec3(0.05, 0.022, 0.02), max(bough, tw));
    vec2 fc = floor(vec2(vB.x, z) / 118.0);
    vec3 rn = vec3(h2(fc), h2(fc + 7.7), h2(fc + 19.3));
    vec2 fq = (fract(vec2(vB.x, z) / 118.0) - 0.5 - (rn.xy - 0.5) * 0.36) * 118.0;
    float ca = cos(rn.x * 9.0), sa = sin(rn.x * 9.0);
    fq = vec2(ca * fq.x - sa * fq.y, sa * fq.x + ca * fq.y);
    float fr = 32.0 + 16.0 * rn.z, here = step(rn.z, 1.05 - abs(fc.y * 118.0 + 59.0 - by) / 210.0);
    vec3 pink = mix(vec3(0.86, 0.2, 0.36), vec3(0.95, 0.74, 0.78), smoothstep(4.0, fr * 0.8, length(fq)));
    float fl = ON(petal(fq, fr)) * here;
    c = mix(c, c * 0.45, ON(petal(fq + vec2(-4.0, 6.0), fr)) * here * 0.7);
    c = mix(c, pink, fl);
    // the waves: scales in rows, rolling at the goal, foam along the top
    float wx = vB.x - uToGoal * sign(vB.x) * uTime * 26.0;
    float swell = 345.0 + (vTop.x - 345.0) * (0.36 + 0.07 * sin(a * 0.0024 + uTime * 0.5) + 0.03 * sin(a * 0.0071 + uTime * 0.8)) + 24.0 * abs(sin(wx * 0.01848));
    vec2 q = vec2(wx / 170.0, (z - 345.0) / 85.0);
    float j = floor(q.y);
    vec2 f = vec2(fract(q.x + 0.5 * mod(j, 2.0)) - 0.5, fract(q.y) * 0.5);
    float d1 = length(vec2(f.x, 0.5 - f.y));
    if (d1 > 0.5) d1 = length(vec2(0.5 - abs(f.x), 1.0 - f.y));
    float ring = mix(1.0 - smoothstep(-fw / 170.0, fw / 170.0, abs(fract(d1 * 6.0) - 0.5) / 6.0 - 0.036), 0.42, smoothstep(6.0, 22.0, fw));
    vec3 deep = uTeam * uTeam * 0.35 + uTeam * 0.08;
    vec3 w = mix(deep + uTeam * 0.42 * (1.0 - d1), mix(uTeam, vec3(1.0), 0.72), ring * 0.8);
    float inW = ON(z - swell);
    c = mix(c, w, inW);
    c = mix(c, vec3(0.96), ON(abs(z - swell) - 9.0));
    vec2 sp = floor(vec2(wx, z) / 40.0);
    c = mix(c, vec3(0.96), ON(length((fract(vec2(wx, z) / 40.0) - 0.5) * 40.0) - 7.0 * h2(sp)) * step(0.55, h2(sp + 3.0)) * step(swell, z) * step(z, swell + 95.0));
    // the crest by the goal: a gold blossom on black lacquer
    vec2 m = vec2(a - 1500.0, z - 870.0);
    float mr = length(m);
    c = mix(c, vec3(0.012, 0.01, 0.012), ON(mr - 232.0));
    vec3 leafG = vec3(1.0, 0.66, 0.2);
    c = mix(c, leafG, ON(abs(mr - 212.0) - 8.0));
    c = mix(c, mix(leafG, uTeam, 0.0), ON(petal(m, 180.0)));
    c = mix(c, vec3(0.03, 0.02, 0.02), max(ON(abs(petal(m, 180.0) + 26.0) - 4.0), ON(mr - 34.0)));
    c = mix(c, uTeam * 1.6, ON(mr - 24.0));
    c *= L * fold;
    // (at night the waves are lit through, like paper)
    c += (w * (0.25 + uTeam) * inW * 0.7 + vec3(0.5, 0.2, 0.05) * 0.22) * night * fold;
    // lacquer frames, a thread of gold in them
    float fr_ = min(ex, min(z - 345.0, 1e4));
    c = mix(vec3(0.02, 0.008, 0.008) * (0.6 + L), c, smoothstep(9.0 - fw, 9.0 + fw, fr_));
    c = mix(c, vec3(0.95, 0.6, 0.16) * L, ON(abs(fr_ - 13.0) - 2.2) * (1.0 - smoothstep(4.0, 14.0, fw)));
    // the lanterns under the eave, one to a fold
    vec2 l = vec2(230.0 * 0.5 - abs(mod(a, 460.0) - 230.0) + 115.0 - 230.0, z - (vTop.x - 222.0));
    l.x = abs(mod(a + 230.0, 460.0) - 230.0);
    float lr = length(l / vec2(44.0, 58.0));
    float lamp = ON((lr - 1.0) * 44.0);
    float ribs = 0.72 + 0.28 * abs(sin(l.y * 0.2));
    c = mix(c, vec3(0.02), max(ON(max(l.x - 20.0, abs(abs(l.y) - 60.0) - 8.0)), ON(max(l.x - 2.5, abs(l.y - 92.0) - 34.0))));
    c = mix(c, mix(uTeam, vec3(1.0, 0.8, 0.5), 0.5 * (1.0 - lr * lr)) * ribs * mix(3.0, 1.35, uDay) * (0.95 + 0.05 * sin(uTime * 2.0 + id)), lamp);
    c += uTeam * 0.35 * night * exp(-max(lr - 1.0, 0.0) * 1.9);
    // the eave: round tiles in rows, their ends in a line, a white ridge
    float ev = up + 4.0;
    if (ev < 128.0) {
      float tx = abs(fract(a / 46.0) - 0.5) * 2.0;
      vec3 tile = vec3(0.1, 0.13, 0.16) * (0.45 + 1.1 * sqrt(max(0.0, 1.0 - tx * tx)));
      tile *= 0.85 + 0.25 * step(0.5, fract(ev / 34.0));
      float cap = length(vec2((fract(a / 46.0) - 0.5) * 46.0, ev - 100.0));
      tile = mix(tile, vec3(0.03), step(82.0, ev));
      tile = mix(tile, vec3(0.2, 0.25, 0.3), ON(cap - 19.0));
      tile = mix(tile, vec3(0.9, 0.56, 0.15), ON(cap - 8.0));
      tile = mix(tile, vec3(0.72, 0.7, 0.66), ON(ev - 16.0));
      tile = mix(tile, vec3(0.75, 0.79, 0.86), step(0.5, uFrost) * ON(ev - 60.0 - 34.0 * n));
      c = mix(c, tile * L, ON(ev - 122.0));
      c += uTeam * mix(2.2, 1.1, uDay) * ON(abs(ev - 122.0) - 4.0);
    } else c *= mix(0.5, 1.0, smoothstep(128.0, 230.0, ev));
    float st = step(0.5, fract(uTime * 5.0 - a / 2600.0));
    c = mix(c, uTeam * (0.2 + 1.7 * st), smoothstep(0.35, 0.7, uEx) * (0.35 + 0.5 * inW));`,
  jungle: /* glsl */ `
    float night = 1.0 - uDay;
    vec3 L = mix(vec3(0.3, 0.38, 0.42), vec3(1.3, 1.24, 1.08), uDay);
    vec2 B = vec2(vB.x, z);
    float n1 = vn(B / 170.0), n2 = vn(B / 34.0 + 9.0), n3 = vn(B / 9.0);
    // courses of blocks
    float row = floor((z - 345.0) / 122.0), v = fract((z - 345.0) / 122.0) * 122.0;
    float bu = a / 262.0 + 0.5 * mod(row, 2.0) + 0.16 * h1(row + 3.0), id = floor(bu);
    float e = min(min(v, 122.0 - v), (0.5 - abs(fract(bu) - 0.5)) * 262.0) + (n2 - 0.5) * 7.0;
    vec3 c = mix(vec3(0.17, 0.165, 0.13), vec3(0.4, 0.375, 0.28), h2(vec2(id, row)) * 0.75 + 0.25 * n1) * (0.62 + 0.5 * n2 + 0.3 * n3);
    c *= mix(0.22, 1.0, smoothstep(1.0, 9.0 + fw, e)) * (1.0 + 0.22 * ON(abs(122.0 - v - 13.0) - 4.0));
    // the light in the carvings, running at the goal
    float run_ = 0.5 + 0.5 * sin(a * 0.0034 + uToGoal * uTime * 1.7);
    vec3 glow = uTeam * (0.3 + 1.0 * run_ * run_) * mix(2.0, 0.95, uDay);
    float st = step(0.5, fract(uTime * 5.0 - a / 2600.0));
    glow = mix(glow, uTeam * (0.3 + 3.2 * st), smoothstep(0.35, 0.7, uEx));
    float lit_ = 0.0;
    // the frieze: glyphs, each the same left and right, framed
    float gz = up - 122.0;
    if (gz > 0.0 && gz < 244.0) {
      vec2 g = vec2(fract(a / 244.0), gz / 244.0), k = vec2(floor(a / 244.0), floor(vTop.x / 10.0));
      vec2 b = abs(g - 0.5);
      float fr = max(b.x, b.y) * 244.0;
      vec2 cell = vec2(min(floor(b.x * 2.0 * 122.0 / 26.0), 3.0), floor((g.y - 0.5) * 244.0 / 26.0 + 0.5));
      // (four signs by turns: a square spiral, a stepped diamond, a sun, a stair)
      float which = mod(k.x, 4.0), cy = abs(cell.y), cm = max(cell.x, cy);
      float on = which < 0.5 ? step(0.5, mod(cm, 2.0)) : which < 1.5 ? step(abs(cell.x + cy - 3.0), 0.5) + step(cell.x + cy, 0.5) : which < 2.5 ? step(cm, 1.5) * step(0.5, cm) + step(2.5, cm) * step(0.5, mod(cell.x + cy, 2.0)) : step(cell.y + 3.0, 6.0 - cell.x * 2.0) * step(-2.5, cell.y);
      on = min(on, 1.0) * step(max(b.x * 244.0, b.y * 244.0), 91.0);
      vec2 cf = abs(fract(vec2(b.x * 244.0 / 26.0, (g.y - 0.5) * 244.0 / 26.0 + 0.5)) - 0.5);
      float gr = on * smoothstep(0.5, 0.36, max(cf.x, cf.y));
      gr = mix(gr, on * 0.6, smoothstep(5.0, 16.0, fw));
      c = mix(c, vec3(0.36, 0.33, 0.24) * (0.6 + 0.6 * n2), 0.75);
      c *= mix(1.0, 0.3, ON(abs(fr - 107.0) - 6.0));
      c = mix(c, c * 0.1 + uTeam * 0.42, gr);
      lit_ = gr;
    }
    // a stepped fret under the lip, inlaid with jade and gold
    float fz = up - 26.0;
    if (fz > 0.0 && fz < 84.0) {
      float t3 = abs(fract(a / 168.0) - 0.5) * 2.0;
      float on = step(floor(t3 * 5.0) / 5.0, fz / 84.0);
      c = mix(mix(vec3(0.012, 0.2, 0.14), vec3(0.62, 0.36, 0.05), on), vec3(0.24, 0.22, 0.12), smoothstep(20.0, 60.0, fw)) * (0.6 + 0.6 * n2);
    }
    c *= 1.0 - 0.6 * ON(abs(fz - 88.0) - 6.0);
    // the mask by the goal: a face in a sun of stone rays
    vec2 m = vec2(a - 1450.0, z - 800.0);
    float mr = length(m), an = atan(m.y, m.x) / 6.2831853;
    float ray = 236.0 + 46.0 * step(0.5, fract(an * 14.0));
    if (mr < 300.0) {
      float disc = ON(mr - ray);
      vec3 s = vec3(0.42, 0.39, 0.29) * (0.6 + 0.55 * n2);
      s = mix(s, vec3(0.6, 0.35, 0.05), ON(abs(mr - 205.0) - 13.0));
      s = mix(s, vec3(0.014, 0.23, 0.16), ON(abs(mr - 176.0) - 9.0));
      vec2 q = vec2(abs(m.x), m.y);
      float eye = ON(max(abs(q.x - 66.0) - 34.0, abs(q.y - 34.0) - 17.0));
      float mouth = ON(max(q.x - 74.0, abs(q.y + 84.0) - 24.0));
      float teeth = mouth * step(0.42, abs(fract(q.x / 30.0) - 0.5) * 2.0) * step(abs(q.y + 84.0), 17.0);
      s *= 1.0 - 0.55 * max(ON(max(abs(q.x - 66.0) - 46.0, abs(q.y - 34.0) - 29.0)), ON(max(q.x - 86.0, abs(q.y + 84.0) - 35.0)));
      s = mix(s, vec3(0.5, 0.46, 0.34) * (0.7 + 0.5 * n2), ON(max(q.x - 21.0 + 0.16 * (q.y + 10.0), abs(q.y + 4.0) - 48.0)));
      s = mix(s, vec3(0.03), max(eye, mouth));
      s = mix(s, vec3(0.7, 0.66, 0.5), teeth);
      c = mix(c * mix(0.4, 1.0, smoothstep(0.0, 34.0, mr - ray)), s, disc);
      lit_ = mix(lit_, max(eye, 0.55 * ON(abs(mr - 190.0) - 3.0)), disc);
    }
    // the lip along its top
    c = mix(c, vec3(0.44, 0.41, 0.3) * (0.65 + 0.5 * n2), ON(up - 26.0));
    // moss: from the foot, off the ledge, wherever it's damp
    float wet_ = n1 * 0.75 + n2 * 0.35 + 0.4 * smoothstep(640.0, 345.0, z) + 0.34 * smoothstep(80.0, 0.0, up);
    vec3 moss = mix(vec3(0.02, 0.06, 0.01), vec3(0.085, 0.17, 0.025), n3 * 0.6 + n2 * 0.4);
    float ms = smoothstep(0.9, 1.04, wet_);
    c = mix(c, moss, ms * 0.85);
    lit_ *= 1.0 - 0.75 * ms;
    // creepers down it, in clumps, leaf by leaf
    float vine = 0.0, vs = 0.0;
    for (int i = 0; i < 2; i++) {
      float w = i == 0 ? 46.0 : 61.0, x = vB.x / w + float(i) * 0.37, vi = floor(x), h = h1(vi * 0.731 + float(i) * 5.0);
      float ln = (70.0 + 430.0 * h * h) * smoothstep(0.5, 0.68, vn(vec2(vB.x / 420.0 + float(i) * 11.0, 4.0)));
      float sway = sin(uTime * 0.9 + vi + up * 0.01) * up * 0.012;
      float dx = abs((fract(x) - 0.5) * w + sway), lf = abs(fract(up / 27.0 + h * 3.0) - 0.5) * 2.0;
      float k = ON(dx - (4.0 + 17.0 * lf * smoothstep(ln, ln * 0.55, up))) * step(up, ln);
      vs = mix(vs, 0.35 + 0.75 * lf * (0.6 + 0.8 * h1(floor(up / 27.0 + h * 3.0) + vi)), k);
      vine = max(vine, k);
    }
    c = mix(c, mix(vec3(0.012, 0.05, 0.008), vec3(0.09, 0.22, 0.03), vs), vine);
    lit_ *= 1.0 - vine;
    c *= L;
    c += glow * lit_ + uTeam * 0.16 * night * run_ * step(0.0, gz) * step(gz, 244.0);
    // a thread of the team's light along its lip and its foot
    c += uTeam * mix(3.0, 1.5, uDay) * (ON(abs(up - 5.0) - 4.0) + 0.5 * ON(abs(z - 352.0) - 5.0));`,
  miami: /* glsl */ `
    float night = 1.0 - uDay, x = vB.x, h = z - 345.0, T = vTop.x - 345.0;
    vec3 L = mix(vec3(0.46, 0.48, 0.62), vec3(1.2, 1.14, 1.02), uDay);
    vec3 cream = vec3(0.84, 0.75, 0.55), sea = vec3(0.01, 0.17, 0.2), dark = uTeam * uTeam * 0.12 + vec3(0.004, 0.02, 0.035);
    float n1 = vn(vec2(x, z) / 85.0), n2 = vn(vec2(x / 5.0, z / 60.0));
    // the sun behind the goal, its rays, all in the team's colour
    float sr = length(vec2(a, h * 1.15)), an = atan(h * 1.15, a);
    float ray = ON((abs(fract(an * 9.55) - 0.5) - 0.25) * 0.1047 * sr);
    vec3 c = mix(cream, mix(uTeam, cream, 0.3), ray);
    c = mix(c, cream, ON(sr - 1720.0));
    c = mix(c, uTeam, ON(sr - 1650.0));
    c = mix(c, mix(uTeam, vec3(1.0, 0.85, 0.5), 0.45), ON(sr - 1380.0));
    // palms along it, bending a little in the wind
    // (a pair to each step of the wall, leaning apart)
    float mid = a < 3100.0 ? 2625.0 : a < 4050.0 ? 3575.0 : a < 4950.0 ? 4500.0 : a < 5750.0 ? 5350.0 : 6100.0;
    float side_ = step(mid, a), tall = T * (1.34 - 0.24 * side_);
    vec2 e = vec2((abs(a - mid) - 215.0) / (tall * 0.5) + 0.5, h / tall);
    e.x += 0.035 * sin(uTime * 0.8 + mid + side_) * e.y;
    float in_ = step(0.0, e.x) * step(e.x, 1.0) * step(e.y, 1.0) * step(2150.0, a);
    float pf = texture2D(uRoad, clamp(e, 0.0, 1.0)).g;
    c = mix(c, cream, smoothstep(0.3, 0.36, pf) * in_);
    c = mix(c, dark, smoothstep(0.47, 0.53, pf) * in_);
    // the swell: three lines of it, each darker and nearer, foam along their tops, running at the goal
    float ta = a + uTime * 55.0;
    for (int i = 0; i < 3; i++) {
      float f = float(i), w = ta * (0.0042 + 0.0011 * f) + f * 2.1, cr = abs(sin(w));
      float top_ = T * (0.4 - 0.125 * f) + (62.0 - 9.0 * f) * (1.0 - cr) * (1.0 - 0.3 * cr) + 16.0 * sin(a * 0.0017 + uTime * 0.5 + f) - 20.0;
      vec3 wc = mix(mix(uTeam, sea, 0.18 + 0.3 * f), dark, 0.28 * f);
      c = mix(c, wc, ON(h - top_));
      c = mix(c, vec3(0.92, 0.9, 0.82), max(ON(abs(h - top_ + 7.0) - 8.0), ON(abs(h - top_ + 40.0 + 8.0 * cr) - 3.0) * step(0.35, cr)));
      if (i == 0) {
        // a marlin out of the first of them, beside the goal
        vec2 q = vec2(a - 1570.0, h - 545.0 - 18.0 * sin(uTime * 0.9)), s = vec2(0.82, 0.572);
        q = vec2(-dot(q, s.yx), dot(q, vec2(-s.x, s.y))) / vec2(530.0, 1060.0) + 0.5;
        if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
          vec4 fish = texture2D(uRoad, q);
          c = mix(c, vec3(0.92, 0.9, 0.82), smoothstep(0.24, 0.3, fish.r));
          c = mix(c, mix(dark * 1.3 + uTeam * 0.1, vec3(0.8, 0.82, 0.78), smoothstep(0.46, 0.54, fish.b)), smoothstep(0.47, 0.53, fish.r));
        }
      }
    }
    // the boards themselves: joints, a different age of paint on each, bare grey wood where it's gone
    float bu = x / 27.0, id = floor(bu), bx = (0.5 - abs(fract(bu) - 0.5)) * 27.0, far_ = smoothstep(6.0, 20.0, fw);
    vec3 wood = mix(vec3(0.2, 0.155, 0.11), vec3(0.4, 0.34, 0.27), n2) * (0.8 + 0.4 * h1(id));
    float bare = smoothstep(0.62, 0.72, n1 * 0.5 + n2 * 0.34 + 0.16 * h1(id + 3.0) + 0.12 * smoothstep(120.0, 0.0, h)) * 0.35;
    c = mix(c * (0.95 + 0.07 * h1(id * 1.7)) * (0.97 + 0.06 * n2), wood, bare * 0.5);
    c *= mix(mix(0.55, 1.0, smoothstep(0.3, 1.2 + fw, bx)), 0.98, far_);
    // posts where it steps, a beam and a rope along the top
    c = mix(c, wood * 0.75, ON(up - 34.0));
    c = mix(c, vec3(0.62, 0.5, 0.32) * (0.6 + 0.5 * step(0.5, fract((a + up * 1.5) / 22.0))), ON(abs(up - 46.0) - 9.0));
    c *= mix(0.55, 1.0, smoothstep(52.0, 110.0, up));
    c *= L;
    c += uTeam * night * 0.16;
    // the lamps on it
    float hang = 74.0 + 26.0 * (1.0 - pow(abs(fract(a / 760.0) - 0.5) * 2.0, 2.0));
    vec2 l = vec2((fract(a / 152.0) - 0.5) * 152.0, up - hang - 14.0);
    c = mix(c, vec3(0.02), ON(abs(up - hang) - 2.0));
    float lr = length(l);
    vec3 lc = mix(uTeam, vec3(1.0, 0.8, 0.45), step(0.5, fract(a / 304.0)));
    c = mix(c, lc * mix(3.2, 1.35, uDay) + 0.15, ON(lr - 12.0));
    c += lc * (0.1 + 0.4 * night) * exp(-max(lr - 12.0, 0.0) * 0.045);
    float st = step(0.5, fract(uTime * 5.0 - a / 2600.0));
    c = mix(c, uTeam * (0.25 + 1.6 * st) + c * 0.2, smoothstep(0.35, 0.7, uEx) * 0.55);`,
};

/**
 * Both goals' walls, one draw. `per` walks the foot of the walls (see arena.ts perimeter: x, y and the way out),
 * `len` its length so far, `o` how far out they stand, `mouth` where the goal's own frame ends.
 */
export function goalWalls(kind: WallKind, blue: THREE.Color, orange: THREE.Color, per: number[][], len: number[], o: number, mouth: number, u: U, lean: boolean): THREE.Mesh {
  const n = per.length - 1, total = len[n];
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], top: number[] = [], idx: number[] = [], whose: number[] = [];
  for (const side of [-1, 1]) {
  let c0 = 0;
  for (let i = 0; i < n; i++) {
    const xa = per[i][0] + per[i][2] * o, xb = per[i + 1][0] + per[i + 1][2] * o;
    if (Math.sign(per[i][1]) === side && Math.abs(per[i][3]) > 0.99 && xa * xb <= 0 && xa !== xb) c0 = len[i] + ((len[i + 1] - len[i]) * xa) / (xa - xb);
  }
  const cols: number[][] = [];
  for (let i = 0; i < n; i++) {
    let s = len[i] - c0;
    if (s > total / 2) s -= total;
    if (s < -total / 2) s += total;
    cols.push([s, per[i][0] + per[i][2] * o, per[i][1] + per[i][3] * o, per[i][2], per[i][3]]);
  }
  cols.sort((a, b) => a[0] - b[0]);
  const at = (s: number): number[] => {
    let i = 1;
    while (i < cols.length - 1 && cols[i][0] < s) i++;
    const a = cols[i - 1], b = cols[i], t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0] || 1)));
    return a.map((v, k) => v + (b[k] - v) * t);
  };
  for (const sg of [-1, 1]) {
    let from = mouth;
    for (const [to, h] of STEPS[kind]) {
      const m = Math.max(2, Math.ceil((to - from) / (lean ? 190 : 120)));
      for (let i = 0; i <= m; i++) {
        const s = from + ((to - from) * i) / m, [, x, y, nx, ny] = at(sg * s);
        const T = h + (kind === 'sakura' ? LIFT * Math.abs((2 * i) / m - 1) ** 3.2 : 0);
        for (const z of [345, T]) {
          pos.push(x, y, z);
          nrm.push(-nx, -ny, 0);
          uv.push(sg * s, z);
          // (the eave's own line, and the step's height for what's laid out from it)
          top.push(h, T);
          whose.push(side > 0 ? 1 : 0);
        }
        if (i < m) {
          const b = pos.length / 3 - 2;
          idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        }
      }
      from = to;
    }
  }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 2));
  g.setAttribute('aWho', new THREE.Float32BufferAttribute(whose, 1));
  g.setIndex(idx);
  const tint = (c: THREE.Color) => (lean ? c.clone().multiply(new THREE.Color(0.85, 0.6, 0.85)) : c.clone());
  const mat = new THREE.ShaderMaterial({
    name: 'goalwall-' + kind,
    side: THREE.DoubleSide,
    defines: lean ? { BB_GRADE: '' } : {},
    uniforms: { ...u, uBlue: { value: tint(blue) }, uOrange: { value: tint(orange) }, uToGoal: { value: 1 } },
    vertexShader: `attribute vec2 aTop; attribute float aWho; uniform vec3 uBlue, uOrange; varying vec3 uTeam; varying vec2 vB; varying vec2 vTop; varying vec3 vN; varying vec3 vV;
      void main(){ uTeam = aWho < 0.5 ? uBlue : uOrange; vB = uv; vTop = aTop; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${HEAD}
      void main(){
        if (dot(vN, vV) < 0.0) discard;
        float a = abs(vB.x), z = vB.y, up = vTop.y - z;
        float fw = 0.75 * max(fwidth(vB.x), fwidth(z)) + 0.01;
        ${BODY[kind]}
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(g, mat);
}
