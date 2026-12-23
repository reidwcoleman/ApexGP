import type { FoeId, GunId } from './kit.ts';

/** What is left behind by a run: things to have a go at, and what doing them opens. Kept in the browser. */
export interface Tally { kills: number; heads: number; kicks: number; falls: number; shocks: number; hooks: number; back: number; rockets: number; blade: number; wave: number; ship: boolean; won: boolean; score: number; restarts: number; best: number; glass: number; hard: number; foes: Partial<Record<FoeId, number>> }
export const tally = (): Tally => ({ kills: 0, heads: 0, kicks: 0, falls: 0, shocks: 0, hooks: 0, back: 0, rockets: 0, blade: 0, wave: 0, ship: false, won: false, score: 0, restarts: 0, best: 0, glass: 0, hard: 1, foes: {} });
export type Gift = { gun: GunId } | { paint: string } | { start: 'nades' | 'dash' | 'rage' | 'perk' };
export interface Contract { id: string; name: string; line: string; of: number; got: (t: Tally) => number; gift: Gift; says: string }
/** each is done within one run. In the order they are offered: three at a time */
export const CONTRACTS: Contract[] = [
  { id: 'falls', name: 'Gravity', line: 'Put 5 people off the roof', of: 5, got: (t) => t.falls, gift: { gun: 'smg' }, says: 'Start with the Wasp 9' },
  { id: 'shocks', name: 'Clear!', line: 'Shock 8 glowing enemies', of: 8, got: (t) => t.shocks, gift: { start: 'nades' }, says: 'Start with 2 more grenades' },
  { id: 'hooks', name: 'Get over here', line: 'Reel in 6 people with the hook', of: 6, got: (t) => t.hooks, gift: { paint: 'gold' }, says: 'Gold gun finish' },
  { id: 'heads', name: 'Good eye', line: 'Get 25 headshots', of: 25, got: (t) => t.heads, gift: { gun: 'dmr' }, says: 'Start with the Lantern 7' },
  { id: 'glass', name: 'Bad for business', line: 'Break 60 panes of glass', of: 60, got: (t) => t.glass, gift: { start: 'dash' }, says: 'Start with a third dash' },
  { id: 'ship', name: 'Air traffic', line: 'Bring down the gunship', of: 1, got: (t) => +t.ship, gift: { gun: 'rocket' }, says: 'Start with the Party Popper' },
  { id: 'back', name: 'Return to sender', line: 'Send 10 rounds back with the blade', of: 10, got: (t) => t.back, gift: { gun: 'katana' }, says: 'Start with the Last Word' },
  { id: 'immortal', name: 'Immortal', line: 'Get your pulse to Immortal', of: 5, got: (t) => t.best, gift: { paint: 'blood' }, says: 'Crimson gun finish' },
  { id: 'saved', name: 'Not today', line: 'Restart your heart 4 times', of: 4, got: (t) => t.restarts, gift: { start: 'rage' }, says: 'Start with a full bullet-time bar' },
  { id: 'kills', name: 'Last call', line: 'Get 150 kills', of: 150, got: (t) => t.kills, gift: { gun: 'shotgun' }, says: 'Start with the Harrow 12' },
  { id: 'won', name: 'The antidote', line: 'Beat the Broker', of: 1, got: (t) => +t.won, gift: { start: 'perk' }, says: 'Start with an upgrade' },
  { id: 'hard', name: 'Heart of stone', line: 'Beat the Broker on Hard', of: 1, got: (t) => +(t.won && t.hard >= 2), gift: { paint: 'neon' }, says: 'Neon gun finish' },
];
export const PAINTS: Record<string, { name: string; c: [number, number, number] | null }> = { plain: { name: 'Plain', c: null }, gold: { name: 'Gold', c: [3.4, 2.1, 0.55] }, blood: { name: 'Crimson', c: [3.6, 0.22, 0.26] }, neon: { name: 'Neon', c: [0.3, 3.4, 3.9] } };
const KEY = 'flatline.contracts';
export class Progress {
  done = new Set<string>(); gun: GunId = 'pistol'; paint = 'plain';
  constructor() { try { const q = JSON.parse(localStorage.getItem(KEY) ?? '{}'); this.done = new Set((q.done ?? []).filter((d: string) => CONTRACTS.some((c) => c.id === d))); this.gun = q.gun ?? 'pistol'; this.paint = q.paint ?? 'plain'; } catch { /* a private window: this visit only */ } if (!this.guns().includes(this.gun)) this.gun = 'pistol'; if (!this.paints().includes(this.paint)) this.paint = 'plain'; }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ done: [...this.done], gun: this.gun, paint: this.paint })); } catch { /* the same */ } }
  /** the three being worked on */
  now() { return CONTRACTS.filter((c) => !this.done.has(c.id)).slice(0, 3); }
  private gifts() { return CONTRACTS.filter((c) => this.done.has(c.id)).map((c) => c.gift); }
  guns(): GunId[] { return ['pistol', ...this.gifts().flatMap((g) => ('gun' in g ? [g.gun] : []))]; }
  paints(): string[] { return ['plain', ...this.gifts().flatMap((g) => ('paint' in g ? [g.paint] : []))]; }
  has(s: 'nades' | 'dash' | 'rage' | 'perk') { return this.gifts().some((g) => 'start' in g && g.start === s); }
  /** what a run has just finished (whichever contract it is, on offer or not) */
  check(t: Tally): Contract[] { const l = CONTRACTS.filter((c) => !this.done.has(c.id) && c.got(t) >= c.of); for (const c of l) this.done.add(c.id); if (l.length) this.save(); return l; }
}
