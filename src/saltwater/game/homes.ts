import * as THREE from 'three';
import type { Game } from './game';
import type { Lot } from '../world/map';
import type { Box } from '../physics/collide';
import { makeKitMaterial } from '../render/kitMaterial';
import { LITE, L } from '../lite/lite';
import { cash } from './wallet';

/**
 * Homes. Real houses and blocks in the city, bought on the phone. Walk to the front door of one that is yours and you
 * can go in: one furnished room with a glass wall (kiln/saltwater/props/home.kiln.js), hung out over the water looking
 * back at the skyline, higher up the dearer the place. Sleep (time passes, you are patched up), change your shirt, pick
 * up the rent the others have made. Go down and you wake at home, with no hospital bill.
 */

export interface HomeSpec {
  id: string;
  name: string;
  area: string;
  price: number;
  /** the building, and roughly where */
  lot: string;
  near: [number, number];
  /** how high its view is */
  up: number;
  blurb: string;
}

export const HOMES: HomeSpec[] = [
  { id: 'bungalow', name: 'Pelican Bungalow', area: 'Little Calle', price: 38000, lot: 'house_b', near: [-199, 38], up: 4, blurb: 'Two rooms, one lemon tree, a very quiet neighbour.' },
  { id: 'terrace', name: 'Calle Terrace', area: 'Little Calle', price: 85000, lot: 'house_c', near: [-49, -23], up: 7, blurb: 'Coffee downstairs, dominoes across the road.' },
  { id: 'cottage', name: 'Flamingo Cottage', area: 'The Island', price: 165000, lot: 'house_d', near: [478, -389], up: 8, blurb: 'Five minutes from the sand. Pink, obviously.' },
  { id: 'deco', name: 'Moonray Loft', area: 'Ocean Drive', price: 340000, lot: 'deco_b', near: [579, 26], up: 22, blurb: 'Neon outside the window, the beach over the road.' },
  { id: 'villa', name: 'Grove Villa', area: 'The Grove', price: 620000, lot: 'house_a', near: [118, 694], up: 11, blurb: 'Old banyans, high walls, no questions.' },
  { id: 'keys', name: 'Last Key House', area: 'Last Key', price: 980000, lot: 'house_a', near: [420, 1668], up: 6, blurb: 'The end of the road, with a dock and a sunset.' },
  { id: 'estate', name: 'Casa Luna', area: 'The Estates', price: 1750000, lot: 'med_a', near: [-316, 1037], up: 14, blurb: 'Gates. A drive. A drive with a name.' },
  { id: 'penthouse', name: 'Skyline Penthouse', area: 'Downtown', price: 3200000, lot: 'condo_a', near: [-48, -487], up: 62, blurb: 'The top of the bay. You can see every bank from here.' },
];
/** what a place makes, a minute */
export const rentOf = (h: HomeSpec) => Math.round((h.price * 0.0016) / 5) * 5;

const SHIRTS: [string, number][] = [['Coral', 0xff6f59], ['Mint', 0x8fd6c0], ['Midnight', 0x1d2a3a], ['Lemon', 0xffd23f], ['Grape', 0x6c5ce7], ['White', 0xf4f1ea], ['Scarlet', 0xd8262f], ['Ocean', 0x2457c5]];
/** where the room hangs: off the beach, its glass towards the city */
const AT = { x: 812, z: -20 };
const TURN = -Math.PI / 2;

interface Place {
  spec: HomeSpec;
  lot: Lot;
  door: { x: number; z: number };
}

export class Homes {
  readonly places: Place[] = [];
  /** the home you are inside */
  inside: HomeSpec | null = null;
  /** called to open the phone at a home for sale */
  onSale: ((id: string) => void) | null = null;
  private room: THREE.Group;
  private walls: Box[] = [];
  private bundles: THREE.Mesh[] = [];
  private marks: THREE.InstancedMesh;
  private marked = '';
  private fade: HTMLDivElement;
  private busy = 0;
  private rentT = 60;

  constructor(private g: Game) {
    const kit = g.d.city.kits.props, city = g.d.city;
    for (const spec of HOMES) {
      const lot = g.lot(spec.lot, { x: spec.near[0], z: spec.near[1] });
      this.places.push({ spec, lot, door: g.front(lot, 1.6) });
    }
    const mesh = (name: string) => {
      const o = kit.objects.get(name);
      const m = new THREE.Mesh(o?.geometry ?? new THREE.BoxGeometry(0.01, 0.01, 0.01), makeKitMaterial({ albedo: g.d.tex.albedo, normal: g.d.tex.normal, ao: o?.ao, grime: false }));
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    this.room = new THREE.Group();
    this.room.position.set(AT.x, 0, AT.z);
    this.room.rotation.y = TURN;
    this.room.visible = false;
    this.room.add(mesh('home_in'));
    const b0 = mesh('cash_bundle');
    for (let i = 0; i < 24; i++) {
      const m = i ? new THREE.Mesh(b0.geometry, b0.material) : b0;
      m.position.set(-1.75 + (i % 4) * 0.35, 0.42 + Math.floor(i / 12) * 0.086, 1.22 + (Math.floor(i / 4) % 3) * 0.24);
      m.rotation.y = ((i * 37) % 11) * 0.03 - 0.15;
      m.visible = false;
      this.bundles.push(m);
      this.room.add(m);
    }
    g.d.scene.add(this.room);
    const c = Math.cos(TURN), s = Math.sin(TURN);
    for (const [bx, by, w, d, r, h] of kit.objects.get('home_in')?.colliders ?? []) {
      const b = city.collide.add(AT.x + bx * c - by * s, AT.z - bx * s - by * c, w / 2, d / 2, TURN + r, h, h > 2.5 ? 'building' : 'prop');
      b.alive = false;
      this.walls.push(b);
    }
    // a low green ring at every front door of yours
    this.marks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), HOMES.length);
    this.marks.frustumCulled = false;
    this.marks.count = 0;
    g.d.scene.add(this.marks);
    this.fade = document.createElement('div');
    this.fade.style.cssText = 'position:fixed;inset:0;z-index:13;background:#05070b;opacity:0;pointer-events:none;transition:opacity .28s;display:none';
    document.body.appendChild(this.fade);
    this.dress();
  }

  owns(id: string) {
    return this.g.wallet.homes.includes(id);
  }
  get mine(): Place[] {
    return this.places.filter((p) => this.owns(p.spec.id));
  }
  place(id: string) {
    return this.places.find((p) => p.spec.id === id)!;
  }
  /** the nearest of yours */
  nearest(x: number, z: number): Place | null {
    let best: Place | null = null, bd = Infinity;
    for (const p of this.mine) {
      const d = Math.hypot(p.door.x - x, p.door.z - z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** the floor, when you are in */
  floor(x: number, z: number): number | null {
    return this.inside && Math.abs(x - AT.x) < 9 && Math.abs(z - AT.z) < 9 ? this.inside.up : null;
  }
  get roof() {
    return this.inside ? this.inside.up + 2.75 : Infinity;
  }
  private local() {
    const P = this.g.me.pos, dx = P.x - AT.x, dz = P.z - AT.z, c = Math.cos(TURN), s = Math.sin(TURN);
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  }
  private put(lx: number, lz: number, y: number, turn: number) {
    const g = this.g, c = Math.cos(TURN), s = Math.sin(TURN);
    g.me.pos.set(AT.x + lx * c + lz * s, y, AT.z - lx * s + lz * c);
    g.me.vel.set(0, 0);
    g.me.heading = TURN + turn;
    g.camYaw = g.me.heading + Math.PI;
    g.camPitch = -0.12;
  }

  /** dark, then `what`, then light again */
  blink(what: () => void, secs = 0.32) {
    if (this.busy > 0) return;
    this.busy = secs * 2 + 0.4;
    this.fade.style.display = 'block';
    void this.fade.offsetWidth;
    this.fade.style.opacity = '1';
    setTimeout(() => {
      what();
      setTimeout(() => (this.fade.style.opacity = '0'), 120);
      setTimeout(() => (this.fade.style.display = 'none'), 480);
    }, secs * 1000);
  }

  enter(p: Place) {
    this.blink(() => {
      this.inside = p.spec;
      this.room.position.y = p.spec.up;
      this.room.visible = true;
      this.room.updateMatrixWorld(true);
      for (const w of this.walls) {
        w.alive = true;
        w.y0 = p.spec.up;
      }
      this.put(-3.0, -2.9, p.spec.up, 1.25);
      this.pile();
      this.g.hud.area(p.spec.name, p.spec.area);
      this.g.saveNow();
      if (this.g.wallet.tip('home')) this.g.hud.toast('Home. <b>Sleep</b> in the bed, pick a shirt from the <b>wardrobe</b>, and the rent turns up on the <b>table</b>.', 8);
    });
  }
  leave(quick = false) {
    const h = this.inside;
    if (!h) return;
    const go = () => {
      this.inside = null;
      this.room.visible = false;
      for (const w of this.walls) w.alive = false;
      if (LITE) L.uRoomAt.value.y = -1e4;
      const p = this.place(h.id), g = this.g;
      if (quick) return;
      g.me.pos.set(p.door.x, g.kerbY(p.door.x, p.door.z), p.door.z);
      g.me.vel.set(0, 0);
      g.me.heading = p.lot.rot;
      g.camYaw = p.lot.rot + Math.PI;
    };
    if (quick) go();
    else this.blink(go);
  }

  /** what E does here: a front door, or the things in the room */
  foot(): string | null {
    const g = this.g, e = g.input.hit('KeyE') && this.busy <= 0;
    if (!this.inside) {
      const P = g.me.pos;
      for (const p of this.places) {
        if (Math.abs(P.x - p.door.x) + Math.abs(P.z - p.door.z) > 3 || Math.hypot(P.x - p.door.x, P.z - p.door.z) > 1.7) continue;
        if (!this.owns(p.spec.id)) {
          if (e) this.onSale?.(p.spec.id);
          return `<kbd>E</kbd>For sale: ${p.spec.name} · ${cash(p.spec.price)}`;
        }
        if (g.missions.active) return null;
        if (g.police.level > 0) return 'Not with the police outside';
        if (g.banks.bag > 0) return 'Lose the heat first, then go home';
        if (e) this.enter(p);
        return `<kbd>E</kbd>Go in · ${p.spec.name}`;
      }
      return null;
    }
    const p = this.local(), w = g.wallet;
    const at = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    if (at(-4.6, -3.7, 0.85)) {
      if (e) this.leave();
      return '<kbd>E</kbd>Go out';
    }
    if (at(-1.2, 1.5, 1.5)) {
      if (w.rent < 1) return w.homes.length ? 'The table’s bare. The rent comes in as you play' : null;
      if (e) {
        const n = Math.round(w.rent);
        w.rent = 0;
        w.save();
        g.pay(n);
        this.pile();
        g.hud.toast(`Rent: <b>+${cash(n)}</b>`, 3);
      }
      return `<kbd>E</kbd>Pick up the rent · ${cash(w.rent)}`;
    }
    if (at(3.9, -1.9, 1.3) || at(5.2, -0.5, 1) || at(5.2, -3.3, 1)) {
      const night = g.d.sky.night > 0.4;
      if (e)
        this.blink(() => {
          g.hour(night ? 8.5 : 20.6);
          g.health = 100;
          g.armour = Math.max(g.armour, 50);
          g.saveNow();
          g.hud.toast(night ? 'Morning. All patched up.' : 'You sleep until dark. All patched up.', 4);
        }, 0.9);
      return `<kbd>E</kbd>Sleep until ${night ? 'morning' : 'dark'}`;
    }
    if (at(1.5, -3.1, 1)) {
      if (e) {
        w.shirt = w.shirt + 1 >= SHIRTS.length ? -1 : w.shirt + 1;
        w.save();
        this.dress();
        g.hud.toast(w.shirt < 0 ? 'The old one. Classic.' : `${SHIRTS[w.shirt][0]}. Suits you.`, 2);
      }
      return '<kbd>E</kbd>Change shirt';
    }
    return null;
  }

  /** the shirt from the wardrobe */
  private dress() {
    const i = this.g.wallet.shirt, me = this.g.me;
    me.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      const u = m && !Array.isArray(m) ? (m.userData.cloth as Record<string, THREE.IUniform> | undefined) : undefined;
      if (!u?.uTopC || !u.uTint) return;
      m!.userData.was ??= { c: (u.uTopC.value as THREE.Color).clone(), t: u.uTint.value };
      const was = m!.userData.was as { c: THREE.Color; t: number };
      if (i < 0) {
        (u.uTopC.value as THREE.Color).copy(was.c);
        u.uTint.value = was.t;
      } else {
        (u.uTopC.value as THREE.Color).set(SHIRTS[i][1]);
        u.uTint.value = 0.85;
      }
    });
  }

  /** the notes on the table: a bundle for every so much */
  private pile() {
    const n = Math.min(this.bundles.length, Math.ceil(this.g.wallet.rent / 250));
    this.bundles.forEach((m, i) => (m.visible = i < n));
  }

  /** where you wake after going down, if there is a home (else the hospital) */
  bed(): { x: number; z: number } | null {
    const P = this.g.me.pos, p = this.nearest(P.x, P.z);
    return p ? p.door : null;
  }

  update(dt: number) {
    const g = this.g, w = g.wallet;
    this.busy -= dt;
    if (w.homes.length && (this.rentT -= dt) <= 0) {
      this.rentT = 60;
      w.rent = Math.min(w.rent + this.mine.reduce((a, p) => a + rentOf(p.spec), 0), this.mine.reduce((a, p) => a + rentOf(p.spec), 0) * 60);
      w.save();
      if (this.inside) this.pile();
    }
    const key = w.homes.join();
    if (key !== this.marked) {
      this.marked = key;
      const m = new THREE.Matrix4();
      this.mine.forEach((p, i) => this.marks.setMatrixAt(i, m.makeTranslation(p.door.x, g.kerbY(p.door.x, p.door.z) + 0.26, p.door.z)));
      this.marks.count = this.mine.length;
      this.marks.instanceMatrix.needsUpdate = true;
    }
    if (this.inside && LITE) {
      L.uRoomAt.value.set(AT.x, this.inside.up + 1.4, AT.z);
      L.uRoomR.value.set(4.3, 1.7, 6.6);
    }
  }

  blips(): { x: number; z: number; kind: 'home' }[] {
    return this.mine.map((p) => ({ x: p.door.x, z: p.door.z, kind: 'home' as const }));
  }
}
