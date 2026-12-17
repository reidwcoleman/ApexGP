import type { Mods } from '../entities/mods';
import type { Owned } from './fronts';
import { readSave, writeSave } from './mode';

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


export class Wallet {
  homes: string[] = [];
  cars: OwnedCar[] = [];
  /** the drill, the big bag (kept); the man inside (one job each) */
  gear = { drill: false, bag: false, insider: 0 };
  /** rent the homes have made since you last picked it up */
  rent = 0;
  stats = { jobs: 0, taken: 0, best: 0, ghosts: 0, spent: 0, casino: 0 };
  /** the businesses you own (fronts.ts) */
  fronts: Record<string, Owned> = {};
  /** shares: how many, and what they cost you all told */
  shares: Record<string, { n: number; cost: number }> = {};
  /** the exchange as it was left (market.ts) */
  market: Record<string, { p: number; h: number[] }> = {};
  /** the gang turfs you hold (gangs.ts) */
  turf: string[] = [];
  /** the shirt from the wardrobe (-1 = the one he came in) */
  shirt = -1;
  /** the first-time tips already shown */
  tips: string[] = [];

  constructor(fresh: boolean) {
    this.load(fresh);
  }
  /** this mode's, as it was left */
  load(fresh = false) {
    const s = fresh ? null : readSave<Record<string, unknown>>('life');
    const list = <T>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter(ok) : []);
    this.homes = list<string>(s?.homes, (x) => typeof x === 'string');
    this.cars = list<OwnedCar>(s?.cars, (x) => !!x && typeof x.type === 'string' && typeof x.paint === 'number');
    this.tips = list<string>(s?.tips, (x) => typeof x === 'string');
    Object.assign(this.gear, { drill: false, bag: false, insider: 0 }, s?.gear);
    Object.assign(this.stats, { jobs: 0, taken: 0, best: 0, ghosts: 0, spent: 0, casino: 0 }, s?.stats);
    const obj = <T>(v: unknown): Record<string, T> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, T>) : {});
    this.fronts = obj<Owned>(s?.fronts);
    for (const o of Object.values(this.fronts)) (o.ups = Array.isArray(o.ups) ? o.ups : []), (o.till = +o.till || 0), (o.made = +o.made || 0);
    this.shares = obj<{ n: number; cost: number }>(s?.shares);
    this.market = obj<{ p: number; h: number[] }>(s?.market);
    this.turf = Array.isArray(s?.turf) ? (s!.turf as unknown[]).filter((x): x is string => typeof x === 'string') : [];
    this.rent = +(s?.rent ?? 0) || 0;
    this.shirt = Number.isInteger(s?.shirt) ? (s!.shirt as number) : -1;
  }

  save() {
    writeSave('life', { homes: this.homes, cars: this.cars, gear: this.gear, rent: Math.round(this.rent), stats: this.stats, shirt: this.shirt, tips: this.tips, fronts: this.fronts, shares: this.shares, market: this.market, turf: this.turf });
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
  cart: 3500, wedge: 4200, minnow: 5500, retro: 6500, negotiator: 7000, fleet: 7500, town: 8200, wagon: 8800, compact: 12000, panel: 13000, hatch: 16000, sigil: 19000, sedan: 21000, sialia: 22000, taxi: 21000, van: 24000, lasley: 26000, minivan: 27000, suv: 31000, pickup: 33000, jeep: 34000, post: 28000, creme: 36000, utility: 38000, ranger: 39000, offroad: 42000,
  boxtruck: 44000, flatbed: 46000, tow: 52000, garbage: 58000, bus: 70000, schoolbus: 48000, coupe: 48000, sovereign: 62000, rally: 68000, drift: 64000, fortress: 84000, gt: 72000, muscle: 78000, classic: 82000, medic: 80000, police: 95000, sports: 98000, hotrod: 105000, lowrider: 110000, limo: 120000, hopper: 125000, firetruck: 160000, monster: 165000, ta: 180000,
  roadster: 210000, bulwark: 240000, tarpon: 290000, stiletto: 410000, vortex: 780000, barracuda: 860000, mako: 950000,
};
export function carPrice(type: string, spec: { vmax: number; accel: number }): number {
  return PRICES[type] ?? Math.round((spec.vmax * spec.vmax * spec.accel * 4.2) / 1000) * 1000;
}

export const cash = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
