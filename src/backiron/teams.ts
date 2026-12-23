import { Rng, clamp } from '../hardcount/m.ts';
import type { Build } from '../hardcount/body.ts';
/** The Meridian League: eight made-up clubs and the made-up people who play for them. Every rating is 0 to 1. */
export type Pos = 'PG' | 'SG' | 'SF' | 'PF' | 'C';
export const POS: Pos[] = ['PG', 'SG', 'SF', 'PF', 'C'];
export interface Skill { three: number; mid: number; fin: number; hops: number; hnd: number; pas: number; def: number; stl: number; blk: number; reb: number; ft: number }
export interface Player { name: string; num: number; pos: Pos; b: Build; s: Skill; ovr: number; hair: number; beard: boolean; band: boolean; sleeve: boolean; shoe: number; tag: string }
export interface Club { id: string; city: string; name: string; abbr: string; c1: string; c2: string; c3: string; away: string; wood: string; paint: string; style: { three: number; pace: number; def: number; size: number }; stars: [string, Pos, string][] }
export const CLUBS: Club[] = [
  { id: 'hal', city: 'Halden', name: 'Foundry', abbr: 'HAL', c1: '#8f2a1c', c2: '#e8b64c', c3: '#f6efe2', away: '#f3efe6', wood: '#c99a62', paint: '#8f2a1c', style: { three: 0, pace: 0, def: 0.05, size: 0.04 }, stars: [['Dario Quill', 'PG', 'Shot creator'], ['Osei Brandt', 'C', 'Rim guard']] },
  { id: 'cor', city: 'Coral Point', name: 'Undertow', abbr: 'COR', c1: '#0e6f7c', c2: '#ff8a5c', c3: '#ffffff', away: '#eef6f5', wood: '#d6ab74', paint: '#0e6f7c', style: { three: 0.06, pace: 0.08, def: -0.02, size: -0.02 }, stars: [['Teo Marchetti', 'SG', 'Deep range'], ['Kael Winslow', 'SF', 'Above the rim']] },
  { id: 'nor', city: 'Norrland', name: 'Aurora', abbr: 'NOR', c1: '#23306b', c2: '#62e0b4', c3: '#e9f2ff', away: '#eef1fa', wood: '#c7a06d', paint: '#23306b', style: { three: 0.03, pace: -0.02, def: 0.02, size: 0.02 }, stars: [['Anders Vik', 'PF', 'Stretch big'], ['Milo Renard', 'PG', 'Floor general']] },
  { id: 'red', city: 'Red Mesa', name: 'Coyotillos', abbr: 'RED', c1: '#c4502a', c2: '#2b1a14', c3: '#ffe9cf', away: '#fbeedd', wood: '#cf9f66', paint: '#2b1a14', style: { three: -0.03, pace: 0.07, def: 0.02, size: -0.02 }, stars: [['Jonah Reyes-Pike', 'SG', 'Slasher'], ['Bram Okafor', 'PF', 'Glass eater']] },
  { id: 'gla', city: 'Glasshouse', name: 'Herons', abbr: 'GLA', c1: '#1f5d3f', c2: '#d9e37a', c3: '#ffffff', away: '#f1f5ea', wood: '#d3aa78', paint: '#1f5d3f', style: { three: 0.05, pace: -0.05, def: 0.04, size: 0 }, stars: [['Silas Thorne', 'SF', 'Two-way wing'], ['Rafe Lindqvist', 'SG', 'Catch and shoot']] },
  { id: 'kes', city: 'Kestrel Bay', name: 'Lamplighters', abbr: 'KES', c1: '#2a2438', c2: '#f5c33b', c3: '#fff7df', away: '#f6f1e3', wood: '#c08f5b', paint: '#2a2438', style: { three: 0.02, pace: 0.02, def: 0, size: 0 }, stars: [['Cassius Vale', 'PG', 'Ankle taker'], ['Emeka Stroud', 'C', 'Post anchor']] },
  { id: 'iro', city: 'Ironwood', name: 'Timbermen', abbr: 'IRO', c1: '#4a3b2a', c2: '#9fd0e6', c3: '#f4ead8', away: '#f3ecdf', wood: '#c89458', paint: '#4a3b2a', style: { three: -0.05, pace: -0.06, def: 0.05, size: 0.08 }, stars: [['Magnus Hale', 'C', 'Immovable'], ['Corbin Asher', 'SF', 'Point forward']] },
  { id: 'sol', city: 'Solano Heights', name: 'Sundogs', abbr: 'SOL', c1: '#6b2a86', c2: '#ffb23e', c3: '#ffffff', away: '#f5eefa', wood: '#d8b07c', paint: '#6b2a86', style: { three: 0.02, pace: 0.1, def: -0.04, size: -0.03 }, stars: [['Zeke Farrow', 'SF', 'Highlight reel'], ['Lucan Dray', 'PG', 'Speedster']] },
];
const FIRST = 'Andre Theo Marcus Ilan Dev Niko Tobias Kwame Luca Jalen Rowan Mateus Desmond Ezra Felix Cole Amari Viktor Hugo Isaac Malik Soren Tariq Wes Owen Pavel Dante Reuben Kofi Levi'.split(' ');
const LAST = 'Abara Castell Dunmore Ekholm Fairley Gatewood Hollis Ibarra Jessup Kovac Larkin Mbeki Novak Oduya Prewitt Quarles Rostov Sandoval Tillery Underhill Voss Whitlock Yarrow Zeller Bexley Crane Dufort Ellery Forsythe Granger'.split(' ');
/** [height, spread, mass, top speed, push off the mark] by position */
const BODY: Record<Pos, number[]> = { PG: [1.88, 0.035, 86, 7.9, 6.9], SG: [1.96, 0.03, 93, 7.7, 6.6], SF: [2.02, 0.03, 100, 7.5, 6.3], PF: [2.07, 0.03, 109, 7.1, 5.8], C: [2.12, 0.035, 118, 6.7, 5.3] };
const BASE: Record<Pos, Skill> = {
  PG: { three: 0.66, mid: 0.66, fin: 0.62, hops: 0.55, hnd: 0.84, pas: 0.84, def: 0.62, stl: 0.68, blk: 0.2, reb: 0.3, ft: 0.8 }, SG: { three: 0.72, mid: 0.7, fin: 0.63, hops: 0.62, hnd: 0.72, pas: 0.64, def: 0.64, stl: 0.62, blk: 0.28, reb: 0.36, ft: 0.8 },
  SF: { three: 0.64, mid: 0.66, fin: 0.69, hops: 0.7, hnd: 0.62, pas: 0.6, def: 0.68, stl: 0.56, blk: 0.42, reb: 0.52, ft: 0.76 }, PF: { three: 0.54, mid: 0.6, fin: 0.72, hops: 0.66, hnd: 0.48, pas: 0.52, def: 0.68, stl: 0.42, blk: 0.62, reb: 0.74, ft: 0.7 }, C: { three: 0.32, mid: 0.52, fin: 0.77, hops: 0.6, hnd: 0.34, pas: 0.46, def: 0.7, stl: 0.32, blk: 0.8, reb: 0.86, ft: 0.62 },
};
/** what makes each star himself */
const TAGS: Record<string, Partial<Skill> & { spd?: number }> = { 'Shot creator': { mid: 0.2, three: 0.14, hnd: 0.08 }, 'Rim guard': { blk: 0.16, def: 0.14, reb: 0.08 }, 'Deep range': { three: 0.24, ft: 0.12 }, 'Above the rim': { hops: 0.28, fin: 0.2 }, 'Stretch big': { three: 0.26, mid: 0.18 }, 'Floor general': { pas: 0.15, hnd: 0.1, mid: 0.08 }, Slasher: { fin: 0.24, hops: 0.2, hnd: 0.1 }, 'Glass eater': { reb: 0.2, fin: 0.1 }, 'Two-way wing': { def: 0.2, stl: 0.16, three: 0.12 }, 'Catch and shoot': { three: 0.22, mid: 0.14 }, 'Ankle taker': { hnd: 0.15, fin: 0.14, mid: 0.14 }, 'Post anchor': { fin: 0.18, reb: 0.1, mid: 0.12 }, Immovable: { def: 0.18, reb: 0.12, fin: 0.12 }, 'Point forward': { pas: 0.28, hnd: 0.2, fin: 0.1 }, 'Highlight reel': { hops: 0.3, fin: 0.18, three: 0.06 }, Speedster: { hnd: 0.1, fin: 0.14, spd: 0.5 } };
export const overall = (p: Pos, s: Skill) => { const w: Record<Pos, Partial<Skill>> = { PG: { three: 2, mid: 1, fin: 1, hnd: 3, pas: 3, def: 1, stl: 1 }, SG: { three: 3, mid: 2, fin: 2, hnd: 2, def: 2 }, SF: { three: 2, mid: 1, fin: 2, hops: 1, def: 2, reb: 1 }, PF: { fin: 3, reb: 3, def: 2, blk: 2, mid: 1 }, C: { fin: 3, reb: 3, blk: 3, def: 2 } }; let a = 0, n = 0; for (const [k, v] of Object.entries(w[p])) { a += s[k as keyof Skill] * v!; n += v!; } return Math.round(clamp(46 + (a / n) * 54, 60, 99)); };
/** ten to a club, the first five starting; the same people every time */
export function squad(c: Club): Player[] {
  const r = new Rng(c.id.split('').reduce((a, x) => a * 31 + x.charCodeAt(0), 7)), used = new Set<number>(), out: Player[] = [], names = new Set<string>();
  for (let i = 0; i < 10; i++) {
    const pos = POS[i % 5], bench = i >= 5, st = bench ? undefined : c.stars.find((x) => x[1] === pos), [h, dh, m, v, a] = BODY[pos], H = h + clamp(r.g(), -1.4, 1.4) * dh + c.style.size * 0.3; let name = st?.[0] ?? ''; while (!name || (names.has(name) && !st)) name = `${r.pick(FIRST)} ${r.pick(LAST)}`; names.add(name); let num = 0; do num = Math.floor(r.r(0, 56)); while (used.has(num)); used.add(num);
    const s = { ...BASE[pos] }, t = st ? TAGS[st[2]] ?? {} : {}; for (const k of Object.keys(s) as (keyof Skill)[]) s[k] = clamp(s[k] + r.g() * 0.055 - (bench ? 0.09 : 0) + (t[k] ?? 0) + (k === 'three' ? c.style.three : k === 'def' ? c.style.def : 0), 0.12, 0.99);
    const b: Build = { h: H, m: m * (H / h) ** 2 * (1 + r.g() * 0.03), spd: v + r.g() * 0.14 + (t.spd ?? 0) - (bench ? 0.1 : 0), acc: a + r.g() * 0.18 + (t.spd ?? 0) * 0.7, agi: clamp(0.86 + (s.hnd + s.def) * 0.12, 0.8, 1.1), str: clamp(0.8 + (m - 85) / 110 + r.g() * 0.04, 0.75, 1.25), skin: r.next() };
    out.push({ name, num, pos, b, s, ovr: overall(pos, s), hair: Math.floor(r.r(0, 4)), beard: r.chance(0.45), band: r.chance(0.22), sleeve: r.chance(0.3), shoe: r.next(), tag: st?.[2] ?? '' });
  } return out;
}
export const clubRating = (c: Club) => { const q = squad(c); return Math.round(q.slice(0, 5).reduce((a, p) => a + p.ovr, 0) / 5); };
