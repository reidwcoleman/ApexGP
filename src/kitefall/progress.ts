import { rng } from './shared.ts';

/** What carries over between matches: experience, the day's errands, and the kites and trails they earn. All in this browser. */
export const KITES: { name: string; c: [number, number]; at: number }[] = [
  { name: "Sailor's own", c: [0, 0], at: 1 }, { name: 'Chalk and rust', c: [0xd9502e, 0xf4ead2], at: 2 }, { name: 'Deep water', c: [0x14506e, 0x35d0c3], at: 3 }, { name: 'Buttercup', c: [0xf2b63a, 0xfff3dc], at: 5 },
  { name: 'Heather', c: [0x8a4fa8, 0xe6c3ef], at: 7 }, { name: 'Pine and gold', c: [0x1f5a43, 0xf2b63a], at: 9 }, { name: 'Coral', c: [0xff6f61, 0xffd9c2], at: 12 }, { name: 'Midnight', c: [0x1b1f4a, 0x8fb7ff], at: 15 },
  { name: 'Signal flag', c: [0xe02d2d, 0x1d4fd8], at: 18 }, { name: 'Copper green', c: [0x2fa08c, 0xc97a44], at: 22 }, { name: 'Squall', c: [0x4a3a86, 0xc9d8ff], at: 27 }, { name: 'Fabled', c: [0xf5ab38, 0x14202a], at: 33 },
];
export const TRAILS: { name: string; c: [number, number, number][]; at: number }[] = [
  { name: 'None', c: [], at: 1 }, { name: 'Ribbons', c: [[1.6, 0.35, 0.15], [1.6, 1.4, 1.1]], at: 4 }, { name: 'Sea spray', c: [[0.3, 1.6, 1.6], [1.4, 1.7, 1.8]], at: 8 }, { name: 'Embers', c: [[4, 1.4, 0.25], [4, 2.6, 0.6]], at: 13 }, { name: 'Northern light', c: [[0.4, 2.6, 1.4], [1.6, 0.7, 3]], at: 20 }, { name: 'Gold dust', c: [[4, 2.8, 0.7]], at: 30 },
];
export type Deed = 'home' | 'dealt' | 'chest' | 'timber' | 'build' | 'rope' | 'sail' | 'head' | 'lift' | 'top10' | 'dance' | 'win' | 'match' | 'slide' | 'hook' | 'cut' | 'crate' | 'eat' | 'buy' | 'forge' | 'fire' | 'fish' | 'bounce' | 'captain' | 'guard';
const ERRANDS: { k: Deed; n: number; t: string; xp: number }[] = [
  { k: 'home', n: 3, t: 'Send 3 sailors home', xp: 400 }, { k: 'dealt', n: 600, t: 'Deal 600 damage', xp: 350 }, { k: 'chest', n: 5, t: 'Open 5 sea chests', xp: 300 }, { k: 'timber', n: 400, t: 'Gather 400 timber, chalk or copper', xp: 300 },
  { k: 'build', n: 30, t: 'Put up 30 pieces', xp: 300 }, { k: 'rope', n: 3, t: 'Ride 3 ropeways', xp: 250 }, { k: 'sail', n: 600, t: 'Sail a skiff 600 metres', xp: 300 }, { k: 'head', n: 4, t: 'Land 4 headshots', xp: 400 },
  { k: 'top10', n: 2, t: 'Finish in the last ten twice', xp: 450 }, { k: 'dance', n: 3, t: 'Dance, wave or cheer 3 times', xp: 200 }, { k: 'match', n: 3, t: 'Sail 3 times', xp: 300 }, { k: 'slide', n: 10, t: 'Slide 10 times', xp: 250 }, { k: 'cut', n: 8, t: 'Cut 8 windows or doorways in your walls', xp: 300 }, { k: 'crate', n: 1, t: 'Open a supply crate', xp: 350 },
  { k: 'captain', n: 1, t: 'Beat a captain and take the key', xp: 500 }, { k: 'fish', n: 4, t: 'Land 4 catches', xp: 300 }, { k: 'buy', n: 2, t: 'Buy 2 things from a shop', xp: 250 }, { k: 'forge', n: 2, t: 'Improve a weapon twice', xp: 300 }, { k: 'bounce', n: 5, t: 'Bounce 5 times at Whirligig Fair', xp: 250 }, { k: 'eat', n: 6, t: 'Eat 6 things you find growing', xp: 200 },
];
const PAY: Partial<Record<Deed, number>> = { home: 90, dealt: 0.35, chest: 25, timber: 0.15, build: 2, rope: 15, sail: 0.05, head: 25, lift: 60, captain: 120, guard: 30, fish: 15, win: 500, match: 60 };
interface Save { xp: number; wins: number; homes: number; games: number; day: string; did: Record<string, number>; paid: string[]; kite: number; trail: number }
const KEY = 'kitefall.log.v1', today = () => new Date().toLocaleDateString('en-CA');
/** each level asks a little more than the last */
export const levelOf = (xp: number) => { let l = 1, need = 400; while (xp >= need) (xp -= need), l++, (need = 400 + l * 90); return { level: l, into: xp, need }; };

export class Progress {
  s: Save = { xp: 0, wins: 0, homes: 0, games: 0, day: '', did: {}, paid: [], kite: 0, trail: 0 };
  /** this match's takings */
  got = 0;
  onDone: (text: string, xp: number) => void = () => {};
  constructor() {
    try { Object.assign(this.s, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* none yet */ }
    this.roll();
  }
  private roll() {
    if (this.s.day !== today()) (this.s.day = today()), (this.s.did = {}), (this.s.paid = []);
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private window */ }
  }
  errands() {
    this.roll();
    const r = rng([...this.s.day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)), l = [...ERRANDS], out: (typeof ERRANDS)[number][] = [];
    while (out.length < 3) out.push(l.splice(Math.floor(r() * l.length), 1)[0]);
    return out.map((e) => ({ ...e, did: Math.min(e.n, Math.floor(this.s.did[e.k] ?? 0)), done: this.s.paid.includes(e.k) }));
  }
  add(k: Deed, n = 1) {
    const s = this.s, pay = (PAY[k] ?? 0) * n;
    s.did[k] = (s.did[k] ?? 0) + n;
    if (k === 'win') s.wins++;
    if (k === 'home') s.homes++;
    if (k === 'match') s.games++;
    this.earn(pay);
    for (const e of this.errands()) if (!e.done && (s.did[e.k] ?? 0) >= e.n) s.paid.push(e.k), this.earn(e.xp), this.onDone(e.t, e.xp);
  }
  earn(n: number) {
    this.s.xp += n;
    this.got += n;
  }
  get level() {
    return levelOf(Math.floor(this.s.xp));
  }
}
