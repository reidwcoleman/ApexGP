import * as THREE from 'three';
import type { Game } from './game';
import type { Lot } from '../world/map';
import type { Box } from '../physics/collide';
import type { Human } from '../entities/human';
import { makeKitMaterial } from '../render/kitMaterial';
import { LITE, L } from '../lite/lite';
import { cash } from './wallet';
import { planBoard, shareOut, CUT, type Way } from '../ui/heistboard';
import type { Check } from './guide';
import type { Vehicle } from '../entities/vehicle';

/**
 * Robbing the bank. Coral Bay Bank has four branches you can walk into (kiln/saltwater/buildings/bank.lib.js has the
 * plan, the numbers below are from it). Hold the place up, empty the tills, get the strongroom open (crack the lock by
 * hand, set a drill, or blow it), fill the bag, and get clear of the police with it: the money is only yours once
 * nobody is looking for you. Go down or get arrested and it stays behind.
 *
 * There is one set of doors, trolleys and gold, set up at whichever branch you are near.
 */

interface Branch {
  id: string;
  name: string;
  /** how much more than the first one it holds */
  k: number;
  lot: Lot;
  /** the model's origin, and its turn */
  x: number;
  z: number;
  c: number;
  s: number;
  /** closed until (seconds of play) */
  shut: number;
  /** solid things that are only there at times: the strongroom door, the trolleys and gold */
  door: Box;
  loads: Box[];
}

interface Load {
  root: THREE.Group;
  pile: THREE.Mesh;
  kind: 'cash' | 'gold';
  worth: number;
  left: number;
  x: number;
  z: number;
}

type Vault = 'locked' | 'drilling' | 'opening' | 'open';

interface Job {
  b: Branch;
  t: number;
  alarmIn: number;
  alarm: boolean;
  /** police badges were up at some point */
  seen: boolean;
  out: boolean;
  /** planned (the board), or walked in off the street */
  way: Way | null;
  crew: string[];
  /** people hurt, money gone in the bag by the crew's hands */
  hurt: number;
}

const NAMES: [string, string, number][] = [
  ['island', 'Island branch', 1],
  ['calle', 'Calle Ocho branch', 1.35],
  ['south', 'South Calle branch', 1.7],
  ['grove', 'Grove head office', 2.4],
];
const FLOOR = 0.15;
const HINGE: [number, number, number] = [7.15, 1.35, -0.8];
const VAULT_AT: [number, number] = [9, 0.7];
const LOADS: { kind: 'cash' | 'gold'; x: number; z: number; rot: number; worth: number }[] = [
  { kind: 'cash', x: 5.6, z: -2.9, rot: Math.PI / 2, worth: 13000 },
  { kind: 'cash', x: 6.9, z: -5.3, rot: 0, worth: 13000 },
  { kind: 'cash', x: 11.2, z: -5.3, rot: 0, worth: 13000 },
  { kind: 'gold', x: 13.2, z: -2.7, rot: 0.2, worth: 21000 },
  { kind: 'gold', x: 9.05, z: -4.7, rot: 0, worth: 21000 },
];
const TILLS = [-11.3, -8, -4.7];
const CLOSED_FOR = 240;
const BOXES = 8;
const JUNK = ['A stack of love letters.', 'Somebody’s baby teeth.', 'A signed photo of a pelican.', 'Deeds to a swamp.', 'A single left shoe.'];
const FINDS = ['Loose diamonds', 'A pearl necklace', 'Bearer bonds', 'A gold watch', 'A roll of hundreds', 'Rare coins'];

export class Banks {
  readonly branches: Branch[] = [];
  job: Job | null = null;
  /** in the bag, not yet yours */
  bag = 0;
  private clock = 0;
  private at: Branch | null = null;
  private set: THREE.Group;
  private door: THREE.Group;
  private wheel: THREE.Mesh;
  private drill: THREE.Mesh;
  private sack: THREE.Mesh;
  private loads: Load[] = [];
  private staff: Human[] = [];
  private guard: Human | null = null;
  private guardT = 0;
  vault: Vault = 'locked';
  private swing = 0;
  private blown = false;
  private drillT = 0;
  private jam = 0;
  private tills = [0, 0, 0];
  private boxes = BOXES;
  private boxT = 0;
  private bellT = 0;
  private tickT = 0;
  private fullSaid = false;
  /** today's fat one: half as much again in it */
  hot = Math.floor(Math.random() * NAMES.length);

  // cracking the lock: a needle going round, a notch to stop it in, four tumblers
  private crack: { n: number; a: number; notch: number; w: number; v: number; miss: number; flash: number; t: number } | null = null;
  private dial: HTMLDivElement;
  private bagEl: HTMLDivElement;
  private v = new THREE.Vector3();
  /** the job as planned on the board, until it is over */
  plan: { b: Branch; way: Way; crew: string[]; car: Vehicle | null; story: boolean } | null = null;
  private board: (() => void) | null = null;
  private fuse = 0;
  private bomb: THREE.Mesh | null = null;
  /** the last one's end, for the story: how it went */
  result: { took: number; ok: boolean } | null = null;
  /** a mission is on, and it isn't about a bank */
  private get off() {
    return !!this.g.missions.active && !this.plan?.story;
  }
  get planning() {
    return !!this.board;
  }

  constructor(private g: Game) {
    const kit = g.d.city.kits.props, city = g.d.city;
    const ko = city.kits.buildings.objects.get('bank_a');
    const mesh = (name: string) => {
      const o = kit.objects.get(name);
      const m = new THREE.Mesh(o?.geometry ?? new THREE.BoxGeometry(0.01, 0.01, 0.01), makeKitMaterial({ albedo: g.d.tex.albedo, normal: g.d.tex.normal, ao: o?.ao, grime: false }));
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    this.set = new THREE.Group();
    this.set.visible = false;
    this.door = new THREE.Group();
    this.door.position.set(...HINGE);
    this.door.add(mesh('vault_door'));
    this.wheel = mesh('vault_wheel');
    this.wheel.position.set(1.85, 0, 0.34);
    this.door.add(this.wheel);
    this.drill = mesh('drill');
    this.drill.position.set(1.85 + 0.62, 0.05 - 1, 0.28);
    this.drill.visible = false;
    this.door.add(this.drill);
    this.set.add(this.door);
    for (const l of LOADS) {
      const root = new THREE.Group();
      root.position.set(l.x, FLOOR, l.z);
      root.rotation.y = l.rot;
      const base = mesh(l.kind === 'cash' ? 'cash_cart' : 'gold_pallet'), pile = mesh(l.kind === 'cash' ? 'cash_load' : 'gold_load');
      pile.position.y = l.kind === 'cash' ? 0.55 : 0.14;
      root.add(base, pile);
      this.set.add(root);
      this.loads.push({ root, pile, kind: l.kind, worth: l.worth, left: 0, x: l.x, z: l.z });
    }
    g.d.scene.add(this.set);
    this.sack = mesh('loot_bag');
    this.sack.visible = false;
    g.d.scene.add(this.sack);
    if (ko)
      city.map.banks.forEach((lot, i) => {
        const [id, name, k] = NAMES[i];
        const ox = (ko.min.x + ko.max.x) / 2, oz = (ko.min.z + ko.max.z) / 2, c = Math.cos(lot.rot), s = Math.sin(lot.rot);
        const b = { id, name, k, lot, x: lot.x - (ox * c + oz * s), z: lot.z - (-ox * s + oz * c), c, s, shut: 0 } as Branch;
        const solid = (lx: number, lz: number, hx: number, hz: number, rot: number, h: number, kind: Box['kind']) => {
          const w = this.out(b, lx, lz);
          const box = city.collide.add(w.x, w.z, hx, hz, lot.rot + rot, h, kind);
          box.alive = false;
          return box;
        };
        b.door = solid(VAULT_AT[0], -0.95, 1.7, 0.35, 0, 3.2, 'building');
        b.loads = LOADS.map((l) => (l.kind === 'cash' ? solid(l.x, l.z, 0.75, 0.42, l.rot, 1, 'prop') : solid(l.x, l.z, 0.48, 0.48, l.rot, 0.5, 'prop')));
        this.branches.push(b);
      });
    // ---- the dial, and the line for the bag under the money
    const css = document.createElement('style');
    css.textContent = `
#sw-crack { position: fixed; left: calc(50% + min(25vw, 350px)); top: 67%; transform: translate(-50%, -50%); z-index: 12; display: none; text-align: center; color: #fff; font-family: 'Barlow', sans-serif; pointer-events: none; }
#sw-crack.on { display: block; }
#sw-crack svg { display: block; margin: 0 auto; width: 190px; height: 190px; }
#sw-crack .arc { fill: none; stroke: #7dffb0; stroke-width: 11; }
#sw-crack .needle { transform-origin: 100px 100px; }
#sw-crack.bad .face { fill: #7a1f24; }
#sw-crack.good .face { fill: #1d5c3a; }
#sw-crack .pins { display: flex; gap: 8px; justify-content: center; margin-top: 8px; }
#sw-crack .pins i { width: 26px; height: 8px; border-radius: 4px; background: rgba(255,255,255,.25); }
#sw-crack .pins i.on { background: #7dffb0; }
#sw-crack p { margin: 10px auto 0; max-width: 190px; font: 700 17px/1.3 'Barlow', sans-serif; text-shadow: 0 2px 8px rgba(0,0,0,.8); }
#sw-crack kbd { padding: 2px 8px; border-radius: 5px; background: #fff; color: #111; font: 800 15px/1.2 'Barlow', sans-serif; }
#hud .bagline { display: none; margin-top: 8px; font: 800 20px/1 'Barlow Condensed', sans-serif; color: #ffd166; text-shadow: 0 2px 6px rgba(0,0,0,.7); }
#hud .bagline small { font: 700 14px/1 'Barlow Condensed', sans-serif; opacity: .8; }
`;
    document.head.appendChild(css);
    this.dial = document.createElement('div');
    this.dial.id = 'sw-crack';
    this.dial.innerHTML = `<svg viewBox="0 0 200 200"><circle class="face" cx="100" cy="100" r="92" fill="#14191f" fill-opacity=".88" stroke="#d8b15a" stroke-width="4"/>${Array.from({ length: 40 }, (_, i) => `<path d="M100 ${i % 5 ? 17 : 14}V24" stroke="#fff" stroke-opacity="${i % 5 ? 0.4 : 0.9}" stroke-width="2" transform="rotate(${i * 9} 100 100)"/>`).join('')}<path class="arc"/><g class="needle"><path d="M100 100V30" stroke="#ffd166" stroke-width="5" stroke-linecap="round"/></g><circle cx="100" cy="100" r="13" fill="#d8b15a"/></svg><div class="pins">${'<i></i>'.repeat(4)}</div><p><kbd>E</kbd> on the green. Walk away to stop.</p>`;
    document.body.appendChild(this.dial);
    this.bagEl = document.createElement('div');
    this.bagEl.className = 'bagline';
    g.hud.root.querySelector('.money')!.after(this.bagEl);
  }

  // ------------------------------------------------------------------- where things are
  /** the plan's (x, z) in the world */
  private out(b: Branch, lx: number, lz: number) {
    return { x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c };
  }
  private into(b: Branch, x: number, z: number) {
    const dx = x - b.x, dz = z - b.z;
    return { x: dx * b.c - dz * b.s, z: dx * b.s + dz * b.c };
  }
  /** the branch (x, z) is inside, if any */
  inside(x: number, z: number): Branch | null {
    for (const b of this.branches) {
      if (Math.abs(x - b.x) + Math.abs(z - b.z) > 30) continue;
      const p = this.into(b, x, z);
      if (Math.abs(p.x) < 15 && p.z > -7 && p.z < 7.05) return b;
    }
    return null;
  }
  /** a floor here, or null */
  floor(x: number, z: number): number | null {
    return this.inside(x, z) ? FLOOR : null;
  }
  /** the point on the pavement outside the doors */
  front(b: Branch, d = 10.5) {
    return this.out(b, 0, d);
  }
  /** on the way between in and out, the doorway (the police walk, they don't go through walls) */
  through(from: THREE.Vector3, to: { x: number; z: number }): { x: number; z: number } | null {
    const a = this.inside(from.x, from.z), b = this.inside(to.x, to.z);
    if (a === b) {
      if (!a) return null;
      // the lobby and the strongroom: by the round door
      const p = this.into(a, from.x, from.z), q = this.into(a, to.x, to.z);
      if (p.z < -1.2 === q.z < -1.2) return null;
      return Math.abs(p.x - VAULT_AT[0]) < 0.7 ? this.out(a, VAULT_AT[0], q.z < -1.2 ? -2.6 : 1.2) : this.out(a, VAULT_AT[0], p.z < -1.2 ? -2.4 : 1.1);
    }
    if (b) {
      const p = this.into(b, from.x, from.z);
      return Math.abs(p.x) < 1 && p.z < 10.5 ? this.out(b, 0, 5) : this.out(b, 0, 9.4);
    }
    const p = this.into(a!, from.x, from.z);
    if (p.z < -1.2) return Math.abs(p.x - VAULT_AT[0]) < 0.7 ? this.out(a!, VAULT_AT[0], 1.2) : this.out(a!, VAULT_AT[0], -2.4);
    return Math.abs(p.x) < 1 ? this.out(a!, 0, 10) : this.out(a!, 0, 5.4);
  }
  /** where a cruiser should head for somebody at P: the kerb outside, if they are in the bank */
  kerb(P: THREE.Vector3): THREE.Vector3 | null {
    const b = this.inside(P.x, P.z);
    if (!b) return null;
    const p = this.out(b, 0, 12);
    return new THREE.Vector3(p.x, 0, p.z);
  }

  get cap() {
    return (this.g.wallet.gear.bag || this.plan ? 220000 : 60000) * (this.g.crew.has('moth') ? 1.6 : 1);
  }
  /** roughly what is in there */
  worth(b: Branch) {
    return Math.round((LOADS.reduce((a, l) => a + l.worth, 0) * b.k * (this.branches[this.hot] === b ? 1.5 : 1)) / 1000) * 1000;
  }
  closedFor(b: Branch) {
    return Math.max(0, b.shut - this.clock);
  }

  // ------------------------------------------------------------------- setting a branch up, and clearing it away
  private stage(b: Branch | null) {
    if (this.at) {
      this.at.door.alive = false;
      for (const l of this.at.loads) l.alive = false;
    }
    for (const h of this.staff) if (this.g.peds.list.includes(h)) this.g.peds.despawn(h);
    this.staff = [];
    this.guard = null;
    this.at = b;
    this.set.visible = !!b;
    this.closeDial();
    if (!b) return;
    this.set.position.set(b.x, 0, b.z);
    this.set.rotation.y = b.lot.rot;
    const open = this.closedFor(b) <= 0;
    this.vault = open ? 'locked' : 'open';
    this.swing = open ? 0 : 1;
    this.blown = false;
    this.drill.visible = false;
    this.tills = open ? TILLS.map(() => Math.round((260 + Math.random() * 640) * b.k)) : [0, 0, 0];
    this.boxes = open ? BOXES : 0;
    this.fullSaid = false;
    const k = b.k * (this.branches[this.hot] === b ? 1.5 : 1);
    this.loads.forEach((l, i) => {
      l.worth = Math.round(LOADS[i].worth * k);
      l.left = open ? l.worth : 0;
      b.loads[i].alive = true;
      this.level(l);
    });
    this.pose();
    // the people: two or three behind the counter, a guard by the doors, customers
    if (!open) return;
    const g = this.g;
    const put = (lx: number, lz: number, turn: number, h?: Human) => {
      const p = this.out(b, lx, lz);
      const q = g.peds.post(p.x, p.z, b.lot.rot + turn, FLOOR, h);
      this.staff.push(q);
      return q;
    };
    for (const x of LITE ? [-8, -4.7] : TILLS) put(x, -0.35, 0);
    this.guard = put(3.4, 5.7, -2.4, g.police.lend());
    this.guard.health = 130;
    put(-8, 2.6, Math.PI);
    if (!LITE) {
      put(-4.7, 2.5, Math.PI);
      put(-9.6, 4.1, 2.6);
      put(11.2, 4.9, -2.2);
    }
  }
  private level(l: Load) {
    const f = l.left / l.worth;
    l.pile.visible = f > 0.01;
    l.pile.scale.y = Math.max(0.05, f);
  }
  private pose() {
    const e = this.swing * this.swing * (3 - 2 * this.swing);
    this.door.rotation.y = -e * 1.95;
    if (this.at) this.at.door.alive = this.swing < 0.5;
  }

  // ------------------------------------------------------------------- the job
  /** it's a robbery from here on */
  private begin(how: 'hand' | 'loud') {
    const b = this.at;
    if (!b || this.job || this.closedFor(b) > 0) return;
    const g = this.g, w = g.wallet;
    const inside = w.gear.insider > 0;
    if (inside) {
      w.gear.insider--;
      w.save();
    }
    const pl = this.plan?.b === b ? this.plan : null;
    this.job = { b, t: 0, alarmIn: how === 'loud' || pl?.way === 'loud' ? 4 : pl?.way === 'quiet' ? 90 : pl?.way === 'drill' ? 40 : inside ? 45 : 18, alarm: false, seen: g.police.level > 0, out: false, way: pl?.way ?? null, crew: pl?.crew ?? [], hurt: 0 };
    this.result = null;
    this.places();
    g.hud.banner('THIS IS A ROBBERY', `${b.name} · ${cash(this.worth(b))} in the strongroom`, '#ffd166', 2.4);
    g.say(['Teller', 'Customer', 'Manager'][Math.floor(Math.random() * 3)], ['Take it! Take all of it!', 'Please, I just work here!', 'Everybody down, do what he says!', 'I knew I should have called in sick.'][Math.floor(Math.random() * 4)], 3.5);
    if (inside) setTimeout(() => g.toast('Your man inside is sitting on the alarm. <b>45 seconds</b> before anyone calls it in.'), 3200);
    this.fear();
    this.guardT = 1.1;
    this.goals();
  }
  private fear() {
    const P = this.g.me.pos;
    this.g.peds.scare(P.x, P.z, 26);
  }
  private goals() {
    const g = this.g, j = this.job;
    if (!j || this.off) return;
    if (j.out) g.objective(this.bag > 0 ? `Lose the police to keep the <b>${cash(this.bag)}</b>` : '');
    else if (this.vault === 'locked' && j.way === 'loud') g.objective('Plant the charge on the <b>strongroom</b> door');
    else if (this.vault === 'locked' && j.way === 'drill') g.objective('Set the drill on the <b>strongroom</b> door');
    else if (this.vault === 'locked') g.objective(`Open the <b>strongroom</b>: crack the lock${g.wallet.gear.drill ? ', set the drill' : ''} or blow it`);
    else if (this.vault === 'drilling') g.objective('Hold them off while the <b>drill</b> goes through');
    else g.objective(this.bag >= this.cap - 1 ? 'Get <b>out</b> of there' : 'Fill the <b>bag</b> and get out');
  }
  private ring() {
    const j = this.job!;
    if (j.alarm) return;
    j.alarm = true;
    const g = this.g;
    g.hud.toast('The <b>alarm</b>. Every cruiser in the bay is coming.', 4);
    while (g.police.level < 2) g.police.crime(1, g.me.pos);
  }
  /** the strongroom comes open */
  private unlock(blown = false) {
    const g = this.g;
    this.vault = 'opening';
    this.blown = blown;
    this.drill.visible = false;
    this.closeDial();
    if (blown) for (const l of this.loads) {
      // some of it burns
      if (l.kind === 'cash') l.left = Math.round(l.left * 0.78);
      this.level(l);
    }
    g.audio.vault();
    this.places();
    g.crew.say(g.crew.has('moth') ? 'moth' : 'rosa', ['Look at that. Look at all of that.', 'Bags open. Everything that folds.', 'I am going to buy a horse.'][Math.floor(Math.random() * 3)]);
    g.hud.banner('VAULT OPEN', blown ? 'Some of the notes are on fire' : 'Fill the bag', '#7dffb0', 2.6);
    this.goals();
  }
  /** something went off at `at` (arsenal.ts): near enough to the door, it's the way in */
  onBlast(at: THREE.Vector3, R: number) {
    const b = this.at;
    if (!b || this.closedFor(b) > 0 || (this.vault !== 'locked' && this.vault !== 'drilling')) return;
    const p = this.out(b, VAULT_AT[0], 0);
    if (Math.hypot(at.x - p.x, at.z - p.z) > R * 0.5 + 1.2) return;
    if (!this.job) this.begin('loud');
    this.unlock(true);
    this.ring();
  }
  /** you went down, or were taken in: the bag stays with them */
  lose() {
    if (this.bag > 0) {
      const n = this.bag;
      setTimeout(() => this.g.hud.toast(`They took the bag back: <b>${cash(n)}</b> gone.`, 6), 600);
    }
    if (this.job) this.finish();
    this.bag = 0;
    this.drop();
  }
  private finish() {
    this.g.arsenal.giveBack();
    const j = this.job!;
    j.b.shut = this.clock + CLOSED_FOR;
    this.job = null;
    this.closeDial();
    if (this.branches[this.hot] === j.b) this.hot = (this.hot + 1 + Math.floor(Math.random() * (NAMES.length - 1))) % NAMES.length;
    if (!this.off) this.g.objective('');
  }
  // ------------------------------------------------------------------- the plan
  /** the board: how, and who */
  openBoard(b: Branch) {
    if (this.board || this.job) return;
    const g = this.g;
    document.exitPointerLock?.();
    g.paused = true;
    g.hud.root.style.visibility = 'hidden';
    const done = () => {
      g.hud.root.style.visibility = '';
      this.board = null;
      g.paused = false;
      g.relock();
    };
    this.board = planBoard({
      name: b.name,
      worth: Math.min(this.worth(b), 220000),
      no: done,
      go: (way, crew) => {
        done();
        this.start(b, way, crew);
      },
    });
  }
  /** everybody here, the car at the kerb */
  start(b: Branch, way: Way, crew: string[], story = false) {
    const g = this.g;
    this.drop();
    g.quietHelp();
    b.shut = 0;
    if (this.at === b) this.stage(b);
    if (!story) g.homes.blink(() => {
      const f = this.front(b, 12.5);
      if (g.inCar) (g.inCar.vel.set(0, 0), g.exit());
      g.me.pos.set(f.x, g.kerbY(f.x, f.z), f.z);
      g.me.heading = b.lot.rot + Math.PI;
      g.camYaw = b.lot.rot;
      this.crewUp(b, crew);
    }, 0.4);
    else this.crewUp(b, crew);
    this.plan = { b, way, crew, car: null, story };
    const k = this.out(b, 9, 14.5), rd = g.d.city.map.roads, at = { x: k.x, z: k.z, rot: b.lot.rot + Math.PI / 2 };
    // the kerb in front: the nearest road's lane, along it
    let bd = 1e9;
    for (const r of rd) {
      const v = r.x0 === r.x1, d = v ? Math.abs(k.x - r.x0) : Math.abs(k.z - r.z0), in0 = v ? k.z > Math.min(r.z0, r.z1) && k.z < Math.max(r.z0, r.z1) : k.x > Math.min(r.x0, r.x1) && k.x < Math.max(r.x0, r.x1);
      if (!in0 || d > bd) continue;
      bd = d;
      const side = Math.sign(v ? k.x - r.x0 : k.z - r.z0) || 1, off = r.width / 2 - 1.3;
      if (v) (at.x = r.x0 + side * off), (at.z = k.z), (at.rot = side > 0 ? Math.PI : 0);
      else (at.z = r.z0 + side * off), (at.x = k.x), (at.rot = side > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    for (const i of g.kerbside.within(at.x, at.z, 6)) g.kerbside.take(i);
    const car = g.spawnCar(way === 'quiet' ? 'sovereign' : way === 'loud' ? 'suv' : 'muscle', at.x, at.z, at.rot, 0x0d0e11);
    car.health = 1600;
    this.plan.car = car;
    if (way === 'loud') g.arsenal.lend('rifle', 180); // (the crew's: it goes back with them)
    g.armour = 100;
    g.saveNow();
  }
  private crewUp(b: Branch, crew: string[]) {
    const g = this.g;
    g.crew.dismiss();
    g.crew.hire(crew, this.front(b, 12.5));
    if (crew.length) setTimeout(() => g.crew.say(g.crew.any()!, ['Masks on. In and out.', 'Walk in like you own the place.', 'Nobody is a hero today.'][Math.floor(Math.random() * 3)]), 900);
  }
  /** where the crew stand: one on the doors, one on the people, one at the strongroom */
  private places() {
    const g = this.g, j = this.job;
    if (!j || j.out) return;
    const b = j.b, at = (lx: number, lz: number, fx: number, fz: number) => ({ ...this.out(b, lx, lz), face: this.out(b, fx, fz) });
    const open = this.vault === 'open' || this.vault === 'opening';
    g.crew.post('deke', at(-1.8, 5, 0, 12));
    g.crew.post('rosa', open ? at(6.6, -2.2, 5.6, -2.9) : j.way === 'quiet' ? at(6.4, 1.6, -4, 2) : at(7.2, 1.5, -2, 3));
    g.crew.post('moth', open ? at(11.2, -3.9, 11.2, -5.3) : at(-5.8, 3.4, -8, 0));
  }
  /** the plan is over: the crew go home */
  drop() {
    const p = this.plan;
    this.plan = null;
    this.fuse = 0;
    if (this.bomb) this.bomb.visible = false;
    if (!p) return;
    this.g.crew.dismiss();
  }
  /** one of them down: it counts against you */
  hurtOne() {
    if (this.job) this.job.hurt++;
  }
  /** what is done and what is next, for the card on the screen */
  checks(): { head: string; title: string; checks: Check[] } | null {
    const j = this.job, p = this.plan, b = j?.b ?? p?.b;
    if (!b) return null;
    const open = this.vault === 'open' || this.vault === 'opening', way = j?.way ?? p?.way ?? null, full = Math.min(this.cap, this.worth(b)), part = Math.round((this.bag / full) * 100);
    const list: Check[] = [
      { text: 'Walk in and hold the place up', done: !!j },
      { text: way === 'loud' ? (this.fuse > 0 ? `Get clear: ${Math.ceil(this.fuse)}` : 'Blow the strongroom door') : way === 'drill' ? (this.vault === 'drilling' ? `Hold the lobby: drill ${Math.round(this.drillT * 100)}%` : 'Set the drill') : 'Crack the strongroom lock', done: !!j && open },
      { text: `Fill the bags${this.bag > 0 ? `: ${cash(this.bag)}` : ''}`, done: !!j && (j.out || part > 92 || (this.bag > 0 && this.street)) },
      { text: this.plan?.car && !j?.out ? 'Get to the car' : 'Get out', done: !!j && (j.out || (this.bag > 0 && this.street)) && !!this.g.inCar },
      { text: this.g.police.level > 0 || !j?.alarm ? 'Lose the police' : 'Keep going', done: false },
    ];
    const now = list.findIndex((c) => !c.done);
    if (now >= 0) list[now].now = true;
    const alarm = !j ? '' : j.alarm ? 'Alarm ringing' : `Alarm in ${Math.max(0, Math.ceil(j.alarmIn - j.t))} s`;
    return { head: alarm || 'Bank job', title: b.name, checks: list };
  }
  /** out on the pavement again */
  private get street() {
    const P = this.g.player.pos;
    return !!this.job && this.inside(P.x, P.z) !== this.job.b;
  }
  /** where the screen should point */
  aim(): { x: number; z: number; label: string } | null {
    const j = this.job, p = this.plan;
    if (j && !j.out && !(this.bag > 0 && this.street)) {
      const at = (l: [number, number], label: string) => ({ ...this.out(j.b, l[0], l[1]), label });
      if (this.vault === 'locked' || (this.vault === 'drilling' && this.jam < 0)) return at(VAULT_AT, this.vault === 'locked' ? 'Strongroom' : 'Drill jammed');
      if (this.vault === 'drilling') return null;
      const l = this.bag < this.cap - 1 ? this.loads.filter((q) => q.left > 0).sort((a, b) => b.left - a.left)[0] : null;
      if (l) return at([l.x, l.z], l.kind === 'gold' ? 'Gold' : 'Cash');
    }
    if (j && p?.car && !this.g.inCar && p.car.health > 0) return { x: p.car.pos.x, z: p.car.pos.z, label: 'Getaway car' };
    if (!j && p) return { ...this.out(p.b, 0, 5.5), label: p.b.name };
    return null;
  }
  /** nobody is looking for you any more */
  private clean() {
    const g = this.g, j = this.job!, w = g.wallet;
    const n = this.bag, ghost = !j.seen && n > 0, quick = j.t < 180, kind = j.hurt === 0;
    const wash = g.fronts.perk('spin');
    const cut = Math.round(n * CUT * j.crew.length), total = Math.round((n - cut) * (1 + (ghost ? 0.2 : 0) + (quick ? 0.1 : 0) + (kind ? 0.1 : 0) + (wash ? 0.1 : 0)));
    const base = n - cut, story = this.plan?.story;
    this.result = { took: total, ok: true };
    this.finish();
    this.bag = 0;
    if (!story) {
      this.plan = null;
      setTimeout(() => this.job || this.plan || g.crew.dismiss(), 9000);
    }
    if (n <= 0) return;
    w.stats.jobs++;
    w.stats.taken += total;
    w.stats.best = Math.max(w.stats.best, total);
    if (ghost) w.stats.ghosts++;
    w.save();
    g.pay(total);
    g.market.robbed(j.b.name);
    shareOut(ghost ? 'Ghost job' : 'Clean getaway', [
      { t: 'In the bags', v: cash(n) },
      ...(cut ? [{ t: 'The crew', v: `-${cash(cut)}` }] : []),
      { t: 'Nobody saw a thing', v: ghost ? `+${cash(base * 0.2)}` : '+20%', miss: !ghost },
      { t: 'In and out in three minutes', v: quick ? `+${cash(base * 0.1)}` : '+10%', miss: !quick },
      { t: 'Nobody in the bank hurt', v: kind ? `+${cash(base * 0.1)}` : '+10%', miss: !kind },
      ...(wash ? [{ t: 'Washed at Spin Cycle', v: `+${cash(base * 0.1)}` }] : []),
    ], total, story ? 6.5 : 9);
    g.audio.burst('pass');
    if (w.tip('spend')) setTimeout(() => g.hud.toast('That money wants spending: press <kbd>P</kbd> for your <b>phone</b>. Homes, cars, kit for the next one.', 9), 5200);
  }

  // ------------------------------------------------------------------- on foot in the bank: what E does here
  /** the prompt for where you stand (null: nothing of the bank's), and the key */
  foot(): string | null {
    const g = this.g, b = this.at;
    if (!b || this.off) return null;
    const P = g.me.pos;
    if (this.inside(P.x, P.z) !== b) {
      // on the step outside: the plan
      const f = this.front(b, 9.5);
      if (this.plan || this.job || this.closedFor(b) > 0 || g.police.level > 0 || Math.hypot(P.x - f.x, P.z - f.z) > 3.2) return null;
      if (g.input.hit('KeyE')) this.openBoard(b);
      return `<kbd>E</kbd>Plan the robbery · ${cash(Math.min(this.worth(b), 220000))}`;
    }
    const p = this.into(b, P.x, P.z), e = g.input.hit('KeyE');
    const left = this.closedFor(b);
    if (!this.job && left > 0) return `Closed for repairs. Opens again in ${Math.ceil(left / 60)} min`;
    if (this.crack) return null;
    // the tills, from either side of the counter
    const t = TILLS.findIndex((x, i) => this.tills[i] > 0 && Math.abs(p.x - x) < 1.1 && p.z > 0.9 && p.z < 2);
    if (t >= 0) {
      if (e) {
        if (!this.job) this.begin('hand');
        this.take(this.tills[t]);
        this.tills[t] = 0;
      }
      return `<kbd>E</kbd>${this.job ? 'Empty the till' : 'Rob the till'}`;
    }
    const dv = Math.hypot(p.x - VAULT_AT[0], p.z - VAULT_AT[1]);
    const way = this.plan?.b === b ? this.plan.way : null;
    if (this.vault === 'locked' && dv < 1.9 && way === 'loud') {
      if (this.fuse > 0) return 'Get back!';
      if (e) {
        if (!this.job) this.begin('loud');
        this.fuse = 5;
        g.audio.gun('reload', 1);
        g.crew.say(g.crew.any() ?? '', 'Fire in the hole! Get back!', 2.6);
        this.ring();
      }
      return '<kbd>E</kbd>Plant the charge';
    }
    if (this.vault === 'locked' && dv < 1.9 && way === 'drill') {
      if (e) {
        if (!this.job) this.begin('hand');
        this.vault = 'drilling';
        this.drillT = 0;
        this.jam = 0.35 + Math.random() * 0.35;
        this.drill.visible = true;
        g.audio.gun('reload', 0.8);
        this.goals();
      }
      return '<kbd>E</kbd>Set the drill';
    }
    if (this.vault === 'locked' && dv < 1.9) {
      if (e) {
        if (!this.job) this.begin('hand');
        this.openDial();
      } else if (g.wallet.gear.drill && g.input.hit('KeyG')) {
        if (!this.job) this.begin('hand');
        this.vault = 'drilling';
        this.drillT = 0;
        this.jam = 0.35 + Math.random() * 0.35;
        this.drill.visible = true;
        g.audio.gun('reload', 0.8);
        this.goals();
      }
      return `<kbd>E</kbd>Crack the lock${g.wallet.gear.drill ? ' &nbsp;<kbd>G</kbd>Set the drill' : ''}`;
    }
    if (this.vault === 'drilling' && dv < 2) {
      if (this.jam < 0) {
        if (e) {
          this.jam = 2;
          g.audio.burst('impact', 0.8);
          g.fx.sparks(this.v.set(0, 0, 0).copy(this.world(VAULT_AT[0] + 0.6, 1.4, -0.4)), 16);
        }
        return '<kbd>E</kbd>It’s jammed. Give it a kick';
      }
      return `Drilling: ${Math.round(this.drillT * 100)}%`;
    }
    if (this.vault === 'open' && this.boxes > 0 && p.z < -5.2 && p.z > -6.6 && p.x > 4 && this.job) {
      if (e && this.boxT <= 0) this.pry();
      return `<kbd>E</kbd>Force a deposit box · ${this.boxes} left`;
    }
    if (!this.job && p.z < 5.5) {
      if (e) this.begin('hand');
      return '<kbd>E</kbd>Rob the bank';
    }
    return null;
  }
  private world(lx: number, y: number, lz: number) {
    const p = this.out(this.at!, lx, lz);
    return new THREE.Vector3(p.x, y, p.z);
  }
  /** into the bag, as far as it goes; what went in */
  private take(n: number, quiet = false): number {
    const g = this.g, k = Math.min(n, this.cap - this.bag);
    if (k > 0) {
      this.bag += k;
      if (!quiet) {
        g.audio.burst('cash', 0.7);
        g.hud.toast(`<b>+${cash(k)}</b> in the bag`, 2);
      }
    }
    if (this.bag >= this.cap - 1 && !this.fullSaid) {
      this.fullSaid = true;
      this.goals();
      g.hud.toast(`The bag is <b>full</b>. Get out of here.${g.wallet.gear.bag ? '' : ' (There’s a bigger one on your phone.)'}`, 5);
    }
    return k;
  }
  private pry() {
    const g = this.g;
    this.boxes--;
    this.boxT = 0.55;
    g.audio.burst('impact', 0.9);
    g.fx.sparks(g.me.pos.clone().add(new THREE.Vector3(Math.sin(g.me.heading) * 0.7, 1.3, Math.cos(g.me.heading) * 0.7)), 10);
    if (Math.random() < 0.28) {
      g.hud.toast(JUNK[Math.floor(Math.random() * JUNK.length)], 2.2);
      return;
    }
    const n = Math.round((600 + Math.random() * 4200) * this.at!.k);
    if (this.take(n, true) > 0) {
      g.audio.burst('cash', 0.7);
      g.hud.toast(`${FINDS[Math.floor(Math.random() * FINDS.length)]}: <b>+${cash(n)}</b>`, 2.2);
    }
  }

  // ------------------------------------------------------------------- the lock
  private openDial() {
    this.crack = { n: 0, a: 0, notch: 0, w: 0, v: 0, miss: 0, flash: 0, t: 0 };
    this.tumbler();
    this.dial.className = 'on';
  }
  private closeDial() {
    if (!this.crack) return;
    this.crack = null;
    this.dial.className = '';
  }
  private tumbler() {
    const c = this.crack!;
    c.w = [0.95, 0.78, 0.64, 0.52][c.n];
    c.v = [2.5, 3.1, 3.7, 4.3][c.n] * (c.n % 2 ? -1 : 1);
    // well ahead of the needle, so it is never a guess
    c.notch = c.a + Math.sign(c.v) * (2 + Math.random() * 2.6);
    const p = (a: number) => `${(100 + Math.sin(a) * 78).toFixed(1)} ${(100 - Math.cos(a) * 78).toFixed(1)}`;
    this.dial.querySelector('.arc')!.setAttribute('d', `M${p(c.notch - c.w / 2)}A78 78 0 0 1 ${p(c.notch + c.w / 2)}`);
    this.dial.querySelectorAll('.pins i').forEach((el, i) => el.classList.toggle('on', i < c.n));
  }
  private crackUpdate(dt: number) {
    const c = this.crack!, g = this.g;
    const p = this.into(this.at!, g.me.pos.x, g.me.pos.z);
    if (Math.hypot(p.x - VAULT_AT[0], p.z - VAULT_AT[1]) > 2.1 || g.health <= 0 || g.me.state === 'down') return this.closeDial();
    c.a += c.v * dt;
    c.flash -= dt;
    this.dial.className = 'on' + (c.flash > 0 ? (c.miss ? ' bad' : ' good') : '');
    (this.dial.querySelector('.needle') as SVGElement).style.transform = `rotate(${((c.a * 180) / Math.PI).toFixed(1)}deg)`;
    this.wheel.rotation.z = -c.a * 0.35;
    c.t += dt;
    // (not the press that started it)
    if (c.t < 0.2 || !g.input.hit('KeyE')) return;
    const off = Math.atan2(Math.sin(c.a - c.notch), Math.cos(c.a - c.notch));
    // (a little kinder than it looks)
    if (Math.abs(off) <= c.w / 2 + 0.07) {
      c.n++;
      c.miss = 0;
      c.flash = 0.22;
      g.audio.gun('reload', 0.9);
      if (c.n >= 4) {
        this.unlock();
        return;
      }
    } else {
      c.n = Math.max(0, c.n - 1);
      c.miss = 1;
      c.flash = 0.3;
      g.audio.burst('thud', 0.7);
    }
    this.tumbler();
  }

  // ------------------------------------------------------------------- every frame
  update(dt: number) {
    const g = this.g;
    this.clock += dt;
    this.boxT -= dt;
    const P = g.player.pos;
    // ---- the branch you are near
    let near: Branch | null = null, nd = LITE ? 62 : 95;
    for (const b of this.branches) {
      const d = Math.hypot(b.x - P.x, b.z - P.z);
      if (d < nd) {
        nd = d;
        near = b;
      }
    }
    if (this.job && !this.job.out) near = this.job.b;
    if (near !== this.at || (near && !this.job && this.vault !== 'locked' && this.closedFor(near) <= 0 && nd > 40)) this.stage(near);
    const b = this.at, j = this.job;
    const here = b && !g.inCar && this.inside(P.x, P.z) === b;
    // ---- the room's light on the people in it
    if (LITE) {
      if (here) {
        const turned = Math.abs(b.s) > 0.5, m = this.out(b, 0, 0);
        L.uRoomAt.value.set(m.x, 2.4, m.z);
        L.uRoomR.value.set(turned ? 7 : 15, 2.6, turned ? 15 : 7);
      } else if (L.uRoomAt.value.y < 5) L.uRoomAt.value.y = -1e4;
    }
    if (b) {
      // a gun out in the lobby is as good as a word
      if (here && !j && this.closedFor(b) <= 0 && !this.off && (g.aiming || g.arsenal.sinceShot < 0.2)) this.begin(g.arsenal.sinceShot < 0.2 ? 'loud' : 'hand');
      // ---- the door
      if (this.vault === 'opening') {
        this.wheel.rotation.z -= dt * 7 * (1 - this.swing);
        this.swing = Math.min(1, this.swing + dt * (this.blown ? 1.9 : 0.42));
        this.pose();
        if (this.swing >= 1) {
          this.vault = 'open';
          g.audio.burst('boom', 0.25, 10);
          g.shake = Math.max(g.shake, 0.12);
        }
      } else if (this.vault === 'drilling') {
        if (this.jam > 0 && this.jam < 1 && this.drillT > this.jam) {
          this.jam = -1;
          g.hud.toast('The drill has <b>jammed</b>.', 3);
        }
        if (this.jam >= 0) {
          this.drillT += dt / (g.crew.has('rosa') ? 18 : 26);
          if ((this.tickT -= dt) <= 0) {
            this.tickT = 0.13;
            g.fx.sparks(this.world(VAULT_AT[0] + 0.6, 1.4, -0.45), 5);
            g.audio.gun('saw', 0.4, Math.hypot(P.x - b.x, P.z - b.z));
          }
          if (this.drillT >= 1) this.unlock();
        }
      }
      if (this.crack) this.crackUpdate(dt);
      // ---- the charge on the door
      if (this.fuse > 0) {
        const at = this.world(VAULT_AT[0], 1.3, 0.1), was = Math.ceil(this.fuse * 2);
        if (!this.bomb) g.d.scene.add((this.bomb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.12), new THREE.MeshStandardMaterial({ color: 0x3b3a2e, emissive: 0xff2a1a, roughness: 0.7 }))));
        this.bomb.visible = true;
        this.bomb.position.copy(at);
        this.bomb.rotation.y = b.lot.rot;
        this.fuse -= dt;
        (this.bomb.material as THREE.MeshStandardMaterial).emissiveIntensity = this.fuse * 2 - Math.floor(this.fuse * 2) > 0.5 ? 1.6 : 0.05;
        if (Math.ceil(this.fuse * 2) !== was) g.audio.gun('beep', 0.7, at.distanceTo(g.me.pos));
        if (this.fuse <= 0) {
          this.bomb.visible = false;
          g.fx.explode(at, 0.8);
          g.audio.burst('boom', 1, at.distanceTo(g.me.pos) * 0.4);
          g.shake = Math.max(g.shake, 0.8);
          const dd = at.distanceTo(g.me.pos);
          if (dd < 4.5) g.hurt(70 * (1 - dd / 4.5) + 8, at);
          this.unlock(true);
        }
      }
      // ---- the crew at the money
      if (j && !j.out && this.vault === 'open' && g.crew.mates.length) {
        for (const id of ['rosa', 'moth']) {
          const m = g.crew.mates.find((q) => q.spec.id === id);
          if (!m || m.car || m.foe) continue;
          const q = this.into(b, m.h.pos.x, m.h.pos.z), l = this.loads.filter((w) => w.left > 0).sort((a, c) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(c.x - q.x, c.z - q.z))[0];
          if (!l) continue;
          if (Math.hypot(l.x - q.x, l.z - q.z) > 1.9) {
            const s = this.out(b, l.x + (l.x > 9 ? -1.1 : 1.1), l.z + 0.9);
            g.crew.post(id, { ...s, face: this.out(b, l.x, l.z) });
            continue;
          }
          const n = this.take(Math.min(l.left, Math.ceil((l.worth / 9) * dt)), true);
          l.left -= n;
          this.level(l);
        }
      }
      // ---- filling the bag
      if (here && j && (this.vault === 'open' || this.vault === 'opening') && g.health > 0) {
        const p = this.into(b, P.x, P.z);
        for (const l of this.loads) {
          if (l.left <= 0 || Math.hypot(p.x - l.x, p.z - l.z) > 1.75) continue;
          const n = this.take(Math.min(l.left, Math.ceil((l.worth / (l.kind === 'gold' ? 3.4 : 2.4)) * dt)), true);
          if (n <= 0) break;
          l.left -= n;
          this.level(l);
          if ((this.tickT -= dt) <= 0) {
            this.tickT = 0.16;
            g.audio.burst('cash', 0.22);
          }
          break;
        }
      }
    }
    // ---- the job itself
    if (j) {
      j.t += dt;
      if (g.police.level > 0) j.seen = true;
      const d = Math.hypot(j.b.x - P.x, j.b.z - P.z);
      const alive = g.health > 0;
      if (!j.out) {
        if (here) {
          this.fear();
          if (g.arsenal.sinceShot < 0.2) j.alarmIn = Math.min(j.alarmIn, j.t + 3);
          this.gun(dt);
        }
        if (!j.alarm && j.t > j.alarmIn) this.ring();
        if (j.alarm) {
          // they know exactly where you are, and more of them come the longer you stay
          if (here) {
            g.police.lastKnown.copy(P);
            g.police.lostT = g.police.escapeT = 0;
            if (j.t > j.alarmIn + 45 && g.police.level < 3) g.police.crime(1, P);
            if (j.t > j.alarmIn + 100 && g.police.level < 4) g.police.crime(1, P);
          }
          if ((this.bellT -= dt) <= 0) {
            this.bellT = 0.16;
            g.audio.bell(0.5, d * 1.3);
          }
        }
        if (j.hurt === 0 && this.staff.some((h) => !h.alive)) j.hurt++;
        // (drop what they are doing when you go)
        if (here === this.wasOut) (this.wasOut = !here), here || this.bag <= 0 ? this.goals() : g.objective(g.inCar ? '' : 'Get to the <b>car</b>');
        if (!here && this.bag > 0) for (const m of g.crew.mates) m.post = null;
        if (d > 26 && alive) {
          j.out = true;
          for (const m of g.crew.mates) m.post = null;
          this.goals();
          if (this.bag <= 0) (this.result = { took: 0, ok: false }), this.finish(), this.drop();
          else if (g.police.level > 0) g.hud.toast(`<b>${cash(this.bag)}</b> in the bag. It’s yours once you lose them.`, 5);
        }
      } else {
        if (j.alarm && d < 60 && (this.bellT -= dt) <= 0) {
          this.bellT = 0.16;
          g.audio.bell(0.5, d * 1.3);
        }
        if (g.police.level === 0 && d > 45 && alive) this.clean();
      }
    }
    // ---- the bag on your back, and on the screen
    this.carry();
    const line = this.bag > 0 ? `BAG ${cash(this.bag)} <small>/ ${cash(this.cap)}</small>` : '';
    if (line !== this.shown) {
      this.shown = line;
      this.bagEl.innerHTML = line;
      this.bagEl.style.display = line ? 'block' : 'none';
    }
  }
  private shown = '';
  private wasOut = false;

  /** the guard: he has a gun too */
  private gun(dt: number) {
    const h = this.guard, g = this.g;
    if (!h || !h.alive || h.state === 'down' || !g.peds.list.includes(h)) return;
    // (two or three guns on him: he knows when to lie down)
    if (this.job!.crew.length) return void (h.state = 'cower');
    const P = g.me.pos, dx = P.x - h.pos.x, dz = P.z - h.pos.z;
    h.heading = Math.atan2(dx, dz);
    if ((this.guardT -= dt) > 0 || g.health <= 0) return;
    this.guardT = 1.2 + Math.random() * 1.2;
    if (!g.los(h.pos, P)) return;
    const hit = Math.random() < 0.3;
    g.police.onShoot?.(h.pos.clone().setY(h.pos.y + 1.4), P.clone().setY(P.y + 1.1), hit);
    if (hit) g.hurt(6, h.pos);
    // (a shot is a shot: somebody heard it)
    this.job!.alarmIn = Math.min(this.job!.alarmIn, this.job!.t + 6);
  }

  private carry() {
    const g = this.g, P = g.me.person;
    const on = this.bag > 0 && !g.inCar && !g.jets.flying && !g.extras.ride && g.me.root.visible && !!P.bones.Bip01_Spine2;
    this.sack.visible = on;
    if (!on) return;
    P.worldOf('Bip01_Spine2', this.v);
    const h = g.me.heading;
    this.sack.position.set(this.v.x - Math.sin(h) * 0.2, this.v.y - 0.36, this.v.z - Math.cos(h) * 0.2);
    this.sack.rotation.set(0, h, 0.42, 'YXZ');
    const k = 0.72 + 0.4 * Math.min(1, this.bag / 150000);
    this.sack.scale.setScalar(k);
  }

  blips(): { x: number; z: number; kind: 'bank' }[] {
    return this.branches.filter((b) => this.closedFor(b) <= 0).map((b) => ({ ...this.front(b, 4), kind: 'bank' as const }));
  }
}
