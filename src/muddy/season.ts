// Muddy Sunday: the year. Ten Sundays, a four-team knockout for the Kettle, and a clubhouse to run between them.
import { CLUBS, club, makeSquad, makePlayer, bumpIds, offence, defence, rating, ovr, pickOf, ri, SLOTS, type Player } from './data.ts';
import { paperScore, type Sky } from './match.ts';

export interface Row { w: number; l: number; pf: number; pa: number }
export type Stage = 'season' | 'semi' | 'final' | 'over';
export interface Save {
  v: 1; club: string; year: number; week: number; stage: Stage; squads: Record<string, Player[]>; table: Record<string, Row>; rounds: [string, string][][];
  money: number; up: Record<UpId, number>; market: Player[]; letter: number | null; seen: number[]; semis: [string, string][]; final: [string, string] | null; champ: string | null; cups: number; log: string[]; boost: number; rookies: Player[]; picks: number;
}
export type UpId = 'gym' | 'film' | 'drain' | 'stand';
export const UPS: { id: UpId; name: string; note: string }[] = [
  { id: 'gym', name: 'Weight shed', note: 'Training a player gives more' },
  { id: 'film', name: 'Film projector', note: 'Everyone improves a little more each winter' },
  { id: 'drain', name: 'Field drains', note: 'Your home ground turns to mud more slowly' },
  { id: 'stand', name: 'Bigger bleachers', note: 'More gate money every home Sunday' },
];
export const upCost = (lv: number) => 60 + lv * 70, TRAIN = 25, MAX_UP = 4, WEEKS = 10;
export const price = (p: Player) => Math.max(15, Math.round((ovr(p) - 45) * 3.2));

export interface Letter { from: string; text: string; a: [string, string]; b: [string, string] }
/** small decisions; each answer is [what you say, what happens] and `answer` below does it */
export const LETTERS: Letter[] = [
  { from: 'Dot at the bakery', text: 'I have forty spare pies and a van. Shall I sell them at the ground, or do your lads want them?', a: ['Sell them', '+$30 for the club'], b: ['Feed the lads', 'Squad sharper next game'] },
  { from: 'Your groundskeeper', text: 'The river is up. I can sandbag the pitch, but it means hiring my cousins for the day.', a: ['Hire the cousins', '-$25, squad sharper next game'], b: ['Let it flood', 'Nothing changes'] },
  { from: 'The school principal', text: 'Would one of your players talk to assembly on Friday? It would mean missing practice.', a: ['Of course', '+$20 in donations'], b: ['He needs the practice', 'One player improves'] },
  { from: 'A man in a long coat', text: 'I sell a tonic. Horses love it. Fifteen dollars and your fastest man gets faster.', a: ['Buy the tonic', '-$15, and we shall see'], b: ['Show him the door', 'Nothing changes'] },
  { from: 'The marching band', text: 'Our tuba fell in the creek. Could the club help? We would play twice as loud.', a: ['Buy a tuba', '-$30, squad sharper next game'], b: ['Try the kazoo', 'Nothing changes'] },
  { from: 'The local paper', text: 'We would like to run a story about your quarterback. Good for ticket sales, bad for a big head.', a: ['Run the story', '+$35 at the gate'], b: ['Keep it quiet', 'Your quarterback improves'] },
  { from: 'An old coach', text: 'Found my playbook in the attic. You can have it, or I will come and shout at practice.', a: ['Come and shout', 'Two players improve'], b: ['Just the book', '+$15 from a collector'] },
  { from: 'The hardware store', text: 'Paint our name on the fence and we will pay. It is a very long name.', a: ['Paint it', '+$40 for the club'], b: ['Keep the fence clean', 'Squad sharper next game'] },
];
const KEY = 'muddysunday.v1';
export const load = (): Save | null => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null; if (!s || s.v !== 1) return null; bumpIds(Math.max(...Object.values(s.squads).flat().concat(s.market, s.rookies).map((p) => p.id))); return s; } catch { return null; } };
export const store = (s: Save) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* full or blocked: the season lives until the tab closes */ } };
export const wipe = () => { try { localStorage.removeItem(KEY); } catch { /* */ } };

function fixtures(): [string, string][][] {
  const ids = CLUBS.map((c) => c.id).sort(() => Math.random() - 0.5), n = ids.length, out: [string, string][][] = [];
  for (let r = 0; r < WEEKS; r++) {
    const wk: [string, string][] = []; const rot = [ids[0], ...ids.slice(1).map((_, i) => ids[1 + ((i + r) % (n - 1))])];
    for (let i = 0; i < n / 2; i++) { const a = rot[i], b = rot[n - 1 - i]; wk.push((r + i) % 2 ? [a, b] : [b, a]); }
    out.push(wk);
  }
  return out;
}
const blank = () => Object.fromEntries(CLUBS.map((c) => [c.id, { w: 0, l: 0, pf: 0, pa: 0 } as Row]));
const freeAgents = (lv: number) => Array.from({ length: 5 }, () => makePlayer(pickOf(SLOTS), lv + ri(-4, 14)));
export function start(id: string): Save {
  const squads = Object.fromEntries(CLUBS.map((c) => [c.id, makeSquad(c.base)]));
  const s: Save = { v: 1, club: id, year: 1, week: 0, stage: 'season', squads, table: blank(), rounds: fixtures(), money: 80, up: { gym: 0, film: 0, drain: 0, stand: 0 }, market: freeAgents(club(id).base), letter: null, seen: [], semis: [], final: null, champ: null, cups: 0, log: [], boost: 0, rookies: [], picks: 0 };
  store(s); return s;
}
export const standings = (s: Save) => CLUBS.map((c) => ({ c, ...s.table[c.id] })).sort((a, b) => b.w - a.w || b.pf - b.pa - (a.pf - a.pa) || b.pf - a.pf);
export function fixture(s: Save): [string, string] | null {
  if (s.stage === 'season') return s.rounds[s.week].find((g) => g.includes(s.club)) ?? null;
  if (s.stage === 'semi') return s.semis.find((g) => g.includes(s.club)) ?? null;
  if (s.stage === 'final') return s.final?.includes(s.club) ? s.final : null;
  return null;
}
export const skyFor = (s: Save): Sky => { const n = s.stage === 'season' ? s.week : 11, r = Math.abs(Math.sin((s.year * 31 + n) * 12.9898)); return n >= 7 ? (r < 0.5 ? 'snow' : r < 0.7 ? 'fog' : 'clear') : r < 0.45 ? 'clear' : r < 0.78 ? 'rain' : 'fog'; };
const paper = (s: Save, [h, a]: [string, string]): [number, number] => paperScore(offence(s.squads[h]), defence(s.squads[h]), offence(s.squads[a]), defence(s.squads[a]));
export { paper };
const note = (s: Save, g: [string, string], r: [number, number]) => { const [hi, lo] = r[0] >= r[1] ? [0, 1] : [1, 0]; s.log.unshift(`${club(g[hi]).name} ${r[hi]}, ${club(g[lo]).name} ${r[lo]}`); s.log.length = Math.min(s.log.length, 12); };
const record = (s: Save, g: [string, string], r: [number, number]) => { const [a, b] = [s.table[g[0]], s.table[g[1]]]; a.pf += r[0]; a.pa += r[1]; b.pf += r[1]; b.pa += r[0]; if (r[0] > r[1]) { a.w++; b.l++; } else { b.w++; a.l++; } };

/** the player's game is over (score home, away): play everyone else's and move on. Returns the gate money. */
export function finishWeek(s: Save, mine: [number, number] | null): number {
  const g = fixture(s); let pay = 0; s.log = [];
  if (g && mine) { const home = g[0] === s.club, won = home ? mine[0] > mine[1] : mine[1] > mine[0]; pay = 30 + (home ? 15 + s.up.stand * 12 : 0) + (won ? 25 : 0) + (s.stage !== 'season' ? 30 : 0); s.money += pay; note(s, g, mine); }
  s.boost = 0;
  if (s.stage === 'season') {
    for (const f of s.rounds[s.week]) { const r = f === g && mine ? mine : paper(s, f); record(s, f, r); if (f !== g) note(s, f, r); }
    s.week++;
    if (s.week >= WEEKS) { const t = standings(s); s.stage = 'semi'; s.semis = [[t[0].c.id, t[3].c.id], [t[1].c.id, t[2].c.id]]; }
  } else if (s.stage === 'semi') {
    const w = s.semis.map((f) => { const r = f === g && mine ? mine : paper(s, f); if (f !== g) note(s, f, r); return r[0] > r[1] ? f[0] : f[1]; }); s.final = [w[0], w[1]]; s.stage = 'final';
  } else if (s.stage === 'final') { const f = s.final!, r = f === g && mine ? mine : paper(s, f); if (f !== g) note(s, f, r); s.champ = r[0] > r[1] ? f[0] : f[1]; if (s.champ === s.club) { s.cups++; s.money += 100; pay += 100; } s.stage = 'over'; s.picks = 2; s.rookies = Array.from({ length: 6 }, () => makePlayer(pickOf(SLOTS), 58 + ri(0, 22), 21)); }
  s.market = freeAgents(rating(s.squads[s.club]) - 2);
  s.letter = null; if (s.stage === 'season' && Math.random() < 0.6) { const left = LETTERS.map((_, i) => i).filter((i) => !s.seen.includes(i)); if (left.length) { s.letter = pickOf(left); s.seen.push(s.letter); } }
  store(s); return pay;
}
const bumpOne = (p: Player, n: number) => { const k = (['spd', 'pow', 'skl', 'skl'] as const)[ri(0, 3)]; p[k] = Math.min(99, p[k] + n); return k; };
export function train(s: Save, p: Player) { if (s.money < TRAIN) return null; s.money -= TRAIN; const n = 2 + s.up.gym, k = bumpOne(p, n); store(s); return { k, n }; }
export function sign(s: Save, p: Player): Player | null { const c = price(p); if (s.money < c) return null; s.money -= c; s.market = s.market.filter((q) => q !== p); return replace(s, p); }
/** the new man takes the weakest one's place at his position */
export function replace(s: Save, p: Player): Player { const q = s.squads[s.club], out = q.filter((x) => x.pos === p.pos).sort((a, b) => ovr(a) - ovr(b))[0]; while (q.some((x) => x !== out && x.num === p.num)) p.num = (p.num % 99) + 1; q[q.indexOf(out)] = p; store(s); return out; }
export function build(s: Save, id: UpId) { const c = upCost(s.up[id]); if (s.up[id] >= MAX_UP || s.money < c) return false; s.money -= c; s.up[id]++; store(s); return true; }
export function answer(s: Save, yes: boolean): string {
  const i = s.letter!, q = s.squads[s.club], pay = (n: number) => { s.money = Math.max(0, s.money + n); }; let out = '';
  const better = (p: Player, n = 3) => { bumpOne(p, n); return `${p.first} ${p.last} looks better for it.`; };
  if (i === 0) { if (yes) pay(30), out = 'Sold out by kickoff.'; else s.boost = 1, out = 'Morale has never smelled so good.'; }
  if (i === 1) { if (yes) pay(-25), s.boost = 1, out = 'The cousins sang the whole time.'; else out = 'The ducks are pleased.'; }
  if (i === 2) { if (yes) pay(20), out = 'The kids passed a hat round.'; else out = better(pickOf(q)); }
  if (i === 3) { if (yes) { pay(-15); const f = [...q].sort((a, b) => b.spd - a.spd)[0]; if (Math.random() < 0.55) { f.spd = Math.min(99, f.spd + 4); out = `${f.last} ran through a hedge. Faster, somehow.`; } else out = `${f.last} slept for two days. No change.`; } else out = 'He left by the window.'; }
  if (i === 4) { if (yes) pay(-30), s.boost = 1, out = 'The windows rattled as far as the mill.'; else out = 'It was a long halftime.'; }
  if (i === 5) { if (yes) pay(35), out = 'Front page, above the weather.'; else out = better(q[0]); }
  if (i === 6) { if (yes) out = better(pickOf(q)) + ' ' + better(pickOf(q)); else pay(15), out = 'The collector drove two hours for it.'; }
  if (i === 7) { if (yes) pay(40), out = 'It goes round the corner.'; else s.boost = 1, out = 'The lads like a tidy fence.'; }
  s.letter = null; store(s); return out;
}
/** winter: everyone a year older, the old ones hang up their boots, a new list of fixtures */
export function newYear(s: Save): string[] {
  const gone: string[] = [];
  for (const c of CLUBS) { const q = s.squads[c.id], film = c.id === s.club ? s.up.film : 1; q.forEach((p, i) => { p.age++; p.yds = p.tds = p.tkl = p.int = 0; const g = p.age <= 25 ? ri(1, 4) + film : p.age <= 29 ? ri(-1, 2) + (film >> 1) : ri(-4, 0) + (film >> 2); for (const k of ['spd', 'pow', 'skl'] as const) p[k] = Math.max(25, Math.min(99, p[k] + Math.round(g * (0.5 + Math.random() * 0.7)))); if (p.age >= 35 || (p.age >= 33 && Math.random() < 0.35)) { q[i] = makePlayer(p.pos, c.base - 4 + ri(0, 10), ri(21, 23)); if (c.id === s.club) gone.push(`${p.first} ${p.last}`); } }); }
  Object.assign(s, { year: s.year + 1, week: 0, stage: 'season', table: blank(), rounds: fixtures(), letter: null, seen: [], semis: [], final: null, champ: null, log: [], rookies: [], picks: 0 }); store(s); return gone;
}
