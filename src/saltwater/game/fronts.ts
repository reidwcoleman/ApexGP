import * as THREE from 'three';
import type { Game } from './game';
import type { Lot } from '../world/map';
import { cash } from './wallet';

/**
 * Businesses you can buy (the phone's "Business" app). Each one fills its till while you play; you walk in and take
 * it (E at the door), or hire a manager who pays it into your account for a cut. Upgrades raise what it makes, and
 * each place gives you something of its own: a meal, a place to hide, cheaper kit, a cleaner take from the banks.
 * The Marlin crew lean on the ones without security now and then: get there in time or lose what is in the till.
 */

export type UpId = 'stock' | 'staff' | 'manager' | 'security';
export interface FrontSpec {
  id: string;
  name: string;
  kind: string;
  area: string;
  price: number;
  lot: string;
  near: [number, number];
  blurb: string;
  /** what owning it gets you, besides the money */
  perk: string;
  /** metres along the front from the middle of the building, to its own shop in a row */
  side?: number;
}

export const FRONTS: FrontSpec[] = [
  { id: 'cantina', name: 'Sol y Sal Cantina', kind: 'Restaurant', area: 'Little Calle', price: 60000, lot: 'shops_a', near: [-267, 31], side: -10.5, blurb: 'Twelve stools, one grill, the best Cuban sandwich on the bay.', perk: 'A free plate whenever you’re hurt: E at the door, back to full health.' },
  { id: 'spin', name: 'Spin Cycle Laundromat', kind: 'Laundromat', area: 'Midtown', price: 95000, lot: 'shops_b', near: [-315, -247], blurb: 'Forty machines that never seem to need a customer.', perk: 'Washes what you take from the banks: every bank job pays 10% more.' },
  { id: 'wash', name: 'Suds & Shine Car Wash', kind: 'Car wash', area: 'Downtown', price: 140000, lot: 'gas_a', near: [113, 28], blurb: 'Hand-dried, wax included, no questions about the dents.', perk: 'Your mechanic friends: everything in the garage costs a quarter less.' },
  { id: 'motel', name: 'Coral Motel', kind: 'Motel', area: 'Little Calle', price: 260000, lot: 'motel_a', near: [-161, 263], blurb: 'Pay by the night, the hour or not at all.', perk: 'A room that isn’t on any list: E at the door with up to three badges and they lose you. Once every four minutes.' },
  { id: 'club', name: 'The Neon Flamingo', kind: 'Nightclub', area: 'Ocean Drive', price: 480000, lot: 'deco_c', near: [579, 248], blurb: 'Pink light, a queue round the block, a back room.', perk: 'Takes twice as much after dark.' },
  { id: 'yard', name: 'Tidewater Warehouse', kind: 'Import yard', area: 'The Port', price: 750000, lot: 'ware_a', near: [-322, -745], blurb: 'Containers in, containers out. Some of them are even on the manifest.', perk: 'Armour, the doctor and ammo on the phone cost half.' },
  { id: 'tower', name: 'Bayview Tower, top floor', kind: 'Offices', area: 'Downtown', price: 2400000, lot: 'tower_a', near: [-2, -304], blurb: 'A brass plate in the lobby and a dozen companies nobody has heard of.', perk: 'The lawyer and the man inside cost half.' },
];

export const UPS: { id: UpId; name: string; part: number; s: string }[] = [
  { id: 'stock', name: 'Better stock', part: 0.3, s: 'Makes 40% more.' },
  { id: 'staff', name: 'More staff', part: 0.4, s: 'Makes another 40% more.' },
  { id: 'manager', name: 'A manager', part: 0.25, s: 'Pays the till into your account every minute, keeps 10%.' },
  { id: 'security', name: 'Security', part: 0.2, s: 'The Marlin crew leave it alone.' },
];
export const upPrice = (f: FrontSpec, u: UpId) => Math.round((f.price * UPS.find((q) => q.id === u)!.part) / 500) * 500;

export interface Owned {
  ups: UpId[];
  till: number;
  /** what it has made, all told */
  made: number;
}

interface Place {
  spec: FrontSpec;
  lot: Lot;
  door: { x: number; z: number };
}

export class Fronts {
  readonly places: Place[] = [];
  /** called to open the phone at a business for sale */
  onSale: ((id: string) => void) | null = null;
  /** a shakedown under way */
  hit: { id: string; t: number } | null = null;
  /** what the managers paid in since the phone last showed it */
  paidIn = 0;
  private raidT = 480 + Math.random() * 240;
  private payT = 60;
  private hideT = 0;
  private busy = 0;
  private marks: THREE.InstancedMesh;
  private marked = '';

  constructor(private g: Game) {
    for (const spec of FRONTS) {
      const lot = g.lot(spec.lot, { x: spec.near[0], z: spec.near[1] });
      const d = g.front(lot, 1.6), sd = spec.side ?? 0;
      this.places.push({ spec, lot, door: { x: d.x + Math.cos(lot.rot) * sd, z: d.z - Math.sin(lot.rot) * sd } });
    }
    // a low gold ring at the door of every one of yours
    this.marks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), FRONTS.length);
    this.marks.frustumCulled = false;
    this.marks.count = 0;
    g.d.scene.add(this.marks);    // a sign over every door: its name, and whether it's for sale
    for (const p of this.places) {
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 128;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
      const fx = Math.sin(p.lot.rot), fz = Math.cos(p.lot.rot), back = 1.2;
      m.position.set(p.door.x - fx * back, g.kerbY(p.door.x, p.door.z) + 3.05, p.door.z - fz * back);
      m.rotation.y = p.lot.rot;
      g.d.scene.add(m);
      this.signs.push({ cv, tex, id: p.spec.id });
    }
    this.paintSigns();
    // (again once the sign font is in)
    document.fonts?.ready.then(() => ((this.signed = '#'), this.paintSigns()));
  }
  private signs: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; id: string }[] = [];
  private signed = '';
  private paintSigns() {
    const key = Object.keys(this.own).sort().join();
    if (key === this.signed) return;
    this.signed = key;
    for (const s of this.signs) {
      const c = s.cv.getContext('2d')!, f = this.spec(s.id), own = this.owns(s.id);
      c.clearRect(0, 0, 512, 128);
      c.fillStyle = own ? '#1c1410' : '#f5efe4';
      c.beginPath();
      c.roundRect(4, 4, 504, 120, 22);
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = own ? '#ffc94d' : '#c8bba5';
      c.stroke();
      c.textAlign = 'center';
      c.fillStyle = own ? '#ffd76a' : '#2a1c22';
      const name = f.name.replace(', top floor', '');
      let px = 46;
      do c.font = `800 ${px}px Barlow, sans-serif`;
      while (c.measureText(name).width > 470 && --px > 24);
      c.fillText(name, 256, own ? 78 : 60);
      if (!own) {
        c.fillStyle = '#b0455a';
        c.font = '700 30px Barlow, sans-serif';
        c.fillText(`For sale · ${cash(f.price)}`, 256, 104);
      }
      s.tex.needsUpdate = true;
    }
  }

  get own(): Record<string, Owned> {
    return this.g.wallet.fronts;
  }
  owns(id: string) {
    return !!this.own[id];
  }
  has(id: string, u: UpId) {
    return !!this.own[id]?.ups.includes(u);
  }
  /** a business's perk, if it is yours */
  perk(id: string) {
    return this.owns(id);
  }
  place(id: string) {
    return this.places.find((p) => p.spec.id === id)!;
  }
  spec(id: string) {
    return FRONTS.find((f) => f.id === id)!;
  }
  /** what it makes a minute, as it stands (and at this hour) */
  rate(id: string, owned = this.own[id]) {
    const f = this.spec(id);
    let r = f.price * 0.0025;
    if (owned?.ups.includes('stock')) r *= 1.4;
    if (owned?.ups.includes('staff')) r *= 1.4;
    if (id === 'club' && this.g.d.sky.night > 0.45) r *= 2;
    return r;
  }
  /** the most a till holds: half an hour of takings */
  cap(id: string) {
    return this.rate(id) * 30;
  }
  get tills() {
    return Object.values(this.own).reduce((a, o) => a + o.till, 0);
  }
  get worth() {
    return Object.entries(this.own).reduce((a, [id, o]) => a + this.spec(id).price + o.ups.reduce((b, u) => b + upPrice(this.spec(id), u), 0), 0);
  }

  buy(id: string) {
    this.own[id] = { ups: [], till: 0, made: 0 };
    this.g.wallet.save();
  }
  upgrade(id: string, u: UpId) {
    const o = this.own[id];
    if (o && !o.ups.includes(u)) o.ups.push(u);
    this.g.wallet.save();
  }
  sell(id: string): number {
    const o = this.own[id];
    if (!o) return 0;
    const n = Math.round(this.spec(id).price * 0.6 + o.till);
    delete this.own[id];
    if (this.hit?.id === id) this.hit = null;
    this.g.wallet.save();
    return n;
  }
  collect(id: string): number {
    const o = this.own[id];
    if (!o || o.till < 1) return 0;
    const n = Math.floor(o.till);
    o.till -= n;
    this.g.wallet.save();
    return n;
  }

  update(dt: number) {
    const g = this.g, own = this.own, ids = Object.keys(own);
    this.busy -= dt;
    this.hideT -= dt;
    for (const id of ids) {
      const o = own[id], n = (this.rate(id) * dt) / 60;
      o.till = Math.min(o.till + n, this.cap(id));
      o.made += n;
    }
    // the managers pay in
    if (ids.length && (this.payT -= dt) <= 0) {
      this.payT = 60;
      let n = 0;
      for (const id of ids) if (own[id].ups.includes('manager') && own[id].till >= 1) n += Math.floor(own[id].till * 0.9), (own[id].till = 0);
      if (n) {
        g.money += n;
        this.paidIn += n;
      }
      g.wallet.save();
    }
    // the Marlin crew
    const easy = ids.filter((id) => !own[id].ups.includes('security') && own[id].till > this.rate(id) * 4);
    if (!this.hit && !g.missions.active && !g.banks.job && easy.length && (this.raidT -= dt) <= 0) {
      this.raidT = 420 + Math.random() * 300;
      const id = easy[Math.floor(Math.random() * easy.length)];
      this.hit = { id, t: 120 };
      g.extras.waypoint = { ...this.place(id).door };
      g.hud.toast(`Two of the Marlin crew are leaning on <b>${this.spec(id).name}</b>. Get there in two minutes or they empty the till. It’s on your radar.`, 8);
      g.audio.burst('thud', 0.5);
    }
    if (this.hit) {
      const h = this.hit, d = this.place(h.id).door, P = g.player.pos;
      h.t -= dt;
      if (Math.hypot(P.x - d.x, P.z - d.z) < 28) {
        this.hit = null;
        const tip = Math.round(this.rate(h.id) * 3);
        g.money += tip;
        g.hud.toast(`They saw you coming and ran. The till’s safe, and the staff found <b>${cash(tip)}</b> they dropped.`, 6);
        g.audio.burst('cash');
        if (g.extras.waypoint && Math.hypot(g.extras.waypoint.x - d.x, g.extras.waypoint.z - d.z) < 1) g.extras.waypoint = null;
      } else if (h.t <= 0) {
        this.hit = null;
        const o = own[h.id];
        const lost = o ? Math.floor(o.till) : 0;
        if (o) o.till = 0;
        g.wallet.save();
        g.hud.toast(`Too late: they took <b>${cash(lost)}</b> from ${this.spec(h.id).name}. Security would have stopped it.`, 7);
      }
    }
    this.paintSigns();
    const key = ids.join();
    if (key !== this.marked) {
      this.marked = key;
      const m = new THREE.Matrix4(), mine = this.places.filter((p) => this.owns(p.spec.id));
      mine.forEach((p, i) => this.marks.setMatrixAt(i, m.makeTranslation(p.door.x, g.kerbY(p.door.x, p.door.z) + 0.26, p.door.z)));
      this.marks.count = mine.length;
      this.marks.instanceMatrix.needsUpdate = true;
    }
  }

  /** what E does at a business's door */
  foot(): string | null {
    const g = this.g, e = g.input.hit('KeyE') && this.busy <= 0, P = g.me.pos;
    for (const p of this.places) {
      const id = p.spec.id;
      if (Math.abs(P.x - p.door.x) + Math.abs(P.z - p.door.z) > 3 || Math.hypot(P.x - p.door.x, P.z - p.door.z) > 1.7) continue;
      if (!this.owns(id)) {
        if (e) this.onSale?.(id);
        return `<kbd>E</kbd>For sale: ${p.spec.name} · ${cash(p.spec.price)}`;
      }
      const o = this.own[id];
      if (id === 'motel' && g.police.level > 0) {
        if (g.police.level > 3) return 'Too hot even for the Coral Motel';
        if (this.hideT > 0) return `The room’s not ready · ${Math.ceil(this.hideT)} s`;
        if (e) {
          this.busy = 1;
          this.hideT = 240;
          g.police.clear();
          g.hud.toast('Room 9, curtains drawn. They drive straight past.', 4);
        }
        return '<kbd>E</kbd>Lie low in room 9';
      }
      if (id === 'cantina' && g.health < 100 && o.till < 1) {
        if (e) {
          this.busy = 1;
          g.health = 100;
          g.hud.toast('Ropa vieja and a cafecito. Good as new.', 3);
        }
        return '<kbd>E</kbd>Eat on the house';
      }
      if (o.till < 1) return `${p.spec.name}: the till’s empty`;
      if (e) {
        this.busy = 0.6;
        const n = this.collect(id);
        g.pay(n);
        g.hud.toast(`${p.spec.name}: <b>+${cash(n)}</b>`, 3);
        if (id === 'cantina' && g.health < 100) g.health = 100;
      }
      return `<kbd>E</kbd>Take the till · ${cash(o.till)}`;
    }
    return null;
  }

  blips(): { x: number; z: number; kind: 'biz' | 'target' }[] {
    const out: { x: number; z: number; kind: 'biz' | 'target' }[] = this.places.filter((p) => this.owns(p.spec.id)).map((p) => ({ x: p.door.x, z: p.door.z, kind: 'biz' as const }));
    if (this.hit) {
      const d = this.place(this.hit.id).door;
      out.push({ x: d.x, z: d.z, kind: 'target' });
    }
    return out;
  }
}
