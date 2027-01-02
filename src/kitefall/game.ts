import * as THREE from 'three';
import { G, H, HALF, angDiff, clamp, damp, lerp, sstep } from './shared.ts';
import { U } from './look.ts';
import { POIS, type PieceKind, type Island } from './island.ts';
import { World, type Prop, type Quality } from './world.ts';
import { fits, leafOf, pathOf, tilesOut, type Piece, type Mat } from './structure.ts';
import { Post } from './post.ts';
import { Cast } from './cast.ts';
import { Avatar, loadClips, type Pose } from './avatar.ts';
import { AMMO, ITEMS, TIERS, WEAPONS, heldGeo, kiteGeo, statsOf, trapGeo } from './arms.ts';
import { Geo } from './geo.ts';
import { Actor, Match, emptyInput, type Act, type Chest, type Drop, type Input } from './match.ts';
import { Bots } from './bots.ts';
import { Fx } from './fx.ts';
import { Sound } from './audio.ts';
import ICONS from './icons.json';
import { Crowd, type Stance } from './crowd.ts';
import { Under } from './under.ts';
import { Pool } from './pool.ts';
import { hide, Hud, esc } from './hud.ts';
import { pieceGeo } from './piecekit.ts';
import { bushGeo, chestGeo, airship, crateGeo, strongGeo, stuffGeo } from './lootkit.ts';
import { CAPTAINS, FORAGE, anvilCost } from './trade.ts';
import { Menu } from './menu.ts';
import { Net } from './net.ts';
import { Debris } from './debris.ts';
import { bind, cap, codes, key, type Do } from './keys.ts';
import { DAYS } from './look.ts';
import { DISCOVER, Progress, renamed, KITES, TRAILS, type Reward } from './progress.ts';
import { carOf, type Skiff } from './ways.ts';
import { CARS, CarModel, RIDE } from './cars.ts';

const V = THREE.Vector3;
import type { Solid } from './solids.ts';
/** things too slight to hold the camera off: posts, trunks, lamps, chairs */
const slim = (s: Solid) => { const q = s.ref as (Piece | Prop) | null; return !!q && (s.door ? !!(q as Piece).open : !('key' in q) && (Math.max(s.x1 - s.x0, s.z1 - s.z0) < 1.15 || s.y1 - s.y0 < 0.6)); };
export interface Prefs { /** how many on the ferry, if it's been chosen (`crew` is the old setting, when the most was 60) */ ferry?: number; /** a different sailor every match */ shuffle?: boolean; /** mouse speed through a scope */ scope: number; skin: string; name: string; level: number; sens: number; music: number; sfx: number; crew: number; invert: boolean; mode: number; together: boolean; fill: boolean; bare: boolean; /** letting go of the button confirms an edit */ relEdit: boolean; /** one press cuts what you're looking at */ easyEdit: boolean; keys: Partial<Record<Do, string>>; guide: boolean; full: boolean }
export interface Mate { id: number; name: string; skin: string; kite: number; trail: number; team?: number }
const KEY = 'kitefall.v1';
export const prefs: Prefs = { scope: 1, skin: 'juno', name: '', level: 3, sens: 1, music: 0.55, sfx: 0.9, crew: 40, invert: false, mode: 0, together: true, fill: true, bare: false, relEdit: false, easyEdit: false, keys: {}, guide: true, full: true, ...(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })() };
prefs.skin = renamed(prefs.skin);
export const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private window */ } };
import { BEAT, EMOTES, EMOTE_IDS, VICTORY } from './emotes.ts';
import { FIRST, skinOf } from './cast.ts';
const EMOTE = EMOTE_IDS;
/** the moment of a dance that says most about it, for its picture */
const POSED: Record<string, number> = { wave: 0.9, dance: 1.1, cheer3: 1.0, clap: 0.7, cheer4: 1.1, cheer5: 0.8, 'd:bow': 1.2, 'd:star': 0.25, 'd:salute': 1.2, 'd:stomp': 0.45, 'd:spyglass': 0.5, 'd:flex': 0.5, 'd:twirl': 0.3, 'd:bell': 0.2 };
const HOW: Record<string, string> = { skiff: 'ran down', fall: 'fell too far', fire: 'touched the lava', squall: 'was lost to the storm', blast: 'blew up', thorn: 'trapped', axe: 'pickaxed', '': 'eliminated' };

export class Game {
  r: THREE.WebGLRenderer;
  w: World;
  post!: Post;
  cam = new THREE.PerspectiveCamera(66, 1, 0.12, 3400);
  cast = new Cast();
  fx!: Fx;
  deb!: Debris;
  /** (tests) always this hour */
  hour = -1;
  snd = new Sound();
  hud!: Hud;
  menu!: Menu;
  m: Match | null = null;
  net: Net | null = null;
  bots: Bots | null = null;
  prog = new Progress();
  private carM = new Map<number, CarModel>();
  private lines: { o: THREE.Mesh; a: Actor; x: number; y: number; z: number; t: number }[] = [];
  private hurts = new Map<number, { t: number; a: number }>();
  private stands = new Map<number, { av: Avatar; id: string; name: string; e: string; t: number }>();
  private odo = 0;
  me: Actor | null = null;
  state: 'menu' | 'play' | 'end' = 'menu';
  lean: boolean;
  t = 0;
  private av = new Map<number, Avatar>();
  private stand: { av: Avatar; id: string } | null = null;
  private keys = new Set<string>();
  virtual = new Set<string>();
  private hits = new Set<string>();
  private mouse = { l: false, r: false };
  private yaw = 0;
  private pitch = 0;
  private recoil = [0, 0];
  private cz = 0;
  private fov = 66;
  private camP = new V();
  private pivot = new V();
  private shake = 0;
  private hurtK = 0;
  /** (the shield took it: the edges of the picture flash blue, not red) */
  private hurtBlue = false;
  private roofed = false;
  private stormK = 0;
  private kind: PieceKind = 'wall';
  private mat: Mat = 'wood';
  private turn = 0;
  private ghost!: THREE.Mesh;
  private ghostM!: THREE.MeshBasicMaterial;
  private placeT = 0;
  private big = false;
  private emoting = false;
  private watch = -1;
  private deadT = 0;
  private endT = 0;
  paused = false;
  private lootM = new Map<string, THREE.Mesh[]>();
  private chestM = new Map<Chest, { c: Chest; o: THREE.Group; lid: THREE.Object3D; t: number; kite?: THREE.Mesh }>();
  private lootL: Drop[] = [];
  private chestL: Chest[] = [];
  private padOn = false;
  private madeAt = -9;
  private lootT = 0;
  private lootN = -1;
  private cg!: [THREE.BufferGeometry, THREE.BufferGeometry];
  private boat!: THREE.Group;
  private spot: { ref: unknown; x: number; y: number; z: number; t: number; n: number } | null = null;
  private shellM: THREE.Mesh[] = [];
  private danceT = new Map<number, number>();
  private whizzed = new WeakSet<object>();
  private free = false;
  /** since the mouse last moved */
  private still = 9;
  private hudT = 0;
  private ms = 16;
  private prT = 0;
  private gone: { av: Avatar; t: number; c: [number, number] }[] = [];
  private falls: { o: THREE.Mesh | THREE.Group; t: number; ax: THREE.Vector3; v: number }[] = [];
  noDraw = false;
  /** (for the tests) the weapon and item tables */
  arms = { WEAPONS, TIERS, ITEMS, statsOf };
  /** (tests) frames only when asked for */
  hold = false;
  eye: [number, number, number] | null = null;
  private clock = 0;
  private baseGone: (p: Piece, fell: boolean) => void = () => {};

  constructor(canvas: HTMLCanvasElement, lean: boolean, isl?: Island | null) {
    this.lean = lean;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.shadowMap.enabled = !lean;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.info.autoReset = false;
    const q: Quality = { lean, dist: lean ? 0.6 : 1, shadows: lean ? 0 : 2048, grass: lean ? 1.6 : 6, grassR: lean ? 24 : 46 };
    this.w = new World(q, isl);
  }
  async load(base: string, step: (f: number, s: string) => void) {
    this.cast.lean = this.lean;
    this.cast.warm = (t) => this.r.initTexture(t);
    const sheet = new Image();
    sheet.src = `${base}icons${this.lean ? '_lean' : ''}.webp`;
    await Promise.all([this.w.load(this.r, base, step), this.cast.index(base), loadClips(), sheet.decode().then(() => (this.packed = sheet), () => null)]);
    step(0.75, 'Loading the characters');
    const w = this.w, paint = w.paint;
    this.post = new Post(this.r, w.scene, this.cam, this.lean);
    this.fx = new Fx(w.scene);
    if (w.swift) this.crowds = new Crowd(this.cast, w.swift, w.paint, w.plain), w.scene.add((this.under = new Under()).mesh);
    this.fx.scale = this.lean ? 0.5 : 1;
    this.deb = new Debris(w.scene, paint, w.solids, this.lean);
    // (the eight everybody has come first; the sixteen to win follow while the quay is up)
    await Promise.all(FIRST.map((i) => this.cast.load(i)));
    void this.cast.all().then(() => this.menu?.arrived());
    this.ghostM = new THREE.MeshBasicMaterial({ color: 0x58c8ff, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
    this.ghost = new THREE.Mesh(pieceGeo('wall', 'bwood', 'solid', 1).build(), this.ghostM);
    this.ghost.visible = false;
    this.ghost.renderOrder = 6;
    w.scene.add(this.ghost);
    this.cg = chestGeo();
    this.boat = airship(paint);
    this.boat.visible = false;
    w.scene.add(this.boat);
    this.hud = new Hud();
    this.hud.drawMap(w.isl, this.lean);
    this.hud.quests = () => this.prog.errands();
    const pieceGone = w.built.onGone;
    w.built.onGone = (p, fell) => {
      pieceGone(p, fell);
      if (p.dead && this.state !== 'menu' && this.m) this.crumble(p, fell);
    };
    this.baseGone = w.built.onGone;
    this.resize();
    addEventListener('resize', () => this.resize());
    step(0.88, 'Setting up');
    this.drawIcons();
    const faces = this.portraits();
    this.menu = new Menu(this, faces);
    this.controls();
    this.snd.prime();
    await this.warm(step);
    this.toMenu();
    step(1, 'Ready');
    let last = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      this.ms = lerp(this.ms, now - last, 0.05);
      this.ms1 = now - last;
      last = now;
      if (!this.hold) this.frame(dt);
    };
    requestAnimationFrame(loop);
  }
  /** everything the game can show, shown once behind the loading screen, so nothing is first met in the middle of a fight */
  private async warm(step: (f: number, s: string) => void) {
    const { w, r, cam } = this, g = new THREE.Group(), tint = (o: THREE.BufferGeometry) => o;
    step(0.93, 'Warming up');
    w.readyPieces();
    w.trying = true;
    const one = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); };
    const many = (geo: THREE.BufferGeometry, m: THREE.Material) => { const q = geo.clone(), n = geo.getAttribute('position').count; void n; q.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1, 0.5]), 4)); const o = new THREE.InstancedMesh(q, m, 1); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); };
    const box = heldGeo('axe');
    // (each way a shape's numbers are packed is another thing for the chip to make ready: the scenery's, and what's in people's hands)
    const packed = pieceGeo('wall', 'bwood', 'solid', 1).build(true);
    for (const m of [w.paint, w.plain, w.fresh, w.open]) one(tint(box), m), many(box, m), many(packed, m);
    if (this.under) this.under.mesh.count = 1;
    w.swift?.rehearse(true, [w.paint, w.plain, w.fresh, w.open]);
    for (let k = 0; k < CARS.length; k++) g.add(new CarModel(k, w.paint, this.lean).root);
    for (const id of [...this.cast.ready, FIRST[0] + '~deep']) { const a = new Avatar(this.cast, id, w.paint); a.root.position.set(0, -40, 0); g.add(a.root); this.warmed.push(a); }
    this.ropeM && one((this.ropeG ??= new THREE.CylinderGeometry(0.018, 0.018, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5)), this.ropeM);
    // (drawn whether or not they're in the picture, every level of them: what isn't drawn here isn't ready)
    g.traverse((o) => { o.frustumCulled = false; if ((o as THREE.Mesh).isMesh) o.visible = true; });
    w.scene.add(g);
    cam.position.set(0, 60, 0);
    cam.lookAt(40, 20, 60);
    cam.updateMatrixWorld();
    this.ghost.visible = this.boat.visible = true;
    this.ghost.frustumCulled = false;
    this.fx.zone(0, 0, 300, true);
    this.fx.burst(8, (n) => ({ x: 4, y: 58, z: 6, kind: n, life: 1 }));
    this.deb.prime();
    w.force = true;
    w.update(0.016, 1, cam, new V());
    const every = () => { for (const o of [...w.effects.group.children, ...w.effects.more]) o.visible = true; };
    every();
    const parts = Hud.rehearse();
    try { await this.post.ready(); } catch { /* compiled as it's met, then */ }
    for (let n = 0; n < 3; n++) {
      w.force = true;
      w.update(0.016, 1 + n, cam, new V());
      every();
      this.fx.update(0.016);
      this.post.render(0.016);
      await new Promise((q) => setTimeout(q, 0));
    }
    await parts;
    this.ghost.visible = this.boat.visible = false;
    w.swift?.rehearse(false);
    this.under?.begin(), this.under?.done();
    w.trying = false;
    this.deb.clear();
    for (const a of this.warmed) a.dispose();
    this.warmed = [];
    g.removeFromParent();
  }
  private warmed: Avatar[] = [];
  resize() {
    const d = devicePixelRatio || 1;
    // the window is always filled at close to its own sharpness; the scene behind it is drawn at whatever the machine can keep up
    const out = this.lean ? Math.min(d, 1) : Math.min(d, 1.4), most = this.lean ? 0.8 : Math.min(d, 1.35);
    this.r.setPixelRatio(out);
    this.r.setSize(innerWidth, innerHeight, false);
    this.post?.size(innerWidth * most, innerHeight * most);
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.updateProjectionMatrix();
  }
  // ------------------------------------------------------------------------------- keeping up
  /** the graphics chip's own clock, where the browser lets us read it */
  private clockX: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;
  private asked3: WebGLQuery[] = [];
  gpu = 0;
  private late = 0;
  /** milliseconds a frame the game's own sums take, drawing left out */
  private sums = 0;
  private drew = 0;
  private fine = 0;
  private lid = 1;
  private lidT = 0;
  /** sixty a second first: sharpness gives way in steps too small to see, and comes back when there's room */
  private govern(dt: number) {
    if (this.noDraw || this.hold) return;
    const P = this.post, late = this.ms1 > 21 ? 1 : 0;
    this.late = lerp(this.late, late, 0.03);
    this.prT += dt;
    if (this.prT < 0.35) return;
    this.prT = 0;
    if (this.t > this.lidT) this.lid = 1;
    // late because of the picture, not because of everything else going on
    // (without that clock: unless the game's own sums, drawing left out, already take up half the time there is)
    const heavy = this.gpu ? this.gpu > 10.5 : this.sums < this.ms * 0.5, floor = 0.56;
    if (this.late > 0.16 && heavy) {
      this.fine = 0;
      this.lid = Math.max(floor, P.scale - 0.02);
      this.lidT = this.t + 25;
      if (P.scale > floor + 0.005) P.scale = Math.max(floor, P.scale - (this.late > 0.5 ? 0.07 : 0.035));
      else if (P.ao && this.late > 0.3) P.ao = false;
      this.late *= 0.6;
    } else if (this.late < 0.04 && ++this.fine > 4 && (!this.gpu || this.gpu < 12.5)) {
      if (!P.ao && P.scale > 0.75) P.ao = true;
      else if (P.scale < this.lid) P.scale = Math.min(1, this.lid, P.scale + 0.025);
    }
  }
  private timing(f: () => void) {
    const gl = this.r.getContext() as WebGL2RenderingContext, X = (this.clockX ??= gl.getExtension('EXT_disjoint_timer_query_webgl2'));
    if (!X || this.asked3.length > 3 || (this.tick++ & 3)) return f();
    const q = gl.createQuery()!;
    gl.beginQuery(X.TIME_ELAPSED_EXT, q);
    f();
    gl.endQuery(X.TIME_ELAPSED_EXT);
    this.asked3.push(q);
    const o = this.asked3[0];
    if (!gl.getQueryParameter(o, gl.QUERY_RESULT_AVAILABLE)) return;
    this.asked3.shift();
    if (!gl.getParameter(X.GPU_DISJOINT_EXT)) { const v = (gl.getQueryParameter(o, gl.QUERY_RESULT) as number) / 1e6; this.gpu = this.gpu ? lerp(this.gpu, v, 0.12) : v; }
    gl.deleteQuery(o);
  }
  private tick = 0;
  private ms1 = 16;

  // ------------------------------------------------------------------------------- pictures for the HUD
  private shoot(o: THREE.Object3D, cam: THREE.Camera, s: number, gamma = 0.4545): HTMLCanvasElement {
    const rt = new THREE.WebGLRenderTarget(s * 2, s * 2, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, samples: 4 }), sc = new THREE.Scene(), k = new THREE.DirectionalLight(0xfff0dc, 3.2), h = new THREE.HemisphereLight(0xcfe6ff, 0x9a8470, 2.1), at = new V();
    o.getWorldPosition(at);
    k.position.copy(at).add(new V(-2, 4, 4));
    k.target = o;
    sc.add(o, k, h);
    sc.environment = this.w.sky.env;
    sc.environmentIntensity = 0.8;
    const was = this.r.getRenderTarget();
    this.r.setRenderTarget(rt);
    this.r.setClearColor(0, 0);
    this.r.clear();
    this.r.render(sc, cam);
    const px = new Uint8Array(s * s * 16);
    this.r.readRenderTargetPixels(rt, 0, 0, s * 2, s * 2, px);
    this.r.setRenderTarget(was);
    rt.dispose();
    const c = document.createElement('canvas'), b = document.createElement('canvas');
    c.width = c.height = s * 2;
    b.width = b.height = s;
    const g = c.getContext('2d')!, im = g.createImageData(s * 2, s * 2);
    for (let y = 0; y < s * 2; y++) im.data.set(px.subarray((s * 2 - 1 - y) * s * 8, (s * 2 - y) * s * 8), y * s * 8);
    for (let i = 0; i < im.data.length; i += 4) for (let q = 0; q < 3; q++) im.data[i + q] = 255 * (im.data[i + q] / 255) ** gamma;
    g.putImageData(im, 0, 0);
    const bg = b.getContext('2d')!;
    bg.imageSmoothingQuality = 'high';
    bg.drawImage(c, 0, 0, s, s);
    return b;
  }
  private toDraw = new Map<string, () => void>();
  private packed: HTMLImageElement | null = null;
  private drawIcons() {
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
    const one = (key: string, geo: THREE.BufferGeometry, ry: number, rz: number) => {
      const o = new THREE.Mesh(geo, this.w.paint), g = new THREE.Group();
      geo.computeBoundingBox();
      const b = geo.boundingBox!, c = b.getCenter(new V()), s = b.getSize(new V());
      o.position.copy(c).negate();
      const q = new THREE.Group();
      q.add(o);
      q.rotation.set(0.0, ry, 0);
      g.rotation.z = rz;
      g.add(q);
      g.position.set(0, 600, 0);
      g.updateMatrixWorld(true);
      const R = Math.max(s.x, s.y, s.z) * 0.53;
      Object.assign(cam, { left: -R, right: R, top: R, bottom: -R });
      cam.updateProjectionMatrix();
      cam.position.set(0, 600, 5);
      cam.lookAt(0, 600, 0);
      cam.updateMatrixWorld();
      const near = U.uNear.value;
      U.uNear.value = 0;
      this.hud.icons.set(key, this.shoot(g, cam, 128));
      U.uNear.value = near;
    };
    for (const w of Object.values(WEAPONS)) for (let t = w.tiers[0]; t <= w.tiers[1]; t++) this.toDraw.set(w.id + t, () => one(w.id + t, heldGeo(w.id, t), Math.PI / 2 - 0.25, 0.55));
    for (const i of Object.values(ITEMS)) this.toDraw.set(i.id + i.tier, () => one(i.id + i.tier, heldGeo(i.id, i.tier), 0.4, 0.14));
    this.toDraw.set('axe0', () => one('axe0', heldGeo('axe'), Math.PI / 2, 0.7));
    // drawn beforehand, by this very code (tools/kitefall/icons.mjs), and only cut out here: any that's missing is still drawn
    if (this.packed && !location.search.includes('drawicons')) ICONS.forEach((k, i) => {
      if (!this.toDraw.delete(k)) return;
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      c.getContext('2d')!.drawImage(this.packed!, (i % 8) * 128, Math.floor(i / 8) * 128, 128, 128, 0, 0, 128, 128);
      this.hud.icons.set(k, c);
    });
    this.packed = null;
    this.listChores();
    // (a slower machine draws them one at a time while the quay is up)
    if (!this.lean) { for (const f of this.toDraw.values()) f(); this.toDraw.clear(); }
  }
  private faced = new Map<string, string>();
  /** a picture of somebody in a skin: head and shoulders, or (whole) from hat to boots. Drawn the first time it's asked for */
  face(skin: string, whole: boolean | 'bust' | 'head' = false): string {
    // (nobody is drawn before their sculpt has arrived: a blank, and the lobby asks again when it has)
    if (!this.cast.has(skin)) return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    const key = skin + (whole === 'bust' ? '^' : whole === 'head' ? '!' : whole ? '+' : '');
    let u = this.faced.get(key);
    if (!u) {
      const b = this.cast.body(skin), g = new THREE.Group(), cam = new THREE.PerspectiveCamera(22, 1, 0.1, 20), hy = b.meta.head + 0.09;
      g.add(b.root);
      g.position.set(0, 600, 0);
      g.rotation.y = -0.35;
      g.updateMatrixWorld(true);
      if (whole === 'head') (g.rotation.y = -0.5), g.updateMatrixWorld(true), (cam.position.set(0, 600 + hy + 0.08, 2.1), cam.lookAt(0, 600 + hy + 0.03, 0));
      else if (whole === 'bust') (cam.position.set(0, 600 + hy * 0.8, 2.9), cam.lookAt(0, 600 + hy * 0.77, 0));
      else if (whole) (cam.position.set(0, 600 + hy * 0.56, 5.9), cam.lookAt(0, 600 + hy * 0.56, 0));
      else (cam.position.set(0, 600 + hy + 0.03, 1.55), cam.lookAt(0, 600 + hy - 0.02, 0));
      cam.updateMatrixWorld();
      const near = U.uNear.value;
      U.uNear.value = 1;
      u = this.shoot(g, cam, whole ? 300 : 150, 0.8).toDataURL('image/webp', 0.9);
      U.uNear.value = near;
      b.skeleton.dispose();
      this.faced.set(key, u);
    }
    return u;
  }
  private portraits(): Record<string, string> {
    return Object.fromEntries(this.cast.ready.map((id) => [id, this.face(id)]));
  }

  // ------------------------------------------------------------------------------- the quay
  toMenu() {
    this.state = 'menu';
    document.exitPointerLock?.();
    this.clearMatch();
    // (drawn while nobody's waiting for them: the wheel shows them in a match)
    this.picsAhead();
    this.hud.show(false);
    if (prefs.shuffle) this.roll();
    this.menu.show(true);
    this.setStand(prefs.skin);
    this.snd.music('menu');
    this.paused = false;
  }
  setStand(id: string) {
    if (this.stand?.id === id) return;
    this.stand?.av.dispose();
    const av = new Avatar(this.cast, id, this.w.paint);
    this.w.scene.add(av.root);
    this.stand = { av, id };
    this.standT = 1.6;
  }
  private standT = 0;
  /** friends stand on the quay too: [id, name, skin] */
  private static PLACES: [number, number, number][] = [[-1.25, -0.75, 0.25], [0.88, -0.9, -0.1], [-2.35, -1.7, 0.35], [-0.62, -1.9, 0.12], [0.5, -2.9, 0], [-1.6, -3.3, 0.2], [1.25, -3.9, -0.1]];
  private muster(dt: number, x: number, y: number, z: number, yaw: number) {
    const crew = this.net ? this.net.crew.filter((c) => c.id !== this.net!.you) : [], tags: { name: string; x: number; y: number; z: number }[] = [];
    for (const [id, s] of this.stands) if (!crew.some((c) => c.id === id && c.skin === s.id)) s.av.dispose(), this.stands.delete(id);
    crew.slice(0, 7).forEach((c, n) => {
      let s = this.stands.get(c.id);
      if (!s) {
        s = { av: new Avatar(this.cast, c.skin, this.w.paint), id: c.skin, name: c.name, e: 'wave', t: 2 };
        this.w.scene.add(s.av.root);
        this.stands.set(c.id, s);
      }
      s.t -= dt;
      const [px, pz, py] = Game.PLACES[n], ax = x + px, az = z + pz;
      s.av.setLod(n < 2 ? 0 : 1);
      s.av.update(dt, { x: ax, y, z: az, vx: 0, vz: 0, vy: 0, yaw: yaw + py, pitch: 0, ground: true, crouch: false, slide: false, air: 0, aim: false, held: '', tier: 0, reload: 0, swing: 0, use: 0, build: false, swim: false, emote: s.t > 0 ? s.e : 'waiting' }, n < 4);
      tags.push({ name: c.name, x: ax, y: y + 2.02, z: az });
    });
    return tags;
  }
  private wheelV = [0, 0];
  private wheelPage = 0;
  private wheelSel = -1;
  private wheelHeld = false;
  /** strike up a wave, a cheer or a dance */
  /** what this match has won so far, for the end of it */
  won: Reward[] = [];
  /** what a prize is called */
  nameOf(q: Reward): string {
    if (q.kind === 'skin') { const o = skinOf(q.id); return `${this.cast.meta(q.id).name}, ${o.outfit.name}`; }
    if (q.kind === 'emote') return EMOTES.find((e) => e.id === q.id)?.name ?? '';
    return q.kind === 'kite' ? `${KITES[+q.id].name} glider` : `${TRAILS[+q.id].name} trail`;
  }
  /** the dances this sailor has: everybody's sixteen, and whatever the pass has given */
  get dances() {
    return EMOTES.filter((e) => this.prog.has('emote', e.id));
  }
  private strike(a: Actor, n: number) {
    const e = this.dances[n];
    this.emoting = false;
    if (!e || a.air || a.down || a.ride || a.swim) return void this.snd.play('no');
    a.emote = e.id;
    a.build = false;
    this.prog.add('dance');
    this.snd.play('ui');
  }
  /** wave, dance, cheer or clap on the quay */
  greet(n: number, id = 0) {
    const e = EMOTE[n % 4];
    if (!id) (this.standE = e), (this.standT = n === 1 ? 5 : 2.4), this.net?.greet(n);
    else { const s = this.stands.get(id); if (s) (s.e = e), (s.t = n === 1 ? 5 : 2.4); }
  }
  private standE = 'wave';
  /** (the lobby) show a dance on the quay */
  preview(id: string, secs = 6) {
    this.standE = id;
    this.standT = secs;
  }
  /** (the lobby) which page is up: each has its own backdrop, and its own place for whoever's standing */
  view: 'play' | 'locker' | 'pass' | 'quests' | 'career' = 'play';
  private static VIEWS: Record<string, { at: number; fov: number; look: number; back?: [number, number] }> = {
    play: { at: 0.02, fov: 38, look: 1.06 }, locker: { at: 0.222, fov: 36, look: 1.0, back: [0x1a8dff, 0x071a6e] }, pass: { at: 0, fov: 31, look: 1.22, back: [0x8a4dff, 0x1c0a5c] }, quests: { at: 0.31, fov: 35, look: 1.02, back: [0x3b5bff, 0x150b56] }, career: { at: 0.29, fov: 35, look: 1.02, back: [0x12a5c8, 0x07205e] },
  };
  private shiftNow = 0;
  private fovNow = 38;
  private booth: { root: THREE.Group; wall: THREE.ShaderMaterial; beam: THREE.Group; pads: THREE.Mesh[] } | null = null;
  /** what the lobby has besides the town: a plain coloured room far overhead for the pages that want one, a beam of light to stand in, and pads for friends */
  private makeBooth() {
    const root = new THREE.Group(), wall = new THREE.ShaderMaterial({
      uniforms: { a: { value: new THREE.Color(0x1a8dff).multiplyScalar(0.9) }, b: { value: new THREE.Color(0x071a6e).multiplyScalar(0.9) }, c: { value: new THREE.Vector2(0, -0.1) } }, side: THREE.BackSide, depthWrite: true,
      vertexShader: 'varying vec4 q; void main() { q = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = q; }',
      fragmentShader: 'varying vec4 q; uniform vec3 a, b; uniform vec2 c; void main() { vec2 p = q.xy / q.w - c; float d = length( p * vec2( 1.0, 0.82 ) ), s = sin( ( p.x * 0.5 + p.y ) * 22.0 ) * 0.5 + 0.5; vec3 k = mix( a, b, smoothstep( 0.0, 1.35, d ) ); k *= 1.0 + 0.035 * smoothstep( 0.45, 0.55, s ) * ( 1.0 - d * 0.6 ); gl_FragColor = vec4( k, 1.0 ); }',
    });
    const room = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), wall);
    room.frustumCulled = false;
    root.add(room);
    const glow = (frag: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `varying vec2 u; uniform float k; void main() { ${frag} }` });
    const beam = new THREE.Group(), disc = (R: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2).rotateX(-Math.PI / 2), m); o.position.y = 0.012; o.renderOrder = 6; return o; };
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.82, 2.7, 40, 1, true).translate(0, 1.35, 0), glow('float h = 1.0 - u.y; gl_FragColor = vec4( vec3( 0.16, 0.62, 1.5 ) * h * h * 0.38 * k, 1.0 );'));
    column.renderOrder = 7;
    beam.add(disc(1.0, glow('float d = length( u - 0.5 ) * 2.0; float r = smoothstep( 1.0, 0.94, d ), e = smoothstep( 0.8, 0.93, d ) * r; gl_FragColor = vec4( ( vec3( 0.12, 0.6, 1.4 ) * ( 0.55 + 0.45 * d ) * r + vec3( 0.7, 1.3, 1.7 ) * e ) * k, 1.0 );')), column);
    const pads = [0, 1].map(() => disc(0.62, glow('float d = length( u - 0.5 ) * 2.0; float r = smoothstep( 1.0, 0.95, d ), e = smoothstep( 0.84, 0.93, d ) * r; gl_FragColor = vec4( ( vec3( 0.03, 0.12, 0.3 ) * r + vec3( 0.2, 0.55, 0.9 ) * e ) * k, 1.0 );')));
    this.w.scene.add(root, beam, ...pads);
    return { root, wall, beam, pads };
  }
  /** put the lobby's own things away for a match */
  private strikeBooth() {
    const b = this.booth;
    if (b) b.root.visible = b.beam.visible = false, b.pads.forEach((q) => (q.visible = false));
    this.cam.far = 3400;
    this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
    this.w.force = true;
  }
  private menuFrame(dt: number) {
    const V0 = Game.VIEWS[this.view], room = !!V0.back, lob = this.w.isl.lobby, { x, z } = lob, y = lob.y + (room ? 600 : 0), s = this.stand, B = (this.booth ??= this.makeBooth());
    this.standT -= dt;
    const yaw = this.view === 'locker' || this.view === 'pass' ? -0.1 + this.turned : 0.12;
    if (B.root.visible !== room || this.cam.far !== (room ? 60 : 3400)) (B.root.visible = room), (this.cam.far = room ? 60 : 3400), (this.w.force = true);
    B.root.position.set(x, y + 1, z);
    if (V0.back) { const t = 1 - Math.exp(-dt * 9), [a, b] = V0.back; (B.wall.uniforms.a.value as THREE.Color).lerp(new THREE.Color(a).multiplyScalar(0.9), t); (B.wall.uniforms.b.value as THREE.Color).lerp(new THREE.Color(b).multiplyScalar(0.9), t); B.wall.uniforms.c.value.x = V0.at * 2; }
    B.beam.visible = true;
    B.beam.position.set(x, y, z);
    for (const o of B.beam.children as THREE.Mesh[]) (o.material as THREE.ShaderMaterial).uniforms.k.value = (room ? 0.55 : 1) * (0.94 + 0.06 * Math.sin(this.t * 1.7));
    const crew = this.net ? this.net.crew.length - 1 : 0;
    B.pads.forEach((q, n) => { const [px, pz] = Game.PLACES[n]; q.visible = !room; q.position.set(x + px, y + 0.014, z + pz); (q.material as THREE.ShaderMaterial).uniforms.k.value = n < crew ? 1.5 : 1; });
    if (s) s.av.update(dt, { x, y, z, vx: 0, vz: 0, vy: 0, yaw, pitch: 0, ground: true, crouch: false, slide: false, air: 0, aim: false, held: '', tier: 0, reload: 0, swing: 0, use: 0, build: false, swim: false, emote: this.standT > 0 ? this.standE : 'waiting' }, true);
    const tags = this.muster(dt, x, lob.y, z, 0.12);
    for (let n = 1; n <= 4; n++) if (this.hits.has('Digit' + n)) this.greet(n - 1);
    const a = Math.sin(this.t * 0.16) * (room ? 0.015 : 0.05);
    this.cam.position.set(x - 0.35 + Math.sin(a) * 4.3, y + 1.22 + Math.sin(this.t * 0.4) * (room ? 0.01 : 0.03), z + 4.5);
    this.cam.lookAt(x, y + V0.look, z);
    this.shiftNow = damp(this.shiftNow, V0.at, 9, dt);
    this.cam.fov = this.fovNow = damp(this.fovNow, V0.fov, 9, dt);
    if (Math.abs(this.shiftNow) > 0.001) this.cam.setViewOffset(innerWidth, innerHeight, -this.shiftNow * innerWidth, 0, innerWidth, innerHeight);
    else if (this.cam.view?.enabled) this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    const on = (px: number, py: number, pz: number): [number, number] => { const p = new V(px, py, pz).project(this.cam); return [(p.x * 0.5 + 0.5) * innerWidth, (-p.y * 0.5 + 0.5) * innerHeight]; };
    this.hud.tags(room ? [] : tags.map((q) => { const [u, v] = on(q.x, q.y, q.z); return { id: q.name + q.x, html: esc(q.name), x: u, y: v, cls: 'who', o: 1 }; }));
    const top = (this.cast.has(prefs.skin) ? this.cast.meta(prefs.skin).head : 1.7) + 0.52;
    this.menu.spots(on(x, y + top, z), Game.PLACES.slice(0, 2).map(([px, pz]) => on(x + px, y + 1.05, z + pz)));
    this.w.update(dt, this.t, this.cam, new V(x, y, z));
    this.fx.zone(0, 0, 9000, false);
    this.snd.listen(x, lob.y, z, Math.PI);
    this.snd.ambience(3, 0, 0, null);
    this.drawPic();
  }
  /** (the locker) how far round they've been turned by hand */
  turned = 0;

  // ------------------------------------------------------------------------------- pictures of dances and gliders
  private pics = new Map<string, string>();
  /** wanted by the page that's up, and those that can wait */
  private picQ: string[] = [];
  private picLater: string[] = [];
  private picN = 0;
  private dancer: Avatar | null = null;
  /** a picture of somebody ('face:juno'), a dance ('d:jig') or a glider ('kite:3:aabbcc:ddeeff'): nothing at first, and the lobby is told when it's drawn */
  pic(key: string, later = false): string {
    const u = this.pics.get(key) ?? (key.startsWith('face:') ? this.faced.get(key.slice(5)) : undefined), q = later ? this.picLater : this.picQ;
    if (!u && !q.includes(key)) q.push(key);
    return u ?? '';
  }
  /** get on with the pictures the other pages will want, while the first one is up */
  picsAhead() {
    for (const e of EMOTES) this.pic(e.id, true);
    for (const id of this.cast.ready) this.pic('face:' + id, true);
  }
  private drawPic() {
    // (one in every few pictures: a slow machine feels each of them)
    const now = this.picQ.length > 0;
    if ((!now && (!this.picLater.length || this.state === 'end')) || (this.lean && ++this.picN % (now ? 3 : 12))) return;
    const k = (now ? this.picQ : this.picLater).shift()!, near = U.uNear.value;
    if (this.pics.has(k)) return;
    if (k.startsWith('face:')) {
      const id = k.slice(5);
      if (this.cast.has(id)) this.pics.set(k, this.face(id)), this.menu.drawn(k, this.pics.get(k)!);
      return;
    }
    U.uNear.value = 0;
    let c: HTMLCanvasElement;
    if (k.startsWith('kite:')) {
      const [, , a, b] = k.split(':'), g = new THREE.Group(), o = new THREE.Mesh(kiteGeo(parseInt(a, 16), parseInt(b, 16)), this.w.paint), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
      o.rotation.set(0.62, -0.5, 0.1);
      g.add(o);
      g.position.set(0, 600, 0);
      g.updateMatrixWorld(true);
      cam.position.set(0, 600.7, 11.6), cam.lookAt(0, 600.72, 0), cam.updateMatrixWorld();
      c = this.shoot(g, cam, 150, 0.6);
      o.geometry.dispose();
    } else {
      const av = (this.dancer ??= new Avatar(this.cast, 'ace', this.w.paint)), cam = new THREE.PerspectiveCamera(22, 1, 0.1, 40), at = POSED[k] ?? 0.62;
      (av as unknown as { t: number }).t = 0;
      for (let n = 0; n < 26; n++) av.update(at / 26 + (n < 12 ? 0 : 0.0001), { x: 0, y: 600, z: 0, vx: 0, vz: 0, vy: 0, yaw: -0.3, pitch: 0, ground: true, crouch: false, slide: false, air: 0, aim: false, held: '', tier: 0, reload: 0, swing: 0, use: 0, build: false, swim: false, emote: k }, true);
      av.root.updateMatrixWorld(true);
      cam.position.set(0, 601.15, 6.5), cam.lookAt(0, 601.0, 0), cam.updateMatrixWorld();
      c = this.shoot(av.root, cam, 150, 0.7);
      // (shown as a figure cut from white card, lit from above: it's the dance that matters, not who's doing it)
      const q = c.getContext('2d')!, im = q.getImageData(0, 0, 150, 150), d = im.data;
      for (let i = 0; i < d.length; i += 4) { const v = 190 + Math.min(65, (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * 0.55); (d[i] = v - 6), (d[i + 1] = v), (d[i + 2] = Math.min(255, v + 12)); }
      q.putImageData(im, 0, 0);
    }
    U.uNear.value = near;
    const u = c.toDataURL('image/webp', 0.9);
    this.pics.set(k, u);
    this.menu.drawn(k, u);
  }

  // ------------------------------------------------------------------------------- a match
  private clearMatch() {
    this.crowds?.begin();
    for (const o of this.bushes.values()) o.removeFromParent();
    for (const q of this.casts.values()) q.o.removeFromParent();
    for (const o of this.trapM.values()) o.removeFromParent();
    this.trapM.clear();
    this.bushes.clear();
    this.casts.clear();
    for (const a of this.av.values()) a.dispose();
    this.av.clear();
    for (const g of this.gone) g.av.dispose();
    this.gone = [];
    for (const c of this.chestM.values()) c.o.removeFromParent();
    this.chestM.clear();
    this.lootT = 0;
    for (const l of this.lootM.values()) for (const m of l) m.visible = false;
    for (const s of this.shellM) s.visible = false;
    for (const f of this.falls) f.o.removeFromParent();
    this.falls = [];
    this.boat.visible = false;
    this.ghost.visible = false;
    this.endEdit();
    for (const g of this.carM.values()) g.root.removeFromParent();
    this.carM.clear();
    for (const l of this.lines) l.o.removeFromParent();
    this.lines = [];
    this.hurts.clear();
    this.hud.tags([]);
    this.deb.clear();
    this.snd.engine(0, 0, false);
    if (this.m) {
      this.m = null;
      this.w.built.lead = false;
      this.w.reset();
    }
    this.me = null;
  }
  /** crew: the people playing (me first when solo) */
  /** how many go out on the ferry: a hundred, unless told otherwise (sixty on a small machine) */
  crowd(): number { return prefs.ferry ?? (this.lean ? 60 : 100); }
  begin(seed: number, crew: Mate[], mine: number, lead: boolean, size = 1, total = this.crowd(), join: { team: number; n: number }[] = [], bare = false) {
    this.clearMatch();
    this.strikeBooth();
    for (const s of this.stands.values()) s.av.dispose();
    this.stands.clear();
    this.stand?.av.dispose();
    this.stand = null;
    // (each match listens in on the buildings afresh)
    this.w.built.onGone = this.baseGone;
    const m = (this.m = new Match(this.w, seed, lead));
    this.w.built.lead = lead;
    m.lead = lead;
    // every match its own weather and hour, the same for everyone in it
    let h = (seed * 7919) % DAYS.reduce((a, d) => a + d.w, 0), n = 0;
    while (h >= DAYS[n].w) h -= DAYS[n++].w;
    this.w.hour(this.hour >= 0 ? this.hour : n);
    for (const c of crew) {
      const a = m.add(new Actor(c.id, c.name, c.skin));
      a.mine = c.id === mine;
      a.team = c.team ?? 0;
      a.kite = c.kite;
      this.trails.set(c.id, c.trail);
      if (a.mine) this.me = a;
    }
    m.size = size;
    m.bare = bare;
    // (the others on the ferry have been collecting too: about half of them are in something they've won)
    // (the others on the ferry have been collecting too: every kind of sailor is aboard, some in outfits they've won)
    { const here = this.cast.ready; m.fill(Math.max(0, total - crew.length), [...here, ...here, ...here, ...this.cast.skins.filter((q) => q.includes('~') && !q.endsWith('~gilt'))], join); }
    m.garrison(FIRST);
    this.met.clear();
    m.free = m.teamsLeft < 2;
    this.tip = 0;
    this.tipT = 0;
    this.prog.got = 0;
    this.prog.add('match');
    this.prog.onDone = (t, xp) => (this.hud.errand(t, xp), this.snd.play('sweet'));
    this.won = [];
    this.prog.onGain = (q) => { this.won.push(q); if (this.state === 'play') this.hud.prize(q.kind === 'skin' ? this.face(q.id) : this.menu?.art(q) ?? '', q.tier ? `Pass tier ${q.tier}` : q.how ?? 'Found', this.nameOf(q)), this.snd.play('sweet'); };
    m.viewer = this.me;
    this.crowds?.expect(m.actors.map((a) => a.skin));
    m.on = (a) => {
      this.net?.tell(a);
      this.heard(a);
    };
    m.step = (a, k, v) => this.stepped(a, k, v);
    m.zoneNews = (k) => {
      if (k === 'set') this.hud.say(m.zone.phase === 0 ? 'Storm forming' : 'The safe zone has moved', 'Get inside the white circle before it closes'), this.snd.play('bell');
      else this.hud.say('The storm is closing', ''), this.snd.play('horn');
      if (m.zone.phase >= 3) this.snd.music('late');
    };
    m.onChop = (_a, h, ref) => {
      // the bright spot: keep hitting it for double
      const good = m.sweet > 0, n = good ? (this.spot?.n ?? 0) + 1 : 0;
      if (good) this.snd.play('sweet');
      if (!h) return void (this.spot = null);
      const t = Math.abs(h.ny) > 0.8 ? new V(1, 0, 0) : new V(-h.nz, 0, h.nx).normalize(), q = new V().crossVectors(new V(h.nx, h.ny, h.nz), t), a = Math.random() * 6.28, R = 0.22 + Math.random() * 0.22;
      this.spot = { ref, x: h.x + (t.x * Math.cos(a) + q.x * Math.sin(a)) * R + h.nx * 0.05, y: clamp(h.y + (t.y * Math.cos(a) + q.y * Math.sin(a)) * R, this.me!.b.y + 0.4, this.me!.b.y + 2.2), z: h.z + (t.z * Math.cos(a) + q.z * Math.sin(a)) * R + h.nz * 0.05, t: 3, n };
    };
    m.puffAt = (x, y, z, s, h) => {
      const v = Math.hypot(s.vx, s.vy, s.vz) || 1, nx = h?.nx ?? -s.vx / v, ny = h?.ny ?? -s.vy / v, nz = h?.nz ?? -s.vz / v, mt = !h ? 'cloth' : h.solid ? this.matAt(x, y, z) : 'earth';
      if (!h) return;
      this.fx.chips(x, y, z, nx, ny, nz, mt, s.kind === 'longsight' ? 2 : 1);
      this.snd.play(mt === 'earth' || mt === 'leaf' ? 'step' : mt, [x, y, z], 1.4);
      if (h.solid && h.solid.t !== 3) this.deb.hole(x, y, z, nx, ny, nz, s.kind === 'longsight' ? 0.12 : 0.07);
      if (h.solid) this.deb.splinter(x, y, z, nx, ny, nz, mt, s.kind === 'longsight' ? 4 : 1);
    };
    m.ease = [0.6, 0.8, 1, 0.75][prefs.level] ?? 0.75;
    this.bots = new Bots(m, [0.14, 0.42, 0.85, -1][prefs.level] ?? -1);
    if (lead) m.layGround();
    const f = m.ferry;
    this.yaw = Math.atan2(f.x1 - f.x0, f.z1 - f.z0);
    this.pitch = -0.45;
    this.state = 'play';
    this.watch = -1;
    this.deadT = this.endT = 0;
    this.toldOver = false;
    this.asked.clear();
    this.hurtK = 0;
    this.menu.show(false);
    this.hud.clear();
    this.hud.show(true);
    this.hud.say('Pick your landing spot', 'Press Space to jump from the airship', true);
    this.snd.music('play');
    this.snd.play('horn');
    this.camP.set(f.x0, f.y, f.z0);
    this.w.force = true;
    this.duck = this.slip = this.auto = false;
    this.bagOpen(false, true);
    this.lock();
    this.wide();
  }
  /** (a different sailor every match) put on another of their own */
  roll() {
    const l = this.prog.wardrobe(this.cast.skins).filter((q) => this.cast.has(q) && q !== prefs.skin);
    if (l.length) (prefs.skin = l[Math.floor(Math.random() * l.length)]), savePrefs();
  }
  solo() {
    if (prefs.shuffle && this.state !== 'menu') this.roll();
    const size = [1, 2, 4][prefs.mode] ?? 1;
    this.begin(Math.floor(Math.random() * 1e9), [{ ...this.self(), id: 1, team: size > 1 ? 1 : 0 }], 1, true, size, this.crowd() || 100, size > 1 ? [{ team: 1, n: size - 1 }] : [], prefs.bare);
  }
  private trails = new Map<number, number>();
  self(): Mate {
    return { id: 0, name: prefs.name || 'Player', skin: prefs.skin, kite: this.prog.s.kite, trail: this.prog.s.trail };
  }
  quit() {
    this.paused = false;
    this.toMenu();
  }
  host() {
    this.net?.close();
    this.net = new Net(this, '');
    this.menu.draw();
  }
  join(code: string) {
    this.net?.close();
    this.net = new Net(this, code);
    this.menu.draw();
  }
  leave() {
    this.net?.close();
    this.net = null;
    if (this.state !== 'menu') this.quit();
    else this.menu.draw();
  }
  lock() {
    if (navigator.webdriver || document.pointerLockElement) return;
    const c = this.r.domElement, until = performance.now() + 2600;
    // straight from the mouse, with no acceleration, where the computer can; and again for a moment after Esc, when browsers refuse
    const ask = (raw: boolean): void => {
      if (document.pointerLockElement || this.state !== 'play' || this.paused || this.free) return;
      const no = (e?: unknown) => {
        if (raw && (e as DOMException)?.name === 'NotSupportedError') return ask(false);
        if (performance.now() < until) setTimeout(() => ask(raw), 280);
      };
      try {
        const p = c.requestPointerLock(raw ? ({ unadjustedMovement: true } as never) : undefined) as unknown as Promise<void> | undefined;
        p?.catch?.(no);
      } catch (e) { no(e); }
    };
    ask(true);
  }
  /** the whole screen, so no key reaches the browser behind the game (Ctrl is crouch, and Ctrl+W shuts a tab) */
  wide() {
    if (!prefs.full || navigator.webdriver || document.fullscreenElement) return;
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => {
      for (const w of [window, window.top]) try { (w as unknown as { navigator: { keyboard?: { lock(k: string[]): Promise<void> } } }).navigator.keyboard?.lock(['ControlLeft', 'ControlRight', 'KeyW', 'KeyT', 'KeyN', 'Tab', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'AltLeft'])?.catch(() => {}); } catch { /* not ours to ask */ }
    }, () => {});
  }

  /** what a shot does to the one who fired it */
  private jolt(W: (typeof WEAPONS)[string]) {
    const k = W.kick * (this.me!.aim ? 0.65 : 1), big = W.kick > 2;
    // a heavy gun throws the view up and lets it fall back on the mark; a light one climbs
    if (big) this.punchV += k * (W.kind === 'sniper' ? 0.42 : 0.3) * (this.scopeK > 0 ? 0.62 : 1);
    this.recoil[0] += k * (big ? 0.003 : 0.011);
    this.recoil[1] += (Math.random() - 0.5) * k * (big ? 0.003 : 0.009);
    this.shake = Math.min(1, this.shake + k * (big ? 0.11 : 0.06));
  }
  // ------------------------------------------------------------------------------- what happened, seen and heard
  /** somebody's shot went close by: the marker points to where it came from, before one that doesn't */
  private missed(a: Extract<Act, { t: 'shot' }>) {
    const m = this.m!, me = this.me!, by = m.byId.get(a.by);
    if (!by || by === me || !me.alive || me.air || m.friends(by, me)) return;
    const px = me.b.x - a.x, py = me.eye - 0.4 - a.y, pz = me.b.z - a.z;
    for (let i = 0; i < a.e.length; i += 4) {
      const dx = a.e[i] - a.x, dy = a.e[i + 1] - a.y, dz = a.e[i + 2] - a.z, l = dx * dx + dy * dy + dz * dz || 1, u = clamp((px * dx + py * dy + pz * dz) / l);
      if ((px - dx * u) ** 2 + (py - dy * u) ** 2 + (pz - dz * u) ** 2 < 12) return this.hud.struck(by.id, a.x, a.z, 'near', 0);
    }
  }
  private heard(a: Act) {
    const m = this.m!, me = this.me!, fx = this.fx, S = this.snd;
    const near = (x: number, z: number, d: number) => (x - this.cam.position.x) ** 2 + (z - this.cam.position.z) ** 2 < d * d;
    switch (a.t) {
      case 'shot': {
        const by = m.byId.get(a.by), W = WEAPONS[a.w], av = this.av.get(a.by);
        if (by === me) this.hud.calm();
        S.play(a.w, a.by === me.id ? null : [a.x, a.y, a.z]);
        av?.fire(W.kind === 'shotgun' || W.kind === 'sniper' ? 1.3 : 0.6);
        this.missed(a);
        if (!near(a.x, a.z, 460)) break;
        let x = a.x, y = a.y, z = a.z;
        if (av && av.gun.visible) (x = av.muzzle.x), (y = av.muzzle.y), (z = av.muzzle.z);
        fx.muzzle(x, y, z, W.kind === 'shotgun' || W.kind === 'sniper' ? 1.5 : W.kind === 'smg' ? 0.75 : 1);
        if (near(x, z, 40)) fx.flash(x, y, z, 14);
        for (let i = 0; i < a.e.length; i += 4) {
          const ex = a.e[i], ey = a.e[i + 1], ez = a.e[i + 2], k = a.e[i + 3];
          if (W.pellets === 1 || i % 12 === 0) fx.tracer(x, y, z, ex, ey, ez, W.kind === 'sniper' ? 2.4 : 1);
          if (k >= 2 && near(ex, ez, 70)) {
            const l = Math.hypot(x - ex, y - ey, z - ez) || 1;
            const mt = k === 3 ? 'earth' : this.matAt(ex, ey, ez);
            fx.chips(ex, ey, ez, (x - ex) / l, (y - ey) / l, (z - ez) / l, mt, W.pellets > 1 ? 0.3 : 0.6);
            if (k === 2 && near(ex, ez, 45)) {
              const q = this.w.solids.ray(ex + ((x - ex) / l) * 0.3, ey + ((y - ey) / l) * 0.3, ez + ((z - ez) / l) * 0.3, (ex - x) / l, (ey - y) / l, (ez - z) / l, 0.7, undefined, false);
              if (q?.solid && q.solid.t !== 3) this.deb.hole(q.x, q.y, q.z, q.nx, q.ny, q.nz, 0.06 + Math.random() * 0.03);
              if (Math.random() < 0.5) this.deb.splinter(ex, ey, ez, (x - ex) / l, (y - ey) / l, (z - ez) / l, mt, 1);
            }
          }
        }
        if (by === me) this.jolt(W);
        break;
      }
      case 'shell': {
        // a bolt, a pot or the one round of a long gun, on its way
        const q = a.s, W = WEAPONS[q.kind], av = this.av.get(q.by), mine = q.by === me.id;
        if (!W) { S.play('whoosh', mine ? null : [q.x, q.y, q.z]); break; }
        S.play(q.kind, mine ? null : [q.x, q.y, q.z]);
        av?.fire(W.kick > 2 ? 1.4 : 0.8);
        if (mine) this.jolt(W);
        if (!near(q.x, q.z, 460) || W.quiet) break;
        const v = Math.hypot(q.vx, q.vy, q.vz) || 1, dx = q.vx / v, dy = q.vy / v, dz = q.vz / v;
        let x = q.x, y = q.y, z = q.z;
        if (av && av.gun.visible && !(mine && this.scopeK > 0)) (x = av.muzzle.x), (y = av.muzzle.y), (z = av.muzzle.z);
        fx.flash(x, y, z, 22);
        if (mine && this.scopeK > 0) {
          // through the glass there's only a lick of flame and smoke rolling off the end
          fx.burst(3, () => ({ x: x + dx * 2.6, y: y + dy * 2.6 - 0.34, z: z + dz * 2.6, vx: dx * 4 + (Math.random() - 0.5) * 0.6, vy: -0.1 + Math.random() * 0.3, vz: dz * 4 + (Math.random() - 0.5) * 0.6, life: 0.28 + Math.random() * 0.15, s0: 0.04, s1: 0.16, r: 0.8, g: 0.8, b: 0.84, a: 0.1, drag: 3 }));
          break;
        }
        fx.muzzle(x, y, z, 1.9);
        // gas out of both sides of the brake, and dust off the ground beneath
        for (const sd of [-1, 1]) fx.burst(5, () => ({ x, y, z, vx: -dz * sd * (2 + Math.random() * 4) + dx, vy: Math.random() * 0.8, vz: dx * sd * (2 + Math.random() * 4) + dz, life: 0.35 + Math.random() * 0.3, s0: 0.07, s1: 0.42, r: 0.85, g: 0.84, b: 0.82, a: 0.35, drag: 4 }));
        break;
      }
      case 'vital': {
        const v = m.byId.get(a.id);
        if (!v || a.d <= 0) break;
        if (a.by === me.id && v !== me) {
          this.prog.add('dealt', a.d);
          if (a.head) this.prog.add('head');
          this.hud.hit(a.head);
          S.play(a.head ? 'head' : 'hit');
          if (a.broke) S.play('broke');
          this.hud.number(v.id, v.b.x, v.b.y + 1.9, v.b.z, a.d, a.head, a.sh > 0 || a.broke);
        }
        if (near(v.b.x, v.b.z, 60)) fx.burst(5, () => ({ x: v.b.x + (Math.random() - 0.5) * 0.4, y: v.b.y + 1 + Math.random() * 0.5, z: v.b.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.35, s0: 0.08, s1: 0.02, kind: 1, r: a.sh > 0 || a.broke ? 0.6 : 3.4, g: a.sh > 0 || a.broke ? 3.4 : 1.2, b: a.sh > 0 || a.broke ? 3 : 0.5, grav: 8 }));
        const from = m.byId.get(a.by);
        this.hurts.set(v.id, { t: Math.min(1, 0.35 + a.d / 60), a: from ? Math.atan2(from.b.x - v.b.x, from.b.z - v.b.z) : 0 });
        if (v === me) {
          this.hurtK = Math.min(1, this.hurtK + a.d / 45);
          this.hurtBlue = a.sh > 0;
          S.play('hurt');
          if (a.broke) S.play('broke');
          this.shake = Math.min(1, this.shake + a.d / 120);
          const by = m.byId.get(a.by);
          this.hud.calm();
          if (by && by !== me) this.hud.struck(by.id, by.b.x, by.b.z, a.sh > 0 ? 'sh' : 'hp', a.d);
        }
        break;
      }
      case 'down': {
        const v = m.byId.get(a.id), by = m.byId.get(a.by);
        if (!v) break;
        this.hud.feed(by ? by.name : '', v.name, by ? 'knocked down' : 'is down', v === me || by === me || m.friends(v, me));
        S.play('hurt', [v.b.x, v.b.y, v.b.z]);
        if (by === me) this.hud.took(v.name, me.kills, 'knocked'), S.play('broke');
        if (v === me) this.hud.say('Knocked down', 'Crawl to a friend. They can help you up'), S.play('horn');
        else if (m.friends(v, me)) this.hud.say(`${v.name} is down`, 'Get to them and hold E'), S.play('bell');
        break;
      }
      case 'up': { const v = m.byId.get(a.id); if (v) S.play('healed', v === me ? null : [v.b.x, v.b.y, v.b.z]); if (v === me) this.hud.say('Back on your feet', ''); if (a.by === me.id) this.prog.add('lift'); break; }
      case 'recall': {
        const b = m.byId.get(a.by);
        S.play('bell');
        for (const id of a.ids) {
          const v = m.byId.get(id);
          if (v && m.friends(v, me) && v !== me) this.hud.say(`${v.name} is on the way back`, '');
          if (v === me) (this.deadT = this.endT = 0), (this.watch = -1), (this.state = 'play'), this.hud.spectating(''), this.hud.say('Back you come', `${b?.name ?? 'A friend'} brought you back`), this.snd.play('kite'), (this.pitch = -0.5), this.camP.set(a.x, a.y + 110, a.z);
        }
        break;
      }
      case 'ping': {
        const b = m.byId.get(a.by);
        if (b && m.friends(b, me)) S.play(a.k === 'foe' ? 'broke' : 'sweet');
        break;
      }
      case 'hook': {
        const v = m.byId.get(a.id);
        if (!v) break;
        S.play('whoosh', v === me ? null : [v.b.x, v.b.y, v.b.z]);
        S.play('metal', [a.x, a.y, a.z], 0.7);
        fx.chips(a.x, a.y, a.z, 0, 1, 0, this.matAt(a.x, a.y, a.z));
        const o = new THREE.Mesh((this.ropeG ??= new THREE.CylinderGeometry(0.018, 0.018, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5)), this.ropeM);
        o.frustumCulled = false;
        this.w.scene.add(o);
        this.lines.push({ o, a: v, x: a.x, y: a.y, z: a.z, t: 0 });
        if (v === me) this.prog.add('hook');
        break;
      }
      case 'ride': { const v = m.byId.get(a.id); if (v) S.play('land', v === me ? null : [v.b.x, v.b.y, v.b.z], 0.5); if (v === me) this.odo = 0; break; }
      case 'hitV': { const v = m.skiffs.find((q) => q.id === a.id); if (v) S.play('metal', [v.b.x, v.b.y, v.b.z], 0.8); if (v && a.by === me.id) this.hud.hit(false); break; }
      case 'goneV': { const g = this.carM.get(a.id); if (g) g.root.removeFromParent(), this.carM.delete(a.id); break; }
      case 'elim': {
        const v = m.byId.get(a.id)!, by = m.byId.get(a.by), av = this.av.get(a.id);
        this.hud.feed(by && by !== v ? by.name : '', v.name, by && by !== v ? (WEAPONS[a.w] ? 'eliminated' : HOW[a.w] ?? 'eliminated') : HOW[a.w] ?? 'was eliminated', by === me || v === me);
        S.play('away', [v.b.x, v.b.y, v.b.z]);
        const c = this.cast.meta(v.skin).kite;
        fx.away(v.b.x, v.b.y, v.b.z, c);
        if (av) this.av.delete(a.id), this.gone.push({ av, t: 0, c });
        if (by === me && v !== me) {
          this.hud.took(v.name, me.kills, '', Math.hypot(v.b.x - me.b.x, v.b.y - me.b.y, v.b.z - me.b.z));
          S.play('elim');
          if (v.npc) this.prog.add(v.npc === 2 ? 'captain' : 'guard'), v.npc === 2 && this.prog.find('captain');
          else this.prog.add('home');
        }
        if (v === me) {
          this.deadT = 0.001;
          const mate = m.mates(me).find((q) => q.alive);
          this.watch = mate ? mate.id : a.by;
          if (mate) this.hud.say('Eliminated', `${mate.name} can take your tag to a respawn beacon and bring you back`);
          this.ghost.visible = false;
          this.hud.hint('', '');
          this.hud.prog('', 0);
        }
        break;
      }
      case 'place': {
        const p = World.pieceMatrix(a.k, a.i, a.j, a.l, a.r), x = a.i * G - HALF + 2, y = a.j * H + 1.2, z = a.l * G - HALF + 2;
        void p;
        S.play('place', [x, y, z]);
        if (a.by === me.id) this.prog.add('build');
        if (near(x, z, 50)) fx.burst(5, () => ({ x: x + (Math.random() - 0.5) * 3, y: y + (Math.random() - 0.5) * 2, z: z + (Math.random() - 0.5) * 3, vy: 0.6, life: 0.45, s0: 0.15, s1: 0.5, r: 1, g: 0.85, b: 0.65, a: 0.35 }));
        break;
      }
      case 'hitP': {
        const p = this.w.built.byId.get(a.id);
        if (p && a.by >= 0) S.play(p.mat, [p.i * G - HALF + 2, p.j * H + 1.5, p.k * G - HALF + 2], 0.8);
        break;
      }
      case 'hitW': {
        const p = m.propById.get(a.id);
        if (p && p.mat) S.play(p.t === 'bush' ? 'leaf' : p.mat, [p.x, p.y + 1, p.z], 0.8);
        break;
      }
      case 'goneW': this.topple(m.propById.get(a.id)!); break;
      case 'mats': if (a.id === me.id) this.prog.add('timber', a.n); if (a.id === me.id) this.gainT = { m: a.m, n: (this.gainT && this.gainT.m === a.m && this.gainT.t > 0.4 ? this.gainT.n : 0) + a.n, t: 1 }; break;
      case 'chest': { const c = m.chests.find((q) => q.id === a.id); if (a.by === me.id) this.prog.add('chest'), c?.big && this.prog.add('crate'), this.prog.find(c?.big || c?.lock ? 'crate' : 'chest'); if (c) S.play('chest', [c.x, c.y, c.z]), fx.burst(14, () => ({ x: c.x, y: c.y + 0.5, z: c.z, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.7, s0: 0.07, s1: 0.01, kind: 1, r: 5, g: 3.2, b: 1, grav: 6 })); break; }
      case 'take': if (a.by === me.id) S.play('take'); break;
      case 'boom': fx.boom(a.x, a.y, a.z, a.r); S.play('boom', [a.x, a.y, a.z]); this.shake = Math.min(1, this.shake + clamp(1 - Math.hypot(a.x - me.b.x, a.z - me.b.z) / 26) * 0.9); break;
      case 'vent': S.play('vent', [a.x, a.y, a.z]); break;
      case 'heal': if (a.id === me.id) S.play('healed'); else S.play('use', this.placeOf(a.id)); { const v = m.byId.get(a.id); if (v) fx.burst(10, () => ({ x: v.b.x + (Math.random() - 0.5) * 0.8, y: v.b.y + Math.random() * 1.4, z: v.b.z + (Math.random() - 0.5) * 0.8, vy: 1.4, life: 0.8, s0: 0.07, s1: 0.02, kind: 1, r: ITEMS[a.item].sh ? 0.4 : 1.6, g: 3, b: ITEMS[a.item].sh ? 2.8 : 0.6 })); } break;
      case 'buy': { const s = m.shops.find((q) => q.p.id === a.id); if (s) S.play('chest', a.by === me.id ? null : [s.p.x, s.p.y, s.p.z]); break; }
      case 'door': { const p = this.w.built.byId.get(a.id); if (p) S.play('wood', a.by === me.id ? null : [p.i * G - HALF, p.j * H + 1, p.k * G - HALF], 0.55); break; }
      case 'trap': S.play('place', [a.x, a.y, a.z]); break;
      case 'snap': { const q = m.traps.find((o) => o.id === a.id); if (q) S.play('metal', [q.x, q.y, q.z]); break; }
      case 'light': { const f = m.fires.find((q) => q.p.id === a.id); if (f) S.play('vent', [f.p.x, f.p.y, f.p.z], 0.5); if (a.by === me.id) this.prog.add('fire'); break; }
      case 'gust':
        S.play('vent', [a.x, a.y, a.z]);
        fx.burst(46, () => { const q = Math.random() * 6.28, v = 9 + Math.random() * 9; return { x: a.x, y: a.y + Math.random() * 0.8, z: a.z, vx: Math.cos(q) * v, vy: 2 + Math.random() * 6, vz: Math.sin(q) * v, life: 0.6, s0: 0.3, s1: 1.1, r: 0.9, g: 0.97, b: 1, a: 0.5 }; });
        for (let n = 0; n < 3; n++) fx.add({ x: a.x, y: a.y + 0.2 + n * 0.5, z: a.z, life: 0.4 + n * 0.1, s0: 0.5, s1: 7, kind: 4, r: 1, g: 1.4, b: 1.6 });
        break;
      case 'wear': { const v = m.byId.get(a.id); if (v) S.play('cut', v === me ? null : [v.b.x, v.b.y, v.b.z]), fx.burst(18, () => ({ x: v.b.x + (Math.random() - 0.5), y: v.b.y + Math.random() * 1.7, z: v.b.z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.9, s0: 0.12, s1: 0.06, r: 0.35, g: 0.6, b: 0.2 })); break; }
      case 'cast': {
        const o = new THREE.Mesh((this.ropeG ??= new THREE.CylinderGeometry(0.018, 0.018, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5)), this.ropeM);
        o.frustumCulled = false;
        this.w.scene.add(o);
        this.casts.get(a.id)?.o.removeFromParent();
        this.casts.set(a.id, { o, x: a.x, z: a.z, t: 0 });
        S.play('whoosh', a.id === me.id ? null : this.placeOf(a.id));
        break;
      }
      case 'land':
        fx.burst(16, () => ({ x: a.x, y: 0.1, z: a.z, vx: (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 4, vz: (Math.random() - 0.5) * 3, life: 0.7, s0: 0.14, s1: 0.04, r: 0.85, g: 0.95, b: 1, a: 0.85 }));
        if (a.id === me.id) S.play('sweet'), this.prog.add('fish');
        break;
      case 'flare': {
        S.play('lobber', [a.x, a.y, a.z]);
        // a red star, climbing on its own smoke
        for (let n = 0; n < 34; n++) fx.add({ x: a.x + Math.sin(n * 0.5) * n * 0.02, y: a.y + 2 + n * 1.5, z: a.z + Math.cos(n * 0.5) * n * 0.02, vy: 0.6, life: 1.4 + n * 0.09, s0: 0.25, s1: 1.4, r: 0.95, g: 0.42, b: 0.34, a: 0.55 });
        fx.add({ x: a.x, y: a.y + 53, z: a.z, vy: -1.5, life: 9, s0: 4.5, s1: 1.2, kind: 5, r: 5, g: 0.9, b: 0.5 });
        break;
      }
      case 'crate': this.hud.say('Supply drop incoming', 'Follow the gold marker on your map'); S.play('bell'); break;
    }
  }
  private ropeG: THREE.BufferGeometry | null = null;
  private ropeM = new THREE.MeshBasicMaterial({ color: 0x4a3a28 });
  private tip = 0;
  private looseT = 0;
  private tipT = 0;
  /** the first few sailings: one thing at a time, when it's of use, gone once done */
  private teach(a: Actor, dt: number) {
    if (this.prog.s.games > 3 || !a.alive) return this.hud.tip('');
    const armed = a.slots.some((q) => q && WEAPONS[q.id]), T: [string, boolean, boolean][] = [
      [`Aim for a place on the map, then press ${cap('jump')} to jump`, a.air === 3, a.air !== 3],
      [`Follow the glow. ${cap('use')} opens chests and takes weapons`, !a.air, armed],
      [`${cap('axe')} then left click: hit trees and walls for something to build with`, !a.air, a.mats.wood + a.mats.stone + a.mats.metal >= 40],
      [`${cap('wall')} puts up a wall, ${cap('ramp')} stairs. Click to place`, !a.air, this.prog.s.did.build > 0],
      [`Look at your own wall and press ${cap('edit')}: click tiles out for a window or a door, ${cap('edit')} again to confirm`, !a.air, !!this.prog.s.did.cut],
      [`<span class="key">Middle click</span> places a marker. ${cap('map')} opens the map, ${cap('bag')} your inventory`, !a.air, false],
    ];
    this.tipT += dt;
    const t = T[this.tip];
    if (!t) return this.hud.tip('');
    if (t[2] || this.tipT > (this.tip ? 26 : 60)) return void (this.tip++, (this.tipT = -1.5), this.hud.tip(''));
    this.hud.tip(t[1] && this.tipT > 0 ? t[0] : '');
  }
  private toldOver = false;
  private gainT: { m: Mat; n: number; t: number } | null = null;
  private placeOf(id: number): [number, number, number] | null {
    const v = this.m!.byId.get(id);
    return v ? [v.b.x, v.b.y + 1, v.b.z] : null;
  }
  private matAt(x: number, y: number, z: number): string {
    let mt = 'earth';
    this.w.solids.near(x, z, 0.25, (s) => {
      if (y > s.y0 - 0.2 && y < s.y1 + 0.2 && x > s.x0 - 0.2 && x < s.x1 + 0.2 && z > s.z0 - 0.2 && z < s.z1 + 0.2) mt = (s.ref as Piece | null)?.mat ?? 'wood';
    });
    return mt;
  }
  private crumble(p: Piece, fell: boolean) {
    const x = p.i * G - HALF + (p.kind === 'wall' && p.rot ? 0 : 2), y = p.j * H, z = p.k * G - HALF + (p.kind === 'wall' && !p.rot ? 0 : 2);
    if ((x - this.cam.position.x) ** 2 + (z - this.cam.position.z) ** 2 > 130 ** 2) return;
    this.fx.collapse(x, y, z, p.mat);
    const me = this.cam.position, l = Math.hypot(x - me.x, z - me.z) || 1;
    if (l < 75) this.deb.shatter(x, y, z, p.mat, p.kind !== 'wall', !!(p.rot & 1), fell ? 0 : (x - me.x) / l, fell ? 0 : (z - me.z) / l);
    this.deb.forget(x, y, z);
    this.snd.play('crash', [x, y, z], fell ? 0.6 : 1);
  }
  /** a tree goes over; smaller things just come apart */
  private topple(p: Prop) {
    this.snd.play('crash', [p.x, p.y, p.z], p.tree ? 1 : 0.6);
    const d = Math.hypot(p.x - this.cam.position.x, p.z - this.cam.position.z);
    if (d > 130) return;
    if (!p.tree && d < 70) this.deb.shatter(p.x, p.y, p.z, p.mat ?? 'wood', false, Math.random() < 0.5, 0, 0, 0.5);
    if (!p.tree || p.t === 'bush') return this.fx.collapse(p.x, p.y, p.z, p.t === 'bush' ? 'wood' : p.mat ?? 'wood');
    const g = new THREE.Group();
    for (const s of p.pool.shapes(1)) {
      const gg = s.geometry.clone(), n = gg.getAttribute('position').count;
      gg.deleteAttribute('iTint');
      const o = new THREE.InstancedMesh(gg, s.material as THREE.Material, 1);
      gg.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(p.inst.tint), 4));
      o.setMatrixAt(0, new THREE.Matrix4().makeRotationY(p.yaw).scale(new V(p.s, p.s, p.s)));
      o.frustumCulled = false;
      o.castShadow = true;
      o.receiveShadow = true;
      g.add(o);
      void n;
    }
    g.position.set(p.x, p.y, p.z);
    this.w.scene.add(g);
    const a = Math.atan2(p.x - this.cam.position.x, p.z - this.cam.position.z);
    this.falls.push({ o: g, t: 0, ax: new V(Math.cos(a), 0, -Math.sin(a)), v: 0.25 });
    this.fx.burst(12, () => ({ x: p.x + (Math.random() - 0.5) * 3, y: p.y + 3 + Math.random() * 3, z: p.z + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 2, vy: Math.random(), vz: (Math.random() - 0.5) * 2, life: 1.6, s0: 0.09, s1: 0.06, kind: 7, r: 0.5, g: 0.5, b: 0.12, grav: 2.4, drag: 1.6, vr: 5 }));
  }
  private stepped(a: Actor, k: string, v: number) {
    if (k === 'leap' && a === this.me) this.hud.calm();
    if (k === 'slide' && a === this.me) this.prog.add('slide');
    if (k === 'rail') { this.snd.play('metal', a === this.me ? null : [a.b.x, a.b.y, a.b.z]); this.prog.add('rope'); return; }
    if (k === 'boing') {
      this.snd.play('vent', a === this.me ? null : [a.b.x, a.b.y, a.b.z]);
      this.fx.add({ x: a.b.x, y: a.b.y + 0.1, z: a.b.z, life: 0.35, s0: 0.6, s1: 3, kind: 4, r: 1.6, g: 1.2, b: 0.5 });
      if (a === this.me) this.prog.add('bounce');
    }
    if (k === 'bump') {
      this.snd.play('crash', a === this.me ? null : [a.b.x, a.b.y, a.b.z], 0.4 + v * 0.6);
      if (a === this.me) this.shake = Math.min(1, this.shake + v * 0.7);
      this.fx.burst(8, () => ({ x: a.b.x + (Math.random() - 0.5) * 2, y: a.b.y + 0.4, z: a.b.z + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 6, life: 0.6, s0: 0.08, s1: 0.03, kind: 2, r: 0.55, g: 0.35, b: 0.16, grav: 13, vr: 9 }));
    }
    const p: [number, number, number] | null = a === this.me ? null : [a.b.x, a.b.y, a.b.z];
    if (k === 'land') {
      this.snd.play('land', p, v);
      if (v > 0.3) this.fx.burst(7, () => ({ x: a.b.x, y: a.b.y + 0.08, z: a.b.z, vx: (Math.random() - 0.5) * 4, vy: 0.5, vz: (Math.random() - 0.5) * 4, life: 0.5, s0: 0.12, s1: 0.5, r: 0.8, g: 0.72, b: 0.6, a: 0.4, drag: 3 }));
      if (a === this.me) this.shake = Math.min(1, this.shake + v * 0.2);
    } else if (['jump', 'slide', 'kite', 'cut', 'reload', 'loaded', 'empty', 'whoosh', 'use'].includes(k)) this.snd.play(k, p);
    else if (k === 'leap') this.snd.play('whoosh', p);
    else if (k === 'chop') {
      const h = this.w.solids.ray(a.b.x, a.eye, a.b.z, Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch), 3);
      if (h) this.fx.chips(h.x, h.y, h.z, h.nx, h.ny, h.nz, this.matAt(h.x, h.y, h.z)), Math.hypot(h.x - this.cam.position.x, h.z - this.cam.position.z) < 40 && this.deb.splinter(h.x, h.y, h.z, h.nx, h.ny, h.nz, this.matAt(h.x, h.y, h.z), 2);
      if (a === this.me) this.shake = Math.min(1, this.shake + 0.12);
    }
  }

  // ------------------------------------------------------------------------------- hands on the keys
  private controls() {
    const c = this.r.domElement;
    const typing = (e: Event) => e.target instanceof HTMLInputElement;
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      // (a panel's own buttons still answer to Tab, Enter and Space)
      const panel = this.paused && !e.ctrlKey && (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space');
      if (this.state !== 'menu' && !e.metaKey && !panel) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this.hits.add(e.code);
      this.snd.start();
      if (e.code === 'Escape' && this.state === 'play' && !document.pointerLockElement) {
        if (this.bag) this.bagOpen(false);
        else if (this.big) this.chart(false);
        else this.pause(!this.paused);
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => (this.keys.clear(), (this.mouse.l = this.mouse.r = false)));
    c.addEventListener('mousedown', (e) => {
      this.snd.start();
      if (this.state === 'play' && !document.pointerLockElement && !this.paused && !this.free) this.lock();
      if (e.button === 0) (this.mouse.l = true), this.hits.add('Click');
      if (e.button === 2) (this.mouse.r = true), this.hits.add('Alt');
      if (e.button === 1) e.preventDefault(), this.hits.add('Ping');
    });
    addEventListener('mouseup', (e) => (e.button === 0 ? (this.mouse.l = false) : e.button === 2 && (this.mouse.r = false)));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => {
      if (this.state !== 'play') return;
      // (crouched, Ctrl is down, and the browser would zoom the page)
      if (e.ctrlKey) e.preventDefault();
      if (!this.paused && !this.free) this.hits.add(e.deltaY > 0 ? 'WheelDown' : 'WheelUp');
    }, { passive: false });
    // the mouse has got away in the middle of a match: one click anywhere brings it back
    this.hud.grab.addEventListener('mousedown', (e) => (e.preventDefault(), this.snd.start(), this.lock(), this.wide()));
    // a stray Ctrl+W asks first
    addEventListener('beforeunload', (e) => { if (this.state === 'play' && this.me?.alive && !navigator.webdriver) e.preventDefault(); });
    document.addEventListener('mousemove', (e) => {
      if (!document.pointerLockElement || this.state === 'menu') return;
      const W = this.me && WEAPONS[this.me.held], k = 0.0021 * prefs.sens * (this.scopeK > 0.4 && W ? (Math.tan((33 / W.zoom) * (Math.PI / 180)) / 0.649) * 1.35 * prefs.scope : this.me?.aim && W ? 0.62 / Math.sqrt(W.kind === 'sniper' ? 1.45 : W.zoom) + 0.18 : 1);
      if (this.emoting) { const v = this.wheelV, l = Math.hypot(v[0] + e.movementX, v[1] + e.movementY), k = l > 110 ? 110 / l : 1; this.wheelV = [(v[0] + e.movementX) * k, (v[1] + e.movementY) * k]; return; }
      if (Math.abs(e.movementX) > 1) this.still = 0;
      this.yaw -= clamp(e.movementX, -220, 220) * k;
      this.pitch = clamp(this.pitch - clamp(e.movementY, -220, 220) * k * (prefs.invert ? -1 : 1), -1.42, 1.42);
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.free) return;
      if (!document.pointerLockElement && this.state === 'play' && this.me?.alive && !this.paused) this.pause(true);
    });
    addEventListener('pointerdown', () => this.snd.start(), { once: true });
    this.hud.root.querySelector('.bigmap canvas')!.addEventListener('click', (e) => {
      const q = e as MouseEvent, b = (q.target as HTMLElement).getBoundingClientRect();
      this.mark(((q.clientX - b.left) / b.width - 0.5) * HALF * 1.972, ((q.clientY - b.top) / b.height - 0.5) * HALF * 1.972);
    });
  }
  pause(on: boolean) {
    this.paused = on;
    this.keys.clear();
    this.mouse.l = this.mouse.r = false;
    this.menu.pause(on);
    if (on) document.exitPointerLock?.();
    else this.lock(), this.wide();
  }
  private down(k: string) {
    return this.keys.has(k) || this.virtual.has(k);
  }
  press(k: string) {
    this.hits.add(k);
  }
  /** is the key for this held; was it just pressed */
  private on(d: Do) {
    return this.virtual.has('@' + d) || codes(d).some((c) => this.down(c));
  }
  private did(d: Do) {
    return !this.paused && (this.hits.has('@' + d) || codes(d).some((c) => this.hits.has(c)));
  }
  /** crouched by a tap; sliding for as long as it's held; running on by itself */
  private duck = false;
  private slip = false;
  private auto = false;
  look(yaw: number, pitch: number) {
    this.yaw = yaw;
    this.pitch = pitch;
  }

  private readInput(): Input {
    const i = emptyInput();
    if (this.paused) return Object.assign(i, { yaw: this.yaw, pitch: this.pitch });
    i.mx = (this.on('right') ? 1 : 0) - (this.on('left') ? 1 : 0);
    i.mz = (this.on('fore') ? 1 : 0) - (this.on('back') ? 1 : 0);
    if (this.did('auto')) this.auto = !this.auto;
    if (i.mz) this.auto = false;
    if (this.auto) i.mz = 1;
    i.yaw = this.yaw;
    i.pitch = this.pitch;
    i.jump = this.on('jump');
    i.sprint = this.on('sprint');
    const a = this.me;
    if (this.did('crouch')) {
      if (a && Math.hypot(a.b.vx, a.b.vz) > 5.6 && !this.duck) this.slip = true;
      else this.duck = !this.duck;
    }
    if (!this.on('crouch')) this.slip = false;
    // jumping, running or leaving the ground stands you up
    if (this.duck && (i.jump || (i.sprint && (i.mx || i.mz)) || a?.air || a?.swim || a?.ride || a?.down)) this.duck = false;
    i.crouch = this.slip || this.duck;
    i.fire = this.mouse.l || this.virtual.has('Fire');
    i.aim = this.mouse.r || this.virtual.has('Aim');
    i.reload = this.did('reload');
    // a game pad, if there's one
    const p = this.padOn || this.beat % 30 === 0 ? navigator.getGamepads?.()[0] : null;
    this.padOn = !!p;
    if (p) {
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), b = (n: number) => !!p.buttons[n]?.pressed;
      const lx = dz(p.axes[0]), ly = dz(p.axes[1]), rx = dz(p.axes[2]), ry = dz(p.axes[3]);
      if (lx || ly) (i.mx = lx), (i.mz = -ly);
      const k = (this.me?.aim ? 0.018 : 0.042) * prefs.sens;
      this.yaw -= rx * Math.abs(rx) * k;
      this.pitch = clamp(this.pitch - ry * Math.abs(ry) * k * 0.7, -1.42, 1.42);
      i.jump ||= b(0);
      i.crouch ||= b(11);
      i.sprint ||= b(10) || Math.hypot(lx, ly) > 0.95;
      i.fire ||= b(7);
      i.aim ||= b(6);
      const edge = (n: number, key: string) => {
        if (b(n) && !this.pad.has(n)) this.hits.add(key);
        b(n) ? this.pad.add(n) : this.pad.delete(n);
      };
      edge(2, '@use');
      edge(2, '@reload');
      edge(1, '@build');
      edge(5, 'WheelDown');
      edge(4, 'WheelUp');
      edge(8, '@map');
      edge(12, '@emote');
      edge(3, '@axe');
      i.reload ||= this.did('reload');
    }
    return i;
  }
  private pad = new Set<number>();

  /** the big chart, with the pointer let go so it can be marked */
  private chart(on: boolean) {
    this.big = on;
    this.free = on;
    if (on) document.exitPointerLock?.();
    else this.lock();
  }
  mark(x: number, z: number) {
    const m = this.m, a = this.me;
    if (!m || !a) return;
    m.act({ t: 'ping', by: a.id, k: 'go', x, y: Math.max(0, this.w.isl.heightAt(x, z)), z, n: '' });
  }
  /** point something out to the crew: somebody, something worth having, or just a place */
  private ping(a: Actor) {
    const m = this.m!, d = [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)] as const, o = this.camP.clone().addScaledVector(new V(...d), Math.max(0, new V(a.b.x, a.eye, a.b.z).sub(this.camP).dot(new V(...d)))), h = this.w.solids.ray(o.x, o.y, o.z, d[0], d[1], d[2], 420), w = m.trace(o.x, o.y, o.z, d[0], d[1], d[2], h ? h.t : 420, a.id);
    if (w && !m.friends(w.a, a)) return m.act({ t: 'ping', by: a.id, k: 'foe', x: w.a.b.x, y: w.a.b.y + 1, z: w.a.b.z, n: '' });
    if (!h) return;
    let n = '', bd = 2.2;
    for (const q of m.drops.values()) { const l = Math.hypot(q.x - h.x, q.y - h.y, q.z - h.z); if (l < bd && q.kind !== 'a' && q.kind !== 'm') (bd = l), (n = WEAPONS[q.item]?.name ?? ITEMS[q.item]?.name ?? 'Player tag'); }
    for (const q of m.chests) { const l = Math.hypot(q.x - h.x, q.y - h.y, q.z - h.z); if (!q.open && l < bd) (bd = l), (n = q.big ? 'Supply drop' : 'Chest'); }
    m.act({ t: 'ping', by: a.id, k: n ? 'loot' : 'go', x: h.x, y: h.y, z: h.z, n });
  }
  /** one frame of being this person */
  private playFrame(dt: number) {
    const m = this.m!, a = this.me!, i = this.readInput(), hit = (k: string) => !this.paused && this.hits.has(k);
    if (this.did('map') && !this.bag) this.chart(!this.big);
    if (this.did('bag') && !this.big && a.alive && !m.over) this.bagOpen(!this.bag);
    else if (this.bag && (!a.alive || m.over)) this.bagOpen(false);
    if (a.alive && !m.over) {
      for (let n = 1; n <= 5; n++)
        if (this.did(('s' + n) as Do)) {
          if (this.emoting) this.strike(a, this.wheelPage * 8 + n - 1);
          else if (!a.down) m.select(a, n);
        }
      if (a.cur) this.lastCur = a.cur;
      // the axe in hand, and whatever it was put away for back again
      if (this.did('axe') && !a.down) m.select(a, a.cur || a.build ? 0 : this.lastCur);
      // the trap key: whichever board is in the bag comes to hand
      if (this.did('trap') && !a.down) { const n = a.slots.findIndex((q) => q && (q.id === 'spring' || q.id === 'thorn')); if (n >= 0) m.select(a, n + 1); else this.snd.play('no'); }
      // along the bench to the next empty seat
      if (a.ride && this.did('crouch')) { const v = m.aboard(a); if (v) { let n = -1; for (let q = 1; q < v.seats.length; q++) if (v.seats[(a.seat + q) % v.seats.length] === null) { n = (a.seat + q) % v.seats.length; break; } if (n >= 0) m.act({ t: 'ride', id: a.id, s: v.id, seat: n }), this.snd.play('ui'); else this.snd.play('no'); } }
      if (hit('Ping') || this.did('ping')) this.ping(a);
      if (this.did('emote')) (this.emoting = !this.emoting), (this.wheelV = [0, 0]), (this.wheelHeld = this.emoting);
      if (this.emoting) {
        // the wheel: push the mouse toward one and let go of the key, or click; the scroll wheel turns to the other eight
        const [vx, vy] = this.wheelV, far = Math.hypot(vx, vy), sel = far > 30 ? (Math.round((Math.atan2(vx, -vy) / (Math.PI * 2)) * 8) + 8) % 8 : -1;
        const pages = Math.ceil(this.dances.length / 8);
        if (hit('WheelDown') || hit('WheelUp')) (this.wheelPage = (this.wheelPage + (hit('WheelDown') ? 1 : pages - 1)) % pages), this.hits.delete('WheelDown'), this.hits.delete('WheelUp'), this.snd.play('ui');
        const let2 = this.wheelHeld && !this.on('emote');
        if (let2) this.wheelHeld = false;
        if ((hit('Click') || let2) && sel >= 0) this.strike(a, this.wheelPage * 8 + sel);
        else if (hit('Click')) this.emoting = false;
        i.fire = i.aim = false;
        this.mouse.l = false;
        this.wheelSel = sel;
      }
      const w = (hit('WheelDown') ? 1 : 0) - (hit('WheelUp') ? 1 : 0);
      if (w && !a.build) {
        let n = a.cur;
        for (let k = 0; k < 6; k++) if (((n = (n + w + 6) % 6), n === 0 || a.slots[n - 1])) break;
        m.select(a, n);
      }
      // building
      const can = !a.air && !a.down && !a.ride && !a.rope, up = (v: PieceKind) => ((a.build = true), (this.kind = v), (a.emote = ''), (a.use = a.reload = 0), this.ed && this.endEdit(), this.snd.play('ui'));
      for (const v of ['wall', 'floor', 'ramp', 'cone'] as const) if (can && this.did(v)) up(v);
      // between the two rows: what you shoot with, and what you build with
      if (this.did('build')) {
        if (a.build) (a.build = false), this.snd.play('ui');
        else if (can) up('wall');
      }
      if (m.bare && a.build) (a.build = false), this.snd.play('no'), this.hud.hint('', 'No building in this match');
      if (a.build && w) {
        const o: PieceKind[] = ['wall', 'floor', 'ramp', 'cone'];
        this.kind = o[(o.indexOf(this.kind) + w + 4) % 4];
      }
      if (a.build && hit('Alt')) this.mat = this.mat === 'wood' ? 'stone' : this.mat === 'stone' ? 'metal' : 'wood';
      if (a.build && this.did('turn')) this.turn = (this.turn + 1) % 4;
      if (this.did('edit')) this.edit(a);
      if (this.did('mend')) this.mend(a);
      if (this.ed) this.editing(a, i);
      if (i.mx || i.mz || i.jump) a.emote = '';
      if (a.build) i.aim = false;
      const b = a.b;
      for (let q = 0, n = Math.max(1, Math.ceil(dt / 0.0168)); q < n; q++) m.move(a, i, dt / n);
      // what the camera's middle is on, starting level with the player
      const d = new V(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)), from = this.camP.clone().addScaledVector(d, Math.max(0, new V(b.x, a.eye, b.z).sub(this.camP).dot(d)));
      if (this.spot) {
        const s = new V(this.spot.x, this.spot.y, this.spot.z).sub(this.camP).normalize();
        m.sweet = s.dot(d) > Math.cos(0.062) ? 1 : 0;
        this.spot.t -= dt;
        if (this.spot.t <= 0 || a.held !== 'axe' || a.build) this.spot = null;
      } else m.sweet = 0;
      m.hands(a, i, dt, [from.x, from.y, from.z], [d.x, d.y, d.z]);
      m.tend(a, dt);
      if (a.ride && a.seat === 0) { const v = Math.hypot(b.vx, b.vz) * dt; this.odo += v; if (this.odo > 10) this.prog.add('sail', this.odo), (this.odo = 0); }
      this.placing(a, i, dt);
      { const go = this.did('use'); if (go || a.lifting || this.on('use') || !this.w.thrift || this.beat % 3 === 0) this.reachFor(a, go); }
    } else {
      this.ghost.visible = false;
      if (this.ed) this.endEdit();
      if (!a.alive) {
        this.deadT += dt;
        const w = m.byId.get(this.watch);
        if (!w?.alive && this.deadT > 1.8) this.watch = (m.mates(a).find((q) => q.alive) ?? m.actors.find((q) => q.alive && !q.npc))?.id ?? -1;
        if (hit('Click')) {
          const mates = m.mates(a).filter((q) => q.alive), l = mates.length ? mates : m.actors.filter((q) => q.alive && !q.npc), k = l.findIndex((q) => q.id === this.watch);
          if (l.length) this.watch = l[(k + 1) % l.length].id;
        }
        this.hud.spectating(this.deadT > 1.8 ? m.byId.get(this.watch)?.name ?? '' : '');
      }
    }
    this.hud.emotes(this.emoting && a.alive, this.wheelPage, this.wheelSel, this.wheelV, this.emoting ? this.dances.map((e) => e.name) : [], this.emoting ? this.dances.map((e) => this.pics.get(e.id) ?? '') : []);
    this.teach(a, dt);
    this.hud.guide(prefs.guide && a.alive && !m.over && !this.big && !this.bag ? (this.ed ? 'edit' : a.build ? 'build' : a.air ? 'air' : 'fight') : '');
    const loose = a.alive && !m.over && !this.paused && !this.free && !document.pointerLockElement && !navigator.webdriver;
    this.looseT = loose ? this.looseT + dt : 0;
    hide(this.hud.grab, this.looseT < 0.45);
    if (this.bag) this.hud.bagDraw();
  }
  private placing(a: Actor, i: Input, dt: number) {
    this.placeT -= dt;
    this.hud.buildBar(a.build, this.kind);
    // how much is left in what you're looking at, while you've the plans or the axe out
    if ((a.build || !a.cur) && !a.air && !a.ride && !this.ed) {
      const d = this.sight(), o = this.camP, h = this.w.solids.ray(o.x, o.y, o.z, d.x, d.y, d.z, 34, undefined, false), p = h?.solid?.ref as Piece | undefined;
      this.hud.left(p && 'key' in p && !p.dead ? p : null);
    } else this.hud.left(null);
    if (!a.build || a.air || a.swim) return void (this.ghost.visible = false);
    const g = Match.ghost(a, this.kind, this.pitch, this.turn, (i, j, l) => this.w.built.get('ramp', i, j, l, 0) ?? undefined), shape = this.preV(this.kind, g.r), key = this.kind + shape;
    if (this.ghost.userData.k !== key) {
      this.ghost.geometry.dispose();
      this.ghost.geometry = pieceGeo(this.kind, 'bwood', shape, 1).build();
      this.ghost.userData.k = key;
    }
    if (this.ed?.blue) return void (this.ghost.visible = false);
    World.pieceMatrix(this.kind, g.i, g.j, g.l, shape[0] === 'p' ? 0 : g.r, this.ghost.matrix);
    this.ghost.matrixAutoUpdate = false;
    this.ghost.matrixWorldNeedsUpdate = true;
    // out of one material: on to the next that there's enough of
    if (a.mats[this.mat] < 10) this.mat = (['wood', 'stone', 'metal'] as Mat[]).find((q) => a.mats[q] >= 10) ?? this.mat;
    const B = this.w.built, taken = !!B.get(this.kind, g.i, g.j, g.l, g.r), ok = !taken && B.supported(this.kind, g.i, g.j, g.l, g.r) && a.mats[this.mat] >= 10;
    this.ghost.visible = !taken;
    this.ghostM.color.set(ok ? 0x58c8ff : 0xff5a44);
    this.ghostM.opacity = 0.3 + Math.sin(this.t * 6) * 0.05;
    if (i.fire && ok && this.placeT <= 0) {
      if (this.m!.raise(a, this.kind, g.i, g.j, g.l, g.r, this.mat, shape)) (this.placeT = 0.09), (this.shake = Math.min(1, this.shake + 0.05));
    } else if (i.fire && this.hits.has('Click') && !ok) {
      this.snd.play('no');
      if (a.mats[this.mat] < 10) {
        const o = (['wood', 'stone', 'metal'] as Mat[]).find((q) => a.mats[q] >= 10);
        if (o) this.mat = o;
      }
    }
  }
  // ------------------------------------------------------------------------------- editing
  /** the piece being cut, and which of its tiles are to go */
  private ed: { p: Piece; m: number; n: number; paint: boolean | null; path: number[]; was: string; blue: boolean; held: boolean; r: number } | null = null;
  private edM: THREE.InstancedMesh | null = null;
  private ours(p: Piece, a: Actor) {
    const o = this.m!.byId.get(p.owner);
    return !p.static && !!o && this.m!.friends(a, o);
  }
  private sight() {
    return new V(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
  }
  private facing(a: Actor): Piece | null {
    // the nearest of ours the eye's line goes through, holes and all
    const d = this.sight(), o = this.camP, B = this.w.built, I = Math.floor((a.b.x + HALF) / G), K = Math.floor((a.b.z + HALF) / G), J = Math.floor((a.b.y + 0.6) / H);
    let best: Piece | null = null, bt = 99;
    for (let k = K - 1; k <= K + 2; k++) for (let i = I - 1; i <= I + 2; i++) for (let j = J - 1; j <= J + 2; j++)
      for (const [kind, rot] of [['wall', 0], ['wall', 1], ['floor', 0], ['ramp', 0]] as const) {
        const p = B.get(kind, i, j, k, rot);
        if (!p || !this.ours(p, a)) continue;
        const h = this.onPiece(p, o, d);
        if (h && h.t < bt && Math.hypot(h.x - a.b.x, h.y - a.eye, h.z - a.b.z) < 5.4) (bt = h.t), (best = p);
      }
    return best;
  }
  /** make good a battered piece of ours, for a little of what it's made of */
  private mend(a: Actor) {
    const p = a.air || a.down || a.ride ? null : this.facing(a), cost = p ? Math.max(1, Math.ceil(10 * (1 - p.hp / p.max))) : 0;
    if (!p || p.up < 1 || p.hp >= p.max || a.mats[p.mat] < cost) return void this.snd.play('no');
    a.mats[p.mat] -= cost;
    this.m!.act({ t: 'mend', id: p.id, by: a.id });
    this.snd.play('place', null, 0.8);
  }
  // ------------------------------------------------------------------------------- what you're carrying
  private bag = false;
  private lastCur = 1;
  private bagOpen(on: boolean, quiet = false) {
    if (on === this.bag) return;
    this.bag = this.free = on;
    this.hud.bagShow(on ? { a: () => this.me, swap: (x, y) => this.swap(x, y), drop: (n) => this.letGo(n), done: () => this.bagOpen(false) } : null);
    if (quiet) return;
    this.snd.play('ui');
    if (on) document.exitPointerLock?.();
    else this.lock();
  }
  private swap(x: number, y: number) {
    const a = this.me!, s = a.slots;
    [s[x], s[y]] = [s[y], s[x]];
    if (a.cur === x + 1) a.cur = s[y] ? y + 1 : 0;
    else if (a.cur === y + 1) a.cur = s[x] ? x + 1 : 0;
    this.snd.play('ui');
  }
  private letGo(n: number) {
    const a = this.me!;
    if (!a.slots[n] || a.air || a.down) return;
    this.m!.put(a, n);
    if (a.cur === n + 1) (a.cur = 0), (a.reload = a.use = 0);
    this.snd.play('ui');
  }
  /** shapes chosen before a piece goes up, kept for each kind until they're reset; stairs remember which way they were drawn facing */
  private pre: Record<PieceKind, { v: string; r: number }> = { wall: { v: 'solid', r: 0 }, floor: { v: 'solid', r: 0 }, ramp: { v: 'solid', r: 0 }, cone: { v: 'solid', r: 0 } };
  private preV(kind: PieceKind, r: number): string {
    const q = this.pre[kind], path = kind === 'ramp' ? pathOf(q.v) : null;
    if (!path) return q.v;
    // turned with the player: a quarter at a time
    const t = (c: number) => (c >> 1) + (1 - (c & 1)) * 2;
    let l = path;
    for (let n = (r - q.r + 4) % 4; n > 0; n--) l = l.map(t);
    return 'p' + l.join('');
  }
  /** pick up the piece you're looking at; the same key again, and it's cut. With a blueprint in hand, the blueprint */
  private edit(a: Actor) {
    if (this.ed) return this.cut();
    if (a.air || a.down || a.ride || a.rope || a.swim) return;
    let p = a.build ? null : this.facing(a), blue = false;
    if (a.build) {
      const g = Match.ghost(a, this.kind, this.pitch, this.turn, (i, j, l) => this.w.built.get('ramp', i, j, l, 0) ?? undefined);
      p = { kind: this.kind, i: g.i, j: g.j, k: g.l, rot: g.r, v: this.preV(this.kind, g.r), skin: 'bwood', tint: 0, dead: false } as Piece;
      blue = true;
    }
    if (!p) return void this.snd.play('no');
    const n = p.kind === 'wall' ? 3 : 2;
    this.ed = { p, m: p.kind === 'ramp' ? 0 : tilesOut(p.v), n, paint: null, path: p.kind === 'ramp' ? pathOf(p.v) ?? [] : [], was: p.v, blue, held: false, r: p.rot };
    if (prefs.easyEdit && !blue) return this.oneCut(p);
    if (!blue) a.build = false;
    this.snd.play('ui');
  }
  /** the one-press edit: a door, a window, a hatch, a turn of the stairs, by where you're looking */
  private oneCut(p: Piece) {
    const e = this.ed!, h = this.onPiece(p, this.camP, this.sight()), n = h ? h.n : 4;
    if (p.v !== 'solid' && p.kind !== 'ramp') e.m = 0;
    else if (p.kind === 'wall') e.m = n < 6 && n % 3 === 1 ? 18 : n < 3 ? 9 << n % 3 : 1 << n;
    else if (p.kind !== 'ramp') e.m = 1 << n;
    else if (p.v !== 'solid') e.path = [];
    this.cut();
  }
  /** where a line crosses a piece's own sheet, and which tile that is */
  private onPiece(p: Piece, o: THREE.Vector3, d: THREE.Vector3): { t: number; x: number; y: number; z: number; n: number } | null {
    const x0 = p.i * G - HALF, y0 = p.j * H, z0 = p.k * G - HALF, wall = p.kind === 'wall', S = this.sheet(p);
    // the sheet is level or leans: its height is y0 + S[0] + S[1] * across + S[2] * along
    const den = wall ? (p.rot ? d.x : d.z) : d.y - S[1] * d.x - S[2] * d.z;
    if (Math.abs(den) < 1e-4) return null;
    const t = (wall ? (p.rot ? x0 - o.x : z0 - o.z) : y0 + S[0] + S[1] * (o.x - x0) + S[2] * (o.z - z0) - o.y) / den, x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (t < 0) return null;
    const u = (wall && p.rot ? z - z0 : x - x0) / G, v = wall ? (y - y0) / H : (z - z0) / G, n = wall ? 3 : 2;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    return { t, x, y, z, n: Math.floor(v * n) * n + Math.floor(u * n) };
  }
  private sheet(p: Pick<Piece, 'kind' | 'v' | 'rot'>): [number, number, number] {
    if (p.kind === 'cone') return [H * 0.3, 0, 0];
    if (p.kind !== 'ramp') return [0, 0, 0];
    if (p.v !== 'solid') return [H * 0.4, 0, 0];
    const s = H / G;
    return p.rot === 0 ? [0, 0, s] : p.rot === 1 ? [0, s, 0] : p.rot === 2 ? [H, 0, -s] : [H, -s, 0];
  }
  private editing(a: Actor, i: Input) {
    const e = this.ed!, p = e.p, far = Math.hypot(p.i * G - HALF + 2 - a.b.x, p.j * H + 1.6 - a.eye, p.k * G - HALF + 2 - a.b.z) > 8.5;
    if (p.dead || far || a.down || a.air || a.ride || (a.build && !e.blue)) return this.endEdit();
    // click tiles out and back in, or drag across several; for stairs, drag along the way they should climb. The other button puts it all back
    const h = this.onPiece(p, this.camP, this.sight()), on = h ? h.n : -1, bit = on < 0 ? 0 : 1 << on;
    if (!i.fire) {
      e.paint = null;
      if (e.held && prefs.relEdit) return (i.fire = false), this.cut();
      e.held = false;
    } else if (bit) {
      if (p.kind === 'ramp') {
        if (!e.held) e.path = [];
        const l = e.path, last = l[l.length - 1];
        if (!l.length || ([1, 2].includes(last ^ on) && !l.includes(on))) l.push(on), this.snd.play('ui');
        else if (l.length > 1 && l[l.length - 2] === on) l.pop(), this.snd.play('ui');
      } else {
        e.paint ??= !(e.m & bit);
        const was = e.m;
        e.m = e.paint ? e.m | bit : e.m & ~bit;
        if (e.m !== was) this.snd.play('ui');
      }
      e.held = true;
    }
    i.fire = false;
    if (i.aim) {
      i.aim = false;
      if (e.m || e.path.length) this.snd.play('ui');
      e.m = 0;
      e.path = [];
      if (prefs.relEdit) return this.cut();
    }
    const M = (this.edM ??= (() => {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, fog: false, toneMapped: false }), 9);
      m.setColorAt(0, new THREE.Color());
      m.renderOrder = 8;
      m.frustumCulled = false;
      this.w.scene.add(m);
      return m;
    })()), n = e.n, flat = p.kind !== 'wall', base = flat ? new THREE.Matrix4().makeTranslation(p.i * G - HALF, p.j * H, p.k * G - HALF) : World.pieceMatrix(p.kind, p.i, p.j, p.k, p.rot), q = new THREE.Matrix4(), c = new THREE.Color(), w = G / n, v = flat ? G / n : H / n, S = this.sheet(p);
    M.visible = true;
    M.count = n * n;
    for (let k = 0; k < n * n; k++) {
      const u0 = (k % n) * w + w / 2, v0 = Math.floor(k / n) * v + v / 2, step = e.path.indexOf(k), gone = p.kind === 'ramp' ? step >= 0 : !!(e.m & (1 << k)), s = gone ? (p.kind === 'ramp' ? 0.9 - step * 0.09 : 0.42) : 0.94;
      if (!flat) q.makeScale(w * s, v * s, 0.3).setPosition(u0, v0, 0);
      else {
        // laid along the sheet, so it lies on a full flight of stairs
        q.set(w * s, 0, 0, u0, S[1] * w * s, 0.16, S[2] * v * s, 0.02 + S[0] + S[1] * u0 + S[2] * v0, 0, 0, v * s, v0, 0, 0, 0, 1);
      }
      M.setMatrixAt(k, q.premultiply(base));
      if (gone) c.setRGB(1.5, 0.5 + Math.max(0, step) * 0.28, 0.16);
      else c.setRGB(0.12, 0.62, 0.78);
      M.setColorAt(k, k === on ? c.multiplyScalar(1.7) : c);
    }
    M.instanceMatrix.needsUpdate = M.instanceColor!.needsUpdate = true;
  }
  private cut() {
    const e = this.ed!, p = e.p, m = e.m, all = (1 << (e.n * e.n)) - 1;
    this.endEdit();
    let v = 'solid';
    if (p.kind === 'ramp') {
      if (e.path.length > 1) v = 'p' + e.path.join('');
      // (nothing drawn: a full flight, turned a quarter if that's what it was already)
      else v = e.blue ? 'solid' : 'r' + (e.was === 'solid' ? (p.rot + 1) % 4 : p.rot);
    } else if (p.kind === 'cone') v = m ? 'c' + m : 'solid';
    else if (m === all) return void this.snd.play('no');
    else v = m ? (e.n === 3 ? 'm' : 'q') + m : 'solid';
    if (p.dead || !fits(p.kind, v)) return void this.snd.play('no');
    if (e.blue) {
      this.pre[p.kind] = { v, r: e.r };
      return void this.snd.play('place', null, 0.7);
    }
    if (v === e.was || (tilesOut(e.was) === m && p.kind !== 'ramp')) return void this.snd.play('ui');
    this.m!.act({ t: 'edit', id: p.id, v });
    this.snd.play('place', null, 0.7);
    this.prog.add('cut');
  }
  private endEdit() {
    this.ed = null;
    if (this.edM) this.edM.visible = false;
  }
  /** the door within arm's length, if you're facing it */
  private doorway(a: Actor): Piece | null {
    const b = a.b, I = Math.floor((b.x + HALF) / G), K = Math.floor((b.z + HALF) / G), J = Math.floor((b.y + 0.6) / H), B = this.w.built;
    let best: Piece | null = null, bd = 2.5;
    for (let k = K - 1; k <= K + 1; k++) for (let i = I - 1; i <= I + 1; i++) for (const rot of [0, 1]) {
      const p = B.get('wall', i, J, k, rot), l = p && leafOf(p);
      if (!p || !l) continue;
      const u = (l[0] + l[2]) / 2, x = i * G - HALF + (rot ? 0 : u) - b.x, z = k * G - HALF + (rot ? u : 0) - b.z, d = Math.hypot(x, z);
      if (d < bd && (d < 0.9 || (x * Math.sin(this.yaw) + z * Math.cos(this.yaw)) / d > 0.35)) (bd = d), (best = p);
    }
    return best;
  }
  private reachFor(a: Actor, go: boolean) {
    const m = this.m!, b = a.b, d = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    let best = 1e9, dr: Drop | null = null, ch: Chest | null = null;
    const say = (k: string, t: string) => this.hud.hint(k, t), held = this.on('use');
    if (this.ed) return void (say(key('edit'), this.ed.p.kind === 'ramp' ? 'Confirm. Drag across two, three or four tiles, the way the stairs should climb' : this.ed.p.kind === 'cone' ? 'Confirm. Click corners to pull them up; right click resets' : 'Confirm the edit. Click tiles out first; right click resets'), this.hud.prog('', 0));
    if (a.down) return void (say('', 'Crawl to a friend'), this.hud.prog(m.actors.some((q) => q.lifting === a.id) ? 'Being helped up' : 'Fading', m.actors.find((q) => q.lifting === a.id)?.lift ?? a.hp / 100));
    if (a.ride) {
      if (go) m.act({ t: 'alight', id: a.id });
      const v = m.aboard(a);
      say(key('use'), a.seat > 1 ? 'Jump off' : 'Get out');
      return void this.hud.prog(a.seat === 0 && v && v.fuel < 0.98 ? 'Boost' : '', v?.fuel ?? 0);
    }
    if (a.rope) return void (say(key('jump'), 'Let go'), this.hud.prog('', 0));
    if (a.rail) return void (say(key('jump'), 'Jump off'), this.hud.prog('', 0));
    if (!a.air && !a.swim && m.size > 1) {
      const v = m.mates(a).find((q) => q.alive && q.down && Math.hypot(q.b.x - b.x, q.b.z - b.z) < 2.6 && Math.abs(q.b.y - b.y) < 2);
      if (v) {
        a.lifting = held ? v.id : 0;
        say(key('use'), `Hold to help ${esc(v.name)} up`);
        return void this.hud.prog(held ? 'Helping up' : '', a.lift);
      }
      if (a.flags.length && m.bellBy(a)) {
        a.lifting = held ? -1 : 0;
        say(key('use'), `Hold to respawn ${a.flags.map((f) => esc(m.byId.get(f)?.name ?? '')).join(' and ')} back`);
        return void this.hud.prog(held ? 'Respawning' : '', a.lift);
      }
    }
    a.lifting = 0;
    if (!a.air) {
      for (const q of this.lootL) {
        if (!m.drops.has(q.id)) continue;
        const x = q.x - b.x, z = q.z - b.z, l = Math.hypot(x, z);
        if (l > 2.4 || Math.abs(q.y - b.y) > 1.8) continue;
        // ammunition and timber jump into your pockets; the rest you choose
        if (q.kind === 'f') {
          const s = l - ((x * d.x + z * d.z) / (l || 1)) * 1.1 + 0.5;
          if (m.fits(a, q) && s < best) (best = s), (dr = q);
          continue;
        }
        if ('ampgk'.includes(q.kind) && l < 1.7 && q.rest) {
          if (m.fits(a, q) && !this.asked.has(q.id)) this.asked.add(q.id), m.act({ t: 'take', id: q.id, by: a.id });
          continue;
        }
        if ('ampgk'.includes(q.kind)) continue;
        const s = l - ((x * d.x + z * d.z) / (l || 1)) * 1.1;
        if (s < best) (best = s), (dr = q);
      }
      for (const q of this.chestL) {
        if (q.open || q.fall > 0) continue;
        const x = q.x - b.x, z = q.z - b.z, l = Math.hypot(x, z);
        if (l > 2.5 || Math.abs(q.y - b.y) > 1.8) continue;
        const s = l - ((x * d.x + z * d.z) / (l || 1)) * 1.1 - 0.4;
        if (s < best) (best = s), (ch = q), (dr = null);
      }
    }
    const sk = ch || dr || a.air || a.swim ? null : m.skiffs.find((q) => Math.hypot(q.b.x - b.x, q.b.z - b.z) < 3.1 && Math.abs(q.b.y - b.y) < 2.4 && q.seats.includes(null)) ?? null, rp = ch || dr || sk || a.rail || a.air || a.swim ? null : ((q) => (q && q.u > 0.02 && q.u < 0.98 && [...m.shops.map((v) => v.p), ...m.anvils, ...m.fires.map((v) => v.p)].some((v) => Math.hypot(v.x - b.x, v.z - b.z) < 2.6 && Math.abs(v.y - b.y) < 2.2) ? null : q))(this.w.ways.grab(b.x, b.y, b.z)); // (a line passing overhead doesn't come between a sailor and a shop)
    if (sk) {
      this.hud.hint(key('use'), sk.seats[0] === null ? `Drive the ${carOf(sk).name}` : 'Hop in');
      if (go) m.act({ t: 'ride', id: a.id, s: sk.id, seat: sk.seats.indexOf(null) });
    } else if (rp) {
      this.hud.hint(key('use'), 'Ride the zipline');
      if (go) {
        const R = this.w.ways.ropes[rp.r], ahead = (R.bx - R.ax) * d.x + (R.bz - R.az) * d.z;
        a.rope = { r: rp.r, u: rp.u, d: rp.u < 0.05 ? 1 : rp.u > 0.95 ? -1 : ahead > 0 ? 1 : -1, v: 5 };
        a.build = false;
        this.snd.play('kite');
        this.prog.add('rope');
      }
    } else if (ch?.lock && !a.keys.includes(ch.lock)) {
      this.hud.hint('', `Locked. ${CAPTAINS[ch.lock].name} carries the key`);
      if (go) this.snd.play('no');
    } else if (ch) {
      this.hud.hint(key('use'), ch.lock ? 'Unlock the vault' : ch.big ? 'Open the supply drop' : 'Open the chest');
      if (go) m.act({ t: 'chest', id: ch.id, by: a.id });
    } else if (dr?.kind === 'f') {
      const F = FORAGE[dr.item];
      this.hud.hint(key('use'), `Eat the ${F.name.toLowerCase()} <small>${F.hp ? '+' + F.hp + ' health' : ''}${F.hp && F.sh ? ', ' : ''}${F.sh ? '+' + F.sh + ' shield' : ''}</small>`);
      if (go && !this.asked.has(dr.id)) this.asked.add(dr.id), m.act({ t: 'take', id: dr.id, by: a.id }), this.prog.add('eat');
    } else if (!dr && !a.air && !a.swim && this.serve(a, go)) {
      // (a shop, a bench or a fire)
    } else if (!dr && !a.air && !a.swim && this.doorway(a)) {
      const p = this.doorway(a)!;
      this.hud.hint(key('use'), p.open ? 'Close the door' : 'Open the door');
      if (go) m.act({ t: 'door', id: p.id, on: !p.open, by: a.id });
    } else if (dr) {
      const W = WEAPONS[dr.item], full = !m.fits(a, dr), n = W ? W.name : ITEMS[dr.item].name;
      // what it does, and whether it's better than the one of its kind you're carrying
      let card = '';
      if (W && dr.kind === 'w') {
        const q = statsOf(dr.item, dr.tier), mine = a.slots.filter((o) => o && WEAPONS[o.id]?.kind === W.kind).map((o) => statsOf(o!.id, o!.tier)).sort((x, y) => y.dps - x.dps)[0];
        card = `<small>${q.dmg} damage · ${q.reload.toFixed(1)} s reload${mine ? (q.dps > mine.dps * 1.02 ? ' · <b class="up">better than yours</b>' : q.dps < mine.dps * 0.98 ? ' · <b class="dn">yours is better</b>' : ' · same as yours') : ''}</small>`;
      } else if (!W) { const I = ITEMS[dr.item]; if (I?.hp || I?.sh) card = `<small>${I.hp ? '+' + I.hp + ' health' : ''}${I.hp && I.sh ? ', ' : ''}${I.sh ? '+' + I.sh + ' shield' : ''} · ${I.use} s</small>`; }
      this.hud.hint(key('use'), `<em>${full ? 'Swap' : 'Pick up'}</em><strong>${n}${dr.n > 1 ? ' ×' + dr.n : ''}</strong><span class="rr" style="color:${TIERS[dr.tier].css}">${TIERS[dr.tier].name}</span>${card}`);
      if (go && !this.asked.has(dr.id)) {
        this.asked.add(dr.id);
        m.act({ t: 'take', id: dr.id, by: a.id });
      }
    } else if (a.air === 3) this.hud.hint(key('jump'), 'Jump');
    else if (a.air === 1) this.hud.hint(key('jump'), 'Open your glider early');
    else if (this.gainT && this.gainT.t > 0) this.hud.hint('', `+${this.gainT.n} ${this.gainT.m === 'wood' ? 'wood' : this.gainT.m === 'stone' ? 'stone' : 'metal'}`);
    else this.hud.hint('', '');
    if (this.asked.size > 300) this.asked.clear();
    const W = WEAPONS[a.held], I = a.slot && ITEMS[a.slot.id];
    if (a.reload > 0 && W) this.hud.prog('Reloading', 1 - a.reload);
    else if (a.use > 0 && I && !I.thrown) this.hud.prog(I.rod ? (a.use > 0.85 ? 'A bite!' : 'Fishing') : I.wear ? 'Getting in' : I.hp ? 'Healing' : 'Drinking', a.use);
    else this.hud.prog('', 0);
  }
  private asked = new Set<number>();
  private met = new Set<number>();
  /** what stands here that can be used */
  private serve(a: Actor, go: boolean): boolean {
    const m = this.m!, b = a.b, near = (p: Prop, r: number) => Math.hypot(p.x - b.x, p.z - b.z) < r && Math.abs(p.y - b.y) < 2.2, gold = (n: number) => `<b class="gold">${n} gold</b>`;
    const s = m.shops.find((q) => near(q.p, 2.2));
    if (s) {
      const o = m.offer(s), W = WEAPONS[o.item], can = a.gold >= o.cost;
      this.hud.hint(can ? key('use') : '', `${can ? 'Buy' : 'For sale:'} <span style="color:${TIERS[o.tier].css}">${W ? TIERS[o.tier].name + ' ' : ''}${W?.name ?? ITEMS[o.item].name}</span>${o.n > 1 ? ' ×' + o.n : ''} for ${gold(o.cost)}${can ? '' : `. You have ${a.gold}`}`);
      if (go && can && this.t - this.boughtT > 0.5) (this.boughtT = this.t), (a.gold -= o.cost), m.act({ t: 'buy', id: s.p.id, by: a.id }), this.prog.add('buy');
      else if (go) this.snd.play('no');
      return true;
    }
    const v = m.anvils.find((q) => near(q, 2.4));
    if (v) {
      const q = a.slot, W = q && WEAPONS[q.id];
      if (!W) return this.hud.hint('', 'Upgrade bench: hold a weapon to upgrade it'), true;
      if (q.tier >= W.tiers[1]) return this.hud.hint('', `The ${W.name} is as good as it gets`), true;
      const c = anvilCost(q.tier), can = a.gold >= c;
      this.hud.hint(can ? key('use') : '', `${can ? 'Make' : 'To make'} it <span style="color:${TIERS[q.tier + 1].css}">${TIERS[q.tier + 1].name}</span> ${can ? 'for' : 'costs'} ${gold(c)}${can ? '' : `. You have ${a.gold}`}`);
      if (go && m.forge(a)) this.snd.play('metal'), this.snd.play('sweet'), this.fx.burst(16, () => ({ x: v.x, y: v.y + 1.1, z: v.z, vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 5, g: 2, life: 0.6, s0: 0.05, s1: 0.01, kind: 5, r: 5, b: 0.5 })), this.prog.add('forge');
      else if (go) this.snd.play('no');
      return true;
    }
    const f = m.fires.find((q) => near(q.p, 2.6));
    if (f) {
      const lit = f.till > m.t;
      this.hud.hint(lit ? '' : key('use'), lit ? (a.hp < 100 ? 'Warming up' : 'A good fire') : 'Light the fire. Sitting by it heals you');
      if (go && !lit) m.act({ t: 'light', id: f.p.id, by: a.id });
      return true;
    }
    return false;
  }
  private boughtT = 0;
  private been = new Set<string>();
  private beenOf: Match | null = null;
  private realmT = 0;
  /** the first steps into a realm: its name, and something for finding it */
  private arrive(a: Actor) {
    if (this.beenOf !== this.m) (this.beenOf = this.m), this.been.clear();
    if (this.t < this.realmT || !a.alive || a.air || a.down || this.state !== 'play') return;
    this.realmT = this.t + 0.5;
    const p = POIS.find((q) => Math.hypot(q.x - a.b.x, q.z - a.b.z) < q.r * 0.9);
    if (!p || this.been.has(p.id)) return;
    this.been.add(p.id);
    const n = this.prog.reach(p.id);
    this.hud.say(p.name, n ? `New place: ${n} of ${POIS.length} found, +${DISCOVER}` : '', true);
    if (n) this.snd.play('sweet');
  }

  // ------------------------------------------------------------------------------- the camera
  private camera(dt: number) {
    const m = this.m!, me = this.me!, dead = !me.alive && this.deadT > 1.8, who = dead ? m.byId.get(this.watch) ?? me : me, b = who.b;
    if (dead && who !== me) {
      this.yaw += angDiff(who.yaw, this.yaw) * (1 - Math.exp(-4 * dt));
      this.pitch = damp(this.pitch, clamp(who.pitch, -0.5, 0.3) - 0.12, 3, dt);
    }
    const boat = who.ride > 0, sp = Math.hypot(b.vx, b.vz);
    if (who === me && boat && me.seat === 0) { const v = m.aboard(me); if (v) (this.yaw += v.turn * dt * 0.95), Math.abs(angDiff(v.yaw, this.yaw)) > 0.02 && sp > 4 && this.still > 0.7 && (this.yaw += angDiff(v.yaw, this.yaw) * (1 - Math.exp(-2.2 * dt))); }
    this.still += dt;
    // recoil pushes the view, and most of it comes back
    const rc = this.recoil, k = 1 - Math.exp(-22 * dt);
    this.pitch = clamp(this.pitch + rc[0] * k, -1.42, 1.42);
    this.yaw += rc[1] * k;
    rc[0] *= 1 - k;
    rc[1] *= 1 - k;
    const W = WEAPONS[who.held], aim = who.aim && !!W && who === me && !who.build, long = W?.kind === 'sniper';
    this.cz = damp(this.cz, aim ? 1 : 0, 15, dt);
    if (aim) this.hud.calm();
    const air = who.air, want = 66 / (aim ? (long ? 1.45 : W.zoom) : 1) + (air === 1 ? 12 : 0) + (boat ? Math.min(13, sp * 0.5) : sp > 7.4 && !air ? 5 : 0);
    // a long gun: up to the cheek, then the eye goes to the glass, and the dark of the tube hides the jump
    const glass = aim && long && me.alive && this.cz > 0.6 && !dead, was = this.scopeK > 0;
    this.scopeK = clamp(this.scopeK + dt * (glass ? 1 / 0.17 : -1 / 0.1), 0, 1);
    const scoped = this.scopeK > 0 && long;
    // magnified, the grass at your feet would be all there was to see
    U.uClear.value = this.clearR = scoped ? 4 + 24 * (1 - (1 - this.scopeK) ** 2) : 0;
    if (scoped) this.fov = lerp(88 / W.zoom, 66 / W.zoom, 1 - (1 - this.scopeK) ** 3);
    else if (was) (this.fov = 52), (this.popOut = true);
    else this.fov = damp(this.fov, want, aim ? 18 : 7, dt);
    this.cam.fov = this.fov;
    const S = this.w.solids, low = boat ? 1.75 : who.down ? 0.8 : who.slide > 0 ? 0.85 : who.crouch ? 1.2 : 1.58;
    let py = b.y + low + (air === 3 ? 3 : 0);
    this.pivot.x = b.x;
    this.pivot.z = b.z;
    this.pivot.y = Math.abs(py - this.pivot.y) > 3 ? py : damp(this.pivot.y, py, air ? 60 : 16, dt);
    // a shot jolts the view and it settles back where it was
    this.punchV += (-this.punch * 190 - this.punchV * 21) * dt;
    this.punch += this.punchV * dt;
    const look = this.pitch + this.punch, f = new V(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)), r = new V(-Math.cos(this.yaw), 0, Math.sin(this.yaw)), up = new V().crossVectors(r, f);
    const back = (boat && who.seat === 0 ? 6.4 + Math.min(1.6, sp * 0.06) : boat ? lerp(4.2, 1.9, this.cz) : who.rope ? 4.6 : air === 3 ? 30 : air === 1 ? 6 : air === 2 ? 6.8 : who.build ? 4.1 : lerp(3.2, 1.9, this.cz)), side = air ? 0.3 : lerp(0.9, 0.92, this.cz), rise = air ? 0.9 : lerp(0.3, 0.1, this.cz);
    const p = this.pivot.clone();
    if (scoped) {
      this.boomL = this.sideL = 0.5;
      const h = S.ray(p.x, p.y, p.z, f.x, f.y, f.z, 0.4);
      p.addScaledVector(f, h ? Math.max(0, h.t - 0.25) : 0.15);
    } else if (air === 3) {
      p.addScaledVector(r, side).addScaledVector(up, rise).addScaledVector(f, -back);
      this.boomL = back;
    } else {
      (this.ahead.x = b.vx), (this.ahead.z = b.vz);
      this.boom(p, f, r, back, side, rise, low, air > 0, aim, dt);
    }
    this.slips(p, scoped || air > 0, dt);
    this.cam.near = scoped ? 0.07 : 0.1;
    this.camP.copy(p);
    this.shake = damp(this.shake, 0, 7, dt);
    const s = this.shake * this.shake, n = (o: number) => Math.sin(this.t * 43 + o * 17) * 0.6 + Math.sin(this.t * 71 + o * 5) * 0.4;
    this.cam.position.copy(p).addScaledVector(r, n(1) * s * 0.07).addScaledVector(up, n(2) * s * 0.07);
    this.cam.rotation.order = 'YXZ';
    this.cam.rotation.set(look + n(3) * s * 0.018, this.yaw + Math.PI, n(4) * s * 0.02);
    if (this.eye) {
      // (tests) look at them from somewhere else: turn, distance, height
      const [an, ds, h] = this.eye;
      this.cam.position.set(b.x + Math.sin(this.yaw + an) * ds, b.y + h, b.z + Math.cos(this.yaw + an) * ds);
      this.cam.lookAt(b.x, b.y + 1.05, b.z);
      this.cam.fov = 42;
    }
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    this.hideMe = scoped || (!air && p.distanceTo(this.pivot) < 0.72);
    this.nearMe = p.distanceTo(this.pivot);
    // the crosshair opens with the spread, and reddens on somebody
    const spr = m.spreadOf(me), pxr = ((spr * Math.PI) / 180 / ((this.fov * Math.PI) / 360)) * innerHeight * 0.5;
    const d = f, o = p.clone().addScaledVector(d, Math.max(0, new V(b.x, me.eye, b.z).sub(p).dot(d)));
    let foe = false, stop: THREE.Vector3 | null = null, far = 0;
    if (me.alive && W && !air) {
      const h = S.ray(o.x, o.y, o.z, d.x, d.y, d.z, 600), q = m.trace(o.x, o.y, o.z, d.x, d.y, d.z, h ? h.t : 600, me.id);
      foe = !!q && (scoped || q.t < 180) && !m.friends(q.a, me);
      far = q ? q.t : h ? h.t : 0;
      // the barrel can't reach what the eye can: say where the shot would go instead
      const x = m.blocked(me, [o.x, o.y, o.z], [d.x, d.y, d.z]);
      if (x) (foe = false), (stop = new V(x.x, x.y, x.z).project(this.cam));
    }
    this.hud.stop(stop && stop.z < 1 && !scoped ? stop : null);
    this.hud.cross(W ? pxr : 3, foe, me.alive && !me.air && !scoped && !this.big && me.use <= 0, !W);
    // the glass: its own dark edge lags behind the hand a little; the marks don't
    const vy = angDiff(this.yaw, this.lastYaw) / Math.max(dt, 0.004), vp = (look - this.lastLook) / Math.max(dt, 0.004);
    this.lastYaw = this.yaw;
    this.lastLook = look;
    this.lagX = damp(this.lagX, clamp(vy * 3.2, -3, 3), 12, dt);
    this.lagY = damp(this.lagY, clamp(vp * 3.2, -3, 3), 12, dt);
    this.hud.scope(me.alive && scoped ? this.scopeK : 0, scoped ? { id: W.id, zoom: W.zoom, speed: W.speed ?? 0, fov: 66 / W.zoom, far, foe, x: this.lagX, y: this.lagY + this.punch * 60 } : null);
  }
  /**
   * Where the eye stands: behind the shoulder, and always in the same room as its owner. A building is never opened up to make space; the eye comes
   * nearer instead, and does it so that it's hardly noticed. It feels to either side for walls it's about to be turned into, and starts early; before
   * a doorway or in a corridor it slips in behind the head, where there's most room; and it comes in quickly, but goes out again slowly.
   */
  private boom(p: THREE.Vector3, f: THREE.Vector3, r: THREE.Vector3, back: number, side: number, rise: number, low: number, air: boolean, aim: boolean, dt: number) {
    const S = this.w.solids, q = this.pivot, R = 0.2, now = this.popOut;
    const lid = S.ray(q.x, q.y, q.z, 0, 1, 0, rise + R, slim, false), hi = lid ? Math.max(0, lid.t - R) : rise;
    this.riseL = now ? hi : Math.min(hi, damp(this.riseL, hi, 8, dt));
    const y = q.y + this.riseL, wall = S.sweep(q.x, y, q.z, r.x, r.y, r.z, side + 0.12, R, slim) - 0.12;
    // how fast they're turning and going: the eye is moved for the walls that will be there, not only for those that are
    const w = clamp(angDiff(this.yaw, this.seenYaw) / Math.max(dt, 0.004), -9, 9), b = this.ahead;
    this.seenYaw = this.yaw;
    this.spin = now ? 0 : damp(this.spin, w, 24, dt);
    // the room there is behind a place so far out from the head, some way on from here, looking so far round
    const room = (o: number, a: number, mx = 0, mz = 0, my = 0) => {
      const c = Math.cos(a), n = Math.sin(a), sx = r.x * c + r.z * n, sz = r.z * c - r.x * n;
      let l = back;
      // (it has a width: either side of it has to pass; and going downstairs or looking down, so does the top; looking up, the underside)
      const v = my < -0.08 || f.y < -0.15 ? 0.17 : f.y > 0.15 ? -0.17 : 0;
      for (const e of v ? [-0.17, 0.17, 0] : [-0.17, 0.17]) { const h = S.ray(q.x + mx + sx * (o + e), y + my + (e ? 0 : v), q.z + mz + sz * (o + e), -(f.x * c + f.z * n), -f.y, -(f.z * c - f.x * n), l + R, slim); if (h) l = Math.max(0, Math.min(l, h.t - R)); }
      return l;
    };
    // the next half second: which way they'll be facing, where they'll be, and how far out from the head there's room to the side
    const T: [number, number, number, number, number, number][] = [[0, 0, 0, 0, Math.min(side, wall), 0]], feet = q.y - low;
    let cap = T[0][4];
    if (!air) for (const t of [0.025, 0.07, 0.14, 0.24, 0.36, 0.52]) {
      const a = this.spin * t, c = Math.cos(a), n = Math.sin(a), mx = b.x * t, mz = b.z * t, ml = Math.hypot(mx, mz);
      // (they won't be going through walls)
      if (ml > 0.05 && S.ray(q.x, y, q.z, mx / ml, 0, mz / ml, ml + 0.3, slim, false)) break;
      const fl = ml > 0.05 ? S.floorAt(q.x + mx, q.z + mz, feet + 0.7).y - feet : 0, my = fl > -2 ? fl : 0;
      const h = S.ray(q.x + mx, y + my, q.z + mz, r.x * c + r.z * n, 0, r.z * c - r.x * n, side + 0.32, slim), o = Math.max(0, Math.min(side, h ? h.t - 0.32 : side));
      cap = Math.min(cap, o + t * 2.6);
      T.push([t, a, mx, mz, o, my]);
    }
    // how far back it could be now, and still be in time for all of that, standing so far out by then
    const worth = (at: (t: number) => number) => { let l = back; for (const [t, a, mx, mz, o, my] of T) { if (l <= t * 3.7) break; l = Math.min(l, room(Math.min(o, at(t)), a, mx, mz, my) + t * 3.7); } return l; };
    let pick = cap, best = worth(() => pick);
    if (best < back - 0.05) {
      let top = best - (side - pick) * 0.8 + (this.pickL === 1 ? 0.2 : 0), was = 1;
      for (const k of [0.66, 0.33, 0, -0.35]) {
        const o = Math.min(side * k, cap), l = worth(() => o), v = l - (side - o) * 0.8 + (this.pickL === k ? 0.2 : 0);
        if (v > top) (top = v), (pick = o), (was = k);
      }
      this.pickL = was;
      const from = this.sideL, to = pick;
      best = worth((t) => to + (from - to) * Math.exp(-14 * t));
    } else this.pickL = 1;
    const soon = best;
    this.sideL = now ? pick : Math.min(Math.max(wall, 0), damp(this.sideL, pick, aim || pick < this.sideL ? 14 : 5, dt));
    p.set(q.x + r.x * this.sideL, y, q.z + r.z * this.sideL);
    // no further than there's room for; no lower than the ground they stand on
    let hard = S.sweep(p.x, p.y, p.z, -f.x, -f.y, -f.z, back, 0.14, slim);
    const foot = q.y - low + 0.24;
    if (f.y > 0.01 && !air && p.y - f.y * hard < foot) hard = Math.min(hard, Math.max(0.6, (p.y - foot) / f.y));
    const L = Math.min(hard, soon);
    if (L < this.boomL - 0.02) this.easeT = 0.16; else this.easeT -= dt;
    if (now) this.boomL = L;
    else if (L < this.boomL) this.boomL = Math.max(damp(this.boomL, L, 32, dt), this.boomL - 13 * dt);
    else if (this.easeT <= 0) this.boomL = damp(this.boomL, L, aim ? 8 : 3.6, dt);
    this.boomL = Math.max(0.2, Math.min(this.boomL, hard));
    this.popOut = false;
    p.addScaledVector(f, -this.boomL);
  }
  private riseL = 0.3;
  private scopeK = 0;
  private pickL = 1;
  private spin = 0;
  private seenYaw = 0;
  /** the way they're going, for the camera */
  private ahead = { x: 0, z: 0 };
  private easeT = 0;
  /** a post, a lamp or a sapling isn't worth coming nearer for: whatever's as thin as that and right in the way fades instead */
  private slips(p: THREE.Vector3, never: boolean, dt: number) {
    const S = this.w.solids, q = this.pivot, dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, l = Math.hypot(dx, dy, dz);
    let close = 0;
    if (!never && l > 0.5) {
      const c = S.ray(q.x, q.y, q.z, dx / l, dy / l, dz / l, l + 0.3, (s) => !slim(s) || !!s.door, false);
      if (c) close = Math.min(l - 0.5, l - c.t + 0.45);
    }
    const N = U.uCutNear;
    N.value = close > N.value ? Math.min(close, N.value + dt * 26) : Math.max(close, N.value - dt * 14);
    U.uCutDir.value.set(q.x - p.x, q.y - p.y, q.z - p.z).normalize();
    // (only with something that near is anything drawn the dearer way)
    let by = N.value > 0.01;
    if (!never && !by) S.near(p.x, p.z, 1.3, (s) => { if (s.ref && p.x > s.x0 - 1.3 && p.x < s.x1 + 1.3 && p.z > s.z0 - 1.3 && p.z < s.z1 + 1.3 && p.y > s.y0 - 1 && p.y < s.y1 + 1) by = true; });
    this.w.part(by);
  }
  private popOut = false;
  /** (for the tests) how far the grass is laid flat */
  clearR = 0;
  private boomL = 3.2;
  private sideL = 0.9;
  /** what's cut away: a wall to one side in x, one in z, a ceiling; how far gone, and since when it's been in the way */
  private punch = 0;
  private punchV = 0;
  private lagX = 0;
  private lagY = 0;
  private lastYaw = 0;
  private lastLook = 0;
  private hideMe = false;
  private nearMe = 9;

  // ------------------------------------------------------------------------------- everybody, drawn
  private beat = 0;
  private crowds: Crowd | null = null;
  /** somebody too far down the line for a body of their own */
  private asCrowd(a: Actor) {
    const C = this.crowds, m = this.m!, b = a.b;
    if (!C) return;
    const car = a.ride ? m.aboard(a) : null, ahead = car ? this.lead(car) : a.bot && a.mine ? Math.min(m.t - a.at, 0.2) : 0, go = car?.b ?? b, sp = Math.hypot(b.vx, b.vz), roof = !!car && !!carOf(car).roof && a.seat < 2;
    const s: Stance = a.down ? 'down' : a.ride ? 'sit' : a.air === 1 ? 'dive' : a.air === 2 ? 'kite' : !b.ground && !a.swim && !a.rope && !a.rail ? 'jump' : a.crouch || a.slide > 0 ? 'crouch' : sp > 1.2 ? (('run' + (Math.floor(m.t * sp * 0.98 + a.id * 1.7) & 3)) as Stance) : a.aim ? 'aim' : 'stand';
    C.draw(a.skin, s, b.x + go.vx * ahead, b.y + (b.ground || a.ride ? 0 : b.vy * ahead), b.z + go.vz * ahead, car ? car.yaw : sp > 4 && !a.aim && !a.air ? Math.atan2(b.vx, b.vz) : a.yaw, roof ? 0.8 : 1, a.build ? 'plan' : a.held, a.slot?.tier ?? 0, KITES[a.kite % KITES.length].c);
  }
  /** somebody's body, made once and kept while they live */
  private body(a: Actor): Avatar {
    const av = new Avatar(this.cast, a.skin, this.w.paint, KITES[a.kite % KITES.length].c);
    const me = a === this.me;
    av.footfall = () => {
      if (a.crouch || a.swim) return;
      // in a stream: a splash, and drops
      if (!a.b.on && this.w.isl.waterAt(a.b.x, a.b.z) > a.b.y + 0.08) { this.snd.play('splash', me ? null : [a.b.x, a.b.y, a.b.z], me ? 0.6 : 1.2); const wy = this.w.isl.waterAt(a.b.x, a.b.z); this.fx.burst(5, () => ({ x: a.b.x + (Math.random() - 0.5) * 0.4, y: wy + 0.05, z: a.b.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 2.4 + a.b.vx * 0.2, vy: 1.6 + Math.random() * 1.8, vz: (Math.random() - 0.5) * 2.4 + a.b.vz * 0.2, life: 0.45, s0: 0.07, s1: 0.03, r: 0.85, g: 0.95, b: 1, a: 0.8, grav: 9 })); return; }
      const on = a.b.on ? ((a.b.on.ref as Piece)?.mat === 'wood' ? 'stepw' : 'steps') : this.w.isl.splatAt(a.b.x, a.b.z, 3) > 0.5 ? 'steps' : 'step';
      this.snd.play(on, me ? null : [a.b.x, a.b.y, a.b.z], me ? 0.5 : 1.5);
      if (Math.hypot(a.b.vx, a.b.vz) > 7 && !a.b.on) this.fx.burst(2, () => ({ x: a.b.x, y: a.b.y + 0.06, z: a.b.z, vx: (Math.random() - 0.5) * 1.2, vy: 0.6, vz: (Math.random() - 0.5) * 1.2, life: 0.4, s0: 0.07, s1: 0.28, r: 0.72, g: 0.6, b: 0.42, a: 0.32 }));
    };
    this.w.scene.add(av.root);
    this.av.set(a.id, av);
    // (not seen yet: so it's posed in the very picture it first shows in)
    if (a !== this.me) (av.root.visible = false), (av.idle = true);
    return av;
  }
  /** what everybody near, and every car, throws on the ground (the lighter mode has no shadow map) */
  private shadows() {
    const U2 = this.under, m = this.m!, c = this.cam.position, S = this.w.solids, I = this.w.isl, T = this.w.shade;
    if (!U2) return;
    U2.begin();
    const lie = (x: number, z: number, y: number): [number, [number, number, number]] => {
      const f = S.floorAt(x, z, y + 0.5);
      if (f.s && f.s.t === 0) return [f.y, [0, 1, 0]];
      const e = 0.35, h = f.s ? (a: number, b: number) => S.floorAt(a, b, y + 0.9).y : (a: number, b: number) => I.heightAt(a, b), dx = clamp((h(x + e, z) - h(x - e, z)) / (2 * e), -1.2, 1.2), dz = clamp((h(x, z + e) - h(x, z - e)) / (2 * e), -1.2, 1.2), l = Math.hypot(dx, 1, dz);
      return [f.y, [-dx / l, 1 / l, -dz / l]];
    };
    for (const a of m.actors) {
      if (!a.alive || a.ride || a.air === 1 || a.air === 3 || a.swim) continue;
      const d = Math.hypot(a.b.x - c.x, a.b.y - c.y, a.b.z - c.z);
      if (d > 45) continue;
      const av = this.av.get(a.id), p = av?.root.visible ? av.root.position : a.b, [y, n] = lie(p.x, p.z, p.y), up = Math.max(0, p.y - y);
      if (up < 7) U2.body(p.x, y, p.z, n, a.down ? 0.6 : a.crouch ? 1.2 : 1.75, up, T.lit(p.x, y, p.z), d < 26);
    }
    for (const v of m.skiffs) {
      const x = v.b.x, z = v.b.z;
      if (Math.hypot(x - c.x, z - c.z) > 60) continue;
      const w = this.lead(v), X = x + v.b.vx * w, Z = z + v.b.vz * w, [y, n] = lie(X, Z, v.b.y + 0.3);
      if (v.b.y - y < 3) U2.car(X, y, Z, v.yaw, n, 1.9, 4.3, T.lit(X, y, Z));
    }
    U2.done();
  }
  private under: Under | null = null;
  private people(dt: number) {
    const m = this.m!, c = this.cam.position, lim = this.lean ? 9 - this.w.thrift : 200, list: { a: Actor; d: number }[] = [];
    this.beat++;
    const ff = new V();
    this.cam.getWorldDirection(ff);
    // everybody in sight is drawn, however far, if they're near enough to shoot or be shot at: the nearest few with all their bones, and (in the lighter
    // mode) the rest as crowd.ts has them. Anyone outside the picture takes up nobody's place
    const zoom = 66 / this.fov, wide = Math.cos(Math.min(1.5, Math.atan(Math.tan((this.cam.fov * Math.PI) / 360) * Math.hypot(1, this.cam.aspect)) + 0.12));
    for (const a of m.actors) {
      if (!a.alive || a.air === 3) continue;
      const dx = a.b.x - c.x, dy = a.b.y - c.y, dz = a.b.z - c.z, d = Math.hypot(dx, dy, dz), ahead = dx * ff.x + dy * ff.y + dz * ff.z;
      if (a !== this.me && (d > 440 * Math.max(1, zoom * 0.7) || (d > (this.lean ? 9 : 60) && ahead < d * wide - 2) || (ahead < -3 && d > 9))) continue;
      list.push({ a, d: a === this.me ? -1 : d / zoom });
    }
    list.sort((x, y) => x.d - y.d);
    const show = new Set(list.slice(0, lim).map((l) => l.a.id));
    for (const [id, av] of this.av) if (!show.has(id)) {
      const a = m.byId.get(id);
      if (a?.alive) {
        // just out of view: keep the body for when they come back, unmoving (making one takes a slow machine most of a picture's time)
        av.root.visible = false;
        av.idle = true;
        continue;
      }
      av.dispose();
      this.av.delete(id);
    }
    let made = 0, posed = 0;
    this.crowds?.begin();
    // on the ferry there's time to spare: everybody's is made then, one every few pictures, so none need be in the thick of it
    for (const { a, d } of list.slice(0, lim)) {
      let av = this.av.get(a.id);
      if (!av) {
        // (one new body in a picture, and then a breath: whoever's nearest first)
        if (a !== this.me && (made || this.beat - this.madeAt < (this.lean ? 3 : 1))) { this.asCrowd(a); continue; }
        made++, (this.madeAt = this.beat);
        av = this.body(a);
      }
      // (somebody who's just come into view is posed there and then: how they stood when last seen won't do)
      const back = av.idle && !av.root.visible && a !== this.me;
      av.root.visible = a !== this.me || !this.hideMe;
      av.setLod(d < 11 ? 0 : d < 34 ? 1 : 2);
      // the further off, the fewer times a second their limbs are worked out
      const every = a === this.me || d < (this.lean ? 13 : 30) ? (a !== this.me && this.w.thrift > 1 ? 2 : 1) : (d < 36 ? 2 : d < 80 ? 3 : 4) + (this.lean ? this.w.thrift : 0);
      av.owed += dt;
      // a bot moves when it thinks, which isn't every picture: in between it's drawn as far along as it will have got
      const car = a.ride ? m.aboard(a) : null, ahead = car ? this.lead(car) : a.bot && a.mine ? Math.min(m.t - a.at, 0.2) : 0, go = car?.b ?? a.b, gx = a.b.x + go.vx * ahead, gz = a.b.z + go.vz * ahead, gy = a.b.y + (a.b.ground ? 0 : a.b.vy * ahead);
      // (nor do more than a couple change their pose in any one picture, on a slow machine: whoever's turn it was has the next)
      const turn = !((this.beat + a.id) % every) || av.owed > (every + 1) / 50;
      if (every > 1 && !back && (!turn || (this.lean && posed > 1 && av.owed < 0.2)) && !this.hurts.has(a.id) && !a.ride) { av.idle = true; av.glide(gx, damp(av.root.position.y, gy, 18, dt), gz); continue; }
      av.idle = false;
      if (a !== this.me) posed++;
      const step = av.owed;
      av.owed = 0;
      const b = a.b, held = a.held, pose: Pose = { x: gx, y: b.y, z: gz, vx: b.vx, vz: b.vz, vy: b.vy, yaw: a.yaw, pitch: a.pitch, ground: b.ground && !a.mantle, crouch: a.crouch, slide: a.slide > 0, air: a.air, aim: a.aim, held, tier: a.slot?.tier ?? 0, reload: a.reload > 0 ? 1 - a.reload : 0, swing: a.swing, use: a.use, build: a.build, swim: a.swim, emote: a.emote, down: a.down, ride: a.ride ? (a.seat === 0 ? 3 : 2) : 0, rope: !!a.rope || (!!a.net && a.roped), hurt: 0, hurtA: 0, kneel: a.lift > 0 || a.lifting !== 0 };
      const hq = this.hurts.get(a.id);
      if (hq) (pose.hurt = hq.t), (pose.hurtA = hq.a), this.hurts.delete(a.id);
      if (a.ride) { const v = m.aboard(a); if (v) { const K = carOf(v); pose.car = v.yaw; av.root.scale.setScalar(K.roof && a.seat < 2 ? 0.8 : 1); } } else if (av.root.scale.x !== 1) av.root.scale.setScalar(1);
      // a step's jolt is smoothed on the body, not on the collision
      av.root.userData.y = av.root.userData.y === undefined || Math.abs(av.root.userData.y - b.y) > 1.2 || !b.ground || a.ride ? b.y : damp(av.root.userData.y, b.y, 18, dt);
      pose.y = av.root.userData.y;
      // up against something, the gun comes up out of the way
      if ((a === this.me || d < 25) && WEAPONS[held] && !a.air && !a.ride) { const q = this.w.solids.ray(b.x, a.eye - 0.22, b.z, Math.sin(a.yaw), 0, Math.cos(a.yaw), 1.05); pose.tuck = q ? clamp((1.05 - q.t) / 0.55, 0, 1) : 0; }
      av.update(step, pose, d < (this.lean ? 26 : 45));
      if (a === this.me && this.nearMe < 0.95 && !a.air) av.gun.visible = false;
      if (a.emote && Math.hypot(b.vx, b.vz) > 0.5) a.emote = '';
      // a dance brings its own tune: a drum on the beat and a line of notes over it
      const tune = a.emote && d < 40 ? EMOTES.find((q) => q.id === a.emote)?.tune : undefined;
      if (tune) {
        const st = (this.danceT.get(a.id) ?? 0) + dt * BEAT * 2, was = Math.floor(st - dt * BEAT * 2), nowB = Math.floor(st), at = a === this.me ? null : ([b.x, b.y + 1, b.z] as [number, number, number]);
        this.danceT.set(a.id, st);
        if (nowB !== was) { if (nowB % 2 === 0) this.snd.play(nowB % 4 === 0 ? 'kick' : 'snap', at, 0.8); this.snd.play('pluck' + (tune[nowB % tune.length] + 12 * (nowB % 16 >= 8 && nowB % 2 ? 1 : 0)), at, 0.7); }
      } else if (this.danceT.has(a.id)) this.danceT.delete(a.id);
      // what streams off them on the way down
      const tr = a.air && a.air !== 3 ? TRAILS[this.trails.get(a.id) ?? (a.bot ? (a.id * 7) % 11 : 0)] : null;
      if (tr?.c.length && d < 160) for (const sd of [-0.5, 0.5]) { const c2 = tr.c[Math.floor(Math.random() * tr.c.length)]; this.fx.add({ x: b.x + Math.cos(a.yaw) * sd, y: b.y + 0.4, z: b.z - Math.sin(a.yaw) * sd, vx: (Math.random() - 0.5) * 0.6, vy: 0.4, vz: (Math.random() - 0.5) * 0.6, life: 0.9 + Math.random() * 0.5, s0: 0.14, s1: 0.02, kind: 1, r: c2[0], g: c2[1], b: c2[2], drag: 1 }); }
    }
    if (this.crowds) for (let k = lim; k < list.length; k++) this.asCrowd(list[k].a);
    this.shadows();
    // those on their way home: hauled up by their kites
    for (const g of this.gone) {
      g.t += dt;
      const o = g.av.root.position, up = 2 + g.t * 26;
      g.av.update(dt, { x: o.x, y: o.y + up * dt, z: o.z, vx: 0, vz: 0, vy: up, yaw: g.av.root.rotation.y + dt * 4, pitch: 0, ground: false, crouch: false, slide: false, air: 2, aim: false, held: '', tier: 0, reload: 0, swing: 0, use: 0, build: false, swim: false, emote: '' }, false);
      const s = 1 - sstep(0.9, 1.5, g.t);
      g.av.root.scale.setScalar(Math.max(0.01, s));
      if (g.t > 1.5) g.av.dispose();
    }
    this.gone = this.gone.filter((g) => g.t <= 1.5);
  }
  private strong?: [THREE.BufferGeometry, THREE.BufferGeometry];
  private bushG?: THREE.BufferGeometry;
  private trapM = new Map<number, THREE.Mesh>();
  private trapG: Record<string, THREE.BufferGeometry> = {};
  private bushes = new Map<number, THREE.Mesh>();
  private casts = new Map<number, { o: THREE.Mesh; x: number; z: number; t: number }>();
  /** fires, fish, lines in the water, captains' crowns and walking bushes */
  private sights(dt: number) {
    const m = this.m!, me = this.me!, c = this.cam.position, t = this.t, fx = this.fx, near = (x: number, z: number, d: number) => (x - c.x) ** 2 + (z - c.z) ** 2 < d * d;
    // a long gun's glass catches the light when it's turned your way
    for (const a of m.actors) {
      if (a === me || !a.alive || !a.aim || a.held !== 'longsight' || m.friends(a, me)) continue;
      const dx = c.x - a.b.x, dy = c.y - a.eye, dz = c.z - a.b.z, d = Math.hypot(dx, dy, dz);
      if (d < 22 || d > 320) continue;
      const cp = Math.cos(a.pitch), k = (dx * Math.sin(a.yaw) * cp + dy * Math.sin(a.pitch) + dz * Math.cos(a.yaw) * cp) / d;
      if (k < 0.985) continue;
      const u = sstep(0.985, 0.999, k) * (0.75 + 0.25 * Math.sin(t * 9 + a.id)), z = (d / 60) * (this.fov / 66);
      fx.now({ x: a.b.x + (dx / d) * 0.7, y: a.eye + (dy / d) * 0.7, z: a.b.z + (dz / d) * 0.7, s0: (0.5 + u * 0.9) * Math.max(0.6, z), kind: 6, r: 3.4 * u, g: 3.8 * u, b: 4.4 * u });
    }
    for (const f of m.fires) {
      if (f.till < m.t || !near(f.p.x, f.p.z, 130)) continue;
      if (Math.random() < dt * 26) fx.add({ x: f.p.x + (Math.random() - 0.5) * 0.4, y: f.p.y + 0.2, z: f.p.z + (Math.random() - 0.5) * 0.4, vy: 1.6 + Math.random(), life: 0.55, s0: 0.3, s1: 0.04, kind: 5, r: 5, g: 1.9, b: 0.35 });
      if (Math.random() < dt * 5) fx.add({ x: f.p.x, y: f.p.y + 1, z: f.p.z, vx: 0.4, vy: 1.3, life: 3, s0: 0.25, s1: 1, r: 0.5, g: 0.5, b: 0.52, a: 0.3 });
      fx.now({ x: f.p.x, y: f.p.y + 0.35, z: f.p.z, s0: 2.4 + Math.sin(t * 17) * 0.15, kind: 5, r: 0.75, g: 0.3, b: 0.06 });
    }
    for (const s of m.shoals) {
      if (!near(s.x, s.z, 110)) continue;
      for (let n = 0; n < 3; n++) { const u = (t * 0.45 + n / 3) % 1; fx.now({ x: s.x, y: 0.12, z: s.z, s0: 0.5 + u * 2.6, kind: 4, r: 0.8, g: 1, b: 1, a: (1 - u) * 0.5 }); }
      if (Math.random() < dt * 0.6) fx.burst(8, () => ({ x: s.x + (Math.random() - 0.5) * 2, y: 0.15, z: s.z + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 2, vy: 3 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, life: 0.6, s0: 0.12, s1: 0.04, r: 0.85, g: 0.95, b: 1, a: 0.8 }));
    }
    for (const q of m.traps) {
      if (!near(q.x, q.z, 120)) continue;
      const k = q.k + (q.shut > m.t ? 1 : 0), o = this.trapM.get(q.id);
      if (!o || o.userData.k !== k) {
        const G2 = (this.trapG[k] ??= (() => { const g = new Geo(); trapGeo(g, q.k, 0.95, q.shut > m.t); const b = g.build(); b.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(b.getAttribute('position').count * 4).fill(1), 4)); return b; })());
        o?.removeFromParent();
        const n = new THREE.Mesh(G2, this.w.paint);
        n.position.set(q.x, q.y + 0.01, q.z);
        n.castShadow = n.receiveShadow = true;
        n.userData.k = k;
        this.w.scene.add(n);
        this.trapM.set(q.id, n);
      }
    }
    if (this.trapM.size) for (const [id, o] of this.trapM) if (!m.traps.some((q) => q.id === id)) o.removeFromParent(), this.trapM.delete(id);
    for (const [id, q] of this.casts) {
      const a = m.byId.get(id);
      q.t += dt;
      if (!a?.alive || (a.mine ? !a.cast : q.t > 6.5)) { q.o.removeFromParent(); this.casts.delete(id); continue; }
      const hx = a.b.x + Math.sin(a.yaw) * 1.5 - Math.cos(a.yaw) * 0.2, hy = a.b.y + 1.9, hz = a.b.z + Math.cos(a.yaw) * 1.5 + Math.sin(a.yaw) * 0.2, u = Math.min(1, q.t / 0.4), bite = a.mine && a.use > 0.85, x = lerp(hx, q.x, u), y = lerp(hy, bite ? -0.15 + Math.sin(t * 22) * 0.1 : 0.08, u), z = lerp(hz, q.z, u);
      q.o.position.set(hx, hy, hz);
      q.o.lookAt(x, y, z);
      q.o.scale.set(0.35, 0.35, Math.max(0.01, Math.hypot(x - hx, y - hy, z - hz)));
      fx.now({ x, y: y + 0.06, z, s0: 0.12, kind: 0, r: 0.9, g: 0.15, b: 0.1 });
      if (u >= 1) { const k = (t * (bite ? 2.4 : 0.8)) % 1; fx.now({ x, y: 0.1, z, s0: 0.2 + k * 1.1, kind: 4, r: 1, g: 1.1, b: 1.1, a: 1 - k }); }
    }
    for (const a of m.actors) {
      if (a.npc === 2 && a.alive && near(a.b.x, a.b.z, 160)) {
        const y = a.b.y + 2.35 + Math.sin(t * 2) * 0.06;
        for (let n = 0; n < 5; n++) { const q = t * 1.2 + (n / 5) * 6.283; fx.now({ x: a.b.x + Math.cos(q) * 0.26, y: y + (n & 1) * 0.02, z: a.b.z + Math.sin(q) * 0.26, lx: 0, ly: 0.22, lz: 0, s0: 0.05, kind: 3, r: 4, g: 2.4, b: 0.4 }); }
        fx.now({ x: a.b.x, y, z: a.b.z, s0: 0.6, kind: 5, r: 0.5, g: 0.3, b: 0.05 });
        if (me.alive && !me.air && !this.met.has(a.id) && Math.hypot(a.b.x - me.b.x, a.b.z - me.b.z) < 32) this.met.add(a.id), this.hud.say(a.name, 'Beat them for the vault key'), this.snd.play('horn');
      }
      const o = this.bushes.get(a.id);
      if (!a.hide || !a.alive) { if (o) o.removeFromParent(), this.bushes.delete(a.id); continue; }
      const g = o ?? new THREE.Mesh((this.bushG ??= bushGeo()), this.w.paint), av = this.av.get(a.id);
      if (!o) (g.castShadow = true), this.w.scene.add(g), this.bushes.set(a.id, g);
      const sp = Math.hypot(a.b.vx, a.b.vz);
      g.visible = near(a.b.x, a.b.z, 200) && !(a === me && this.scopeK > 0);
      g.position.set(a.b.x, a.b.y - (a.crouch ? 0.35 : 0) + Math.abs(Math.sin(t * 9)) * Math.min(0.12, sp * 0.02), a.b.z);
      g.rotation.set(Math.sin(t * 9) * Math.min(0.08, sp * 0.015), a.yaw, 0);
      if (av) av.root.visible = false;
    }
  }
  private things(dt: number) {
    const m = this.m!, c = this.cam.position, fx = this.fx, t = this.t, R = this.lean ? 26 : 46;
    // somebody's fire is lit: smoke leans off the chimneys nearby
    if (!this.lean && Math.random() < dt * 16) {
      const l = this.w.isl.smokes, q = l[Math.floor(Math.random() * l.length)], d = q ? Math.hypot(q.x - c.x, q.z - c.z) : 999;
      if (d < 190) fx.add({ x: q.x + (Math.random() - 0.5) * 0.3, y: q.y, z: q.z, vx: 0.55, vy: 1.1 + Math.random() * 0.3, vz: 0.25, life: 6 + Math.random() * 3, s0: 0.3, s1: 2.2, r: 0.8, g: 0.78, b: 0.8, a: 0.34, vr: 0.2 });
    }
    const use = new Map<string, number>();
    // what each shop is selling turns above it
    const shelf: Drop[] = [];
    for (const s of m.shops) if ((s.p.x - c.x) ** 2 + (s.p.z - c.z) ** 2 < 1600) { const o = m.offer(s); shelf.push({ ...o, id: s.p.id, x: s.p.x, y: s.p.y + 2.75, z: s.p.z, vy: 0, rest: true, born: -9 } as Drop); }
    if (this.lootT-- <= 0 || this.lootN !== m.drops.size) {
      // (who is near enough to matter is asked four times a second, or when something's dropped or taken)
      (this.lootT = 14), (this.lootN = m.drops.size), (this.lootL.length = 0), (this.chestL.length = 0);
      const Q = (R + 8) ** 2, C = (R * 1.6 + 8) ** 2;
      for (const d of m.drops.values()) if ((d.x - c.x) ** 2 + (d.z - c.z) ** 2 < Q) this.lootL.push(d);
      for (const q of m.chests) if (q.big || this.chestM.has(q) || (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < C) this.chestL.push(q);
    }
    for (const d of shelf.length ? [...this.lootL, ...shelf] : this.lootL) {
      const dx = d.x - c.x, dz = d.z - c.z, q = dx * dx + dz * dz;
      if (q > R * R) continue;
      const key = d.kind === 'w' ? d.item + d.tier : d.kind === 'i' ? d.item + ITEMS[d.item].tier : d.kind === 'p' ? 'pennant' : d.item, n = use.get(key) ?? 0;
      let L = this.lootM.get(key);
      if (!L) this.lootM.set(key, (L = []));
      if (!L[n]) {
        L[n] = new THREE.Mesh(d.kind === 'w' ? heldGeo(d.item, d.tier) : d.kind === 'i' ? heldGeo(d.item, ITEMS[d.item].tier) : stuffGeo(key), this.w.paint);
        L[n].castShadow = true;
        this.w.scene.add(L[n]);
      }
      use.set(key, n + 1);
      const o = L[n], pop = clamp((m.t - d.born) / 0.5), small = 'amgf'.includes(d.kind);
      o.visible = true;
      o.position.set(d.x, d.y + (small ? 0.04 : 0.45 + Math.sin(t * 2 + d.id) * 0.05) + Math.sin(pop * Math.PI) * 0.7, d.z);
      o.rotation.set(0, small ? d.id : t * 1.1 + d.id, d.kind === 'w' ? 0.25 : 0);
      o.scale.setScalar(d.kind === 'w' ? 1.45 : d.kind === 'i' ? 1.7 : 1.25);
      if (!small && q < 900) {
        const k = TIERS[d.tier].c, r = ((k >> 16) / 255) ** 2.2, g = (((k >> 8) & 255) / 255) ** 2.2, b = ((k & 255) / 255) ** 2.2;
        fx.now({ x: d.x, y: d.y + 0.45, z: d.z, s0: 0.75, kind: 5, r: r * 0.5, g: g * 0.5, b: b * 0.5 });
        fx.now({ x: d.x, y: d.y + 0.05, z: d.z, s0: 0.42, kind: 4, r: r * 1.3, g: g * 1.3, b: b * 1.3, a: 0.8 });
        if (d.tier > 1) fx.now({ x: d.x, y: d.y + 1.1, z: d.z, lx: 0, ly: -2.2, lz: 0, s0: 0.14, kind: 3, r: r * 0.9, g: g * 0.9, b: b * 0.9, a: 0.6 });
      }
    }
    for (const [k, L] of this.lootM) for (let n = use.get(k) ?? 0; n < L.length; n++) L[n].visible = false;
    // chests: made when near, put away when far
    let hum: Chest | null = null, hd = 16;
    for (const ch of this.chestL) {
      const d = Math.hypot(ch.x - c.x, ch.z - c.z), far = ch.big ? 420 : R * 1.6;
      let o = this.chestM.get(ch);
      if (d > far) {
        if (o) o.o.removeFromParent(), this.chestM.delete(ch);
        continue;
      }
      if (!o) {
        const g = new THREE.Group(), lid = new THREE.Group();
        if (ch.lock) {
          const G = (this.strong ??= strongGeo()), b = new THREE.Mesh(G[0], this.w.paint), l = new THREE.Mesh(G[1], this.w.paint);
          b.castShadow = l.castShadow = true;
          lid.position.set(0, 0.63, -0.42);
          lid.add(l);
          g.add(b, lid);
        } else if (ch.big) {
          const b = new THREE.Mesh((this.crate ??= crateGeo()), this.w.paint);
          b.castShadow = true;
          g.add(b);
        } else {
          const b = new THREE.Mesh(this.cg[0], this.w.paint), l = new THREE.Mesh(this.cg[1], this.w.paint);
          b.castShadow = l.castShadow = true;
          lid.position.set(0, 0.52, -0.34);
          lid.add(l);
          g.add(b, lid);
        }
        g.position.set(ch.x, ch.y, ch.z);
        g.rotation.y = ch.yaw;
        this.w.scene.add(g);
        o = { c: ch, o: g, lid, t: ch.open ? 1 : 0 };
        // (a chest doesn't move: where it is is worked out the once)
        if (!ch.big) { lid.rotation.x = -1.9 * o.t; g.traverse((q) => { q.updateMatrix(); q.matrixAutoUpdate = false; }); g.updateMatrixWorld(true); }
        if (ch.big) {
          o.kite = new THREE.Mesh((this.sup ??= kiteGeo(0xf2b63a, 0xf4ead2)), this.w.paint);
          o.kite.scale.setScalar(2);
          g.add(o.kite);
        }
        this.chestM.set(ch, o);
      }
      if (ch.open && o.t < 1) {
        o.t = Math.min(1, o.t + dt * 3.2);
        o.lid.rotation.x = -1.9 * sstep(0, 1, o.t);
        o.lid.updateMatrix();
        o.lid.updateMatrixWorld(true);
      }
      if (ch.big) {
        o.o.position.y = ch.y + ch.fall;
        o.kite!.visible = ch.fall > 0.1;
        o.kite!.position.y = 1.4;
        if (ch.open) o.o.visible = false;
        else fx.now({ x: ch.x, y: ch.y + ch.fall + 14, z: ch.z, lx: 0, ly: -28, lz: 0, s0: 0.5, kind: 3, r: 1.2, g: 0.8, b: 0.2, a: 0.5 });
      } else if (!ch.open) {
        if (d < 30) fx.now({ x: ch.x, y: ch.y + 0.55, z: ch.z, s0: 1.0 + Math.sin(t * 3) * 0.08, kind: 5, r: 0.5, g: 0.33, b: 0.1 });
        const q = Math.hypot(d, (ch.y - c.y + 1.5) * 1.6);
        if (q < hd) (hd = q), (hum = ch);
      }
    }
    this.sights(dt);
    for (const v of m.skiffs) this.carAt(v, dt);
    for (const l of this.lines) {
      l.t += dt;
      const av = this.av.get(l.a.id), hx = l.a.b.x - Math.cos(l.a.yaw) * 0.25, hy = l.a.b.y + 1.35, hz = l.a.b.z + Math.sin(l.a.yaw) * 0.25, out = Math.min(1, l.t / 0.12), tx = lerp(hx, l.x, out), ty = lerp(hy, l.y, out), tz = lerp(hz, l.z, out);
      void av;
      l.o.position.set(hx, hy, hz);
      l.o.lookAt(tx, ty, tz);
      l.o.scale.set(1, 1, Math.max(0.01, Math.hypot(tx - hx, ty - hy, tz - hz)));
      const done = l.t > (l.a.mine ? (l.a.hook ? 9 : 0.1) : Math.min(1.6, 0.2 + Math.hypot(l.x - hx, l.z - hz) / 22));
      if (done) l.o.removeFromParent(), (l.t = 99);
    }
    this.lines = this.lines.filter((l) => l.t < 99);
    // what's flying
    m.shells.forEach((s, n) => {
      let o = this.shellM[n];
      if (!o) (this.shellM[n] = o = new THREE.Mesh(heldGeo('jar'), this.w.paint)), this.w.scene.add(o);
      const k = ITEMS[s.kind] ? s.kind : 'jar';
      o.geometry = heldGeo(k, ITEMS[k].tier);
      o.visible = !WEAPONS[s.kind];
      o.position.set(s.x, s.y, s.z);
      o.rotation.set(s.t * 9, 0, s.t * 7);
      o.scale.setScalar(1.3);
      if (WEAPONS[s.kind] && s.kind !== 'lobber' && s.kind !== 'pot') {
        const v = Math.hypot(s.vx, s.vy, s.vz), dx = s.vx / v, dy = s.vy / v, dz = s.vz / v, L = Math.min(s.kind === 'longsight' ? 11 : 4, s.t * v), go = Math.min(s.t * v, v * dt);
        fx.now({ x: s.x - dx * L * 0.5, y: s.y - dy * L * 0.5, z: s.z - dz * L * 0.5, lx: dx * L, ly: dy * L, lz: dz * L, s0: s.kind === 'longsight' ? 0.05 : 0.035, kind: 3, r: 5, g: 4, b: 2.4 });
        // a thread of vapour hangs where it went
        // (not the first of it from your own barrel: you'd be looking straight down it)
        if (s.kind === 'longsight' && go > 0.2 && !(s.by === this.me!.id && s.t * v < 45)) fx.add({ x: s.x - dx * go * 0.5, y: s.y - dy * go * 0.5, z: s.z - dz * go * 0.5, lx: dx * go * 1.15, ly: dy * go * 1.15, lz: dz * go * 1.15, vy: 0.12, life: 0.75, s0: 0.035, s1: 0.0, kind: 3, r: 0.55, g: 0.62, b: 0.7, a: 0.55 });
        // and one that only just misses is heard
        const me = this.me!;
        if (s.by !== me.id && !this.whizzed.has(s)) { const px = me.b.x - s.x, py = me.eye - s.y, pz = me.b.z - s.z, al = px * dx + py * dy + pz * dz; if (al < 0 && al > -v * dt - 3 && Math.hypot(px - dx * al, py - dy * al, pz - dz * al) < 5) { this.whizzed.add(s), this.snd.play('whiz'); const q = m.byId.get(s.by); if (q && !m.friends(q, me)) this.hud.struck(q.id, q.b.x, q.b.z, 'near', 0); } }
      } else fx.now({ x: s.x, y: s.y, z: s.z, s0: 0.5, kind: 5, r: k === 'jar' ? 1.6 : 0.4, g: k === 'jar' ? 1 : 1.2, b: k === 'jar' ? 0.3 : 1.4 });
    });
    for (let n = m.shells.length; n < this.shellM.length; n++) this.shellM[n].visible = false;
    for (const v of m.vents) {
      if (Math.random() < dt * 40) fx.add({ x: v.x + (Math.random() - 0.5) * 2.6, y: v.y, z: v.z + (Math.random() - 0.5) * 2.6, vy: 22, life: 1.1, s0: 0.05, s1: 0.16, lx: 0, ly: 2.4, lz: 0, kind: 3, r: 0.8, g: 1.1, b: 1.3, a: 0.5, drag: 0 });
      for (let q = 0; q < 3; q++) fx.now({ x: v.x, y: v.y + 0.1 + ((t * 5 + q * 2) % 6), z: v.z, s0: 1 + ((t * 5 + q * 2) % 6) * 0.2, kind: 4, r: 0.7, g: 1, b: 1.2, a: 0.5 });
    }
    if (this.spot) fx.now({ x: this.spot.x, y: this.spot.y, z: this.spot.z, s0: 0.13 + Math.sin(t * 9) * 0.02, kind: 6, r: 2.4, g: 3.4, b: 3.6, rot: t * 2 }), fx.now({ x: this.spot.x, y: this.spot.y, z: this.spot.z, s0: 0.3, kind: 5, r: 0.5, g: 1.1, b: 1.3 });
    for (const f of this.falls) {
      f.t += dt;
      f.v += dt * (1.2 + f.t * 3.4);
      const a = Math.min(1.5, f.t < 0.1 ? 0 : (f.v - 0.25) ** 1.4 * 0.42);
      f.o.quaternion.setFromAxisAngle(f.ax, a);
      if (f.t > 2.1) f.o.scale.setScalar(Math.max(0.01, 1 - (f.t - 2.1) * 3));
      if (f.t > 2.4) f.o.removeFromParent(), f.o.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    }
    this.falls = this.falls.filter((f) => f.t <= 2.4);
    const F = m.ferry, fa = m.ferryAt();
    this.boat.visible = F.t < F.dur + 0.01 && fa.u < 1;
    if (this.boat.visible) {
      this.boat.position.set(fa.x, fa.y - 11.5 + Math.sin(t * 0.8) * 0.4, fa.z);
      this.boat.rotation.set(Math.sin(t * 0.7) * 0.02, Math.atan2(F.x1 - F.x0, F.z1 - F.z0), Math.sin(t * 0.5) * 0.03);
    }
    return hum;
  }
  private landK: Partial<Record<string, number>> = {};
  private landT = 0;
  /** what's in the air of each country: snow, embers, spores, petals, motes of light */
  private airs(dt: number) {
    const c = this.cam.position, I = this.w.isl;
    if ((this.landT -= dt) < 0) (this.landT = 0.4), (this.landK = I.lands(c.x, c.z));
    const L = this.landK, R = () => Math.random() - 0.5, some = (n: number, f: () => void) => { for (let k = n * dt * this.fx.scale; k > 0; k--) if (Math.random() < k) f(); }, at = (w: number, y: number) => ({ x: c.x + R() * w, y: c.y + y, z: c.z + R() * w });
    if (L.snow) some(46 * L.snow, () => this.fx.add({ ...at(34, 5 + Math.random() * 6), vx: 0.8 + R(), vy: -1.7 - Math.random(), vz: R(), life: 5, s0: 0.045, s1: 0.045, kind: 1, r: 1.1, g: 1.15, b: 1.25, a: 0.85 }));
    if (L.burn) some(34 * L.burn, () => this.fx.add({ ...at(36, -3 + Math.random() * 4), vx: R() * 1.4, vy: 1.1 + Math.random() * 1.6, vz: R() * 1.4, life: 3.4, s0: 0.05, s1: 0.01, kind: 1, r: 5, g: 1.5, b: 0.3, a: 1 }));
    if (L.marsh) some(20 * L.marsh, () => this.fx.add({ ...at(32, -2 + Math.random() * 5), vx: R() * 0.5, vy: 0.25 + Math.random() * 0.4, vz: R() * 0.5, life: 5, s0: 0.05, s1: 0.09, kind: 1, r: 0.8, g: 2.4, b: 1.6, a: 0.8 }));
    if (L.ash || L.prism) some(22 * Math.max(L.ash ?? 0, L.prism ?? 0), () => this.fx.add({ ...at(34, -2 + Math.random() * 6), vx: R() * 0.3, vy: 0.5 + Math.random() * 0.5, vz: R() * 0.3, life: 4, s0: 0.03, s1: 0.09, kind: 1, r: L.ash ? 1.8 : 0.7, g: 1.4, b: 2.8, a: 0.9 }));
    if (L.petal || L.candy) some(14 * Math.max(L.petal ?? 0, L.candy ?? 0), () => this.fx.add({ ...at(34, 4 + Math.random() * 6), vx: 0.9 + R(), vy: -0.9 - Math.random() * 0.5, vz: R(), life: 6, s0: 0.09, s1: 0.09, kind: 7, r: 1, g: 0.62, b: 0.78, a: 0.95, vr: 2 }));
    if (L.elder || L.autumn) some(8 * Math.max(L.elder ?? 0, L.autumn ?? 0), () => this.fx.add({ ...at(34, 4 + Math.random() * 6), vx: 0.7 + R(), vy: -1.1, vz: R(), life: 6, s0: 0.1, s1: 0.1, kind: 7, r: L.autumn ? 0.95 : 0.45, g: L.autumn ? 0.5 : 0.8, b: 0.2, a: 0.95, vr: 2 }));
    // and the hill smokes
    for (const q of I.lava) if (Math.random() < dt * 9 && Math.hypot(q.x - c.x, q.z - c.z) < 700) this.fx.add({ x: q.x + R() * 26, y: q.y + 3, z: q.z + R() * 26, vx: 1.6, vy: 5 + Math.random() * 3, vz: 0.5, life: 9, s0: 5, s1: 22, r: 0.2, g: 0.17, b: 0.18, a: 0.42, drag: 0.15, vr: 0.3 });
  }
  private lead(v: Skiff | null): number {
    const d = v && v.seats[0] !== null ? this.m!.byId.get(v.seats[0]!) : null;
    return d?.bot && d.mine ? clamp(this.m!.t - d.at, 0, 0.12) : 0;
  }
  private carAt(v: Skiff, dt: number) {
    const c = this.cam.position, d = Math.hypot(v.b.x - c.x, v.b.z - c.z);
    let g = this.carM.get(v.id);
    if (d > (this.lean ? 150 - this.w.thrift * 25 : 380)) return void (g && (g.root.visible = false));
    if (!g) this.carM.set(v.id, (g = new CarModel(v.id, this.w.paint, this.lean))), this.w.scene.add(g.root);
    g.root.visible = true;
    const sn = Math.sin(v.yaw), cs = Math.cos(v.yaw), sp = Math.hypot(v.b.vx, v.b.vz);
    // (as far along as it will have got since its driver, if that's a bot, last thought)
    const w = this.lead(v);
    g.root.position.set(v.b.x + v.b.vx * w, v.b.y, v.b.z + v.b.vz * w);
    g.root.rotation.set(v.pitch, v.yaw, v.roll);
    g.update(d, (v.b.vx * sn + v.b.vz * cs) * dt, v.turn);
    if (d > 90) return;
    const I = this.w.isl, wet = I.heightAt(v.b.x, v.b.z) < 0, side = Math.abs(-v.b.vx * cs + v.b.vz * sn), K = carOf(v);
    // dust from the back wheels, thick off the road and thin on it, smoke when they slide
    const loose = I.splatAt(v.b.x, v.b.z, 0) < 0.3 && I.splatAt(v.b.x, v.b.z, 3) < 0.35;
    if (sp > 3 && Math.random() < dt * (wet || loose ? 14 + sp * 2 : sp * 0.4 + Math.min(40, side * 9))) { const e = Math.random() < 0.5 ? 0.85 : -0.85, w = !loose && side > 1.5; this.fx.add({ x: v.b.x - sn * 1.5 + cs * e, y: v.b.y - 0.42, z: v.b.z - cs * 1.5 - sn * e, vx: -sn * 2 + (Math.random() - 0.5) * 2, vy: 0.7 + Math.random() * 1.2, vz: -cs * 2 + (Math.random() - 0.5) * 2, life: 0.8, s0: 0.2, s1: 1.1, r: wet || w ? 0.92 : 0.78, g: wet || w ? 0.94 : 0.68, b: wet || w ? 0.95 : 0.52, a: 0.4, drag: 2, vr: 1 }); }
    // the boost comes out of the pipes
    if (v.boost) for (const [x, y, z] of K.pipes) this.fx.now({ x: v.b.x + sn * z + cs * x, y: v.b.y + y, z: v.b.z + cs * z - sn * x, lx: -sn * 1.5, ly: 0, lz: -cs * 1.5, s0: 0.11, kind: 3, r: 1.2, g: 2.2, b: 5, a: 0.9 });
    if (v.hp < 260 && Math.random() < dt * 14) this.fx.add({ x: v.b.x - sn * 1.6, y: v.b.y + 0.5, z: v.b.z - cs * 1.6, vy: 2.2, vx: (Math.random() - 0.5), vz: (Math.random() - 0.5), life: 1.3, s0: 0.2, s1: 0.9, r: 0.16, g: 0.15, b: 0.16, a: 0.55, drag: 0.8, vr: 1 });
  }
  private crate: THREE.BufferGeometry | null = null;
  private sup: THREE.BufferGeometry | null = null;

  // ------------------------------------------------------------------------------- frame
  /** how long a frame's own work takes, and what's given up when that's too long: far limbs, far bots' reflexes, the chart's refresh */
  private work = 8;
  private workT = 0;
  private wait = 0;
  private strain(ms: number, dt: number) {
    if (this.hold || this.state === 'menu') return;
    this.work = lerp(this.work, Math.min(ms, 120), 0.05);
    if ((this.workT -= dt) > 0) return;
    this.workT = 1.2;
    // (a picture has 16.7 ms for everything: the lighter mode starts saving well before that's gone, and has one step more to go)
    const w = this.w, up = (this.lean ? [7, 9.5, 12.5] : [9, 17])[w.thrift] ?? 1e9, dn = (this.lean ? [0, 4.2, 6.2, 8.5] : [0, 5.5, 11])[w.thrift];
    if (this.work > up) w.thrift++, (this.workT = 2); else if (this.work < dn) w.thrift--, (this.workT = 6);
    this.m && (this.m.thrift = w.thrift);
  }
  frame(dt: number) {
    const t0 = performance.now();
    this.drew = 0;
    this.turnOver(dt);
    const t = performance.now() - t0;
    this.sums = lerp(this.sums, t - this.drew, 0.05);
    this.strain(t, dt);
  }
  /** what a match will want that takes a moment to make: seen to one at a time on the quay and the ferry, where a moment can be spared */
  private chores: (() => void)[] = [];
  private listChores() {
    for (const w of Object.values(WEAPONS)) for (let t = w.tiers[0]; t <= w.tiers[1]; t++) this.chores.push(() => heldGeo(w.id, t));
    for (const i of Object.values(ITEMS)) this.chores.push(() => heldGeo(i.id, i.tier));
    for (const k of ['light', 'shell', 'heavy', 'bolt', 'pot', 'wood', 'stone', 'metal', 'gold', 'key', 'pennant', ...Object.keys(FORAGE)]) this.chores.push(() => stuffGeo(k));
    this.chores.push(() => (this.strong ??= strongGeo()), () => (this.crate ??= crateGeo()), () => (this.sup ??= kiteGeo(0xf2b63a, 0xf4ead2)), () => (this.bushG ??= bushGeo()));
    this.chores.reverse();
  }
  private rest = 0;
  private spareAt = 0;
  /**
   * One queue for everything that's better made before it's wanted, and one thing from it in a picture, never two: on the quay and on the way down
   * there's time to spare, on the ground it only finishes what was left. The nearer a picture is to full, the longer between one and the next
   */
  private spare() {
    if (!this.crowds) Pool.hush();
    const quay = this.state === 'menu', up = quay || !!this.me?.air, busy = this.work > (this.lean ? 9 : 11);
    if (this.w.swift) this.w.swift.ahead = up ? 3 : 1;
    if (++this.rest < (up ? (busy ? 4 : quay ? 3 : 1) : 12)) return;
    this.rest = 0;
    const m = this.m;
    // (bodies first: they're wanted soonest)
    if (!quay && m && up) { const a = m.actors.find((q) => q.alive && !this.av.has(q.id)); if (a) return void this.body(a); }
    if (up && this.chores.length) return this.chores.pop()!();
    if (this.crowds) { if (quay && this.spareAt !== this.cast.ready.length) (this.spareAt = this.cast.ready.length), this.crowds.expect(this.cast.ready); this.crowds.work(); return; }
    this.w.prime();
  }
  private turnOver(dt: number) {
    this.spare();
    if (this.toDraw.size) {
      // while the quay is up; after that, only what somebody has just picked up
      const k = this.state === 'menu' ? (++this.wait & 1 ? this.toDraw.keys().next().value : undefined) : [...this.hud.want].find((q) => this.toDraw.has(q));
      if (k) this.toDraw.get(k)!(), this.toDraw.delete(k), this.hud.want.delete(k), this.hud.fresh();
    }
    this.t += dt;
    this.clock += dt;
    if (this.state === 'menu') this.menuFrame(dt);
    else {
      // (three keeps the lobby's shifted view about after it's switched off: ask whether it's on, not whether it's there)
      if (this.cam.view?.enabled && this.state !== 'end') this.cam.clearViewOffset(), (this.shiftNow = 0);
      this.matchFrame(dt);
      if (this.state === 'end') this.drawPic();
    }
    this.fx.update(dt);
    this.deb.update(dt);
    this.snd.tick();
    this.hits.clear();
    if (!this.noDraw) {
      this.r.info.reset();
      this.post.set(this.hurtBlue ? -this.hurtK * 0.8 : this.hurtK, this.stormK, this.me && this.state !== 'menu' ? (this.me.alive ? clamp(1 - this.me.hp / 30) * 0.5 : 0) : 0);
      const t1 = performance.now();
      this.timing(() => this.post.render(dt));
      this.drew = performance.now() - t1;
    }
    this.govern(dt);
  }
  private matchFrame(dt: number) {
    const m = this.m!, me = this.me!;
    // alone, a pause is a pause; with company the island carries on
    const run = !(this.paused && !this.net);
    if (run) {
      this.playFrame(dt);
      m.update(dt);
      this.net?.update(dt);
    }
    this.camera(dt);
    const watched = me.alive ? me : m.byId.get(this.watch) ?? me;
    if (run) this.people(dt);
    const hum = this.things(run ? dt : 0);
    const z = m.zone, out = z.phase >= 0 ? m.outside(this.cam.position.x, this.cam.position.z) : -99;
    this.stormK = damp(this.stormK, out > 0 ? 1 : 0, 4, dt);
    this.w.sky.storm.value = this.stormK * 0.75;
    this.fx.zone(z.x, z.z, z.r, z.phase >= 0 && z.r < HALF * 0.92);
    if (this.stormK > 0.3 && Math.random() < dt * 70 * this.fx.scale) {
      const c = this.cam.position;
      for (let q = 0; q < 2; q++) this.fx.add({ x: c.x + (Math.random() - 0.5) * 16, y: c.y + 6 + Math.random() * 3, z: c.z + (Math.random() - 0.5) * 16, vx: 5, vy: -26, vz: 3, lx: 0.12, ly: -0.65, lz: 0.08, life: 0.45, s0: 0.012, s1: 0.012, kind: 3, r: 0.8, g: 0.85, b: 1.2, a: 0.6, drag: 0 });
    }
    this.airs(dt);
    this.arrive(me);
    if (me.rail && Math.random() < dt * 40) this.fx.add({ x: me.b.x, y: me.b.y + 0.05, z: me.b.z, vx: -me.b.vx * 0.2 + (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: -me.b.vz * 0.2 + (Math.random() - 0.5) * 3, life: 0.35, s0: 0.06, s1: 0.01, kind: 1, r: 4, g: 2.4, b: 0.7 });
    this.hurtK = damp(this.hurtK, 0, 1.6, dt);
    if (this.gainT) this.gainT.t -= dt * 0.7;
    if (this.beat % 10 === 0) this.roofed = !watched.air && !!this.w.solids.ray(watched.b.x, watched.b.y + 1.2, watched.b.z, 0, 1, 0, 8, undefined, false);
    this.w.indoors(this.roofed, dt);
    this.w.update(dt, this.t, this.cam, new V(watched.b.x, watched.b.y, watched.b.z));
    const p = new V(), W = innerWidth, Hh = innerHeight;
    this.hud.frame(dt, (x, y, q) => {
      p.set(x, y, q).project(this.cam);
      return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * Hh, p.z];
    }, this.yaw, watched.b.x, watched.b.z);
    this.labels(m, me, watched);
    this.hud.vitals(watched, m);
    this.hud.pockets(watched, this.mat, m.bare);
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = (this.big ? 0.05 : 0.066) * [1, 1.8, 3, 4][this.w.thrift];
      this.hud.charts(m, { x: watched.b.x, z: watched.b.z, yaw: this.yaw }, !!watched.air, this.big, m.mates(me), this.w.ways);
      this.hud.crew(m.size > 1 || m.mates(me).length ? m.mates(me) : [], m);
    }
    const b = watched.b;
    this.snd.listen(this.cam.position.x, this.cam.position.y, this.cam.position.z, this.yaw);
    this.snd.ambience(watched.air ? Math.hypot(b.vx, b.vy, b.vz) : Math.hypot(b.vx, b.vz) * 0.4, clamp(b.y / 60), clamp((out + 40) / 50), hum);
    // how it ended
    const won = m.over && (me.alive || m.mates(me).some((q) => q.alive)), hope = m.mates(me).some((q) => q.alive);
    if (this.state === 'play' && (m.over || (!me.alive && !hope && this.deadT > 2.4))) {
      this.endT += dt;
      if (m.over && me.alive && this.endT > 0.05 && !me.emote && this.endT < 1) {
        me.emote = VICTORY[Math.floor(Math.random() * VICTORY.length)];
        this.snd.music('win');
        this.fx.burst(120, () => ({ x: me.b.x + (Math.random() - 0.5) * 6, y: me.b.y + 4 + Math.random() * 4, z: me.b.z + (Math.random() - 0.5) * 6, vy: -0.6, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, life: 4, s0: 0.08, s1: 0.08, kind: 7, r: Math.random() * 1.2, g: Math.random() * 0.9, b: Math.random(), grav: 0.9, drag: 1.3, vr: 6 }));
      }
      if (this.endT > (m.over && me.alive ? 1.6 : 0)) {
        this.state = 'end';
        document.exitPointerLock?.();
        me.place = won ? 1 : me.place;
        if (won) this.prog.add('win'), this.prog.find('win');
        else if (me.place <= 10) this.prog.add('top10'), this.prog.find('top10');
        this.prog.earn(Math.round(220 * (1 - (me.place - 1) / Math.max(1, (m.actors.length - m.actors.filter((q) => q.npc).length) / Math.max(1, m.size)))));
        this.prog.save();
        this.hud.spectating('');
        this.hud.show(false);
        this.menu.end(me, m.size > 1 ? new Set(m.actors.filter((q) => !q.npc).map((q) => q.team || -q.id)).size : m.actors.filter((q) => !q.npc).length, won, !!this.net);
      }
    }
    if (this.state === 'end' && me.alive) this.yaw += dt * 0.25;
    if (m.over && !this.toldOver) (this.toldOver = true), this.net?.over();
  }
  /** names over friends, and what they've pointed out */
  private labels(m: Match, me: Actor, w: Actor) {
    const L: { id: string; html: string; x: number; y: number; cls: string; o: number }[] = [], p = new V(), c = this.cam.position;
    const put = (id: string, x: number, y: number, z: number, html: string, cls: string, edge: boolean) => {
      p.set(x, y, z).project(this.cam);
      const behind = p.z > 1;
      let sx = behind ? -p.x : p.x, sy = behind ? -p.y : p.y;
      if (behind || Math.abs(sx) > 0.96 || Math.abs(sy) > 0.9) {
        if (!edge) return;
        const k = 1 / Math.max(Math.abs(sx) / 0.94, Math.abs(sy) / 0.84, 1e-3);
        (sx *= k), (sy *= k);
        if (behind) sy = -0.84;
      }
      L.push({ id, html, cls, x: (sx * 0.5 + 0.5) * innerWidth, y: (-sy * 0.5 + 0.5) * innerHeight, o: 1 });
    };
    for (const a of m.mates(me)) if (a.alive && a.air !== 3 && a !== w) {
      const d = Math.hypot(a.b.x - c.x, a.b.z - c.z);
      put('m' + a.id, a.b.x, a.b.y + (a.down ? 1.2 : 2.2), a.b.z, `${a.down ? '<em>+</em>' : ''}${esc(a.name)}${d > 25 ? `<small>${Math.round(d)} m</small>` : ''}`, 'mate' + (a.down ? ' dn' : ''), a.down);
    }
    for (const q of m.pings) {
      const by = m.byId.get(q.by);
      if (!by || !m.friends(by, me)) continue;
      const d = Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z);
      put(`p${q.by}${q.k}`, q.x, q.y + (q.k === 'go' ? 0.3 : 0.6), q.z, `<i></i>${q.n ? esc(q.n) : ''}<small>${Math.round(d)} m</small>`, 'ping ' + q.k, true);
      if (q.k === 'go' && d > 18) this.fx.now({ x: q.x, y: q.y + 15, z: q.z, lx: 0, ly: -30, lz: 0, s0: 0.25 + d * 0.002, kind: 3, r: 0.25, g: 1.3, b: 1.2, a: 0.5 });
    }
    if (me.flags.length) for (const b of this.w.ways.bells) { const d = Math.hypot(b.x - me.b.x, b.z - me.b.z); if (d < 260) put('b' + b.name, b.x, b.y + 3.6, b.z, `<i></i>Beacon<small>${Math.round(d)} m</small>`, 'ping loot', false); }
    if (m.size > 1) for (const d of m.drops.values()) if (d.kind === 'p' && m.friends(me, m.byId.get(+d.item) ?? me)) put('f' + d.id, d.x, d.y + 1, d.z, `<i></i>${esc(m.byId.get(+d.item)?.name ?? '')}'s tag`, 'ping loot', true);
    this.hud.tags(L);
    // the nearest burner
    let nd = 60, nv: Skiff | null = null;
    for (const v of m.skiffs) if (v.seats[0] !== null) { const d = Math.hypot(v.b.x - c.x, v.b.z - c.z); if (d < nd) (nd = d), (nv = v); }
    this.snd.engine(nv ? (1 - nd / 60) ** 2 : 0, nv ? Math.hypot((nv as Skiff).b.vx, (nv as Skiff).b.vz) : 0, !!(nv as Skiff | null)?.boost);
  }
  /** (tests) run the match on without drawing it */
  skip(secs: number) {
    for (let q = 0; q < secs * 30 && this.m && !this.m.over; q++) this.m.update(1 / 30);
    return this.m ? { t: Math.round(this.m.t), left: this.m.left, phase: this.m.zone.phase, pieces: this.w.built.map.size, drops: this.m.drops.size } : null;
  }
  project(v: THREE.Vector3) {
    return v.project(this.cam);
  }
}
void H;
void AMMO;
