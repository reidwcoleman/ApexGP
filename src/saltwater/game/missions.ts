import * as THREE from 'three';
import type { Vehicle } from '../entities/vehicle';
import type { Human } from '../entities/human';
import type { Lot } from '../world/map';
import type { Director, Shot } from './story';

/**
 * The story of Saltwater, in three chapters.
 *
 * Nico Vega parks cars at the Seaglass on Seawall Avenue. Dahlia Reyes, the night manager, runs a
 * quiet side business moving cars out of Coral Bay on Teo's boat. When Silas Crane and his Harbor
 * Kings start taking her routes apart, Nico goes from valet to the one person she can trust.
 *
 * Each mission starts at a marker where its giver stands, opens with a cutscene, and is a list of
 * steps; each step shows an objective and passes ('next') or fails (a reason).
 */

export interface MissionAPI {
  readonly player: { pos: THREE.Vector3; inCar: Vehicle | null; alive: boolean };
  /** Nico on foot */
  readonly me: Human;
  readonly story: Director;
  readonly inCut: boolean;
  spawnCar(type: string, x: number, z: number, yaw: number, paint?: number): Vehicle;
  removeCar(v: Vehicle): void;
  /** a car parked at the kerb spot nearest `near`, of this type and colour */
  parkedCar(near: { x: number; z: number }, type: string, paint: number): Vehicle;
  /** hand a car to traffic, driving to dest (returns its progress) */
  routed(car: Vehicle, dest: { x: number; z: number }, cruise: number, runReds?: boolean): { arrived: boolean } | null;
  say(who: string, text: string, secs?: number): void;
  objective(html: string): void;
  marker(x: number, z: number, r?: number, color?: number): void;
  clearMarker(): void;
  /** a glowing thing to pick up (a bag, a ledger, the money) */
  item(x: number, z: number): void;
  clearItem(): void;
  /** this spot, or the nearest bit of street to it if it is in the water */
  ashore(x: number, z: number): { x: number; z: number };
  timer(secs: number | null): void;
  heat(level: number): void;
  readonly heatLevel: number;
  pay(n: number): void;
  giveAmmo(n: number): void;
  hour(h: number): void;
  play(shots: Shot[]): void;
  chapter(n: number, title: string): void;
  /** Teo's boat waiting at its berth / leaving the marina with the cast aboard */
  boatMoored(x: number, z: number): void;
  boatAway(x: number, z: number): void;
  credits(): void;
  lot(type: string, near: { x: number; z: number }): Lot;
  front(l: Lot, out?: number): { x: number; z: number; yaw: number };
  race(start: { x: number; z: number; yaw: number }, points: { x: number; z: number }[]): { racers: Vehicle[]; place(): number; done(): boolean; cleanup(): void };
  toast(html: string): void;
  /** the first gun shop (gunshop.ts), something paid for there, and what is on the pistol */
  readonly gunShop: { name: string; x: number; z: number };
  gift(key: string): void;
  fitted(id: 'pistol'): { muzzle?: string };
  /** people on your side (crew.ts), a planned bank job (bank.ts), the jets (jet.ts) */
  crewUp(ids: string[]): void;
  bankJob(branch: string, way: 'loud' | 'drill' | 'quiet', crew: string[]): { x: number; z: number };
  readonly bankResult: { took: number; ok: boolean } | null;
  bankDrop(): void;
  toJet(): void;
  airFight(waves: number): void;
  readonly air: { flying: boolean; up: boolean; won: boolean; fighting: boolean };
}

type S = Record<string, unknown>;

export interface Step {
  start?(m: MissionAPI, s: S): void;
  /** 'next' | a fail reason | undefined (still going) */
  update(m: MissionAPI, s: S, dt: number): 'next' | string | undefined;
}

export interface Mission {
  id: string;
  title: string;
  chapter: number;
  /** who gives it (a cast id, standing at the marker) */
  giver: string;
  where(m: MissionAPI): { x: number; z: number };
  /** where the giver waits (default: beside the marker) */
  stand?(m: MissionAPI): { x: number; z: number };
  reward: number;
  /** one line for the card: what it is about */
  hook?: string;
  /** starts by itself straight after the mission before it */
  auto?: boolean;
  steps: Step[];
  cleanup?(m: MissionAPI, s: S): void;
}

/** the story as it was before there were thirteen of them: where an old save has got to */
const FIRST = ['valet', 'courier', 'van', 'race', 'tail', 'chop', 'ledger', 'armored', 'rescue', 'finale'];
export function whereIn(n: number, v?: number) {
  if (v === 3) return n;
  // (the thirteen, before there was a gun shop to go to)
  if (v === 2) return n > 3 ? n + 1 : n;
  const k = MISSIONS.findIndex((m) => m.id === FIRST[n]);
  return k < 0 ? (n >= FIRST.length ? MISSIONS.length : 0) : k;
}

export const CHAPTERS = ['', 'Night Shift', 'Harbor Kings', 'Low Tide'];

const near = (a: THREE.Vector3 | { x: number; z: number }, x: number, z: number, r: number) => Math.hypot(a.x - x, a.z - z) < r;

/** a car that is finished: wrecked, or at the bottom of the bay */
const gone = (v: Vehicle) => v.health <= 0 || v.sinking > 0.8;

// places
const HOTEL = { x: 560, z: -60 };
const MOONRAY = { x: 560, z: 330 };
const MOTEL = { x: -150, z: 250 };
const DOCK = { x: 156, z: 16 };
/** Teo's pier (piers run out along x from the dock walkway; this one spans z 0-3) and his berth beside it */
const PIER = { x: 184, z: 1.5 };
const BERTH = { x: 192, z: 6.3 };
const GARAGE = { x: -100, z: -400 };
const PORT = { x: -100, z: -720 };
const SILAS = { x: 110, z: -628 };
const BRAM = { x: -260, z: 76 };
const seaglass = (m: MissionAPI, out = 3) => m.front(m.lot('deco_a', HOTEL), out);
/** beside a front point, along the facade */
const beside = (f: { x: number; z: number; yaw: number }, k = 1.7) => ({ x: f.x + Math.cos(f.yaw) * k, z: f.z - Math.sin(f.yaw) * k });
const bramGas = (m: MissionAPI) => m.front(m.lot('gas_a', BRAM), 3);
const silasStore = (m: MissionAPI, out = 8) => m.front(m.lot('ware_a', SILAS), out);

/** keep a mission's cars so they're tidied away when it ends */
function car(m: MissionAPI, s: S, type: string, x: number, z: number, yaw: number, paint?: number): Vehicle {
  const v = m.spawnCar(type, x, z, yaw, paint);
  ((s.__cars as Vehicle[]) ??= []).push(v);
  return v;
}
function own(s: S, v: Vehicle) {
  ((s.__cars as Vehicle[]) ??= []).push(v);
  return v;
}

/** a conversation between Nico and someone standing near him: over-the-shoulder shots per line */
function talk(m: MissionAPI, other: string, lines: [string, string][], opening?: Shot): Shot[] {
  const g = m.story.actor(other);
  const N = m.player.inCar ? m.player.pos : m.me.pos;
  const G = g ? g.pos : N.clone().add(new THREE.Vector3(2, 0, 0));
  const dx = G.x - N.x, dz = G.z - N.z;
  const d = Math.hypot(dx, dz) || 1;
  const ux = dx / d, uz = dz / d;
  const sx = -uz, sz = ux;
  if (g) g.heading = Math.atan2(-ux, -uz);
  if (!m.player.inCar) m.me.heading = Math.atan2(ux, uz);
  const shots: Shot[] = [];
  const mx = (N.x + G.x) / 2, mz = (N.z + G.z) / 2;
  shots.push(opening ?? { cam: [mx - sx * 6.5 - ux * 1.5, 2.4, mz - sz * 6.5 - uz * 1.5], to: [mx - sx * 5.2, 2.0, mz - sz * 5.2], at: [mx, 1.35, mz], secs: 2.2 });
  for (const [who, line] of lines) {
    const nico = who === 'Nico';
    const secs = Math.max(2.8, 1.2 + line.length * 0.055);
    if (!nico) shots.push({ cam: [N.x - ux * 1.25 + sx * 0.65, N.y + 1.72, N.z - uz * 1.25 + sz * 0.65], to: [N.x - ux * 1.1 + sx * 0.6, N.y + 1.7, N.z - uz * 1.1 + sz * 0.6], at: [G.x, G.y + 1.55, G.z], secs, who, line });
    else shots.push({ cam: [G.x + ux * 1.25 - sx * 0.65, G.y + 1.72, G.z + uz * 1.25 - sz * 0.65], to: [G.x + ux * 1.1 - sx * 0.6, G.y + 1.7, G.z + uz * 1.1 - sz * 0.6], at: [N.x, N.y + 1.55, N.z], secs, who, line });
  }
  return shots;
}

/** a step that plays a cutscene and moves on when it ends */
const scene = (build: (m: MissionAPI, s: S) => Shot[]): Step => ({
  start(m, s) {
    m.objective('');
    m.play(build(m, s));
  },
  update(m) {
    return m.inCut ? undefined : 'next';
  },
});

/** a step: get into the car kept in s[key] */
const getIn = (key: string, label: string): Step => ({
  start(m) {
    m.objective(`Get in the <em>${label}</em>.`);
  },
  update(m, s) {
    const v = s[key] as Vehicle;
    m.marker(v.pos.x, v.pos.z, 2.6, 0x7cc6ff);
    if (gone(v)) return `The ${label} is wrecked.`;
    if (m.player.inCar === v) return 'next';
  },
});

/** a step: lose the police */
const loseHeat = (text = 'Lose the <em>police</em>.'): Step => ({
  start(m) {
    m.objective(text);
  },
  update(m) {
    m.clearMarker();
    if (m.heatLevel === 0) return 'next';
  },
});

const done: Step = { update: () => 'next' };

export const MISSIONS: Mission[] = [
  // ================================================================ CHAPTER ONE: NIGHT SHIFT
  {
    id: 'valet',
    title: 'Night Shift',
    chapter: 1,
    hook: "Dahlia runs the night desk at the Seaglass. A guest wants his car across town.",
    giver: 'dahlia',
    reward: 400,
    where: (m) => seaglass(m),
    stand: (m) => beside(seaglass(m)),
    steps: [
      {
        start(m, s) {
          m.hour(18.7);
          const f = seaglass(m, 9);
          s.car = car(m, s, 'sports', f.x + Math.cos(f.yaw) * 4, f.z - Math.sin(f.yaw) * 4, f.yaw + Math.PI / 2, 0xff2d55);
          m.story.place('guest', f.x - Math.cos(f.yaw) * 3, f.z + Math.sin(f.yaw) * 3, f.yaw);
          const S = seaglass(m, 0);
          const opening: Shot[] = [
            { cam: [760, 34, -330], to: [742, 26, -250], at: [640, 4, -120], secs: 5.5, who: 'Nico', line: 'Coral Bay. Eleven miles of beach, and somebody is getting rich on every one of them.' },
            { cam: [664, 7, -196], to: [668, 5, -186], at: [692, 3, -168], secs: 4.6, who: 'Nico', line: 'There is a party every night. I have never been to one.' },
            { cam: [612, 5, 34], to: [618, 7, 40], at: [674, 13, 72], secs: 4.6, who: 'Nico', line: 'I park the cars of the people who have.' },
            { cam: [S.x + Math.sin(S.yaw) * 30, 5, S.z + Math.cos(S.yaw) * 30 + 12], to: [S.x + Math.sin(S.yaw) * 22, 3.4, S.z + Math.cos(S.yaw) * 22 + 6], at: [S.x, 6, S.z], secs: 4.6, who: 'Nico', line: 'The Seaglass, Seawall Avenue. Nights. Nine dollars an hour and whatever is in the cup holder.' },
          ];
          m.play(
            [...opening, ...talk(m, 'dahlia', [
              ['Dahlia', "Nico. You're late, and I don't care. 4B wants his Stingray at the Moonray before the band finishes."],
              ['Nico', "The Moonray's six blocks. I could walk it."],
              ['Dahlia', 'Then the car would get there in an hour. Not a scratch on it. He counts them.'],
            ])],
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      { start: (m) => m.hour(20.4), update: () => 'next' },
      getIn('car', 'Stingray'),
      {
        start(m, s) {
          s.dest = m.front(m.lot('deco_b', MOONRAY), 7);
          m.objective('Drive it to the <em>Moonray</em>. Easy on the paint.');
          m.say('Dahlia', 'And Nico? He checks the odometer too.', 4);
        },
        update(m, s) {
          const v = s.car as Vehicle;
          const d = s.dest as { x: number; z: number };
          if (v.health < 780) return 'The Stingray is scratched. The guest is not happy.';
          if (m.player.inCar !== v) {
            m.objective('Get back in the <em>Stingray</em>.');
            m.marker(v.pos.x, v.pos.z, 2.6, 0x7cc6ff);
            return;
          }
          m.objective('Drive it to the <em>Moonray</em>. Easy on the paint.');
          m.marker(d.x, d.z, 4);
          if (near(v.pos, d.x, d.z, 5) && v.speed < 2) return 'next';
        },
      },
      {
        start(m) {
          m.objective('Leave the car with the doorman.');
        },
        update(m) {
          if (!m.player.inCar) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', "Clean. You're wasted on valet. Come see me when you want real work.", 5);
        },
        update: () => 'next',
      },
    ],
  },
  {
    id: 'courier',
    title: 'Paper Bag',
    chapter: 1,
    hook: "A bag in a motel room, and a boat that will not wait.",
    giver: 'dahlia',
    reward: 800,
    where: (m) => seaglass(m),
    stand: (m) => beside(seaglass(m)),
    steps: [
      scene((m) =>
        talk(m, 'dahlia', [
          ['Dahlia', "Room twelve at the Pelican Motel, over the causeway. There's a bag. Take it to Teo at the marina."],
          ['Nico', "What's in it?"],
          ['Dahlia', "Something that isn't your business, in a bag that is. Four minutes. He leaves on the tide, and he doesn't wait."],
        ]),
      ),
      {
        start(m, s) {
          const f = m.front(m.lot('motel_a', MOTEL), 4);
          s.motel = f;
          m.story.place('clerk', f.x + 1.2, f.z, 0);
          m.story.place('teo', DOCK.x, DOCK.z - 2, Math.PI / 2);
          s.t = 240;
          m.objective('Go to the <em>Pelican Motel</em>. Room 12.');
        },
        update(m, s, dt) {
          s.t = (s.t as number) - dt;
          m.timer(s.t as number);
          const f = s.motel as { x: number; z: number };
          m.marker(f.x, f.z, 3);
          if ((s.t as number) <= 0) return 'Teo left without the bag.';
          if (near(m.player.pos, f.x, f.z, 3.5) && !m.player.inCar) return 'next';
        },
      },
      {
        start(m) {
          m.say('Motel clerk', "Room twelve said you'd come. Don't open it, kid.", 4);
          m.objective('Take the bag to <em>Teo</em> at the marina.');
        },
        update(m, s, dt) {
          s.t = (s.t as number) - dt;
          m.timer(s.t as number);
          m.marker(DOCK.x, DOCK.z - 2, 4);
          if ((s.t as number) <= 0) return 'Teo left without the bag.';
          if (near(m.player.pos, DOCK.x, DOCK.z - 2, 6) && !m.player.inCar) return 'next';
          if (near(m.player.pos, DOCK.x, DOCK.z - 2, 14) && m.player.inCar && m.player.inCar.speed < 1) m.objective('Get out and give <em>Teo</em> the bag.');
        },
      },
      {
        start(m, s) {
          m.timer(null);
          m.objective('');
          m.play(
            talk(m, 'teo', [
              ['Teo', "Dahlia's errand boy. And on time. Tell her Thursday."],
              ['Nico', 'Tell her yourself.'],
              ['Teo', '...I like this one.'],
            ]),
          );
          void s;
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
    ],
  },
  {
    id: 'van',
    title: 'Hot Plates',
    chapter: 1,
    hook: "One of Dahlia's vans has had its picture taken.",
    giver: 'dahlia',
    reward: 1500,
    where: (m) => seaglass(m),
    stand: (m) => beside(seaglass(m)),
    steps: [
      scene((m) =>
        talk(m, 'dahlia', [
          ['Dahlia', "One of our delivery vans got its picture taken. It's sitting in the public garage downtown."],
          ['Dahlia', "Get it to the cold storage at the port. And don't bring company."],
          ['Nico', 'Define company.'],
          ['Dahlia', 'Anything with a light bar.'],
        ]),
      ),
      {
        start(m, s) {
          const f = m.front(m.lot('garage_a', GARAGE), 6);
          s.van = car(m, s, 'van', f.x, f.z, f.yaw + Math.PI / 2, 0xf2f2f2);
          m.objective('Find the <em>van</em> at the downtown garage.');
        },
        update(m, s) {
          const v = s.van as Vehicle;
          m.marker(v.pos.x, v.pos.z, 3, 0x7cc6ff);
          if (gone(v)) return 'The van is wrecked.';
          if (m.player.inCar === v) return 'next';
        },
      },
      {
        start(m) {
          m.heat(2);
          m.say('Dahlia', 'Of course they were watching it. Lose them first.', 4);
          m.objective('Lose the <em>police</em>.');
        },
        update(m, s) {
          const v = s.van as Vehicle;
          if (gone(v)) return 'The van is wrecked.';
          m.clearMarker();
          if (m.player.inCar !== v) m.objective('Get back in the <em>van</em>, then lose the police.');
          else m.objective('Lose the <em>police</em>.');
          if (m.heatLevel === 0 && m.player.inCar === v) return 'next';
        },
      },
      {
        start(m) {
          m.objective('Take the van to the <em>cold storage</em> at the port.');
        },
        update(m, s) {
          const v = s.van as Vehicle;
          const f = m.front(m.lot('ware_a', PORT), 8);
          m.marker(f.x, f.z, 5);
          if (gone(v)) return 'The van is wrecked.';
          if (m.heatLevel > 0) {
            m.objective("You're being followed. Lose the <em>police</em> first.");
            return;
          }
          m.objective('Take the van to the <em>cold storage</em> at the port.');
          if (m.player.inCar === v && near(v.pos, f.x, f.z, 6) && v.speed < 2) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', "They'll strip it by morning. You're good at this, Nico. That worries me a little.", 6);
        },
        update: () => 'next',
      },
    ],
  },
  {
    id: 'tools',
    title: 'Quiet Work',
    chapter: 1,
    hook: 'Three men are watching the cold storage. Dahlia wants them gone without a sound.',
    giver: 'dahlia',
    reward: 2000,
    where: (m) => seaglass(m),
    stand: (m) => beside(seaglass(m)),
    steps: [
      {
        start(m) {
          m.hour(19.4);
          m.play(
            talk(m, 'dahlia', [
              ['Dahlia', 'Three men have been standing outside the cold storage since your van went in. They are not waiting for a bus.'],
              ['Nico', 'So I go and ask them to leave.'],
              ['Dahlia', 'You go to Tidewater Arms first. There is a suppressor on the counter with my name on it. If the port hears you, the police hear you.'],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          if (m.fitted('pistol').muzzle !== 'quiet') m.gift('pistol:muzzle:quiet');
        },
        update(m) {
          if (m.fitted('pistol').muzzle === 'quiet') return 'next';
          const g = m.gunShop, close = near(m.player.pos, g.x, g.z, 12);
          m.marker(g.x, g.z, 2, 0xffa23a);
          m.objective(close ? 'Go in and fit the <em>suppressor</em> to your pistol.' : `Go to <em>${g.name}</em>.`);
        },
      },
      {
        start(m) {
          m.giveAmmo(30);
          m.say('Dahlia', 'Now the port. Walk, do not run. And stay behind them.', 5);
          m.objective('Go to the <em>cold storage</em> at the port.');
        },
        update(m, s) {
          const f = m.front(m.lot('ware_a', PORT), 7);
          m.marker(f.x, f.z, 5);
          if (!near(m.player.pos, f.x, f.z, 70)) return;
          const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
          m.story.spawnGang([[-13, 1], [1, 5], [15, 0]].map(([a, b]) => ({ x: f.x + fz * a + fx * b, z: f.z - fx * a + fz * b })), false, true);
          s.f = f;
          return 'next';
        },
      },
      {
        start(m) {
          m.toast('They see what is in front of them. Suppressed shots carry about 10 metres.');
        },
        update(m, s) {
          m.clearMarker();
          const n = m.story.gangAlive;
          if (m.story.alarm && !s.loud) {
            s.loud = true;
            m.say('Nico', 'So much for quiet.', 3);
          }
          const l = m.story.gang.find((q) => !q.h.alive);
          if (l) s.at = { x: l.h.pos.x, z: l.h.pos.z };
          m.objective(s.loud ? `They know. Take out the <em>lookouts</em> · ${n} left` : `Take out the <em>lookouts</em> without being seen · ${n} left`);
          if (n === 0) return 'next';
        },
      },
      {
        start(m, s) {
          const a = s.at as { x: number; z: number };
          m.item(a.x, a.z);
          m.objective('Search the <em>lookout</em>.');
        },
        update(m, s) {
          const a = s.at as { x: number; z: number };
          m.marker(a.x, a.z, 1.5);
          if (m.player.inCar || !near(m.player.pos, a.x, a.z, 1.8)) return;
          m.clearItem();
          return 'next';
        },
      },
      {
        start(m, s) {
          m.say('Nico', 'A crown over an anchor, inked on the wrist. Same as the other two.', 5);
          if (s.loud) m.heat(2);
          else {
            m.pay(1000);
            m.toast('Nobody heard a thing: <b>+$1,000</b>');
          }
          m.clearMarker();
          m.objective(s.loud ? 'The port heard you. Lose the <em>police</em>.' : '');
          s.t = 0;
        },
        update(m, s, dt) {
          s.t = (s.t as number) + dt;
          if ((s.t as number) > 5.5 && m.heatLevel === 0) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', 'Harbor Kings. I was hoping you would not say that.', 5);
        },
        update: () => 'next',
      },
    ],
    cleanup(m) {
      m.clearItem();
      m.gift('');
    },
  },
  {
    id: 'wheel',
    title: 'Big Wheel',
    chapter: 1,
    hook: "A bagman goes round on the big wheel every night with forty thousand in his lap.",
    giver: 'bram',
    reward: 2500,
    where: () => ({ x: 646, z: 57 }),
    steps: [
      {
        start(m) {
          m.hour(20.6);
          m.giveAmmo(80);
          m.play([
            { cam: [632, 3, 44], to: [640, 5, 50], at: [676, 14, 70], secs: 4, who: 'Bram', line: 'You like fairs? I like fairs. Everybody is looking up.' },
            ...talk(m, 'bram', [
              ['Bram', "Skinny man, white van, works for a crew at the port. Rides the wheel at nine with the week's take in his lap."],
              ['Nico', 'And I ask him for it nicely.'],
              ['Bram', 'You ask him any way you like. He does not ride alone.'],
            ]),
          ]);
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          m.objective('Get to the foot of the <em>big wheel</em>.');
        },
        update(m) {
          m.marker(666, 62, 3);
          if (near(m.player.pos, 666, 62, 5) && !m.player.inCar) return 'next';
        },
      },
      {
        start(m, s) {
          m.story.spawnGang([{ x: 680, z: 52 }, { x: 690, z: 62 }, { x: 688, z: 84 }, { x: 660, z: 88 }, { x: 648, z: 78 }]);
          for (const g of m.story.gang) g.alert = true;
          m.say('Bagman', "That's him! The valet! Do not let him near the van!", 4);
          const v = car(m, s, 'van', 606, 92, 0, 0xf2f2f2);
          v.health = 1300;
          s.van = v;
        },
        update(m) {
          m.clearMarker();
          const n = m.story.gangAlive;
          m.objective(`They were waiting for you. Take them down · <em>${n}</em> left`);
          if (n <= 1) return 'next';
        },
      },
      {
        start(m, s) {
          s.prog = m.routed(s.van as Vehicle, silasStore(m, 10), 19, true);
          m.say('Nico', 'He is running. Of course he is running.', 3);
          const near = m.parkedCar({ x: 604, z: 60 }, 'sports', 0xffc21a);
          own(s, near);
          s.ride = near;
        },
        update(m, s) {
          const v = s.van as Vehicle, r = s.ride as Vehicle;
          if (gone(v)) return 'next';
          if ((s.prog as { arrived: boolean } | null)?.arrived) return 'The bagman got home with the money.';
          if (Math.hypot(v.pos.x - m.player.pos.x, v.pos.z - m.player.pos.z) > 620) return 'You lost the van.';
          if (!m.player.inCar && r.health > 0) {
            m.marker(r.pos.x, r.pos.z, 2.6, 0x7cc6ff);
            m.objective('Take the <em>yellow car</em> and go after the van.');
          } else {
            m.marker(v.pos.x, v.pos.z, 3, 0xff6b6b);
            m.objective(`Stop the <em>white van</em>. Ram it or shoot it · ${Math.max(0, Math.round((v.health / 1300) * 100))}%`);
          }
        },
      },
      {
        start(m, s) {
          const v = s.van as Vehicle, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
          s.bag = m.ashore(v.pos.x - fx * 4.2, v.pos.z - fz * 4.2);
          m.item((s.bag as { x: number }).x, (s.bag as { z: number }).z);
          m.objective('The money is all over the road. Grab the <em>bag</em>.');
        },
        update(m, s) {
          const b = s.bag as { x: number; z: number };
          m.marker(b.x, b.z, 1.6);
          if (!m.player.inCar && near(m.player.pos, b.x, b.z, 2.4)) {
            m.clearItem();
            return 'next';
          }
        },
      },
      {
        start(m) {
          if (m.heatLevel < 2) m.heat(2);
          m.say('Bram', 'I can hear the sirens from here. Lose them, then count it.', 4);
          m.objective('Lose the <em>police</em>.');
        },
        update: (m) => (m.heatLevel === 0 ? 'next' : (m.clearMarker(), undefined)),
      },
      {
        start(m) {
          m.say('Bram', "Forty thousand, and he is telling everybody it was the valet. That crew is called the Harbor Kings. You'll be hearing from them.", 7);
        },
        update: () => 'next',
      },
    ],
    cleanup(m) {
      m.clearItem();
    },
  },
  {
    id: 'race',
    title: 'Causeway Run',
    chapter: 1,
    hook: "Dahlia has bet two grand on your driving.",
    giver: 'bram',
    reward: 2000,
    where: () => ({ x: 462, z: -326 }),
    steps: [
      {
        start(m, s) {
          m.hour(0.5);
          const start = { x: 470, z: -330, yaw: -Math.PI / 2 };
          s.car = car(m, s, 'coupe', start.x + 6, start.z + 2, start.yaw, 0xffd23f);
          m.play(
            talk(m, 'bram', [
              ['Bram', "So you're Dahlia's valet. She says you drive like you stole it."],
              ['Nico', 'Only when I did.'],
              ['Bram', 'Over the Sunrise Causeway, round the bay, back over Heron and down Marisol. Lose, and she owes me two grand.'],
              ['Bram', "She bet on you, kid. Don't make her poor."],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      getIn('car', 'Riptide'),
      {
        start(m, s) {
          const pts = [
            { x: 300, z: -336 }, { x: 140, z: -336 }, { x: 140, z: -112 }, { x: 40, z: -112 }, { x: 40, z: 112 }, { x: 140, z: 112 }, { x: 140, z: 336 }, { x: 410, z: 336 }, { x: 500, z: 336 }, { x: 500, z: 0 },
          ];
          s.pts = pts;
          s.k = 0;
          const v = s.car as Vehicle;
          s.race = m.race({ x: v.pos.x, z: v.pos.z, yaw: v.yaw }, pts);
          m.objective('Win the race. Follow the <em>checkpoints</em>.');
          m.toast('3 · 2 · 1 · GO');
        },
        update(m, s) {
          const pts = s.pts as { x: number; z: number }[];
          const race = s.race as ReturnType<MissionAPI['race']>;
          const v = s.car as Vehicle;
          if (m.player.inCar !== v) return 'You left the race.';
          const k = s.k as number;
          const p = pts[k];
          m.marker(p.x, p.z, 8, 0x7cc6ff);
          if (near(v.pos, p.x, p.z, 10)) {
            s.k = k + 1;
            if ((s.k as number) >= pts.length) {
              const place = race.place();
              race.cleanup();
              if (place > 1) return `You came ${['', '1st', '2nd', '3rd', '4th'][place]}. Bram laughs all the way to the bank.`;
              return 'next';
            }
          }
          m.objective(`Win the race. Checkpoint <em>${(s.k as number) + 1}/${pts.length}</em> · position <em>${race.place()}</em>`);
        },
      },
      {
        start(m) {
          m.say('Bram', "Fine. You're quick. When you want real money, find me at the Sunfuel on Tamarind. Keep the car.", 6);
        },
        update: () => 'next',
      },
    ],
    cleanup(m, s) {
      (s.race as ReturnType<MissionAPI['race']> | undefined)?.cleanup();
    },
  },

  // ================================================================ CHAPTER TWO: HARBOR KINGS
  {
    id: 'tail',
    title: 'Tail Light',
    chapter: 2,
    hook: "Somebody is selling Dahlia out. Teo thinks he knows who.",
    giver: 'teo',
    reward: 2500,
    where: () => DOCK,
    stand: () => ({ x: DOCK.x + 1.2, z: DOCK.z + 1.8 }),
    steps: [
      {
        start(m, s) {
          m.hour(19.5);
          m.chapter(2, 'Harbor Kings');
          // parked on Bayshore Drive by the marina shops, nose south
          s.courier = car(m, s, 'suv', 136.5, DOCK.z + 42, Math.PI, 0x0d0d0f);
          s.pipit = car(m, s, 'compact', 146, DOCK.z + 4, 0, 0x8a8f96);
          m.play(
            talk(m, 'teo', [
              ['Teo', "Somebody's been selling Dahlia's routes. Twice this month the cars were gone before my boat came in."],
              ['Teo', 'My money is on Silas Crane. He runs the cold stores at the port. Calls his crew the Harbor Kings, if you can believe it.'],
              ['Teo', "His courier's in the black Everglade up the road. Follow him home. Don't let him see you."],
              ['Nico', 'In what?'],
              ['Teo', 'Take the Pipit. Nobody has ever looked twice at a Pipit.'],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      getIn('pipit', 'Pipit'),
      {
        start(m, s) {
          s.prog = m.routed(s.courier as Vehicle, silasStore(m, 10), 12.5);
          s.lostT = 0;
          s.closeT = 0;
          m.objective('Follow the <em>black Everglade</em>. Keep your distance.');
        },
        update(m, s, dt) {
          const c = s.courier as Vehicle;
          const P = m.player.pos;
          const d = Math.hypot(c.pos.x - P.x, c.pos.z - P.z);
          m.marker(c.pos.x, c.pos.z, 2.6, 0xff6b6b);
          if (gone(c)) return 'You wrecked the courier. Silas will know.';
          s.lostT = d > 170 ? (s.lostT as number) + dt : 0;
          if ((s.lostT as number) > 14) return 'You lost him.';
          s.closeT = d < 13 && c.speed > 1 ? (s.closeT as number) + dt : Math.max(0, (s.closeT as number) - dt);
          if ((s.closeT as number) > 3.5) return 'He made you. The courier floors it and is gone.';
          const tag = d > 130 ? '<em>too far</em>' : d < 18 ? '<em>too close</em>' : 'good';
          m.objective(`Follow the <em>black Everglade</em> · ${Math.round(d)} m · ${tag}`);
          if ((s.prog as { arrived: boolean } | null)?.arrived) return 'next';
        },
      },
      scene((m) => {
        const f = silasStore(m, 4);
        return [
          { cam: [f.x + 26, 7, f.z + 30], to: [f.x + 20, 5, f.z + 24], at: [f.x, 4, f.z - 6], secs: 4, who: 'Nico', line: "Teo. He went into a cold store at the port. East end, the one with the blue doors." },
          { cam: [f.x - 18, 2.2, f.z + 14], to: [f.x - 14, 2.2, f.z + 12], at: [f.x, 1.8, f.z], secs: 4, who: 'Teo', line: "Silas's place. That's where our cars have been going. Good work. Now get out of there." },
        ];
      }),
      done,
    ],
  },
  {
    id: 'chop',
    title: 'Body Work',
    chapter: 2,
    hook: "Bram has a buyer for three cars by morning.",
    giver: 'bram',
    reward: 3000,
    where: (m) => bramGas(m),
    stand: (m) => beside(bramGas(m)),
    steps: [
      scene((m) =>
        talk(m, 'bram', [
          ['Bram', "A buyer in Nassau wants three cars by morning, and Silas's boys have been lifting everything I line up."],
          ['Bram', 'A white Everglade downtown. A yellow Riptide on the island. A Cormorant Cab in La Calle.'],
          ['Nico', 'And you want them clean.'],
          ['Bram', 'No cops on the bumper and no holes in the paint. Bring them here.'],
        ]),
      ),
      {
        start(m, s) {
          s.targets = [
            m.parkedCar({ x: -40, z: -250 }, 'suv', 0xf2f2f2),
            m.parkedCar({ x: 450, z: 180 }, 'coupe', 0xf5b700),
            m.parkedCar({ x: -200, z: 200 }, 'taxi', 0xf6c20f),
          ];
          for (const v of s.targets as Vehicle[]) own(s, v);
          s.got = 0;
        },
        update(m, s) {
          const g = bramGas(m);
          const left = (s.targets as Vehicle[]).filter((v) => !(v as unknown as { delivered?: boolean }).delivered);
          for (const v of left) if (v.health < 350 || gone(v)) return "One of the cars is wrecked. The buyer won't take it.";
          const mine = left.find((v) => v === m.player.inCar);
          if (mine) {
            m.marker(g.x, g.z, 5);
            m.objective(m.heatLevel > 0 ? 'Lose the <em>police</em> before Bram sees them.' : `Take it to <em>Bram's garage</em> · ${s.got}/3`);
            return;
          }
          // just stepped out of one at the garage?
          for (const v of left) {
            if (!m.player.inCar && near(v.pos, g.x, g.z, 9) && near(m.player.pos, v.pos.x, v.pos.z, 6) && m.heatLevel === 0) {
              (v as unknown as { delivered?: boolean }).delivered = true;
              s.got = (s.got as number) + 1;
              m.say('Bram', ['One down.', 'Two. Keep going.', 'That is the lot.'][(s.got as number) - 1], 3);
              m.removeCar(v);
            }
          }
          if ((s.got as number) >= 3) return 'next';
          const next = left.filter((v) => !(v as unknown as { delivered?: boolean }).delivered).sort((a, b) => a.pos.distanceTo(m.player.pos) - b.pos.distanceTo(m.player.pos))[0];
          if (next) m.marker(next.pos.x, next.pos.z, 2.6, 0x7cc6ff);
          m.objective(`Steal the <em>white Everglade</em>, the <em>yellow Riptide</em> and the <em>Cormorant Cab</em> · ${s.got}/3 delivered`);
        },
      },
      {
        start(m) {
          m.say('Bram', "Three for three. Silas's crew are going to hear about this, you know. Watch your back.", 6);
        },
        update: () => 'next',
      },
    ],
  },
  {
    id: 'ledger',
    title: 'Dead Drop',
    chapter: 2,
    hook: "Silas has the book with everybody's name in it.",
    giver: 'dahlia',
    reward: 4000,
    where: (m) => seaglass(m),
    stand: (m) => beside(seaglass(m)),
    steps: [
      {
        start(m) {
          m.hour(22);
          m.giveAmmo(60);
          m.play(
            talk(m, 'dahlia', [
              ['Dahlia', "Silas's people walked into my office this afternoon and took the ledger. Every car, every buyer, every name."],
              ['Nico', 'Including mine.'],
              ['Dahlia', "Including yours. It's in his cold store. Bring it back, and I'll stop asking where you learned to shoot."],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          m.objective("Go to <em>Silas's cold store</em> at the port.");
        },
        update(m, s) {
          const f = silasStore(m, 6);
          m.marker(f.x, f.z, 6);
          if (near(m.player.pos, f.x, f.z, 75)) {
            const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
            const sx = fz, sz = -fx;
            const spots = [-12, -6, 0, 5, 11, 16].map((a, k) => ({ x: f.x + sx * a + fx * (2 + (k % 3) * 3), z: f.z + sz * a + fz * (2 + (k % 3) * 3) }));
            m.story.spawnGang(spots, false, true);
            s.f = f;
            return 'next';
          }
        },
      },
      {
        start(m) {
          m.say('Nico', 'Six of them. Of course it is six.', 3);
          m.toast('They have not seen you. A suppressor and a slow walk would keep it that way.');
        },
        update(m, s) {
          m.clearMarker();
          const n = m.story.gangAlive;
          if (m.story.alarm) s.loud = true;
          m.objective(`Take out the <em>Harbor Kings</em>${s.loud ? '' : ', quietly if you can'} · ${n} left`);
          if (n === 0) return 'next';
        },
      },
      {
        start(m, s) {
          const f = s.f as { x: number; z: number; yaw: number };
          const door = { x: f.x - Math.sin(f.yaw) * 5, z: f.z - Math.cos(f.yaw) * 5 };
          s.door = door;
          m.item(door.x, door.z);
          m.objective('Grab the <em>ledger</em>.');
        },
        update(m, s) {
          const d = s.door as { x: number; z: number };
          m.marker(d.x, d.z, 1.5);
          if (!m.player.inCar && near(m.player.pos, d.x, d.z, 1.8)) {
            m.clearItem();
            return 'next';
          }
        },
      },
      {
        start(m, s) {
          if (!s.loud) {
            m.pay(2000);
            return m.toast('Nobody heard a thing: <b>+$2,000</b>');
          }
          m.heat(2);
          m.say('Nico', 'And there are the sirens.', 3);
          m.objective('Lose the <em>police</em>.');
        },
        update: (m) => (m.heatLevel === 0 ? 'next' : (m.clearMarker(), undefined)),
      },
      {
        start(m) {
          m.objective('Bring the ledger to <em>Dahlia</em> at the Seaglass.');
        },
        update(m) {
          const f = seaglass(m);
          m.marker(f.x, f.z, 3);
          if (near(m.player.pos, f.x, f.z, 4) && !m.player.inCar) return 'next';
        },
      },
      scene((m) =>
        talk(m, 'dahlia', [
          ['Dahlia', '...Did you read it?'],
          ['Nico', 'Only my page. It was short.'],
          ['Dahlia', 'Keep it that way.'],
        ]),
      ),
    ],
    cleanup(m) {
      m.clearItem();
    },
  },
  {
    id: 'heist',
    title: 'Withdrawal',
    chapter: 2,
    hook: "Silas keeps his money where everybody does: in the bank on the Calle.",
    giver: 'dahlia',
    reward: 8000,
    where: (m) => seaglass(m),
    stand: (m) => beside(seaglass(m)),
    steps: [
      {
        start(m, s) {
          m.hour(10.5);
          const f = seaglass(m, 9);
          s.ride = car(m, s, 'sovereign', f.x + Math.cos(f.yaw) * 4, f.z - Math.sin(f.yaw) * 4, f.yaw + Math.PI / 2, 0x0d0e11);
          m.play(
            talk(m, 'dahlia', [
              ['Dahlia', "I read the ledger back to front. Silas doesn't keep his money at the port. He keeps it in the Calle Ocho bank, under a florist's name."],
              ['Nico', 'So we wait for him to take it out.'],
              ['Dahlia', "So we take it out. Rosa does doors. Deke does people. You drive, and you carry."],
              ['Nico', 'Nine dollars an hour.'],
              ['Dahlia', "I'll make it ten."],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          m.bankJob('calle', 'drill', ['rosa', 'deke']);
          m.objective('Drive Rosa and Deke to the <em>Calle Ocho bank</em>.');
          m.say('Rosa', 'In, drill, bags, out. If anybody wants to be a hero, it is not us.', 5);
        },
        update(m, s, dt) {
          s.t = ((s.t as number) ?? 0) + dt;
          if (!s.a && (s.t as number) > 14 && m.player.inCar) (s.a = 1), m.say('Deke', 'My sister banks here. She says the queue is terrible.', 4);
          if (!s.b && (s.t as number) > 24 && m.player.inCar) (s.b = 1), m.say('Rosa', 'Tell her to come Thursday.', 3);
          m.clearMarker();
          const r = m.bankResult;
          if (r) return r.ok ? 'next' : 'You walked out with nothing. Rosa is not speaking to you.';
        },
      },
      {
        start(m) {
          m.say('Deke', "That was my favourite Tuesday.", 3);
        },
        update(_m, s, dt) {
          s.w = ((s.w as number) ?? 0) + dt;
          if ((s.w as number) > 7) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', "I watched it on the news. They say it was a crew of ten. Silas will know better.", 6);
        },
        update: () => 'next',
      },
    ],
    cleanup(m) {
      m.bankDrop();
    },
  },
  {
    id: 'armored',
    title: 'Armored Car',
    chapter: 2,
    hook: "Silas moves his money on Fridays. This is Friday.",
    giver: 'teo',
    reward: 6000,
    where: () => DOCK,
    stand: () => ({ x: DOCK.x + 1.2, z: DOCK.z + 1.8 }),
    steps: [
      {
        start(m, s) {
          m.hour(23);
          s.ride = car(m, s, 'sports', 146, DOCK.z - 6, Math.PI, 0x111111);
          m.play(
            talk(m, 'teo', [
              ['Teo', "Every Friday Silas moves the week's money from the downtown garage to his cold store. An armored Packet, no stops, no lights."],
              ['Nico', 'And you want me to rob it.'],
              ['Teo', "I want you to stop it. What falls out is Dahlia's, and she's earned it. Take the Stingray. It's fast and it's black."],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m, s) {
          const g = m.front(m.lot('garage_a', GARAGE), 6);
          const van = car(m, s, 'van', g.x, g.z, g.yaw + Math.PI / 2, 0x2f3236);
          van.health = 2200;
          s.van = van;
          s.wait = 0;
          m.objective('The <em>armored van</em> is loading at the downtown garage. Get there before it leaves.');
        },
        update(m, s, dt) {
          const v = s.van as Vehicle;
          m.marker(v.pos.x, v.pos.z, 3, 0xff6b6b);
          // it sets off when you are close enough to see it go (or when the loading is done), and goes the long way round
          if (!s.prog) {
            s.wait = (s.wait as number) + dt;
            if (gone(v)) return 'next';
            if (Math.hypot(v.pos.x - m.player.pos.x, v.pos.z - m.player.pos.z) > 180 && (s.wait as number) < 40) return;
            s.prog = m.routed(v, silasStore(m, 10), 12.5, true);
            m.say('Teo', 'There it goes. Do not let it reach the port.', 3);
          }
          const hp = Math.max(0, Math.round((v.health / 2200) * 100));
          m.objective(`Wreck the <em>armored van</em> before it reaches the port · armour ${hp}%`);
          if (gone(v)) return 'next';
          if ((s.prog as { arrived: boolean } | null)?.arrived) return 'The van made it inside. The money is gone.';
        },
      },
      {
        start(m, s) {
          const v = s.van as Vehicle;
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
          // the crew bail out shooting
          m.story.spawnGang([m.ashore(v.pos.x + fz * 2.5, v.pos.z - fx * 2.5), m.ashore(v.pos.x - fz * 2.5 - fx * 2, v.pos.z + fx * 2.5 - fz * 2)]);
          for (const g of m.story.gang) g.alert = true;
          s.bag = m.ashore(v.pos.x - fx * 3.5, v.pos.z - fz * 3.5);
          m.item((s.bag as { x: number }).x, (s.bag as { z: number }).z);
          m.objective('Deal with the guards and grab the <em>money</em>.');
        },
        update(m, s) {
          const b = s.bag as { x: number; z: number };
          m.marker(b.x, b.z, 1.5);
          if (!m.player.inCar && near(m.player.pos, b.x, b.z, 1.8)) {
            m.clearItem();
            return 'next';
          }
        },
      },
      {
        start(m) {
          if (m.heatLevel < 2) m.heat(2);
          m.objective('Lose the <em>police</em>.');
        },
        update: (m) => (m.heatLevel === 0 ? 'next' : (m.clearMarker(), undefined)),
      },
      {
        start(m) {
          m.objective('Take the money to <em>Teo</em> at the marina.');
        },
        update(m) {
          m.marker(DOCK.x, DOCK.z, 4);
          if (near(m.player.pos, DOCK.x, DOCK.z, 5) && !m.player.inCar) return 'next';
        },
      },
      scene((m) =>
        talk(m, 'teo', [
          ['Teo', "Silas is going to take this very personally."],
          ['Nico', 'Good. So do I.'],
        ]),
      ),
    ],
    cleanup(m) {
      m.clearItem();
    },
  },

  // ================================================================ CHAPTER THREE: LOW TIDE
  {
    id: 'sky',
    title: 'Clear Skies',
    chapter: 3,
    hook: "Silas has friends with aeroplanes. Teo knows where one is parked.",
    giver: 'teo',
    reward: 7000,
    where: () => DOCK,
    stand: () => ({ x: DOCK.x + 1.2, z: DOCK.z + 1.8 }),
    steps: [
      {
        start(m) {
          m.hour(16.5);
          m.chapter(3, 'Low Tide');
          m.play(
            talk(m, 'teo', [
              ['Teo', "Silas is broke, and broke men call in favours. He has pilots coming in over the water to sink my boat."],
              ['Nico', 'Pilots.'],
              ['Teo', "There's an air show at the airport this week. They leave the keys in. Don't ask me how I know."],
              ['Nico', 'I have never flown anything.'],
              ['Teo', 'You had never robbed a bank.'],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          m.toJet();
          m.objective('Climb into the <em>jet</em> and take off. <kbd>W</kbd> throttle, then look up.');
        },
        update(m) {
          m.clearMarker();
          if (m.air.up) return 'next';
        },
      },
      {
        start(m) {
          m.say('Teo', 'Two groups of them, coming in low from the sea. Keep them off my boat!', 5);
          m.airFight(2);
        },
        update(m) {
          if (m.air.won) return 'next';
          if (!m.air.flying) return 'They shot you out of the sky.';
        },
      },
      {
        start(m) {
          m.say('Teo', 'I am standing up. I am applauding. Put it down anywhere you like.', 5);
          m.objective('Land it, or bail out with <kbd>F</kbd>.');
        },
        update: (m) => (m.air.flying ? undefined : 'next'),
      },
    ],
  },
  {
    id: 'rescue',
    title: 'Low Tide',
    chapter: 3,
    hook: "The police are on their way to Dahlia.",
    giver: 'teo',
    reward: 5000,
    where: () => DOCK,
    stand: () => ({ x: DOCK.x + 1.2, z: DOCK.z + 1.8 }),
    steps: [
      {
        start(m) {
          m.hour(1.5);
          m.play(
            talk(m, 'teo', [
              ['Teo', "Silas went to the police. He gave them everything: the garage, the van, the ledger's pages he copied."],
              ['Teo', "They're on their way to the Seaglass for Dahlia. My boat leaves in twenty minutes, with or without her."],
              ['Nico', 'With her.'],
            ]),
          );
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          const f = seaglass(m, 2);
          m.story.place('dahlia', f.x, f.z, f.yaw);
          m.objective('Get a car and get to <em>Dahlia</em> at the Seaglass. Fast.');
        },
        update(m) {
          const f = seaglass(m, 9);
          m.marker(f.x, f.z, 5);
          if (m.player.inCar && near(m.player.pos, f.x, f.z, 9)) return 'next';
          if (!m.player.inCar) m.objective('Get a <em>car</em>, then get to Dahlia at the Seaglass.');
          else m.objective('Get to <em>Dahlia</em> at the Seaglass. Fast.');
        },
      },
      {
        start(m, s) {
          const v = m.player.inCar!;
          s.ride = v;
          m.story.seat('dahlia', v);
          m.heat(3);
          m.say('Dahlia', "Nico! Drive. Anywhere that isn't here.", 4);
          s.outT = 0;
        },
        update(m, s, dt) {
          const v = s.ride as Vehicle;
          if (gone(v)) return 'The car is wrecked, and Dahlia with it.';
          s.outT = m.player.inCar === v ? 0 : (s.outT as number) + dt;
          if ((s.outT as number) > 25) return "You left Dahlia behind. The police didn't.";
          m.clearMarker();
          m.objective(m.player.inCar === v ? 'Lose the <em>police</em>. Dahlia is with you.' : 'Get back in the car with <em>Dahlia</em>.');
          if (m.player.inCar !== v) m.marker(v.pos.x, v.pos.z, 2.6, 0x7cc6ff);
          if (m.heatLevel === 0 && m.player.inCar === v) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', "Teo's boat. The marina. Go.", 4);
          m.objective('Take Dahlia to the <em>marina</em>.');
        },
        update(m, s) {
          const v = s.ride as Vehicle;
          if (gone(v)) return 'The car is wrecked, and Dahlia with it.';
          if (m.player.inCar !== v) {
            m.marker(v.pos.x, v.pos.z, 2.6, 0x7cc6ff);
            m.objective('Get back in the car with <em>Dahlia</em>.');
            return;
          }
          m.marker(DOCK.x - 12, DOCK.z, 6);
          if (m.heatLevel > 0) m.objective('Lose the <em>police</em> before the marina.');
          else m.objective('Take Dahlia to the <em>marina</em>.');
          if (m.heatLevel === 0 && m.player.inCar === v && near(v.pos, DOCK.x - 12, DOCK.z, 10) && v.speed < 3) return 'next';
        },
      },
      {
        start(m, s) {
          const v = s.ride as Vehicle;
          m.story.unseat('dahlia');
          m.story.place('teo', DOCK.x + 2, DOCK.z + 3, -Math.PI / 2);
          m.story.walk('dahlia', DOCK.x, DOCK.z + 2);
          m.play([
            { cam: [v.pos.x - 8, 3.2, v.pos.z + 9], to: [v.pos.x - 6, 2.8, v.pos.z + 7], at: [DOCK.x, 1.4, DOCK.z], secs: 4, who: 'Dahlia', line: "Ten minutes and I'm gone. Coral Bay can keep the rest." },
            { cam: [DOCK.x + 9, 2.2, DOCK.z - 6], to: [DOCK.x + 7, 2.0, DOCK.z - 5], at: [DOCK.x - 10, 1.6, DOCK.z + 4], secs: 4.5, who: 'Teo', line: "Not yet you're not. Look up the road. Silas's men, coming down Bayshore." },
            { cam: [DOCK.x - 20, 6, DOCK.z - 30], to: [DOCK.x - 22, 5, DOCK.z - 26], at: [140, 1, DOCK.z - 60], secs: 3.5, who: 'Nico', line: "Get on the boat. I'll keep them busy." },
          ]);
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
    ],
  },
  {
    id: 'finale',
    title: 'Saltwater',
    chapter: 3,
    hook: "Silas and all of his men, on Teo's pier.",
    giver: 'dahlia',
    reward: 10000,
    auto: true,
    where: () => DOCK,
    stand: () => ({ x: DOCK.x + 1.2, z: DOCK.z + 1.8 }),
    steps: [
      {
        start(m, s) {
          m.giveAmmo(90);
          m.story.place('dahlia', PIER.x + 4, PIER.z, -Math.PI / 2);
          m.story.place('teo', PIER.x + 7, PIER.z, -Math.PI / 2);
          m.boatMoored(BERTH.x, BERTH.z);
          const spots: { x: number; z: number }[] = [];
          // Silas first (the boss), his crew up Bayshore Drive and along the dock walkway
          spots.push({ x: 146, z: DOCK.z - 34 });
          for (const [x, z] of [[141, -30], [138, -8], [144, -48], [148, -60], [156, -40], [156, -55], [136, -20], [150, -70]]) spots.push({ x, z: z + DOCK.z });
          m.story.spawnGang(spots, true);
          for (const g of m.story.gang) g.alert = true;
          s.n = spots.length;
        },
        update(m) {
          m.clearMarker();
          const n = m.story.gangAlive;
          m.objective(`Stop the <em>Harbor Kings</em> · ${n} left${m.story.bossAlive ? ' · <em>Silas Crane</em> is with them' : ''}`);
          if (n === 0) return 'next';
        },
      },
      {
        start(m) {
          m.say('Silas Crane', '...This was my town.', 3);
          m.heat(0);
          m.objective("Meet Dahlia on <em>Teo's pier</em>.");
        },
        update(m) {
          m.marker(PIER.x, PIER.z, 2.5);
          if (near(m.player.pos, PIER.x, PIER.z, 3) && !m.player.inCar) return 'next';
        },
      },
      {
        start(m) {
          m.hour(7.2);
          const D = { x: PIER.x + 4, z: PIER.z };
          const me = m.me.pos;
          m.me.heading = Math.PI / 2;
          m.play([
            { cam: [PIER.x - 4, 2.6, PIER.z - 7], to: [PIER.x - 2, 2.2, PIER.z - 6], at: [PIER.x + 6, 1.4, PIER.z + 3], secs: 3.5 },
            { cam: [me.x - 1.1, 1.75, me.z - 0.7], to: [me.x - 0.9, 1.72, me.z - 0.6], at: [D.x, 1.55, D.z], secs: 4.5, who: 'Dahlia', line: 'Come with us. Nassau is warm, and nobody there has ever heard of the Seaglass.' },
            { cam: [D.x + 1.1, 1.75, D.z + 0.7], to: [D.x + 0.9, 1.72, D.z + 0.6], at: [me.x, 1.55, me.z], secs: 3.2, who: 'Nico', line: 'Somebody has to park the cars.' },
            { cam: [me.x - 1.1, 1.75, me.z - 0.7], at: [D.x, 1.55, D.z], secs: 5.2, who: 'Dahlia', line: 'Then the Seaglass needs a new night manager. Somebody who knows every car on Seawall Avenue.' },
            { cam: [D.x + 1.1, 1.75, D.z + 0.7], at: [me.x, 1.55, me.z], secs: 3, who: 'Nico', line: "...I'll think about it." },
          ]);
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          // they step aboard and Teo takes her out across the bay at first light
          m.story.remove('dahlia');
          m.story.remove('teo');
          m.boatAway(BERTH.x, BERTH.z);
          m.play([
            { cam: [PIER.x + 2, 2.0, PIER.z - 3], to: [PIER.x + 4, 2.4, PIER.z - 4], at: [BERTH.x + 18, 1.2, BERTH.z], secs: 7, who: 'Teo', line: 'Look after her hotel, valet.' },
            { cam: [PIER.x - 6, 9, PIER.z - 18], to: [PIER.x - 2, 13, PIER.z - 24], at: [BERTH.x + 110, 0, BERTH.z - 30], secs: 8 },
          ]);
        },
        update: (m) => (m.inCut ? undefined : 'next'),
      },
      {
        start(m) {
          m.credits();
          m.objective('Coral Bay is yours. Take any car, find trouble, and replay the story from the pause menu.');
        },
        update: () => 'next',
      },
    ],
  },
];

export class Missions {
  /** how far the story has got (missions done) */
  index = 0;
  active: Mission | null = null;
  /** Free Play: no story */
  off = false;
  /** replaying a finished mission from the pause menu (no story progress, a smaller reward) */
  replaying = false;
  lastFailed: Mission | null = null;
  private step = 0;
  state: S = {};
  failT = 0;

  constructor(private m: MissionAPI) {}

  get next(): Mission | null {
    return this.off ? null : (MISSIONS[this.index] ?? null);
  }

  /** 0..1: how far through this one */
  get progress() {
    return this.active ? this.step / this.active.steps.length : 0;
  }

  get finished() {
    return this.index >= MISSIONS.length;
  }

  begin(ms: Mission | null = this.next, replay = false) {
    if (!ms || this.active) return;
    this.active = ms;
    this.replaying = replay;
    this.step = 0;
    this.state = {};
    this.lastFailed = null;
    ms.steps[0].start?.(this.m, this.state);
  }

  /** the start marker for the next mission (when none is running) */
  startPoint() {
    if (this.active) return null;
    const ms = this.next;
    return ms ? ms.where(this.m) : null;
  }

  private end() {
    const ms = this.active!;
    ms.cleanup?.(this.m, this.state);
    for (const v of (this.state.__cars as Vehicle[] | undefined) ?? []) if (v !== this.m.player.inCar) this.m.removeCar(v);
    this.active = null;
    this.m.timer(null);
    this.m.clearMarker();
    this.m.clearItem();
  }

  fail(reason: string) {
    this.lastFailed = this.active;
    this.end();
    this.m.objective('');
    this.failT = 4;
    return reason;
  }

  update(dt: number): { passed?: Mission; failed?: string; chain?: Mission } | null {
    const ms = this.active;
    if (!ms) return null;
    const r = ms.steps[this.step].update(this.m, this.state, dt);
    if (r === 'next') {
      this.step++;
      if (this.step >= ms.steps.length) {
        const replay = this.replaying;
        this.end();
        if (!replay) this.index = Math.max(this.index, MISSIONS.indexOf(ms) + 1);
        this.m.pay(replay ? Math.round(ms.reward / 4) : ms.reward);
        const nxt = MISSIONS[MISSIONS.indexOf(ms) + 1];
        return { passed: ms, chain: nxt?.auto && !replay ? nxt : undefined };
      }
      ms.steps[this.step].start?.(this.m, this.state);
    } else if (typeof r === 'string') {
      return { failed: this.fail(r) };
    }
    return null;
  }
}
