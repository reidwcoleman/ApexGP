import * as THREE from 'three/webgpu';
import { LIGHT, type CarState } from '../api';
import type { Cabin, Paint } from './types';
/** The cabin of the Marea 8T (tools/biscayne/blender/cars/cabins/marea.py): a low dash, a display that stands free on the column, an upright screen on a mast, one band of blue leather ("the tide") along it all. The screens speak the same: water, a line that rises */
const HEAD = '"Big Shoulders Display","Avenir Next Condensed","Arial Narrow",sans-serif', TEXT = 'Lexend,"Avenir Next",Arial,sans-serif', SEA = '#4cc3ff', WHITE = '#f2f6f9', DIM = '#8496a3', FAINT = '#22303a', RED = '#ff4438', GREEN = '#3ddc84', DEEP = '#04080c';
type G = CanvasRenderingContext2D; const TAU = Math.PI * 2;
const say = (g: G, s: string, x: number, y: number, px: number, col = WHITE, al: CanvasTextAlign = 'center', w = 500, f = TEXT) => { g.font = `${w} ${px}px ${f}`; g.textAlign = al; g.fillStyle = col; g.fillText(s, x, y); };
const clock = (h: number) => { const m = Math.floor((((h % 24) + 24) % 24) * 60); return `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')}`; }, gearOf = (st: CarState) => (st.gear < 0 ? 'R' : st.gear === 0 ? 'N' : String(st.gear));
/** what never changes is drawn once (again as soon as the fonts are there) */ const still = new Map<string, HTMLCanvasElement>(); const plate = (key: string, w: number, h: number, f: (g: G) => void) => { let c = still.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); if (document.fonts?.check('500 20px Lexend') && document.fonts.check('800 20px "Big Shoulders Display"')) still.set(key, c); } return c; };
for (const f of ['500 20px Lexend', '600 20px Lexend', '700 20px "Big Shoulders Display"', '800 20px "Big Shoulders Display"']) void globalThis.document?.fonts?.load(f).catch(() => 0);

// ---- the driver's display, 1024 x 306 (its glass is 281 x 84 mm; one sees it at a third of that): revs as a tide that rises from left to right, below them the gear, the speed at its right, the range at its left
const W = 1024, H = 306, X0 = 66, X1 = 958, BASE = 78; const swell = (k: number) => 9 + 47 * k ** 1.7, crest = (g: G, a: number, b: number) => { g.beginPath(); g.moveTo(X0 + (X1 - X0) * a, BASE); for (let i = 0; i <= 40; i++) { const k = a + (b - a) * i / 40; g.lineTo(X0 + (X1 - X0) * k, BASE - swell(k)); } g.lineTo(X0 + (X1 - X0) * b, BASE); g.closePath(); };
function cluster(p: Paint) {
  const { g, st, spec } = p, red = spec.redline, top = Math.ceil(red / 1000), k = Math.min(1, Math.max(0, p.rpm / (top * 1000))), hi = red / (top * 1000), hot = p.rpm > red * .95, on = (b: number) => (st.lights & b) !== 0, blink = performance.now() % 700 < 380; g.save(); g.scale(1, p.h / H);
  g.drawImage(plate('cluster' + spec.id, W * 2, H * 2, (q) => {
    q.scale(2, 2); q.fillStyle = DEEP; q.fillRect(0, 0, W, H); const v = q.createRadialGradient(512, 330, 20, 512, 330, 430); v.addColorStop(0, '#0d2230'); v.addColorStop(1, 'rgba(4,8,12,0)'); q.fillStyle = v; q.fillRect(0, 0, W, H);
    q.fillStyle = '#13202a'; crest(q, 0, hi); q.fill(); q.fillStyle = '#4a1210'; crest(q, hi, 1); q.fill();
    for (let i = 1; i <= top; i++) { const x = X0 + (X1 - X0) * i / top; say(q, String(i), Math.min(x, X1 - 8), 122, 35, i * 1000 >= red - 300 ? RED : '#c3d0d9', 'center', 600); }
    q.strokeStyle = FAINT; q.lineWidth = 2; for (const x of [376, 648]) { q.beginPath(); q.moveTo(x, 166); q.lineTo(x, 270); q.stroke(); } say(q, 'mph', 858, 266, 32, DIM, 'left'); say(q, 'mi', 260, 226, 34, DIM, 'left'); q.fillStyle = FAINT; q.beginPath(); q.roundRect(96, 250, 226, 14, 7); q.fill(); 
  }), 0, 0, W, H);
  if (k > .002) { const c = g.createLinearGradient(X0, 0, X1, 0); c.addColorStop(0, '#1f7fc4'); c.addColorStop(.72, '#7fd6ff'); c.addColorStop(1, '#ffffff'); g.fillStyle = hot ? RED : c; crest(g, 0, k); g.fill(); const x = X0 + (X1 - X0) * k; g.fillStyle = hot ? '#ffd9d4' : WHITE; g.fillRect(x - 3, BASE - swell(k) - 7, 6, swell(k) + 10); }
  // the bars between the thousands stay above the water
  g.strokeStyle = DEEP; g.lineWidth = 3; for (let i = 1; i < top; i++) { const x = X0 + (X1 - X0) * i / top; g.beginPath(); g.moveTo(x, BASE); g.lineTo(x, BASE - swell(i / top) - 1); g.stroke(); }
  say(g, gearOf(st), 512, 280, 184, hot ? RED : SEA, 'center', 800, HEAD); say(g, String(Math.round(p.mph)), 846, 266, 146, WHITE, 'right', 700, HEAD); say(g, '312', 250, 226, 84, WHITE, 'right', 700, HEAD); g.fillStyle = WHITE; g.beginPath(); g.roundRect(96, 250, 226 * .74, 14, 7); g.fill();
  // lamps: arrows, head lamps, brake
  const tri = (x: number, d: number, lit: boolean) => { if (!(lit && blink)) return; g.fillStyle = GREEN; g.beginPath(); g.moveTo(x + d * 30, 214); g.lineTo(x, 188); g.lineTo(x, 203); g.lineTo(x - d * 24, 203); g.lineTo(x - d * 24, 225); g.lineTo(x, 225); g.lineTo(x, 240); g.fill(); }; tri(420, -1, on(LIGHT.left)); tri(604, 1, on(LIGHT.right));
  if (on(LIGHT.low | LIGHT.high)) { const far = on(LIGHT.high), c = far ? '#4aa8ff' : GREEN; g.fillStyle = c; g.beginPath(); g.arc(94, 206, 15, -Math.PI / 2, Math.PI / 2); g.fill(); g.strokeStyle = c; g.lineWidth = 3.4; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(86, 195 + i * 7.4); g.lineTo(63, (far ? 195 : 200) + i * 7.4); g.stroke(); } }
  if (st.throttle < .01 && st.brake > .5 && Math.abs(st.speed) < .3) { g.strokeStyle = RED; g.lineWidth = 3.4; g.beginPath(); g.arc(688, 148, 15, 0, TAU); g.stroke(); say(g, 'P', 688, 157, 24, RED, 'center', 600); }
  g.restore();
}

// ---- the upright screen: 320 x 525, lies on its side in the picture. Map, street, song, climate; nothing else
function middle(p: Paint) {
  const { g, st, info } = p, night = p.ctx.env.hour < 6.6 || p.ctx.env.hour > 19.3; g.save(); g.scale(p.w / 896, p.h / 320); g.fillStyle = DEEP; g.fillRect(0, 0, 896, 320); g.beginPath(); g.rect(0, 0, 600, 320); g.clip(); g.transform(0, 1, -600 / 525, 0, 600, 0);
  p.map(0, 0, 320, 322, { ...(night ? { ground: '#07131c', road: '#22394a', big: '#4d748c' } : { ground: '#122330', road: '#35505f', big: '#8fb0c2' }), car: SEA, scale: 1.05 / Math.max(1, Math.min(2, Math.abs(st.speed) / 16)) });
  { const f = g.createLinearGradient(0, 0, 0, 62); f.addColorStop(0, 'rgba(4,8,12,.94)'); f.addColorStop(1, 'rgba(4,8,12,0)'); g.fillStyle = f; g.fillRect(0, 0, 320, 62); } say(g, clock(p.ctx.env.hour), 16, 32, 24, WHITE, 'left', 600); say(g, '84°', 304, 32, 24, WHITE, 'right');
  g.fillStyle = DEEP; g.fillRect(0, 322, 320, 203); g.fillStyle = SEA; g.fillRect(0, 320, 320, 3); let px = 28; const name = info.street || 'Biscayne Bay'; g.font = `600 ${px}px ${TEXT}`; while (px > 18 && g.measureText(name).width > 288) g.font = `600 ${--px}px ${TEXT}`; say(g, name, 16, 360, px, WHITE, 'left', 600);
  // song, with a small swell that moves as long as it plays
  px = 21; g.font = `500 ${px}px ${TEXT}`; while (px > 14 && g.measureText(info.song).width > 236) g.font = `500 ${--px}px ${TEXT}`; say(g, info.song, 16, 400, px, '#b9c8d2', 'left'); const t = performance.now() / 520; g.strokeStyle = SEA; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 22; i++) { const u = i / 22; g.lineTo(262 + u * 44, 393 + Math.sin(u * 9 + t * 2) * Math.sin(u * Math.PI) * 8 * (.6 + .4 * Math.sin(t))); } g.stroke();
  g.fillStyle = FAINT; g.fillRect(16, 422, 288, 2); say(g, '70°', 16, 488, 56, WHITE, 'left', 700, HEAD); say(g, '72°', 304, 488, 56, WHITE, 'right', 700, HEAD); say(g, 'AUTO', 160, 470, 22, SEA, 'center', 600); g.fillStyle = FAINT; for (let i = 0; i < 5; i++) { g.fillStyle = i < 2 ? SEA : FAINT; g.beginPath(); g.roundRect(122 + i * 16, 482, 11, 6, 3); g.fill(); } g.restore();
}

export const MAREA: Cabin = {
  path: 'cars/cabin_marea.binz',
  fit: { at: [0, -.06, .30], wide: 1, mirror: [-.005, 1.078, .575], hung: [-.005, 1.030, .560], seat: [0, .020, 0], roof: .06, trim: 0x1a1b1c, second: 0x1b3e6e, stitch: 0x428cdb, hue: '#4cc3ff' },
  /** (the file has its own doors: the lining only hides behind them) */ sill: [[.95, .90, .62], [.3, .86, .70], [-.34, .84, .72]], cluster, middle,
  extra({ near, mesh, inside }) {
    // the roof's lining goes up with the roof when somebody looks out (`raise` in hero.ts, the same curve): once as it is, once lifted
    const low0 = -MAREA.fit.at[1] /* (it lies that much lower in the file) */, up = MAREA.fit.roof, low = mesh('top'), high = mesh('top'), sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, g = high.geometry.clone(), p = low.geometry.attributes.position, k = 1.2, q = new Int16Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * k, y = p.getY(i) * k, z = p.getZ(i) * k, Y = y + up * sm(.80, 1.06, y) * sm(.87, .78, Math.abs(x)) - up; q[i * 4] = Math.round(x / k * 32767); q[i * 4 + 1] = Math.round(Y / k * 32767); q[i * 4 + 2] = Math.round(z / k * 32767); q[i * 4 + 3] = 32767; }
    g.setAttribute('position', new THREE.BufferAttribute(q, 4, true)); high.geometry = g; g.setDrawRange(low.geometry.drawRange.start, low.geometry.drawRange.count); low.position.y = low0; high.position.y = low0 + up; near.add(low, high);
    // the paddles are one rocker behind the wheel: a pull at one side pushes the other a little away
    const pads = ['padL', 'padR'].map((n) => { const m = mesh(n); near.add(m); return m; }), pull = [0, 0]; let gear = 99;
    return (dt, st) => { const o = inside(); low.visible = !o; high.visible = o; if (st.gear !== gear) { if (gear !== 99) pull[st.gear > gear ? 1 : 0] = .15; gear = st.gear; } const a = pull.map((v, i) => { pull[i] = Math.max(0, v - dt); return Math.sin(Math.min(1, pull[i] / .15) * Math.PI) * .006; }); for (let i = 0; i < 2; i++) { const d = a[i] - a[1 - i] * .5; pads[i].position.set(0, d * .352, -d * .936); } };
  },
};
