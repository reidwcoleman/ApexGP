import * as THREE from 'three';
import type { Game } from './game';
import { CAR_SPECS, type Vehicle } from '../entities/vehicle';
import { inStory, readSave, writeSave } from './mode';
import { COLOURS, PARTS, dress, nearestColour, stockMods, type Choice, type Mods, type PartId } from '../entities/mods';

/**
 * The garage: V, anywhere, in any car that has (nearly) stopped. Looks are free, what goes under the bonnet or on the
 * roof as a weapon costs money once. The car you modded last is yours: it is what you start the game in. Also what the
 * mods do while you drive: nitro (Shift), hydraulics (Z), and the gun on the roof (left mouse).
 */

const LABEL: Record<PartId | 'paint' | 'second', string> = {
  paint: 'Colour', second: 'Second colour', finish: 'Finish', livery: 'Livery', rims: 'Rims', size: 'Wheel size', height: 'Ride height', neon: 'Neon', tint: 'Glass', wing: 'Wing', hood: 'Bonnet', roof: 'Roof', engine: 'Engine', tyres: 'Tyres', armour: 'Armour', nitro: 'Nitro (Shift)', hydro: 'Hydraulics (Z)',
};
const TABS: { name: string; parts: (PartId | 'paint' | 'second')[] }[] = [
  { name: 'Paint', parts: ['paint', 'finish', 'livery', 'second'] },
  { name: 'Wheels', parts: ['rims', 'size', 'height'] },
  { name: 'Body', parts: ['roof', 'wing', 'hood', 'neon', 'tint'] },
  { name: 'Power', parts: ['engine', 'nitro', 'tyres', 'armour', 'hydro'] },
  { name: 'Car', parts: [] },
];
const NEW = new Set(['mako', 'tarpon', 'bus', 'firetruck', 'hotrod', 'lowrider', 'classic', 'muscle', 'schoolbus', 'garbage', 'cart', 'monster']);

export class Garage {
  open = false;
  private el: HTMLDivElement;
  private tab = 0;
  private yaw = 0.7;
  private tilt = 0.16;
  private dist = 1;
  private drag = false;
  private saved: { mine: string | null; mods: Record<string, Mods>; owned: string[] } = { mine: null, mods: {}, owned: [] };
  private hopT = 0;
  private note = '';
  private hinted = false;
  private readonly born = performance.now();

  constructor(private g: Game) {
    const css = document.createElement('style');
    css.textContent = `
#sw-garage { position: fixed; inset: 0; z-index: 18; display: none; font-family: 'Barlow', sans-serif; color: #fff; user-select: none; }
#sw-garage.on { display: block; }
#sw-garage .view { position: absolute; inset: 0; cursor: grab; } #sw-garage .view:active { cursor: grabbing; }
#sw-garage .side { position: absolute; right: 20px; top: 20px; bottom: 20px; width: min(404px, 46vw); display: flex; flex-direction: column; border-radius: 16px; background: rgba(14,12,22,.9); box-shadow: 0 18px 60px rgba(0,0,0,.45); overflow: hidden; }
#sw-garage header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 20px 22px 12px; }
#sw-garage h2 { margin: 0; font: 400 25px/1.1 'Bungee', 'Barlow', sans-serif; }
#sw-garage .cash { font: 800 19px/1 'Barlow Condensed', sans-serif; color: #7dffb0; }
#sw-garage .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; padding: 2px 22px 16px; }
#sw-garage .stats div { font: 600 12px/1 'Barlow', sans-serif; color: rgba(255,255,255,.72); }
#sw-garage .stats u { display: block; margin-top: 6px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.14); overflow: hidden; }
#sw-garage .stats i { display: block; height: 100%; background: #ffd166; transition: width .25s cubic-bezier(.2,.8,.2,1); }
#sw-garage nav { display: flex; gap: 4px; padding: 0 16px; border-bottom: 1px solid rgba(255,255,255,.1); }
#sw-garage nav button { flex: 1; padding: 11px 0 12px; border: 0; border-bottom: 3px solid transparent; background: none; color: rgba(255,255,255,.68); font: 700 15px/1 'Barlow', sans-serif; cursor: pointer; }
#sw-garage nav button:hover { color: #fff; } #sw-garage nav button.on { color: #ffd166; border-color: #ffd166; }
#sw-garage .body { flex: 1; overflow-y: auto; padding: 4px 22px 18px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.25) transparent; }
#sw-garage h3 { margin: 16px 0 8px; font: 700 14px/1 'Barlow', sans-serif; color: rgba(255,255,255,.75); display: flex; justify-content: space-between; }
#sw-garage h3 span { color: #fff; }
#sw-garage .sw { display: grid; grid-template-columns: repeat(12, 1fr); gap: 6px; }
#sw-garage .sw button { aspect-ratio: 1; min-width: 0; padding: 0; border: 2px solid rgba(255,255,255,.16); border-radius: 50%; cursor: pointer; transition: transform .12s; }
#sw-garage .sw button:hover { transform: scale(1.14); } #sw-garage .sw button.on { border-color: #fff; box-shadow: 0 0 0 2px #ffd166; }
#sw-garage .op { display: flex; flex-wrap: wrap; gap: 6px; }
#sw-garage .op button { padding: 9px 13px; border: 1px solid rgba(255,255,255,.16); border-radius: 9px; background: rgba(255,255,255,.06); color: #fff; font: 600 14px/1 'Barlow', sans-serif; cursor: pointer; }
#sw-garage .op button:hover { background: rgba(255,255,255,.15); } #sw-garage .op button.on { background: #ffd166; border-color: #ffd166; color: #24112e; }
#sw-garage .op button b { margin-left: 7px; color: #7dffb0; font-weight: 700; } #sw-garage .op button.on b { display: none; } #sw-garage .op button.poor b { color: #ff8d80; }
#sw-garage .op button em { display: inline-block; width: 10px; height: 10px; margin-right: 7px; border-radius: 50%; vertical-align: -1px; }
#sw-garage .cars { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 14px; }
#sw-garage .cars button { display: flex; flex-direction: column; gap: 5px; padding: 11px 12px; border: 1px solid rgba(255,255,255,.14); border-radius: 10px; background: rgba(255,255,255,.06); color: #fff; text-align: left; font: 700 15px/1.1 'Barlow', sans-serif; cursor: pointer; }
#sw-garage .cars button:hover { background: rgba(255,255,255,.15); } #sw-garage .cars button.on { background: #ffd166; border-color: #ffd166; color: #24112e; }
#sw-garage .cars small { font: 500 12.5px/1 'Barlow', sans-serif; opacity: .78; } #sw-garage .cars q { quotes: none; color: #ff7ac0; } #sw-garage .cars .on q { color: inherit; }
#sw-garage p { margin: 0; padding: 12px 22px; font: 600 14px/1.35 'Barlow', sans-serif; color: #ffb3a8; }
body.sw-shop #sw-chat, body.sw-shop #arsenal { visibility: hidden; }
#sw-garage footer { display: flex; gap: 8px; padding: 14px 22px 18px; border-top: 1px solid rgba(255,255,255,.1); }
#sw-garage footer button { padding: 13px 16px; border: 0; border-radius: 11px; font: 800 15px/1 'Barlow', sans-serif; cursor: pointer; background: rgba(255,255,255,.12); color: #fff; }
#sw-garage footer button:hover { background: rgba(255,255,255,.22); }
#sw-garage footer .go { flex: 1; background: #ffd166; color: #24112e; } #sw-garage footer .go:hover { background: #ffe19a; }
#sw-garage button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`.replaceAll('#sw-garage', ':is(#sw-garage, #sw-bench)'); // (the gun shop's bench, gunshop.ts, looks the same)
    document.head.appendChild(css);
    this.el = document.createElement('div');
    this.el.id = 'sw-garage';
    this.el.innerHTML = '<div class="view"></div><div class="side"></div>';
    document.body.appendChild(this.el);
    const view = this.el.firstElementChild as HTMLElement;
    view.addEventListener('pointerdown', (e) => {
      this.drag = true;
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointerup', () => (this.drag = false));
    view.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.yaw -= e.movementX * 0.008;
      this.tilt = THREE.MathUtils.clamp(this.tilt + e.movementY * 0.004, -0.02, 0.9);
    });
    view.addEventListener('wheel', (e) => (this.dist = THREE.MathUtils.clamp(this.dist + Math.sign(e.deltaY) * 0.08, 0.6, 1.8)), { passive: true });
    this.el.addEventListener('click', (e) => this.click(e.target as HTMLElement));
    this.load(g.d.params.has('fresh'));
  }
  /** this mode's, as it was left */
  /** a quarter off with the car wash (fronts.ts) */
  private off(n: number) {
    return this.g.fronts?.perk('wash') ? Math.round((n * 0.75) / 50) * 50 : n;
  }

  load(fresh = false) {
    const s = fresh ? null : readSave<{ mine?: string; mods?: Record<string, Mods>; owned?: string[] }>('garage');
    this.saved = { mine: s?.mine && CAR_SPECS[s.mine] ? s.mine : null, mods: s?.mods ?? {}, owned: s?.owned ?? [] };
  }

  /** the car you modded last (what a game starts in) */
  get mine() {
    return this.saved.mine;
  }
  private save() {
    if (this.g.d.params.has('fresh')) return;
    writeSave('garage', this.saved);
  }
  /** your own car: with what you did to it the last time */
  fit(v: Vehicle) {
    const m = this.saved.mods[v.type];
    if (m) dress(v, { ...stockMods(), ...m });
  }

  canOpen() {
    const g = this.g, v = g.inCar;
    return !!v && v.speed < 4 && !v.tumble && !v.airborne && v.sinking === 0 && g.health > 0 && !g.inCut && !g.apocalypse.active;
  }
  show() {
    const g = this.g, v = g.inCar;
    if (this.open) return;
    if (!v) return g.hud.toast('Get in a car first, then press <kbd>V</kbd>.', 3);
    if (!this.canOpen()) return g.hud.toast('Stop the car first, then press <kbd>V</kbd>.', 3);
    this.open = true;
    v.vel.set(0, 0);
    v.yawRate = 0;
    v.repair();
    if (!v.mods) dress(v, { ...stockMods(nearestColour(v.paint)), ...(this.saved.mods[v.type] ?? {}) });
    this.el.classList.add('on');
    document.body.classList.add('sw-shop');
    document.exitPointerLock?.();
    this.draw();
    g.audio.gun('wrench', 0.8);
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('on');
    document.body.classList.remove('sw-shop');
    const g = this.g, v = g.inCar;
    if (v) {
      g.camYaw = v.yaw + Math.PI;
      const m = v.mods, t: string[] = [];
      if (m?.nitro) t.push('<kbd>Shift</kbd> nitro');
      if (m?.hydro) t.push('<kbd>Z</kbd> hop');
      if (v.gun) t.push('<kbd>LMB</kbd> roof gun');
      if (t.length) g.hud.toast(t.join(' · '), 5);
    }
    try {
      void g.d.canvas.requestPointerLock?.()?.catch?.(() => undefined);
    } catch {
      /* the canvas asks again on mousedown */
    }
  }

  // ------------------------------------------------------------------------------------------ the panel
  private key(v: Vehicle, part: string, i: number) {
    return `${v.type}:${part}:${i}`;
  }
  private draw() {
    const v = this.g.inCar!, m = v.mods!, s = v.spec;
    const side = this.el.lastElementChild as HTMLElement;
    const top = side.querySelector('.body')?.scrollTop ?? 0;
    const bar = (n: string, k: number) => `<div>${n}<u><i style="width:${Math.round(THREE.MathUtils.clamp(k, 0.04, 1) * 100)}%"></i></u></div>`;
    const T = TABS[this.tab];
    let body = '';
    for (const p of T.parts) {
      if (p === 'second' && !m.livery && m.finish !== 4) continue;
      if (p === 'paint' || p === 'second') {
        const own = m[p];
        body += `<h3>${LABEL[p]}<span>${COLOURS[own].name}</span></h3><div class="sw">${COLOURS.map((c, i) => `<button data-p="${p}" data-i="${i}" class="${i === own ? 'on' : ''}" style="background:#${c.hex!.toString(16).padStart(6, '0')}" aria-label="${c.name}" title="${c.name}"></button>`).join('')}</div>`;
        continue;
      }
      body += `<h3>${LABEL[p]}</h3><div class="op">${(PARTS[p] as Choice[]).map((c, i) => {
        if (p === 'roof' && i > 4 && inStory()) return ''; // (no guns on the roof in the story)
        const owe = c.cost && !this.saved.owned.includes(this.key(v, p, i)) ? this.off(c.cost) : 0;
        return `<button data-p="${p}" data-i="${i}" class="${i === m[p] ? 'on' : ''}${owe > this.g.money ? ' poor' : ''}">${c.hex !== undefined ? `<em style="background:#${c.hex.toString(16).padStart(6, '0')}"></em>` : ''}${c.name}${owe ? `<b>$${owe.toLocaleString()}</b>` : ''}</button>`;
      }).join('')}</div>`;
    }
    if (T.name === 'Car')
      body = `<div class="cars">${Object.entries(CAR_SPECS).sort((a, b) => +NEW.has(b[0]) - +NEW.has(a[0])).map(([k, c]) => `<button data-car="${k}" class="${k === v.type ? 'on' : ''}">${c.name}<small>${NEW.has(k) ? '<q>New</q> · ' : ''}${Math.round(c.vmax * 2.237)} mph</small></button>`).join('')}</div>`;
    side.innerHTML = `<header><h2>${CAR_SPECS[v.type].name}</h2><div class="cash">$${this.g.money.toLocaleString()}</div></header>
<div class="stats">${bar('Speed', s.vmax / 150)}${bar('Power', s.accel / 30)}${bar('Grip', s.grip / 19)}${bar('Armour', [0.12, 0.4, 0.7, 1][m.armour])}</div>
<nav>${TABS.filter((t) => t.name !== 'Car' || !inStory()).map((t, i) => `<button data-tab="${i}" class="${i === this.tab ? 'on' : ''}">${t.name}</button>`).join('')}</nav>
<div class="body">${body}</div>${this.note ? `<p>${this.note}</p>` : ''}<footer><button data-do="rand">Surprise me</button><button data-do="stock">Reset</button><button class="go" data-do="go">Drive it</button></footer>`;
    side.querySelector('.body')!.scrollTop = top;
    this.note = '';
  }

  private click(t: HTMLElement) {
    const b = t.closest('button');
    const g = this.g, v = g.inCar;
    if (!b || !v || !v.mods) return;
    const d = b.dataset;
    if (d.tab) {
      this.tab = +d.tab;
      (this.el.querySelector('.body') as HTMLElement).scrollTop = 0;
      this.draw();
    } else if (d.car) this.swap(d.car);
    else if (d.do === 'go') this.close();
    else if (d.do === 'stock') this.put({ ...stockMods(nearestColour(new THREE.Color(CAR_SPECS[v.type].paints[0]))) });
    else if (d.do === 'rand') {
      const r = (n: number) => Math.floor(Math.random() * n), m = { ...v.mods };
      m.paint = r(COLOURS.length);
      m.second = r(COLOURS.length);
      for (const p of ['finish', 'livery', 'rims', 'size', 'height', 'neon', 'tint', 'wing', 'hood'] as PartId[]) m[p] = r(PARTS[p].length);
      m.roof = r(5);
      this.put(m);
    } else if (d.p) {
      const p = d.p as keyof Mods, i = +d.i!;
      const cost = p === 'paint' || p === 'second' ? 0 : this.off((PARTS[p] as Choice[])[i].cost ?? 0);
      const k = this.key(v, p, i);
      if (cost && !this.saved.owned.includes(k)) {
        if (g.money < cost) {
          this.note = `That costs $${cost.toLocaleString()} and you have $${g.money.toLocaleString()}. Missions, races and dogfights pay.`;
          this.draw();
          g.audio.gun('click', 0.8);
          return;
        }
        g.money -= cost;
        this.saved.owned.push(k);
        g.audio.burst('cash', 0.7);
      }
      const was = v.mods[p];
      this.put({ ...v.mods, [p]: i });
      if (p === 'paint' && was !== i && g.police.level > 0 && !g.police.watching(v.pos, 70)) {
        g.police.reset();
        g.hud.toast('New paint. The police are looking for another car.', 4);
      }
    }
  }
  private put(m: Mods) {
    const v = this.g.inCar!;
    const paint = v.mods && (m.paint !== v.mods.paint || m.second !== v.mods.second || m.finish !== v.mods.finish || m.livery !== v.mods.livery);
    dress(v, m);
    v.heaveV -= 0.35; // (it settles on its springs)
    this.saved.mods[v.type] = { ...m };
    this.saved.mine = v.type;
    this.save();
    this.g.audio.gun(paint ? 'spray' : 'wrench', 0.7);
    this.draw();
  }
  /** another car, where this one stands */
  swap(type: string) {
    const g = this.g, old = g.inCar;
    if (!old || old.type === type) return;
    const { x, z } = old.pos, yaw = old.yaw;
    const v = g.spawnCar(type, x, z, yaw);
    g.enter(v);
    g.removeCar(old);
    dress(v, { ...stockMods(nearestColour(v.paint)), ...(this.saved.mods[type] ?? {}) });
    this.saved.mine = type;
    this.save();
    if (this.open) this.draw();
    g.audio.gun('wrench', 0.8);
  }

  // ------------------------------------------------------------------------------------------ in the game
  camera(dt: number) {
    const v = this.g.inCar, cam = this.g.d.camera;
    if (!v) return;
    if (!this.drag) this.yaw += dt * 0.16;
    const L = v.meta.L, r = (L * 1.0 + 2.6) * this.dist, a = v.yaw + this.yaw;
    const at = v.pos.clone().setY(v.pos.y + v.ride + v.meta.H * 0.5);
    // (the panel covers the right: the car stands left of the middle)
    const w = Math.min(404, innerWidth * 0.46) / innerWidth;
    const off = r * Math.tan((24 * Math.PI) / 180) * cam.aspect * w;
    const sx = Math.cos(a), sz = -Math.sin(a);
    cam.fov = 48;
    cam.position.set(at.x + Math.sin(a) * Math.cos(this.tilt) * r + sx * off, Math.max(this.g.groundY(at.x, at.z) + 0.3, at.y + Math.sin(this.tilt) * r), at.z + Math.cos(a) * Math.cos(this.tilt) * r + sz * off);
    cam.lookAt(at.x + sx * off, at.y, at.z + sz * off);
    cam.updateProjectionMatrix();
  }

  /** the mods at work */
  drive(dt: number, v: Vehicle, alive: boolean) {
    const g = this.g, i = g.input, m = v.mods;
    if (!m) {
      v.boosting = false;
      return;
    }
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    // ---- nitro
    const burn = alive && !this.open && m.nitro > 0 && (i.down('ShiftLeft') || i.down('ShiftRight')) && v.nitro > (v.boosting ? 0 : 0.08) && v.health > 0 && !v.tumble && v.sinking === 0;
    if (burn && !v.boosting) {
      g.audio.gun('whoosh', 1);
      g.shake = Math.max(g.shake, 0.2);
    }
    v.boosting = burn;
    v.nitro = THREE.MathUtils.clamp(v.nitro + (burn ? -dt / (m.nitro === 2 ? 7 : 3.5) : dt / 14), 0, 1);
    if (burn) {
      v.throttle = 1;
      const back = new THREE.Vector3(-fx, 0.04, -fz);
      for (const s of [-1, 1]) {
        const p = new THREE.Vector3(v.pos.x - fx * (v.halfL + 0.05) + fz * s * v.halfW * 0.55, v.pos.y + v.ride + 0.32, v.pos.z - fz * (v.halfL + 0.05) - fx * s * v.halfW * 0.55);
        g.fx.nitro(p, back, v.vel);
      }
      g.shake = Math.max(g.shake, 0.06);
    }
    // ---- hydraulics
    this.hopT -= dt;
    if (alive && !this.open && m.hydro && i.hit('KeyZ') && this.hopT <= 0 && !v.airborne && !v.tumble && v.sinking === 0) {
      this.hopT = 0.35;
      v.vy = 5.4;
      v.airborne = true;
      v.air = 0.01;
      v.pos.y += 0.05;
      g.audio.gun('thump', 0.8);
    }
    // ---- the gun on the roof: looks where you look
    const gun = v.gun;
    if (!gun) return;
    gun.next -= dt;
    const on = alive && !this.open && !g.aiming && i.locked && i.mouse(0) && v.health > 0;
    const to = g.arsenal.insane.aimPoint(240);
    v.body.updateWorldMatrix(true, true);
    const l = gun.yaw.parent!.worldToLocal(to.clone()).sub(gun.yaw.position);
    const ya = Math.atan2(l.x, l.z);
    let da = ya - gun.yaw.rotation.y;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    gun.yaw.rotation.y += da * Math.min(1, dt * 14);
    gun.pitch.rotation.x = -THREE.MathUtils.clamp(Math.atan2(l.y - 0.24, Math.hypot(l.x, l.z)), -0.5, 1.2);
    gun.spinV += ((on ? 34 : 0) - gun.spinV) * Math.min(1, dt * 6);
    if (gun.spin) gun.spin.rotation.z += gun.spinV * dt;
    if (!on || gun.next > 0 || Math.abs(da) > 0.5 || (gun.spin && gun.spinV < 18)) return;
    gun.next = gun.kind === 'minigun' ? 0.045 : 0.24;
    const mz = gun.muzzles[0];
    if (gun.muzzles.length > 1) gun.muzzles.push(gun.muzzles.shift()!);
    gun.pitch.updateWorldMatrix(true, false);
    g.arsenal.mounted(gun.kind, gun.pitch.localToWorld(mz.clone()), v);
  }

  /** once, a while into the game, when you stop: say what V does */
  hint(v: Vehicle) {
    if (this.hinted || v.mods || v.speed > 1 || this.g.missions.active || performance.now() - this.born < 40000) return;
    this.hinted = true;
    this.g.hud.toast('<kbd>V</kbd> opens the garage: paint, wheels, nitro, guns on the roof.', 5);
  }
}
