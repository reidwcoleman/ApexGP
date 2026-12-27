import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ROOT } from '../../bx';
import { afterwards } from '../../packs';
import { U } from '../../uniforms';
import { LIGHT, type CarSpec, type CarState } from '../api';
import { kind, still } from '../mats';
import { cabinLight, type Glow } from '../trim';
import type { Cabin, Paint } from './types';
const { attribute, float, vec3, varying, positionGeometry, normalGeometry, transformNormalToView, positionViewDirection, texture, mix, smoothstep, min, saturate, normalize, dot, pow } = TSL as any;
/** The cabin of the Brisa GT (tools/biscayne/blender/cars/cabins/brisa.py): walnut from door to door, round vents, two dials with real needles, a clock with hands. Here: what is painted on the glass, what moves, the lacquered wood and the roof */
const HEAD = '"Big Shoulders Display","Avenir Next Condensed","Arial Narrow",sans-serif', TEXT = 'Lexend,"Avenir Next",Arial,sans-serif', IVORY = '#f4ead8', DIM = '#a3968a', FAINT = '#41372f', COPPER = '#e79a5c', RED = '#ff4a30', GROUND = '#080605';
type G = CanvasRenderingContext2D; const TAU = Math.PI * 2, RAD = Math.PI / 180;
const say = (g: G, s: string, x: number, y: number, px: number, col = IVORY, al: CanvasTextAlign = 'center', w = 400, f = TEXT) => { g.font = `${w} ${px}px ${f}`; g.textAlign = al; g.fillStyle = col; g.fillText(s, x, y); };
/** shortened with an ellipsis to a width */ const fit = (g: G, s: string, w: number) => { if (g.measureText(s).width <= w) return s; while (s.length > 2 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
const clock = (h: number) => { const m = Math.floor((((h % 24) + 24) % 24) * 60); return `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')}`; }, gearOf = (st: CarState) => (st.gear < 0 ? 'R' : st.gear === 0 ? 'N' : 'D');
/** what never changes on a screen is drawn once, at twice the density */ const still2 = new Map<string, HTMLCanvasElement>(); const plate = (key: string, w: number, h: number, f: (g: G) => void) => { let c = still2.get(key); if (!c) { c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d')!; g.scale(2, 2); f(g); if (document.fonts?.check('400 20px Lexend') && document.fonts.check('600 20px "Big Shoulders Display"')) still2.set(key, c); } return c; };
for (const f of ['300 20px Lexend', '400 20px Lexend', '500 20px Lexend', '600 20px "Big Shoulders Display"']) void globalThis.document?.fonts?.load(f).catch(() => 0);

// ---- the dials: the glass is 320 x 114 mm, painted 1024 x 366. Both needles travel from half past seven to half past four
const W = 1024, H = 366, CY = H / 2, OFF = 98 * 3.2, R = 156, A0 = -135, A1 = 135, TOP = 200; const topOf = (s: CarSpec) => Math.ceil(s.redline / 1000), ang = (k: number) => (A0 + (A1 - A0) * k - 90) * RAD;
function face(g: G, cx: number, n: number, step: number, fine: number, label: (i: number) => string, small: string, red = 2) {
  g.save(); g.translate(cx, CY); const b = g.createRadialGradient(0, 0, 20, 0, 0, R + 4); b.addColorStop(0, '#17110d'); b.addColorStop(.62, '#0f0b09'); b.addColorStop(.64, '#1d1611'); b.addColorStop(1, '#0b0807'); g.fillStyle = b; g.beginPath(); g.arc(0, 0, R + 6, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(244,234,216,.045)'; g.lineWidth = 1; for (let r = 30; r < 96; r += 4.5) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); } /* turned metal: fine rings */
  g.strokeStyle = 'rgba(231,154,92,.55)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 99, ang(0), ang(1)); g.stroke();
  for (let i = 0; i <= n * fine; i++) { const k = i / (n * fine), big = i % fine === 0, mid = !big && fine % 2 === 0 && i % (fine / 2) === 0, a = ang(k), r0 = big ? R - 19 : mid ? R - 13 : R - 9; g.strokeStyle = k >= red ? RED : big ? IVORY : '#b9ab9b'; g.lineWidth = big ? 4 : 2; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); }
  if (red < 1) { g.strokeStyle = RED; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R - 2.5, ang(red), ang(1)); g.stroke(); }
  for (let i = 0; i <= n; i += step) { const a = ang(i / n); say(g, label(i), Math.cos(a) * (R - 38), Math.sin(a) * (R - 38) + 10.5, 30, i / n >= red ? RED : IVORY, 'center', 400); } say(g, small, 0, -44, 15, DIM, 'center', 400); g.restore();
}
function cluster(p: Paint) {
  const { g, st, spec } = p, on = (b: number) => (st.lights & b) !== 0, blink = performance.now() % 700 < 380, top = topOf(spec), L = W / 2 - OFF, Q = W / 2 + OFF; g.save(); g.scale(1, p.h / H);
  g.drawImage(plate('dials' + spec.id, W, H, (q) => { q.fillStyle = GROUND; q.fillRect(0, 0, W, H); face(q, L, TOP / 20, 2, 4, (i) => String(i * 20), 'mph'); face(q, Q, top, 1, 10, (i) => String(i), 'rpm x1000', spec.redline / 1000 / top); q.strokeStyle = FAINT; q.lineWidth = 1.5; q.beginPath(); q.moveTo(410, 78); q.lineTo(614, 78); q.stroke(); }), 0, 0, W, H);
  // in the open foot of each dial: how much fuel, how warm
  const arc = (cx: number, k: number, a: string, b: string, low: boolean) => { g.lineWidth = 5; for (let i = 0; i < 10; i++) { const x = (125 - i * 7.2) * RAD; g.strokeStyle = i < k * 10 ? (low ? COPPER : IVORY) : FAINT; g.beginPath(); g.arc(cx, CY, R - 10, x - .046, x + .046); g.stroke(); } say(g, a, cx - 66, CY + 122, 15, DIM, 'right'); say(g, b, cx + 66, CY + 122, 15, DIM, 'left'); }; arc(L, .72, 'E', 'F', false); arc(Q, .5, 'C', 'H', false);
  // the gear where the eye goes at full throttle
  say(g, gearOf(st), Q - (st.gear > 0 ? 13 : 0), CY + 80, 52, IVORY, 'center', 600, HEAD); if (st.gear > 0) say(g, String(st.gear), Q + 15, CY + 80, 52, COPPER, 'center', 600, HEAD); say(g, '296 mi', L, CY + 78, 22, IVORY, 'center', 400);
  // between them: speed and time; the lamps in a row over it
  say(g, String(Math.round(p.mph)), 512, 168, 104, IVORY, 'center', 600, HEAD); say(g, 'mph', 512, 198, 21, DIM); say(g, clock(p.ctx.env.hour), 512, 246, 27, DIM);
  const arrow = (x: number, d: number, lit: boolean) => { g.fillStyle = lit && blink ? '#45e07c' : '#241d18'; g.beginPath(); g.moveTo(x + d * 17, 54); g.lineTo(x, 40); g.lineTo(x, 49); g.lineTo(x - d * 14, 49); g.lineTo(x - d * 14, 59); g.lineTo(x, 59); g.lineTo(x, 68); g.fill(); }; arrow(424, -1, on(LIGHT.left)); arrow(600, 1, on(LIGHT.right));
  if (on(LIGHT.low | LIGHT.high)) { const c = on(LIGHT.high) ? '#5db2ff' : '#45e07c'; g.fillStyle = c; g.beginPath(); g.arc(490, 54, 10, -Math.PI / 2, Math.PI / 2); g.fill(); g.strokeStyle = c; g.lineWidth = 2.4; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(485, 46.5 + i * 5); g.lineTo(471, on(LIGHT.high) ? 46.5 + i * 5 : 50 + i * 5); g.stroke(); } }
  if (st.throttle < .01 && st.brake > .5 && Math.abs(st.speed) < .3) { g.strokeStyle = RED; g.lineWidth = 2.4; g.beginPath(); g.arc(536, 54, 10.5, 0, TAU); g.stroke(); say(g, 'P', 536, 60.5, 17, RED, 'center', 500); }
  g.restore();
}

// ---- the middle picture, 896 x 320 dots: 640 x 320 the screen (226 x 113 mm), 256 x 256 the face of the clock, under it 256 x 64 the climate
function middle(p: Paint) {
  const { g, st, info } = p, night = p.ctx.env.hour < 6.6 || p.ctx.env.hour > 19.3, near = 1.15 / Math.max(1, Math.min(2, Math.abs(st.speed) / 16)); g.save(); g.scale(p.w / 896, p.h / 320); g.fillStyle = GROUND; g.fillRect(0, 0, 896, 320);
  p.map(0, 0, 392, 320, night ? { ground: '#0e0b0a', road: '#3b322c', big: '#8a735e', car: COPPER, scale: near } : { ground: '#2b2420', road: '#75665a', big: '#cfa67c', car: '#ffffff', scale: near });
  { const c = g.createLinearGradient(0, 232, 0, 320); c.addColorStop(0, 'rgba(8,6,5,0)'); c.addColorStop(.45, 'rgba(8,6,5,.86)'); c.addColorStop(1, 'rgba(8,6,5,.96)'); g.fillStyle = c; g.fillRect(0, 226, 392, 94); } g.font = `400 31px ${TEXT}`; say(g, fit(g, info.street || 'Biscayne Bay', 350), 22, 299, 31, IVORY, 'left');
  g.fillStyle = '#120d0b'; g.fillRect(392, 0, 248, 320); say(g, clock(p.ctx.env.hour), 418, 74, 56, IVORY, 'left', 300); const D = ((info.heading * 180 / Math.PI) % 360 + 360) % 360; say(g, ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(D / 45) % 8], 618, 74, 33, COPPER, 'right', 400);
  g.strokeStyle = FAINT; g.lineWidth = 2; g.beginPath(); g.moveTo(418, 104); g.lineTo(618, 104); g.stroke();
  { const [a, b] = info.song.split(/ [–—·-] /), t = performance.now() / 1000; g.font = `500 29px ${TEXT}`; const px = g.measureText(a).width > 200 ? 24 : 29; g.font = `500 ${px}px ${TEXT}`; say(g, fit(g, a, 202), 418, 156, px, IVORY, 'left', 500); if (b) { g.font = `400 25px ${TEXT}`; say(g, fit(g, b, 200), 418, 192, 25, DIM, 'left'); } g.strokeStyle = FAINT; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(421, 224); g.lineTo(615, 224); g.stroke(); g.strokeStyle = COPPER; g.beginPath(); g.moveTo(421, 224); g.lineTo(421 + 194 * ((t / 190) % 1), 224); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = IVORY; g.fillRect(508, 256, 7, 34); g.fillRect(521, 256, 7, 34); for (const s of [-1, 1]) { g.beginPath(); for (const o of [0, 17]) { g.moveTo(518 + s * (52 + o), 258); g.lineTo(518 + s * (69 + o), 273); g.lineTo(518 + s * (52 + o), 288); } g.fill(); } }
  // face of the clock
  g.drawImage(plate('clock', 256, 256, (q) => { q.fillStyle = '#0c0907'; q.fillRect(0, 0, 256, 256); q.translate(128, 128); q.strokeStyle = 'rgba(244,234,216,.05)'; q.lineWidth = 1; for (let r = 12; r < 66; r += 5) { q.beginPath(); q.arc(0, 0, r, 0, TAU); q.stroke(); } for (let i = 0; i < 60; i++) { const a = i * 6 * RAD, big = i % 5 === 0; q.strokeStyle = big ? IVORY : DIM; q.lineWidth = big ? 6 : 2.4; q.beginPath(); q.moveTo(Math.sin(a) * (big ? 95 : 107), -Math.cos(a) * (big ? 95 : 107)); q.lineTo(Math.sin(a) * 115, -Math.cos(a) * 115); q.stroke(); } for (const [i, s] of ['12', '3', '6', '9'].entries()) say(q, s, Math.sin(i * 90 * RAD) * 73, -Math.cos(i * 90 * RAD) * 73 + 12, 34, IVORY); }), 640, 0, 256, 256);
  g.fillStyle = GROUND; g.fillRect(640, 256, 256, 64); say(g, '70°', 690, 302, 41, IVORY, 'center', 400); say(g, 'AUTO', 768, 298, 25, COPPER, 'center', 500); say(g, '72°', 846, 302, 41, IVORY, 'center', 400); g.restore();
}

// ---- surfaces of this car alone
/** walnut under clear lacquer: one grey scan (cabin_brisa_wood.webp), coloured here; plain brown until it has come */
let grain: THREE.CanvasTexture | undefined;
function veneer() {
  if (grain) return grain; const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; g.fillStyle = '#808080'; g.fillRect(0, 0, 1024, 1024); const t = grain = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.userData.keep = true;
  afterwards(async () => { const b = await createImageBitmap(await (await fetch(ROOT + 'cars/cabin_brisa_wood.webp')).blob()); g.drawImage(b, 0, 0, 1024, 1024); b.close(); t.needsUpdate = true; }); return t;
}
function walnut(light: Glow) {
  const k = kind(), P = varying(positionGeometry.xyz.mul(1.2)), N = normalize(varying(normalGeometry)), uv = varying(attribute('uv', 'vec2')), l = cabinLight(P, N, light), w = texture(veneer(), uv.mul(1.5 / .62)).r, m = new THREE.MeshPhysicalNodeMaterial(), n = transformNormalToView(N);
  const dark = vec3(.030, .0105, .0040), mid = vec3(.150, .055, .0185), pale = vec3(.330, .145, .052), tone = mix(mix(dark, mid, smoothstep(.06, .52, w)), pale, smoothstep(.50, .98, w)) /* the fibres shine along themselves: paler where one looks straight on */, c = tone.mul(saturate(dot(n, positionViewDirection)).mul(.35).add(.80));
  m.positionNode = still(positionGeometry.xyz.mul(1.2)); m.normalNode = n; m.colorNode = c.mul(l.reach); m.roughnessNode = float(.46); m.metalnessNode = float(0); m.aoNode = k.ao.mul(l.shade); const open = l.open(N, float(.05)); m.clearcoatNode = open.mul(.92).add(.08); m.clearcoatRoughnessNode = float(.055); m.clearcoatNormalNode = n; m.specularIntensityNode = open.mul(.8).add(.2); m.emissiveNode = l.glow(c.add(.015)); m.name = 'car.walnut'; return m;
}
/** the roof between the rails: black lacquer, seen from the street */
function lacquer() { const m = new THREE.MeshPhysicalNodeMaterial(); m.positionNode = still(positionGeometry.xyz.mul(1.2)); m.colorNode = vec3(.0055, .0055, .006); m.roughnessNode = float(.42); m.metalnessNode = float(0); m.clearcoatNode = float(1); m.clearcoatRoughnessNode = float(.035); m.name = 'car.roof'; return m; }
/** a needle: ivory by day, lit from its root by night */
function lit(c: [number, number, number], day: number, night: number) { const m = new THREE.MeshStandardNodeMaterial(), v = vec3(...c); m.positionNode = still(positionGeometry.xyz.mul(.3)); m.colorNode = v.mul(.6); m.roughnessNode = float(.45); m.metalnessNode = float(0); m.emissiveNode = v.mul(min(mix(float(day), float(night), pow(U.night, .5)).mul(U.unit), .9)); m.name = 'car.needle'; return m; }

export const BRISA: Cabin = {
  path: 'cars/cabin_brisa.binz',
  fit: { at: [0, -.06, .12], wide: 1, mirror: [0, 1.018, .45], hung: [0, 1.018, .45], seat: [0, .014, 0], roof: 0, trim: 0x2b1f18, second: 0xa7663b, stitch: 0xe6d4b3, hue: '#ffc488' },
  /** (the file has its own doors and a dark skin behind them: the lining is only a hair under the seat) */ sill: [[.001, .4, .24], [0, .4, .24]], cluster, middle,
  extra({ near, mesh, light, ctx, spec, meta }) {
    const wood = mesh('wood'); wood.material = walnut(light); near.add(mesh('top'), wood); const roof = mesh('roof'); roof.material = lacquer(); roof.castShadow = true; near.parent!.add(roof); // (the roof stays when the cabin is too far away to be drawn)
    const dials = meta.dials as { at: number[]; n: number[]; up: number[] }[], ivory = lit([1, .80, .56], 5200, 30), steel = lit([.92, .86, .76], 3600, 16), v = (a: number[]) => new THREE.Vector3(...(a as [number, number, number]));
    const pin = (i: number, name: string, m: THREE.Material) => { const d = dials[i], g = new THREE.Group(), h = new THREE.Group(), x = mesh(name, 2); x.material = m; x.receiveShadow = false; g.position.copy(v(d.at)); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(d.up).cross(v(d.n)), v(d.up), v(d.n))); h.add(x); g.add(h); near.add(g); return h; };
    const speed = pin(0, 'needle', ivory), revs = pin(1, 'needle', ivory), hour = pin(2, 'hour', steel), minute = pin(2, 'minute', steel), pads = ['padL', 'padR'].map((n) => { const m = mesh(n); near.add(m); return m; }), pull = [0, 0], top = topOf(spec) * 1000; let gear = 99, a = 0, b = 0;
    return (dt, st) => {
      a += (Math.min(1, Math.abs(st.speed) * 2.23694 / TOP) - a) * Math.min(1, dt * 14); b += (Math.min(1.02, st.rpm / top) - b) * Math.min(1, dt * 18); speed.rotation.z = -(A0 + (A1 - A0) * a) * RAD; revs.rotation.z = -(A0 + (A1 - A0) * b) * RAD; const h = ctx.env.hour; hour.rotation.z = -(h % 12) / 12 * TAU; minute.rotation.z = -(h % 1) * TAU;
      if (st.gear !== gear) { if (gear !== 99) pull[st.gear > gear ? 1 : 0] = .16; gear = st.gear; } for (let i = 0; i < 2; i++) { pull[i] = Math.max(0, pull[i] - dt); const k = Math.sin(Math.min(1, pull[i] / .16) * Math.PI) * .006; pads[i].position.set(0, k * .389, -k * .921); } // (the paddles stand on the column and come toward the driver)
    };
  },
};
