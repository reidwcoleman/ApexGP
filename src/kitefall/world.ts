import * as THREE from 'three';
import { G, H, HALF, lerp } from './shared.ts';
import { Island, type PropSpec } from './island.ts';
import { Solids, BOX, CYL, RAMP, type Solid } from './solids.ts';
import { leafOf, MAT, Structure, type Piece, type Mat } from './structure.ts';
import { DAYS, Shade, SUN, U, bakeMaps, dress, loadArrays, patchChunks } from './look.ts';
import { Pool, Still, type Inst } from './pool.ts';
import { Swift } from './swift.ts';
import { Geo } from './geo.ts';
import { pieceGeo } from './piecekit.ts';
import { kit, loadKit } from './kit.ts';
import { PROPS, TREES } from './propkit.ts';
import { SPIN } from './landmarks.ts';
import { HOME } from './homekit.ts';
import { REALM_SPIN } from './realms.ts';
import { Effects } from './effects.ts';
import { Ways } from './ways.ts';
import { Grass, Sky, Terrain, leafGeo, stub, leafMaterial, makeDashes, makeSea, makeStreams } from './nature.ts';

export interface Quality {
  lean: boolean;
  /** draw distance multiplier */
  dist: number;
  shadows: number;
  grass: number;
  grassR: number;
}
export interface Prop extends PropSpec {
  id: number;
  hp: number;
  max: number;
  mat: Mat | null;
  give: number;
  solids: Solid[];
  inst: Inst;
  pool: Pool;
  dead: boolean;
  tree: boolean;
  shake: number;
}
const lin = (c: number): [number, number, number] => [((c >> 16) / 255) ** 2.2, (((c >> 8) & 255) / 255) ** 2.2, ((c & 255) / 255) ** 2.2];

/** how far off walls and roofs turn into their stand-ins on a slower machine (before that machine's shorter sight, q.dist, is taken off it) */
const FAINT = 340;
/** The island standing: land, sea, sky, every building and tree, drawn and collided. */
export class World {
  readonly scene = new THREE.Scene();
  readonly isl: Island;
  readonly solids: Solids;
  readonly built: Structure;
  readonly props: Prop[] = [];
  sky!: Sky;
  ways!: Ways;
  sea!: THREE.Mesh;
  terrain!: Terrain;
  /** everything that stands where it was put */
  readonly still = new Still();
  grass: Grass | null = null;
  readonly sun = new THREE.DirectionalLight(new THREE.Color(1, 0.86, 0.66), 4.1);
  private fill = 1.35;
  private room = 0;
  /** under a roof, eyes get used to the shade: everything is a little lighter for as long as whoever's watched is indoors */
  indoors(on: boolean, dt: number) {
    const to = on ? 1 : 0;
    if (Math.abs(to - this.room) < 0.004) return;
    this.room += (to - this.room) * Math.min(1, dt * 3.5);
    this.hemi.intensity = this.fill * (1 + this.room * 0.5);
  }
  readonly hemi = new THREE.HemisphereLight(new THREE.Color(0.6, 0.76, 1), new THREE.Color(0.62, 0.5, 0.36), 1.35);
  paint!: THREE.MeshStandardMaterial;
  /** for what is far off, and for what is going up or coming down */
  plain!: THREE.MeshLambertMaterial;
  fresh!: THREE.MeshStandardMaterial;
  private pools: Pool[] = [];
  private pieceP = new Map<string, Pool>();
  private propP = new Map<string, Pool>();
  private sails: THREE.Object3D[] = [];
  effects!: Effects;
  swift: Swift | null = null;
  private due: Pool[] = [];
  private reachN = -1;
  private reachM = 0;
  private farthest() { if (this.reachN !== this.pools.length) (this.reachN = this.pools.length), (this.reachM = this.pools.reduce((m, p) => Math.max(m, p.reach), 0)); return this.reachM; }
  private frustum = new THREE.Frustum();
  private tick = 0;
  q: Quality;

  constructor(q: Quality, isl?: Island | null, seed = 7) {
    this.q = q;
    patchChunks();
    if (q.lean) {
      // what's hidden needn't be told where it is until it shows again
      this.scene.updateMatrixWorld = () => { for (const c of this.scene.children) if (c.visible) c.updateMatrixWorld(); };
    }
    Pool.begin((this.swift = q.lean ? new Swift(this.scene) : null));
    this.isl = isl ?? new Island(seed);
    this.solids = new Solids(this.isl);
    this.built = new Structure(this.solids);
  }

  async load(r: THREE.WebGLRenderer, base: string, step: (f: number, s: string) => void) {
    step(0.1, 'Painting the island');
    const parts = loadKit(base);
    await loadArrays(base, this.q.lean ? 2 : 4, this.q.lean);
    bakeMaps(this.isl);
    this.hour(0, true);
    this.sky = new Sky(r, this.q.lean ? 256 : 512);
    this.scene.add(this.sky.mesh);
    this.scene.environment = this.sky.env;
    this.scene.environmentIntensity = 0.42;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    const s = this.sun.shadow;
    this.sun.castShadow = this.q.shadows > 0;
    if (this.q.shadows) {
      s.mapSize.set(this.q.shadows, this.q.shadows);
      const R = 46;
      Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 });
      s.bias = -0.0009;
      s.normalBias = 0.045;
      s.radius = 2.2;
    }
    U.uNear.value = this.q.shadows ? 1 : 0;
    this.hour(0, true);
    const sway = 'transformed.xz += uWind * sin( uTime * 2.6 + position.x * 2.0 + position.y ) * 0.06 * aMat.y * max( 0.3, abs( position.x ) );';
    this.paint = dress(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { paint: true, state: true, key: 'paint', vert: sway });
    // from a way off nothing painted has any shine to speak of
    this.plain = dress(new THREE.MeshLambertMaterial(), { paint: true, state: true, key: 'plain', vert: sway });
    const CUT = `
        // what hangs on a wall or stands about, thin enough to look past, fades when it's right in front of the eye. Walls never do
        float cj = vMat.x - lay;
        if ( cj > 0.12 ) {
          vec3 ce = vW - cameraPosition; float ca = dot( ce, uCutDir ), cr = length( ce - uCutDir * ca ), cn = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) );
          float ck = 1.0 - smoothstep( 0.55, 1.05, length( ce ) );
          if ( uCutNear > 0.01 ) ck = max( ck, ( 1.0 - smoothstep( uCutNear - 0.25, uCutNear, ca ) ) * ( 1.0 - smoothstep( 0.35, 0.6, cr ) ) );
          if ( ck > cn ) discard;
        }`, cutHead = 'uniform vec3 uCutDir; uniform float uCutNear;';
    this.open = dress(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { paint: true, state: true, key: 'open', vert: sway, fragHead: cutHead, frag: CUT });
    this.fresh = dress(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
      paint: true, state: true, key: 'fresh',
      vert: sway,
      fragHead: cutHead,
      frag: CUT + `
        if ( vTint.a < 0.999 ) {
          // going up: it fills in from the bottom, its edge still glowing
          float f = texture( uTexC, vec3( vUvm * 0.9, 3.0 ) ).g; float e = vTint.a * 1.5 - f;
          if ( vTint.a >= 0.0 && e < 0.0 ) discard;
          if ( vTint.a >= 0.0 ) totalEmissiveRadiance += vec3( 1.0, 0.55, 0.2 ) * smoothstep( 0.16, 0.0, e ) * 2.4;
          // knocked about: cracks open and darken
          if ( vTint.a < 0.0 ) { float dm = - vTint.a; float cr = texture( uTexC, vec3( vUvm * 0.35, 1.0 ) ).g * 0.6 + texture( uTexC, vec3( vUvm * 1.3, 18.0 ) ).g * 0.4; float k = smoothstep( dm * 0.52 + 0.16, dm * 0.52 + 0.1, cr ); diffuseColor.rgb *= mix( 1.0, 0.22, k ); if ( k > 0.9 && dm > 0.62 && cr < dm * 0.5 - 0.06 ) discard; }
        }`,
    });
    await parts;
    step(0.25, 'Shaping the island');
    this.terrain = new Terrain(this.isl.h, this.q.lean);
    this.scene.add(this.still);
    // (what isn't shown needn't know where it is)
    const all = this.scene;
    all.updateMatrixWorld = (f?: boolean) => { for (const c of all.children) if (c.visible) c.updateMatrixWorld(f); };
    this.scene.add(this.terrain.group);
    this.sea = makeSea(this.sky);
    this.scene.add(this.sea);
    const brooks = makeStreams(this.isl, this.sky);
    if (brooks) this.scene.add(brooks);
    this.scene.add(makeDashes(this.isl));
    if (this.q.grass > 0) {
      this.grass = new Grass(this.q.grass, this.q.grassR);
      for (const m of this.grass.meshes) this.scene.add(m);
    }
    await frame();
    step(0.4, 'Planting the trees');
    const shade = (this.shade = new Shade(this.isl));
    this.plant(shade);
    this.dressRooms();
    for (const [x, y, z, a, h, b] of this.isl.blocks) this.solids.add(BOX, x - a, y, z - b, x + a, y + h, z + b, null);
    this.effects = new Effects(this.isl);
    this.scene.add(this.effects.group);
    if (brooks) this.effects.more.push(brooks);
    await frame();
    step(0.6, 'Building the towns');
    this.built.onAdd = (p) => this.showPiece(p);
    this.built.onChange = (p) => this.stain(p);
    this.built.onDoor = (p) => this.turnDoor(p);
    this.built.onGone = (p) => {
      this.hidePiece(p);
      if (p.dead && p.static) { for (const q of this.held.get(p.key) ?? []) this.fellProp(q); for (const q of this.trimOn.get(p.key) ?? []) if (q.inst.on) q.pool.remove(q.inst), this.bare.push(q); }
    };
    this.built.seed(this.isl.pieces);
    for (const p of this.isl.pieces) {
      const x = p.i * G - HALF, z = p.k * G - HALF, y = p.j * H;
      if (p.kind === 'floor' || p.kind === 'ramp' || p.kind === 'cone') shade.rect(x, z, x + G, z + G, p.kind === 'ramp' && p.v !== 'stair' ? y + H * 0.5 : p.kind === 'cone' ? y + H * 0.5 : y, !(p.kind === 'ramp' && p.v === 'stair') );
      else if (p.kind === 'wall' && p.v !== 'half') shade.rect(p.rot ? x - 0.5 : x, p.rot ? z : z - 0.5, p.rot ? x + 0.5 : x + G, p.rot ? z + G : z + 0.5, y + H, false);
    }
    this.ways = new Ways(this.isl, this.solids);
    const lines = new THREE.Mesh(this.ways.geo(), this.paint);
    lines.castShadow = true;
    lines.frustumCulled = false;
    this.scene.add(lines);
    shade.bake();
    await frame();
  }

  shade!: Shade;
  day = -1;
  /** set the hour: where the sun stands, every colour that follows from it, and the long shadows */
  hour(n: number, first = false) {
    const d = DAYS[n];
    if (n === this.day && !first) return;
    const moved = this.day !== n;
    this.day = n;
    SUN.set(...d.sun).normalize();
    this.sun.color.setRGB(d.light[0], d.light[1], d.light[2]);
    this.sun.intensity = d.power;
    this.hemi.color.setRGB(d.hemi[0], d.hemi[1], d.hemi[2]);
    this.hemi.groundColor.setRGB(d.land[0], d.land[1], d.land[2]);
    this.fill = d.fill;
    this.hemi.intensity = d.fill * (1 + this.room * 0.5);
    this.scene.environmentIntensity = d.env;
    U.uFog.value.x = d.fog;
    U.uFogCol.value.setRGB(d.fogCol[0], d.fogCol[1], d.fogCol[2]);
    U.uFogSun.value.setRGB(d.fogSun[0], d.fogSun[1], d.fogSun[2]);
    U.kH.value.fromArray(d.hor);
    U.kM.value.fromArray(d.mid);
    U.kZ.value.fromArray(d.zen);
    U.kG.value.fromArray(d.haze);
    U.kL.value.fromArray(d.lit);
    U.kD.value.fromArray(d.dim);
    U.kS.value.fromArray(d.disc);
    const sky = (n: number) => d.mid[n] * 0.48 + d.hor[n] * 0.3 + d.zen[n] * 0.12 + d.lit[n] * 0.1;
    U.kUp.value.set(sky(0), sky(1), sky(2)).multiplyScalar(d.env);
    U.kDn.value.set(d.hor[0] + d.haze[0], d.hor[1] + d.haze[1], d.hor[2] + d.haze[2]).multiplyScalar(d.env * 0.42);
    U.kCover.value = d.cover;
    U.kGlow.value = d.glow;
    U.kNight.value = n === 4 ? 1 : 0;
    if (first || !moved) return;
    this.sky.repaint();
    this.scene.environment = this.sky.env;
    this.shade.landTop = null;
    this.shade.bake();
    this.force = true;
  }
  // ------------------------------------------------------------------------------- pieces
  private poolOf(p: Piece): Pool {
    const side = p.kind === 'wall' ? p.side ?? 0 : 0, alt = p.alt ?? -1, k = `${p.kind}|${p.skin}|${p.v}|${side}|${alt}`;
    let q = this.pieceP.get(k);
    if (!q) {
      const far = this.q.lean ? (p.kind === 'ramp' ? 50 : 32) : 36, jut = (g: Geo) => (p.kind === 'wall' ? g.juts(0.27) : g).build(true), a = jut(pieceGeo(p.kind, p.skin, p.v, 0, side, alt)), b = jut(pieceGeo(p.kind, p.skin, p.v, 1, side, alt)), inside = p.v === 'stair', faint = this.q.lean && alt < 0 && !inside ? World.faint(b, p.kind, p.v) : null;
      if (alt < 0) q = new Pool(this.still, [[{ geo: a, mat: this.paint, alt: this.fresh, far: inside ? 26 : 44, shadow: true }], [{ geo: b, mat: this.plain, alt: this.fresh, far: inside ? 70 : faint ? FAINT : 900, shadow: true }], ...(faint ? [[{ geo: faint, mat: this.plain, alt: this.fresh, far: 900, faint: true }]] : [])], 64);
      else {
        // a house's wall: its own dress close to, and one shape for all of its sort from further off
        q = new Pool(this.still, [[{ geo: World.shaded(a, b), mat: this.paint, alt: this.fresh, far, shadow: true }]], 16);
        const plain = p.kind === 'wall' ? (p.v === 'window' ? (alt & 7) === 3 ? alt & 63 : alt & 56 : p.v === 'shop' ? alt & 24 : alt & 32) : alt, fk = `far|${p.kind}|${p.skin}|${p.v}|${side}|${plain}`;
        let t = this.pieceP.get(fk);
        if (!t) {
          const g = pieceGeo(p.kind, p.skin, p.v, 1, side, plain).build(true), faint = this.q.lean ? World.faint(g, p.kind, p.v) : null;
          t = new Pool(this.still, [[{ geo: g, mat: this.plain, alt: this.fresh, far: faint ? FAINT : 900, shadow: true }], ...(faint ? [[{ geo: faint, mat: this.plain, alt: this.fresh, far: 900, faint: true }]] : [])], 64);
          t.from = far;
          this.pieceP.set(fk, t);
          this.pools.push(t);
        }
        q.twin = t;
      }
      this.pieceP.set(k, q);
      this.pools.push(q);
    }
    return q;
  }
  /**
   * A wall, a floor or a slope of roof as it is from a street or more away: its two faces, each in the colour everything on that side comes to (its beams, its
   * windows, what glows), and nothing else. Null for a shape that wouldn't be the same, or that's nothing much already
   */
  /** the same shape with every corner drawn to the nearest of a coarse grid, and what that flattens thrown away: for things hundreds of metres off */
  private static crude(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry | null {
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), C = g.getAttribute('aCol'), I = g.index!, at = new Map<string, number>(), to = new Int32Array(P.count), sum: number[][] = [], first: number[] = [];
    for (let i = 0; i < P.count; i++) {
      // (corners are joined only with others of their own colour that face the same way)
      const face = [N.getX(i), N.getY(i), N.getZ(i)], m = face.reduce((b, v, k) => (Math.abs(v) > Math.abs(face[b]) ? k : b), 0), k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v / cell)).join() + '|' + m + (face[m] < 0) + [0, 1, 2].map((q) => Math.round(C.getComponent(i, q) * 6)).join();
      let n = at.get(k);
      if (n === undefined) at.set(k, (n = sum.length)), sum.push([0, 0, 0, 0]), first.push(i);
      const s = sum[n]; (s[0] += P.getX(i)), (s[1] += P.getY(i)), (s[2] += P.getZ(i)), s[3]++;
      to[i] = n;
    }
    const idx: number[] = [], had = new Set<string>();
    for (let i = 0; i < I.count; i += 3) {
      const [a, b, c] = [to[I.getX(i)], to[I.getX(i + 1)], to[I.getX(i + 2)]], k = [a, b, c].sort((x, y) => x - y).join();
      if (a === b || b === c || a === c || had.has(k)) continue;
      had.add(k), idx.push(a, b, c);
    }
    if (idx.length > I.count * 0.7 || !idx.length) return null;
    const o = new THREE.BufferGeometry(), pos = new Float32Array(sum.length * 3);
    sum.forEach((s, n) => { for (let k = 0; k < 3; k++) pos[n * 3 + k] = s[k] / s[3]; });
    for (const [name, A] of Object.entries(g.attributes)) {
      if (name === 'position') { o.setAttribute(name, new THREE.BufferAttribute(pos, 3)); continue; }
      const from = A.array as Float32Array, z = A.itemSize, arr = new (from.constructor as Float32ArrayConstructor)(sum.length * z);
      first.forEach((i, n) => { for (let k = 0; k < z; k++) arr[n * z + k] = from[i * z + k]; });
      o.setAttribute(name, (A as unknown as { isFloat16BufferAttribute?: boolean }).isFloat16BufferAttribute ? new THREE.Float16BufferAttribute(arr as unknown as Uint16Array, z) : new THREE.BufferAttribute(arr, z, A.normalized));
    }
    o.setIndex(idx);
    o.computeBoundingSphere(), o.computeBoundingBox();
    return o;
  }
  private static faint(g: THREE.BufferGeometry, kind: string, v: string): THREE.BufferGeometry | null {
    const P = g.getAttribute('position'), C = g.getAttribute('aCol'), A = g.getAttribute('aMat'), I = g.index!, half = THREE.DataUtils.fromHalfFloat, mat = A.array as Uint16Array;
    if (I.count / 3 < 24) return null;
    const wall = kind === 'wall' && ['solid', 'window', 'door', 'arch', 'shop', 'gableL', 'gableR', 'half', 'crenel'].includes(v), slope = kind === 'ramp' && (v === 'roof' || v === 'eave' || v === 'solid'), flat = kind === 'floor' && v === 'solid';
    if (!wall && !slope && !flat) return null;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), up = wall ? 2 : 1;
    const S = [0, 1].map(() => ({ w: 0, c: [0, 0, 0, 0], m: [0, 0, 0], at: 0, lay: new Map<number, number>() }));
    let top = 0, lo = 9, hi = -9;
    // (how high it stands at each end, for the slopes)
    const end = [0, 0], many = [0, 0];
    for (let i = 0; i < P.count; i++) { top = Math.max(top, P.getY(i)); if (P.getY(i) < 3.4) (lo = Math.min(lo, P.getY(i))), (hi = Math.max(hi, P.getY(i))); const z = P.getZ(i); if (slope && (z < 0.3 || z > 3.7)) { const e = z < 2 ? 0 : 1; end[e] += P.getY(i); many[e]++; } }
    for (let i = 0; i < I.count; i += 3) {
      const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
      a.fromBufferAttribute(P, t[0]), b.fromBufferAttribute(P, t[1]), c.fromBufferAttribute(P, t[2]);
      n.crossVectors(b.sub(a), c.sub(a));
      const f = n.getComponent(up), w = Math.abs(f) / 2;
      if (w < 1e-5 || Math.abs(f) < n.length() * 0.3) continue;
      const s = S[f > 0 ? 0 : 1], l = Math.floor(half(mat[t[0] * 4]) + 0.5);
      s.w += w; s.at += (a.getComponent(up) + (b.getComponent(up) + c.getComponent(up)) / 3) * w; s.lay.set(l, (s.lay.get(l) ?? 0) + w);
      for (const q of t) { for (let k = 0; k < 3; k++) s.c[k] += (Math.pow(C.getComponent(q, k), 2.2) * w) / 3; s.c[3] += (C.getComponent(q, 3) * w) / 3; for (let k = 0; k < 3; k++) s.m[k] += (half(mat[q * 4 + k + 1]) * w) / 3; }
    }
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], mt: number[] = [], idx: number[] = [];
    const face = (s: (typeof S)[0], q: number[][], N: number[]) => {
      if (s.w < 0.5) return;
      const o = pos.length / 3, l = [...s.lay].sort((x, y) => y[1] - x[1])[0][0];
      for (const e of q) pos.push(...e), nor.push(N[0] * 127, N[1] * 127, N[2] * 127, 0), uv.push(wall ? e[0] : e[0], wall ? e[1] : e[2]), col.push(...[0, 1, 2].map((k) => Math.round(Math.pow(s.c[k] / s.w, 1 / 2.2) * 255)), Math.round((s.c[3] / s.w) * 255)), mt.push(l, 0, s.m[1] / s.w, s.m[2] / s.w);
      for (let k = 2; k < q.length; k++) idx.push(o, o + k - 1, o + k);
    };
    if (wall) {
      const h = v === 'half' || v === 'crenel' ? hi : 3.2, out = (z: number) => (v === 'gableL' ? [[0, 0, z], [4, 0, z], [4, 3.2, z]] : v === 'gableR' ? [[0, 0, z], [4, 0, z], [0, 3.2, z]] : [[0, 0, z], [4, 0, z], [4, h, z], [0, h, z]]);
      face(S[0], out(Math.min(0.2, S[0].at / S[0].w || 0)), [0, 0, 1]);
      face(S[1], out(Math.max(-0.2, S[1].at / S[1].w || 0)).reverse(), [0, 0, -1]);
    } else {
      const y0 = slope ? end[0] / Math.max(1, many[0]) : 0, y1 = slope ? end[1] / Math.max(1, many[1]) : 0, d = slope ? 0.06 : 0, l = Math.hypot(4, y1 - y0), N = [0, 4 / l, -(y1 - y0) / l];
      const q = (e: number) => (slope ? [[0, y0 + e, 0], [0, y1 + e, 4], [4, y1 + e, 4], [4, y0 + e, 0]] : [[0, hi, 0], [0, hi, 4], [4, hi, 4], [4, hi, 0]].map(([x, , z]) => [x, e > 0 ? hi : lo, z]));
      face(S[0], q(d || 1), N);
      face(S[1], q(-(d || 1)).reverse(), N.map((e) => -e));
    }
    if (!idx.length) return null;
    const o = new THREE.BufferGeometry(), H16 = THREE.DataUtils.toHalfFloat;
    o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true));
    o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    o.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(col), 4, true));
    o.setAttribute('aMat', new THREE.Float16BufferAttribute(new Uint16Array(mt.map(H16)), 4));
    o.setIndex(idx);
    o.computeBoundingSphere();
    void top;
    return o;
  }
  /** the detailed shape, which throws the shadow of the plain one: nobody can tell, and it's a tenth of the work */
  private static shaded(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
    const n = a.getAttribute('position').count, i = a.index!.count, j = b.index!.count, g = new THREE.BufferGeometry(), ix = new (n + b.getAttribute('position').count > 65535 ? Uint32Array : Uint16Array)(i + j);
    for (const k of Object.keys(a.attributes)) {
      const p = a.getAttribute(k) as THREE.BufferAttribute, q = b.getAttribute(k) as THREE.BufferAttribute, d = new (p.array.constructor as Float32ArrayConstructor)(p.array.length + q.array.length);
      d.set(p.array), d.set(q.array, p.array.length);
      const t = p.clone();
      t.array = d;
      (t as { count: number }).count = d.length / p.itemSize;
      g.setAttribute(k, t);
    }
    ix.set(a.index!.array);
    for (let k = 0; k < j; k++) ix[i + k] = b.index!.array[k] + n;
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.setDrawRange(0, i);
    g.userData.shadow = [i, j];
    g.boundingSphere = a.boundingSphere;
    return g;
  }
  static pieceMatrix(kind: string, i: number, j: number, k: number, rot: number, out = new THREE.Matrix4()): THREE.Matrix4 {
    const x = i * G - HALF, y = j * H, z = k * G - HALF;
    if (kind === 'wall') return rot & 1 ? out.makeRotationY(-Math.PI / 2).setPosition(x, y, z) : out.makeTranslation(x, y, z);
    if (kind !== 'ramp') return out.makeTranslation(x, y, z);
    const c = G / 2;
    return out.makeTranslation(x + c, y, z + c).multiply(new THREE.Matrix4().makeRotationY((rot * Math.PI) / 2)).multiply(new THREE.Matrix4().makeTranslation(-c, 0, -c));
  }
  private showPiece(p: Piece) {
    const q = this.poolOf(p), t = lin(p.tint);
    const inst = q.add(World.pieceMatrix(p.kind, p.i, p.j, p.k, p.rot), 3.4, [t[0], t[1], t[2], p.up < 1 ? p.up : 1]);
    const c = G / 2;
    q.move(inst, p.i * G - HALF + (p.kind === 'wall' && p.rot ? 0 : c), inst.y + H / 2, p.k * G - HALF + (p.kind === 'wall' && !p.rot ? 0 : c));
    const slot: { q: Pool; inst: Inst; q2?: Pool; foot?: Inst } = { q, inst };
    if (p.foot) {
      slot.q2 = this.poolOf({ ...p, v: 'solid', alt: undefined });
      slot.foot = slot.q2.add(World.pieceMatrix('wall', p.i, p.j - 1, p.k, p.rot), 3.4, inst.tint);
      slot.q2.move(slot.foot, inst.x, inst.y - H, inst.z);
    }
    p.slot = slot;
    this.stain(p);
    this.hang(p);
  }
  private stain(p: Piece) {
    const s = p.slot as { inst: Inst } | null;
    if (!s) return;
    // it springs up in under half a second, whatever it's made of; its strength comes in behind
    const seen = p.up < 1 ? (p.up / p.rate) * 2.4 : 1, strong = p.up < 1 ? MAT[p.mat].start + p.up * (p.max - MAT[p.mat].start) : p.max;
    (p.slot as { q: Pool }).q.dirty = true;
    s.inst.tint[3] = seen < 1 ? Math.max(0.02, seen) : p.hp < strong * 0.97 ? -(1 - p.hp / strong) : 1;
  }
  private hidePiece(p: Piece) {
    const s = p.slot as { q: Pool; inst: Inst; q2?: Pool; foot?: Inst } | null;
    if (s) s.q.remove(s.inst);
    if (s?.foot) s.q2!.remove(s.foot);
    p.slot = null;
    const d = this.doors.get(p);
    if (d) d.q.remove(d.inst), this.doors.delete(p), this.moving.delete(p);
  }
  // ------------------------------------------------------------------------------- doors
  private doors = new Map<Piece, { q: Pool; inst: Inst; a: number; w: number; x: number }>();
  private moving = new Set<Piece>();
  private hang(p: Piece) {
    const l = leafOf(p);
    if (!l) return;
    const w = l[2] - l[0], skin = p.skin[0] === 'b' && p.skin !== 'brick' ? p.skin : 'house', k = `leaf|${skin}|${w.toFixed(3)}`;
    let q = this.pieceP.get(k);
    if (!q) {
      q = new Pool(this.still, [[{ geo: pieceGeo('leaf', skin, w.toFixed(3), 0).juts(0.001).build(), mat: this.paint, alt: this.fresh, far: 34, shadow: true }], [{ geo: pieceGeo('leaf', skin, w.toFixed(3), 1).build(), mat: this.plain, alt: this.fresh, far: 260, shadow: true }]], 64);
      this.pieceP.set(k, q);
      this.pools.push(q);
    }
    const t = lin([0x2f6f7c, 0xb8483a, 0x4f7a4a, 0xc98a2a, 0x4f5f8c][(p.i * 7 + p.k * 3) % 5]), inst = q.add(new THREE.Matrix4(), 1.6, [t[0], t[1], t[2], 1]);
    this.doors.set(p, { q, inst, a: p.open ? 1 : 0, w, x: l[0] });
    this.swung(p);
  }
  private swung(p: Piece) {
    const d = this.doors.get(p)!, m = World.pieceMatrix('wall', p.i, p.j, p.k, p.rot).multiply(new THREE.Matrix4().makeTranslation(d.x, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(d.a * 1.72));
    d.inst.m.set(m.elements);
    d.q.move(d.inst, m.elements[12], m.elements[13] + 1, m.elements[14]);
  }
  private turnDoor(p: Piece) {
    if (this.doors.has(p)) this.moving.add(p);
  }
  swingDoors(dt: number) {
    for (const p of this.moving) {
      const d = this.doors.get(p), to = p.open ? 1 : 0;
      if (!d) { this.moving.delete(p); continue; }
      d.a += Math.sign(to - d.a) * Math.min(Math.abs(to - d.a), dt * 5);
      this.swung(p);
      if (d.a === to) this.moving.delete(p);
    }
  }

  // ------------------------------------------------------------------------------- linings, floors, curtains, what hangs
  private trimOn = new Map<string, { inst: Inst; pool: Pool }[]>();
  /** what has come down with its wall this match */
  private bare: { inst: Inst; pool: Pool }[] = [];
  private dressRooms() {
    const pools = new Map<string, Pool>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), k = this.q.lean ? 0.75 : 1;
    for (const s of this.isl.trims) {
      let q = pools.get(s.t);
      if (!q) {
        const def = PROPS[s.t], big = /^(lin|fl|curt)/.test(s.t), g = [0, 1].map((l) => { const e = new Geo(); if (def) def.make(e, l); else kit(e, s.t, l); return (/^(lin|fl)/.test(s.t) ? e : e.juts()).build(true); });
        // (walls and floors are plain from across a street; small things simply aren't there)
        q = new Pool(this.still, big && g[1].index!.count ? [[{ geo: g[0], mat: this.paint, far: 10 * k }], [{ geo: g[0], mat: this.plain, far: 17 }], [{ geo: g[1], mat: this.plain, far: 30 * k }]] : [[{ geo: g[0], mat: this.paint, far: 14 * k }]], 32);
        pools.set(s.t, q);
        this.pools.push(q);
      }
      Q.setFromAxisAngle(up, s.yaw);
      const t = lin(s.tint), e = { inst: q.add(M.compose(new THREE.Vector3(s.x, s.y, s.z), Q, one), 3.4, [t[0], t[1], t[2], 1]), pool: q };
      (this.trimOn.get(s.on!) ?? this.trimOn.set(s.on!, []).get(s.on!)!).push(e);
    }
  }

  // ------------------------------------------------------------------------------- props
  private plant(shade: Shade) {
    const trunkMat = this.paint, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let id = 1;
    const far = this.q.lean ? 0.7 : 1;
    for (const s of this.isl.props) {
      const tree = TREES[s.t], kind = s.t === 'rock' && s.x * 7.3 % 1 > 0.5 ? 'rock2' : s.t, def = PROPS[kind];
      if (!tree && !def) continue;
      let q = this.propP.get(kind);
      if (!q) {
        if (tree) {
          const tg = [0, 1].map((l) => { const g = new Geo(); tree.trunk(g, l); return g.juts(1e-6).build(); });
          const lg = [0, 1, 2].map((l) => leafGeo(tree, l)), lm = leafMaterial(), b = s.t === 'bush';
          q = new Pool(this.still, b
            ? [[{ geo: lg[0], mat: lm, far: 34, shadow: true }], [{ geo: lg[2], mat: lm, far: 130 * far }]]
            : [[{ geo: tg[0], mat: trunkMat, far: 44, shadow: true }, { geo: lg[0], mat: lm, far: 44, shadow: true }], [{ geo: tg[1], mat: this.plain, far: 120 * far, shadow: true }, { geo: lg[1], mat: lm, far: 120 * far, shadow: true }], ...(this.q.lean ? [[{ geo: stub(tg[1]), mat: this.plain, far: FAINT }, { geo: lg[2], mat: lm, far: FAINT }], [{ geo: stub(tg[1]), mat: this.plain, far: 1100, faint: true }, { geo: leafGeo(tree, 3), mat: lm, far: 1100 }]] : [[{ geo: tg[1], mat: this.plain, far: 1100 }, { geo: lg[2], mat: lm, far: 1100 }]])], 256);
        } else {
          const g = [0, 1].map((l) => { const k = new Geo(); def.make(k, l); return k.juts().build(true); });
          const near = def.r > 6 ? (this.q.lean ? 90 : 150) : Math.min(40, def.far * 0.5);
          // (what stands indoors is out of the sun, and out of sight from any way off)
          // (a slower machine has a cruder copy of the great things, for when they stand across the island)
          const crude = this.q.lean && def.r > 4 && def.far > FAINT + 60 && g[1].index!.count > 1500 ? World.crude(g[1], Math.min(1.5, Math.max(0.5, def.r / 14))) : null;
          if (HOME[kind]) q = new Pool(this.still, g[1].index!.count ? [[{ geo: g[0], mat: this.paint, far: 12 }], [{ geo: g[1], mat: this.plain, far: def.far }]] : [[{ geo: g[0], mat: this.paint, far: 18 }]], 32);
          else q = new Pool(this.still, [[{ geo: g[1].index!.count && g[1].index!.count < g[0].index!.count * 0.7 ? World.shaded(g[0], g[1]) : g[0], mat: this.paint, far: near, shadow: true }], [{ geo: g[1], mat: this.plain, far: crude ? FAINT : def.far, shadow: def.far > 60 }], ...(crude ? [[{ geo: crude, mat: this.plain, far: def.far }]] : [])], 32);
        }
        this.propP.set(kind, q);
        this.pools.push(q);
      }
      Q.setFromAxisAngle(up, s.yaw);
      M.compose(new THREE.Vector3(s.x, s.y, s.z), Q, new THREE.Vector3(s.s, s.s, s.s));
      const t = lin(s.tint), v = tree ? 0.92 + ((id * 37) % 17) / 100 : 1;
      const inst = q.add(M, (tree ? 7 : def.r) * s.s, tree ? [((s.tint >> 16) / 255) * v, (((s.tint >> 8) & 255) / 255) * v, ((s.tint & 255) / 255) * v, 1] : [t[0], t[1], t[2], 1]);
      if (tree) inst.y += 4 * s.s;
      const p: Prop = { ...s, id: id++, hp: 0, max: 0, mat: tree ? 'wood' : def.mat, give: tree ? (s.t === 'bush' ? 4 : 34) : def.give, solids: [], inst, pool: q, dead: false, tree: !!tree, shake: 0 };
      p.hp = p.max = (tree ? tree.hp : def.hp) * (tree || s.t === 'rock' ? lerp(0.7, 1.1, Math.min(1, s.s)) : 1);
      if (tree) {
        if (tree.colR) p.solids.push(this.solids.add(CYL, s.x - tree.colR * s.s, s.y - 1, s.z - tree.colR * s.s, s.x + tree.colR * s.s, s.y + tree.colH * s.s, s.z + tree.colR * s.s, p));
        else p.solids.push(this.solids.add(CYL, s.x - 0.6 * s.s, s.y, s.z - 0.6 * s.s, s.x + 0.6 * s.s, s.y + 0.9 * s.s, s.z + 0.6 * s.s, p, 0, true));
        const c = tree.crown[0];
        shade.disc(s.x + (c[0] * Math.cos(s.yaw) + c[2] * Math.sin(s.yaw)) * s.s, s.z + (c[2] * Math.cos(s.yaw) - c[0] * Math.sin(s.yaw)) * s.s, tree.shade[0] * s.s, s.y + tree.shade[1] * s.s, tree.shade[2]);
      } else {
        const c = Math.cos(s.yaw), n = Math.sin(s.yaw), sw = Math.abs(n) > 0.7;
        for (const [k, x, y, z, rx, h, rz, dir] of def.col) {
          const wx = s.x + (x * c + z * n) * s.s, wz = s.z + (z * c - x * n) * s.s, a = (sw && k < 3 ? rz : rx) * s.s, b = (k < 3 ? (sw ? rx : rz) : rx) * s.s;
          p.solids.push(this.solids.add(k === 0 ? BOX : k === 1 ? RAMP : CYL, wx - a, s.y + y * s.s, wz - b, wx + a, s.y + (y + h) * s.s, wz + b, p, k === 1 ? (dir + Math.round(s.yaw / (Math.PI / 2)) + 8) % 4 : 0));
        }
        if (def.shade) shade.disc(s.x, s.z, def.shade[0], s.y + def.shade[1], 0.3);
        else if (s.t === 'rock' && s.s > 1) shade.disc(s.x, s.z, s.s, s.y + s.s * 0.9, 0.3);
      }
      if (s.on) (this.held.get(s.on) ?? this.held.set(s.on, []).get(s.on)!).push(p);
      if (s.t === 'mill') this.sail(s);
      if (SPIN[s.t] || REALM_SPIN[s.t]) this.spin(s);
      this.props.push(p);
    }
  }
  private spin(s: PropSpec) {
    const S = SPIN[s.t] ?? REALM_SPIN[s.t], g = new Geo();
    S.make(g);
    const geo = g.build(), n = geo.getAttribute('position').count;
    geo.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
    const m = new THREE.Mesh(geo, this.paint), o = new THREE.Group();
    m.position.set(0, S.y, S.z);
    m.castShadow = true;
    o.add(m);
    o.position.set(s.x, s.y, s.z);
    o.rotation.y = s.yaw;
    o.scale.setScalar(s.s);
    this.spins.push({ m, axis: S.axis, v: S.v });
    this.scene.add(o);
  }
  private spins: { m: THREE.Mesh; axis: 'x' | 'y' | 'z'; v: number }[] = [];
  private sail(s: PropSpec) {
    const g = new Geo();
    for (let n = 0; n < 4; n++) {
      g.at(0, 0, 0, 0, 0, (n * Math.PI) / 2).box(-0.09, 0, -0.06, 0.09, 6.2, 0.06, { l: 'wood', c: 0x8a6141, b: 0.02 });
      g.box(0.1, 1.0, -0.02, 1.35, 6.0, 0.02, { l: 'cloth', c: n % 2 ? 0xf4ead2 : 0xe98a4d });
      for (let q = 0; q < 6; q++) g.box(0.05, 1 + q, -0.05, 1.4, 1.07 + q, 0.05, { l: 'wood', c: 0x8a6141 });
      g.box(1.33, 1, -0.05, 1.41, 6.07, 0.05, { l: 'wood', c: 0x8a6141 }).end();
    }
    g.ball(0, 0, 0.1, 0.35, 2, { l: 'plain', c: 0xc9794a, metal: 0.6 });
    const geo = g.build(), n = geo.getAttribute('position').count;
    geo.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
    const m = new THREE.Mesh(geo, this.paint), o = new THREE.Group();
    m.position.set(0, 8.9, 3.05);
    m.castShadow = true;
    m.name = 'sail';
    o.add(m);
    o.position.set(s.x, s.y, s.z);
    o.rotation.y = s.yaw;
    this.sails.push(o);
    this.scene.add(o);
  }
  hurtProp(p: Prop, d: number): boolean {
    if (p.dead) return false;
    p.hp -= d;
    p.shake = 1;
    if (p.hp > 0) return false;
    this.fellProp(p);
    return true;
  }
  fellProp(p: Prop) {
    if (p.dead) return;
    p.dead = true;
    p.pool.remove(p.inst);
    for (const s of p.solids) this.solids.remove(s);
  }

  /** stand everything back up for another match */
  reset() {
    this.built.reset();
    for (const q of this.bare.splice(0)) q.pool.back(q.inst);
    for (const p of this.props) {
      p.hp = p.max;
      if (!p.dead) continue;
      p.dead = false;
      p.pool.back(p.inst);
      p.pool.dirty = true;
      p.inst.on = true;
      for (const s of p.solids) this.solids.put(s);
    }
    this.force = true;
  }

  // ------------------------------------------------------------------------------- every frame
  update(dt: number, t: number, cam: THREE.PerspectiveCamera, focus: THREE.Vector3) {
    U.uTime.value = t;
    U.uBody.value.copy(focus);
    this.sea.position.set(cam.position.x, 0, cam.position.z);
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.swingDoors(dt);
    for (const o of this.spins) o.m.rotation[o.axis] = t * o.v;
    for (const o of this.sails) o.children[0].rotation.z = t * 0.55 + o.position.x;
    if (this.sun.castShadow) {
      // the shadow map sits ahead of the camera, on whole texels so edges don't crawl
      const f = new THREE.Vector3();
      cam.getWorldDirection(f).setY(0).normalize();
      const c = new THREE.Vector3().copy(cam.position).addScaledVector(f, 26), tex = 92 / this.q.shadows;
      c.y = Math.min(cam.position.y, focus.y + 6);
      const z = SUN, x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      const a = Math.round(c.dot(x) / tex) * tex, b = Math.round(c.dot(y) / tex) * tex, e = c.dot(z);
      Pool.patch.x.copy(x), Pool.patch.y.copy(y), (Pool.patch.a = a), (Pool.patch.b = b), (Pool.patch.half = 46 + 14);
      this.sun.target.position.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, e);
      this.sun.position.copy(this.sun.target.position).addScaledVector(z, 130);
    } else this.sun.position.copy(SUN).multiplyScalar(100);
    this.effects.update(t);
    if (!this.swift) this.terrain.update(cam.position, this.frustum.planes, this.q.dist);
    this.grass?.update(cam.position.x, cam.position.z);
    const n = this.tick++;
    // a third of the pools each frame is plenty at these speeds, all of them when anything moved fast
    // laid out again only when the eye has moved enough to matter, or something in them changed
    const phases = this.thrift || this.swift ? 3 : 2;
    Pool.slack = [0.09, 0.15, 0.22, 0.3][this.thrift];
    const f = cam.matrixWorld.elements, moved = (f[12] - this.seen[0]) ** 2 + (f[13] - this.seen[1]) ** 2 + (f[14] - this.seen[2]) ** 2 > [0.36, 0.8, 1.4, 2][this.thrift] || f[8] * this.seen[3] + f[9] * this.seen[4] + f[10] * this.seen[5] < [0.9992, 0.9975, 0.995, 0.9925][this.thrift] || Math.abs(cam.fov - this.seen[6]) > 0.4;
    if (moved) (this.seen = [f[12], f[13], f[14], f[8], f[9], f[10], cam.fov]), (this.stale = phases);
    const go = this.stale > 0;
    if (go) this.stale--;
    const P = this.frustum.planes, size = (p: Pool) => this.q.dist * (p.reach < 200 ? [1, 0.84, 0.68, 0.6][this.thrift] : 1), due = this.due;
    due.length = 0;
    if (this.swift) {
      // four pictures to go round: a survey, then the pools over the next three (or six), so no one picture has it all to do.
      // Turned right past what the survey allowed for (a flick of the wrist), it's all done at once
      const turned = f[8] * this.eyed[0] + f[9] * this.eyed[1] + f[10] * this.eyed[2] < [0.996, 0.988, 0.976, 0.962][this.thrift] && n - this.rushed > 1, all = this.force || turned;
      if (moved) this.want = true;
      if (all || Pool.unseen || (this.want && this.lap > 5)) {
        this.terrain.update(cam.position, P, this.q.dist, Pool.slack);
        Pool.survey(cam.position, P, this.farthest() * this.q.dist, cam);
        this.effects.sift(this.frustum, cam.position, Pool.slack);
        (this.eyed[0] = f[8]), (this.eyed[1] = f[9]), (this.eyed[2] = f[10]);
        (this.want = false), (this.lap = all ? 6 : -1), (this.was = [f[12], f[13], f[14]]);
        if (all) this.rushed = n;
      }
      if (all) for (let k = 0; k < 6; k++) this.sixth(k, size);
      else if (this.lap < 0) this.lap = 0;
      else if (this.lap < 6) {
        // (two lots in a picture; one, on a machine that's hard pressed, as long as the eye isn't turning or going anywhere fast)
        const slow = this.thrift > 1 && f[8] * this.eyed[0] + f[9] * this.eyed[1] + f[10] * this.eyed[2] > 0.994 && (f[12] - this.was[0]) ** 2 + (f[13] - this.was[1]) ** 2 + (f[14] - this.was[2]) ** 2 < 4;
        for (let k = slow ? 1 : 2; k > 0 && this.lap < 6; k--) this.sixth(this.lap++, size);
      }
      // and any that changed out of turn
      due.length = 0;
      for (const p of this.pools) if (p.dirty) due.push(p);
      if (due.length) Pool.relay(due, -1, size);
    } else {
      this.pools.forEach((p, i) => { if (p.dirty || (go && (i + n) % phases === 0) || this.force) due.push(p); });
      if (due.length) Pool.look(cam.position, P);
      for (const p of due) p.update(cam.position, P, size(p), this.sun.castShadow ? 40 : 0);
    }
    if (!this.swift) this.still.sift();
    if (this.swift) { if (n % 20 === 0 && !this.trying) this.swift.sweep(this.scene); this.swift.ready(); }
    this.force = false;
    void dt;
  }
  force = true;
  /** (while the game tries everything on, behind the loading screen: each thing is drawn the ordinary way, or that way is met first in play) */
  trying = false;
  private primed = 0;
  /** a few more of the scenery's shapes handed to the chip ahead of time (the lighter mode has its own way: swift.ts) */
  prime() {
    for (let k = 3; k > 0 && this.primed < this.pools.length;) if (this.pools[this.primed].prime()) k--; else this.primed++;
  }
  /** the shapes anyone may put up, ready before they're wanted */
  readyPieces() {
    for (const skin of ['bwood', 'bstone', 'bmetal']) for (const kind of ['wall', 'floor', 'ramp', 'cone'] as const) this.poolOf({ kind, skin, v: 'solid' } as Piece);
  }
  /** (the lighter mode's rounds: what the last survey faced, whether another's wanted, how far round this one is) */
  private eyed = [0, 0, 1];
  private want = true;
  private lap = 6;
  private was = [0, 0, 0];
  private rushed = -9;
  private sixth(k: number, size: (p: Pool) => number) {
    const due = this.due;
    due.length = 0;
    for (const p of this.pools) if (p.turn === k) due.push(p);
    Pool.relay(due, k, size);
  }
  /** what near things wear while something is cut away between the eye and its owner: only then is anything drawn the dearer way */
  open!: THREE.Material;
  private wide = false;
  part(on: boolean) {
    if (on === this.wide) return;
    this.wide = on;
    if (on) Pool.wear.set(this.paint, this.open); else Pool.wear.clear();
    for (const p of this.pools) p.dress();
  }
  /** how hard the processor is pressed (game.ts): 0 not at all, 1 and 2 more and more */
  thrift = 0;
  /** what stands on or hangs from each of the villages' own pieces */
  private held = new Map<string, Prop[]>();
  private seen = [0, 0, 0, 0, 0, 0, 0];
  private stale = 2;
}
const frame = () => new Promise<void>((r) => setTimeout(r, 0));
