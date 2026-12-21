import { LITE } from '../lite/lite';
import * as THREE from 'three';
import type { Game } from './game';
import type { Vehicle } from '../entities/vehicle';

/**
 * The end of Coral Bay (type "reid sucks" in the chat). The ground shakes, the sky goes red, and a
 * ring of explosions rolls out from wherever you are across the whole map: every car goes up, every
 * person goes flying or to pieces, and the buildings shudder and sink into the ground behind the
 * wave in clouds of dust. Then one last flash, everything goes white, and the city puts itself back.
 */

interface Piece { obj: THREE.Object3D; cx: number; cz: number; pos: THREE.Vector3; quat: THREE.Quaternion; d: number; hitT: number; sink: number; tilt: THREE.Vector3 }

const WAVE = 70; // metres a second
const END = 15; // seconds to the big flash

export class Apocalypse {
  active = false;
  private t = 0;
  private centre = new THREE.Vector3();
  private pieces: Piece[] = [];
  private boomT = 0;
  private wave = 0;
  private maxR = 0;
  private overlay: HTMLDivElement;
  private flash: HTMLDivElement;
  private title: HTMLDivElement;
  private blown = new WeakSet<Vehicle>();
  private flashed = false;
  private rumbleT = 0;
  private camFrom = new THREE.Vector3();
  private camA = 0;

  constructor(private g: Game) {
    const css = document.createElement('style');
    css.textContent = `
#sw-doom { position: fixed; inset: 0; pointer-events: none; z-index: 9; opacity: 0; mix-blend-mode: multiply; background: radial-gradient(ellipse at 50% 40%, rgba(255,150,90,1) 0%, rgba(255,60,20,1) 55%, rgba(120,10,0,1) 100%); transition: opacity .6s; }
#sw-doomflash { position: fixed; inset: 0; pointer-events: none; z-index: 30; background: #fff; opacity: 0; }
#sw-doomtitle { position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none; z-index: 31; opacity: 0; transition: opacity .5s; text-align: center; color: #fff; }
#sw-doomtitle .a { font: 400 clamp(60px, 11vw, 160px)/1 'Bungee', 'Barlow', sans-serif; color: #ff3b2f; text-shadow: 0 6px 0 #3a0400, 0 0 40px rgba(255,80,0,.7); letter-spacing: .02em; }
#sw-doomtitle .b { font: 700 22px/1.4 'Barlow', sans-serif; letter-spacing: .3em; text-transform: uppercase; margin-top: 14px; text-shadow: 0 2px 6px #000; }
`;
    document.head.appendChild(css);
    this.overlay = document.createElement('div');
    this.overlay.id = 'sw-doom';
    this.flash = document.createElement('div');
    this.flash.id = 'sw-doomflash';
    this.title = document.createElement('div');
    this.title.id = 'sw-doomtitle';
    document.body.append(this.overlay, this.flash, this.title);
  }

  start() {
    if (this.active) return;
    const g = this.g;
    this.active = true;
    this.t = 0;
    this.wave = 0;
    this.flashed = false;
    this.centre.copy(g.player.pos).setY(0);
    const b = g.d.city.map.bounds;
    this.maxR = Math.max(...[[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].map(([x, z]) => Math.hypot(x - this.centre.x, z - this.centre.z)));
    this.pieces = g.d.city.pieces().map(({ obj, cx, cz }) => ({
      obj,
      cx,
      cz,
      pos: obj.position.clone(),
      quat: obj.quaternion.clone(),
      d: Math.hypot(cx - this.centre.x, cz - this.centre.z),
      hitT: -1,
      sink: 0,
      tilt: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(),
    }));
    this.camFrom.copy(g.d.camera.position);
    this.camA = Math.atan2(g.d.camera.position.z - this.centre.z, g.d.camera.position.x - this.centre.x);
    this.overlay.style.opacity = '0.55';
    this.title.innerHTML = `<div><div class="a">BAD IDEA</div><div class="b">Coral Bay heard that</div></div>`;
    this.title.style.opacity = '1';
    g.audio.burst('boom', 1, 0);
    g.shake = 1.2;
    setTimeout(() => (this.title.style.opacity = '0'), 2600);
  }

  update(dt: number) {
    if (!this.active) return;
    const g = this.g;
    this.t += dt;
    const t = this.t;
    // the ring of fire rolls out after a moment's rumble
    this.wave = Math.max(0, (t - 1.2) * WAVE);
    // the ground shakes the whole time, harder as it goes on
    g.shake = Math.max(g.shake, 0.35 + Math.min(0.9, t * 0.06));
    this.overlay.style.opacity = String(Math.min(0.75, 0.5 + Math.sin(t * 9) * 0.06 + t * 0.012));
    this.rumbleT -= dt;
    if (this.rumbleT <= 0) {
      this.rumbleT = 0.35 + Math.random() * 0.3;
      g.audio.burst('boom', 0.5 + Math.random() * 0.4, 30 + Math.random() * 60);
    }
    // explosions: on the wave front, all the way round, and a few anywhere behind it
    this.boomT -= dt;
    const C = this.centre;
    const cam = g.d.camera.position;
    if (this.boomT <= 0 && this.wave > 0) {
      this.boomT = 0.05;
      for (let k = 0; k < 4; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = k === 0 ? Math.random() * Math.min(this.wave, 260) : this.wave * (0.9 + Math.random() * 0.12);
        const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
        // only draw what can be seen: near the camera, or big and far
        const dc = Math.hypot(x - cam.x, z - cam.z);
        if (dc > 900) continue;
        const gy = g.groundY(x, z);
        const at = new THREE.Vector3(x, Math.max(0.5, gy + 0.5) + Math.random() * 6, z);
        if (dc < 160) g.arsenal.blast(at, 9, gy < -2);
        else {
          // far away: bigger, so they read from up here
          g.fx.explode(at.setY(at.y + 4), Math.min(4, 1.5 + dc / 200));
          g.audio.burst('boom', 0.7, dc * 0.4);
        }
      }
    }
    // every car the wave reaches goes up
    for (const v of g.allVehicles) {
      if (this.blown.has(v) || v === g.inCar) continue;
      const d = Math.hypot(v.pos.x - C.x, v.pos.z - C.z);
      if (d < this.wave) {
        this.blown.add(v);
        g.extras.blowUp(v);
        v.vy = 10 + Math.random() * 14;
        v.airborne = true;
        v.yawRate = (Math.random() - 0.5) * 10;
      }
    }
    // and every person
    for (const h of [...g.peds.list, ...g.police.officers, ...g.story.gangHumans, ...g.gangs.humans]) {
      if (h.gibbed || !h.root.parent) continue;
      const d = Math.hypot(h.pos.x - C.x, h.pos.z - C.z);
      if (d > this.wave || (!h.alive && !h.airborne && Math.random() > 0.02)) continue;
      if (Math.random() < 0.5) g.gore.burst(h, new THREE.Vector3(h.pos.x - C.x, 0, h.pos.z - C.z).normalize().multiplyScalar(10).add(new THREE.Vector3(0, 6, 0)), 1);
      else if (h.alive) g.gore.blast(h, C, 0.5);
    }
    // the buildings: as the wave passes they shake, tip and sink into the ground in a cloud of dust
    for (const p of this.pieces) {
      if (p.hitT < 0 && p.d < this.wave) p.hitT = 0;
      if (p.hitT < 0) {
        // the tremor before it gets there
        p.obj.position.set(p.pos.x + (Math.random() - 0.5) * 0.15, p.pos.y + (Math.random() - 0.5) * 0.1, p.pos.z + (Math.random() - 0.5) * 0.15);
        continue;
      }
      p.hitT += dt;
      p.sink = Math.min(1, p.hitT / 5.5);
      const k = p.sink * p.sink;
      // tip about the chunk's own centre: position = pivot - R * pivot
      const q = new THREE.Quaternion().setFromAxisAngle(p.tilt, k * 0.22);
      const pivot = new THREE.Vector3(p.cx, 0, p.cz);
      const off = pivot.clone().sub(pivot.clone().applyQuaternion(q));
      p.obj.quaternion.copy(q).multiply(p.quat);
      p.obj.position.set(p.pos.x + off.x + (Math.random() - 0.5) * 0.6 * (1 - k), p.pos.y + off.y - k * 60, p.pos.z + off.z + (Math.random() - 0.5) * 0.6 * (1 - k));
      // dust where it goes down (only where you'd see it)
      if (p.hitT < 4 && Math.random() < 0.25) {
        const dc = Math.hypot(p.cx - cam.x, p.cz - cam.z);
        if (dc < 900) {
          const at = new THREE.Vector3(p.cx + (Math.random() - 0.5) * 30, 2 + Math.random() * 10, p.cz + (Math.random() - 0.5) * 30);
          g.fx.smoke(at, 0.4);
          g.fx.trail(at, 6 + dc / 60, 0.55);
          if (Math.random() < 0.15) g.fx.debris(at, [0.6, 0.55, 0.5], 10);
        }
      }
    }
    // the end: a white flash from the middle of it all
    if (t > END - 2 && !this.flashed) {
      this.flashed = true;
      for (let k = 0; k < 10; k++) g.fx.explode(C.clone().add(new THREE.Vector3((Math.random() - 0.5) * 40, 4 + Math.random() * 30, (Math.random() - 0.5) * 40)));
      g.fx.burstColour(C.clone().setY(30), new THREE.Color(1.6, 0.6, 0.2), 400);
      g.audio.burst('boom', 1, 0);
      g.audio.burst('boom', 1, 0);
    }
    if (t > END - 2) this.flash.style.opacity = String(Math.min(1, (t - (END - 2)) / 1.5));
    if (t > END) {
      this.title.innerHTML = `<div><div class="a" style="color:#1b1b1b;text-shadow:none">BOOM</div><div class="b" style="color:#333;text-shadow:none">Coral Bay is rebuilding</div></div>`;
      this.title.style.opacity = '1';
    }
    if (t > END + 2.5) this.finish();
  }

  /** the camera while it happens: up and away, circling, the whole city in view */
  camera(dt: number) {
    const g = this.g;
    const cam = g.d.camera;
    const t = this.t;
    const k = THREE.MathUtils.smootherstep(Math.min(1, t / 3.2), 0, 1);
    this.camA += dt * 0.09;
    const R = 120 + k * 330, h = 30 + k * 230;
    const want = new THREE.Vector3(this.centre.x + Math.cos(this.camA) * R, h, this.centre.z + Math.sin(this.camA) * R);
    const pos = this.camFrom.clone().lerp(want, Math.min(1, t / 1.6));
    if (t > 1.6) pos.copy(want);
    const sh = g.shake * 1.5;
    pos.x += (Math.random() - 0.5) * sh;
    pos.y += (Math.random() - 0.5) * sh;
    cam.position.copy(pos);
    cam.lookAt(this.centre.x, k * 20, this.centre.z);
    cam.fov += (62 - cam.fov) * Math.min(1, dt * 2);
    cam.updateProjectionMatrix();
  }

  /** put the city back, and you at the hospital */
  private finish() {
    const g = this.g;
    for (const p of this.pieces) {
      p.obj.position.copy(p.pos);
      p.obj.quaternion.copy(p.quat);
    }
    this.pieces = [];
    this.g.d.city.again();
    if (LITE) g.d.city.settle();
    this.active = false;
    this.overlay.style.opacity = '0';
    g.gore.clear();
    g.police.reset();
    g.afterApocalypse();
    // fade back in from white
    let a = 1;
    const fade = () => {
      a -= 0.04;
      this.flash.style.opacity = String(Math.max(0, a));
      if (a > 0) requestAnimationFrame(fade);
    };
    requestAnimationFrame(fade);
    setTimeout(() => (this.title.style.opacity = '0'), 1200);
  }
}
