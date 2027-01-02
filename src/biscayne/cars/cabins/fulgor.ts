import * as THREE from 'three/webgpu';
import { LIGHT, type CarState } from '../api';
import type { Cabin, Paint } from './types';
/** The cabin of the Fulgor V12 (tools/biscayne/blender/cars/cabins/fulgor.py): hexagons, a V of carbon that comes down from the glass and holds the upright screen, two pointed arms along the tunnel */
const HEAD = '"Big Shoulders Display","Avenir Next Condensed","Arial Narrow",sans-serif', TEXT = 'Lexend,"Avenir Next",Arial,sans-serif', AMBER = '#ff7a1c', WHITE = '#f3f1ee', DIM = '#8d8a87', FAINT = '#34302e', RED = '#ff3524';
type G = CanvasRenderingContext2D; const TAU = Math.PI * 2;
const say = (g: G, s: string, x: number, y: number, px: number, col = WHITE, al: CanvasTextAlign = 'center', w = 500, f = TEXT) => { g.font = `${w} ${px}px ${f}`; g.textAlign = al; g.fillStyle = col; g.fillText(s, x, y); };
const line = (g: G, p: number[], col: string, w: number) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]); g.stroke(); };
const hexagon = (g: G, x: number, y: number, r: number) => { g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos(k * TAU / 6) * r, y + Math.sin(k * TAU / 6) * r); g.closePath(); };
const clock = (h: number) => { const m = Math.floor((((h % 24) + 24) % 24) * 60); return `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')}`; }, gearOf = (st: CarState) => (st.gear < 0 ? 'R' : st.gear === 0 ? 'N' : String(st.gear));
/** what never changes on a screen is drawn once */ const still = new Map<string, HTMLCanvasElement>(); const plate = (key: string, w: number, h: number, f: (g: G) => void) => { let c = still.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); if (document.fonts?.check('600 20px Lexend') && document.fonts.check(`700 20px "Big Shoulders Display"`)) still.set(key, c); } return c; };
for (const f of ['500 20px Lexend', '600 20px Lexend', '700 20px "Big Shoulders Display"', '800 20px "Big Shoulders Display"']) void globalThis.document?.fonts?.load(f).catch(() => 0);

// ---- the driver's screen, 1024 x 379 (its glass is 270 x 100 mm): a flat arc of revs from side to side, the gear under its middle, the speed below
const W = 1024, H = 379, CX = 512, CY = 676, R = 560, A = .720; const arc = (k: number) => -Math.PI / 2 - A + 2 * A * k;
const comb = (g: G, w: number, h: number, r: number, a: (x: number, y: number) => number) => { for (let i = -1; i * r * 1.5 < w + r; i++) for (let j = -1; j * r * 1.732 < h + r; j++) { const x = i * r * 1.5, y = (j + (i & 1) * .5) * r * 1.732, k = a(x, y); if (k <= .01) continue; g.fillStyle = `rgba(255,236,222,${k})`; hexagon(g, x, y, r * .86); g.fill(); } };
function cluster(p: Paint) {
  const { g, st, spec } = p, red = spec.redline, top = Math.ceil(red / 1000) + (red % 1000 > 700 ? 1 : 0), k = Math.min(1, Math.max(0, p.rpm / (top * 1000))), hot = p.rpm > red * .95, on = (b: number) => (st.lights & b) !== 0, blink = performance.now() % 700 < 380; g.save(); g.scale(1, p.h / H);
  g.drawImage(plate('cluster' + spec.id, W * 2, H * 2, (q) => {
    q.scale(2, 2); q.fillStyle = '#060505'; q.fillRect(0, 0, W, H); comb(q, W, H, 11, (x, y) => .085 * Math.max(0, Math.abs(x - CX) / CX - .50) * 2 * Math.min(1, y / 130));
    q.lineCap = 'butt'; const ray = (a: number, r0: number, r1: number, col: string, w: number) => line(q, [CX + Math.cos(a) * r0, CY + Math.sin(a) * r0, CX + Math.cos(a) * r1, CY + Math.sin(a) * r1], col, w), hi = red / (top * 1000);
    for (let i = 0; i <= top * 10; i++) { const n = i / 10 * 1000 / (top * 1000), big = i % 10 === 0, mid = i % 5 === 0; ray(arc(n), R + (big ? 0 : mid ? 8 : 14), R + 26, n >= hi ? RED : big ? WHITE : '#6d6966', big ? 3.6 : 1.7); }
    q.strokeStyle = '#585451'; q.lineWidth = 2.4; q.beginPath(); q.arc(CX, CY, R - 4, arc(0), arc(hi)); q.stroke(); q.strokeStyle = RED; q.beginPath(); q.arc(CX, CY, R - 4, arc(hi), arc(1)); q.stroke();
    for (let i = 0; i <= top; i++) { const a = arc(i / top); say(q, String(i), CX + Math.cos(a) * (R - 33), CY + Math.sin(a) * (R - 33) + 14, 41, i * 1000 >= red ? RED : WHITE, 'center', 700, HEAD); }
    for (const s of [-1, 1]) { line(q, [CX + s * 484, 176, CX + s * 484, 318], FAINT, 9); line(q, [CX + s * 470, 176, CX + s * 470, 318], '#5b5653', 1.6); for (let i = 0; i <= 4; i++) line(q, [CX + s * 470, 176 + i * 35.5, CX + s * (i % 4 ? 464 : 458), 176 + i * 35.5], '#8d8a87', 1.6); }
  }), 0, 0, W, H);
  // the revs: a band that fills between ticks and line, with a bright front
  g.lineCap = 'butt'; if (k > .002) { g.strokeStyle = hot ? RED : WHITE; g.lineWidth = 11; g.beginPath(); g.arc(CX, CY, R + 32, arc(0), arc(k)); g.stroke(); const a = arc(k), c = Math.cos(a), s = Math.sin(a); line(g, [CX + c * (R - 12), CY + s * (R - 12), CX + c * (R + 40), CY + s * (R + 40)], hot ? RED : AMBER, 6); }
  // gear: a slanting numeral, only its outline until the engine sings
  g.save(); g.transform(1, 0, -.16, 1, 36, 0); g.font = `800 160px ${HEAD}`; g.textAlign = 'center'; g.lineJoin = 'miter'; g.miterLimit = 3; const n = gearOf(st); if (hot) { g.fillStyle = RED; g.fillText(n, CX, 274); } else { g.fillStyle = 'rgba(255,122,28,.20)'; g.fillText(n, CX, 274); g.strokeStyle = AMBER; g.lineWidth = 5; g.strokeText(n, CX, 274); } g.restore();
  say(g, String(Math.round(p.mph)), CX, 352, 74, WHITE, 'center', 800, HEAD);
  // power at the left, fuel at the right
  { const up = (x: number, v: number, c: string) => { g.fillStyle = c; g.fillRect(x - 5.5, 318 - 142 * v, 11, 142 * v); }; up(CX - 484, st.throttle, WHITE); up(CX + 484, .72, WHITE); }
  say(g, clock(p.ctx.env.hour), 232, 336, 36, WHITE); say(g, '296 mi', 792, 336, 36, WHITE);
  // lamps: arrows, head lamps, brake
  const tri = (x: number, d: number, lit: boolean) => { g.fillStyle = lit && blink ? '#37e06d' : '#1d1a19'; g.beginPath(); g.moveTo(x + d * 21, 232); g.lineTo(x, 214); g.lineTo(x, 225); g.lineTo(x - d * 17, 225); g.lineTo(x - d * 17, 239); g.lineTo(x, 239); g.lineTo(x, 250); g.fill(); }; tri(366, -1, on(LIGHT.left)); tri(658, 1, on(LIGHT.right));
  if (on(LIGHT.low | LIGHT.high)) { const c = on(LIGHT.high) ? '#4aa8ff' : '#37e06d'; g.fillStyle = c; g.beginPath(); g.arc(286, 274, 12, -Math.PI / 2, Math.PI / 2); g.fill(); for (let i = 0; i < 4; i++) line(g, [280, 265 + i * 6, 264, on(LIGHT.high) ? 265 + i * 6 : 269 + i * 6], c, 2.6); }
  if (st.throttle < .01 && st.brake > .5 && Math.abs(st.speed) < .3) { g.strokeStyle = RED; g.lineWidth = 2.6; g.beginPath(); g.arc(738, 274, 13, 0, TAU); g.stroke(); say(g, 'P', 738, 281, 18, RED, 'center', 600); }
  g.restore();
}

// ---- the upright screen (320 x 440, lies on its side in the picture) and the strip before the passenger (600 x 80)
function middle(p: Paint) {
  const { g, st, info } = p, night = p.ctx.env.hour < 6.6 || p.ctx.env.hour > 19.3; g.save(); g.scale(p.w / 896, p.h / 320); g.fillStyle = '#060505'; g.fillRect(0, 0, 896, 320);
  g.save(); g.beginPath(); g.rect(0, 0, 560, 320); g.clip(); g.transform(0, 1, -560 / 440, 0, 560, 0); const w = 320;
  say(g, clock(p.ctx.env.hour), 16, 31, 24, WHITE, 'left', 600); say(g, '84°F', w - 16, 31, 23, '#b5b1ad', 'right');
  g.save(); g.beginPath(); const M = [12, 58, 28, 42, 292, 42, 308, 58, 308, 252, 292, 268, 28, 268, 12, 252]; for (let i = 0; i < M.length; i += 2) g.lineTo(M[i], M[i + 1]); g.closePath(); g.save(); g.clip(); p.map(12, 42, 296, 226, night ? { ground: '#0c0b0c', road: '#35302e', big: '#75665c', car: AMBER, scale: 1.0 / Math.max(1, Math.min(2, Math.abs(st.speed) / 16)) } : { ground: '#1b1a1b', road: '#4c4643', big: '#a08f82', car: AMBER, scale: 1.0 / Math.max(1, Math.min(2, Math.abs(st.speed) / 16)) }); g.restore(); g.strokeStyle = '#6a5c53'; g.lineWidth = 2; g.stroke(); g.restore();
  g.fillStyle = 'rgba(6,5,5,.86)'; g.beginPath(); g.moveTo(40, 232); g.lineTo(280, 232); g.lineTo(292, 249); g.lineTo(280, 266); g.lineTo(40, 266); g.lineTo(28, 249); g.fill(); g.save(); g.beginPath(); g.rect(36, 230, 248, 38); g.clip(); say(g, info.street || 'Biscayne Bay', 160, 257, 23, WHITE, 'center', 500); g.restore();
  // song: its name and a quiet row of bars
  g.save(); g.beginPath(); g.rect(14, 276, 292, 62); g.clip(); say(g, info.song, 18, 303, 23, WHITE, 'left', 500); g.restore(); { const t = performance.now() / 420; g.fillStyle = AMBER; for (let i = 0; i < 36; i++) { const h = 3 + 13 * Math.abs(Math.sin(t + i * .8) * Math.sin(t * .37 + i * 1.7)); g.fillRect(18 + i * 7.95, 332 - h, 4.4, h); } }
  // climate in three cells of a comb
  const cell = (x: number, a: string, c: string) => { g.strokeStyle = '#54493f'; g.lineWidth = 2; g.beginPath(); for (const [u, v] of [[-46, 0], [-32, -34], [32, -34], [46, 0], [32, 34], [-32, 34]]) g.lineTo(x + u, 390 + v); g.closePath(); g.stroke(); say(g, a, x, 403, 38, c, 'center', 700, HEAD); }; cell(58, '70°', WHITE); cell(160, 'AUTO', AMBER); cell(262, '72°', WHITE); g.restore();
  g.save(); g.beginPath(); g.rect(600, 0, 296, 124); g.clip(); g.transform(284 / 600, 0, 0, 112 / 80, 604, 4); say(g, String(Math.round(p.mph)), 92, 55, 50, WHITE, 'center', 800, HEAD); say(g, 'mph', 134, 55, 24, '#b5b1ad', 'left');
  g.save(); g.transform(1, 0, -.16, 1, 8, 0); say(g, gearOf(st), 300, 60, 62, AMBER, 'center', 800, HEAD); g.restore(); for (const s of [-1, 1]) line(g, [300 + s * 40, 12, 300 + s * 62, 40, 300 + s * 40, 68], '#75665c', 3); const D = ((info.heading * 180 / Math.PI) % 360 + 360) % 360; say(g, ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(D / 45) % 8], 470, 55, 44, WHITE, 'center', 700, HEAD);  g.restore(); g.restore();
}

/** the file holds one triangle for each stitch (corners marked by u: start, end, up): here it becomes a thread that dips into the leather at both ends. 6000 of them: a third of the file's size, made in some milliseconds */
function sew(m: THREE.Mesh) {
  const g = m.geometry, I = g.index!, P = g.attributes.position, U = g.attributes.uv, n = I.count / 3, K = 1.2, q = new Int16Array(n * 32), nr = new Int16Array(n * 32), tint = new Uint8Array(n * 32), kind = new Uint8Array(n * 32), F = [0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4, 2, 3, 6, 2, 6, 5, 7, 4, 5, 7, 5, 6], ix = new Uint32Array(n * 24), v = (i: number, o: THREE.Vector3) => o.fromBufferAttribute(P, i).multiplyScalar(K), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), x = new THREE.Vector3(), w = .00070, h = .00095;
  for (let i = 0; i < n; i++) { let A = 0, B = 0, C = 0; for (let k = 0; k < 3; k++) { const j = I.getX(i * 3 + k), u = U.getX(j); if (u < .1) A = j; else if (u < .4) B = j; else C = j; } v(A, a); v(B, b); v(C, up).addScaledVector(a, -.5).addScaledVector(b, -.5).normalize(); t.subVectors(b, a); s.crossVectors(t, up).normalize();
    for (let k = 0; k < 8; k++) { const end = k === 0 || k === 7, e = end ? 0 : (k - 1) % 3 - 1, f = k === 0 ? 0 : k === 7 ? 1 : k < 4 ? .22 : .78; x.copy(a).addScaledVector(t, f).addScaledVector(s, e * w).addScaledVector(up, end ? -.0003 : e ? h * .1 : h).divideScalar(K); const o = (i * 8 + k) * 4; q[o] = Math.round(x.x * 32767); q[o + 1] = Math.round(x.y * 32767); q[o + 2] = Math.round(x.z * 32767); q[o + 3] = 32767; x.copy(up).multiplyScalar(e ? .5 : 1).addScaledVector(s, e).normalize(); nr[o] = x.x * 32767; nr[o + 1] = x.y * 32767; nr[o + 2] = x.z * 32767; for (const [to, from] of [[tint, g.attributes.tint], [kind, g.attributes.kind]] as const) for (let c = 0; c < 4; c++) to[o + c] = (from.array as Uint8Array)[A * 4 + c]; }
    for (let k = 0; k < 24; k++) ix[i * 24 + k] = i * 8 + F[k]; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(q, 4, true)); o.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); o.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(n * 16), 2, true)); o.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true)); o.setAttribute('kind', new THREE.BufferAttribute(kind, 4, true)); o.setIndex(new THREE.BufferAttribute(ix, 1)); o.boundingSphere = g.boundingSphere; m.geometry = o; return m;
}

export const FULGOR: Cabin = {
  path: 'cars/cabin_fulgor.binz',
  fit: { at: [0, -.06, .33], wide: 1, mirror: [-.005, 1.066, .500], hung: [-.005, 1.004, .500], seat: [0, 0, 0], roof: .075, trim: 0x1b1a1a, second: 0xcc490e, stitch: 0xff6a1a, hue: '#ff7a1c' },
  /** (the file has its own doors: the lining only hides behind them) */ sill: [[.95, .93, .70], [-.34, .93, .70]], cluster, middle,
  extra({ near, mesh, inside }) {
    // the roof's lining goes up with the roof when somebody looks out (`raise` in hero.ts, the same curve): once as it is, once lifted
    const AT = FULGOR.fit.at, up = FULGOR.fit.roof, low = mesh('top'), high = mesh('top'), sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, g = high.geometry.clone(), p = low.geometry.attributes.position, k = 1.2, down = up / 2, q = new Int16Array(p.count * 4); for (let i = 0; i < p.count; i++) { const x = p.getX(i) * k, y = p.getY(i) * k, z = p.getZ(i) * k, Y = y + up * sm(.80, 1.06, y + AT[1]) * sm(.87, .78, Math.abs(x)) - down; q[i * 4] = Math.round(x / k * 32767); q[i * 4 + 1] = Math.round(Y / k * 32767); q[i * 4 + 2] = Math.round(z / k * 32767); q[i * 4 + 3] = 32767; }
    g.setAttribute('position', new THREE.BufferAttribute(q, 4, true)); high.geometry = g; g.setDrawRange(low.geometry.drawRange.start, low.geometry.drawRange.count); high.position.y = down; near.add(low, high, mesh('strip'), sew(mesh('seams')));
    // paddles stand on the column: pulled by a finger, back at once
    const pads = ['padL', 'padR'].map((n) => { const m = mesh(n); near.add(m); return m; }), pull = [0, 0]; let gear = 99;
    return (dt, st) => { const o = inside(); low.visible = !o; high.visible = o; if (st.gear !== gear) { if (gear !== 99) pull[st.gear > gear ? 1 : 0] = .16; gear = st.gear; } for (let i = 0; i < 2; i++) { pull[i] = Math.max(0, pull[i] - dt); const a = Math.sin(Math.min(1, pull[i] / .16) * Math.PI) * .006; pads[i].position.set(0, a * .352, -a * .936); } };
  },
};
