import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Game } from './game';
import type { Human } from '../entities/human';
import type { Vehicle } from '../entities/vehicle';
import type { AiDriver } from './traffic';
import type { Audio } from '../audio/audio';
import { rayCapsule, rayCar } from './rays';

/**
 * The arsenal: ten weapons on the number keys (and the mouse wheel), each held in Nico's hands (the
 * scanned guns Last Frame uses, and modelled ones for the rest), the arms brought onto it by IK.
 * Hitscan guns, rockets and grenades that blow up whatever is near them, and the Skyward ray: whoever
 * it hits turns into a little aeroplane or a firework rocket, takes off, and goes off in the sky.
 */

export type WeaponId = 'fists' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'minigun' | 'rpg' | 'grenade' | 'skyward';
type Model = 'pistol' | 'smg' | 'carbine' | 'shotgun' | 'rifle' | 'minigun' | 'rpg' | 'grenade' | 'skyward';
type Sound = Parameters<Audio['gun']>[0];

interface Spec {
  name: string;
  key: string;
  model: Model | null;
  /** seconds between shots, held down for more */
  cycle: number;
  auto: boolean;
  dmg: number;
  pellets: number;
  /** spread (rad) aimed; from the hip it doubles, on the move it grows */
  spread: number;
  mag: number;
  reload: number;
  /** spare rounds (beyond a full magazine) at the start, and the most you can carry */
  start: number;
  max: number;
  range: number;
  /** muzzle climb (rad) and camera shake per shot */
  kick: number;
  shake: number;
  sound: Sound;
  fire: 'melee' | 'hit' | 'rocket' | 'throw' | 'ray';
  /** held at the shoulder (two hands); pistols are held out in front */
  hold: 'pistol' | 'long' | 'hip' | 'shoulder' | 'hand';
  zoom?: number;
  /** walking speed while it is out */
  slow?: number;
  /** damage to cars, per hit, as a share of dmg */
  car: number;
  /** the chance a round through a cruiser's glass hits the officer driving */
  crew: number;
  /** can be fired out of a car window */
  driveBy?: boolean;
}

export const WEAPONS: Record<WeaponId, Spec> = {
  fists: { name: 'Fists', key: '1', model: null, cycle: 0.45, auto: false, dmg: 0, pellets: 0, spread: 0, mag: 0, reload: 0, start: 0, max: 0, range: 1.6, kick: 0, shake: 0, sound: 'click', fire: 'melee', hold: 'hand', car: 0, crew: 0 },
  pistol: { name: 'Pistol', key: '2', model: 'pistol', cycle: 0.2, auto: false, dmg: 55, pellets: 1, spread: 0.01, mag: 15, reload: 1.1, start: 120, max: 300, range: 120, kick: 0.025, shake: 0.1, sound: 'pistol', fire: 'hit', hold: 'pistol', car: 1.2, crew: 0.3, driveBy: true },
  smg: { name: 'Viper SMG', key: '3', model: 'smg', cycle: 0.068, auto: true, dmg: 26, pellets: 1, spread: 0.028, mag: 32, reload: 1.6, start: 320, max: 640, range: 90, kick: 0.012, shake: 0.05, sound: 'smg', fire: 'hit', hold: 'long', car: 1.0, crew: 0.15, driveBy: true },
  shotgun: { name: 'Pump Shotgun', key: '4', model: 'shotgun', cycle: 0.85, auto: false, dmg: 24, pellets: 9, spread: 0.075, mag: 7, reload: 2.6, start: 56, max: 120, range: 45, kick: 0.09, shake: 0.32, sound: 'shotgun', fire: 'hit', hold: 'long', car: 1.6, crew: 0.12 },
  rifle: { name: 'Carbine Rifle', key: '5', model: 'carbine', cycle: 0.092, auto: true, dmg: 38, pellets: 1, spread: 0.014, mag: 30, reload: 1.9, start: 300, max: 600, range: 180, kick: 0.016, shake: 0.08, sound: 'rifle', fire: 'hit', hold: 'long', car: 1.4, crew: 0.25 },
  sniper: { name: 'Marksman Rifle', key: '6', model: 'rifle', cycle: 1.1, auto: false, dmg: 260, pellets: 1, spread: 0.0015, mag: 5, reload: 2.6, start: 40, max: 80, range: 420, kick: 0.07, shake: 0.25, sound: 'sniper', fire: 'hit', hold: 'long', zoom: 12, car: 3, crew: 1 },
  minigun: { name: 'Buzzsaw Minigun', key: '7', model: 'minigun', cycle: 0.04, auto: true, dmg: 30, pellets: 1, spread: 0.04, mag: 500, reload: 3.5, start: 1500, max: 3000, range: 140, kick: 0.004, shake: 0.07, sound: 'minigun', fire: 'hit', hold: 'hip', slow: 0.6, car: 1.4, crew: 0.12 },
  rpg: { name: 'RPG', key: '8', model: 'rpg', cycle: 0.6, auto: false, dmg: 0, pellets: 0, spread: 0.004, mag: 1, reload: 2.0, start: 20, max: 40, range: 300, kick: 0.06, shake: 0.4, sound: 'launch', fire: 'rocket', hold: 'shoulder', slow: 0.8, car: 0, crew: 0, driveBy: true },
  grenade: { name: 'Grenades', key: '9', model: 'grenade', cycle: 0.9, auto: false, dmg: 0, pellets: 0, spread: 0, mag: 1, reload: 0.5, start: 14, max: 25, range: 60, kick: 0, shake: 0, sound: 'throw', fire: 'throw', hold: 'hand', car: 0, crew: 0 },
  skyward: { name: 'Skyward Ray', key: '0', model: 'skyward', cycle: 0.45, auto: false, dmg: 0, pellets: 0, spread: 0.004, mag: 12, reload: 1.4, start: 96, max: 200, range: 160, kick: 0.03, shake: 0.08, sound: 'zap', fire: 'ray', hold: 'pistol', car: 0, crew: 0, driveBy: true },
};
export const WEAPON_ORDER: WeaponId[] = ['fists', 'pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'minigun', 'rpg', 'grenade', 'skyward'];

/** the model's own frame: +z out of the muzzle, +y up, origin at the grip. Muzzle and support hand there */
const MUZZLE: Record<Model, [number, number, number]> = {
  pistol: [0, 0.058, 0.19], smg: [0, 0.031, 0.5], carbine: [0, 0.043, 0.695], shotgun: [0, 0.036, 0.68], rifle: [0, 0.075, 0.93],
  minigun: [0, 0.02, 0.78], rpg: [0, 0.11, 0.66], grenade: [0, 0, 0], skyward: [0, 0.06, 0.34],
};
const SUPPORT: Record<Model, [number, number, number]> = {
  pistol: [0, -0.02, 0], smg: [0, 0.008, 0.21], carbine: [0, 0.012, 0.29], shotgun: [0, 0.012, 0.34], rifle: [0, 0.02, 0.3],
  minigun: [0, 0.17, 0.2], rpg: [0, 0.03, 0.3], grenade: [0, 0, 0], skyward: [0, -0.02, 0],
};

const UP = new THREE.Vector3(0, 1, 0);

interface Rocket { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; from: 'me' }
interface Nade { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number }
interface Bolt { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; hue: number }
interface Flyer { mesh: THREE.Group; prop: THREE.Object3D | null; kind: 'plane' | 'rocket'; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; t: number; life: number; col: THREE.Color; seed: number }
interface Launch { v: Vehicle; t: number }
interface Box { mesh: THREE.Mesh; x: number; z: number; t: number }

/** what the arsenal needs of the game beyond its public face */
interface G {
  shake: number;
  camYaw: number;
  camPitch: number;
  aiming: boolean;
  punch(): void;
  dropCash(x: number, z: number, n: number): void;
}

export class Arsenal {
  weapon: WeaponId = 'pistol';
  /** rounds in the gun, and spare rounds, per weapon */
  readonly clip = {} as Record<WeaponId, number>;
  readonly ammo = {} as Record<WeaponId, number>;
  reloadT = 0;
  private fireT = 0;
  private triggerHeld = false;
  /** 0..1: the gun comes up when you aim or shoot, and goes back down after */
  private aimK = 0;
  private sinceShot = 9;
  private spin = 0;
  private kickK = 0;
  private hitT = 0;
  private stripT = 0;
  private guns = new Map<Model, THREE.Group>();
  private held: THREE.Group | null = null;
  private template: Map<string, THREE.Object3D> | null = null;
  private rockets: Rocket[] = [];
  private nades: Nade[] = [];
  private bolts: Bolt[] = [];
  private flyers: Flyer[] = [];
  private launches: Launch[] = [];
  private chain: Launch[] = [];
  private boxes: Box[] = [];
  private el: HTMLDivElement;
  private scope: HTMLDivElement;
  private readonly aimDir = new THREE.Vector3(0, 0, 1);
  private readonly muzzleW = new THREE.Vector3();
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();

  constructor(private g: Game) {
    this.refill(true);
    void this.loadGuns();
    // the weapon strip (shown for a moment when you switch) and the scope
    const css = document.createElement('style');
    css.textContent = `
#arsenal { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); display: flex; gap: 6px; pointer-events: none; transition: opacity .35s; z-index: 20; font-family: 'Barlow Condensed', sans-serif; }
#arsenal .w { min-width: 74px; padding: 6px 8px 7px; border-radius: 8px; background: rgba(12,14,20,.55); color: rgba(255,255,255,.7); text-align: center; border: 1px solid rgba(255,255,255,.08); }
#arsenal .w b { display: block; font: 800 12px/1 'Barlow Condensed', sans-serif; color: rgba(255,255,255,.45); margin-bottom: 4px; }
#arsenal .w span { font: 700 14px/1.05 'Barlow Condensed', sans-serif; letter-spacing: .02em; text-transform: uppercase; }
#arsenal .w i { display: block; font: 600 11px/1 'Barlow', sans-serif; font-style: normal; margin-top: 3px; color: rgba(255,255,255,.5); }
#arsenal .w.on { background: rgba(255,209,102,.92); color: #1b1408; border-color: #ffd166; }
#arsenal .w.on b, #arsenal .w.on i { color: rgba(27,20,8,.7); }
#arsenal .w.out { opacity: .35; }
#sw-scope { position: fixed; inset: 0; pointer-events: none; display: none; z-index: 15;
  background: radial-gradient(circle at 50% 50%, transparent 0, transparent 36vh, rgba(0,0,0,.55) 36.4vh, #000 37.5vh); }
#sw-scope::before, #sw-scope::after { content: ''; position: absolute; background: rgba(0,0,0,.85); }
#sw-scope::before { left: 50%; top: 14vh; bottom: 14vh; width: 1.5px; transform: translateX(-50%); }
#sw-scope::after { top: 50%; left: calc(50% - 37vh); right: calc(50% - 37vh); height: 1.5px; transform: translateY(-50%); }
`;
    document.head.appendChild(css);
    this.el = document.createElement('div');
    this.el.id = 'arsenal';
    this.el.style.opacity = '0';
    document.body.appendChild(this.el);
    this.scope = document.createElement('div');
    this.scope.id = 'sw-scope';
    document.body.appendChild(this.scope);
    this.drawStrip();
  }

  get spec() {
    return WEAPONS[this.weapon];
  }

  /** back from hospital or the lockup: a full kit again (fresh = the very start) */
  refill(fresh = false) {
    for (const id of WEAPON_ORDER) {
      const s = WEAPONS[id];
      this.clip[id] = s.mag;
      this.ammo[id] = fresh ? s.start : Math.max(this.ammo[id] ?? 0, s.start);
    }
    this.reloadT = 0;
  }

  give(id: WeaponId, n: number) {
    const s = WEAPONS[id];
    this.ammo[id] = Math.min(s.max, (this.ammo[id] ?? 0) + n);
  }

  select(id: WeaponId) {
    if (id === this.weapon) return;
    this.weapon = id;
    this.reloadT = 0;
    this.fireT = Math.max(this.fireT, 0.25);
    this.spin = 0;
    this.stripT = 2.2;
    this.drawStrip();
    this.g.audio.gun('reload', 0.5);
  }

  private drawStrip() {
    this.el.innerHTML = WEAPON_ORDER.map((id) => {
      const s = WEAPONS[id];
      const n = id === 'fists' ? '' : `${this.clip[id] + this.ammo[id]}`;
      const out = id !== 'fists' && this.clip[id] + this.ammo[id] <= 0;
      return `<div class="w${id === this.weapon ? ' on' : ''}${out ? ' out' : ''}"><b>${s.key}</b><span>${s.name}</span>${n ? `<i>${n}</i>` : ''}</div>`;
    }).join('');
  }

  /** the HUD's weapon line */
  get label() {
    const s = this.spec;
    if (this.weapon === 'fists') return 'Fists';
    if (this.weapon === 'grenade') return `Grenades  ${this.clip.grenade + this.ammo.grenade}`;
    return `${s.name}  ${this.clip[this.weapon]} / ${this.ammo[this.weapon]}${this.reloadT > 0 ? '  · reloading' : ''}`;
  }

  // =============================================================================== models
  private async loadGuns() {
    try {
      const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'lastframe/guns.glb';
      const gl = await new GLTFLoader().loadAsync(base);
      const t = new Map<string, THREE.Object3D>();
      gl.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
          // a carried gun is dull: parkerised steel and polymer, not a showroom gloss
          mat.roughness = Math.min(1, Math.max(0.45, mat.roughness * 1.4));
          mat.envMapIntensity = 0.7;
        }
      });
      for (const c of gl.scene.children) t.set(c.name, c);
      this.template = t;
      this.warm();
    } catch (e) {
      console.warn('Saltwater: guns.glb did not load, using the modelled guns', e);
    }
  }

  /** compile every gun's, projectile's and flyer's shader now, off to the side, so the first time one is drawn
   *  doesn't stall a frame (a new program is ~50-200 ms on the M1) */
  private warm() {
    const g = this.g;
    const grp = new THREE.Group();
    for (const m of ['pistol', 'smg', 'carbine', 'shotgun', 'rifle', 'minigun', 'rpg', 'grenade', 'skyward'] as Model[]) {
      const o = this.model(m);
      if (o) grp.add(o.clone());
    }
    grp.add(rocketMesh(), nadeMesh(), boltMesh(), planeMesh(new THREE.Color(0xff5d8f)).group, skyrocketMesh(new THREE.Color(0x7cc6ff)).group, new THREE.Mesh(BOX_GEO, BOX_MAT));
    grp.add(...g.fishing.warmables());
    grp.position.set(g.d.camera.position.x, -400, g.d.camera.position.z); // (out of sight under the ground while it compiles)
    g.d.scene.add(grp);
    void g.d.pipe.renderer
      .compileAsync(grp, g.d.camera, g.d.scene)
      .catch(() => undefined)
      .finally(() => grp.removeFromParent());
  }

  private model(m: Model): THREE.Group | null {
    let g: THREE.Group | null = this.guns.get(m) ?? null;
    if (g) return g;
    const T = this.template;
    const take = (names: string[]) => {
      const out = new THREE.Group();
      for (const n of names) {
        const o = T?.get(n);
        if (o) out.add(o.clone());
      }
      return out.children.length ? out : null;
    };
    if (m === 'pistol') g = take(['pistol', 'pistol_slide', 'pistol_mag', 'pistol_hammer', 'pistol_trigger']);
    else if (m === 'carbine') g = take(['carbine', 'carbine_lens', 'carbine_mag', 'carbine_bolt']);
    else if (m === 'shotgun') g = take(['shotgun', 'shotgun_pump']);
    else if (m === 'rifle') g = take(['rifle', 'rifle_bolt', 'rifle_scope', 'rifle_trigger']);
    else if (m === 'smg') {
      // a short, stockless carbine: the same receiver, cut down
      g = take(['carbine', 'carbine_mag', 'carbine_bolt']);
      if (g) {
        g.scale.setScalar(0.72);
        const w = new THREE.Group();
        w.add(g);
        g = w;
      }
    } else g = built(m);
    if (!g && (m === 'pistol' || m === 'carbine' || m === 'shotgun' || m === 'rifle')) {
      if (!T) return null; // still loading
      g = built(m);
    }
    if (!g) return null;
    g.traverse((o) => {
      o.frustumCulled = false;
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
    });
    this.guns.set(m, g);
    return g;
  }

  // =============================================================================== per frame
  /** on foot: switching, reloading, firing (call before the player moves) */
  footInput(dt: number, alive: boolean) {
    const i = this.g.input;
    const G = this.g as unknown as G;
    const s = this.spec;
    if (alive) {
      for (const id of WEAPON_ORDER) if (i.hit('Digit' + WEAPONS[id].key)) this.select(id);
      if (i.wheel) {
        const k = WEAPON_ORDER.indexOf(this.weapon);
        this.select(WEAPON_ORDER[(k + (i.wheel > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length]);
      }
      if (i.hit('KeyR') && s.mag > 0 && this.clip[this.weapon] < s.mag && this.ammo[this.weapon] > 0 && this.reloadT <= 0) this.startReload();
    }
    G.aiming = alive && i.mouse(2) && this.weapon !== 'fists';
    this.tickReload(dt);
    this.fireT -= dt;
    this.sinceShot += dt;
    const trigger = alive && i.locked && i.mouse(0);
    if (this.weapon === 'minigun') {
      // the barrels wind up before it fires, and run down after
      this.spin = THREE.MathUtils.clamp(this.spin + (trigger || G.aiming ? dt * 1.8 : -dt * 0.8), 0, 1);
    }
    if (trigger && (s.auto || !this.triggerHeld)) this.pull();
    this.triggerHeld = trigger;
  }

  private startReload() {
    this.reloadT = this.spec.reload;
    this.g.audio.gun('reload', 0.7);
  }

  private tickReload(dt: number) {
    if (this.reloadT <= 0) return;
    this.reloadT -= dt;
    if (this.reloadT <= 0) {
      const s = this.spec;
      const n = Math.min(s.mag - this.clip[this.weapon], this.ammo[this.weapon]);
      this.clip[this.weapon] += n;
      this.ammo[this.weapon] -= n;
      this.drawStrip();
    }
  }

  /** the trigger: one shot (or throw, or punch) if the gun is ready */
  private pull(fromCar: Vehicle | null = null) {
    const id = fromCar ? this.driveByWeapon() : this.weapon;
    const s = WEAPONS[id];
    const G = this.g as unknown as G;
    if (this.fireT > 0 || (this.reloadT > 0 && !fromCar)) return;
    if (s.fire === 'melee') {
      this.fireT = s.cycle;
      G.punch();
      return;
    }
    if (id === 'minigun' && this.spin < 0.85) return;
    if (this.clip[id] <= 0) {
      if (this.ammo[id] > 0) {
        if (!fromCar) this.startReload();
        else {
          // out of a window: a fresh magazine without the wait
          const n = Math.min(s.mag, this.ammo[id]);
          this.clip[id] += n;
          this.ammo[id] -= n;
        }
      } else {
        this.g.audio.gun('click', 0.8);
        this.fireT = 0.3;
      }
      return;
    }
    this.clip[id]--;
    this.fireT = s.cycle;
    this.sinceShot = 0;
    this.kickK = 1;
    // where the camera points (the crosshair), and where the gun's muzzle is
    const cam = this.g.d.camera;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const muzzle = fromCar ? this.windowPos(fromCar, dir) : this.muzzlePos();
    if (s.fire === 'hit') {
      for (let p = 0; p < s.pellets; p++) this.hitscan(id, dir, muzzle, fromCar, p === 0);
      this.g.audio.gun(s.sound, 1);
    } else if (s.fire === 'rocket') this.fireRocket(dir, muzzle);
    else if (s.fire === 'throw') this.throwNade(dir);
    else if (s.fire === 'ray') this.fireRay(dir, muzzle);
    this.g.fx.muzzle(muzzle, dir);
    if (s.model && s.model !== 'grenade' && s.model !== 'skyward' && s.model !== 'rpg') {
      const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
      this.g.fx.brass(muzzle.clone().addScaledVector(dir, -0.3), side);
    }
    G.shake = Math.max(G.shake, s.shake);
    G.camPitch = THREE.MathUtils.clamp(G.camPitch + s.kick * (0.7 + Math.random() * 0.6), -1.2, 0.6);
    G.camYaw += (Math.random() - 0.5) * s.kick * 0.5;
    this.g.peds.scare(this.g.player.pos.x, this.g.player.pos.z, 45);
    const copsNear = this.g.police.cops.some((c) => c.car.pos.distanceTo(this.g.player.pos) < 70);
    if (copsNear) this.g.police.crime(0.2, this.g.player.pos);
    if (this.clip[id] === 0 && this.ammo[id] > 0 && !fromCar && s.fire !== 'throw') this.startReload();
    if (s.fire === 'throw' && this.clip[id] === 0 && this.ammo[id] > 0) {
      this.clip[id] = 1;
      this.ammo[id]--;
    }
    this.drawStrip();
  }

  private driveByWeapon(): WeaponId {
    if (WEAPONS[this.weapon].driveBy && this.clip[this.weapon] + this.ammo[this.weapon] > 0) return this.weapon;
    return this.clip.smg + this.ammo.smg > 0 ? 'smg' : 'pistol';
  }

  private windowPos(v: Vehicle, dir: THREE.Vector3) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    // the side of the car the shot goes out of
    const lx = fz, lz = -fx;
    const side = dir.x * lx + dir.z * lz > 0 ? 1 : -1;
    return new THREE.Vector3(v.pos.x + lx * side * (v.halfW + 0.15), v.pos.y + v.meta.H * 0.78, v.pos.z + lz * side * (v.halfW + 0.15)).addScaledVector(dir, 0.3);
  }

  muzzlePos(out = new THREE.Vector3()) {
    const m = this.spec.model;
    const g = this.held;
    if (!m || !g || !g.visible) {
      const me = this.g.me;
      return out.copy(me.pos).add(this.v1.set(0, 1.35, 0)).addScaledVector(this.v2.set(Math.sin(me.heading), 0, Math.cos(me.heading)), 0.6);
    }
    g.updateMatrixWorld(true);
    return out.set(...MUZZLE[m]).applyMatrix4(g.matrixWorld);
  }

  // =============================================================================== bullets
  private hitscan(id: WeaponId, aim: THREE.Vector3, muzzle: THREE.Vector3, fromCar: Vehicle | null, first: boolean) {
    const s = WEAPONS[id];
    const g = this.g;
    const G = g as unknown as G;
    const cam = g.d.camera;
    const origin = cam.position.clone();
    const dir = aim.clone();
    const moving = fromCar ? 1.6 : g.me.vel.length() > 2 ? 1.8 : 1;
    const spread = s.spread * (G.aiming ? 1 : s.pellets > 1 ? 1.2 : 2.2) * moving;
    // a disc of spread round the aim
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
    const ux = new THREE.Vector3().crossVectors(dir, UP).normalize();
    const uy = new THREE.Vector3().crossVectors(ux, dir).normalize();
    dir.addScaledVector(ux, Math.cos(a) * r).addScaledVector(uy, Math.sin(a) * r).normalize();
    // start the ray at the player (not behind him at the camera)
    const skip = Math.max(0, this.v1.copy(g.player.pos).sub(origin).dot(dir));
    origin.addScaledVector(dir, skip);
    let best = s.range;
    let hitPed: Human | null = null;
    let hitCar: Vehicle | null = null;
    let normal: THREE.Vector3 | null = null;
    const L = Math.hypot(dir.x, dir.z) || 1e-6;
    const sh = g.d.city.collide.ray(origin.x, origin.y, origin.z, dir.x / L, dir.y / L, dir.z / L, best * L);
    if (sh.t < Infinity) {
      best = sh.t / L;
      normal = new THREE.Vector3(sh.nx, 0, sh.nz);
    }
    if (dir.y < 0) {
      const tg = -(origin.y - 0.05) / dir.y;
      if (tg < best) {
        best = tg;
        normal = new THREE.Vector3(0, 1, 0);
      }
    }
    for (const h of this.targets()) {
      if (!h.alive || h === g.me) continue;
      const t = rayCapsule(origin, dir, h.pos, h.state === 'down' ? 0.4 : 1.75, 0.38);
      if (t > 0 && t < best) {
        best = t;
        hitPed = h;
        hitCar = null;
      }
    }
    for (const v of g.allVehicles) {
      if (v === g.inCar || v === fromCar) continue;
      const t = rayCar(origin, dir, v);
      if (t > 0 && t < best) {
        best = t;
        hitCar = v;
        hitPed = null;
      }
    }
    const end = origin.clone().addScaledVector(dir, best);
    if (first || Math.random() < 0.4) g.fx.tracer(muzzle, end);
    if (hitPed) {
      g.fx.hit(end);
      this.damagePerson(hitPed, s.dmg, dir, s.pellets > 1 && best < 8 ? 6 : id === 'sniper' ? 5 : 2);
      this.hitT = 0.2;
    } else if (hitCar) {
      const police = hitCar.driver === 'police';
      hitCar.damage(s.dmg * s.car * (police ? 1.4 : 1));
      g.fx.sparks(end, 6);
      // through the glass: whoever is driving
      if (end.y - hitCar.pos.y > hitCar.meta.H * 0.6 && Math.random() < s.crew) {
        if (police && g.police.hitCrew(hitCar)) {
          g.police.crime(0.6, g.player.pos);
          g.audio.burst('glass', 0.6, end.distanceTo(cam.position) * 0.4);
          g.fx.hit(end);
          this.dropBox(hitCar.pos.x + 2, hitCar.pos.z);
        }
      }
      if (hitCar.driver === 'ai') {
        const ai = hitCar.ai as AiDriver | null;
        if (ai) ai.fleeing = true;
      }
    } else if (best < s.range) {
      g.fx.sparks(end, s.pellets > 1 ? 2 : 6, normal ?? undefined);
    }
  }

  /** everyone a bullet or a blast can hit */
  private targets(): Human[] {
    const g = this.g;
    return [...g.peds.list, ...g.police.officers, ...g.story.gangHumans];
  }

  private damagePerson(h: Human, dmg: number, dir: THREE.Vector3, force: number) {
    const g = this.g;
    const wasCop = g.police.officers.includes(h);
    const wasGang = g.story.gangHumans.includes(h);
    h.health -= dmg;
    if (h.health <= 0) {
      h.knock(dir.x, dir.z, force, true);
      g.police.crime(wasCop ? 0.8 : wasGang ? 0.1 : 0.5, g.player.pos);
      if (wasCop) this.dropBox(h.pos.x + 0.6, h.pos.z);
      else if (!wasGang && Math.random() < 0.7) (g as unknown as G).dropCash(h.pos.x, h.pos.z, 5 + Math.floor(Math.random() * 40));
    } else if (!wasGang && !wasCop) h.knock(dir.x, dir.z, 2);
    else h.vel.set(dir.x * 1.2, dir.z * 1.2);
  }

  // =============================================================================== rockets, grenades, the ray
  private fireRocket(dir: THREE.Vector3, at: THREE.Vector3) {
    const m = rocketMesh();
    this.g.d.scene.add(m);
    const pos = at.clone().addScaledVector(dir, 0.4);
    this.rockets.push({ mesh: m, pos, vel: dir.clone().multiplyScalar(62), t: 0, from: 'me' });
    this.g.audio.gun('launch', 1);
    for (let k = 0; k < 8; k++) this.g.fx.trail(at.clone().addScaledVector(dir, -0.8 - k * 0.15), 1.4);
  }

  private throwNade(dir: THREE.Vector3) {
    const me = this.g.me;
    const pos = (this.g.inCar ? this.g.inCar.pos : me.pos).clone().add(new THREE.Vector3(0, 1.6, 0));
    const vel = dir.clone().multiplyScalar(17).add(new THREE.Vector3(0, 4.5, 0));
    if (!this.g.inCar) vel.add(new THREE.Vector3(me.vel.x, 0, me.vel.y));
    const m = nadeMesh();
    m.position.copy(pos);
    this.g.d.scene.add(m);
    this.nades.push({ mesh: m, pos, vel, t: 2.6 });
    this.g.audio.gun('throw', 0.8);
  }

  private fireRay(dir: THREE.Vector3, at: THREE.Vector3) {
    const m = boltMesh();
    this.g.d.scene.add(m);
    this.bolts.push({ mesh: m, pos: at.clone(), vel: dir.clone().multiplyScalar(85), t: 0, hue: Math.random() });
    this.g.audio.gun('zap', 1);
  }

  /** move a projectile from a to b: what it hits first (static, ground or water, a person, a car) */
  private sweep(a: THREE.Vector3, b: THREE.Vector3, r = 0.3): { t: number; ped: Human | null; car: Vehicle | null; water: boolean } | null {
    const g = this.g;
    const d = this.v1.copy(b).sub(a);
    const len = d.length();
    if (len < 1e-5) return null;
    d.divideScalar(len);
    let best = len;
    let ped: Human | null = null, car: Vehicle | null = null, water = false, any = false;
    const L = Math.hypot(d.x, d.z);
    if (L > 1e-4) {
      const sh = g.d.city.collide.ray(a.x, a.y, a.z, d.x / L, d.y / L, d.z / L, best * L, (bx) => bx.kind === 'soft');
      if (sh.t < Infinity && sh.t / L < best) {
        best = sh.t / L;
        any = true;
      }
    }
    const gy = g.groundY(b.x, b.z);
    if (gy < -2 ? b.y < -0.7 : b.y < gy + 0.05) {
      // (somewhere along: near enough to the end for a fast thing)
      const ga = g.groundY(a.x, a.z);
      const ya = a.y - (ga < -2 ? -0.7 : ga), yb = b.y - (gy < -2 ? -0.7 : gy + 0.05);
      const t = ya > 0 ? (ya / Math.max(1e-4, ya - yb)) * len : 0;
      if (t < best) {
        best = t;
        any = true;
        water = gy < -2;
      }
    }
    for (const h of this.targets()) {
      if (!h.alive) continue;
      const t = rayCapsule(a, d, h.pos, h.state === 'down' ? 0.5 : 1.8, 0.4 + r);
      if (t >= 0 && t < best) {
        best = t;
        ped = h;
        car = null;
        any = true;
      }
    }
    for (const v of g.allVehicles) {
      if (v === g.inCar) continue;
      const t = rayCar(a, d, v);
      if (t >= 0 && t < best) {
        best = t;
        car = v;
        ped = null;
        any = true;
      }
    }
    if (!any) return null;
    return { t: best, ped, car, water };
  }

  /** a blast at `at`, radius R: cars, people, you, the furniture; heard and seen for blocks */
  blast(at: THREE.Vector3, R = 8, water = false) {
    const g = this.g;
    const G = g as unknown as G;
    if (water) {
      g.fx.splash(at, 3);
      g.fx.explode(at.clone().setY(Math.max(at.y, -0.6)));
    } else g.fx.explode(at);
    const dc = at.distanceTo(g.d.camera.position);
    g.audio.burst('boom', 1, dc * 0.45);
    G.shake = Math.max(G.shake, Math.max(0, 1.0 - dc / 70));
    g.peds.scare(at.x, at.z, 70);
    for (const v of g.allVehicles) {
      const dd = v.pos.distanceTo(at);
      if (dd > R) continue;
      const k = 1 - dd / R;
      v.damage(2600 * k);
      const ux = (v.pos.x - at.x) / (dd || 1), uz = (v.pos.z - at.z) / (dd || 1);
      v.vel.x += ux * k * 9;
      v.vel.y += uz * k * 9;
      v.yawRate += (Math.random() - 0.5) * 4 * k;
      if (v.driver === 'ai' && v.ai) (v.ai as AiDriver).loose = 4;
      if (v.health <= 0 && v !== g.inCar) this.chain.push({ v, t: 0.15 + Math.random() * 0.45 });
    }
    for (const h of this.targets()) {
      if (!h.alive) continue;
      const dd = Math.hypot(h.pos.x - at.x, h.pos.z - at.z);
      if (dd > R + 2 || Math.abs(h.pos.y - at.y) > R) continue;
      const wasCop = g.police.officers.includes(h);
      const kill = dd < R * 0.75;
      h.knock((h.pos.x - at.x) / (dd || 1), (h.pos.z - at.z) / (dd || 1), kill ? 7 : 3, kill);
      if (kill) {
        if (wasCop) this.dropBox(h.pos.x, h.pos.z);
        g.police.crime(wasCop ? 0.8 : 0.4, g.player.pos);
      }
    }
    // you
    const me = g.player.pos;
    const dm = Math.hypot(me.x - at.x, me.z - at.z);
    if (dm < R + 3 && Math.abs(me.y - at.y) < R) {
      g.hurt((g.inCar ? 30 : 95) * (1 - dm / (R + 3)), at);
      if (!g.inCar && g.health > 0) g.me.knock((me.x - at.x) / (dm || 1), (me.z - at.z) / (dm || 1), 1.8);
    }
    // the street furniture
    for (const b of g.d.city.collide.near(at.x, at.z, R * 0.8)) {
      if (b.kind !== 'breakable' || !b.alive) continue;
      b.alive = false;
      g.d.city.knock(b.ref as Parameters<Game['d']['city']['knock']>[0]);
      g.fx.debris(new THREE.Vector3(b.x, 0.6, b.z), [0.8, 0.7, 0.2], 8);
    }
    const copsSee = g.police.cops.some((c) => c.car.pos.distanceTo(at) < 90);
    if (copsSee) g.police.crime(0.5, at);
  }

  /** the Skyward ray hit a person: they become an aeroplane or a firework rocket and take off */
  transform(h: Human, dir: THREE.Vector3) {
    const g = this.g;
    const wasCop = g.police.officers.includes(h);
    const look = (h.person as unknown as { look?: { topColor?: number | string } }).look;
    const col = new THREE.Color(typeof look?.topColor === 'number' || typeof look?.topColor === 'string' ? look.topColor : 0xff5d8f);
    // too dark to see in the sky: a brighter version
    const hsl = { h: 0, s: 0, l: 0 };
    col.getHSL(hsl);
    col.setHSL(hsl.h, Math.max(0.55, hsl.s), THREE.MathUtils.clamp(hsl.l, 0.42, 0.62));
    const kind: Flyer['kind'] = Math.random() < 0.5 ? 'plane' : 'rocket';
    const pos = h.pos.clone();
    pos.y = Math.max(pos.y, g.groundY(pos.x, pos.z)) + (kind === 'plane' ? 1.0 : 0.2);
    // the person is gone
    h.health = 0;
    h.state = 'dead';
    h.root.visible = false;
    h.visible = false;
    if (g.peds.list.includes(h)) g.peds.despawn(h);
    g.police.crime(wasCop ? 0.8 : 0.5, g.player.pos);
    if (wasCop) this.dropBox(h.pos.x, h.pos.z);
    const yaw = Math.atan2(dir.x, dir.z) + (Math.random() - 0.5) * 1.2;
    const { group, prop } = kind === 'plane' ? planeMesh(col) : skyrocketMesh(col);
    group.position.copy(pos);
    g.d.scene.add(group);
    const vel = kind === 'plane' ? new THREE.Vector3(Math.sin(yaw) * 9, 3, Math.cos(yaw) * 9) : new THREE.Vector3(0, 4, 0);
    this.flyers.push({ mesh: group, prop, kind, pos, vel, yaw, t: 0, life: kind === 'plane' ? 3.2 + Math.random() * 2 : 2.2 + Math.random() * 1.2, col, seed: Math.random() * 10 });
    // the change: a pop of smoke and glitter
    for (let k = 0; k < 14; k++) g.fx.trail(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 1.6, (Math.random() - 0.5) * 1.2)), 1.6, 0.95);
    for (let k = 0; k < 24; k++) g.fx.sparkle(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, Math.random() * 1.8, (Math.random() - 0.5) * 1.4)), col, 0.3);
    g.audio.gun('whoosh', 1, pos.distanceTo(g.d.camera.position) * 0.4);
    g.peds.scare(pos.x, pos.z, 40);
  }

  /** the Skyward ray hit a car: it goes straight up like a rocket, and goes off up there */
  private launchCar(v: Vehicle) {
    const g = this.g;
    if (v === g.inCar || this.launches.some((l) => l.v === v)) return;
    v.damage(v.health);
    if (v.driver === 'ai' && v.ai) (v.ai as AiDriver).loose = 8;
    v.vy = 26;
    v.airborne = true;
    v.air = 0;
    v.takeoff.copy(v.pos);
    v.yawRate = (Math.random() - 0.5) * 6;
    this.launches.push({ v, t: 1.3 + Math.random() * 0.4 });
    g.audio.gun('whoosh', 1, v.pos.distanceTo(g.d.camera.position) * 0.4);
    g.police.crime(0.4, g.player.pos);
  }

  private dropBox(x: number, z: number) {
    const m = new THREE.Mesh(BOX_GEO, BOX_MAT);
    m.position.set(x, 0.35, z);
    m.castShadow = true;
    this.g.d.scene.add(m);
    this.boxes.push({ mesh: m, x, z, t: 40 });
  }

  /** the world's part: projectiles, flyers, launched cars, ammo boxes (call every frame) */
  update(dt: number) {
    const g = this.g;
    const fx = g.fx;
    const scene = g.d.scene;
    this.hitT -= dt;
    this.stripT -= dt;
    this.el.style.opacity = this.stripT > 0 && !g.inCar ? '1' : '0';
    // rockets
    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const r = this.rockets[k];
      r.t += dt;
      r.vel.y -= 1.2 * dt;
      const next = r.pos.clone().addScaledVector(r.vel, dt);
      const hit = this.sweep(r.pos, next, 0.15);
      const dir = r.vel.clone().normalize();
      fx.flame(r.pos.clone().addScaledVector(dir, -0.35), dir, 0.8);
      fx.trail(r.pos.clone().addScaledVector(dir, -0.5), 1.1);
      if (hit || r.t > 5) {
        const at = hit ? r.pos.clone().addScaledVector(dir, hit.t) : next;
        if (hit?.car) {
          const v = hit.car;
          if (v !== g.inCar) g.extras.blowUp(v);
        }
        this.blast(at.setY(Math.max(at.y, 0.3)), 8.5, hit?.water ?? false);
        scene.remove(r.mesh);
        this.rockets.splice(k, 1);
        continue;
      }
      r.pos.copy(next);
      r.mesh.position.copy(r.pos);
      r.mesh.lookAt(this.v2.copy(r.pos).add(dir));
    }
    // grenades: bounce, roll, go off
    for (let k = this.nades.length - 1; k >= 0; k--) {
      const n = this.nades[k];
      n.t -= dt;
      n.vel.y -= 9.8 * dt;
      n.pos.addScaledVector(n.vel, dt);
      const gy = g.groundY(n.pos.x, n.pos.z);
      const floor = gy < -2 ? -0.9 : gy + 0.06;
      if (n.pos.y < floor) {
        n.pos.y = floor;
        if (gy < -2) n.vel.multiplyScalar(0.3);
        else {
          n.vel.y = Math.abs(n.vel.y) * 0.35;
          n.vel.x *= 0.6;
          n.vel.z *= 0.6;
        }
      }
      const wall = g.d.city.collide.pushCircle(n.pos.x, n.pos.z, 0.08, n.pos.y);
      if (wall) {
        n.pos.x += wall.dx;
        n.pos.z += wall.dz;
        const vn = n.vel.x * wall.nx + n.vel.z * wall.nz;
        if (vn < 0) {
          n.vel.x -= 1.6 * vn * wall.nx;
          n.vel.z -= 1.6 * vn * wall.nz;
        }
      }
      n.mesh.position.copy(n.pos);
      n.mesh.rotation.x += n.vel.length() * dt * 2;
      n.mesh.rotation.z += n.vel.length() * dt * 1.3;
      if (n.t <= 0) {
        this.blast(n.pos.clone().setY(Math.max(n.pos.y, 0.3)), 7.5, gy < -2);
        scene.remove(n.mesh);
        this.nades.splice(k, 1);
      }
    }
    // the ray's bolts
    for (let k = this.bolts.length - 1; k >= 0; k--) {
      const b = this.bolts[k];
      b.t += dt;
      const next = b.pos.clone().addScaledVector(b.vel, dt);
      const hit = this.sweep(b.pos, next, 0.25);
      const col = new THREE.Color().setHSL((b.hue + b.t * 2) % 1, 1, 0.6);
      for (let s = 0; s < 3; s++) fx.sparkle(b.pos.clone().lerp(next, s / 3), col, 0.22);
      if (hit || b.t > 2) {
        if (hit?.ped) this.transform(hit.ped, b.vel.clone().normalize());
        else if (hit?.car) this.launchCar(hit.car);
        else if (hit) {
          const at = b.pos.clone().addScaledVector(b.vel.clone().normalize(), hit.t);
          for (let s = 0; s < 16; s++) fx.sparkle(at, col, 0.3);
        }
        scene.remove(b.mesh);
        this.bolts.splice(k, 1);
        continue;
      }
      b.pos.copy(next);
      b.mesh.position.copy(b.pos);
      ((b.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).color.copy(col).multiplyScalar(6);
    }
    // the people who became aeroplanes and rockets
    for (let k = this.flyers.length - 1; k >= 0; k--) {
      const f = this.flyers[k];
      f.t += dt;
      const m = f.mesh;
      if (f.kind === 'plane') {
        // a take-off run, then a climbing, weaving, rolling flight
        const sp = Math.min(46, 9 + f.t * 14);
        f.yaw += Math.sin(f.t * 1.7 + f.seed) * 0.9 * dt;
        const climb = Math.min(12, 3 + f.t * 5);
        f.vel.set(Math.sin(f.yaw) * sp, climb, Math.cos(f.yaw) * sp);
        f.pos.addScaledVector(f.vel, dt);
        m.position.copy(f.pos);
        m.rotation.set(0, 0, 0);
        m.rotation.y = f.yaw;
        m.rotateX(-Math.atan2(climb, sp));
        m.rotateZ(Math.sin(f.t * 1.7 + f.seed) * 0.7 + (f.t > 2 ? (f.t - 2) * 2.5 : 0));
        if (f.prop) f.prop.rotation.z += dt * 60;
        const tail = this.v2.set(0, 0, -1.7).applyQuaternion(m.quaternion).add(f.pos);
        fx.trail(tail, 0.9, 0.95);
      } else {
        // straight up, faster and faster, spinning, a little corkscrew
        f.vel.y = Math.min(62, f.vel.y + 30 * dt);
        f.vel.x = Math.sin(f.t * 6 + f.seed) * 2.5;
        f.vel.z = Math.cos(f.t * 6 + f.seed) * 2.5;
        f.pos.addScaledVector(f.vel, dt);
        m.position.copy(f.pos);
        m.rotation.y += dt * 9;
        const tail = this.v2.copy(f.pos).add(this.v1.set(0, -0.2, 0));
        fx.flame(tail, UP, 1.2);
        fx.trail(tail, 1.3, 0.8);
        fx.sparkle(tail, f.col, 0.25);
      }
      if (f.t >= f.life) {
        // up there: a fireball and a burst of their colour
        fx.explode(f.pos);
        fx.burstColour(f.pos, f.col.clone().multiplyScalar(1.4), 110);
        fx.burstColour(f.pos, new THREE.Color(1, 0.85, 0.4), 40);
        const dc = f.pos.distanceTo(g.d.camera.position);
        g.audio.burst('boom', 0.9, dc * 0.35);
        (g as unknown as G).shake = Math.max((g as unknown as G).shake, Math.max(0, 0.5 - dc / 120));
        // low enough to hurt somebody
        if (f.pos.y - g.groundY(f.pos.x, f.pos.z) < 5) this.blast(f.pos.clone(), 6);
        scene.remove(m);
        this.flyers.splice(k, 1);
      }
    }
    // cars on their way up
    for (let k = this.launches.length - 1; k >= 0; k--) {
      const l = this.launches[k];
      l.t -= dt;
      const v = l.v;
      if (l.t > 0.3) {
        // keep pushing (gravity would bring it straight back down)
        v.vy = Math.max(v.vy, 20);
        v.airborne = true;
      }
      fx.flame(v.pos.clone().setY(v.pos.y + 0.2), UP, 2);
      fx.trail(v.pos.clone(), 2.2, 0.75);
      if (l.t <= 0) {
        g.extras.blowUp(v);
        fx.burstColour(v.pos.clone().setY(v.pos.y + 1), new THREE.Color(1, 0.6, 0.2), 80);
        this.launches.splice(k, 1);
      }
    }
    // a wreck the blast set off sets off the next
    for (let k = this.chain.length - 1; k >= 0; k--) {
      const c = this.chain[k];
      c.t -= dt;
      if (c.t <= 0) {
        if (g.allVehicles.includes(c.v)) g.extras.blowUp(c.v);
        this.chain.splice(k, 1);
      }
    }
    // ammo boxes the police drop
    const P = g.player.pos;
    for (let k = this.boxes.length - 1; k >= 0; k--) {
      const b = this.boxes[k];
      b.t -= dt;
      b.mesh.rotation.y += dt * 2;
      b.mesh.position.y = 0.35 + Math.sin(performance.now() / 300 + k) * 0.06;
      if (!g.inCar && Math.hypot(P.x - b.x, P.z - b.z) < 1.4) {
        for (const id of WEAPON_ORDER) if (WEAPONS[id].mag > 0) this.give(id, Math.ceil(WEAPONS[id].mag * (id === 'rpg' || id === 'grenade' ? 2 : 1.5)));
        g.audio.burst('cash', 0.6);
        g.hud.toast('Ammo', 1.5);
        this.drawStrip();
        b.t = 0;
      }
      if (b.t <= 0) {
        scene.remove(b.mesh);
        this.boxes.splice(k, 1);
      }
    }
  }

  /** in a car: hold the right mouse to lean out and aim, the left to fire (pistol, SMG, RPG or the ray) */
  carInput(dt: number, alive: boolean) {
    const i = this.g.input;
    const G = this.g as unknown as G;
    this.fireT -= dt;
    this.tickReload(dt);
    for (const id of WEAPON_ORDER) if (i.hit('Digit' + WEAPONS[id].key)) this.select(id);
    G.aiming = alive && i.mouse(2);
    if (G.aiming && i.locked && i.mouse(0) && this.g.inCar) {
      const id = this.driveByWeapon();
      if (WEAPONS[id].auto || !this.triggerHeld) this.pull(this.g.inCar);
      this.triggerHeld = true;
    } else this.triggerHeld = false;
    if (this.held) this.held.visible = false;
    this.scope.style.display = 'none';
  }

  get crosshairOn() {
    const G = this.g as unknown as G;
    if (this.g.inCar) return G.aiming;
    return this.weapon !== 'fists' && (G.aiming || this.sinceShot < 1.5);
  }
  get hitMarker() {
    return this.hitT > 0;
  }
  /** the field of view to aim with (the scope's is narrow) */
  get aimFov() {
    return this.spec.zoom ?? (this.weapon === 'minigun' ? 54 : 46);
  }
  get speedK() {
    return this.spec.slow ?? 1;
  }

  // =============================================================================== in his hands
  /** pose the gun and bring his arms onto it (call after the player has moved and been animated) */
  /** put away (fishing): nothing in his hands */
  holster = false;

  pose(dt: number) {
    const g = this.g;
    const G = g as unknown as G;
    const me = g.me;
    const s = this.spec;
    const alive = me.alive && me.state !== 'down' && g.health > 0 && !this.holster;
    const want = s.model ? this.model(s.model) : null;
    if (want !== this.held) {
      if (this.held) this.held.removeFromParent();
      this.held = want;
      if (want) g.d.scene.add(want);
    }
    const scoped = G.aiming && !!s.zoom && alive && this.reloadT <= 0;
    this.scope.style.display = scoped ? 'block' : 'none';
    if (!want || !alive) {
      if (want) want.visible = false;
      return;
    }
    want.visible = !scoped;
    const up = G.aiming || this.sinceShot < 1.2;
    this.aimK += ((up ? 1 : 0) - this.aimK) * Math.min(1, dt * (up ? 14 : 4));
    this.kickK = Math.max(0, this.kickK - dt * 9);
    const P = me.person;
    if (!P.bones.Bip01_R_UpperArm) return;
    // the way he faces, and the way the camera looks
    const fwd = this.v1.set(Math.sin(me.heading), 0, Math.cos(me.heading));
    const cam = g.d.camera;
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    // aim at what the crosshair is on (30 m out), from about his shoulders
    const shoulder = P.worldOf('Bip01_R_UpperArm', new THREE.Vector3());
    const aimPt = cam.position.clone().addScaledVector(camDir, 30 + Math.max(0, shoulder.clone().sub(cam.position).dot(camDir)));
    const aimDir = aimPt.sub(shoulder).normalize();
    // lowered: pointing at the ground a few steps ahead
    const low = fwd.clone().multiplyScalar(0.75).addScaledVector(UP, -0.65).normalize();
    if (s.hold === 'hip') low.copy(fwd).addScaledVector(UP, -0.12).normalize();
    const dir = low.lerp(aimDir, this.aimK).normalize();
    this.aimDir.lerp(dir, 1 - Math.exp(-dt * 30)).normalize();
    dir.copy(this.aimDir);
    const right = new THREE.Vector3().crossVectors(dir, UP).normalize();
    // the chest follows the aim up and down
    const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.9, 0.9)) * this.aimK;
    if (P.bones.Bip01_Spine1) P.rotateWorld('Bip01_Spine1', right, pitch * 0.35);
    if (P.bones.Bip01_Spine2) P.rotateWorld('Bip01_Spine2', right, pitch * 0.3);
    const sR = P.worldOf('Bip01_R_UpperArm', new THREE.Vector3());
    const sL = P.worldOf('Bip01_L_UpperArm', new THREE.Vector3());
    const grip = new THREE.Vector3();
    const kick = this.kickK * (s.kick > 0.05 ? 0.09 : 0.03);
    if (s.hold === 'long') grip.copy(sR).addScaledVector(dir, 0.22 - kick).addScaledVector(UP, -0.1).addScaledVector(right, -0.04);
    else if (s.hold === 'pistol') grip.copy(sR).add(sL).multiplyScalar(0.5).addScaledVector(dir, 0.44 - kick).addScaledVector(UP, -0.07);
    else if (s.hold === 'hip') grip.copy(sR).addScaledVector(dir, 0.18 - kick).addScaledVector(UP, -0.42).addScaledVector(right, -0.06);
    else if (s.hold === 'shoulder') grip.copy(sR).addScaledVector(dir, 0.12 - kick).addScaledVector(UP, -0.02).addScaledVector(right, 0.07);
    else {
      // a grenade, in the hand as it hangs
      P.worldOf('Bip01_R_Hand', grip);
      grip.addScaledVector(fwd, 0.04).addScaledVector(UP, -0.06);
      want.position.copy(grip);
      want.quaternion.identity();
      want.updateMatrixWorld(true);
      return;
    }
    const gdir = dir.clone().addScaledVector(UP, this.kickK * (s.kick > 0.05 ? 0.25 : 0.08)).normalize();
    const side = new THREE.Vector3().crossVectors(UP, gdir).normalize();
    const gup = new THREE.Vector3().crossVectors(gdir, side).normalize();
    want.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, gup, gdir));
    if (s.model === 'minigun') {
      const barrels = want.getObjectByName('barrels');
      if (barrels) barrels.rotation.z += dt * this.spin * 45;
    }
    want.position.copy(grip);
    want.updateMatrixWorld(true);
    // his hands onto it
    const L = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(want.quaternion);
    const palm = new THREE.Vector3(-0.038, -0.03, -0.05).applyMatrix4(want.matrixWorld);
    reach(P, 'R', palm, right);
    hold(P, 'R', L(0.8, 0, 0.6).normalize(), L(0, -1, 0), 1);
    const su = SUPPORT[s.model!];
    const pistol = s.hold === 'pistol';
    const sup = new THREE.Vector3(su[0] + (pistol ? 0.05 : 0.04), su[1] - (pistol ? 0.03 : 0.052), su[2] - 0.06).applyMatrix4(want.matrixWorld);
    reach(P, 'L', sup, right.clone().negate());
    hold(P, 'L', L(-0.62, -0.08, 0.78).normalize(), L(0, pistol ? -0.5 : 0, -1).normalize(), pistol ? 0.9 : 0.72);
  }
}

// =============================================================================== IK (after Last Frame's soldier.ts)
type PersonLike = Human['person'];
const TH_R = [0.8, 0, 0.4], TH_L = [0.3, -0.7, 0.4];

export function reach(P: PersonLike, s: 'L' | 'R', target: THREE.Vector3, out: THREE.Vector3) {
  const ua = `Bip01_${s}_UpperArm`, fa = `Bip01_${s}_Forearm`, ha = `Bip01_${s}_Hand`;
  if (!P.bones[ua] || !P.bones[fa] || !P.bones[ha]) return;
  const S = P.worldOf(ua, new THREE.Vector3());
  const E0 = P.worldOf(fa, new THREE.Vector3());
  const H0 = P.worldOf(ha, new THREE.Vector3());
  const a = S.distanceTo(E0), b = E0.distanceTo(H0);
  const toT = target.clone().sub(S);
  const d = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
  const dn = toT.normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const pole = out.clone().multiplyScalar(0.7).addScaledVector(UP, -1);
  pole.addScaledVector(dn, -pole.dot(dn)).normalize();
  const E = S.clone().addScaledVector(dn, a * cosA).addScaledVector(pole, a * sinA);
  P.aim(ua, fa, E.clone().sub(S));
  const E1 = P.worldOf(fa, new THREE.Vector3());
  P.aim(fa, ha, target.clone().sub(E1));
}

export function hold(P: PersonLike, s: 'L' | 'R', f: THREE.Vector3, side: THREE.Vector3, curl: number) {
  const H = `Bip01_${s}_Hand`;
  if (!P.bones[`Bip01_${s}_Finger2`]) return;
  P.aim(H, `Bip01_${s}_Finger2`, f);
  const a = P.worldOf(`Bip01_${s}_Finger1`, new THREE.Vector3()), b = P.worldOf(`Bip01_${s}_Finger4`, new THREE.Vector3());
  const cur = b.sub(a);
  cur.addScaledVector(f, -cur.dot(f)).normalize();
  const want = side.clone().addScaledVector(f, -side.dot(f)).normalize();
  const ang = Math.atan2(new THREE.Vector3().crossVectors(cur, want).dot(f), cur.dot(want));
  P.rotateWorld(H, f, ang);
  const axis = want.clone().multiplyScalar(s === 'R' ? -1 : 1);
  const td = s === 'R' ? TH_R : TH_L;
  const sg = s === 'R' ? -1 : 1;
  P.rotateWorld(`Bip01_${s}_Finger0`, f, sg * td[0] * curl);
  P.rotateWorld(`Bip01_${s}_Finger0`, axis, td[1] * curl);
  P.rotateWorld(`Bip01_${s}_Finger01`, axis, td[2] * curl);
  P.rotateWorld(`Bip01_${s}_Finger02`, axis, td[2] * curl);
  for (let k = 1; k < 5; k++) {
    P.rotateWorld(`Bip01_${s}_Finger${k}`, axis, 0.95 * curl);
    P.rotateWorld(`Bip01_${s}_Finger${k}1`, axis, 0.95 * curl);
    P.rotateWorld(`Bip01_${s}_Finger${k}2`, axis, 0.6 * curl);
  }
}

// =============================================================================== the modelled guns and things
const steel = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.8, roughness: 0.42 });
const black = new THREE.MeshStandardMaterial({ color: 0x141516, metalness: 0.2, roughness: 0.62 });
const olive = new THREE.MeshStandardMaterial({ color: 0x4a5236, metalness: 0.15, roughness: 0.7 });
const brassM = new THREE.MeshStandardMaterial({ color: 0xb08a3a, metalness: 0.9, roughness: 0.35 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 1, roughness: 0.18 });
const BOX_GEO = new THREE.BoxGeometry(0.5, 0.3, 0.32);
const BOX_MAT = new THREE.MeshStandardMaterial({ color: 0x3d4a2a, emissive: 0x3a6cff, emissiveIntensity: 0.35, roughness: 0.7 });

function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  return m;
}
/** a cylinder lying along +z */
function tube(r0: number, r1: number, len: number, seg = 16) {
  return new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2);
}

function built(m: Model): THREE.Group {
  const g = new THREE.Group();
  if (m === 'minigun') {
    // six barrels round a spinning hub, the motor housing, a carry handle on top, the belt box below
    const barrels = new THREE.Group();
    barrels.name = 'barrels';
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      barrels.add(part(tube(0.014, 0.014, 0.62, 10), steel, Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.38));
    }
    barrels.add(part(tube(0.062, 0.062, 0.03, 18), steel, 0, 0, 0.66));
    barrels.add(part(tube(0.062, 0.062, 0.03, 18), steel, 0, 0, 0.36));
    barrels.add(part(tube(0.07, 0.07, 0.12, 18), black, 0, 0, 0.08));
    barrels.position.set(0, 0.02, 0);
    g.add(barrels);
    g.add(part(new THREE.BoxGeometry(0.15, 0.16, 0.32), black, 0, 0.02, -0.12));
    g.add(part(tube(0.05, 0.05, 0.1, 14), steel, 0, 0.02, -0.32));
    g.add(part(new THREE.BoxGeometry(0.03, 0.03, 0.24), black, 0, 0.17, 0.12));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.03), black, 0, 0.12, 0.02));
    g.add(part(new THREE.BoxGeometry(0.03, 0.1, 0.03), black, 0, 0.12, 0.22));
    g.add(part(new THREE.BoxGeometry(0.035, 0.12, 0.04), black, 0, -0.08, -0.06, -0.3));
    g.add(part(new THREE.BoxGeometry(0.16, 0.16, 0.2), olive, 0.0, -0.17, -0.12));
    for (let k = 0; k < 8; k++) g.add(part(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), brassM, 0.09, -0.09 + k * 0.012, -0.05 + k * 0.012));
  } else if (m === 'rpg') {
    // the tube, a sight, two grips, and the warhead's cone sticking out of the front
    g.add(part(tube(0.045, 0.045, 1.05, 18), olive, 0, 0.11, 0.08));
    g.add(part(tube(0.055, 0.055, 0.14, 18), black, 0, 0.11, -0.42));
    g.add(part(tube(0.055, 0.05, 0.08, 18), black, 0, 0.11, 0.6));
    g.add(part(tube(0.06, 0.02, 0.22, 16), olive, 0, 0.11, 0.74));
    g.add(part(tube(0.025, 0.06, 0.06, 16), olive, 0, 0.11, 0.6));
    g.add(part(new THREE.BoxGeometry(0.03, 0.12, 0.045), black, 0, 0.03, 0.0, 0.25));
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.04), black, 0, 0.04, 0.3, 0.1));
    g.add(part(new THREE.BoxGeometry(0.02, 0.07, 0.04), black, -0.06, 0.17, 0.1));
  } else if (m === 'grenade') {
    g.add(part(new THREE.SphereGeometry(0.035, 14, 10), olive, 0, 0, 0));
    g.add(part(tube(0.012, 0.012, 0.025, 8).rotateX(Math.PI / 2), steel, 0, 0.04, 0));
    g.add(part(new THREE.BoxGeometry(0.008, 0.06, 0.012), steel, 0.02, 0.01, 0));
  } else if (m === 'skyward') {
    // a chrome raygun: a bulb of light in coils, fins, a long nozzle
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.045), black, 0, -0.04, -0.01, 0.25));
    g.add(part(tube(0.032, 0.02, 0.3, 18), chrome, 0, 0.06, 0.12));
    g.add(part(tube(0.012, 0.012, 0.12, 12), chrome, 0, 0.06, 0.32));
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.4, 3.2), toneMapped: false });
    g.add(part(new THREE.SphereGeometry(0.03, 16, 12), glow, 0, 0.06, -0.02));
    for (let k = 0; k < 4; k++) g.add(part(new THREE.TorusGeometry(0.038, 0.006, 8, 20), brassM, 0, 0.06, 0.05 + k * 0.05));
    for (let k = 0; k < 3; k++) {
      const fin = part(new THREE.BoxGeometry(0.004, 0.05, 0.08), chrome, 0, 0.06, 0.0);
      fin.rotation.z = (k / 3) * Math.PI * 2;
      fin.translateY(0.04);
      g.add(fin);
    }
    g.add(part(new THREE.SphereGeometry(0.014, 10, 8), glow, 0, 0.06, 0.38));
  } else {
    // (the scanned gun didn't load) a plain stand-in of the right size
    const len = m === 'pistol' ? 0.2 : m === 'rifle' ? 1.1 : m === 'shotgun' ? 0.95 : 0.85;
    g.add(part(new THREE.BoxGeometry(0.035, 0.05, len), black, 0, 0.04, len / 2 - 0.12));
    g.add(part(new THREE.BoxGeometry(0.03, 0.11, 0.04), black, 0, -0.03, 0, 0.25));
  }
  return g;
}

function rocketMesh(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(part(tube(0.04, 0.04, 0.5, 12), olive, 0, 0, -0.1));
  g.add(part(tube(0.055, 0.0, 0.22, 14), olive, 0, 0, 0.26));
  g.add(part(tube(0.06, 0.06, 0.08, 14), olive, 0, 0, 0.13));
  for (let k = 0; k < 4; k++) {
    const fin = part(new THREE.BoxGeometry(0.004, 0.1, 0.1), steel, 0, 0, -0.32);
    fin.rotation.z = (k / 4) * Math.PI * 2;
    g.add(fin);
  }
  return g;
}

function nadeMesh(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(part(new THREE.SphereGeometry(0.06, 14, 10), olive, 0, 0, 0));
  g.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), steel, 0, 0.065, 0));
  for (const o of g.children) (o as THREE.Mesh).castShadow = true;
  return g;
}

function boltMesh(): THREE.Object3D {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 4, 6), toneMapped: false }));
  m.frustumCulled = false;
  return m;
}

/** a little single-engined aeroplane in the colours of the shirt they were wearing */
function planeMesh(col: THREE.Color): { group: THREE.Group; prop: THREE.Object3D } {
  const paint = new THREE.MeshStandardMaterial({ color: col, metalness: 0.3, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0.2, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2a38, metalness: 0.6, roughness: 0.08 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.add(part(new THREE.CapsuleGeometry(0.32, 2.4, 6, 16).rotateX(Math.PI / 2), paint, 0, 0, 0));
  body.add(part(tube(0.3, 0.12, 0.9, 16), paint, 0, 0.04, -1.55));
  body.add(part(new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.9, 0.8, 1.7), glass, 0, 0.2, 0.35));
  body.add(part(new THREE.BoxGeometry(4.4, 0.07, 0.75), white, 0, 0.05, 0.25));
  body.add(part(new THREE.BoxGeometry(1.6, 0.05, 0.45), white, 0, 0.1, -1.85));
  body.add(part(new THREE.BoxGeometry(0.05, 0.6, 0.5), paint, 0, 0.38, -1.85));
  body.add(part(new THREE.BoxGeometry(4.42, 0.075, 0.12), paint, 0, 0.05, 0.56));
  body.add(part(new THREE.SphereGeometry(0.13, 12, 10), chrome, 0, 0, 1.55));
  // the wheels
  for (const x of [-0.5, 0.5]) body.add(part(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12).rotateZ(Math.PI / 2), black, x, -0.48, 0.6));
  body.add(part(new THREE.BoxGeometry(1.0, 0.04, 0.06), steel, 0, -0.33, 0.6));
  const prop = new THREE.Group();
  prop.add(part(new THREE.BoxGeometry(0.08, 1.5, 0.03), black, 0, 0, 0));
  prop.position.set(0, 0, 1.64);
  body.add(prop);
  g.add(body);
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
  return { group: g, prop };
}

/** a firework rocket standing on its tail: striped tube, a cone, four fins */
function skyrocketMesh(col: THREE.Color): { group: THREE.Group; prop: null } {
  const paint = new THREE.MeshStandardMaterial({ color: col, metalness: 0.2, roughness: 0.45 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 });
  const g = new THREE.Group();
  for (let k = 0; k < 4; k++) g.add(part(new THREE.CylinderGeometry(0.28, 0.28, 0.45, 18), k % 2 ? white : paint, 0, 0.25 + k * 0.45, 0));
  g.add(part(new THREE.ConeGeometry(0.3, 0.8, 18), paint, 0, 2.43, 0));
  g.add(part(new THREE.CylinderGeometry(0.2, 0.26, 0.2, 14), steel, 0, -0.07, 0));
  for (let k = 0; k < 4; k++) {
    const fin = part(new THREE.BoxGeometry(0.04, 0.6, 0.5), paint, 0, 0.25, 0);
    fin.rotation.y = (k / 4) * Math.PI * 2;
    fin.translateZ(0.38);
    g.add(fin);
  }
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
  return { group: g, prop: null };
}
