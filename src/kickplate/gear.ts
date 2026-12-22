import * as THREE from 'three';
import { armMat, mat, type ArmPart } from './look.ts';
import type { Boost, Ev, Match, What } from './match.ts';
import type { Panel, V3 } from './panels.ts';
import type { Space } from './space.ts';

/**
 * Everything in the match that is not a person: the two safes and the drill on one of them, the rovers driving about, and
 * whatever has been thrown, stuck to a wall or stood on the floor. All of it was modelled in Blender (blend/gear.py).
 */
const MODEL: Partial<Record<What, string>> = { charge: 'charge', pop: 'pop', lance: 'lance', eye: 'eye', gas: 'can', frag: 'frag', stun: 'stun', puck: 'puck', barb: 'barb', jam: 'jam', trap: 'trap', cover: 'cover', cam: 'cam' };

/** the colour of what is in a power-up's case */
export const GLOW: Record<Boost, [number, number, number]> = { rage: [1, 0.16, 0.08], fleet: [0.16, 0.75, 1], plate: [0.3, 1, 0.35], blast: [1, 0.55, 0.08], sight: [0.75, 0.35, 1] };

export class Gear {
  private readonly parts: Map<string, ArmPart>;
  private readonly m = armMat(false);
  private readonly scene: THREE.Object3D;
  private readonly s: Space;
  private readonly things = new Map<number, THREE.Object3D>();
  private readonly rovers = new Map<number, THREE.Group>();
  private readonly safes: THREE.Object3D[];
  private readonly drill = new THREE.Group();
  private readonly bit: THREE.Object3D;
  private readonly beam = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.25, 0.12), transparent: true, opacity: 0.7, depthWrite: false });
  private readonly lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 1.2, 0.5) });
  private readonly team = [new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.7, 4.2) }), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.6, 1.1, 0.4) })];
  readonly reader: THREE.Mesh;
  private readonly tins = new Map<number, THREE.Group>();
  readonly glass: THREE.Mesh;
  private readonly pen: CanvasRenderingContext2D;
  private readonly shown: THREE.CanvasTexture;
  private penT = 0;

  constructor(parts: Map<string, ArmPart>, s: Space, scene: THREE.Object3D) {
    this.parts = parts;
    this.s = s;
    this.scene = scene;
    this.safes = [this.mesh('safe'), this.mesh('safe')];
    this.bit = this.mesh('drill_bit');
    const pivot = new THREE.Group();
    // (it turns about its own middle, which is not the model's)
    this.bit.position.y = -0.42;
    pivot.position.y = 0.42;
    pivot.add(this.bit);
    this.drill.add(this.mesh('drill'), pivot);
    this.reader = this.mesh('reader');
    const c = document.createElement('canvas');
    c.width = 216; c.height = 148;
    this.pen = c.getContext('2d')!;
    this.shown = new THREE.CanvasTexture(c);
    this.shown.colorSpace = THREE.SRGBColorSpace;
    this.glass = new THREE.Mesh(new THREE.PlaneGeometry(0.104, 0.071).rotateY(Math.PI).translate(0, 0.08, -0.0156), new THREE.MeshBasicMaterial({ map: this.shown }));
    this.glass.frustumCulled = false;
    this.reader.add(this.glass);
    for (const o of [...this.safes, this.drill]) { o.visible = false; scene.add(o); }
  }
  mesh(name: string) { const q = new THREE.Mesh(this.parts.get(name)!.geo, this.m); q.castShadow = q.receiveShadow = true; return q; }

  /** which way a safe's door looks: down the longest clear way there is. The same on every machine, as the building is */
  private facing(c: V3) {
    let best = 0, far = 0;
    for (let k = 0; k < 4; k++) { const y = (k * Math.PI) / 2, t = this.s.ray({ x: c.x + Math.sin(y) * 0.4, y: c.y + 0.5, z: c.z + Math.cos(y) * 0.4 }, { x: Math.sin(y), y: 0, z: Math.cos(y) }, 9)?.t ?? 9; if (t > far + 0.05) { far = t; best = y; } }
    return best;
  }
  /** a round begins: the safes where they stand, the building's cameras up, nothing else */
  lay(m: Match) {
    this.clear();
    for (const q of m.picks) this.tin(q.n, q.kind, q.p);
    m.safes.forEach((c, i) => { const o = this.safes[i]; o.position.set(c.x, c.y, c.z); o.rotation.y = this.facing(c); o.visible = true; });
    for (const t of m.things) if (t.what === 'cam') { const g = this.mesh('cam'); g.position.set(t.p.x - Math.sin(t.u!) * -0.12, t.p.y + 0.04, t.p.z - Math.cos(t.u!) * -0.12); g.rotation.y = t.u! + Math.PI; this.put(t.n, g); }
  }
  /** a power-up, standing where it can be walked into: its case, a band and a pool of light in its colour */
  tin(n: number, kind: Boost, p: V3) {
    const g = new THREE.Group(), c = new THREE.Color(...GLOW[kind]), b = new THREE.Mesh(new THREE.BoxGeometry(0.432, 0.024, 0.272).translate(0, 0.166, 0), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2.6) }));
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.62, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, map: this.soft(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const q = new THREE.Group(); q.name = 'case'; q.add(this.mesh('tin'), b);
    pool.position.y = 0.025;
    g.add(q, pool);
    g.position.set(p.x, p.y, p.z);
    this.tins.set(n, g);
    this.scene.add(g);
  }
  untin(n: number) { const g = this.tins.get(n); if (!g) return; this.scene.remove(g); this.tins.delete(n); g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material !== this.m) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
  private softT: THREE.Texture | null = null;
  private soft() {
    if (this.softT) return this.softT;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#777'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (this.softT = new THREE.CanvasTexture(c));
  }
  clear() {
    for (const n of [...this.tins.keys()]) this.untin(n);
    for (const n of [...this.things.keys()]) this.gone(n);
    for (const o of [...this.safes, this.drill, ...this.rovers.values()]) o.visible = false;
  }
  private put(n: number, o: THREE.Object3D) { this.gone(n); this.things.set(n, o); this.scene.add(o); }
  gone(n: number) { const o = this.things.get(n); if (o) this.scene.remove(o); this.things.delete(n); }

  add(e: Extract<Ev, { t: 'thing' }>, m: Match) {
    if (e.what === 'gone') return this.gone(e.n);
    const g = new THREE.Group(), name = MODEL[e.what], side = m.actors[e.id].team;
    if (e.what === 'snag' || e.what === 'trap') {
      const q = e.q!, l = Math.hypot(q.x - e.p.x, q.y - e.p.y, q.z - e.p.z), trap = e.what === 'trap';
      const w = new THREE.Mesh(new THREE.CylinderGeometry(trap ? 0.0022 : 0.003, trap ? 0.0022 : 0.003, l, 5).rotateX(Math.PI / 2).translate(0, 0, l / 2), trap ? this.beam : mat({ color: 0xb8b5a8, roughness: 0.4, metalness: 0.6 }));
      g.add(w);
      if (trap) g.add(this.mesh('trap')); else for (let k = 1; k < 4; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 12), mat({ color: 0x9a8f7a, roughness: 0.4, metalness: 0.6 })); c.position.set(0, -0.045, (l * k) / 4); g.add(c); }
      g.position.set(e.p.x, e.p.y, e.p.z);
      g.lookAt(q.x, q.y, q.z);
      return this.put(e.n, g);
    }
    g.add(this.mesh(name!));
    g.position.set(e.p.x, e.p.y, e.p.z);
    if (e.what === 'charge' || e.what === 'pop' || e.what === 'lance') {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.012), this.lamp);
      l.position.set(0.034, 0.018, 0.05);
      l.name = 'blink';
      g.add(l);
      this.against(g, e.p, e.panel === undefined ? undefined : m.s.b.panels.all[e.panel]);
    } else if (e.what === 'cover') g.rotation.y = e.q!.x < e.q!.z ? (m.actors[e.id].b.x < e.p.x ? Math.PI / 2 : -Math.PI / 2) : m.actors[e.id].b.z < e.p.z ? 0 : Math.PI;
    else if (e.what === 'jam' || e.what === 'barb') g.rotation.y = m.actors[e.id].yaw + (e.what === 'jam' ? Math.PI : 0);
    if (['jam', 'puck', 'eye'].includes(e.what)) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), this.team[side]); l.position.set(e.what === 'jam' ? 0.066 : 0.012, e.what === 'jam' ? 0.14 : e.what === 'eye' ? 0.02 : -0.018, e.what === 'jam' ? 0.078 : e.what === 'eye' ? 0.054 : 0.035); g.add(l); }
    this.put(e.n, g);
  }
  /** flat on a wall, a floor or a boarded door, its face to whoever put it there */
  private against(g: THREE.Object3D, p: V3, w?: Panel) {
    if (w?.ax === 1) { g.rotation.x = -Math.PI / 2 * (p.y > w.c ? 1 : -1); return; }
    const o = w ? null : this.s.boards.find((q) => Math.hypot((q.o.ax === 0 ? q.o.c : (q.o.u0 + q.o.u1) / 2) - p.x, (q.o.ax === 0 ? (q.o.u0 + q.o.u1) / 2 : q.o.c) - p.z) < 0.4)?.o;
    const ax = w?.ax ?? o?.ax ?? 0, s = Math.sign((ax === 0 ? p.x : p.z) - (w?.c ?? o?.c ?? 0)) || 1;
    g.rotation.y = ax === 0 ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI;
  }

  /** what the reader shows: the ground in front of them, and a beating dot for every heart in it (right and forward, metres) */
  read(dt: number, hearts: [number, number][]) {
    if ((this.penT -= dt) > 0) return;
    this.penT = 0.06;
    const x = this.pen, W = 216, H = 148, t = performance.now() / 1000, k = 11.2;
    x.fillStyle = '#04120e'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(90,240,170,.35)'; x.lineWidth = 1.5;
    for (const r of [4, 8, 12]) { x.beginPath(); x.arc(W / 2, H - 8, r * k, Math.PI * 1.17, Math.PI * 1.83); x.stroke(); }
    const sweep = (t * 0.9) % 1;
    x.strokeStyle = `rgba(120,255,190,${0.8 * (1 - sweep)})`; x.beginPath(); x.arc(W / 2, H - 8, sweep * 12 * k, Math.PI * 1.17, Math.PI * 1.83); x.stroke();
    for (const [r, f] of hearts) { const b = 5 + 4 * Math.max(0, Math.sin(t * 7.5)) ** 3; x.fillStyle = '#ff6a45'; x.beginPath(); x.arc(W / 2 + r * k, H - 8 - f * k, b, 0, 6.3); x.fill(); }
    this.shown.needsUpdate = true;
  }

  /** sparks: called where the drill or a lance is throwing them */
  update(dt: number, m: Match, mine: number, sparks: (p: V3, n: V3, k: number) => void) {
    const t = performance.now() / 1000;
    this.lamp.color.setRGB(9, 1.2, 0.5).multiplyScalar(Math.sin(t * 16) > 0 ? 1 : 0.1);
    for (const q of m.things) {
      const g = this.things.get(q.n);
      if (!g) continue;
      if (q.v) { g.position.set(q.p.x, q.p.y, q.p.z); g.rotation.x += dt * 9; g.rotation.z += dt * 5; }
      else if (q.what === 'eye' || q.what === 'puck') { g.position.set(q.p.x - (q.q?.x ?? 0) * 0.04, q.p.y - (q.q?.y ?? 0) * 0.04, q.p.z - (q.q?.z ?? 0) * 0.04); if (q.q) g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(q.q.x, q.q.y, q.q.z)); }
      else if (q.what === 'frag' || q.what === 'stun' || q.what === 'gas') { g.position.set(q.p.x, q.p.y, q.p.z); g.rotation.x = 0; g.rotation.z = Math.PI / 2; }
      else if (q.what === 'lance' && q.t > 0.5) { const e = new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 0.4, (Math.random() - 0.5) * 1.2, 0.05).applyQuaternion(g.quaternion).add(g.position), n = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion); sparks(e, n, 3); }
    }
    for (const a of m.actors) {
      const v = a.rover;
      let g = this.rovers.get(a.id);
      if (!v?.on || a.id === mine) { if (g) g.visible = false; continue; }
      if (!g) {
        g = new THREE.Group();
        g.add(this.mesh('rover'));
        for (const x of [-0.071, 0.071]) for (const z of [-0.068, 0.068]) { const w = this.mesh('rover_wheel'); w.position.set(x, 0.044, z); w.name = 'wheel'; g.add(w); }
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), this.team[a.team]);
        l.position.set(-0.036, 0.23, -0.092);
        g.add(l);
        this.rovers.set(a.id, g);
        this.scene.add(g);
      }
      g.visible = true;
      g.position.lerp(new THREE.Vector3(v.b.x, v.b.y, v.b.z), g.position.distanceToSquared(new THREE.Vector3(v.b.x, v.b.y, v.b.z)) > 1 ? 1 : 1 - Math.exp(-dt * 22));
      g.rotation.y = v.yaw + Math.PI;
      const run = Math.hypot(v.b.vx, v.b.vz) * dt * 22;
      for (const w of g.children) if (w.name === 'wheel') w.rotation.x += run;
    }
    for (const g of this.tins.values()) { const q = g.children[0]; q.rotation.y = t * 1.4; q.position.y = 0.16 + Math.sin(t * 2.4 + g.position.x) * 0.05; }
    const on = m.drill.on;
    this.drill.visible = on >= 0;
    if (on >= 0) {
      const s = this.safes[on], live = m.phase === 'live';
      this.drill.position.copy(s.position);
      this.drill.rotation.y = (m.drill.side * Math.PI) / 2;
      if (live) {
        this.bit.parent!.rotation.z += dt * 34;
        this.drill.position.y += Math.sin(t * 90) * 0.0007;
        const n = new THREE.Vector3(0, 0, 1).applyQuaternion(this.drill.quaternion);
        if (Math.random() < dt * 26) sparks(new THREE.Vector3(0, 0.42, 0.3).applyQuaternion(this.drill.quaternion).add(s.position), n, 2);
      }
    }
  }
  /** where the drill's noise comes from */
  drillAt(): V3 | null { return this.drill.visible ? { x: this.drill.position.x, y: this.drill.position.y + 0.42, z: this.drill.position.z } : null; }
}
