import type { Mods } from '../entities/mods';

/**
 * What you own and what you have done with a drill: homes, cars, kit for the jobs, and the running totals. Kept in
 * localStorage beside the main save (the cash itself is in that one).
 */

export interface OwnedCar {
  type: string;
  paint: number;
  /** what was done to it in the garage (V) */
  mods?: Mods;
}

const KEY = 'saltwater.life.v1';

export class Wallet {
  homes: string[] = [];
  cars: OwnedCar[] = [];
  /** the drill, the big bag (kept); the man inside (one job each) */
  gear = { drill: false, bag: false, insider: 0 };
  /** rent the homes have made since you last picked it up */
  rent = 0;
  stats = { jobs: 0, taken: 0, best: 0, ghosts: 0, spent: 0 };
  /** the shirt from the wardrobe (-1 = the one he came in) */
  shirt = -1;
  /** the first-time tips already shown */
  tips: string[] = [];

  constructor(fresh: boolean) {
    if (fresh) return;
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (!s) return;
      const list = <T>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter(ok) : []);
      this.homes = list<string>(s.homes, (x) => typeof x === 'string');
      this.cars = list<OwnedCar>(s.cars, (x) => !!x && typeof x.type === 'string' && typeof x.paint === 'number');
      this.tips = list<string>(s.tips, (x) => typeof x === 'string');
      Object.assign(this.gear, s.gear);
      Object.assign(this.stats, s.stats);
      this.rent = +s.rent || 0;
      this.shirt = Number.isInteger(s.shirt) ? s.shirt : -1;
    } catch {
      /* nothing kept */
    }
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ homes: this.homes, cars: this.cars, gear: this.gear, rent: Math.round(this.rent), stats: this.stats, shirt: this.shirt, tips: this.tips }));
    } catch {
      /* private mode */
    }
  }

  /** true the first time it is asked about a tip */
  tip(id: string): boolean {
    if (this.tips.includes(id)) return false;
    this.tips.push(id);
    this.save();
    return true;
  }
}

/** what a car costs new (anything not listed is priced by how quick it is) */
const PRICES: Record<string, number> = {
  compact: 9000, sedan: 18000, taxi: 21000, van: 24000, hatch: 27000, pickup: 31000, wagon: 29000, jeep: 38000, suv: 46000, police: 95000, limo: 120000,
  classic: 72000, coupe: 64000, muscle: 78000, drift: 69000, rally: 98000, gt: 110000, sports: 145000, ta: 240000, tarpon: 320000, stiletto: 410000, vortex: 780000, roadster: 620000,
  minnow: 5500, lowrider: 58000, medic: 80000, hopper: 125000, monster: 165000, fortress: 210000, bulwark: 240000, sovereign: 360000, barracuda: 860000, mako: 950000,
};
export function carPrice(type: string, spec: { vmax: number; accel: number }): number {
  return PRICES[type] ?? Math.round((spec.vmax * spec.vmax * spec.accel * 4.2) / 1000) * 1000;
}

export const cash = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
