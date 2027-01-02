import { PIECES, PLAIN, TAKES, type Fit, type GunId, type Piece } from './kit.ts';
/** What is kept between games: how far, how fast, how well. */
export const saved = { get(k: string, d: string) { try { return localStorage.getItem('lastbird.' + k) ?? d; } catch { return d; } }, set(k: string, v: string) { try { localStorage.setItem('lastbird.' + k, v); } catch { /* no storage: it is forgotten */ } } };
export interface Finish { id: string; name: string; c: [number, number, number]; how: string; won: (p: Progress) => boolean }
export const FINISHES: Finish[] = [
  { id: 'issue', name: 'As issued', c: [1, 1, 1], how: '', won: () => true }, { id: 'dune', name: 'Dune', c: [2.3, 1.75, 1.15], how: 'Get away once', won: (p) => p.won.some((n) => n > 0) }, { id: 'gull', name: 'Gull', c: [3.2, 3.3, 3.4], how: 'Find all five papers in one escape', won: (p) => p.papers >= 5 },
  { id: 'oxide', name: 'Red oxide', c: [2.6, 0.62, 0.42], how: 'Get away as Bosun', won: (p) => p.won[2] > 0 || p.won[3] > 0 }, { id: 'brass', name: 'Brass', c: [3.6, 2.3, 0.7], how: 'Get away as Captain', won: (p) => p.won[3] > 0 },
];
export class Progress {
  /** the furthest part reached; best time at each difficulty (0: never); most papers in one go */ far = 0; won = [0, 0, 0, 0]; papers = 0; finish = 'issue'; /** how many each gun has put down, and what is on it */ used: Partial<Record<GunId, number>> = {}; fits: Partial<Record<GunId, Fit>> = {}; /** furthest wave at each difficulty, and the best score */ wave = [0, 0, 0, 0]; top = 0;
  constructor() { try { const d = JSON.parse(saved.get('progress', '{}')); this.far = d.far ?? 0; this.won = d.won ?? [0, 0, 0, 0]; this.papers = d.papers ?? 0; this.finish = d.finish ?? 'issue'; this.used = d.used ?? {}; this.fits = d.fits ?? {}; this.wave = d.wave ?? [0, 0, 0, 0]; this.top = d.top ?? 0; } catch { /* start afresh */ } }
  save() { saved.set('progress', JSON.stringify({ far: this.far, won: this.won, papers: this.papers, finish: this.finish, used: this.used, fits: this.fits, wave: this.wave, top: this.top })); }
  has(g: GunId, q: Piece) { return TAKES[g].includes(q.id) && (this.used[g] ?? 0) >= q.need; }
  /** one more with this gun. Gives what that has earned, if anything */
  count(g: GunId): Piece | null { const n = (this.used[g] = (this.used[g] ?? 0) + 1); return PIECES.find((q) => TAKES[g].includes(q.id) && q.need === n) ?? null; }
  fit(g: GunId): Fit { return (this.fits[g] ??= { ...PLAIN }); }
  /** put a piece on, or take it off */
  put(g: GunId, q: Piece) { const f = this.fit(g); if (q.slot === 'muzzle') f.muzzle = f.muzzle === q.id ? '' : (q.id as Fit['muzzle']); else if (q.slot === 'grip') f.grip = f.grip === q.id ? '' : (q.id as Fit['grip']); else if (q.slot === 'laser') f.laser = !f.laser; else f.big = !f.big; this.save(); }
  get coat() { return (FINISHES.find((f) => f.id === this.finish && f.won(this)) ?? FINISHES[0]).c; }
}
