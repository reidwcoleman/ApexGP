import * as THREE from 'three';
import { G, H, HALF, angDiff, clamp, damp, lerp, sstep } from './shared.ts';
import { U } from './look.ts';
import { POIS, type PieceKind } from './island.ts';
import { World, type Prop, type Quality } from './world.ts';
import type { Piece, Mat } from './structure.ts';
import { Post } from './post.ts';
import { Cast } from './cast.ts';
import { Avatar, loadClips, type Pose } from './avatar.ts';
import { AMMO, ITEMS, TIERS, WEAPONS, heldGeo, kiteGeo } from './arms.ts';
import { Actor, Match, emptyInput, type Act, type Chest, type Drop, type Input } from './match.ts';
import { Bots } from './bots.ts';
import { Fx } from './fx.ts';
import { Sound } from './audio.ts';
import { Hud } from './hud.ts';
import { pieceGeo } from './piecekit.ts';
import { chestGeo, crateGeo, ferry, stuffGeo } from './lootkit.ts';
import { Menu } from './menu.ts';
import { Net } from './net.ts';

const V = THREE.Vector3;
export interface Prefs { skin: string; name: string; level: number; sens: number; music: number; sfx: number; crew: number; invert: boolean }
const KEY = 'kitefall.v1';
export const prefs: Prefs = { skin: 'juno', name: '', level: 1, sens: 1, music: 0.55, sfx: 0.9, crew: 40, invert: false, ...(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })() };
export const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private window */ } };
const EMOTE = ['wave', 'dance', 'cheer3', 'clap'];
const HOW: Record<string, string> = { fall: 'misjudged a drop', squall: 'was taken by the squall', blast: 'blew away', axe: 'chopped', '': 'sent home' };

export class Game {
  r: THREE.WebGLRenderer;
  w: World;
  post!: Post;
  cam = new THREE.PerspectiveCamera(66, 1, 0.12, 3400);
  cast = new Cast();
  fx!: Fx;
  snd = new Sound();
  hud!: Hud;
  menu!: Menu;
  m: Match | null = null;
  net: Net | null = null;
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
  private chestM: { c: Chest; o: THREE.Group; lid: THREE.Object3D; t: number; kite?: THREE.Mesh }[] = [];
  private cg!: [THREE.BufferGeometry, THREE.BufferGeometry];
  private boat!: THREE.Group;
  private spot: { ref: unknown; x: number; y: number; z: number; t: number; n: number } | null = null;
  private shellM: THREE.Mesh[] = [];
  private hudT = 0;
  private ms = 16;
  private px = 1;
  private prT = 0;
  private gone: { av: Avatar; t: number; c: [number, number] }[] = [];
  private falls: { o: THREE.Mesh | THREE.Group; t: number; ax: THREE.Vector3; v: number }[] = [];
  noDraw = false;
  /** (tests) frames only when asked for */
  hold = false;
  eye: [number, number, number] | null = null;
  private clock = 0;
  private easy = 0;
  private tried = false;
  private baseGone: (p: Piece, fell: boolean) => void = () => {};

  constructor(canvas: HTMLCanvasElement, lean: boolean) {
    this.lean = lean;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.shadowMap.enabled = !lean;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.info.autoReset = false;
    const q: Quality = { lean, dist: lean ? 0.6 : 1, shadows: lean ? 0 : 2048, grass: lean ? 1.6 : 6, grassR: lean ? 24 : 46 };
    this.w = new World(q);
  }
  async load(base: string, step: (f: number, s: string) => void) {
    await Promise.all([this.w.load(this.r, base, step), this.cast.index(base), loadClips()]);
    step(0.75, 'Mustering the crew');
    const w = this.w, paint = w.paint;
    this.post = new Post(this.r, w.scene, this.cam, this.lean);
    this.fx = new Fx(w.scene);
    this.fx.scale = this.lean ? 0.5 : 1;
    await Promise.all(this.cast.ids.map((i) => this.cast.load(i)));
    this.ghostM = new THREE.MeshBasicMaterial({ color: 0x58c8ff, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
    this.ghost = new THREE.Mesh(pieceGeo('wall', 'bwood', 'solid', 1).build(), this.ghostM);
    this.ghost.visible = false;
    this.ghost.renderOrder = 6;
    w.scene.add(this.ghost);
    this.cg = chestGeo();
    this.boat = ferry(paint);
    this.boat.visible = false;
    w.scene.add(this.boat);
    this.hud = new Hud();
    this.hud.drawMap(w.isl);
    const pieceGone = w.built.onGone;
    w.built.onGone = (p, fell) => {
      pieceGone(p, fell);
      if (p.dead && this.state !== 'menu' && this.m) this.crumble(p, fell);
    };
    this.baseGone = w.built.onGone;
    this.resize();
    addEventListener('resize', () => this.resize());
    step(0.88, 'Hanging the lamps');
    this.drawIcons();
    const faces = this.portraits();
    this.menu = new Menu(this, faces);
    this.controls();
    this.toMenu();
    step(1, 'Ready');
    let last = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      this.ms = lerp(this.ms, now - last, 0.05);
      last = now;
      if (!this.hold) this.frame(dt);
    };
    requestAnimationFrame(loop);
  }
  resize() {
    const cap = this.lean ? 0.72 : Math.min(devicePixelRatio || 1, 1.25);
    this.r.setPixelRatio(cap * this.px);
    this.r.setSize(innerWidth, innerHeight, false);
    this.post?.size(innerWidth, innerHeight);
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.updateProjectionMatrix();
  }
  /** fewer pixels before fewer frames */
  private govern(dt: number) {
    this.prT += dt;
    if (this.prT < 2.5 || this.noDraw) return;
    this.prT = 0;
    const was = this.px, ao = this.post.ao;
    // in order: a few pixels, the contact shade, then more pixels; and back again when there's room
    if (this.ms > 21) {
      if (this.px > 0.86) this.px -= 0.08;
      else if (ao?.enabled) ao.enabled = false;
      else if (this.px > 0.62) this.px = Math.max(0.6, this.px - 0.1);
    } else if (this.ms < 17.4) {
      this.easy++;
      if (this.easy > 2) {
        this.easy = 0;
        if (this.px < 0.8) this.px += 0.08;
        else if (ao && !ao.enabled && !this.tried) (ao.enabled = true), (this.tried = true);
        else if (this.px < 1) this.px = Math.min(1, this.px + 0.05);
      }
    } else this.easy = 0;
    if (Math.abs(was - this.px) > 0.01) this.resize();
  }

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
  private drawIcons() {
    U.uNear.value = 0;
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
      this.hud.icons.set(key, this.shoot(g, cam, 128));
    };
    for (const w of Object.values(WEAPONS)) for (let t = w.tiers[0]; t <= w.tiers[1]; t++) one(w.id + t, heldGeo(w.id, t), Math.PI / 2 - 0.25, 0.55);
    for (const i of Object.values(ITEMS)) one(i.id + i.tier, heldGeo(i.id, i.tier), 0.4, 0.14);
    one('axe0', heldGeo('axe'), Math.PI / 2, 0.7);
    U.uNear.value = this.lean ? 0 : 1;
  }
  private portraits(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const id of this.cast.ids) {
      const b = this.cast.body(id), g = new THREE.Group(), cam = new THREE.PerspectiveCamera(22, 1, 0.1, 20), hy = b.meta.head + 0.09;
      g.add(b.root);
      g.position.set(0, 600, 0);
      g.rotation.y = -0.35;
      g.updateMatrixWorld(true);
      cam.position.set(0, 600 + hy + 0.03, 1.55);
      cam.lookAt(0, 600 + hy - 0.02, 0);
      cam.updateMatrixWorld();
      out[id] = this.shoot(g, cam, 150, 0.8).toDataURL('image/webp', 0.9);
      b.skeleton.dispose();
    }
    return out;
  }

  // ------------------------------------------------------------------------------- the quay
  toMenu() {
    this.state = 'menu';
    document.exitPointerLock?.();
    this.clearMatch();
    this.hud.show(false);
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
  private menuFrame(dt: number) {
    const s = this.stand, i0 = Math.floor((POIS[0].x + HALF) / G) * G - HALF + G, x = i0 + 0.6, y = 3.2;
    let z = POIS[0].z;
    while (z < HALF - 40 && this.w.isl.heightAt(POIS[0].x, z) > 1.2) z += 2;
    z = Math.floor((z + HALF) / G) * G - HALF + 38;
    this.standT -= dt;
    const yaw = 0.12;
    if (s) s.av.update(dt, { x, y, z, vx: 0, vz: 0, vy: 0, yaw, pitch: 0, ground: true, crouch: false, slide: false, air: 0, aim: false, held: '', tier: 0, reload: 0, swing: 0, use: 0, build: false, swim: false, emote: this.standT > 0 ? 'wave' : 'waiting' }, true);
    const a = Math.sin(this.t * 0.16) * 0.05;
    this.cam.position.set(x - 0.75 + Math.sin(a) * 4.3, y + 1.28 + Math.sin(this.t * 0.4) * 0.03, z + 4.15);
    this.cam.lookAt(x - 0.1, y + 1.12, z);
    this.cam.fov = 40;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    this.w.update(dt, this.t, this.cam, new V(x, y, z));
    this.fx.zone(0, 0, 9000, false);
    this.snd.listen(x, y, z, Math.PI);
    this.snd.ambience(3, 0, 0, null);
  }

  // ------------------------------------------------------------------------------- a match
  private clearMatch() {
    for (const a of this.av.values()) a.dispose();
    this.av.clear();
    for (const g of this.gone) g.av.dispose();
    this.gone = [];
    for (const c of this.chestM) c.o.removeFromParent();
    this.chestM = [];
    for (const l of this.lootM.values()) for (const m of l) m.visible = false;
    for (const s of this.shellM) s.visible = false;
    for (const f of this.falls) f.o.removeFromParent();
    this.falls = [];
    this.boat.visible = false;
    this.ghost.visible = false;
    if (this.m) {
      this.m = null;
      this.w.built.lead = false;
      this.w.reset();
    }
    this.me = null;
  }
  /** crew: the people playing (me first when solo) */
  begin(seed: number, crew: { id: number; name: string; skin: string }[], mine: number, lead: boolean) {
    this.clearMatch();
    this.stand?.av.dispose();
    this.stand = null;
    // (each match listens in on the buildings afresh)
    this.w.built.onGone = this.baseGone;
    const m = (this.m = new Match(this.w, seed, lead));
    this.w.built.lead = lead;
    m.lead = lead;
    for (const c of crew) {
      const a = m.add(new Actor(c.id, c.name, c.skin));
      a.mine = c.id === mine;
      if (a.mine) this.me = a;
    }
    m.fill(Math.max(0, prefs.crew - crew.length), this.cast.ids);
    m.viewer = this.me;
    m.on = (a) => {
      this.net?.tell(a);
      this.heard(a);
    };
    m.step = (a, k, v) => this.stepped(a, k, v);
    m.zoneNews = (k) => {
      if (k === 'set') this.hud.say(m.zone.phase === 0 ? 'A squall is coming' : 'The eye has moved', 'Get inside the white ring before it closes'), this.snd.play('bell');
      else this.hud.say('The squall is closing', ''), this.snd.play('horn');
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
    m.puffAt = (x, y, z) => this.fx.chips(x, y, z, 0, 1, 0, 'stone');
    new Bots(m, [0.16, 0.45, 0.82][prefs.level] ?? 0.45);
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
    this.hud.say('Choose your landing', 'Press Space to leap from the ferry');
    this.snd.music('play');
    this.snd.play('horn');
    this.camP.set(f.x0, f.y, f.z0);
    this.w.force = true;
    this.lock();
  }
  solo() {
    this.begin(Math.floor(Math.random() * 1e9), [{ id: 1, name: prefs.name || 'You', skin: prefs.skin }], 1, true);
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
    if (navigator.webdriver) return;
    try {
      const p = this.r.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch { /* not allowed just now */ }
  }

  // ------------------------------------------------------------------------------- what happened, seen and heard
  private heard(a: Act) {
    const m = this.m!, me = this.me!, fx = this.fx, S = this.snd;
    const near = (x: number, z: number, d: number) => (x - this.cam.position.x) ** 2 + (z - this.cam.position.z) ** 2 < d * d;
    switch (a.t) {
      case 'shot': {
        const by = m.byId.get(a.by), W = WEAPONS[a.w], av = this.av.get(a.by);
        S.play(a.w, a.by === me.id ? null : [a.x, a.y, a.z]);
        av?.fire(W.kind === 'shotgun' || W.kind === 'sniper' ? 1.3 : 0.6);
        if (!near(a.x, a.z, 240)) break;
        let x = a.x, y = a.y, z = a.z;
        if (av && av.gun.visible) (x = av.muzzle.x), (y = av.muzzle.y), (z = av.muzzle.z);
        fx.muzzle(x, y, z, W.kind === 'shotgun' || W.kind === 'sniper' ? 1.5 : W.kind === 'smg' ? 0.75 : 1);
        if (near(x, z, 40)) fx.flash(x, y, z, 14);
        for (let i = 0; i < a.e.length; i += 4) {
          const ex = a.e[i], ey = a.e[i + 1], ez = a.e[i + 2], k = a.e[i + 3];
          if (W.pellets === 1 || i % 12 === 0) fx.tracer(x, y, z, ex, ey, ez, W.kind === 'sniper' ? 2.4 : 1);
          if (k >= 2 && near(ex, ez, 70)) {
            const l = Math.hypot(x - ex, y - ey, z - ez) || 1;
            fx.chips(ex, ey, ez, (x - ex) / l, (y - ey) / l, (z - ez) / l, k === 3 ? 'earth' : this.matAt(ex, ey, ez), W.pellets > 1 ? 0.3 : 0.6);
          }
        }
        if (by === me) {
          const k = W.kick * (me.aim ? 0.65 : 1);
          this.recoil[0] += k * 0.011;
          this.recoil[1] += (Math.random() - 0.5) * k * 0.009;
          this.shake = Math.min(1, this.shake + k * 0.06);
        }
        break;
      }
      case 'vital': {
        const v = m.byId.get(a.id);
        if (!v || a.d <= 0) break;
        if (a.by === me.id && v !== me) {
          this.hud.hit(a.head);
          S.play(a.head ? 'head' : 'hit');
          if (a.broke) S.play('broke');
          this.hud.number(v.id, v.b.x, v.b.y + 1.9, v.b.z, a.d, a.head, a.sh > 0 || a.broke);
        }
        if (near(v.b.x, v.b.z, 60)) fx.burst(5, () => ({ x: v.b.x + (Math.random() - 0.5) * 0.4, y: v.b.y + 1 + Math.random() * 0.5, z: v.b.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.35, s0: 0.08, s1: 0.02, kind: 1, r: a.sh > 0 || a.broke ? 0.6 : 3.4, g: a.sh > 0 || a.broke ? 3.4 : 1.2, b: a.sh > 0 || a.broke ? 3 : 0.5, grav: 8 }));
        if (v === me) {
          this.hurtK = Math.min(1, this.hurtK + a.d / 45);
          S.play('hurt');
          if (a.broke) S.play('broke');
          this.shake = Math.min(1, this.shake + a.d / 120);
          const by = m.byId.get(a.by);
          if (by && by !== me) this.hud.struck(Math.atan2(by.b.x - me.b.x, by.b.z - me.b.z));
        }
        break;
      }
      case 'elim': {
        const v = m.byId.get(a.id)!, by = m.byId.get(a.by), av = this.av.get(a.id);
        this.hud.feed(by && by !== v ? by.name : '', v.name, by && by !== v ? (WEAPONS[a.w] ? 'sent home' : HOW[a.w] ?? 'sent home') : HOW[a.w] ?? 'went home', by === me || v === me);
        S.play('away', [v.b.x, v.b.y, v.b.z]);
        const c = this.cast.meta(v.skin).kite;
        fx.away(v.b.x, v.b.y, v.b.z, c);
        if (av) this.av.delete(a.id), this.gone.push({ av, t: 0, c });
        if (by === me && v !== me) {
          this.hud.took(v.name, me.kills);
          S.play('elim');
        }
        if (v === me) {
          this.deadT = 0.001;
          this.watch = a.by;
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
      case 'mats': if (a.id === me.id) this.gainT = { m: a.m, n: (this.gainT && this.gainT.m === a.m && this.gainT.t > 0.4 ? this.gainT.n : 0) + a.n, t: 1 }; break;
      case 'chest': { const c = m.chests.find((q) => q.id === a.id); if (c) S.play('chest', [c.x, c.y, c.z]), fx.burst(14, () => ({ x: c.x, y: c.y + 0.5, z: c.z, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.7, s0: 0.07, s1: 0.01, kind: 1, r: 5, g: 3.2, b: 1, grav: 6 })); break; }
      case 'take': if (a.by === me.id) S.play('take'); break;
      case 'boom': fx.boom(a.x, a.y, a.z, a.r); S.play('boom', [a.x, a.y, a.z]); this.shake = Math.min(1, this.shake + clamp(1 - Math.hypot(a.x - me.b.x, a.z - me.b.z) / 26) * 0.9); break;
      case 'vent': S.play('vent', [a.x, a.y, a.z]); break;
      case 'heal': if (a.id === me.id) S.play('healed'); else S.play('use', this.placeOf(a.id)); { const v = m.byId.get(a.id); if (v) fx.burst(10, () => ({ x: v.b.x + (Math.random() - 0.5) * 0.8, y: v.b.y + Math.random() * 1.4, z: v.b.z + (Math.random() - 0.5) * 0.8, vy: 1.4, life: 0.8, s0: 0.07, s1: 0.02, kind: 1, r: ITEMS[a.item].sh ? 0.4 : 1.6, g: 3, b: ITEMS[a.item].sh ? 2.8 : 0.6 })); } break;
      case 'crate': this.hud.say('Supplies on the wind', 'Follow the gold marker on your chart'); S.play('bell'); break;
    }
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
      if (y > s.y0 - 0.2 && y < s.y1 + 0.2 && x > s.x0 - 0.2 && x < s.x1 + 0.2 && z > s.z0 - 0.2 && z < s.z1 + 0.2) mt = (s.ref as Piece).mat ?? 'stone';
    });
    return mt;
  }
  private crumble(p: Piece, fell: boolean) {
    const x = p.i * G - HALF + (p.kind === 'wall' && p.rot ? 0 : 2), y = p.j * H, z = p.k * G - HALF + (p.kind === 'wall' && !p.rot ? 0 : 2);
    if ((x - this.cam.position.x) ** 2 + (z - this.cam.position.z) ** 2 > 130 ** 2) return;
    this.fx.collapse(x, y, z, p.mat);
    this.snd.play('crash', [x, y, z], fell ? 0.6 : 1);
  }
  /** a tree goes over; smaller things just come apart */
  private topple(p: Prop) {
    this.snd.play('crash', [p.x, p.y, p.z], p.tree ? 1 : 0.6);
    const d = Math.hypot(p.x - this.cam.position.x, p.z - this.cam.position.z);
    if (d > 130) return;
    if (!p.tree || p.t === 'bush') return this.fx.collapse(p.x, p.y, p.z, p.t === 'bush' ? 'wood' : p.mat ?? 'wood');
    const g = new THREE.Group();
    for (const s of p.pool.meshes[Math.min(1, p.pool.meshes.length - 1)]) {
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
    const p: [number, number, number] | null = a === this.me ? null : [a.b.x, a.b.y, a.b.z];
    if (k === 'land') {
      this.snd.play('land', p, v);
      if (v > 0.3) this.fx.burst(7, () => ({ x: a.b.x, y: a.b.y + 0.08, z: a.b.z, vx: (Math.random() - 0.5) * 4, vy: 0.5, vz: (Math.random() - 0.5) * 4, life: 0.5, s0: 0.12, s1: 0.5, r: 0.8, g: 0.72, b: 0.6, a: 0.4, drag: 3 }));
      if (a === this.me) this.shake = Math.min(1, this.shake + v * 0.2);
    } else if (['jump', 'slide', 'kite', 'cut', 'reload', 'loaded', 'empty', 'whoosh', 'use'].includes(k)) this.snd.play(k, p);
    else if (k === 'leap') this.snd.play('whoosh', p);
    else if (k === 'chop') {
      const h = this.w.solids.ray(a.b.x, a.eye, a.b.z, Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch), 3);
      if (h) this.fx.chips(h.x, h.y, h.z, h.nx, h.ny, h.nz, this.matAt(h.x, h.y, h.z));
      if (a === this.me) this.shake = Math.min(1, this.shake + 0.12);
    }
  }

  // ------------------------------------------------------------------------------- hands on the keys
  private controls() {
    const c = this.r.domElement;
    const typing = (e: Event) => e.target instanceof HTMLInputElement;
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (this.state !== 'menu' && !e.metaKey) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this.hits.add(e.code);
      this.snd.start();
      if (e.code === 'Escape' && this.state === 'play' && !document.pointerLockElement) this.pause(!this.paused);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => (this.keys.clear(), (this.mouse.l = this.mouse.r = false)));
    c.addEventListener('mousedown', (e) => {
      this.snd.start();
      if (this.state === 'play' && !document.pointerLockElement && !this.paused) this.lock();
      if (e.button === 0) (this.mouse.l = true), this.hits.add('Click');
      if (e.button === 2) (this.mouse.r = true), this.hits.add('Alt');
    });
    addEventListener('mouseup', (e) => (e.button === 0 ? (this.mouse.l = false) : e.button === 2 && (this.mouse.r = false)));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => this.state === 'play' && this.hits.add(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'), { passive: true });
    document.addEventListener('mousemove', (e) => {
      if (!document.pointerLockElement || this.state === 'menu') return;
      const W = this.me && WEAPONS[this.me.held], k = 0.0021 * prefs.sens * (this.me?.aim && W ? 0.62 / Math.sqrt(W.zoom) + 0.18 : 1);
      this.yaw -= clamp(e.movementX, -220, 220) * k;
      this.pitch = clamp(this.pitch - clamp(e.movementY, -220, 220) * k * (prefs.invert ? -1 : 1), -1.42, 1.42);
    });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.state === 'play' && this.me?.alive && !this.paused) this.pause(true);
    });
    addEventListener('pointerdown', () => this.snd.start(), { once: true });
  }
  pause(on: boolean) {
    this.paused = on;
    this.keys.clear();
    this.mouse.l = this.mouse.r = false;
    this.menu.pause(on);
    if (on) document.exitPointerLock?.();
    else this.lock();
  }
  private down(k: string) {
    return this.keys.has(k) || this.virtual.has(k);
  }
  press(k: string) {
    this.hits.add(k);
  }
  look(yaw: number, pitch: number) {
    this.yaw = yaw;
    this.pitch = pitch;
  }

  private readInput(): Input {
    const i = emptyInput();
    if (this.paused) return Object.assign(i, { yaw: this.yaw, pitch: this.pitch });
    i.mx = (this.down('KeyD') || this.down('ArrowRight') ? 1 : 0) - (this.down('KeyA') || this.down('ArrowLeft') ? 1 : 0);
    i.mz = (this.down('KeyW') || this.down('ArrowUp') ? 1 : 0) - (this.down('KeyS') || this.down('ArrowDown') ? 1 : 0);
    i.yaw = this.yaw;
    i.pitch = this.pitch;
    i.jump = this.down('Space');
    i.sprint = this.down('ShiftLeft') || this.down('ShiftRight');
    i.crouch = this.down('KeyC') || this.down('ControlLeft');
    i.fire = this.mouse.l || this.virtual.has('Fire');
    i.aim = this.mouse.r || this.virtual.has('Aim');
    i.reload = this.hits.has('KeyR');
    // a game pad, if there's one
    const p = navigator.getGamepads?.()[0];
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
      edge(2, 'KeyE');
      edge(2, 'KeyR');
      edge(1, 'KeyQ');
      edge(5, 'WheelDown');
      edge(4, 'WheelUp');
      edge(8, 'KeyM');
      edge(12, 'KeyB');
      edge(3, 'Digit1');
      i.reload ||= this.hits.has('KeyR');
    }
    return i;
  }
  private pad = new Set<number>();

  /** one frame of being this person */
  private playFrame(dt: number) {
    const m = this.m!, a = this.me!, i = this.readInput(), hit = (k: string) => !this.paused && this.hits.has(k);
    if (hit('KeyM') || hit('Tab')) this.big = !this.big;
    if (a.alive && !m.over) {
      for (let n = 1; n <= 6; n++)
        if (hit('Digit' + n)) {
          if (this.emoting && n <= 4) {
            a.emote = EMOTE[n - 1];
            this.emoting = false;
          } else m.select(a, n - 1);
        }
      if (hit('KeyB')) this.emoting = !this.emoting;
      const w = (hit('WheelDown') ? 1 : 0) - (hit('WheelUp') ? 1 : 0);
      if (w && !a.build) {
        let n = a.cur;
        for (let k = 0; k < 6; k++) if (((n = (n + w + 6) % 6), n === 0 || a.slots[n - 1])) break;
        m.select(a, n);
      }
      if (hit('KeyG') && a.cur) m.put(a, a.cur - 1), (a.cur = 0);
      // building
      const kinds: [string, PieceKind][] = [['KeyQ', 'wall'], ['KeyX', 'floor'], ['KeyZ', 'ramp'], ['KeyV', 'cone']];
      for (const [k, v] of kinds)
        if (hit(k) && !a.air) {
          if (a.build && this.kind === v) a.build = false;
          else (a.build = true), (this.kind = v), (a.emote = ''), (a.use = a.reload = 0);
          this.snd.play('ui');
        }
      if (a.build && w) {
        const o: PieceKind[] = ['wall', 'floor', 'ramp', 'cone'];
        this.kind = o[(o.indexOf(this.kind) + w + 4) % 4];
      }
      if (a.build && hit('Alt')) this.mat = this.mat === 'wood' ? 'stone' : this.mat === 'stone' ? 'metal' : 'wood';
      if (a.build && hit('KeyT')) this.turn = (this.turn + 1) % 4;
      if (hit('KeyF')) this.edit(a);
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
      this.placing(a, i, dt);
      this.reachFor(a, hit('KeyE'));
    } else {
      this.ghost.visible = false;
      if (!a.alive) {
        this.deadT += dt;
        const w = m.byId.get(this.watch);
        if (!w?.alive && this.deadT > 1.8) this.watch = m.actors.find((q) => q.alive)?.id ?? -1;
        if (hit('Click')) {
          const l = m.actors.filter((q) => q.alive), k = l.findIndex((q) => q.id === this.watch);
          if (l.length) this.watch = l[(k + 1) % l.length].id;
        }
        this.hud.spectating(this.deadT > 1.8 ? m.byId.get(this.watch)?.name ?? '' : '');
      }
    }
    this.hud.emotes(this.emoting && a.alive);
  }
  private placing(a: Actor, i: Input, dt: number) {
    this.placeT -= dt;
    this.hud.buildBar(a.build, this.kind);
    if (!a.build || a.air || a.swim) return void (this.ghost.visible = false);
    const g = Match.ghost(a, this.kind, this.pitch, this.turn), key = this.kind + (this.kind === 'cone' ? '' : '');
    if (this.ghost.userData.k !== key) {
      this.ghost.geometry.dispose();
      this.ghost.geometry = pieceGeo(this.kind, 'bwood', 'solid', 1).build();
      this.ghost.userData.k = key;
    }
    World.pieceMatrix(this.kind, g.i, g.j, g.l, g.r, this.ghost.matrix);
    this.ghost.matrixAutoUpdate = false;
    this.ghost.matrixWorldNeedsUpdate = true;
    const B = this.w.built, taken = !!B.get(this.kind, g.i, g.j, g.l, g.r), ok = !taken && B.supported(this.kind, g.i, g.j, g.l, g.r) && a.mats[this.mat] >= 10;
    this.ghost.visible = !taken;
    this.ghostM.color.set(ok ? 0x58c8ff : 0xff5a44);
    this.ghostM.opacity = 0.3 + Math.sin(this.t * 6) * 0.05;
    if (i.fire && ok && this.placeT <= 0) {
      if (this.m!.raise(a, this.kind, g.i, g.j, g.l, g.r, this.mat)) (this.placeT = 0.09), (this.shake = Math.min(1, this.shake + 0.05));
    } else if (i.fire && this.hits.has('Click') && !ok) {
      this.snd.play('no');
      if (a.mats[this.mat] < 10) {
        const o = (['wood', 'stone', 'metal'] as Mat[]).find((q) => a.mats[q] >= 10);
        if (o) this.mat = o;
      }
    }
  }
  /** F: turn your own wall into a window, a doorway, a half wall and back */
  private edit(a: Actor) {
    const d = [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)], h = this.w.solids.ray(a.b.x, a.eye, a.b.z, d[0], d[1], d[2], 4.5), p = h?.solid?.ref as Piece | undefined;
    if (!p || !('key' in p) || p.static || p.kind !== 'wall' || p.owner !== a.id) return void this.snd.play('no');
    const o = ['solid', 'door', 'window', 'half'];
    this.m!.act({ t: 'edit', id: p.id, v: o[(o.indexOf(p.v) + 1) % 4] });
    this.snd.play('place', null, 0.7);
  }
  private reachFor(a: Actor, go: boolean) {
    const m = this.m!, b = a.b, d = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    let best = 1e9, dr: Drop | null = null, ch: Chest | null = null;
    if (!a.air) {
      for (const q of m.drops.values()) {
        const x = q.x - b.x, z = q.z - b.z, l = Math.hypot(x, z);
        if (l > 2.4 || Math.abs(q.y - b.y) > 1.8) continue;
        // ammunition and timber jump into your pockets; the rest you choose
        if ((q.kind === 'a' || q.kind === 'm') && l < 1.7 && q.rest) {
          if (m.fits(a, q) && !this.asked.has(q.id)) this.asked.add(q.id), m.act({ t: 'take', id: q.id, by: a.id });
          continue;
        }
        if (q.kind === 'a' || q.kind === 'm') continue;
        const s = l - ((x * d.x + z * d.z) / (l || 1)) * 1.1;
        if (s < best) (best = s), (dr = q);
      }
      for (const q of m.chests) {
        if (q.open || q.fall > 0) continue;
        const x = q.x - b.x, z = q.z - b.z, l = Math.hypot(x, z);
        if (l > 2.5 || Math.abs(q.y - b.y) > 1.8) continue;
        const s = l - ((x * d.x + z * d.z) / (l || 1)) * 1.1 - 0.4;
        if (s < best) (best = s), (ch = q), (dr = null);
      }
    }
    if (ch) {
      this.hud.hint('E', ch.big ? 'Open the supply crate' : 'Open the sea chest');
      if (go) m.act({ t: 'chest', id: ch.id, by: a.id });
    } else if (dr) {
      const W = WEAPONS[dr.item], full = !m.fits(a, dr), n = W ? W.name : ITEMS[dr.item].name;
      this.hud.hint('E', `${full ? 'Swap for' : 'Take'} <span style="color:${TIERS[dr.tier].css}">${W ? TIERS[dr.tier].name + ' ' : ''}${n}</span>${dr.n > 1 ? ' ×' + dr.n : ''}`);
      if (go && !this.asked.has(dr.id)) {
        this.asked.add(dr.id);
        m.act({ t: 'take', id: dr.id, by: a.id });
      }
    } else if (a.air === 3) this.hud.hint('Space', 'Leap');
    else if (a.air === 1) this.hud.hint('Space', 'Open your kite early');
    else if (this.gainT && this.gainT.t > 0) this.hud.hint('', `+${this.gainT.n} ${this.gainT.m === 'wood' ? 'timber' : this.gainT.m === 'stone' ? 'chalk' : 'copper'}`);
    else this.hud.hint('', '');
    if (this.asked.size > 300) this.asked.clear();
    const W = WEAPONS[a.held], I = a.slot && ITEMS[a.slot.id];
    if (a.reload > 0 && W) this.hud.prog('Reloading', 1 - a.reload);
    else if (a.use > 0 && I && !I.thrown) this.hud.prog(I.hp ? 'Mending' : 'Drinking', a.use);
    else this.hud.prog('', 0);
  }
  private asked = new Set<number>();

  // ------------------------------------------------------------------------------- the camera
  private camera(dt: number) {
    const m = this.m!, me = this.me!, dead = !me.alive && this.deadT > 1.8, who = dead ? m.byId.get(this.watch) ?? me : me, b = who.b;
    if (dead && who !== me) {
      this.yaw += angDiff(who.yaw, this.yaw) * (1 - Math.exp(-4 * dt));
      this.pitch = damp(this.pitch, clamp(who.pitch, -0.5, 0.3) - 0.12, 3, dt);
    }
    // recoil pushes the view, and most of it comes back
    const rc = this.recoil, k = 1 - Math.exp(-22 * dt);
    this.pitch = clamp(this.pitch + rc[0] * k, -1.42, 1.42);
    this.yaw += rc[1] * k;
    rc[0] *= 1 - k;
    rc[1] *= 1 - k;
    const W = WEAPONS[who.held], aim = who.aim && !!W && who === me && !who.build, scoped = aim && W?.kind === 'sniper' && this.cz > 0.75;
    this.cz = damp(this.cz, aim ? 1 : 0, 15, dt);
    const sp = Math.hypot(b.vx, b.vz), air = who.air, want = 66 / (aim ? W.zoom : 1) + (air === 1 ? 12 : 0) + (sp > 7.4 && !air ? 5 : 0);
    this.fov = damp(this.fov, want, aim ? 18 : 7, dt);
    this.cam.fov = this.fov;
    const low = who.slide > 0 ? 0.85 : who.crouch ? 1.2 : 1.58, pv = new V(b.x, b.y + low + (air === 3 ? 3 : 0), b.z);
    this.pivot.x = pv.x;
    this.pivot.z = pv.z;
    this.pivot.y = Math.abs(pv.y - this.pivot.y) > 3 ? pv.y : damp(this.pivot.y, pv.y, air ? 60 : 16, dt);
    const f = new V(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)), r = new V(-Math.cos(this.yaw), 0, Math.sin(this.yaw)), up = new V().crossVectors(r, f);
    const back = air === 3 ? 30 : air === 1 ? 6 : air === 2 ? 6.8 : who.build ? 4.1 : lerp(3.15, W?.kind === 'sniper' ? 0.1 : 1.65, this.cz), side = air ? 0.3 : lerp(0.78, W?.kind === 'sniper' ? 0.12 : 0.66, this.cz), rise = air ? 0.9 : lerp(0.3, 0.1, this.cz);
    const p = this.pivot.clone(), reach = (d: THREE.Vector3, l: number) => {
      if (l < 0.01 || air === 3) return void p.addScaledVector(d, l);
      const h = this.w.solids.ray(p.x, p.y, p.z, d.x, d.y, d.z, l + 0.24);
      p.addScaledVector(d, h ? Math.max(0, h.t - 0.24) : l);
    };
    reach(r, side);
    reach(up, rise);
    reach(f.clone().negate(), back);
    this.camP.copy(p);
    this.shake = damp(this.shake, 0, 7, dt);
    const s = this.shake * this.shake, n = (o: number) => Math.sin(this.t * 43 + o * 17) * 0.6 + Math.sin(this.t * 71 + o * 5) * 0.4;
    this.cam.position.copy(p).addScaledVector(r, n(1) * s * 0.07).addScaledVector(up, n(2) * s * 0.07);
    this.cam.rotation.order = 'YXZ';
    this.cam.rotation.set(this.pitch + n(3) * s * 0.018, this.yaw + Math.PI, n(4) * s * 0.02);
    if (this.eye) {
      // (tests) look at them from somewhere else: turn, distance, height
      const [an, ds, h] = this.eye;
      this.cam.position.set(b.x + Math.sin(this.yaw + an) * ds, b.y + h, b.z + Math.cos(this.yaw + an) * ds);
      this.cam.lookAt(b.x, b.y + 1.05, b.z);
      this.cam.fov = 42;
    }
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    this.hud.scope(!!scoped && me.alive);
    const av = this.av.get(me.id);
    if (av) av.root.visible = !scoped && p.distanceTo(new V(b.x, p.y, b.z)) > 0.28;
    // the crosshair opens with the spread, and reddens on somebody
    const spr = m.spreadOf(me), pxr = ((spr * Math.PI) / 180 / ((this.fov * Math.PI) / 360)) * innerHeight * 0.5;
    const d = f, o = p.clone().addScaledVector(d, Math.max(0, new V(b.x, me.eye, b.z).sub(p).dot(d)));
    let foe = false;
    if (me.alive && W) {
      const h = this.w.solids.ray(o.x, o.y, o.z, d.x, d.y, d.z, 180), q = m.trace(o.x, o.y, o.z, d.x, d.y, d.z, h ? h.t : 180, me.id);
      foe = !!q;
    }
    this.hud.cross(W ? pxr : 3, foe, me.alive && !me.air && !scoped && !this.big && me.use <= 0, !W);
  }

  // ------------------------------------------------------------------------------- everybody, drawn
  private people(dt: number) {
    const m = this.m!, c = this.cam.position, lim = this.lean ? 9 : 22, list: { a: Actor; d: number }[] = [];
    const ff = new V();
    this.cam.getWorldDirection(ff);
    const zoom = 66 / this.fov;
    for (const a of m.actors) {
      if (!a.alive || a.air === 3) continue;
      const dx = a.b.x - c.x, dy = a.b.y - c.y, dz = a.b.z - c.z, d = Math.hypot(dx, dy, dz), ahead = dx * ff.x + dy * ff.y + dz * ff.z;
      if (a !== this.me && (d > (a.air ? 420 : 210) * Math.max(1, zoom * 0.7) || (ahead < -3 && d > 9))) continue;
      list.push({ a, d: a === this.me ? -1 : d / zoom });
    }
    list.sort((x, y) => x.d - y.d);
    const show = new Set(list.slice(0, lim).map((l) => l.a.id));
    for (const [id, av] of this.av) if (!show.has(id)) {
      const a = m.byId.get(id);
      if (a?.alive && a.air !== 3 && list.length <= lim) {
        // just out of view: keep the body for when they come back, unmoving
        av.root.visible = false;
        if (this.av.size < lim + 8) continue;
      }
      av.dispose();
      this.av.delete(id);
    }
    for (const { a, d } of list.slice(0, lim)) {
      let av = this.av.get(a.id);
      if (!av) {
        av = new Avatar(this.cast, a.skin, this.w.paint);
        const me = a === this.me;
        av.footfall = () => {
          if (a.crouch || a.swim) return;
          const on = a.b.on ? ((a.b.on.ref as Piece)?.mat === 'wood' ? 'stepw' : 'steps') : this.w.isl.splatAt(a.b.x, a.b.z, 3) > 0.5 ? 'steps' : 'step';
          this.snd.play(on, me ? null : [a.b.x, a.b.y, a.b.z], me ? 0.5 : 1.5);
          if (Math.hypot(a.b.vx, a.b.vz) > 7 && !a.b.on) this.fx.burst(2, () => ({ x: a.b.x, y: a.b.y + 0.06, z: a.b.z, vx: (Math.random() - 0.5) * 1.2, vy: 0.6, vz: (Math.random() - 0.5) * 1.2, life: 0.4, s0: 0.07, s1: 0.28, r: 0.72, g: 0.6, b: 0.42, a: 0.32 }));
        };
        this.w.scene.add(av.root);
        this.av.set(a.id, av);
      }
      av.root.visible = true;
      av.setLod(d < 11 ? 0 : d < 34 ? 1 : 2);
      const b = a.b, held = a.held, pose: Pose = { x: b.x, y: b.y, z: b.z, vx: b.vx, vz: b.vz, vy: b.vy, yaw: a.yaw, pitch: a.pitch, ground: b.ground && !a.mantle, crouch: a.crouch, slide: a.slide > 0, air: a.air, aim: a.aim, held, tier: a.slot?.tier ?? 0, reload: a.reload > 0 ? 1 - a.reload : 0, swing: a.swing, use: a.use, build: a.build, swim: a.swim, emote: a.emote };
      // a step's jolt is smoothed on the body, not on the collision
      av.root.userData.y = av.root.userData.y === undefined || Math.abs(av.root.userData.y - b.y) > 1.2 || !b.ground ? b.y : damp(av.root.userData.y, b.y, 18, dt);
      pose.y = av.root.userData.y;
      av.update(dt, pose, d < 45);
      if (a.emote && Math.hypot(b.vx, b.vz) > 0.5) a.emote = '';
    }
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
  private things(dt: number) {
    const m = this.m!, c = this.cam.position, fx = this.fx, t = this.t, R = this.lean ? 26 : 46;
    const use = new Map<string, number>();
    for (const d of m.drops.values()) {
      const dx = d.x - c.x, dz = d.z - c.z, q = dx * dx + dz * dz;
      if (q > R * R) continue;
      const key = d.kind === 'w' ? d.item + d.tier : d.kind === 'i' ? d.item + ITEMS[d.item].tier : d.item, n = use.get(key) ?? 0;
      let L = this.lootM.get(key);
      if (!L) this.lootM.set(key, (L = []));
      if (!L[n]) {
        L[n] = new THREE.Mesh(d.kind === 'w' ? heldGeo(d.item, d.tier) : d.kind === 'i' ? heldGeo(d.item, ITEMS[d.item].tier) : stuffGeo(d.item), this.w.paint);
        L[n].castShadow = true;
        this.w.scene.add(L[n]);
      }
      use.set(key, n + 1);
      const o = L[n], pop = clamp((m.t - d.born) / 0.5), small = d.kind === 'a' || d.kind === 'm';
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
    for (const ch of m.chests) {
      const d = Math.hypot(ch.x - c.x, ch.z - c.z), far = ch.big ? 420 : R * 1.6;
      let o = this.chestM.find((q) => q.c === ch);
      if (d > far) {
        if (o) o.o.removeFromParent(), this.chestM.splice(this.chestM.indexOf(o), 1);
        continue;
      }
      if (!o) {
        const g = new THREE.Group(), lid = new THREE.Group();
        if (ch.big) {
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
        if (ch.big) {
          o.kite = new THREE.Mesh((this.sup ??= kiteGeo(0xf2b63a, 0xf4ead2)), this.w.paint);
          o.kite.scale.setScalar(2);
          g.add(o.kite);
        }
        this.chestM.push(o);
      }
      if (ch.open) o.t = Math.min(1, o.t + dt * 3.2);
      o.lid.rotation.x = -1.9 * sstep(0, 1, o.t);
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
    // what's flying
    m.shells.forEach((s, n) => {
      let o = this.shellM[n];
      if (!o) (this.shellM[n] = o = new THREE.Mesh(heldGeo('jar'), this.w.paint)), this.w.scene.add(o);
      const k = s.kind === 'updraft' ? 'updraft' : 'jar';
      o.geometry = heldGeo(k, ITEMS[k].tier);
      o.visible = s.kind !== 'long';
      o.position.set(s.x, s.y, s.z);
      o.rotation.set(s.t * 9, 0, s.t * 7);
      o.scale.setScalar(1.3);
      if (s.kind === 'long') {
        const v = Math.hypot(s.vx, s.vy, s.vz), L = Math.min(14, s.t * v);
        fx.now({ x: s.x - (s.vx / v) * L * 0.5, y: s.y - (s.vy / v) * L * 0.5, z: s.z - (s.vz / v) * L * 0.5, lx: (s.vx / v) * L, ly: (s.vy / v) * L, lz: (s.vz / v) * L, s0: 0.06, kind: 3, r: 5, g: 4, b: 2.4 });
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
      this.boat.position.set(fa.x, fa.y - 7 + Math.sin(t * 0.8) * 0.5, fa.z);
      this.boat.rotation.set(Math.sin(t * 0.7) * 0.02, Math.atan2(F.x1 - F.x0, F.z1 - F.z0), Math.sin(t * 0.5) * 0.03);
    }
    return hum;
  }
  private crate: THREE.BufferGeometry | null = null;
  private sup: THREE.BufferGeometry | null = null;

  // ------------------------------------------------------------------------------- frame
  frame(dt: number) {
    this.t += dt;
    this.clock += dt;
    if (this.state === 'menu') this.menuFrame(dt);
    else this.matchFrame(dt);
    this.fx.update(dt);
    this.snd.tick();
    this.hits.clear();
    if (!this.noDraw) {
      this.r.info.reset();
      this.post.set(this.hurtK, this.stormK, this.me && this.state !== 'menu' ? (this.me.alive ? clamp(1 - this.me.hp / 30) * 0.5 : 0) : 0);
      this.post.render(dt);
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
    this.fx.zone(z.x, z.z, z.r, z.phase >= 0 && z.r < 585);
    if (this.stormK > 0.3 && Math.random() < dt * 70 * this.fx.scale) {
      const c = this.cam.position;
      for (let q = 0; q < 2; q++) this.fx.add({ x: c.x + (Math.random() - 0.5) * 16, y: c.y + 6 + Math.random() * 3, z: c.z + (Math.random() - 0.5) * 16, vx: 5, vy: -26, vz: 3, lx: 0.12, ly: -0.65, lz: 0.08, life: 0.45, s0: 0.012, s1: 0.012, kind: 3, r: 0.8, g: 0.85, b: 1.2, a: 0.6, drag: 0 });
    }
    this.hurtK = damp(this.hurtK, 0, 1.6, dt);
    if (this.gainT) this.gainT.t -= dt * 0.7;
    this.w.update(dt, this.t, this.cam, new V(watched.b.x, watched.b.y, watched.b.z));
    const p = new V(), W = innerWidth, Hh = innerHeight;
    this.hud.frame(dt, (x, y, q) => {
      p.set(x, y, q).project(this.cam);
      return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * Hh, p.z];
    }, this.yaw);
    this.hud.vitals(watched, m);
    this.hud.pockets(watched, this.mat);
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = this.big ? 0.05 : 0.066;
      this.hud.charts(m, { x: watched.b.x, z: watched.b.z, yaw: this.yaw }, !!watched.air, this.big, m.actors.filter((a) => !a.bot && a !== me));
    }
    const b = watched.b;
    this.snd.listen(this.cam.position.x, this.cam.position.y, this.cam.position.z, this.yaw);
    this.snd.ambience(watched.air ? Math.hypot(b.vx, b.vy, b.vz) : Math.hypot(b.vx, b.vz) * 0.4, clamp(b.y / 60), clamp((out + 40) / 50), hum);
    // how it ended
    if (this.state === 'play' && (m.over || (!me.alive && this.deadT > 2.4))) {
      this.endT += dt;
      if (m.over && me.alive && this.endT > 0.05 && !me.emote && this.endT < 1) {
        me.emote = 'cheer3';
        this.snd.music('win');
        this.fx.burst(120, () => ({ x: me.b.x + (Math.random() - 0.5) * 6, y: me.b.y + 4 + Math.random() * 4, z: me.b.z + (Math.random() - 0.5) * 6, vy: -0.6, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, life: 4, s0: 0.08, s1: 0.08, kind: 7, r: Math.random() * 1.2, g: Math.random() * 0.9, b: Math.random(), grav: 0.9, drag: 1.3, vr: 6 }));
      }
      if (this.endT > (m.over && me.alive ? 1.6 : 0)) {
        this.state = 'end';
        document.exitPointerLock?.();
        me.place = me.alive ? 1 : me.place;
        this.menu.end(me, m.actors.length, me.alive, !!this.net);
      }
    }
    if (this.state === 'end' && me.alive) this.yaw += dt * 0.25;
    if (m.over && !this.toldOver) (this.toldOver = true), this.net?.over();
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
