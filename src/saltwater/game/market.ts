import type { Game } from './game';

/**
 * The Coral Bay exchange (the phone's "Market" app). Eight companies whose prices wander by themselves and move with
 * what you do: rob a bank and Coral Federal falls while Bayguard Security climbs, blow up cars and Sunline Motors
 * sells more of them, finish a job for the Seaglass and its stock jumps. Buy before you cause it, sell after.
 */

export interface StockSpec {
  id: string;
  name: string;
  what: string;
  base: number;
  /** how much it wanders (per square-root second) */
  vol: number;
  /** what moves it, in a line */
  moves: string;
}

export const STOCKS: StockSpec[] = [
  { id: 'CFED', name: 'Coral Federal', what: 'Bank', base: 84, vol: 0.0022, moves: 'Falls when its banks are robbed.' },
  { id: 'BAYG', name: 'Bayguard Security', what: 'Guards and alarms', base: 41, vol: 0.003, moves: 'Rises with every robbery and every big chase.' },
  { id: 'SUNM', name: 'Sunline Motors', what: 'Car dealers', base: 27, vol: 0.0032, moves: 'Rises when cars get wrecked: someone has to buy new ones.' },
  { id: 'PALM', name: 'Palmetto Resorts', what: 'Hotels on Ocean Drive', base: 63, vol: 0.0026, moves: 'Falls when there’s trouble on the beach front; likes good weather.' },
  { id: 'TIDE', name: 'Tidewater Shipping', what: 'The port', base: 18, vol: 0.0034, moves: 'Storms, strikes and what goes missing at the docks.' },
  { id: 'GULF', name: 'Gulfstream Air', what: 'Airline', base: 52, vol: 0.003, moves: 'Falls when planes come down over the bay.' },
  { id: 'MANG', name: 'Mango Mobile', what: 'Phones', base: 112, vol: 0.0055, moves: 'Wild. Launches, leaks and lawsuits.' },
  { id: 'SEAG', name: 'Seaglass Holdings', what: 'Hotels and nightclubs', base: 9, vol: 0.004, moves: 'Rises when the Seaglass’s jobs get done.' },
];

const NEWS: [string, number, string][] = [
  ['MANG', 0.14, 'Mango Mobile’s new phone sells out in an hour'],
  ['MANG', -0.16, 'Mango Mobile recalls a battery that gets “warm”'],
  ['PALM', 0.08, 'Cruise season brings record bookings to Ocean Drive'],
  ['PALM', -0.1, 'Hurricane watch for the bay: tourists cancel'],
  ['TIDE', -0.12, 'Dock workers walk out at the port'],
  ['TIDE', 0.1, 'Tidewater wins the canal freight contract'],
  ['GULF', 0.07, 'Gulfstream Air adds flights to the islands'],
  ['GULF', -0.08, 'Fuel prices up: airlines slide'],
  ['SUNM', 0.06, 'Sunline Motors: a good month on the lot'],
  ['CFED', 0.05, 'Coral Federal’s profits beat the forecast'],
  ['BAYG', -0.07, 'Bayguard loses the airport contract'],
  ['SEAG', -0.09, 'Reporters ask who really owns the Seaglass'],
];

export interface Quote {
  p: number;
  /** a point every 15 s, the last 80 */
  h: number[];
  /** a jump still being taken in, as a fraction of the price */
  push: number;
}

const rnd = () => {
  // (a normal one)
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

export class Market {
  q: Record<string, Quote> = {};
  /** the latest headlines, newest first */
  news: { t: string; id: string; up: boolean }[] = [];
  private histT = 15;
  private newsT = 180 + Math.random() * 120;
  private heat = 0;
  private booms = 0;

  constructor(private g: Game) {
    this.load();
  }

  load() {
    const saved = this.g.wallet.market;
    this.q = {};
    for (const s of STOCKS) {
      const v = saved[s.id];
      if (v && v.p > 0 && Array.isArray(v.h)) this.q[s.id] = { p: v.p, h: v.h.slice(-80), push: 0 };
      else {
        // a made-up past, so the chart isn't flat on day one
        const h: number[] = [];
        let p = s.base * (0.8 + Math.random() * 0.4);
        for (let i = 0; i < 80; i++) {
          p *= Math.exp(s.vol * Math.sqrt(15) * rnd() + 0.01 * Math.log(s.base / p));
          h.push(+p.toFixed(2));
        }
        this.q[s.id] = { p, h, push: 0 };
      }
    }
  }
  save() {
    const w = this.g.wallet;
    w.market = Object.fromEntries(Object.entries(this.q).map(([k, v]) => [k, { p: +v.p.toFixed(3), h: v.h }]));
  }

  price(id: string) {
    return this.q[id].p;
  }
  /** a jump (fraction of the price), taken in over half a minute; with a headline if there is one */
  shock(id: string, f: number, t?: string) {
    const q = this.q[id];
    if (!q) return;
    q.push += f;
    if (t) this.say(t, id, f > 0);
  }
  private say(t: string, id: string, up: boolean) {
    this.news.unshift({ t, id, up });
    this.news.length = Math.min(this.news.length, 6);
  }

  // ------------------------------------------------------------------- what happens in the world
  robbed(bank: string) {
    this.shock('CFED', -0.11, `${bank} robbed: Coral Federal falls`);
    this.shock('BAYG', 0.07, 'Banks call Bayguard after another robbery');
  }
  wreck(x: number) {
    // (a handful at a time count; a hundred in a row doesn't make it a bubble)
    if (this.booms > 12) return;
    this.booms++;
    this.shock('SUNM', 0.007);
    if (x > 440) this.shock('PALM', -0.006);
  }
  storyDone(name: string) {
    this.shock('SEAG', 0.08, `Seaglass Holdings up after “${name}”`);
  }
  planeDown() {
    this.shock('GULF', -0.035, 'Another plane down over the bay: Gulfstream slips');
  }

  update(dt: number) {
    const g = this.g;
    // a big chase is good for the guards
    const lv = g.police.level;
    if (lv >= 3 && this.heat < 3) this.shock('BAYG', 0.04, 'Police chase across Coral Bay: Bayguard up');
    this.heat = lv;
    this.booms = Math.max(0, this.booms - dt / 20);
    for (const s of STOCKS) {
      const q = this.q[s.id];
      const take = q.push * Math.min(1, dt / 6);
      q.push -= take;
      q.p *= Math.exp(s.vol * Math.sqrt(dt) * rnd() + (dt / 1200) * Math.log(s.base / q.p) + take);
      q.p = Math.max(0.5, q.p);
    }
    if ((this.histT -= dt) <= 0) {
      this.histT = 15;
      for (const s of STOCKS) {
        const h = this.q[s.id].h;
        h.push(+this.q[s.id].p.toFixed(2));
        if (h.length > 80) h.shift();
      }
      this.save();
    }
    if ((this.newsT -= dt) <= 0) {
      this.newsT = 200 + Math.random() * 160;
      const [id, f, t] = NEWS[Math.floor(Math.random() * NEWS.length)];
      this.shock(id, f * (0.6 + Math.random() * 0.6), t);
    }
  }

  /** how a stock has done over its chart */
  change(id: string) {
    const q = this.q[id];
    return q.p / q.h[0] - 1;
  }
}
