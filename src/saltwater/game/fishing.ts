import * as THREE from 'three';
import type { Game } from './game';
import { SEA_Y } from '../world/map';
import { reach, hold } from './arsenal';

/**
 * Fishing: stand at the water's edge (a beach, the seawall, a dock) and press C. Nico casts, the float
 * sits out on the water, and something bites. Click (or C) when the float goes under, then reel: hold
 * the left mouse (or Space) to wind in, ease off when the fish runs or the line snaps. What you land
 * sells at the dock price; the best of each kind is kept.
 */

interface Kind {
  name: string;
  lb: [number, number];
  /** $ a pound */
  price: number;
  /** how hard it fights (0.3 .. 1.4) */
  power: number;
  weight: number;
  /** body colour, belly colour, length per cube-root pound */
  col: number;
  belly: number;
  /** only in deep water (the open bay) */
  deep?: boolean;
  junk?: boolean;
}

const KINDS: Kind[] = [
  { name: 'Mangrove Snapper', lb: [0.6, 3.5], price: 9, power: 0.35, weight: 22, col: 0x8a4a3a, belly: 0xd9a58c },
  { name: 'Spotted Seatrout', lb: [1, 5], price: 8, power: 0.4, weight: 18, col: 0x7d8a86, belly: 0xe6e4dc },
  { name: 'Redfish', lb: [3, 14], price: 6, power: 0.6, weight: 16, col: 0xb8642e, belly: 0xf0d6b8 },
  { name: 'Snook', lb: [4, 22], price: 7, power: 0.75, weight: 12, col: 0x9a9a7e, belly: 0xf2f0e6 },
  { name: 'Bonefish', lb: [3, 10], price: 10, power: 0.95, weight: 7, col: 0xc4ccd0, belly: 0xf4f6f6 },
  { name: 'Barracuda', lb: [6, 32], price: 4, power: 0.85, weight: 8, col: 0x6d7c86, belly: 0xe2e8ec },
  { name: 'Mahi-mahi', lb: [8, 38], price: 6, power: 1.0, weight: 4, col: 0x2f9e5a, belly: 0xf2d23a, deep: true },
  { name: 'Tarpon', lb: [40, 150], price: 3, power: 1.3, weight: 2.2, col: 0x9fb0bc, belly: 0xf2f4f6 },
  { name: 'Goliath Grouper', lb: [90, 320], price: 2, power: 1.4, weight: 0.8, col: 0x5a5236, belly: 0x9a8e66, deep: true },
  { name: 'Old Boot', lb: [1.5, 2.5], price: 0, power: 0.15, weight: 4, col: 0x3a2a1e, belly: 0x2a1e14, junk: true },
];

type State = 'idle' | 'cast' | 'wait' | 'bite' | 'fight' | 'landed';

const SAVE = 'saltwater.fishing.v1';

export class Fishing {
  state: State = 'idle';
  private t = 0;
  private biteIn = 0;
  private fish: { kind: Kind; lb: number } | null = null;
  private dist = 0;
  private tension = 0;
  private overT = 0;
  private runT = 0;
  private nextRun = 0;
  private reelClick = 0;
  /** where the float sits, and which way he faces */
  private readonly spot = new THREE.Vector3();
  private heading = 0;
  private deep = false;
  private rod: THREE.Group;
  private tip: THREE.Object3D;
  private line: THREE.Line;
  private bob: THREE.Mesh;
  private caught: THREE.Group | null = null;
  private ui: HTMLDivElement;
  private best: Record<string, number> = {};
  count = 0;

  constructor(private g: Game) {
    // the rod: a tapered blank in two colours, cork handle, the reel, guides
    this.rod = new THREE.Group();
    const blank = new THREE.MeshStandardMaterial({ color: 0x1a2233, metalness: 0.3, roughness: 0.35 });
    const cork = new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.85 });
    const alu = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.3 });
    const along = (r0: number, r1: number, len: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 10).rotateX(Math.PI / 2), mat);
      m.position.z = z + len / 2;
      this.rod.add(m);
      return m;
    };
    along(0.016, 0.014, 0.34, -0.22, cork);
    along(0.011, 0.002, 2.1, 0.12, blank);
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 18).rotateZ(Math.PI / 2), alu);
    reel.position.set(0, -0.06, 0.05);
    this.rod.add(reel);
    for (let k = 0; k < 5; k++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012 - k * 0.0015, 0.002, 6, 12), alu);
      ring.position.set(0, -0.018, 0.4 + k * 0.38);
      this.rod.add(ring);
    }
    this.tip = new THREE.Object3D();
    this.tip.position.set(0, 0, 2.22);
    this.rod.add(this.tip);
    this.rod.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
    this.rod.visible = false;
    g.d.scene.add(this.rod);
    const lg = new THREE.BufferGeometry().setFromPoints(new Array(16).fill(0).map(() => new THREE.Vector3()));
    this.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xeef4f2, transparent: true, opacity: 0.7 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    g.d.scene.add(this.line);
    // the float: red over white
    this.bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe8322c, emissive: 0x5a0a08, roughness: 0.4 }));
    const bw = new THREE.Mesh(new THREE.SphereGeometry(0.069, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.4 }));
    this.bob.add(bw);
    this.bob.visible = false;
    g.d.scene.add(this.bob);
    // the reel panel
    const css = document.createElement('style');
    css.textContent = `
#sw-fish { position: fixed; right: 40px; top: 50%; transform: translateY(-50%); display: none; gap: 14px; align-items: stretch; z-index: 18; pointer-events: none; font-family: 'Barlow Condensed', sans-serif; color: #fff; }
#sw-fish .bar { width: 22px; height: 240px; border-radius: 11px; background: rgba(10,14,20,.6); position: relative; overflow: hidden; border: 1px solid rgba(255,255,255,.15); }
#sw-fish .bar .red { position: absolute; left: 0; right: 0; top: 0; height: 18%; background: rgba(255,70,60,.35); }
#sw-fish .bar b { position: absolute; left: 0; right: 0; bottom: 0; background: linear-gradient(0deg, #4ee39a, #ffd166 70%, #ff5a4a); border-radius: 0 0 10px 10px; }
#sw-fish .info { display: flex; flex-direction: column; justify-content: space-between; width: 170px; text-shadow: 0 2px 6px rgba(0,0,0,.6); }
#sw-fish .info .n { font: 800 26px/1 'Barlow Condensed'; }
#sw-fish .info .k { font: 600 13px/1.25 'Barlow'; opacity: .85; }
#sw-fish .info .k kbd { background: rgba(255,255,255,.18); border-radius: 4px; padding: 0 5px; font: inherit; }
#sw-fish .line { height: 8px; border-radius: 4px; background: rgba(10,14,20,.6); overflow: hidden; }
#sw-fish .line b { display: block; height: 100%; background: #7cc6ff; }
#sw-fish .lab { font: 700 12px/1 'Barlow Condensed'; letter-spacing: .12em; opacity: .75; margin-bottom: 4px; }
`;
    document.head.appendChild(css);
    this.ui = document.createElement('div');
    this.ui.id = 'sw-fish';
    this.ui.innerHTML = `<div class="bar"><div class="red"></div><b></b></div><div class="info"><div><div class="lab">ON THE LINE</div><div class="n">Fish on!</div></div><div><div class="lab">LINE OUT</div><div class="line"><b></b></div><div class="k" style="margin-top:6px"><span class="m">20 m</span></div></div><div class="k">Hold <kbd>LMB</kbd> or <kbd>Space</kbd> to reel.<br>Ease off when it runs, or the line snaps.</div></div>`;
    document.body.appendChild(this.ui);
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? 'null');
      if (s) {
        this.best = s.best ?? {};
        this.count = s.count ?? 0;
      }
    } catch {
      /* none */
    }
  }

  /** stand-ins of everything fishing draws, for compiling their shaders up front */
  warmables(): THREE.Object3D[] {
    const rod = this.rod.clone();
    rod.visible = true;
    const bob = this.bob.clone();
    bob.visible = true;
    return [rod, bob, fishMesh(KINDS[3], 8), fishMesh(KINDS[9], 2)];
  }

  get busy() {
    return this.state !== 'idle';
  }

  /** standing at the water's edge facing it: where the float would land (null: no water there) */
  private waterAhead(): THREE.Vector3 | null {
    const me = this.g.me;
    const fx = Math.sin(me.heading), fz = Math.cos(me.heading);
    let first = -1;
    for (let d = 1.5; d <= 9; d += 0.75) {
      if (this.g.groundY(me.pos.x + fx * d, me.pos.z + fz * d) < -2) {
        first = d;
        break;
      }
    }
    if (first < 0) return null;
    // out past the edge, as far as the water goes (up to a long cast)
    let far = first;
    for (let d = first; d <= first + 22; d += 1) {
      if (this.g.groundY(me.pos.x + fx * d, me.pos.z + fz * d) < -2) far = d;
      else break;
    }
    const d = Math.min(far, first + 14);
    return new THREE.Vector3(me.pos.x + fx * d, SEA_Y + 0.02, me.pos.z + fz * d);
  }

  /** on foot and not fishing: offer it at the water's edge (call after the foot update) */
  offer() {
    const g = this.g;
    if (g.inCar || g.health <= 0 || g.story.cut || g.police.level > 0) return;
    const me = g.me;
    if (me.state === 'down' || me.vel.length() > 2.5 || g.groundY(me.pos.x, me.pos.z) < -2) return;
    const at = this.waterAhead();
    if (!at) return;
    g.hud.prompt(`<kbd>C</kbd>Fish${this.count ? ` · ${this.count} caught` : ''}`);
    if (g.input.hit('KeyC')) this.start(at);
  }

  private start(at: THREE.Vector3) {
    const g = this.g;
    this.spot.copy(at);
    this.heading = g.me.heading;
    this.deep = this.depthAround(at) > 0.8;
    this.state = 'cast';
    this.t = 0;
    g.arsenal.holster = true;
    g.audio.gun('whoosh', 0.4);
    g.hud.prompt(null);
  }

  /** how much of the water round the float is open water (for the deep-water fish) */
  private depthAround(at: THREE.Vector3) {
    let n = 0, w = 0;
    for (let a = 0; a < 8; a++) {
      const x = at.x + Math.sin(a) * 30, z = at.z + Math.cos(a) * 30;
      n++;
      if (this.g.groundY(x, z) < -2) w++;
    }
    return w / n;
  }

  private stop(msg?: string) {
    const g = this.g;
    this.state = 'idle';
    this.rod.visible = this.line.visible = this.bob.visible = false;
    this.ui.style.display = 'none';
    g.arsenal.holster = false;
    if (this.caught) {
      this.caught.removeFromParent();
      this.caught = null;
    }
    if (msg) g.hud.toast(msg, 3);
  }

  private pick(): { kind: Kind; lb: number } {
    const pool = KINDS.filter((k) => !k.deep || this.deep);
    const sum = pool.reduce((a, k) => a + k.weight * (this.deep && k.lb[1] > 30 ? 2 : 1), 0);
    let r = Math.random() * sum;
    let kind = pool[0];
    for (const k of pool) if ((r -= k.weight * (this.deep && k.lb[1] > 30 ? 2 : 1)) <= 0) {
      kind = k;
      break;
    }
    const lb = kind.lb[0] + (kind.lb[1] - kind.lb[0]) * Math.pow(Math.random(), 1.8);
    return { kind, lb: Math.round(lb * 10) / 10 };
  }

  /** fishing: he stands still with the rod; everything happens here (call instead of the foot update) */
  update(dt: number) {
    const g = this.g;
    const i = g.input;
    const me = g.me;
    this.t += dt;
    me.heading = this.heading;
    me.move(dt, new THREE.Vector2(), g.d.city.collide, g.groundY);
    // walking off, getting hurt, a car: it's over
    const quit = i.hit('KeyC') && this.state !== 'bite';
    if (g.health <= 0 || me.state === 'down' || (quit && this.state !== 'fight') || i.moveX !== 0 || i.moveY !== 0 || g.police.level > 0) {
      if (this.state === 'fight') g.hud.toast('You let it go.', 2);
      this.stop();
      return;
    }
    if (quit && this.state === 'fight') {
      this.stop('You cut the line.');
      return;
    }
    const reeling = i.mouse(0) || i.down('Space');
    if (this.state === 'cast') {
      if (this.t > 0.55) {
        this.state = 'wait';
        this.t = 0;
        this.biteIn = 2.5 + Math.random() * 7;
        g.fx.splash(this.spot, 0.5);
        g.audio.gun('splash', 0.5, 6);
      }
    } else if (this.state === 'wait') {
      if (this.t > this.biteIn) {
        this.state = 'bite';
        this.t = 0;
        this.fish = this.pick();
        g.fx.splash(this.spot, 0.8);
        g.audio.gun('splash', 0.8, 4);
        g.hud.toast('<b>Bite!</b> Click to strike', 1.3);
      }
    } else if (this.state === 'bite') {
      if (i.click(0) || i.hit('KeyC') || i.hit('Space')) {
        // hooked
        const p = this.fish!.kind.power;
        this.state = 'fight';
        this.t = 0;
        this.dist = this.spot.distanceTo(me.pos);
        this.tension = 0.25;
        this.overT = 0;
        this.runT = 0;
        this.nextRun = 0.6 + Math.random() * 1.5 / Math.max(0.3, p);
        this.ui.style.display = 'flex';
      } else if (this.t > 1.3) {
        this.state = 'wait';
        this.t = 0;
        this.biteIn = 3 + Math.random() * 6;
        g.hud.toast('Too slow. It took the bait.', 2);
      }
    } else if (this.state === 'fight') {
      const k = this.fish!.kind;
      const p = k.power * (0.75 + Math.min(0.6, this.fish!.lb / 120));
      // the fish runs now and then
      this.nextRun -= dt;
      if (this.runT > 0) this.runT -= dt;
      else if (this.nextRun <= 0) {
        this.runT = 0.6 + Math.random() * 1.4 * p;
        this.nextRun = this.runT + 1.2 + Math.random() * 3 / Math.max(0.4, p);
        g.fx.splash(this.spot, 0.7 + p * 0.5);
        g.audio.gun('splash', 0.5 + p * 0.3, 3);
      }
      const run = this.runT > 0;
      if (reeling) {
        this.dist -= (run ? 0.6 : 3.2 - p * 0.9) * dt;
        this.tension += (run ? 0.55 + p * 0.55 : 0.1 + p * 0.12) * dt;
        this.reelClick -= dt;
        if (this.reelClick <= 0) {
          this.reelClick = 0.06;
          g.audio.gun('reel', 1);
        }
      } else {
        this.tension -= 0.55 * dt;
        this.dist += (run ? 2.6 * p : 0.25) * dt;
      }
      this.tension = THREE.MathUtils.clamp(this.tension, 0, 1.05);
      this.overT = this.tension > 0.82 ? this.overT + dt : 0;
      // the float (and the fish under it) comes in along the line
      const toMe = new THREE.Vector3(me.pos.x - this.spot.x, 0, me.pos.z - this.spot.z);
      const L = toMe.length();
      if (L > 0.5) {
        const want = Math.max(0.6, this.dist);
        this.spot.x = me.pos.x - (toMe.x / L) * want + (run ? Math.sin(this.t * 7) * 0.05 : 0);
        this.spot.z = me.pos.z - (toMe.z / L) * want;
      }
      const els = this.ui.querySelectorAll('b');
      (els[0] as HTMLElement).style.height = `${Math.round(Math.min(1, this.tension) * 100)}%`;
      (els[1] as HTMLElement).style.width = `${Math.round(Math.min(1, this.dist / 30) * 100)}%`;
      (this.ui.querySelector('.n') as HTMLElement).textContent = run ? 'It runs!' : reeling ? 'Reeling…' : 'Fish on!';
      (this.ui.querySelector('.m') as HTMLElement).textContent = `${this.dist.toFixed(1)} m`;
      if (this.overT > 0.3) {
        this.stop('<b>Snap.</b> The line broke.');
        g.audio.gun('click', 1);
        return;
      }
      if (this.dist > 42) {
        this.stop('It took all your line. Gone.');
        return;
      }
      if (this.dist < 1.2 || (this.g.groundY(this.spot.x, this.spot.z) > -2 && this.dist < 4)) this.land();
    } else if (this.state === 'landed') {
      if (this.caught) {
        this.caught.rotation.z = Math.sin(this.t * 14) * 0.35 * Math.max(0, 1 - this.t / 2.5);
      }
      if (this.t > 2.6) {
        this.stop();
        // and cast again if he's still standing there
        const at = this.waterAhead();
        if (at && !i.moveX && !i.moveY) this.start(at);
      }
    }
    this.poseRod(dt);
  }

  private land() {
    const g = this.g;
    const f = this.fish!;
    this.state = 'landed';
    this.t = 0;
    this.ui.style.display = 'none';
    g.fx.splash(this.spot, 1.2);
    g.audio.gun('splash', 1, 2);
    const pay = Math.round(f.lb * f.kind.price);
    this.count++;
    const prev = this.best[f.kind.name] ?? 0;
    const record = !f.kind.junk && f.lb > prev;
    if (record) this.best[f.kind.name] = f.lb;
    if (f.kind.junk) g.hud.toast(`You landed… an <b>old boot</b>.`, 3);
    else {
      g.money += pay;
      g.audio.burst('cash', 0.7);
      g.hud.banner(`${f.lb.toFixed(1)} LB ${f.kind.name.toUpperCase()}`, `${record ? (prev ? 'A new best! ' : 'Your first! ') : ''}Sold at the dock · +$${pay}`, '#7cc6ff', 3.2);
    }
    try {
      localStorage.setItem(SAVE, JSON.stringify({ best: this.best, count: this.count }));
    } catch {
      /* private mode */
    }
    this.caught = fishMesh(f.kind, f.lb);
    g.d.scene.add(this.caught);
  }

  /** the rod in his hands, the line out to the float (or the fish hanging off it) */
  private poseRod(dt: number) {
    const g = this.g;
    const me = g.me;
    const P = me.person;
    this.rod.visible = true;
    const fwd = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
    // the rod's angle: back over the shoulder in the cast, up while it fights, down while it waits
    let lift = 0.45;
    if (this.state === 'cast') lift = this.t < 0.25 ? 0.45 + (this.t / 0.25) * 1.0 : 1.45 - ((this.t - 0.25) / 0.3) * 1.1;
    else if (this.state === 'fight') lift = 0.95 + (this.runT > 0 ? Math.sin(this.t * 18) * 0.05 : 0) - Math.min(0.3, this.tension * 0.3);
    else if (this.state === 'landed') lift = 1.15;
    else if (this.state === 'bite') lift = 0.55 + Math.sin(this.t * 30) * 0.03;
    const dir = fwd.clone().multiplyScalar(Math.cos(lift)).addScaledVector(up, Math.sin(lift)).normalize();
    const chest = me.pos.clone().add(new THREE.Vector3(0, 1.05, 0)).addScaledVector(fwd, 0.32).addScaledVector(right, 0.12);
    const side = new THREE.Vector3().crossVectors(up, dir).normalize();
    const rup = new THREE.Vector3().crossVectors(dir, side).normalize();
    this.rod.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, rup, dir));
    this.rod.position.copy(chest);
    this.rod.updateMatrixWorld(true);
    // hands: right on the reel seat, left further up the handle
    if (P.bones.Bip01_R_UpperArm) {
      const L = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(this.rod.quaternion);
      reach(P, 'R', new THREE.Vector3(-0.03, -0.03, 0.0).applyMatrix4(this.rod.matrixWorld), right);
      hold(P, 'R', L(0.8, 0, 0.6).normalize(), L(0, -1, 0), 1);
      reach(P, 'L', new THREE.Vector3(0.03, -0.03, -0.2).applyMatrix4(this.rod.matrixWorld), right.clone().negate());
      hold(P, 'L', L(-0.6, 0, 0.8).normalize(), L(0, -1, 0), 0.9);
    }
    const tip = this.tip.getWorldPosition(new THREE.Vector3());
    // the float bobs (and goes under when it bites)
    const t = performance.now() / 1000;
    let end = this.spot.clone();
    if (this.state === 'cast') {
      // flying out along an arc
      const k = Math.min(1, this.t / 0.55);
      end = tip.clone().lerp(this.spot, k);
      end.y += Math.sin(k * Math.PI) * 2.5;
    } else {
      end.y = SEA_Y + 0.03 + Math.sin(t * 2.2) * 0.02;
      if (this.state === 'bite') end.y -= 0.12 + Math.sin(this.t * 25) * 0.04;
      if (this.state === 'fight') end.y -= 0.06;
    }
    this.bob.visible = this.state !== 'landed';
    this.bob.position.copy(end);
    if (this.state === 'landed' && this.caught) {
      // hanging off the tip, kicking
      end = tip.clone().add(new THREE.Vector3(0, -0.45, 0));
      this.caught.position.copy(end).add(new THREE.Vector3(0, -0.08, 0));
      this.caught.rotation.y = this.heading + Math.PI / 2;
    }
    // the line: from the tip down to the float, a little sag when slack
    const sag = this.state === 'fight' ? 0.05 * (1 - this.tension) : this.state === 'landed' ? 0 : 0.35;
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < 16; k++) {
      const u = k / 15;
      const p = tip.clone().lerp(end, u);
      p.y -= Math.sin(u * Math.PI) * sag * tip.distanceTo(end) * 0.25;
      pos.setXYZ(k, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    this.line.visible = true;
    void dt;
  }
}

/** a fish of its kind, its length from its weight */
function fishMesh(k: Kind, lb: number): THREE.Group {
  const g = new THREE.Group();
  if (k.junk) {
    const leather = new THREE.MeshStandardMaterial({ color: k.col, roughness: 0.9 });
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.3), leather);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.12), leather);
    shaft.position.set(0, 0.13, -0.09);
    g.add(sole, shaft);
    g.rotation.x = Math.PI / 2;
    return g;
  }
  const len = THREE.MathUtils.clamp(0.28 * Math.cbrt(lb), 0.25, 2.1);
  const mat = new THREE.MeshStandardMaterial({ color: k.col, metalness: 0.35, roughness: 0.32 });
  const belly = new THREE.MeshStandardMaterial({ color: k.belly, metalness: 0.25, roughness: 0.38 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), mat);
  body.scale.set(len, len * 0.27, len * 0.12);
  const under = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), belly);
  under.scale.copy(body.scale).multiplyScalar(0.98);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(len * 0.16, len * 0.24, 4), mat);
  tail.rotation.z = Math.PI / 2;
  tail.scale.z = 0.15;
  tail.position.x = -len * 0.55;
  const fin = new THREE.Mesh(new THREE.ConeGeometry(len * 0.1, len * 0.18, 3), mat);
  fin.position.set(len * 0.02, len * 0.15, 0);
  fin.scale.z = 0.15;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(len * 0.025, 8, 6), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.1 }));
  eye.position.set(len * 0.38, len * 0.04, len * 0.05);
  g.add(body, under, tail, fin, eye);
  // hung by the mouth: nose up
  const hang = new THREE.Group();
  g.rotation.z = Math.PI / 2;
  g.position.y = -len * 0.45;
  hang.add(g);
  hang.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
  return hang;
}
