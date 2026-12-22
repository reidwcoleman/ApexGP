import { saved } from './hud.ts';
import { WORTH } from './match.ts';

/** What is kept from one match to the next: a level, finishes for the guns, and three small jobs a day. All on this machine. */
export interface Finish { id: string; name: string; at: number; /** what the metal and the plastic are multiplied by */ c: [number, number, number]; css: string }
export const FINISHES: Finish[] = [
  { id: 'plain', name: 'Plain', at: 1, c: [1, 1, 1], css: '#3b3e42' }, { id: 'sand', name: 'Sand', at: 2, c: [2.3, 1.85, 1.25], css: '#a48a5e' }, { id: 'moss', name: 'Moss', at: 3, c: [1.05, 1.5, 0.8], css: '#5d7046' },
  { id: 'slate', name: 'Slate', at: 4, c: [1.1, 1.5, 2.1], css: '#5f7f9d' }, { id: 'brick', name: 'Brick', at: 6, c: [2.7, 0.95, 0.7], css: '#a9492f' }, { id: 'bone', name: 'Bone', at: 8, c: [4, 3.8, 3.3], css: '#ddd4bd' },
  { id: 'teal', name: 'Teal', at: 10, c: [0.7, 2.4, 2.3], css: '#2f9a94' }, { id: 'plum', name: 'Plum', at: 13, c: [2.2, 0.95, 2.3], css: '#8a4490' }, { id: 'amber', name: 'Amber', at: 16, c: [4, 2.2, 0.5], css: '#e09b22' }, { id: 'gold', name: 'Gilt', at: 20, c: [5, 3.7, 1.5], css: '#e7c15c' },
];
type Key = keyof typeof WORTH | 'round' | 'match';
const POOL: { id: string; what: Key; n: number; text: string }[] = [
  { id: 'd8', what: 'down', n: 8, text: 'Put 8 of them on the floor' }, { id: 'r3', what: 'raise', n: 3, text: 'Get 3 friends back up' }, { id: 's1', what: 'set', n: 1, text: 'Set the drill' }, { id: 'h3', what: 'head', n: 3, text: 'Finish 3 with a round to the head' },
  { id: 'g4', what: 'gadget', n: 4, text: 'Break 4 of their gadgets' }, { id: 'st6', what: 'steel', n: 6, text: 'Bolt up 6 sheets of steel' }, { id: 'b8', what: 'board', n: 8, text: 'Board up 8 ways in' }, { id: 'p5', what: 'spot', n: 5, text: 'Spot 5 of them with a rover' },
  { id: 'w4', what: 'round', n: 4, text: 'Win 4 rounds' }, { id: 'f2', what: 'found', n: 2, text: 'Find the safes twice' }, { id: 'a4', what: 'assist', n: 4, text: 'Help with 4 kills' }, { id: 'm1', what: 'match', n: 1, text: 'Win a match' }, { id: 'x2', what: 'wall', n: 2, text: 'Get 2 through a wall' },
];
const need = (level: number) => 350 * (level - 1) * level / 2;

export class Progress {
  xp = Number(saved.get('xp', '0')) || 0;
  finish = saved.get('finish', 'plain');
  jobs: { id: string; n: number }[] = [];
  /** somebody wants to know when something was earned */
  onNews: (title: string, note: string) => void = () => {};

  constructor() {
    const d = new Date(), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    try { const j = JSON.parse(saved.get('jobs', '{}')); if (j.day === day) this.jobs = j.list; } catch { /* a new day's */ }
    if (this.jobs.length !== 3) { let k = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate(); const pool = [...POOL]; this.jobs = Array.from({ length: 3 }, () => { k = (k * 1103 + 12345) % 2147483648; return { id: pool.splice(k % pool.length, 1)[0].id, n: 0 }; }); }
    this.day = day;
  }
  private readonly day: string;
  get level() { let l = 1; while (this.xp >= need(l + 1)) l++; return l; }
  /** how far through this level, 0 to 1 */
  get part() { const l = this.level; return (this.xp - need(l)) / (need(l + 1) - need(l)); }
  get todo() { return this.jobs.map((j) => { const p = POOL.find((q) => q.id === j.id)!; return { text: p.text, n: Math.min(j.n, p.n), of: p.n }; }); }
  get paint() { const f = FINISHES.find((q) => q.id === this.finish); return f && f.at <= this.level ? f : FINISHES[0]; }
  wear(id: string) { const f = FINISHES.find((q) => q.id === id); if (f && f.at <= this.level) { this.finish = id; saved.set('finish', id); } }

  did(what: Key, xp = 0) {
    const was = this.level;
    this.xp += xp;
    for (const j of this.jobs) { const p = POOL.find((q) => q.id === j.id)!; if (p.what !== what || j.n >= p.n) continue; if (++j.n >= p.n) { this.xp += 300; this.onNews('Job done', `${p.text}. 300 points`); } }
    if (this.level > was) { const f = FINISHES.find((q) => q.at > was && q.at <= this.level); this.onNews(`Level ${this.level}`, f ? `New finish for your guns: ${f.name}` : 'Keep going'); }
    saved.set('xp', String(this.xp));
    saved.set('jobs', JSON.stringify({ day: this.day, list: this.jobs }));
  }
}
