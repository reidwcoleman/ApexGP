import * as THREE from 'three';
import type { Game } from './game';
import type { Vehicle } from '../entities/vehicle';
import type { Human } from '../entities/human';
import type { Blip } from '../ui/hud';
import { rng, onRoad, REGIONS, SEA_Y } from '../world/map';
import { CREWS, TURFS } from './gangs';
import { makeKitMaterial } from '../render/kitMaterial';

/**
 * The fun layer on top of the open world:
 *  - the full-screen map (M) with a click-to-set waypoint and a GPS route on the radar
 *  - stunt ramps: slow motion in the air, cash for the jump, a bonus the first time per ramp
 *  - driving combos: drifts, near misses, air and oncoming lanes chain into a cash multiplier
 *  - wrecks burn and then explode (and set off whatever is parked next to them)
 *  - speedboats at the marina, the beach, the port and Coquina Key
 *  - 30 plastic flamingos hidden around the county
 *  - six street races against three rivals, with best times
 */

/** the bits of the game this layer reaches into (they are private there) */
interface Priv {
  me: Human;
  camYaw: number;
  shake: number;
  markerOn: boolean;
  markerPos: THREE.Vector3;
  raceState: unknown;
  health: number;
  money: number;
  parked: Vehicle[];
  save(): void;
  hurt(n: number, from?: THREE.Vector3): void;
}

interface Boat {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  side: number;
  yawRate: number;
  throttle: number;
  steer: number;
  bob: number;
  readonly meta: { L: number };
  readonly home: { x: number; z: number; yaw: number };
}

interface RaceDef {
  id: string;
  name: string;
  start: { x: number; z: number; yaw: number };
  via: [number, number][];
  par: number;
}

const RACES: RaceDef[] = [
  { id: 'overseas', name: 'Overseas Run', start: { x: 500, z: 420, yaw: 0 }, via: [[500, 1600], [780, 1600], [780, 1880], [400, 1880], [400, 1740]], par: 95 },
  { id: 'runway', name: 'Runway Rush', start: { x: -640, z: -1060, yaw: Math.PI }, via: [[-640, -1120], [-655, -1480], [-640, -1567], [110, -1567], [110, -1330], [140, -1120], [140, -892]], par: 70 },
  { id: 'glades', name: 'Glades Dash', start: { x: -700, z: 0, yaw: -Math.PI / 2 }, via: [[-1600, 0], [-1600, -520], [-1200, -600], [-1200, 448], [-640, 448]], par: 110 },
  { id: 'downtown', name: 'Downtown Loop', start: { x: 40, z: -150, yaw: Math.PI }, via: [[40, -556], [-290, -556], [-290, -112], [40, -112]], par: 70 },
  { id: 'grove', name: 'Grove Getaway', start: { x: -70, z: 640, yaw: 0 }, via: [[-70, 672], [-640, 672], [-640, 1456], [140, 1456], [140, 1008], [-180, 1008]], par: 120 },
  { id: 'causeway', name: 'Causeway Circuit', start: { x: 140, z: -380, yaw: 0 }, via: [[140, -336], [410, -336], [410, 336], [140, 336], [140, -224]], par: 95 },
];

const BOAT_SPOTS = [
  { x: 210, z: 31.5, yaw: Math.PI / 2 },
  { x: 735, z: -120, yaw: Math.PI / 2 },
  { x: 182, z: -940, yaw: Math.PI / 2 },
  { x: 368, z: 1700, yaw: -Math.PI / 2 },
];

const SAVE = 'saltwater.extras.v1';

export class Extras {
  private p: Priv;
  /** game time runs at this rate (slow motion in the air) */
  timeScale = 1;
  private slowWant = 1;
  // ---- map + GPS
  mapOpen = false;
  waypoint: { x: number; z: number } | null = null;
  route: { x: number; z: number }[] | null = null;
  private routeT = 0;
  private routeTo: { x: number; z: number } | null = null;
  private mapEl: HTMLDivElement | null = null;
  // ---- stunts
  private jump: { ramp: number; from: THREE.Vector3; peak: number } | null = null;
  readonly stunts = new Set<number>();
  // ---- combos
  private combo = { pts: 0, mult: 1, t: 0, kinds: new Set<string>(), last: '' };
  private near = new Map<Vehicle, { min: number; rel: number }>();
  private comboEl: HTMLDivElement;
  // ---- wrecks
  private burn = new Map<Vehicle, number>();
  private blown = new Set<Vehicle>();
  // ---- flamingos
  private flamingos: { x: number; z: number; y: number; mesh: THREE.Object3D; beam: THREE.Mesh }[] = [];
  readonly found = new Set<number>();
  // ---- boats
  readonly boats: Boat[] = [];
  ride: Boat | null = null;
  // ---- races
  private run: { def: RaceDef; pts: { x: number; z: number }[]; k: number; t: number; count: number; rivals: { racers: Vehicle[]; done(): boolean; cleanup(): void } | null; held: unknown; finished: number; over: number } | null = null;
  readonly best: Record<string, number> = {};
  private ring: THREE.Mesh;
  private ring2: THREE.Mesh;
  private startRings: THREE.Mesh[] = [];

  constructor(readonly g: Game) {
    this.p = g as unknown as Priv;
    this.load();
    const scene = g.d.scene;
    // HUD: the combo counter
    const st = document.createElement('style');
    st.textContent = `
      .sw-combo { position: absolute; left: 50%; top: 74px; transform: translateX(-50%); text-align: center; opacity: 0; transition: opacity .25s; text-shadow: 0 3px 0 rgba(0,0,0,.45), 0 0 18px rgba(0,0,0,.4); }
      .sw-combo.on { opacity: 1; }
      .sw-combo .n { font: 900 46px/1 'Bungee', 'Barlow', sans-serif; color: #fff; }
      .sw-combo .m { font: 900 30px/1 'Bungee', 'Barlow', sans-serif; color: #ffd166; margin-left: 10px; }
      .sw-combo .k { margin-top: 4px; font: 800 14px/1 'Barlow', sans-serif; letter-spacing: .28em; color: #7cf; }
      .sw-combo .cash { font: 900 30px/1 'Bungee', 'Barlow', sans-serif; color: #9dffb0; }
      .sw-combo .lost { font: 900 30px/1 'Bungee', 'Barlow', sans-serif; color: #ff6b6b; }
      .sw-map { position: fixed; inset: 0; z-index: 18; background: #0d3642; cursor: crosshair; font-family: 'Barlow', sans-serif; color: #fff; }
      .sw-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
      .sw-map .side { position: absolute; right: 24px; top: 24px; width: 270px; padding: 16px 18px; border-radius: 14px; background: rgba(8,14,20,.72); font: 500 14px/1.7 'Barlow', sans-serif; pointer-events: none; }
      .sw-map .side h3 { margin: 0 0 6px; font: 900 26px/1 'Bungee', 'Barlow', sans-serif; letter-spacing: .02em; }
      .sw-map .side i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 8px; vertical-align: -1px; border: 2px solid #111; }
      .sw-map .side .tip { margin-top: 10px; opacity: .75; font-size: 13px; line-height: 1.5; }
    `;
    document.head.appendChild(st);
    this.comboEl = document.createElement('div');
    this.comboEl.className = 'sw-combo';
    g.hud.root.appendChild(this.comboEl);
    // checkpoint rings
    const rm = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.ring = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 7, 48, 1, true), rm(0x55ccff, 0.4));
    this.ring2 = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 4, 32, 1, true), rm(0x55ccff, 0.18));
    this.ring.visible = this.ring2.visible = false;
    scene.add(this.ring, this.ring2);
    for (const r of RACES) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 3, 40, 1, true), rm(0x55ccff, 0.35));
      m.position.set(r.start.x, 1.5, r.start.z);
      scene.add(m);
      this.startRings.push(m);
    }
    this.placeFlamingos();
    this.placeBoats();
  }

  // ------------------------------------------------------------------- save
  private load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? '{}');
      if (this.g.d.params.has('fresh')) return;
      for (const k of s.stunts ?? []) this.stunts.add(k);
      for (const k of s.found ?? []) this.found.add(k);
      Object.assign(this.best, s.best ?? {});
    } catch {
      /* a fresh start */
    }
  }
  save() {
    try {
      localStorage.setItem(SAVE, JSON.stringify({ stunts: [...this.stunts], found: [...this.found], best: this.best }));
    } catch {
      /* storage full or blocked */
    }
  }

  private cash(n: number) {
    this.p.money += n;
    this.g.audio.burst('cash', 0.7);
  }

  // ------------------------------------------------------------------- per frame
  /** realDt: wall time; dt: game time (slowed in the air) */
  update(realDt: number, dt: number) {
    const g = this.g;
    const v = g.inCar;
    // slow motion eases in and out
    this.timeScale += (this.slowWant - this.timeScale) * Math.min(1, realDt * 6);
    this.slowWant = 1;
    if (v && !g.story.cut) {
      this.stuntUpdate(v);
      this.comboUpdate(v, dt);
    } else if (this.combo.pts > 0) this.bank();
    this.comboTick(realDt);
    this.wrecks(dt);
    this.flamingoUpdate(dt);
    this.boatsIdle(dt);
    this.raceUpdate(dt);
    this.gps(realDt);
  }

  // ------------------------------------------------------------------- stunts
  private stuntUpdate(v: Vehicle) {
    const city = this.g.d.city;
    if (v.airborne && !this.jump) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const r = city.rampAt(v.takeoff.x - fx * 1.2, v.takeoff.z - fz * 1.2) ?? city.rampAt(v.takeoff.x, v.takeoff.z);
      this.jump = { ramp: r ? city.map.ramps.indexOf(r.ramp) : -1, from: v.takeoff.clone(), peak: 0 };
    }
    const j = this.jump;
    if (!j) return;
    j.peak = Math.max(j.peak, v.pos.y - Math.max(0, city.map.heightAt(v.pos.x, v.pos.z)));
    // the ramp jumps go into slow motion over the top
    if (v.airborne && j.ramp >= 0 && v.air > 0.22 && v.air < 1.15 && v.speed > 14) this.slowWant = 0.4;
    if (v.airborne) return;
    this.jump = null;
    const dist = Math.hypot(v.pos.x - j.from.x, v.pos.z - j.from.z);
    if (v.air < 0.8 || dist < 14) return;
    if (v.sinking > 0 || v.health <= 0) {
      this.g.hud.banner('STUNT FAILED', `${Math.round(dist)} m into the drink`, '#ff6b6b', 3);
      return;
    }
    const pay = Math.round(40 + dist * 6 + j.peak * 25);
    let sub = `${Math.round(dist)} m · ${v.air.toFixed(1)} s air · ${j.peak.toFixed(1)} m high · +$${pay}`;
    let bonus = 0;
    if (j.ramp >= 0 && !this.stunts.has(j.ramp)) {
      this.stunts.add(j.ramp);
      bonus = 750;
      sub = `Unique stunt jump ${this.stunts.size} of ${city.map.ramps.length} · ` + sub;
      if (this.stunts.size === city.map.ramps.length) {
        bonus += 10000;
        this.g.hud.toast('Every stunt jump in Coral Bay! <b>+$10,000</b>', 7);
      }
      this.save();
    }
    this.g.hud.banner(j.ramp >= 0 ? 'STUNT JUMP' : 'BIG AIR', sub, '#7cf', 3.2);
    this.cash(pay + bonus);
    this.p.shake = Math.max(this.p.shake, 0.25);
  }

  // ------------------------------------------------------------------- combos
  private event(kind: string, pts: number, bump: boolean) {
    const c = this.combo;
    if (!c.kinds.has(kind) || bump) {
      c.kinds.add(kind);
      c.mult = Math.min(10, c.mult + 1);
    }
    c.pts += pts;
    c.t = 2.4;
    c.last = kind;
  }

  private comboUpdate(v: Vehicle, dt: number) {
    if (v.impact > 6 && this.combo.pts > 0) {
      this.combo.pts = 0;
      this.combo.mult = 1;
      this.combo.kinds.clear();
      this.combo.t = 0;
      this.comboEl.innerHTML = '<div class="lost">CRASHED</div>';
      this.comboEl.classList.add('on');
      this.comboFade = 1.4;
      return;
    }
    if (v.speed < 8) return;
    if (v.slip > 0.42 && !v.airborne) this.event('DRIFT', v.speed * v.slip * dt * 14, false);
    if (v.airborne && v.air > 0.3) this.event('AIR', 90 * dt, false);
    // oncoming: right-hand traffic, so the wrong half of the road at speed
    const rd = this.g.d.city.map.roadAt(v.pos.x, v.pos.z);
    if (rd && v.speed > 14 && !v.airborne) {
      const len = Math.hypot(rd.x1 - rd.x0, rd.z1 - rd.z0) || 1, side = onRoad(rd, v.pos.x, v.pos.z).off;
      if (Math.abs(side) > rd.median / 2 + 0.5) {
        const legal = side > 0 ? -1 : 1;
        const along = (v.vel.x * (rd.x1 - rd.x0) + v.vel.y * (rd.z1 - rd.z0)) / len;
        if (along * legal < -10) this.event('ONCOMING', v.speed * dt * 5, false);
      }
    }
    // near misses: closest pass of each car nearby, without touching it
    for (const o of this.g.traffic.cars) {
      const d = Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z);
      const n = this.near.get(o);
      if (d < 9) {
        const rel = Math.hypot(o.vel.x - v.vel.x, o.vel.y - v.vel.y);
        if (!n) this.near.set(o, { min: d, rel });
        else {
          n.min = Math.min(n.min, d);
          n.rel = Math.max(n.rel, rel);
        }
      } else if (n) {
        this.near.delete(o);
        const clear = n.min - (v.halfW + o.halfW);
        if (clear < 1.3 && n.rel > 11 && v.wreckT > 0.6) this.event('NEAR MISS', 250 + n.rel * 10, true);
      }
    }
    if (this.near.size > 40) this.near.clear();
  }

  private comboFade = 0;
  private comboShow = 0;
  private comboTick(dt: number) {
    const c = this.combo;
    if (c.pts > 0) {
      c.t -= dt;
      // (ten times a second is plenty for a number running up)
      if ((this.comboShow -= dt) <= 0) {
        this.comboShow = 0.1;
        this.comboEl.innerHTML = `<span class="n">${Math.round(c.pts).toLocaleString()}</span><span class="m">×${c.mult}</span><div class="k">${c.last}</div>`;
      }
      this.comboEl.classList.add('on');
      if (c.t <= 0) this.bank();
    } else if (this.comboFade > 0) {
      this.comboFade -= dt;
      if (this.comboFade <= 0) this.comboEl.classList.remove('on');
    }
  }

  private bank() {
    const c = this.combo;
    const n = Math.round((c.pts * c.mult) / 25);
    if (n > 0) {
      this.cash(n);
      this.comboEl.innerHTML = `<div class="cash">+$${n.toLocaleString()}</div>`;
      this.comboFade = 1.6;
    } else this.comboEl.classList.remove('on');
    c.pts = 0;
    c.mult = 1;
    c.kinds.clear();
    c.t = 0;
  }

  // ------------------------------------------------------------------- wrecks burn, then blow
  private wrecks(dt: number) {
    const g = this.g;
    for (const v of g.allVehicles) {
      if (v.health > 0 || this.blown.has(v)) continue;
      if (v.sinking > 0) {
        this.blown.add(v);
        continue;
      }
      const t = (this.burn.get(v) ?? 0) + dt;
      this.burn.set(v, t);
      if (t < dt * 1.5 && v === g.inCar) g.hud.toast('She is on fire. <b>Get out!</b>', 3);
      if (v !== g.inCar && v.pos.distanceTo(g.focus) < 160) {
        const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
        g.fx.fire(new THREE.Vector3(v.pos.x + fx * v.halfL * 0.6, v.pos.y + 0.9, v.pos.z + fz * v.halfL * 0.6));
        if (Math.random() < 0.5) g.fx.smoke(new THREE.Vector3(v.pos.x, v.pos.y + 1.4, v.pos.z), 0.9);
      }
      if (t > 4.2) this.explode(v);
    }
    // forget the cars that are gone
    if (this.burn.size > 60) for (const v of this.burn.keys()) if (!g.allVehicles.includes(v)) this.burn.delete(v);
  }

  /** set a wreck off now (a rocket, a grenade, a chain of them): once only */
  blowUp(v: Vehicle) {
    if (this.blown.has(v)) return;
    v.health = 0;
    this.explode(v);
  }

  explode(v: Vehicle) {
    const g = this.g;
    this.blown.add(v);
    this.burn.delete(v);
    g.market.wreck(v.pos.x);
    const at = v.pos.clone().setY(v.pos.y + 0.8);
    g.fx.explode(at);
    const d = at.distanceTo(g.d.camera.position);
    g.audio.burst('boom', 1, d * 0.5);
    g.audio.burst('glass', 0.6, d * 0.5);
    this.p.shake = Math.max(this.p.shake, Math.max(0, 0.9 - d / 80));
    // the car jumps
    v.vy = 6 + Math.random() * 3;
    v.airborne = true;
    v.air = 0;
    v.takeoff.copy(v.pos);
    v.yawRate += (Math.random() - 0.5) * 3;
    v.vel.x += (Math.random() - 0.5) * 3;
    v.vel.y += (Math.random() - 0.5) * 3;
    if (!this.p.parked.includes(v) && !g.traffic.cars.includes(v) && v !== g.inCar) this.p.parked.push(v);
    // the blast: cars nearby catch it, people go flying
    const R = 9;
    for (const o of g.allVehicles) {
      if (o === v) continue;
      const dd = o.pos.distanceTo(v.pos);
      if (dd > R) continue;
      o.damage(1400 * (1 - dd / R));
      const k = (1 - dd / R) * 7;
      o.vel.x += ((o.pos.x - v.pos.x) / (dd || 1)) * k;
      o.vel.y += ((o.pos.z - v.pos.z) / (dd || 1)) * k;
    }
    const people: Human[] = [...g.peds.list, ...g.story.gangHumans, ...g.gangs.humans];
    for (const h of people) {
      const dd = Math.hypot(h.pos.x - v.pos.x, h.pos.z - v.pos.z);
      if (dd > R + 2 || !h.alive) continue;
      h.knock((h.pos.x - v.pos.x) / (dd || 1), (h.pos.z - v.pos.z) / (dd || 1), 2.2, dd < 6);
      if (dd < 6) g.gore.blast(h, at, 1 - dd / 7);
    }
    if (g.inCar === v) this.p.hurt(250, at);
    else {
      const me = g.player.pos;
      const dd = Math.hypot(me.x - v.pos.x, me.z - v.pos.z);
      if (dd < R + 3) this.p.hurt(g.inCar ? 25 * (1 - dd / (R + 3)) : 110 * (1 - dd / (R + 3)), at);
      if (!g.inCar && dd < R + 3 && this.p.health > 0) this.p.me.knock((me.x - v.pos.x) / (dd || 1), (me.z - v.pos.z) / (dd || 1), 1.6);
    }
  }

  // ------------------------------------------------------------------- flamingos
  private placeFlamingos() {
    const g = this.g;
    const city = g.d.city;
    const map = city.map;
    const ko = city.kits.props.objects.get('flamingo');
    const R = rng(4242);
    const spots: { x: number; z: number }[] = [];
    const regs: [{ x0: number; x1: number; z0: number; z1: number }, number][] = [[REGIONS.MAIN, 6], [REGIONS.ISLAND, 4], [REGIONS.NORTH, 5], [REGIONS.SOUTH, 6], [REGIONS.GLADES, 5], [REGIONS.KEY, 4], [REGIONS.SUR, 4]];
    for (const [reg, n] of regs) {
      let got = 0;
      for (let tries = 0; tries < 900 && got < n; tries++) {
        const x = reg.x0 + R() * (reg.x1 - reg.x0), z = reg.z0 + R() * (reg.z1 - reg.z0);
        if (!map.isLand(x, z) || map.heightAt(x, z) < 0 || map.roadAt(x, z)) continue;
        if (city.collide.near(x, z, 3).length) continue;
        if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 90)) continue;
        if (map.rects.some((q) => q.kind === 'apron' && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) && R() < 0.8) continue;
        spots.push({ x, z });
        got++;
      }
    }
    const mat = ko ? makeKitMaterial({ albedo: g.d.tex.albedo, normal: g.d.tex.normal, ao: ko.ao, instanced: false, grime: false }) : new THREE.MeshStandardMaterial({ color: 0xff5d8f });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff5d8f, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beamGeo = new THREE.CylinderGeometry(0.35, 0.9, 26, 16, 1, true);
    beamGeo.translate(0, 13, 0);
    spots.forEach((s, i) => {
      const mesh: THREE.Object3D = ko ? new THREE.Mesh(ko.geometry, mat) : new THREE.Mesh(new THREE.ConeGeometry(0.3, 1, 8), mat);
      mesh.scale.setScalar(1.8);
      const y = Math.max(0, map.heightAt(s.x, s.z));
      mesh.position.set(s.x, y, s.z);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(s.x, y, s.z);
      const found = this.found.has(i);
      mesh.visible = beam.visible = !found;
      g.d.scene.add(mesh, beam);
      this.flamingos.push({ x: s.x, z: s.z, y, mesh, beam });
    });
  }

  private flamingoUpdate(dt: number) {
    const P = this.g.player.pos;
    const t = performance.now() / 1000;
    this.flamingos.forEach((f, i) => {
      if (this.found.has(i)) return;
      const d = Math.hypot(P.x - f.x, P.z - f.z);
      f.beam.visible = d < 160 && d > 6;
      if (d > 220) return;
      f.mesh.rotation.y += dt * 1.4;
      f.mesh.position.y = f.y + 0.15 + Math.sin(t * 2 + i) * 0.12;
      if (d < 2.6) {
        this.found.add(i);
        f.mesh.visible = f.beam.visible = false;
        const n = this.found.size;
        const all = n === this.flamingos.length;
        this.cash(all ? 25000 : 250);
        this.g.hud.banner('FLAMINGO', `${n} of ${this.flamingos.length} found${all ? ' · every one! +$25,000' : ' · +$250'}`, '#ff8fa3', 2.6);
        this.g.fx.sparks(new THREE.Vector3(f.x, f.y + 1, f.z), 24);
        this.save();
      }
    });
  }

  // ------------------------------------------------------------------- boats
  private placeBoats() {
    const g = this.g;
    const ko = g.d.city.kits.props.objects.get('boat_b');
    if (!ko) return;
    const mat = makeKitMaterial({ albedo: g.d.tex.albedo, normal: g.d.tex.normal, ao: ko.ao, instanced: false, grime: false });
    for (const s of BOAT_SPOTS) {
      const mesh = new THREE.Mesh(ko.geometry, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.d.scene.add(mesh);
      const b: Boat = { mesh, pos: new THREE.Vector3(s.x, SEA_Y, s.z), yaw: s.yaw, speed: 0, side: 0, yawRate: 0, throttle: 0, steer: 0, bob: Math.random() * 6, meta: { L: 6.8 }, home: s };
      this.boats.push(b);
      this.syncBoat(b, 0);
    }
  }

  private syncBoat(b: Boat, dt: number) {
    b.bob += dt;
    const sp = Math.abs(b.speed);
    b.mesh.position.set(b.pos.x, SEA_Y + 0.02 + Math.sin(b.bob * 1.3) * 0.05 + Math.min(0.25, sp * 0.012), b.pos.z);
    // the kit's bow is +x: turn it to face along yaw
    b.mesh.rotation.set(0, 0, 0);
    b.mesh.rotation.y = b.yaw - Math.PI / 2;
    b.mesh.rotateZ(Math.min(0.12, sp * 0.006) + Math.sin(b.bob * 0.9) * 0.015);
    b.mesh.rotateX(-THREE.MathUtils.clamp(b.yawRate * sp * 0.012, -0.12, 0.12) + Math.sin(b.bob * 1.1) * 0.02);
  }

  private boatsIdle(dt: number) {
    for (const b of this.boats) {
      if (b === this.ride) continue;
      b.speed *= 1 - Math.min(1, dt * 0.6);
      b.pos.x += Math.sin(b.yaw) * b.speed * dt;
      b.pos.z += Math.cos(b.yaw) * b.speed * dt;
      if (b.pos.distanceTo(this.g.focus) < 300) this.syncBoat(b, dt);
    }
  }

  /** on foot: a boat in reach? */
  boatNear(): Boat | null {
    const me = this.p.me.pos;
    let best: Boat | null = null, bd = 6.5;
    for (const b of this.boats) {
      const d = Math.hypot(b.pos.x - me.x, b.pos.z - me.z);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  board(b: Boat) {
    const me = this.p.me;
    this.ride = b;
    me.state = 'car';
    b.mesh.add(me.root);
    // at the console (kit frame: x forward, y up)
    me.root.position.set(-0.4, 0.55, 0.0);
    me.root.rotation.set(0, Math.PI / 2, 0);
    this.p.camYaw = b.yaw + Math.PI;
    this.g.hud.area('Center console', 'F to step off at a dock or beach');
  }

  /** off the boat at once (respawn) */
  eject() {
    if (!this.ride) return;
    const me = this.p.me;
    this.g.d.scene.add(me.root);
    me.root.rotation.set(0, 0, 0);
    me.state = 'idle';
    this.ride.throttle = 0;
    this.ride = null;
  }

  private disembark() {
    const b = this.ride!;
    const map = this.g.d.city.map;
    // the nearest dry footing within a few metres
    let spot: { x: number; z: number } | null = null;
    for (let r = 2; r <= 8 && !spot; r += 1)
      for (let a = 0; a < 24; a++) {
        const x = b.pos.x + Math.cos((a / 24) * Math.PI * 2) * r, z = b.pos.z + Math.sin((a / 24) * Math.PI * 2) * r;
        if (map.isLand(x, z) && map.heightAt(x, z) > SEA_Y + 0.3) {
          spot = { x, z };
          break;
        }
      }
    if (!spot) {
      this.g.hud.toast('Bring her alongside a dock or the beach to step off.', 3);
      return;
    }
    const me = this.p.me;
    this.g.d.scene.add(me.root);
    me.root.rotation.set(0, 0, 0);
    me.state = 'idle';
    me.pos.set(spot.x, Math.max(0, map.heightAt(spot.x, spot.z)) + 0.15, spot.z);
    this.ride = null;
    b.throttle = 0;
  }

  /** driving the boat (called instead of the foot update) */
  rideUpdate(dt: number, alive: boolean) {
    const g = this.g;
    const i = g.input;
    const b = this.ride!;
    const map = g.d.city.map;
    if (alive) {
      b.throttle = i.throttle - i.brake;
      b.steer += (i.steer - b.steer) * Math.min(1, dt * 3);
      if (i.hit('KeyF') && Math.abs(b.speed) < 4) {
        this.disembark();
        return;
      }
      if (i.hit('KeyH')) g.audio.burst('horn', 1, 0);
    } else b.throttle = 0;
    // thrust, drag, a planing hull that turns harder with speed
    const vmax = 26;
    if (b.throttle > 0) b.speed += 9 * b.throttle * Math.max(0.05, 1 - (b.speed / vmax) ** 2) * dt;
    else if (b.throttle < 0) b.speed += (b.speed > 0 ? 8 : 3) * b.throttle * dt;
    b.speed -= b.speed * (0.06 + Math.abs(b.speed) * 0.004) * dt;
    const turn = b.steer * 0.85 * Math.min(1, Math.abs(b.speed) / 5) * Math.sign(b.speed || 1);
    b.yawRate += (-turn - b.yawRate) * Math.min(1, dt * 2.5);
    b.yaw += b.yawRate * dt;
    // a little slide in the turns
    b.side += (b.yawRate * b.speed * 0.08 - b.side) * Math.min(1, dt * 1.5);
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const nx = b.pos.x + (fx * b.speed - fz * b.side) * dt, nz = b.pos.z + (fz * b.speed + fx * b.side) * dt;
    // run aground: the bow (or stern going astern) hits land, docks or the shallows
    const probe = Math.sign(b.speed || 1) * 3.4;
    if (map.aground(nx + fx * probe, nz + fz * probe) || map.aground(nx, nz)) {
      if (Math.abs(b.speed) > 6) {
        g.audio.burst('impact', Math.min(1, Math.abs(b.speed) / 20), 0);
        this.p.shake = Math.max(this.p.shake, 0.2);
      }
      b.speed *= -0.25;
      b.side = 0;
    } else {
      b.pos.x = nx;
      b.pos.z = nz;
    }
    this.syncBoat(b, dt);
    // spray off the bow and a wake
    const sp = Math.abs(b.speed);
    if (sp > 4) {
      const vel = new THREE.Vector3(-fz, 0, fx).multiplyScalar(2);
      for (const s of [-1, 1]) g.fx.spray(new THREE.Vector3(b.pos.x + fx * 1.8 + -fz * s * 1.1, SEA_Y + 0.3, b.pos.z + fz * 1.8 + fx * s * 1.1), vel.clone().multiplyScalar(s), Math.min(1, sp / 18));
      g.fx.spray(new THREE.Vector3(b.pos.x - fx * 3.4, SEA_Y + 0.2, b.pos.z - fz * 3.4), new THREE.Vector3(-fx, 0, -fz).multiplyScalar(2), Math.min(0.8, sp / 22));
    }
    const me = this.p.me;
    me.pos.set(b.pos.x, SEA_Y + 0.6, b.pos.z);
    me.heading = b.yaw;
    me.seated(dt);
  }

  // ------------------------------------------------------------------- races
  private raceUpdate(dt: number) {
    const g = this.g;
    const v = g.inCar;
    const free = !g.missions.active && !g.story.cut && !this.run;
    this.startRings.forEach((m, k) => {
      m.visible = free;
      if (!free) return;
      m.position.y = 1.5 + Math.sin(performance.now() / 500 + k) * 0.1;
    });
    if (free && v) {
      for (const r of RACES) {
        const d = Math.hypot(v.pos.x - r.start.x, v.pos.z - r.start.z);
        if (d > 8) continue;
        const b = this.best[r.id];
        g.hud.prompt(`<kbd>E</kbd>${r.name} · street race${b ? ` · best ${fmt(b)}` : ''}`);
        if (g.input.hit('KeyE')) {
          if (g.police.level > 0) g.hud.toast('Lose the cops before you race.', 3);
          else if (v.speed > 6) g.hud.toast('Stop at the line first.', 2);
          else this.startRace(r, v);
        }
      }
    }
    const run = this.run;
    if (!run) return;
    const P = g.player.pos;
    // the rings: this checkpoint and a glimpse of the next
    const cp = run.pts[Math.min(run.k, run.pts.length - 1)];
    const nx = run.pts[Math.min(run.k + 1, run.pts.length - 1)];
    this.ring.visible = run.over <= 0;
    this.ring2.visible = run.over <= 0 && run.k + 1 < run.pts.length;
    this.ring.position.set(cp.x, 3.5 + Math.max(0, g.d.city.map.heightAt(cp.x, cp.z)), cp.z);
    this.ring2.position.set(nx.x, 2 + Math.max(0, g.d.city.map.heightAt(nx.x, nx.z)), nx.z);
    (this.ring.material as THREE.MeshBasicMaterial).color.setHex(run.k === run.pts.length - 1 ? 0xffd166 : 0x55ccff);
    if (run.count > 0) {
      // the countdown: everyone holds on the line
      const before = Math.ceil(run.count);
      run.count -= dt;
      if (v) {
        // held on the line
        v.place(run.def.start.x, run.def.start.z, run.def.start.yaw);
        v.throttle = 0;
        v.brake = 1;
      }
      const now = Math.ceil(run.count);
      if (now !== before && now > 0) {
        g.hud.banner(String(now), run.def.name, '#fff', 0.9);
        g.audio.burst('cash', 0.4);
      }
      if (run.count <= 0) {
        g.hud.banner('GO!', run.def.name, '#9dffb0', 1.2);
        g.audio.burst('pass', 0.8);
        this.p.raceState = run.held;
      }
      return;
    }
    if (run.over > 0) {
      run.over -= dt;
      if (run.over <= 0) this.endRace();
      return;
    }
    run.t += dt;
    g.hud.timer(run.t);
    // where am I in the field?
    const prog = (pos: THREE.Vector3, k: number) => k - (k < run.pts.length ? Math.hypot(pos.x - run.pts[k].x, pos.z - run.pts[k].z) / 2000 : 0);
    const st = this.p.raceState as { k: number[]; finished: number[] } | null;
    let place = 1;
    if (run.rivals && st) run.rivals.racers.forEach((r, i) => {
      if (st.finished.includes(i) || prog(r.pos, st.k[i]) > prog(P, run.k)) place++;
    });
    g.hud.objective(`${run.def.name} · <em>${ord(place)}</em> · checkpoint ${run.k + 1} / ${run.pts.length}`);
    if (Math.hypot(P.x - cp.x, P.z - cp.z) < 13 && g.inCar) {
      run.k++;
      g.audio.burst('cash', 0.35);
      if (run.k >= run.pts.length) {
        const fin = place;
        const pay = [0, 2500, 1000, 400, 0][fin];
        const prev = this.best[run.def.id];
        const rec = !prev || run.t < prev;
        if (rec) this.best[run.def.id] = run.t;
        this.save();
        g.hud.banner(fin === 1 ? 'YOU WIN' : `${ord(fin).toUpperCase()} PLACE`, `${fmt(run.t)}${rec ? ' · new best' : ''}${pay ? ` · +$${pay.toLocaleString()}` : ''}`, fin === 1 ? '#ffd166' : '#7cf', 4);
        if (pay) this.cash(pay);
        g.hud.timer(null);
        g.hud.objective('');
        run.over = 5;
      }
    }
    // giving up: out of the car, wrecked, or far too slow
    if (!g.inCar || g.inCar.health <= 0 || g.inCar.sinking > 0 || run.t > run.def.par * 2.5) {
      g.hud.banner('RACE OVER', 'You dropped out', '#ff6b6b', 3);
      g.hud.timer(null);
      g.hud.objective('');
      run.over = 3;
    }
  }

  private startRace(def: RaceDef, v: Vehicle) {
    const g = this.g;
    const map = g.d.city.map;
    // checkpoints: the road route through each waypoint, kept to the corners and every ~150 m
    const pts: { x: number; z: number }[] = [];
    let from = { x: def.start.x, z: def.start.z };
    for (const [x, z] of def.via) {
      const r = map.route(from.x, from.z, x, z);
      for (const q of r) pts.push(q);
      pts.push({ x, z });
      from = { x, z };
    }
    const clean: { x: number; z: number }[] = [];
    for (const q of pts) {
      const l = clean[clean.length - 1];
      if (l && Math.hypot(l.x - q.x, l.z - q.z) < 25) continue;
      if (!l && Math.hypot(q.x - def.start.x, q.z - def.start.z) < 30) continue;
      clean.push(q);
    }
    const out: { x: number; z: number }[] = [];
    for (let k = 0; k < clean.length; k++) {
      const a = out[out.length - 1] ?? def.start, b = clean[k], c = clean[k + 1];
      const turn = c ? Math.abs(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)) > 0.3 : true;
      if (turn || Math.hypot(b.x - a.x, b.z - a.z) > 150) out.push(b);
    }
    v.place(def.start.x, def.start.z, def.start.yaw);
    v.vel.set(0, 0);
    v.vy = 0;
    v.airborne = false;
    this.p.camYaw = def.start.yaw + Math.PI;
    const rivals = g.race(def.start, out);
    const held = this.p.raceState;
    this.p.raceState = null;
    this.run = { def, pts: out, k: 0, t: 0, count: 3.99, rivals, held, finished: 0, over: 0 };
    g.hud.toast(`<b>${def.name}</b> · ${out.length} checkpoints. Follow the blue rings.`, 4);
  }

  private endRace() {
    const run = this.run;
    if (!run) return;
    run.rivals?.cleanup();
    this.p.raceState = null;
    this.ring.visible = this.ring2.visible = false;
    this.run = null;
    this.g.hud.timer(null);
    this.g.hud.objective('');
  }

  get racing() {
    return !!this.run;
  }

  // ------------------------------------------------------------------- map + GPS
  /** where the GPS should take you: a race checkpoint, the mission's marker, or your waypoint */
  private target(): { x: number; z: number } | null {
    if (this.run && this.run.over <= 0) return this.run.pts[Math.min(this.run.k, this.run.pts.length - 1)];
    if (this.p.markerOn && this.g.missions.active) return { x: this.p.markerPos.x, z: this.p.markerPos.z };
    if (this.waypoint) return this.waypoint;
    if (this.g.missions.active) return null;
    const a = this.g.guide?.aim();
    return a && a.beam ? a : null;
  }

  private gps(dt: number) {
    const P = this.g.player.pos;
    if (this.waypoint && Math.hypot(P.x - this.waypoint.x, P.z - this.waypoint.z) < 22) {
      this.waypoint = null;
      this.g.hud.toast('You have arrived.', 2);
    }
    const t = this.target();
    this.routeT -= dt;
    if (!t) {
      this.route = null;
      return;
    }
    const moved = !this.routeTo || this.routeTo.x !== t.x || this.routeTo.z !== t.z;
    if (moved || this.routeT <= 0) {
      this.routeT = 1.2;
      this.routeTo = { x: t.x, z: t.z };
      const map = this.g.d.city.map;
      const r = Math.hypot(P.x - t.x, P.z - t.z) < 60 ? [] : map.route(P.x, P.z, t.x, t.z);
      // drop the first junction if it is behind us on the way to the second
      if (r.length > 1) {
        const a = r[0], b = r[1];
        if (Math.hypot(P.x - b.x, P.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z)) r.shift();
      }
      r.push({ x: t.x, z: t.z });
      this.route = r;
    }
  }

  /** extra radar blips */
  blips(): Blip[] {
    const out: Blip[] = [];
    if (this.waypoint) out.push({ x: this.waypoint.x, z: this.waypoint.z, kind: 'way' });
    if (!this.run && !this.g.missions.active) for (const r of RACES) out.push({ x: r.start.x, z: r.start.z, kind: 'race' });
    for (const b of this.boats) if (b !== this.ride) out.push({ x: b.pos.x, z: b.pos.z, kind: 'boat' });
    if (this.run && this.run.over <= 0) {
      const cp = this.run.pts[Math.min(this.run.k, this.run.pts.length - 1)];
      out.push({ x: cp.x, z: cp.z, kind: 'race' });
    }
    return out;
  }

  openMap() {
    if (this.mapOpen) return;
    this.mapOpen = true;
    document.exitPointerLock?.();
    const el = document.createElement('div');
    el.className = 'sw-map';
    const cv = document.createElement('canvas');
    el.appendChild(cv);
    const side = document.createElement('div');
    side.className = 'side';
    el.appendChild(side);
    document.body.appendChild(el);
    this.mapEl = el;
    const draw = () => this.drawMap(cv, side);
    draw();
    el.addEventListener('click', (e) => {
      const w = this.fromScreen(cv, e.clientX, e.clientY);
      this.waypoint = w;
      this.routeTo = null;
      draw();
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.waypoint = null;
      draw();
    });
  }

  closeMap() {
    this.mapOpen = false;
    this.mapEl?.remove();
    this.mapEl = null;
  }

  private mapFit(cv: HTMLCanvasElement) {
    const b = this.g.d.city.map.bounds;
    const W = cv.width, H = cv.height;
    const pad = 30;
    const s = Math.min((W - pad * 2 - 300) / (b.x1 - b.x0), (H - pad * 2) / (b.z1 - b.z0));
    const ox = pad + (W - 300 - pad * 2 - (b.x1 - b.x0) * s) / 2, oz = pad + (H - pad * 2 - (b.z1 - b.z0) * s) / 2;
    return { s, X: (x: number) => ox + (x - b.x0) * s, Z: (z: number) => oz + (z - b.z0) * s, ox, oz, b };
  }

  private fromScreen(cv: HTMLCanvasElement, cx: number, cy: number) {
    const r = cv.getBoundingClientRect();
    const k = cv.width / r.width;
    const f = this.mapFit(cv);
    return { x: f.b.x0 + ((cx - r.left) * k - f.ox) / f.s, z: f.b.z0 + ((cy - r.top) * k - f.oz) / f.s };
  }

  private drawMap(cv: HTMLCanvasElement, side: HTMLElement) {
    const g = this.g;
    const map = g.d.city.map;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
    const c = cv.getContext('2d')!;
    const f = this.mapFit(cv);
    c.fillStyle = '#0d3642';
    c.fillRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = true;
    c.drawImage(g.hud.roadsImg, f.ox, f.oz, (f.b.x1 - f.b.x0) * f.s, (f.b.z1 - f.b.z0) * f.s);
    // district names
    c.textAlign = 'center';
    c.font = `800 ${Math.round(15 * dpr)}px Barlow, sans-serif`;
    const labels: [string, number, number][] = [
      ['OCEAN BEACH', 690, -250], ['CORAL ISLAND', 470, 120], ['DOWNTOWN', -110, -330], ['LA CALLE', -110, 250], ['TAMARIND HEIGHTS', -460, 120],
      ['PORT OF CORAL BAY', -80, -930], ['CORAL BAY INTERNATIONAL', -270, -1450], ['KINGFISHER GROVE', -100, 1200], ['THE ESTATES', -500, 1000],
      ['THE GLADES', -1240, 260], ['COQUINA KEY', 590, 1660], ['SAPPHIRE STRIP', 40, 1980], ['LOS MANGOS', -470, 2160], ['OVERSEAS BRIDGE', 560, 1080], ['THE BAY', 255, -560],
    ];
    for (const [t, x, z] of labels) {
      c.lineWidth = 4 * dpr;
      c.strokeStyle = 'rgba(0,0,0,.55)';
      c.strokeText(t, f.X(x), f.Z(z));
      c.fillStyle = '#fff';
      c.fillText(t, f.X(x), f.Z(z));
    }
    const dot = (x: number, z: number, col: string, r: number, shape: 'sq' | 'tri' | 'ci' | 'di' = 'sq') => {
      c.fillStyle = col;
      c.strokeStyle = '#111';
      c.lineWidth = 2 * dpr;
      c.beginPath();
      const X = f.X(x), Z = f.Z(z), R = r * dpr;
      if (shape === 'tri') {
        c.moveTo(X, Z - R);
        c.lineTo(X + R, Z + R * 0.8);
        c.lineTo(X - R, Z + R * 0.8);
        c.closePath();
      } else if (shape === 'ci') c.arc(X, Z, R, 0, Math.PI * 2);
      else if (shape === 'di') {
        c.moveTo(X, Z - R * 1.3);
        c.lineTo(X + R * 1.3, Z);
        c.lineTo(X, Z + R * 1.3);
        c.lineTo(X - R * 1.3, Z);
        c.closePath();
      }
      else c.rect(X - R, Z - R, R * 2, R * 2);
      c.fill();
      c.stroke();
    };
    map.ramps.forEach((r, i) => dot(r.x, r.z, this.stunts.has(i) ? '#6b7280' : '#ffd166', 5, 'tri'));
    for (const r of RACES) dot(r.start.x, r.start.z, '#7cf', 7);
    for (const b of this.boats) dot(b.pos.x, b.pos.z, '#5ee0ff', 5, 'ci');
    this.flamingos.forEach((fl, i) => this.found.has(i) && dot(fl.x, fl.z, '#ff8fa3', 4, 'ci'));
    for (const b of g.banks.blips()) dot(b.x, b.z, '#4fd07a', 8, 'ci');
    for (const h of g.shop.blips()) dot(h.x, h.z, '#ff9a3c', 7);
    for (const h of g.homes.blips()) dot(h.x, h.z, '#7dffb0', 7);
    for (const t of TURFS) {
      const mine = g.gangs.owns(t), col = mine ? '#7dffb0' : CREWS.find((q) => q.id === t.crew)!.css;
      c.save();
      c.globalAlpha = mine ? 0.28 : 0.2;
      c.fillStyle = col;
      c.fillRect(f.X(t.x0), f.Z(t.z0), f.X(t.x1) - f.X(t.x0), f.Z(t.z1) - f.Z(t.z0));
      c.globalAlpha = 0.9;
      c.strokeStyle = col;
      c.lineWidth = 2;
      c.setLineDash([6, 4]);
      c.strokeRect(f.X(t.x0), f.Z(t.z0), f.X(t.x1) - f.X(t.x0), f.Z(t.z1) - f.Z(t.z0));
      c.restore();
    }
    for (const p of g.casinos.places) dot(p.door.x, p.door.z, '#ff4f8b', 8, 'di');
    // businesses: gold if yours, grey if for sale
    for (const p of g.fronts.places) dot(p.door.x, p.door.z, g.fronts.owns(p.spec.id) ? '#ffc94d' : '#d9d2c4', 6, 'di');
    const sp = g.missions.startPoint();
    if (sp) dot(sp.x, sp.z, '#ff8fa3', 9, 'tri');
    if (this.waypoint) dot(this.waypoint.x, this.waypoint.z, '#c78bff', 8);
    // you
    const P = g.player.pos;
    const hd = g.inCar ? g.inCar.yaw : this.ride ? this.ride.yaw : this.p.me.heading;
    c.save();
    c.translate(f.X(P.x), f.Z(P.z));
    c.rotate(Math.PI - hd);
    c.fillStyle = '#fff';
    c.strokeStyle = '#111';
    c.lineWidth = 3 * dpr;
    c.beginPath();
    c.moveTo(0, -12 * dpr);
    c.lineTo(9 * dpr, 10 * dpr);
    c.lineTo(0, 5 * dpr);
    c.lineTo(-9 * dpr, 10 * dpr);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    const races = RACES.map((r) => `${r.name}${this.best[r.id] ? ` <span style="opacity:.7">${fmt(this.best[r.id])}</span>` : ''}`).join('<br>');
    side.innerHTML = `<h3>CORAL BAY</h3>
      ${sp ? '<div><i style="background:#ff8fa3"></i>Story mission</div>' : ''}
      <div><i style="background:#7cf"></i>Street race</div>
      <div><i style="background:#ffd166"></i>Stunt jump · ${this.stunts.size} / ${map.ramps.length} done</div>
      <div><i style="background:#5ee0ff;border-radius:50%"></i>Speedboat</div>
      <div><i style="background:#ff8fa3;border-radius:50%"></i>Flamingos · ${this.found.size} / ${this.flamingos.length} found</div>
      <div><i style="background:#4fd07a;border-radius:50%"></i>Coral Bay Bank</div>
      <div><i style="background:#ff9a3c"></i>Gun shop</div>
      <div><i style="background:#7dffb0"></i>Your homes · ${g.wallet.homes.length}</div>
      <div><i style="background:#ff4f8b"></i>Casinos · the Sapphire Strip</div>
      ${CREWS.map((c) => `<div><i style="background:${c.css};opacity:.7"></i>${c.name}’s turf</div>`).join('')}
      <div><i style="background:#7dffb0;opacity:.7"></i>Your turf · ${g.wallet.turf.length} of ${TURFS.length}</div>
      <div><i style="background:#ffc94d;transform:rotate(45deg) scale(.85)"></i>Businesses · ${Object.keys(g.wallet.fronts).length} yours, grey for sale</div>
      <div><i style="background:#c78bff"></i>Your waypoint</div>
      <div class="tip" style="margin-top:12px">${races}</div>
      <div class="tip">Click to set a waypoint, right-click to clear it. The radar shows the way. <b>M</b> or <b>Esc</b> to close.</div>`;
  }
}

function fmt(t: number) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function ord(n: number) {
  return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
}
