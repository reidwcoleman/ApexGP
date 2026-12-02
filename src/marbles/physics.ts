import * as THREE from 'three';

/**
 * The physics of the show. Every contestant is a bean: a body that stands, runs, jumps, dives,
 * grabs and, when something hits it hard enough, goes over and tumbles like a ball until it can get
 * back up. Standing, it is two spheres (the feet and the head, one above the other) against the
 * course's static triangles, the analytic moving shapes (sweepers, hammers, turntables, pegs,
 * bumpers) and the other beans (capsule on capsule); running is a velocity controller relative to
 * whatever it stands on, so a turntable carries it, a conveyor fights it and a booster bed flings it.
 * Tumbling, it is a solid ball again (I = 2/5·m·r²): impulses at the contact point, real rolling.
 * A puppet is a bean someone else simulates (a player online, or a bot on the host): it pushes the
 * local beans about and is moved only by the network. Fixed substeps (≤ 1/240 s).
 */

export const RADIUS = 0.5;
export const GRAVITY = 24;
const SUB = 1 / 240;
/** the fastest an obstacle's surface counts as moving (m/s), and the fastest a bean ever goes */
const SV_MAX = 50;
const V_MAX = 60;
/** a safety net: nothing flings a bean faster than anything in the game is meant to */
function capSpeed(m: Marble) {
  const v2 = m.vel.lengthSq();
  if (v2 > V_MAX * V_MAX) m.vel.multiplyScalar(V_MAX / Math.sqrt(v2));
}
/** a tumbling bean's roll (the old marble's: angular acceleration and top spin) */
const ROLL_ACC = 92;
const ROLL_MAX = 29;
export const JUMP_V = 8.6;
const IR = 0.4 * RADIUS * RADIUS;
/** running: top speed on the flat (m/s), how fast it gets there, and the push it has in the air */
export const RUN = 9.4;
/** off a boost strip */
const ZOOM_K = 1.28;
/** carrying the football */
const CARRY_K = 0.9;
/** the mystery boxes' ZOOM and SUPER JUMP */
export const POWER_RUN = 1.42, POWER_JUMP = 1.42;
const RUN_K = 10.5;
const RUN_ACC = 66;
const AIR_ACC = 21;
/** a jump or a dive pressed this long before it can happen still happens (a press just before landing counts) */
const BUFFER = 0.16;
/** the head sphere: its centre above the feet sphere's, and its radius; the body's for bean on bean */
export const HEAD_UP = 0.62;
const HEAD_R = 0.4;
const BODY_R = 0.44;
/** the dive: its launch speed, and the wait before the next */
export const DIVE_V = 10.8;
/** out of a jump it's a slightly bigger throw: jump + dive is the quickest way to travel, but only just (tools/wobbledive.mjs) */
const AIR_DIVE_V = 11.35;
const DIVE_MAX = 12;
export const DASH_CD = 1.25;
/** the belly slide: how fast it scrubs off, and how fast you can steer it (rad/s) */
const SLIDE_DRAG = 15;
const SLIDE_TURN = 2.4;
const DIVE_AIR_TURN = 1.5;
/**
 * Grabbing: reach (centre to centre), how long a hold can last, the wait after. A held bean is on a
 * short leash (GRAB_LEN): it can't run off, it's dragged wherever the holder goes, and its jump and
 * dive buttons only wriggle (STRUGGLE presses close together break it free). DIVE while holding
 * throws: THROW_V forward, THROW_UP up, knocked over for THROW_DOWN seconds.
 */
const GRAB_REACH = 1.75;
const GRAB_T = 4;
const GRAB_CD = 1.2;
const GRAB_LEN = 1.12;
/** further apart than this (over an edge, something big in between), a hold is broken */
export const GRAB_BREAK = GRAB_REACH + 1.4;
export const STRUGGLE = 7;
const STRUGGLE_FADE = 1.1;
const THROW_V = 11;
const THROW_UP = 5.8;
export const THROW_DOWN = 1.1;

/**
 * Bean on bean. `e`: how lively a hard knock is. A dive that lands adds `add` of the diver's speed,
 * lifts the target by `up` and puts it over for `down` seconds. `puppet` is the same hit sent to a
 * bean someone else runs, whose browser never felt the collision: it's the whole of the push.
 */
export const BUMP = { e: 0.28, knockAt: 8.2, add: 0.08, up: 2.6, down: 0.5, puppet: 0.68 };

export const enum Mat {
  Wood = 0,
  Paint = 1,
  Bumper = 2,
  Metal = 3,
  Felt = 4,
}
/** restitution and friction per surface */
const MATS = [
  { e: 0.3, mu: 0.75 },
  { e: 0.42, mu: 0.6 },
  { e: 0.75, mu: 0.4 },
  { e: 0.5, mu: 0.3 },
  { e: 0.08, mu: 1.1 },
];

export interface Hit {
  /** 'glass': bean on bean; 'surface': bean on the course or an obstacle */
  kind: 'glass' | 'surface';
  mat: Mat;
  /** closing speed along the normal (m/s) */
  speed: number;
  x: number;
  y: number;
  z: number;
  /** the surface normal's up component (1: a floor, 0: a wall) */
  ny: number;
  a: Marble;
  b?: Marble;
  kin?: Kin;
}

/** something a local bean did to a puppet (the game tells its owner) */
export interface Shove {
  target: Marble;
  /** a grab sends the holder's position (vx, vy, vz) and id (`by`): the owner's game leashes it there */
  kind: 'knock' | 'grab' | 'throw' | 'drop';
  vx: number;
  vy: number;
  vz: number;
  by?: number;
}

export const enum Mode {
  Run = 0,
  Dive = 1,
  Tumble = 2,
}

/** a contestant's body (the name stays from the marble days: the AI and the show speak of marbles) */
export class Marble {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly ang = new THREE.Vector3();
  /** the tumble's orientation (standing, the body is upright and turned to `yaw`) */
  readonly quat = new THREE.Quaternion();
  /** desired run direction (horizontal, world), length 0..1 */
  readonly input = new THREE.Vector3();
  jump = false;
  dash = false;
  /** the grab button, held */
  grab = false;
  /** seconds since a contact that counts as ground */
  groundT = 1;
  readonly groundN = new THREE.Vector3(0, 1, 0);
  /** the velocity of what it stands on (a turntable, a conveyor, a roller bed) */
  readonly groundVel = new THREE.Vector3();
  groundMat: Mat = Mat.Wood;
  dashCD = 0;
  /** a jump / a dive asked for and not yet done (seconds left to do it) */
  jumpBuf = 0;
  dashBuf = 0;
  /** in the simulation at all */
  active = true;
  /** held in place (the start gate, a respawn) */
  frozen = false;
  /** simulated elsewhere: the network moves it */
  puppet = false;
  mode: Mode = Mode.Run;
  /** facing (rad, atan2(x, z)) */
  yaw = 0;
  /** time left in a tumble; time into a dive */
  tumbleT = 0;
  diveT = 0;
  /** getting up after a dive or a tumble (no running yet) */
  upT = 0;
  /** just back on its feet: a moment it can't be knocked straight over again (so a sweeper or a
   * spinner pushing it can't keep it on the floor) */
  guardT = 0;
  /** the jump button, held (the jetpacks) */
  jet = false;
  /** the course turns this one itself (a dodgem can point one way and slide another) */
  noFace = false;
  /** in a go-kart: the kart's own physics moves it (kart-sim.ts), this world only carries it */
  kart = false;
  /** the bean it holds, and how long it has; being held (seconds left, refreshed by the holder) */
  holding: Marble | null = null;
  holdT = 0;
  grabCD = 0;
  heldT = 0;
  /** who holds it (a puppet, when it's someone on another screen) */
  heldBy: Marble | null = null;
  /** wriggling: presses while held (fading away); at STRUGGLE it's free */
  struggle = 0;
  /** just broke free: a moment nobody can grab it again */
  freeT = 0;
  /** what it held last frame (a puppet let go of is told so); how long a held puppet's state has stopped saying held */
  lastHeld: Marble | null = null;
  lostT = 0;
  /** per-partner sound cooldowns */
  readonly quiet = new Map<unknown, number>();
  /** this frame: bounced off someone's head */
  bounced = false;
  /** this frame: jumped, dived, knocked over, landed (speed), grabbed someone */
  hopped = false;
  dashed = false;
  knocked = false;
  landed = 0;
  grabbed = false;
  /** this frame: threw the bean it held; broke free of a hold; was thrown */
  threw = false;
  broke = false;
  thrown = false;
  /** where it is now (the course's fields: low gravity, ice, quicksand): gravity, grip, run speed, jump */
  gK = 1;
  gripK = 1;
  runK = 1;
  jumpK = 1;
  /** a boost strip's sprint: when it runs out (world time) */
  zoomT = 0;
  /**
   * A power-up from a mystery box (powers.ts): which (0 none, 1 ZOOM: it runs faster, 2 SUPER
   * JUMP, 3 IRON BEAN: nothing knocks it over and it bowls over whoever it runs into), and when it
   * runs out (world time). `iron` is that last one, on now (a puppet's is set from the net).
   */
  pw = 0;
  pwT = 0;
  iron = false;
  /** Bean Bowl: it's carrying the ball (a touch slower, so it can be caught) */
  carry = false;
  /** Bean Bowl: a defender with a blocker on it runs at this much of its speed (1: free) */
  blockK = 1;
  /** a spring pad just threw it */
  sprung = false;
  /** a boost strip just sent it off */
  boosted = false;
  /** the last bean to bowl it over, and when (for a KO) */
  hitBy = -1;
  hitT = -9;
  /** this bean's dive just bowled someone over */
  bonked = false;
  constructor(readonly id: number) {}
  /** thrown (by someone here, or a throw that came over the net): up and away, and down for a bit */
  static throwOf(o: Marble, vx: number, vy: number, vz: number) {
    o.unheld();
    o.vel.set(vx, vy, vz);
    o.groundT = 1;
    o.guardT = 0;
    o.mode = Mode.Run;
    o.knock(THROW_DOWN);
    o.thrown = true;
  }
  get grounded() {
    return this.groundT < 0.1;
  }
  /** knocked over: a tumble of `t` seconds (longer if it's already going) */
  knock(t: number) {
    if (this.puppet || this.frozen) return;
    if (this.mode !== Mode.Tumble && (this.guardT > 0 || this.iron)) return;
    if (this.mode !== Mode.Tumble) {
      this.mode = Mode.Tumble;
      this.knocked = true;
      // (start it rolling the way it's flying, from upright)
      this.quat.setFromAxisAngle(UP, this.yaw);
      this.ang.set(this.vel.z, 0, -this.vel.x).multiplyScalar(1 / RADIUS);
      this.ang.y += (Math.random() - 0.5) * 8;
      this.release();
    }
    this.tumbleT = Math.max(this.tumbleT, t);
  }
  release() {
    const o = this.holding;
    if (o) {
      this.grabCD = GRAB_CD;
      if (o.heldBy === this) o.heldBy = null;
    }
    this.holding = null;
    this.holdT = 0;
  }
  /** out of someone's hands (thrown, broken free, gone): forget it was held */
  unheld() {
    const h = this.heldBy;
    if (h && h.holding === this) h.release();
    this.heldBy = null;
    this.heldT = 0;
    this.struggle = 0;
  }
}

/**
 * A patch of the course with its own rules: low gravity, ice, quicksand, or something that acts on
 * whoever is in it (a gust, a geyser, a lightning strike). `min`/`max` box it (world) for a cheap
 * test; `inside` says exactly. Every browser applies them to its own beans, every frame; anything
 * that moves is a pure function of time, so they agree.
 */
export interface Field {
  min: THREE.Vector3;
  max: THREE.Vector3;
  inside?(p: THREE.Vector3, t: number): boolean;
  g?: number;
  grip?: number;
  run?: number;
  jump?: number;
  act?(m: Marble, t: number, dt: number): void;
}

export type Shape = { type: 'box'; hx: number; hy: number; hz: number } | { type: 'cyl'; r: number; hh: number } | { type: 'sph'; r: number };

/** an analytic collider; its pose is a pure function of time, so the AI can look ahead */
export class Kin {
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly m = new THREE.Matrix4();
  readonly prev = new THREE.Matrix4();
  readonly inv = new THREE.Matrix4();
  /** bounding radius around pos */
  readonly bound: number;
  enabled = true;
  /** extra outward speed on a hit (the bumpers) */
  kick = 0;
  onHit?: (m: Marble, speed: number) => void;
  /** last hit time (for a flash) */
  lastHit = -10;
  constructor(
    readonly shape: Shape,
    readonly mat: Mat,
    readonly pose: ((t: number, pos: THREE.Vector3, quat: THREE.Quaternion) => void) | null = null,
  ) {
    this.bound = shape.type === 'box' ? Math.hypot(shape.hx, shape.hy, shape.hz) : shape.type === 'cyl' ? Math.hypot(shape.r, shape.hh) : shape.r;
  }
  set(t: number) {
    if (this.pose) this.pose(t, this.pos, this.quat);
    this.m.compose(this.pos, this.quat, ONE);
    this.inv.copy(this.m).invert();
  }
}
const ONE = new THREE.Vector3(1, 1, 1);

/** the course's static triangles in a hashed grid */
export class StaticMesh {
  private tri: number[] = [];
  private mats: number[] = [];
  private T = new Float32Array(0);
  private M = new Uint8Array(0);
  /** each triangle's bounding sphere (centroid x, y, z, radius): a query skips a triangle it can't reach in four multiplies */
  private B = new Float32Array(0);
  /** and its box (min x, y, z, max x, y, z): tighter than the sphere for the long thin triangles of a floor */
  private X = new Float32Array(0);
  private cells = new Map<number, number[]>();
  private stamp = new Uint32Array(0);
  private stampN = 1;
  readonly cell = 2;
  minY = Infinity;
  add(pos: ArrayLike<number>, index: ArrayLike<number> | null, mat: Mat, matrix?: THREE.Matrix4) {
    const v = new THREE.Vector3();
    const P: number[] = [];
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]);
      if (matrix) v.applyMatrix4(matrix);
      P.push(v.x, v.y, v.z);
    }
    const n = index ? index.length : P.length / 3;
    for (let k = 0; k < n; k += 3) {
      for (let j = 0; j < 3; j++) {
        const i = index ? index[k + j] : k + j;
        this.tri.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      }
      this.mats.push(mat);
    }
  }
  addGeometry(g: THREE.BufferGeometry, mat: Mat, matrix?: THREE.Matrix4) {
    this.add(g.getAttribute('position').array, g.index ? g.index.array : null, mat, matrix);
  }
  build() {
    this.T = new Float32Array(this.tri);
    this.M = new Uint8Array(this.mats);
    this.tri = [];
    this.mats = [];
    const n = this.M.length;
    this.stamp = new Uint32Array(n);
    const B = (this.B = new Float32Array(n * 4));
    const X = (this.X = new Float32Array(n * 6));
    for (let t = 0; t < n; t++) {
      const o = t * 9, T = this.T;
      const cx = (T[o] + T[o + 3] + T[o + 6]) / 3, cy = (T[o + 1] + T[o + 4] + T[o + 7]) / 3, cz = (T[o + 2] + T[o + 5] + T[o + 8]) / 3;
      let r2 = 0;
      for (let j = 0; j < 9; j += 3) r2 = Math.max(r2, (T[o + j] - cx) ** 2 + (T[o + j + 1] - cy) ** 2 + (T[o + j + 2] - cz) ** 2);
      B[t * 4] = cx;
      B[t * 4 + 1] = cy;
      B[t * 4 + 2] = cz;
      // (a hair over, so float rounding never drops a triangle the sphere really touches)
      B[t * 4 + 3] = Math.sqrt(r2) * 1.0001 + 1e-4;
      const e = 1e-4;
      X[t * 6] = Math.min(T[o], T[o + 3], T[o + 6]) - e;
      X[t * 6 + 1] = Math.min(T[o + 1], T[o + 4], T[o + 7]) - e;
      X[t * 6 + 2] = Math.min(T[o + 2], T[o + 5], T[o + 8]) - e;
      X[t * 6 + 3] = Math.max(T[o], T[o + 3], T[o + 6]) + e;
      X[t * 6 + 4] = Math.max(T[o + 1], T[o + 4], T[o + 7]) + e;
      X[t * 6 + 5] = Math.max(T[o + 2], T[o + 5], T[o + 8]) + e;
    }
    const c = this.cell;
    for (let t = 0; t < n; t++) {
      const o = t * 9;
      const T = this.T;
      const x0 = Math.min(T[o], T[o + 3], T[o + 6]), x1 = Math.max(T[o], T[o + 3], T[o + 6]);
      const y0 = Math.min(T[o + 1], T[o + 4], T[o + 7]), y1 = Math.max(T[o + 1], T[o + 4], T[o + 7]);
      const z0 = Math.min(T[o + 2], T[o + 5], T[o + 8]), z1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
      this.minY = Math.min(this.minY, y0);
      // (degenerate slivers from collapsed profiles never collide)
      const e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2];
      const e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
      const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
      if (cx * cx + cy * cy + cz * cz < 1e-10) continue;
      for (let ix = Math.floor(x0 / c); ix <= Math.floor(x1 / c); ix++)
        for (let iy = Math.floor(y0 / c); iy <= Math.floor(y1 / c); iy++)
          for (let iz = Math.floor(z0 / c); iz <= Math.floor(z1 / c); iz++) {
            const k = key(ix, iy, iz);
            let l = this.cells.get(k);
            if (!l) this.cells.set(k, (l = []));
            l.push(t);
          }
    }
  }
  /** calls f(triangle, material) for each triangle whose bounding sphere the sphere (p, r) reaches */
  query(p: THREE.Vector3, r: number, f: (o: number, mat: Mat) => void) {
    const c = this.cell;
    const s = ++this.stampN;
    const B = this.B, px = p.x, py = p.y, pz = p.z;
    for (let ix = Math.floor((p.x - r) / c); ix <= Math.floor((p.x + r) / c); ix++)
      for (let iy = Math.floor((p.y - r) / c); iy <= Math.floor((p.y + r) / c); iy++)
        for (let iz = Math.floor((p.z - r) / c); iz <= Math.floor((p.z + r) / c); iz++) {
          const l = this.cells.get(key(ix, iy, iz));
          if (!l) continue;
          for (let i = 0; i < l.length; i++) {
            const t = l[i];
            if (this.stamp[t] === s) continue;
            this.stamp[t] = s;
            const b = t * 4, dx = px - B[b], dy = py - B[b + 1], dz = pz - B[b + 2], rr = r + B[b + 3];
            if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
            f(t * 9, this.M[t] as Mat);
          }
        }
  }
  /**
   * (perf) query() through a cache per caller (a bean's feet or head, `slot`): the triangles round a sphere
   * 0.6 m bigger, gathered once and kept while the asked sphere stays inside it. A bean moves a few cm a
   * substep, so the grid walk (hashed cells, every list, every stamp) runs every few dozen substeps instead
   * of every one. Exact: every triangle the asked sphere can reach is in the kept list.
   */
  private near = new WeakMap<object, { x: number; y: number; z: number; R: number; n: number; list: Int32Array }[]>();
  queryNear(owner: object, slot: number, p: THREE.Vector3, r: number, f: (o: number, mat: Mat) => void) {
    let cs = this.near.get(owner);
    if (!cs) this.near.set(owner, (cs = []));
    let c = cs[slot];
    const px = p.x, py = p.y, pz = p.z;
    if (!c || Math.hypot(px - c.x, py - c.y, pz - c.z) + r > c.R) {
      if (!c) c = cs[slot] = { x: 0, y: 0, z: 0, R: 0, n: 0, list: new Int32Array(64) };
      const R = r + 0.6;
      c.x = px; c.y = py; c.z = pz; c.R = R; c.n = 0;
      const cell = this.cell, s = ++this.stampN, B = this.B;
      for (let ix = Math.floor((px - R) / cell); ix <= Math.floor((px + R) / cell); ix++)
        for (let iy = Math.floor((py - R) / cell); iy <= Math.floor((py + R) / cell); iy++)
          for (let iz = Math.floor((pz - R) / cell); iz <= Math.floor((pz + R) / cell); iz++) {
            const l = this.cells.get(key(ix, iy, iz));
            if (!l) continue;
            for (let i = 0; i < l.length; i++) {
              const t = l[i];
              if (this.stamp[t] === s) continue;
              this.stamp[t] = s;
              const b = t * 4, dx = px - B[b], dy = py - B[b + 1], dz = pz - B[b + 2], rr = R + B[b + 3];
              if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
              if (c.n === c.list.length) { const g = new Int32Array(c.n * 2); g.set(c.list); c.list = g; }
              c.list[c.n++] = t;
            }
          }
    }
    // (the box round the asked sphere against each kept triangle's box: what can't touch is left out before
    // the closest-point test)
    const X = this.X, M = this.M, list = c.list;
    const x0 = px - r, y0 = py - r, z0 = pz - r, x1 = px + r, y1 = py + r, z1 = pz + r;
    for (let i = 0, n = c.n; i < n; i++) {
      const t = list[i], b = t * 6;
      if (X[b] > x1 || X[b + 3] < x0 || X[b + 1] > y1 || X[b + 4] < y0 || X[b + 2] > z1 || X[b + 5] < z0) continue;
      f(t * 9, M[t] as Mat);
    }
  }
  get tris() {
    return this.T;
  }
  /** the highest surface below (x, y, z) within `depth` (−Infinity: none) */
  floorBelow(x: number, y: number, z: number, depth: number): number {
    const c = this.cell, T = this.T;
    const ix = Math.floor(x / c), iz = Math.floor(z / c);
    let best = -Infinity;
    const s = ++this.stampN;
    for (let iy = Math.floor(y / c); iy >= Math.floor((y - depth) / c); iy--) {
      const l = this.cells.get(key(ix, iy, iz));
      if (!l) continue;
      for (const t of l) {
        if (this.stamp[t] === s) continue;
        this.stamp[t] = s;
        const o = t * 9;
        // the vertical line through (x, z) against the triangle (barycentric in xz)
        const ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(d) < 1e-9) continue;
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
        const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        const h = l1 * T[o + 1] + l2 * T[o + 4] + l3 * T[o + 7];
        if (h <= y && h >= y - depth && h > best) best = h;
      }
      if (best > -Infinity) return best;
    }
    return best;
  }
}
const key = (x: number, y: number, z: number) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;

const CP = new THREE.Vector3();
const N = new THREE.Vector3();
const R = new THREE.Vector3();
const VC = new THREE.Vector3();
const VT = new THREE.Vector3();
const TMP = new THREE.Vector3();
const L = new THREE.Vector3();
const LP = new THREE.Vector3();
const LN = new THREE.Vector3();
const SV = new THREE.Vector3();
const W0 = new THREE.Vector3();
const QD = new THREE.Quaternion();

/** closest point on triangle (a, b, c) to p (Ericson) */
function closestOnTri(T: Float32Array, o: number, px: number, py: number, pz: number, out: THREE.Vector3) {
  const ax = T[o], ay = T[o + 1], az = T[o + 2];
  const abx = T[o + 3] - ax, aby = T[o + 4] - ay, abz = T[o + 5] - az;
  const acx = T[o + 6] - ax, acy = T[o + 7] - ay, acz = T[o + 8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return out.set(ax, ay, az);
  const bpx = px - T[o + 3], bpy = py - T[o + 4], bpz = pz - T[o + 5];
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return out.set(T[o + 3], T[o + 4], T[o + 5]);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return out.set(ax + abx * v, ay + aby * v, az + abz * v);
  }
  const cpx = px - T[o + 6], cpy = py - T[o + 7], cpz = pz - T[o + 8];
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return out.set(T[o + 6], T[o + 7], T[o + 8]);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return out.set(ax + acx * w, ay + acy * w, az + acz * w);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const bx = T[o + 3], by = T[o + 4], bz = T[o + 5];
    return out.set(bx + (T[o + 6] - bx) * w, by + (T[o + 7] - by) * w, bz + (T[o + 8] - bz) * w);
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  return out.set(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

/** closest point on a shape's surface in its own frame; returns the signed distance (negative: inside) */
function closestOnShape(s: Shape, p: THREE.Vector3, out: THREE.Vector3, n: THREE.Vector3): number {
  if (s.type === 'sph') {
    const d = p.length();
    if (d < 1e-6) n.set(0, 1, 0);
    else n.copy(p).divideScalar(d);
    out.copy(n).multiplyScalar(s.r);
    return d - s.r;
  }
  if (s.type === 'box') {
    const qx = THREE.MathUtils.clamp(p.x, -s.hx, s.hx), qy = THREE.MathUtils.clamp(p.y, -s.hy, s.hy), qz = THREE.MathUtils.clamp(p.z, -s.hz, s.hz);
    if (qx !== p.x || qy !== p.y || qz !== p.z) {
      out.set(qx, qy, qz);
      n.copy(p).sub(out);
      const d = n.length();
      n.divideScalar(d);
      return d;
    }
    // inside: out through the nearest face
    const dx = s.hx - Math.abs(p.x), dy = s.hy - Math.abs(p.y), dz = s.hz - Math.abs(p.z);
    out.copy(p);
    if (dx <= dy && dx <= dz) {
      n.set(Math.sign(p.x) || 1, 0, 0);
      out.x = s.hx * n.x;
      return -dx;
    }
    if (dy <= dz) {
      n.set(0, Math.sign(p.y) || 1, 0);
      out.y = s.hy * n.y;
      return -dy;
    }
    n.set(0, 0, Math.sign(p.z) || 1);
    out.z = s.hz * n.z;
    return -dz;
  }
  // cylinder along local y
  const rad = Math.hypot(p.x, p.z);
  const ux = rad > 1e-6 ? p.x / rad : 1, uz = rad > 1e-6 ? p.z / rad : 0;
  const inR = rad <= s.r, inY = Math.abs(p.y) <= s.hh;
  if (inR && inY) {
    const dr = s.r - rad, dy = s.hh - Math.abs(p.y);
    if (dr < dy) {
      n.set(ux, 0, uz);
      out.set(ux * s.r, p.y, uz * s.r);
      return -dr;
    }
    n.set(0, Math.sign(p.y) || 1, 0);
    out.set(p.x, s.hh * n.y, p.z);
    return -dy;
  }
  const cr = Math.min(rad, s.r);
  out.set(ux * cr, THREE.MathUtils.clamp(p.y, -s.hh, s.hh), uz * cr);
  n.copy(p).sub(out);
  const d = n.length();
  n.divideScalar(d || 1);
  return d;
}

const inBox = (f: Field, p: THREE.Vector3) => p.x >= f.min.x && p.x <= f.max.x && p.y >= f.min.y && p.y <= f.max.y && p.z >= f.min.z && p.z <= f.max.z;

export class World {
  readonly marbles: Marble[] = [];
  readonly kins: Kin[] = [];
  readonly hits: Hit[] = [];
  /** what local beans did to puppets this frame */
  readonly shoves: Shove[] = [];
  statics = new StaticMesh();
  /**
   * Fixed upright pads that switch off (Cookie Crumble's tiles, hundreds of them): `near` lists the
   * ones round a spot, solid while `on`. Cheaper than a Kin each: nothing to pose every substep.
   */
  pads: { shape: Shape; bound: number; mat: Mat; near(x: number, z: number, out: number[]): void; at(i: number, o: THREE.Vector3): void; on(i: number, t: number): boolean } | null = null;
  /** patches with their own rules (low gravity, ice, gusts...) */
  readonly fields: Field[] = [];
  time = 0;
  /** gravity's scale at a spot (for the AI's sums) */
  gAt(p: THREE.Vector3) {
    let g = 1;
    for (const f of this.fields) if (f.g !== undefined && inBox(f, p) && (!f.inside || f.inside(p, this.time))) g *= f.g;
    return g;
  }
  private applyFields(m: Marble, dt: number) {
    m.gK = m.gripK = m.runK = m.jumpK = 1;
    for (const f of this.fields) {
      if (!inBox(f, m.pos) || (f.inside && !f.inside(m.pos, this.time))) continue;
      if (f.g !== undefined) m.gK *= f.g;
      if (f.grip !== undefined) m.gripK *= f.grip;
      if (f.run !== undefined) m.runK *= f.run;
      if (f.jump !== undefined) m.jumpK *= f.jump;
      f.act?.(m, this.time, dt);
    }
    if (this.time < m.zoomT) m.runK *= ZOOM_K;
    if (m.carry) m.runK *= CARRY_K;
    m.runK *= m.blockK;
    const pw = this.time < m.pwT ? m.pw : 0;
    if (pw === 1) m.runK *= POWER_RUN;
    else if (pw === 2) m.jumpK *= POWER_JUMP;
    m.iron = pw === 3;
  }
  /** the slowest the course allows before a fall counts (m below) */
  private h = SUB;

  addKin(k: Kin) {
    this.kins.push(k);
    k.set(this.time);
    k.prev.copy(k.m);
    return k;
  }

  step(dt: number) {
    this.hits.length = 0;
    this.shoves.length = 0;
    const n = Math.max(1, Math.ceil(dt / SUB - 1e-6));
    const h = (this.h = dt / n);
    for (const m of this.marbles) this.controlFrame(m, dt);
    for (let k = 0; k < n; k++) {
      this.time += h;
      for (const kin of this.kins) {
        kin.prev.copy(kin.m);
        kin.set(this.time);
        // (one that jumped (a ghost platform coming back, a ball back to its hopper) has no speed:
        // 1.5 m in a substep is 360 m/s, past anything that really moves)
        const a = kin.m.elements, b = kin.prev.elements;
        if (Math.abs(a[12] - b[12]) + Math.abs(a[13] - b[13]) + Math.abs(a[14] - b[14]) > 1.5) kin.prev.copy(kin.m);
      }
      for (const m of this.marbles) if (m.active && !m.frozen && (!m.kart || m.puppet)) this.integrate(m, h);
      for (const m of this.marbles) if (m.active && !m.frozen && !m.puppet && !m.kart) this.collide(m);
      this.pairs();
      this.holds(h);
      // (last, after every push and knock of the substep: the safety net)
      for (const m of this.marbles) if (m.active && !m.puppet && !m.kart) capSpeed(m);
    }
    for (const m of this.marbles) {
      for (const [k, t] of m.quiet) if (t < this.time - 0.5) m.quiet.delete(k);
    }
  }

  /** per frame: the jump, the dive, the grab */
  private controlFrame(m: Marble, dt: number) {
    if (m.active && !m.frozen && !m.puppet) this.applyFields(m, dt);
    m.hopped = m.dashed = m.knocked = m.grabbed = m.bounced = m.threw = m.broke = m.thrown = false;
    m.landed = 0;
    if (!m.active || m.frozen || m.puppet) {
      m.jump = m.dash = false;
      m.jumpBuf = m.dashBuf = 0;
      return;
    }
    if (m.jump) m.jumpBuf = BUFFER;
    if (m.dash) m.dashBuf = BUFFER;
    m.jump = m.dash = false;
    m.dashCD = Math.max(0, m.dashCD - dt);
    m.grabCD = Math.max(0, m.grabCD - dt);
    m.freeT = Math.max(0, m.freeT - dt);
    m.heldT = Math.max(0, m.heldT - dt);
    m.struggle = Math.max(0, m.struggle - STRUGGLE_FADE * dt);
    if (m.heldT <= 0) {
      m.heldBy = null;
      m.struggle = 0;
    } else if (m.mode !== Mode.Tumble) {
      // held: jump and dive only wriggle, and enough of it close together breaks the hold
      if (m.jumpBuf > 0 || m.dashBuf > 0) m.struggle += (m.jumpBuf > 0 ? 1 : 0) + (m.dashBuf > 0 ? 1 : 0);
      m.jumpBuf = m.dashBuf = 0;
      if (m.struggle >= STRUGGLE) this.breakFree(m);
    }
    const ok = m.mode === Mode.Run && m.upT <= 0;
    // holding someone: DIVE throws them (where you're steering, or straight ahead)
    if (m.holding && m.dashBuf > 0 && ok) {
      m.dashBuf = 0;
      this.throwHeld(m);
    }
    // on your belly: jump pops you up out of the slide, at about running speed
    if (m.jumpBuf > 0 && m.mode === Mode.Dive && m.groundT < 0.14 && m.diveT > 0.05) {
      m.jumpBuf = 0;
      m.mode = Mode.Run;
      m.vel.x *= 0.86;
      m.vel.z *= 0.86;
      m.vel.y = m.groundVel.y + JUMP_V * 0.92 * m.jumpK;
      m.groundT = 1;
      m.hopped = true;
    }
    // knocked over: mashing jump gets you up sooner
    if (m.jumpBuf > 0 && m.mode === Mode.Tumble && m.groundT < 0.14) {
      m.jumpBuf = 0;
      m.tumbleT -= 0.22;
    }
    if (m.jumpBuf > 0 && ok && m.groundT < 0.14) {
      m.jumpBuf = 0;
      // (straight up, whatever the slope; a held bean struggles)
      const v = (m.heldT > 0 ? JUMP_V * 0.72 : JUMP_V) * m.jumpK;
      m.vel.y = Math.max(m.vel.y - m.groundVel.y, 0) * 0.3 + m.groundVel.y + v;
      m.groundT = 1;
      m.hopped = true;
    }
    m.jumpBuf = Math.max(0, m.jumpBuf - dt);
    if (m.dashBuf > 0 && ok && m.dashCD <= 0) {
      m.dashBuf = 0;
      L.copy(m.input);
      L.y = 0;
      if (L.lengthSq() < 0.01) L.set(Math.sin(m.yaw), 0, Math.cos(m.yaw));
      L.normalize();
      // a dive: thrown forward flat out, a little up off the ground
      const along = m.vel.x * L.x + m.vel.z * L.z;
      const air = !m.grounded;
      // (chained dives add up, but only so far)
      const sp = Math.max((air ? AIR_DIVE_V : DIVE_V) * (m.heldT > 0 ? 0.6 : 1), Math.min(along + (air ? 1.6 : 1), DIVE_MAX), along);
      const up = air ? Math.max(m.vel.y, 3.2) : 4.2;
      m.vel.set(L.x * sp, up, L.z * sp);
      m.yaw = Math.atan2(L.x, L.z);
      m.mode = Mode.Dive;
      m.diveT = 0;
      m.groundT = 1;
      m.dashCD = DASH_CD;
      m.dashed = true;
      m.release();
    }
    m.dashBuf = Math.max(0, m.dashBuf - dt);
    // the grab: someone in front, within reach (the nearest, the one most in front winning a tie)
    if (m.grab && ok && !m.holding && m.grabCD <= 0 && m.heldT <= 0) {
      const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
      let best: Marble | null = null, bs = Infinity;
      for (const o of this.marbles) {
        if (o === m || !o.active || o.frozen || o.kart || o.iron || o.freeT > 0 || o.mode === Mode.Tumble) continue;
        // (already in someone else's hands)
        if (o.heldT > 0 && o.heldBy && o.heldBy !== m) continue;
        const dx = o.pos.x - m.pos.x, dz = o.pos.z - m.pos.z, dy = o.pos.y - m.pos.y;
        if (Math.abs(dy) > 1.3) continue;
        const d = Math.hypot(dx, dz);
        if (d > GRAB_REACH || d < 1e-3) continue;
        const dot = (dx * fx + dz * fz) / d;
        // (anyone in the front half; right up against you, a little behind your shoulder too)
        if (dot < (d < 1.15 ? -0.2 : 0.2)) continue;
        const score = d - dot * 0.5;
        if (score >= bs) continue;
        best = o;
        bs = score;
      }
      if (best) {
        m.holding = best;
        m.holdT = GRAB_T;
        m.grabbed = true;
        best.heldBy = m;
        best.heldT = Math.max(best.heldT, 0.25);
        best.struggle = 0;
        // (turn to face them)
        m.yaw = Math.atan2(best.pos.x - m.pos.x, best.pos.z - m.pos.z);
      }
    }
    if (m.holding) {
      const o = m.holding;
      m.lostT = o.puppet && m.holdT < GRAB_T - 0.5 && o.heldT <= 0 ? m.lostT + dt : 0;
      if (!m.grab || m.holdT <= 0 || m.mode !== Mode.Run || !o.active || o.frozen || o.mode === Mode.Tumble || o.iron) m.release();
      // (a person on another screen broke free there: their state stops saying held, for a while)
      else if (m.lostT > 0.4) m.release();
    }
    // (a person on another screen let go of, not thrown: told straight away)
    const was = m.lastHeld;
    if (was && was !== m.holding && was.puppet && !m.threw) this.shoves.push({ target: was, kind: 'drop', vx: 0, vy: 0, vz: 0, by: m.id });
    m.lastHeld = m.holding;
  }

  /** a held bean wriggles free: out of the hands, a hop away, and nobody grabs it for a moment */
  private breakFree(m: Marble) {
    const h = m.heldBy;
    let ax = -Math.sin(m.yaw), az = -Math.cos(m.yaw);
    if (h) {
      const dx = m.pos.x - h.pos.x, dz = m.pos.z - h.pos.z, d = Math.hypot(dx, dz);
      if (d > 1e-3) (ax = dx / d), (az = dz / d);
      if (h.holding === m) {
        h.release();
        // (the holder staggers: it can't just grab straight back)
        h.grabCD = 1.6;
        h.upT = Math.max(h.upT, 0.3);
        h.vel.x -= ax * 2.5;
        h.vel.z -= az * 2.5;
      }
    }
    m.unheld();
    m.freeT = 1.4;
    m.vel.x += ax * 5.5;
    m.vel.z += az * 5.5;
    m.vel.y = Math.max(m.vel.y, 4.2);
    m.groundT = 1;
    m.broke = true;
  }

  /** a DIVE with someone in your hands: they go flying */
  private throwHeld(m: Marble) {
    const o = m.holding!;
    let fx = m.input.x, fz = m.input.z;
    const il = Math.hypot(fx, fz);
    if (il > 0.2) (fx /= il), (fz /= il);
    else (fx = Math.sin(m.yaw)), (fz = Math.cos(m.yaw));
    m.yaw = Math.atan2(fx, fz);
    const vx = fx * THROW_V + m.vel.x * 0.35, vz = fz * THROW_V + m.vel.z * 0.35, vy = THROW_UP;
    m.release();
    m.grabCD = GRAB_CD;
    m.dashCD = Math.max(m.dashCD, DASH_CD * 0.5);
    m.threw = true;
    // (a little step back from the heave)
    m.vel.x -= fx * 1.5;
    m.vel.z -= fz * 1.5;
    if (o.puppet) {
      this.shoves.push({ target: o, kind: 'throw', vx, vy, vz });
      return;
    }
    Marble.throwOf(o, vx, vy, vz);
    o.hitBy = m.id;
    o.hitT = this.time;
  }

  /**
   * Holds: the one held is on a short leash to the one holding. It can't move away (the leash takes
   * out any speed apart, and pulls it back in), so wherever the holder goes it's dragged along;
   * pulling against it drags the holder back a little. A held bean on another screen is told where
   * its holder is (its own game leashes it); a held bean here whose holder is on another screen is
   * leashed to that puppet.
   */
  private holds(h: number) {
    for (const m of this.marbles) {
      const o = m.holding;
      if (!o || m.puppet) continue;
      m.holdT -= h;
      const dx = o.pos.x - m.pos.x, dz = o.pos.z - m.pos.z;
      const d = Math.hypot(dx, dz);
      // (torn apart: over an edge, or something big in between)
      if (d > GRAB_BREAK || Math.abs(o.pos.y - m.pos.y) > 2.4) {
        m.release();
        continue;
      }
      if (o.puppet) {
        this.shoves.push({ target: o, kind: 'grab', vx: m.pos.x, vy: m.pos.y, vz: m.pos.z, by: m.id });
        continue;
      }
      o.heldT = Math.max(o.heldT, 0.2);
      o.heldBy = m;
      this.leash(o, m, h, 0.22);
    }
    for (const o of this.marbles) {
      const m = o.heldBy;
      if (o.puppet || !m || !m.puppet || o.heldT <= 0 || !o.active) continue;
      if (Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z) > GRAB_BREAK || Math.abs(o.pos.y - m.pos.y) > 2.4) o.unheld();
      else this.leash(o, m, h, 0);
    }
  }
  private leash(o: Marble, m: Marble, h: number, share: number) {
    const dx = o.pos.x - m.pos.x, dz = o.pos.z - m.pos.z;
    const d = Math.hypot(dx, dz);
    if (d <= GRAB_LEN || d < 1e-4) return;
    const nx = dx / d, nz = dz / d;
    // (pulled in quickly, not snapped: a grab from arm's length reels them in over a few frames)
    const over = (d - GRAB_LEN) * Math.min(1, 40 * h);
    o.pos.x -= nx * over * (1 - share);
    o.pos.z -= nz * over * (1 - share);
    // (no speed apart along the leash)
    const rv = (o.vel.x - m.vel.x) * nx + (o.vel.z - m.vel.z) * nz;
    if (rv > 0) {
      o.vel.x -= nx * rv * (1 - share);
      o.vel.z -= nz * rv * (1 - share);
    }
    if (share > 0 && !m.puppet) {
      m.pos.x += nx * over * share;
      m.pos.z += nz * over * share;
      if (rv > 0) {
        m.vel.x += nx * rv * share;
        m.vel.z += nz * rv * share;
      }
    }
  }

  private integrate(m: Marble, h: number) {
    if (m.puppet) {
      // (between packets it carries on as it was going)
      m.pos.addScaledVector(m.vel, h);
      return;
    }
    m.guardT = Math.max(0, m.guardT - h);
    if (m.mode === Mode.Tumble) return this.roll(m, h);
    const grounded = m.groundT < 0.08;
    const inp = m.input;
    const il = Math.min(1, Math.hypot(inp.x, inp.z));
    m.upT = Math.max(0, m.upT - h);
    if (m.mode === Mode.Dive) {
      m.diveT += h;
      if (grounded) {
        // the belly slide: no steering, it scrubs off
        let rx = m.vel.x - m.groundVel.x, rz = m.vel.z - m.groundVel.z;
        const sp = Math.hypot(rx, rz);
        if (il > 0.2 && sp > 1) {
          // (you can lean it round a little)
          let d = Math.atan2(inp.x, inp.z) - Math.atan2(rx, rz);
          d = Math.atan2(Math.sin(d), Math.cos(d));
          const a = THREE.MathUtils.clamp(d, -SLIDE_TURN * h, SLIDE_TURN * h);
          const c = Math.cos(a), si = Math.sin(a);
          const nx = rx * c + rz * si;
          rz = -rx * si + rz * c;
          rx = nx;
          m.yaw += a;
        }
        const k = sp > 1e-4 ? Math.max(0, sp - SLIDE_DRAG * m.gripK * h) / sp : 0;
        m.vel.x = m.groundVel.x + rx * k;
        m.vel.z = m.groundVel.z + rz * k;
        // up and running without losing a step: the slide ends at running speed, not at a stop
        if (m.diveT > 0.3 && sp < RUN * m.runK + 0.4) m.mode = Mode.Run;
      } else {
        if (il > 0.2) {
          let d = Math.atan2(inp.x, inp.z) - Math.atan2(m.vel.x, m.vel.z);
          d = Math.atan2(Math.sin(d), Math.cos(d));
          const a = THREE.MathUtils.clamp(d, -DIVE_AIR_TURN * h, DIVE_AIR_TURN * h);
          const c = Math.cos(a), si = Math.sin(a);
          const nx = m.vel.x * c + m.vel.z * si;
          m.vel.z = -m.vel.x * si + m.vel.z * c;
          m.vel.x = nx;
          m.yaw += a;
        }
        if (m.diveT > 2.5) m.mode = Mode.Run;
      }
    } else if (grounded) {
      // running: toward the input's velocity relative to the ground, faster downhill
      const n = m.groundN;
      let run = RUN * m.runK * (m.heldT > 0 ? 0.3 : m.holding ? 0.62 : 1);
      if (il > 0.02) run *= 1 + 3.2 * Math.max(0, (n.x * inp.x + n.z * inp.z) / il);
      if (m.upT > 0) run = 0;
      const tx = m.groundVel.x + inp.x * run, tz = m.groundVel.z + inp.z * run;
      let ax = (tx - m.vel.x) * RUN_K, az = (tz - m.vel.z) * RUN_K;
      const a = Math.hypot(ax, az);
      // (the grip goes on a tilt: past ~11 degrees the feet start to slip, past ~25 it's a slide)
      const grip = RUN_ACC * m.gripK * THREE.MathUtils.clamp((n.y - 0.9) / (0.98 - 0.9), 0.1, 1);
      if (a > grip) (ax *= grip / a), (az *= grip / a);
      m.vel.x += ax * h;
      m.vel.z += az * h;
    } else if (il > 0.02) {
      // air control: a push toward the input up to running speed; it never brakes a launch
      const dx = inp.x / il, dz = inp.z / il;
      const along = m.vel.x * dx + m.vel.z * dz;
      const want = RUN * il * (m.heldT > 0 ? 0.5 : 1);
      if (along < want) {
        const dv = Math.min(AIR_ACC * h, want - along);
        m.vel.x += dx * dv;
        m.vel.z += dz * dv;
      }
      // (and the sideways drift dies away)
      const sx = m.vel.x - dx * along, sz = m.vel.z - dz * along;
      const k = Math.min(1, 1.6 * il * h);
      m.vel.x -= sx * k;
      m.vel.z -= sz * k;
    }
    m.vel.y -= GRAVITY * m.gK * h;
    const sp = m.vel.length();
    if (sp > 0) m.vel.multiplyScalar(1 - Math.min(0.5, 0.0035 * sp * h));
    // facing: where it's running (or trying to)
    if (m.mode === Mode.Run && !m.noFace) {
      const rx = m.vel.x - (grounded ? m.groundVel.x : 0), rz = m.vel.z - (grounded ? m.groundVel.z : 0);
      let want = NaN;
      if (il > 0.2) want = Math.atan2(inp.x, inp.z);
      else if (rx * rx + rz * rz > 1) want = Math.atan2(rx, rz);
      if (!Number.isNaN(want)) {
        let d = want - m.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        m.yaw += THREE.MathUtils.clamp(d, -14 * h, 14 * h);
      }
    }
    m.pos.addScaledVector(m.vel, h);
    m.groundT += h;
    capSpeed(m);
  }

  /** tumbling: the marble it was, rolling free; up again once it's on the ground and slow */
  private roll(m: Marble, h: number) {
    const inp = m.input;
    const il = Math.min(1, inp.length());
    if (il > 0.02 && m.groundT >= 0.08) m.vel.addScaledVector(inp, (3 * h) / Math.max(il, 1));
    else if (il > 0.02) {
      TMP.copy(m.groundN).cross(inp).normalize();
      if (m.ang.dot(TMP) < ROLL_MAX * 0.3 * il) m.ang.addScaledVector(TMP, ROLL_ACC * 0.3 * il * h);
    }
    m.vel.y -= GRAVITY * m.gK * h;
    const sp = m.vel.length();
    if (sp > 0) m.vel.multiplyScalar(1 - Math.min(0.5, 0.0035 * sp * h));
    if (m.groundT < 0.08) {
      m.ang.multiplyScalar(1 - 1.2 * h);
      // (a bean is no marble: it scrubs to a stop)
      m.vel.x *= 1 - 1.4 * m.gripK * h;
      m.vel.z *= 1 - 1.4 * m.gripK * h;
    }
    const wl = m.ang.length();
    if (wl > 40) m.ang.multiplyScalar(40 / wl);
    m.pos.addScaledVector(m.vel, h);
    QD.set(m.ang.x * 0.5 * h, m.ang.y * 0.5 * h, m.ang.z * 0.5 * h, 0).multiply(m.quat);
    m.quat.set(m.quat.x + QD.x, m.quat.y + QD.y, m.quat.z + QD.z, m.quat.w + QD.w).normalize();
    m.groundT += h;
    m.tumbleT -= h;
    capSpeed(m);
    // up again: on the ground and slow against what it's lying on (a turntable, a belt, a sweeper
    // shoving it along all count as still), or anyway once it's been down a while: never left
    // rolling round and round on the floor
    if (m.tumbleT <= 0 && m.groundT < 0.08) {
      const rx = m.vel.x - m.groundVel.x, rz = m.vel.z - m.groundVel.z;
      const rel = Math.hypot(rx, rz);
      if (rel < 4.5 || m.tumbleT < -0.9) {
        m.mode = Mode.Run;
        m.upT = 0.1;
        m.guardT = 1.1;
        m.ang.set(0, 0, 0);
        if (rel > 3) {
          m.vel.x = m.groundVel.x + (rx / rel) * 3;
          m.vel.z = m.groundVel.z + (rz / rel) * 3;
        }
        const e = new THREE.Euler().setFromQuaternion(m.quat, 'YXZ');
        m.yaw = e.y;
      }
    }
  }

  private collide(m: Marble) {
    this.sphere(m, 0, RADIUS);
    if (m.mode === Mode.Run) this.sphere(m, HEAD_UP, HEAD_R);
  }

  /** one of the bean's spheres (its centre `up` above the feet) against the course and the obstacles */
  private sphere(m: Marble, up: number, r: number) {
    this.sphereMain(m, up, r);
    const P = this.pads;
    if (!P) return;
    const p = SP.copy(m.pos);
    p.y += up;
    PADS.length = 0;
    P.near(p.x, p.z, PADS);
    for (const i of PADS) {
      if (!P.on(i, this.time)) continue;
      P.at(i, KO);
      L.set(p.x - KO.x, p.y - KO.y, p.z - KO.z);
      if (L.lengthSq() > (P.bound + r) * (P.bound + r)) continue;
      const d = closestOnShape(P.shape, L, LP, LN);
      if (d >= r) continue;
      p.addScaledVector(LN, r - d);
      N.copy(LN);
      this.respond(m, N, r - d, null, P.mat, null, up === 0);
    }
  }

  private sphereMain(m: Marble, up: number, r: number) {
    const T = this.statics.tris;
    const p = SP.copy(m.pos);
    p.y += up;
    const feet = up === 0;
    this.statics.queryNear(m, feet ? 0 : 1, p, r + 0.05, (o, mat) => {
      closestOnTri(T, o, p.x, p.y, p.z, CP);
      N.copy(p).sub(CP);
      const d2 = N.lengthSq();
      if (d2 >= r * r) return;
      const d = Math.sqrt(d2);
      if (d < 1e-6) {
        // (on the plane: the face normal)
        const ax = T[o], ay = T[o + 1], az = T[o + 2];
        N.set(T[o + 3] - ax, T[o + 4] - ay, T[o + 5] - az).cross(TMP.set(T[o + 6] - ax, T[o + 7] - ay, T[o + 8] - az)).normalize();
      } else N.divideScalar(d);
      p.addScaledVector(N, r - d);
      this.respond(m, N, r - d, null, mat, null, feet);
    });
    for (const k of this.kins) {
      if (!k.enabled) continue;
      const dx = p.x - k.pos.x, dy = p.y - k.pos.y, dz = p.z - k.pos.z;
      const br = k.bound + r;
      if (dx * dx + dy * dy + dz * dz > br * br) continue;
      L.copy(p).applyMatrix4(k.inv);
      const d = closestOnShape(k.shape, L, LP, LN);
      if (d >= r) continue;
      // the surface's velocity at the contact: where that point of the shape was a substep ago. A
      // ball's spin doesn't move its surface (it's the same ball whichever way it's turned), so a
      // ball pushes with its centre's speed only; anything faster than an obstacle ever goes was a
      // jump (a ball put back at the top, a pose that wrapped round), not a speed
      if (k.shape.type === 'sph') {
        const a = k.m.elements, b = k.prev.elements;
        SV.set(a[12] - b[12], a[13] - b[13], a[14] - b[14]).divideScalar(this.h);
      } else {
        CP.copy(LP).applyMatrix4(k.m);
        SV.copy(LP).applyMatrix4(k.prev);
        SV.subVectors(CP, SV).divideScalar(this.h);
      }
      const sv2 = SV.lengthSq();
      if (sv2 > SV_MAX * SV_MAX) SV.multiplyScalar(SV_MAX / Math.sqrt(sv2));
      N.copy(LN).transformDirection(k.m);
      p.addScaledVector(N, r - d);
      this.respond(m, N, r - d, SV, k.mat, k, feet);
    }
  }

  private respond(m: Marble, n: THREE.Vector3, pen: number, sv: THREE.Vector3 | null, mat: Mat, kin: Kin | null, feet: boolean) {
    m.pos.addScaledVector(n, pen);
    if (m.mode === Mode.Tumble) return this.respondBall(m, n, sv, mat, kin);
    VC.copy(m.vel);
    if (sv) VC.sub(sv);
    const vn = VC.dot(n);
    const floor = n.y > 0.55;
    if (floor && feet) {
      if (m.groundT > 0.05 && vn < -3) m.landed = Math.max(m.landed, -vn);
      m.groundT = 0;
      m.groundN.copy(n);
      m.groundMat = mat;
      if (sv) m.groundVel.copy(sv);
      else m.groundVel.set(0, 0, 0);
    }
    if (vn >= 0) return;
    const imp = -vn;
    m.vel.addScaledVector(n, imp);
    if (kin) {
      if (kin.kick > 0 && imp > 0.3) {
        if (floor) {
          // a trampoline: thrown back up
          m.vel.addScaledVector(n, imp * 0.7 + kin.kick * 1.6);
          m.groundT = 1;
        } else {
          // a bumper: a smack and over it goes
          m.vel.addScaledVector(n, kin.kick * 1.3 + imp * 0.5);
          m.vel.y += 2.5;
          m.knock(0.7);
        }
      } else if (sv && !floor) {
        // something moving hit it: a hammer, a sweeper, a swinging axe
        const push = sv.dot(n);
        if (push > 4.2 || (push > 2.4 && imp > 7)) {
          // (sent flying the way it was swung: a little faster than the thing that hit it, and up)
          m.vel.copy(sv).multiplyScalar(1.15).addScaledVector(n, 2.5);
          m.vel.y = Math.max(m.vel.y, 0) + 4.5;
          m.knock(1.1);
        }
      }
      if (imp > 0.8) {
        kin.lastHit = this.time;
        kin.onHit?.(m, imp);
      }
    } else if (!floor && imp > 12 && m.mode === Mode.Dive) m.knock(0.6);
    if (imp > 0.9) this.emit(m, kin ?? mat, 'surface', mat, imp, m.pos.x - n.x * RADIUS, m.pos.y - n.y * RADIUS, m.pos.z - n.z * RADIUS, n.y, undefined, kin ?? undefined);
  }

  /** a tumbling bean: the marble's contact (impulse at the point, rolling friction) */
  private respondBall(m: Marble, n: THREE.Vector3, sv: THREE.Vector3 | null, mat: Mat, kin: Kin | null) {
    const M = MATS[mat];
    R.copy(n).multiplyScalar(-RADIUS);
    VC.copy(m.ang).cross(R).add(m.vel);
    if (sv) VC.sub(sv);
    const vn = VC.dot(n);
    if (n.y > 0.45) {
      m.groundT = 0;
      m.groundN.copy(n);
      m.groundMat = mat;
      if (sv) m.groundVel.copy(sv);
      else m.groundVel.set(0, 0, 0);
    }
    if (vn >= 0) return;
    const imp = -vn;
    const e = imp > 1.6 ? M.e * 0.8 : 0;
    let jn = (1 + e) * imp;
    m.vel.addScaledVector(n, jn);
    if (kin) {
      if (kin.kick > 0 && imp > 0.3) {
        m.vel.addScaledVector(n, kin.kick);
        jn += kin.kick;
      }
      if (imp > 0.8) {
        kin.lastHit = this.time;
        kin.onHit?.(m, imp);
      }
    }
    VT.copy(VC).addScaledVector(n, -vn);
    const vt = VT.length();
    if (vt > 1e-6) {
      const jt = Math.min(vt * (2 / 7), M.mu * jn);
      VT.divideScalar(vt);
      m.vel.addScaledVector(VT, -jt);
      W0.copy(R).cross(VT).multiplyScalar(-jt / IR);
      m.ang.add(W0);
    }
    if (imp > 0.9) this.emit(m, kin ?? mat, 'surface', mat, imp, m.pos.x - n.x * RADIUS, m.pos.y - n.y * RADIUS, m.pos.z - n.z * RADIUS, n.y, undefined, kin ?? undefined);
  }

  /** bean on bean: two upright capsules (a tumbling one is a ball) */
  private pairs() {
    const ms = this.marbles;
    const D = 2 * BODY_R;
    for (let i = 0; i < ms.length; i++) {
      const a = ms[i];
      if (!a.active || a.kart) continue;
      const ah = a.mode === Mode.Run ? HEAD_UP : 0;
      for (let j = i + 1; j < ms.length; j++) {
        const b = ms[j];
        if (!b.active || ((a.frozen || a.puppet) && (b.frozen || b.puppet))) continue;
        const bh = b.mode === Mode.Run ? HEAD_UP : 0;
        // the nearest points of the two vertical segments
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        if (dx * dx + dz * dz >= D * D) continue;
        let dy = b.pos.y - a.pos.y;
        if (dy > ah) dy -= ah;
        else if (dy < -bh) dy += bh;
        else dy = 0;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= D * D || d2 < 1e-10) continue;
        const d = Math.sqrt(d2);
        N.set(dx / d, dy / d, dz / d);
        const pen = D - d;
        // (a held or remote bean is a wall to this one)
        const fa = a.frozen || a.puppet, fb = b.frozen || b.puppet;
        const wa = fa ? 0 : fb ? 1 : 0.5, wb = fb ? 0 : fa ? 1 : 0.5;
        a.pos.addScaledVector(N, -pen * wa);
        b.pos.addScaledVector(N, pen * wb);
        // coming down on a head: boing. You bounce off to one side, they get squashed for a moment
        {
          const top = N.y < -0.6 ? a : N.y > 0.6 ? b : null;
          if (top && !top.puppet && top.vel.y < -3 && top.mode === Mode.Run) {
            const under = top === a ? b : a;
            const dx = top.pos.x - under.pos.x, dz = top.pos.z - under.pos.z, dl = Math.hypot(dx, dz) || 1;
            top.vel.y = 8.2;
            top.vel.x += (dl > 0.02 ? dx / dl : Math.sin(this.time * 91)) * 2.2;
            top.vel.z += (dl > 0.02 ? dz / dl : Math.cos(this.time * 91)) * 2.2;
            top.groundT = 1;
            top.bounced = true;
            if (!under.puppet) under.heldT = Math.max(under.heldT, 0.35);
          }
        }
        // standing on a head: that's ground
        if (N.y < -0.6 && wa > 0) {
          a.groundT = 0;
          a.groundN.copy(N).negate();
          a.groundVel.copy(b.vel);
        } else if (N.y > 0.6 && wb > 0) {
          b.groundT = 0;
          b.groundN.copy(N);
          b.groundVel.copy(a.vel);
        }
        VC.subVectors(b.vel, a.vel);
        const vn = VC.dot(N);
        if (vn >= 0) continue;
        const imp = -vn;
        const e = imp > 3 ? BUMP.e : 0.1;
        const jn = (1 + e) * imp;
        // (who hit whom: the faster one going in)
        const aFast = a.vel.lengthSq() > b.vel.lengthSq();
        a.vel.addScaledVector(N, -jn * wa);
        b.vel.addScaledVector(N, jn * wb);
        // a dive into someone (or a flying body) bowls them over; an IRON BEAN does it at a walk
        const iron = a.iron !== b.iron && imp > 3.4 ? (a.iron ? a : b) : null;
        if (imp > BUMP.knockAt || iron) {
          const hitter = iron ?? (aFast ? a : b);
          const target = hitter === a ? b : a;
          if (iron || hitter.mode === Mode.Dive || hitter.mode === Mode.Tumble) {
            if (hitter.mode === Mode.Dive || iron) hitter.bonked = true;
            target.hitBy = hitter.id;
            target.hitT = this.time;
            if (target.puppet) this.shoves.push({ target, kind: 'knock', vx: hitter.vel.x * BUMP.puppet, vy: BUMP.up, vz: hitter.vel.z * BUMP.puppet });
            else {
              // (bowled over: sent flying)
              target.vel.x += hitter.vel.x * BUMP.add;
              target.vel.z += hitter.vel.z * BUMP.add;
              target.vel.y += BUMP.up;
              target.knock(BUMP.down);
            }
          }
        }
        if (imp > 1.2) this.emit(a, b, 'glass', Mat.Felt, imp, a.pos.x + N.x * BODY_R, a.pos.y + N.y * BODY_R, a.pos.z + N.z * BODY_R, 0, b);
      }
    }
  }

  private emit(m: Marble, partner: unknown, kind: 'glass' | 'surface', mat: Mat, speed: number, x: number, y: number, z: number, ny: number, b?: Marble, kin?: Kin) {
    // a contact rattling at rest isn't a new knock: one per partner per 70 ms, louder ones always
    const last = m.quiet.get(partner);
    if (last !== undefined && this.time - last < 0.07 && speed < 4) return;
    m.quiet.set(partner, this.time);
    this.hits.push({ kind, mat, speed, x, y, z, ny, a: m, b, kin });
  }
}
const SP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const KP = new THREE.Vector3();
const KQ = new THREE.Quaternion();
const KM = new THREE.Matrix4();
const KL = new THREE.Vector3();
const KO = new THREE.Vector3();
const PADS: number[] = [];
const KN = new THREE.Vector3();
/** how far p is from a collider's surface at time t (its pose is a function of time: a look ahead) */
export function kinDistanceAt(k: Kin, t: number, p: THREE.Vector3) {
  if (k.pose) {
    k.pose(t, KP, KQ);
    KM.compose(KP, KQ, ONE).invert();
  } else KM.copy(k.inv);
  KL.copy(p).applyMatrix4(KM);
  return closestOnShape(k.shape, KL, KO, KN);
}
