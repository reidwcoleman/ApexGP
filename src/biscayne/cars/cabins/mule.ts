import * as THREE from 'three/webgpu';
import { DOORS, LIGHT, type CarState } from '../api';
import type { Cabin, Paint } from './types';
/** The cabin of the old pickup (tools/biscayne/blender/cars/mule/cabin.py): squared blue-grey vinyl split by the sun, one black cluster, a radio, a bench. Here: what is painted in the cluster, and everything that swings, shakes or is late */
type G = CanvasRenderingContext2D; const TAU = Math.PI * 2, RAD = Math.PI / 180, IVORY = '#e8e6dc', DIM = '#97958c', FACE = '#09090a', W = 1024, H = 292, TOP = 100, A0 = -84, A1 = 84, B = 50, PX = 512, PY = 250, R = 214;
const say = (g: G, s: string, x: number, y: number, px: number, col = IVORY, al: CanvasTextAlign = 'center', w = 600, f = '"Helvetica Neue",Arial') => { g.font = `${w} ${px}px ${f}`; g.textAlign = al; g.fillStyle = col; g.fillText(s, x, y); };
const keep = new Map<string, HTMLCanvasElement>(), plate = (key: string, w: number, h: number, f: (g: G) => void) => { let c = keep.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); keep.set(key, c); } return c; };
const at = (cx: number, cy: number, deg: number, r: number): [number, number] => [cx + Math.sin(deg * RAD) * r, cy - Math.cos(deg * RAD) * r];
const line = (g: G, a: [number, number], b: [number, number], w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
let miles = 187412.6;
/** what is printed: a wide speedometer in the middle, fuel and temperature beside it (the pivots are where cabin_pack.py puts the needles) */
function face(q: G) {
  q.fillStyle = FACE; q.fillRect(0, 0, W, H); const sun = q.createLinearGradient(0, 0, 0, H); sun.addColorStop(0, 'rgba(120,110,90,.05)'); sun.addColorStop(.3, 'rgba(120,110,90,0)'); q.fillStyle = sun; q.fillRect(0, 0, W, H);
  for (const x of [278, 746]) line(q, [x, 16], [x, H - 16], 3, '#26262a');
  for (let v = 0; v <= TOP; v += 2.5) { const d = A0 + (A1 - A0) * v / TOP, ten = v % 10 === 0, five = v % 5 === 0; line(q, at(PX, PY, d, R - (ten ? 24 : five ? 17 : 9)), at(PX, PY, d, R), ten ? 5 : 2.5, five ? IVORY : DIM); if (ten) { const [x, y] = at(PX, PY, d, R - 46); say(q, String(v), x, y + 9, 25); } }
  for (let k = 0; k <= 160; k += 20) { const d = A0 + (A1 - A0) * (k / 1.609344) / TOP, [x, y] = at(PX, PY, d, R - 80); say(q, String(k), x, y + 6, 17, DIM, 'center', 500); }
  say(q, 'MPH', PX, 126, 22); say(q, 'km/h', PX, 149, 15, DIM, 'center', 500);
  q.fillStyle = '#040404'; q.fillRect(PX - 64, 170, 128, 34); q.strokeStyle = '#34343a'; q.lineWidth = 2.5; q.strokeRect(PX - 64, 170, 128, 34);
  for (const [cx, name, a, b] of [[150, 'FUEL', 'E', 'F'], [874, 'TEMP', 'C', 'H']] as [number, string, string, string][]) {
    for (let i = 0; i <= 8; i++) { const d = -B + (2 * B * i) / 8; line(q, at(cx, 196, d, i % 2 ? 90 : 83), at(cx, 196, d, 100), i % 4 ? 3 : 5.5, IVORY); }
    if (name === 'TEMP') { q.strokeStyle = '#b3361f'; q.lineWidth = 8; q.beginPath(); q.arc(cx, 196, 96, (32 - 90) * RAD, (50 - 90) * RAD); q.stroke(); }
    const l = at(cx, 196, -B - 16, 90), r = at(cx, 196, B + 16, 90); say(q, a, l[0], l[1] + 12, 30); say(q, b, r[0], r[1] + 12, 30); say(q, name, cx, 160, 20, DIM);
  }
  say(q, 'UNLEADED FUEL ONLY', 150, 246, 15, DIM, 'center', 500);
}
function cluster(p: Paint) {
  const { g, st } = p, on = (b: number) => (st.lights & b) !== 0, blink = performance.now() % 667 < 333; g.save(); g.scale(1, p.h / H); g.drawImage(plate('face', W, H, face), 0, 0, W, H);
  { miles += Math.abs(st.speed) / 24 / 1609; const s = String(Math.floor(miles)).padStart(6, '0'); g.save(); g.beginPath(); g.rect(PX - 63, 171, 126, 32); g.clip(); for (let i = 0; i < 6; i++) say(g, s[i], PX - 52 + i * 18, 197, 27, IVORY, 'center', 500); g.fillStyle = '#dcd9cc'; g.fillRect(PX + 46, 171, 18, 32); const f = (miles * 10) % 10, k = Math.floor(f); for (const [n, o] of [[k, 0], [(k + 1) % 10, 1]]) say(g, String(n), PX + 55, 197 + (o - (f - k)) * 30, 26, '#1c1c1c', 'center', 500); g.restore(); }
  // the warning lamps: dark words and shapes until their bulbs are lit
  const arrow = (x: number, s: number, lit: boolean) => { g.fillStyle = lit ? '#39d96c' : '#1d2420'; g.beginPath(); g.moveTo(x + s * 22, 36); g.lineTo(x + s * 4, 20); g.lineTo(x + s * 4, 29); g.lineTo(x - s * 18, 29); g.lineTo(x - s * 18, 43); g.lineTo(x + s * 4, 43); g.lineTo(x + s * 4, 52); g.fill(); };
  arrow(314, -1, on(LIGHT.left) && blink); arrow(710, 1, on(LIGHT.right) && blink);
  g.fillStyle = on(LIGHT.high) ? '#3f8dff' : '#1b2028'; g.beginPath(); g.arc(710, 258, 10, 0, TAU); g.fill(); for (let i = -1; i < 2; i++) line(g, [724, 258 + i * 7], [740, 258 + i * 9], 3.5, on(LIGHT.high) ? '#3f8dff' : '#1b2028');
  say(g, 'BRAKE', 318, 265, 21, Math.abs(st.speed) < .3 && st.brake > .5 ? '#ff4a30' : '#2b201c', 'center', 800); say(g, 'CHECK ENGINE', 874, 246, 17, st.rpm < 250 ? '#ffae2a' : '#2b251a', 'center', 800);
  g.restore();
}
/** the radio's band: yellow light behind glass, the hand where the station is */
function middle(p: Paint) {
  const { g, w, h, info } = p, on = !/off/i.test(info.song), n = p.ctx.env.night as number; g.fillStyle = '#0b0a09'; g.fillRect(0, 0, w, h); const x0 = 0, X = w * .6, y0 = h * .02, Y = h * .38; const l = g.createLinearGradient(0, y0, 0, y0 + Y); const lit = on ? .30 + .7 * n : .06; l.addColorStop(0, `rgba(255,196,110,${lit * .8})`); l.addColorStop(1, `rgba(214,120,40,${lit * .5})`); g.fillStyle = l; g.fillRect(x0, y0, X, Y);
  g.save(); g.scale(1, 1.0); const ink = '#efe3c2'; for (const [i, s] of ['55', '65', '80', '100', '130', '160'].entries()) say(g, s, x0 + 50 + i * (X - 100) / 5, y0 + Y * .52, 62, ink, 'center', 600); g.strokeStyle = ink; g.lineWidth = 4; for (let i = 0; i <= 50; i++) { const x = x0 + 50 + i * (X - 100) / 50; g.beginPath(); g.moveTo(x, y0 + Y * .95); g.lineTo(x, y0 + Y * (i % 10 ? .80 : .66)); g.stroke(); } let q = 0; for (const c of info.song) q = (q * 31 + c.charCodeAt(0)) % 997; g.fillStyle = '#ff5a2a'; g.fillRect(x0 + 50 + (X - 100) * (.12 + .76 * q / 997), y0, 7, Y); g.restore();
}
export const MULE: Cabin = {
  path: 'cars/cabin_mule.binz', fit: { at: [0, .55, 0], wide: 1, mirror: [0, 1.575, .27], hung: [0, 1.575, .27], seat: [0, 0, .0], roof: 0, trim: 0x565e64, second: 0x646c72, stitch: 0x87909a, hue: '#ffbf73' },
  /** (its own doors and posts shut it: the dark lining is only a hair under the bench) */ sill: [[.001, .5, .30], [0, .5, .30]], cluster, middle, room: { k: [.80, .43, 1.34], o: [0, .5255, -.27] },
  /* a cab of 1989 is glass all round and its sill low: the sky comes in (at one in the afternoon the dash reads 45 to 70 of 255, the floor is not a hole) */ lift: .78,
  extra({ near, mesh, meta, inside, ctx }) {
    const v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]), AT = v(MULE.fit.at), D = DOORS.mule, hinge = v(D.hinge).sub(AT), pivot = (at: THREE.Vector3, ...m: THREE.Object3D[]) => { const g = new THREE.Group(); g.position.copy(at); for (const x of m) { x.position.sub(at); g.add(x); } near.add(g); return g; };
    const left = pivot(hinge, mesh('doorL'), mesh('crankL')), right = pivot(hinge.clone().multiply(v([-1, 1, 1])), mesh('doorR'), mesh('crankR')), axis = v(D.axis).normalize(), axisR = axis.clone().multiply(v([1, -1, -1]));
    // needles: the speedometer's hand trembles and hangs behind, the fuel gauge follows the corners, as the float does
    const pins = (meta.dials as { at: number[]; n: number[]; up: number[] }[]).map((d, i) => { const g = new THREE.Group(), h = new THREE.Group(), x = mesh(i ? 'small' : 'needle', 2); x.receiveShadow = false; g.position.copy(v(d.at)); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(d.up).cross(v(d.n)), v(d.up), v(d.n))); h.add(x); g.add(h); near.add(g); return h; }), val = [0, .62, 0];
    // the lever goes toward the driver and down for forward, away and up for reverse; the stalk stays where the hand put it
    const col = v(meta.column), ax = v(meta.axis), lever = pivot(col, mesh('lever')), stalk = pivot(col, mesh('stalk')), q = new THREE.Quaternion(), toMe = new THREE.Vector3(1, 0, 0).cross(ax).normalize(); let sel = 0, ind = 0;
    // a cork net float on a line under the mirror: a pendulum of 14 cm, pushed about by everything the truck does
    const lure = new THREE.Group(); lure.add(mesh('charm', 2)); lure.position.set(.02, 1.543 - AT.y, .268); near.add(lure); const s = { x: 0, z: 0, vx: 0, vz: 0, was: 0, warm: .15 };
    return (dt, st: CarState) => {
      left.quaternion.setFromAxisAngle(axis, D.open * Math.max(0, Math.min(1, st.doors[0] || 0))); right.quaternion.setFromAxisAngle(axisR, D.open * Math.max(0, Math.min(1, st.doors[1] || 0))); left.position.copy(hinge);
      const t = performance.now() / 1000, sim = ctx.sys.player?.sim, run = st.rpm > 250 ? 1 : 0, mph = Math.abs(st.speed) * 2.23694, shiver = mph > 4 ? Math.sin(t * 17) * .006 + Math.sin(t * 29.3) * .004 : 0, e = (i: number, to: number, r: number) => (val[i] += (to - val[i]) * (1 - Math.exp(-dt * r))), ay = sim?.ay ?? 0, axl = sim?.ax ?? 0; s.warm = Math.min(1, Math.max(.05, s.warm + dt * (run ? .006 : -.002)));
      e(0, Math.min(1.03, mph / TOP) + shiver, 6); e(1, run ? .58 + ay * .012 + axl * .008 + Math.sin(t * 1.7) * .008 : 0, 1.2); e(2, run ? s.warm * .56 : s.warm * .1, 1.5);
      pins[0].rotation.z = -(A0 + (A1 - A0) * val[0]) * RAD; for (let i = 1; i < 3; i++) pins[i].rotation.z = -(-B + 2 * B * Math.max(0, Math.min(1, val[i]))) * RAD;
      const want = st.gear < 0 ? -1 : st.gear === 0 ? 0 : 1; sel += (want - sel) * (1 - Math.exp(-dt * 11)); lever.quaternion.setFromAxisAngle(ax, sel * .13).multiply(q.setFromAxisAngle(toMe, sel * .06)); const i0 = st.lights & LIGHT.left ? 1 : st.lights & LIGHT.right ? -1 : 0; ind += (i0 - ind) * (1 - Math.exp(-dt * 20)); stalk.quaternion.setFromAxisAngle(ax, ind * .16);
      { const g = 9.81, l = .14, h = Math.min(dt, .033), acc = (st.speed - s.was) / Math.max(dt, .001); s.was = st.speed; const push = Math.max(-14, Math.min(14, acc)), jolt = (sim?.jolt ?? 0) * (Math.random() - .5) * .10, side = Math.max(-12, Math.min(12, ay)); s.vz += (-g / l * s.z - push / l * .9 - s.vz * .7) * h + jolt; s.vx += (-g / l * s.x - side / l * .9 - s.vx * .7) * h + jolt; s.z = Math.max(-1.2, Math.min(1.2, s.z + s.vz * h)); s.x = Math.max(-1.2, Math.min(1.2, s.x + s.vx * h)); lure.rotation.set(-s.z - st.bodyPitch, t * .2 % TAU + s.x, s.x); } void inside;
    };
  },
};
