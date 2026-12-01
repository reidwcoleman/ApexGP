import * as THREE from 'three';
import type { Vehicle } from '../entities/vehicle';
import type { Lot } from '../world/map';

/**
 * The story: Nico Vega parks cars at the Seaglass on Seawall Avenue. Dahlia Reyes, the night
 * manager, has a side business and a list of favours. Five jobs, each started at a pink
 * marker; each step shows an objective, may set a timer, and passes or fails.
 */

export interface MissionAPI {
  readonly player: { pos: THREE.Vector3; inCar: Vehicle | null; alive: boolean };
  spawnCar(type: string, x: number, z: number, yaw: number, paint?: number): Vehicle;
  removeCar(v: Vehicle): void;
  say(who: string, text: string, secs?: number): void;
  objective(html: string): void;
  marker(x: number, z: number, r?: number, color?: number): void;
  clearMarker(): void;
  timer(secs: number | null): void;
  heat(level: number): void;
  readonly heatLevel: number;
  pay(n: number): void;
  lot(type: string, near: { x: number; z: number }): Lot;
  front(l: Lot, out?: number): { x: number; z: number; yaw: number };
  race(start: { x: number; z: number; yaw: number }, points: { x: number; z: number }[]): { racers: Vehicle[]; place(): number; done(): boolean; cleanup(): void };
  toast(html: string): void;
}

export interface Step {
  start?(m: MissionAPI, s: Record<string, unknown>): void;
  /** 'pass' | 'fail' | message for a fail reason | undefined */
  update(m: MissionAPI, s: Record<string, unknown>, dt: number): 'next' | string | undefined;
}

export interface Mission {
  id: string;
  title: string;
  giver: string;
  /** where the start marker stands */
  where(m: MissionAPI): { x: number; z: number };
  reward: number;
  steps: Step[];
  cleanup?(m: MissionAPI, s: Record<string, unknown>): void;
}

const near = (a: THREE.Vector3, x: number, z: number, r: number) => Math.hypot(a.x - x, a.z - z) < r;

const HOTEL = { x: 560, z: -60 };
const MOONRAY = { x: 560, z: 330 };
const MOTEL = { x: -150, z: 250 };
const MARINA = { x: 168, z: 20 };
const GARAGE = { x: -100, z: -400 };
const PORT = { x: -100, z: -720 };

export const MISSIONS: Mission[] = [
  {
    id: 'valet',
    title: 'Night Shift',
    giver: 'Dahlia',
    reward: 400,
    where: (m) => m.front(m.lot('deco_a', HOTEL), 6),
    steps: [
      {
        start(m, s) {
          m.say('Dahlia', "Nico. The guest in 4B wants his Stingray over at the Moonray. Not a scratch on it.", 6);
          const f = m.front(m.lot('deco_a', HOTEL), 9);
          s.car = m.spawnCar('sports', f.x + Math.cos(f.yaw) * 4, f.z - Math.sin(f.yaw) * 4, f.yaw + Math.PI / 2, 0xff2d55);
          m.objective('Get in the <em>Stingray</em>.');
        },
        update(m, s) {
          const car = s.car as Vehicle;
          m.marker(car.pos.x, car.pos.z, 2.5, 0x7cc6ff);
          if (m.player.inCar === car) return 'next';
          if (car.health < 1) return 'You wrecked the guest\'s car.';
        },
      },
      {
        start(m, s) {
          const f = m.front(m.lot('deco_b', MOONRAY), 7);
          s.dest = f;
          m.objective('Drive it to the <em>Moonray</em>. Easy on the paint.');
          m.say('Dahlia', 'And Nico? He checks the odometer.', 4);
        },
        update(m, s) {
          const car = s.car as Vehicle;
          const d = s.dest as { x: number; z: number };
          m.marker(d.x, d.z, 4);
          if (car.health < 780) return 'The Stingray is damaged. The guest is not happy.';
          if (m.player.inCar !== car) {
            m.objective('Get back in the <em>Stingray</em>.');
            m.marker(car.pos.x, car.pos.z, 2.5, 0x7cc6ff);
            return;
          }
          m.objective('Drive it to the <em>Moonray</em>. Easy on the paint.');
          if (near(car.pos, d.x, d.z, 5) && car.speed < 2) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', "Clean. You're wasted on valet. Come see me when you want real work.", 5);
          m.objective('Leave the car with the doorman.');
        },
        update(m) {
          if (!m.player.inCar) return 'next';
        },
      },
    ],
    cleanup(m, s) {
      if (s.car && !m.player.inCar) m.removeCar(s.car as Vehicle);
    },
  },
  {
    id: 'courier',
    title: 'Paper Bag',
    giver: 'Dahlia',
    reward: 800,
    where: (m) => m.front(m.lot('deco_a', HOTEL), 6),
    steps: [
      {
        start(m) {
          m.say('Dahlia', 'There\'s a bag waiting at the Pelican Motel, over the causeway. Room 12. Take it to Teo at the marina. Three minutes, he leaves on the tide.', 7);
          m.objective('Go to the <em>Pelican Motel</em>.');
          m.timer(240);
        },
        update(m, s, dt) {
          s.t = ((s.t as number) ?? 240) - dt;
          m.timer(s.t as number);
          const f = m.front(m.lot('motel_a', MOTEL), 4);
          m.marker(f.x, f.z, 3);
          if ((s.t as number) <= 0) return 'Teo left without the bag.';
          if (near(m.player.pos, f.x, f.z, 3.5) && !m.player.inCar) return 'next';
        },
      },
      {
        start(m) {
          m.say('Motel clerk', 'Room 12 said you\'d come. Don\'t open it.', 4);
          m.objective('Take the bag to <em>Teo</em> at the marina.');
        },
        update(m, s, dt) {
          s.t = ((s.t as number) ?? 240) - dt;
          m.timer(s.t as number);
          m.marker(MARINA.x, MARINA.z, 4);
          if ((s.t as number) <= 0) return 'Teo left without the bag.';
          if (near(m.player.pos, MARINA.x, MARINA.z, 5)) return 'next';
        },
      },
      {
        start(m) {
          m.timer(null);
          m.say('Teo', 'Dahlia\'s kid. Good. Tell her the boat leaves Thursday.', 5);
          m.objective('');
        },
        update() {
          return 'next';
        },
      },
    ],
  },
  {
    id: 'van',
    title: 'Hot Plates',
    giver: 'Dahlia',
    reward: 1500,
    where: (m) => m.front(m.lot('deco_a', HOTEL), 6),
    steps: [
      {
        start(m, s) {
          m.say('Dahlia', 'A delivery van of ours got photographed. It\'s in the public garage downtown. Get it to the cold storage at the port, and don\'t bring company.', 7);
          const l = m.lot('garage_a', GARAGE);
          const f = m.front(l, 6);
          s.van = m.spawnCar('van', f.x, f.z, f.yaw + Math.PI / 2, 0xf2f2f2);
          m.objective('Find the <em>van</em> at the downtown garage.');
        },
        update(m, s) {
          const van = s.van as Vehicle;
          m.marker(van.pos.x, van.pos.z, 3, 0x7cc6ff);
          if (van.health <= 0) return 'The van is wrecked.';
          if (m.player.inCar === van) return 'next';
        },
      },
      {
        start(m) {
          m.heat(2);
          m.say('Dahlia', 'Of course they were watching it. Lose them first.', 4);
          m.objective('Lose the <em>police</em>.');
        },
        update(m, s) {
          const van = s.van as Vehicle;
          if (van.health <= 0) return 'The van is wrecked.';
          if (m.player.inCar !== van) m.objective('Get back in the <em>van</em>, then lose the police.');
          else m.objective('Lose the <em>police</em>.');
          if (m.heatLevel === 0 && m.player.inCar === van) return 'next';
        },
      },
      {
        start(m) {
          m.objective('Take the van to the <em>cold storage</em> at the port.');
        },
        update(m, s) {
          const van = s.van as Vehicle;
          const f = m.front(m.lot('ware_a', PORT), 8);
          m.marker(f.x, f.z, 5);
          if (van.health <= 0) return 'The van is wrecked.';
          if (m.heatLevel > 0) {
            m.objective('You\'re being followed. Lose the <em>police</em> first.');
            return;
          }
          m.objective('Take the van to the <em>cold storage</em> at the port.');
          if (m.player.inCar === van && near(van.pos, f.x, f.z, 6) && van.speed < 2) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', 'They\'ll strip it by morning. You\'re good at this, Nico. That worries me a little.', 6);
        },
        update() {
          return 'next';
        },
      },
    ],
  },
  {
    id: 'race',
    title: 'Causeway Run',
    giver: 'Dahlia',
    reward: 2000,
    where: (m) => m.front(m.lot('deco_a', HOTEL), 6),
    steps: [
      {
        start(m, s) {
          m.say('Dahlia', 'There\'s a man called Bram who thinks he owns the Sunrise Causeway after midnight. I bet him you\'re faster. Don\'t make me poor.', 7);
          const start = { x: 470, z: -330, yaw: -Math.PI / 2 };
          s.car = m.spawnCar('coupe', start.x + 6, start.z + 2, start.yaw, 0xffd23f);
          s.start = start;
          m.objective('Get in the <em>Riptide</em> at the starting line.');
        },
        update(m, s) {
          const car = s.car as Vehicle;
          m.marker(car.pos.x, car.pos.z, 2.5, 0x7cc6ff);
          if (m.player.inCar === car) return 'next';
        },
      },
      {
        start(m, s) {
          const pts = [
            { x: 300, z: -336 }, { x: 140, z: -336 }, { x: 140, z: -112 }, { x: 40, z: -112 }, { x: 40, z: 112 }, { x: 140, z: 112 }, { x: 140, z: 336 }, { x: 410, z: 336 }, { x: 500, z: 336 }, { x: 500, z: 0 },
          ];
          s.pts = pts;
          s.k = 0;
          const car = s.car as Vehicle;
          s.race = m.race({ x: car.pos.x, z: car.pos.z, yaw: car.yaw }, pts);
          m.objective('Win the race. Follow the <em>checkpoints</em>.');
          m.toast('3 · 2 · 1 · GO');
        },
        update(m, s) {
          const pts = s.pts as { x: number; z: number }[];
          const race = s.race as ReturnType<MissionAPI['race']>;
          const car = s.car as Vehicle;
          if (m.player.inCar !== car) return 'You left the race.';
          const k = s.k as number;
          const p = pts[k];
          m.marker(p.x, p.z, 8, 0x7cc6ff);
          if (near(car.pos, p.x, p.z, 10)) {
            s.k = k + 1;
            if ((s.k as number) >= pts.length) {
              const place = race.place();
              race.cleanup();
              if (place > 1) return `You came ${['', '1st', '2nd', '3rd', '4th'][place]}. Bram laughs at you.`;
              return 'next';
            }
          }
          m.objective(`Win the race. Checkpoint <em>${(s.k as number) + 1}/${pts.length}</em> · position <em>${race.place()}</em>`);
        },
      },
      {
        start(m) {
          m.say('Dahlia', 'Bram paid. In cash, which is the only way he knows. Keep the car, it suits you.', 6);
        },
        update() {
          return 'next';
        },
      },
    ],
    cleanup(m, s) {
      (s.race as ReturnType<MissionAPI['race']> | undefined)?.cleanup();
    },
  },
  {
    id: 'finale',
    title: 'Low Tide',
    giver: 'Teo',
    reward: 5000,
    where: () => MARINA,
    steps: [
      {
        start(m) {
          m.say('Teo', 'The boat isn\'t leaving Thursday. Someone told the police about Dahlia\'s garage. She\'s at the Seaglass, and they\'re on their way. Get her out.', 8);
          m.objective('Get a car and go to the <em>Seaglass</em>.');
        },
        update(m) {
          const f = m.front(m.lot('deco_a', HOTEL), 6);
          m.marker(f.x, f.z, 4);
          if (m.player.inCar && near(m.player.pos, f.x, f.z, 7)) return 'next';
        },
      },
      {
        start(m) {
          m.heat(3);
          m.say('Dahlia', 'Nico! Drive. Anywhere that isn\'t here.', 4);
          m.objective('Lose the <em>police</em>.');
        },
        update(m) {
          if (!m.player.inCar) m.objective('Get back in a car. Lose the <em>police</em>.');
          else m.objective('Lose the <em>police</em>.');
          if (m.heatLevel === 0) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', 'Teo\'s boat. The marina. Go.', 4);
          m.objective('Take Dahlia to the <em>marina</em>.');
        },
        update(m) {
          m.marker(MARINA.x, MARINA.z, 6);
          if (m.heatLevel > 0) m.objective('Lose the <em>police</em> before the marina.');
          else m.objective('Take Dahlia to the <em>marina</em>.');
          if (m.heatLevel === 0 && near(m.player.pos, MARINA.x, MARINA.z, 9)) return 'next';
        },
      },
      {
        start(m) {
          m.say('Dahlia', 'The Seaglass will need a new night manager. Somebody who knows every car on Seawall Avenue. Think about it.', 8);
          m.objective('Coral Bay is yours. Explore, take any car, find trouble.');
        },
        update() {
          return 'next';
        },
      },
    ],
  },
];

export class Missions {
  index = 0;
  active: Mission | null = null;
  private step = 0;
  state: Record<string, unknown> = {};
  failT = 0;

  constructor(private m: MissionAPI) {}

  get next(): Mission | null {
    return MISSIONS[this.index] ?? null;
  }

  begin() {
    const ms = this.next;
    if (!ms || this.active) return;
    this.active = ms;
    this.step = 0;
    this.state = {};
    ms.steps[0].start?.(this.m, this.state);
  }

  /** the start marker for the next job (when no job is running) */
  startPoint() {
    if (this.active) return null;
    const ms = this.next;
    return ms ? ms.where(this.m) : null;
  }

  fail(reason: string) {
    const ms = this.active!;
    ms.cleanup?.(this.m, this.state);
    this.active = null;
    this.m.timer(null);
    this.m.clearMarker();
    this.m.objective('');
    this.failT = 4;
    return reason;
  }

  update(dt: number): { passed?: Mission; failed?: string } | null {
    const ms = this.active;
    if (!ms) return null;
    const r = ms.steps[this.step].update(this.m, this.state, dt);
    if (r === 'next') {
      this.step++;
      if (this.step >= ms.steps.length) {
        ms.cleanup?.(this.m, this.state);
        this.active = null;
        this.index++;
        this.m.clearMarker();
        this.m.timer(null);
        this.m.pay(ms.reward);
        return { passed: ms };
      }
      ms.steps[this.step].start?.(this.m, this.state);
    } else if (typeof r === 'string') {
      return { failed: this.fail(r) };
    }
    return null;
  }
}
