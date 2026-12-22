// Muddy Sunday: running a club. Ten Sundays and a knockout for the Kettle; a squad with wages, morale and tired legs;
// free agents, trades, scouting, a three-round draft with the other eleven clubs, and six buildings to put money into.
import { CLUBS, club, makeSquad, makePlayer, distinct, known, bumpIds, offence, defence, rating, ovr, pickOf, ri, SLOTS, type Player, type Pos } from './data.ts';
import { paperScore, type Sky } from './match.ts';
import { fronts, seeded, light, type Front, type Clock } from './weather.ts';
import { three, met, DARES, type Tally } from './dares.ts';

export interface Row { w: number; l: number; pf: number; pa: number; form?: string }
export type Stage = 'draft' | 'season' | 'semi' | 'final' | 'over' | 'sign';
export type UpId = 'stand' | 'gym' | 'clinic' | 'scout' | 'drain' | 'office';
export interface Pick { round: number; owner: string; from: string; got?: { id: number; name: string; pos: Pos; o: number } }
export interface Save {
  v: 2; club: string; year: number; week: number; stage: Stage; squads: Record<string, Player[]>; table: Record<string, Row>; rounds: [string, string][][];
  money: number; fans: number; up: Record<UpId, number>; market: Player[]; letter: number | null; seen: number[]; semis: [string, string][]; final: [string, string] | null; champ: string | null; cups: number; log: string[]; boost: number;
  /** this year's draft: the class, the order, and where it has got to */
  rookies: Player[]; picks: Pick[]; at: number; owned: string[][]; gone: string[]; /** this Sunday's three dares */ dares: number[]; /** my score and theirs, week by week */ res?: [number, number][]; past: { year: number; w: number; l: number; end: string }[];
}
export const UPS: { id: UpId; name: string; what: string; now: (l: number) => string }[] = [
  { id: 'stand', name: 'Stadium', what: 'Room for more people, more gate money and a louder ground', now: (l) => `$${25 + l * 14} at the gate on a home Sunday` },
  { id: 'gym', name: 'Training barn', what: 'Drills teach more', now: (l) => `Each drill adds up to ${2 + l}` },
  { id: 'clinic', name: 'Clinic', what: 'Legs recover faster and injuries are rarer', now: (l) => `Players recover ${16 + l * 5} a week` },
  { id: 'scout', name: 'Scouting shed', what: 'Truer reports on rookies, more free agents', now: (l) => `Reports are right to within ${Math.max(1, 10 - l * 2)}` },
  { id: 'drain', name: 'Groundskeeper', what: 'Your home field stays firm for longer', now: (l) => (l ? `Mud comes ${l * 14}% slower` : 'Nothing but a rake') },
  { id: 'office', name: 'Club office', what: 'A bigger wage budget', now: (l) => `Wage budget of ${CAP(l)}` },
];
export const MAX_UP = 5, WEEKS = 10, DRILL = 20, SCOUT = 8, ROUNDS = 3, FULL = 32;
export const CAP = (l: number) => 172 + l * 14;
export const upCost = (lv: number) => 60 + lv * 65;
export const wage = (p: Player) => Math.max(1, Math.round(Math.max(0, ovr(p) - 46) ** 1.25 / 6));
export const payroll = (s: Save) => s.squads[s.club].reduce((n, p) => n + (p.pay ?? 0), 0);
export const cap = (s: Save) => CAP(s.up.office);
export const fee = (p: Player) => Math.max(6, wage(p) * 3);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface Letter { from: string; text: string; a: [string, string]; b: [string, string] }
/** small decisions; each answer is [what you say, what happens] and `answer` below does it */
export const LETTERS: Letter[] = [
  { from: 'Dot at the bakery', text: 'I have forty spare pies and a van. Shall I sell them at the ground, or do your lads want them?', a: ['Sell them', '+$30 for the club'], b: ['Feed the squad', 'Everyone cheers up'] },
  { from: 'Your groundskeeper', text: 'The river is up. I can sandbag the pitch, but it means hiring my cousins for the day.', a: ['Hire the cousins', '-$25, fans impressed'], b: ['Let it flood', 'Nothing changes'] },
  { from: 'The school principal', text: 'Would one of your players talk to assembly on Friday? It would mean missing practice.', a: ['Of course', 'More fans'], b: ['We need the practice', 'One player improves'] },
  { from: 'A stranger in a long coat', text: 'I sell a tonic. Horses love it. Fifteen dollars and your fastest player gets faster.', a: ['Buy the tonic', '-$15, and we shall see'], b: ['Show them the door', 'Nothing changes'] },
  { from: 'The marching band', text: 'Our tuba fell in the creek. Could the club help? We would play twice as loud.', a: ['Buy a tuba', '-$30, more fans'], b: ['Try the kazoo', 'Nothing changes'] },
  { from: 'The local paper', text: 'We would like to run a story about your quarterback. Good for ticket sales, bad for a big head.', a: ['Run the story', '+$35 at the gate'], b: ['Keep it quiet', 'Your quarterback improves'] },
  { from: 'An old coach', text: 'Found my playbook in the attic. You can have it, or I will come and shout at practice.', a: ['Come and shout', 'Two improve, morale dips'], b: ['Just the book', '+$15 from a collector'] },
  { from: 'The hardware store', text: 'Paint our name on the fence and we will pay. It is a very long name.', a: ['Paint it', '+$40, fans grumble'], b: ['Keep the fence clean', 'More fans'] },
  { from: 'Your captain', text: 'The squad would like Thursday off to go fishing. It is only one Thursday.', a: ['Go fishing', 'Fresh legs, high spirits'], b: ['Not this week', 'Morale dips, one improves'] },
  { from: 'A farmer up the road', text: 'My goat has eaten your corner flags. I can pay you, or you can keep the goat.', a: ['Take the money', '+$25 for the club'], b: ['Keep the goat', 'The fans adore it'] },
];
const KEY = 'muddysunday.v1';
/** office details for a player who has none yet */
export function settle(p: Player, rookie = false): Player { const o = ovr(p); p.pay ??= rookie ? Math.max(1, Math.round(wage(p) * 0.45)) : wage(p); p.yrs ??= rookie ? 3 : ri(1, 3); p.mood ??= ri(55, 80); p.fit ??= 100; p.out ??= 0; if (p.trait === undefined) p.trait = known(p); p.pot ??= Math.round(clamp(o + (p.age <= 23 ? ri(3, 20) : p.age <= 26 ? ri(1, 9) : ri(0, 3)), 30, 97)); return p; }
/** a new club's wages always start inside its budget */
const fitWages = (q: Player[], budget: number) => { const t = q.reduce((n, p) => n + wage(p), 0), k = Math.min(1, budget / t); for (const p of q) p.pay = Math.max(1, Math.round(wage(p) * k)); };
const bench = (lv: number) => (['RB', 'WR', 'OL', 'DL', 'LB', 'CB'] as Pos[]).map((pos) => makePlayer(pos, lv - 9));
export function load(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (!s) return null;
    if (s.v === 1) {
      const up = s.up; s.v = 2; s.fans = 45 + s.cups * 10; s.up = { stand: up.stand, gym: up.gym, clinic: 0, scout: up.film, drain: up.drain, office: 1 }; const mine: Player[] = s.squads[s.club]; mine.push(...distinct(bench(rating(mine)), mine)); fitWages(mine, CAP(1) - 12); s.gone = []; s.past = []; s.at = 0; s.owned = own(); s.rookies = classOf(); s.picks = []; if (s.stage === 'over') s.stage = 'sign';
    }
    if (s.v !== 2) return null; bumpIds(Math.max(...(Object.values(s.squads) as Player[][]).flat().concat(s.market, s.rookies).map((p) => p.id))); for (const p of s.squads[s.club].concat(s.market)) settle(p); for (const q of Object.values(s.squads) as Player[][]) for (const p of q) if (p.trait === undefined) p.trait = known(p); s.dares ??= three(); return s as Save;
  } catch { return null; }
}
export const store = (s: Save) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* full or blocked: the season lives until the tab closes */ } };

function fixtures(): [string, string][][] {
  const ids = CLUBS.map((c) => c.id).sort(() => Math.random() - 0.5), n = ids.length, out: [string, string][][] = [], home: Record<string, number> = {};
  for (let r = 0; r < WEEKS; r++) { const wk: [string, string][] = [], rot = [ids[0], ...ids.slice(1).map((_, i) => ids[1 + ((i + r) % (n - 1))])]; for (let i = 0; i < n / 2; i++) { const a = rot[i], b = rot[n - 1 - i]; const h = (home[a] ?? 0) - (home[b] ?? 0) + (Math.random() - 0.5) * 0.5 < 0; home[h ? a : b] = (home[h ? a : b] ?? 0) + 1; wk.push(h ? [a, b] : [b, a]); } out.push(wk); }
  return out;
}
const blank = () => Object.fromEntries(CLUBS.map((c) => [c.id, { w: 0, l: 0, pf: 0, pa: 0, form: '' } as Row]));
const agents = (s: Pick2, lv: number) => Array.from({ length: 8 + s.up.scout }, () => settle(makePlayer(pickOf(SLOTS), clamp(lv + ri(-9, 13), 40, 90)))).sort((a, b) => ovr(b) - ovr(a));
type Pick2 = { up: Record<UpId, number> };
const own = () => Array.from({ length: ROUNDS }, () => CLUBS.map((c) => c.id));
const classOf = () => Array.from({ length: 48 }, (_, i) => { const p = settle(makePlayer(i < 23 ? SLOTS[i] : pickOf(SLOTS), 50 + ri(0, 13) + (Math.random() < 0.16 ? ri(6, 16) : 0), ri(21, 22)), true); p.rookie = true; p.blur = Math.random() * 2 - 1; return p; });
export function start(id: string): Save {
  const squads = Object.fromEntries(CLUBS.map((c) => [c.id, makeSquad(c.base)])), up = { stand: 1, gym: 0, clinic: 0, scout: 0, drain: 0, office: 0 }; const mine = squads[id]; mine.push(...distinct(bench(club(id).base), mine)); fitWages(mine, CAP(0) - 16); mine.forEach((p) => settle(p));
  const s: Save = { v: 2, club: id, year: 1, week: 0, stage: 'draft', squads, table: blank(), rounds: fixtures(), money: 120, fans: 45, up, market: [], letter: null, seen: [], semis: [], final: null, champ: null, cups: 0, log: [], boost: 0, rookies: classOf(), picks: [], at: 0, owned: own(), gone: [], dares: three(), past: [] };
  s.market = agents(s, club(id).base); order(s, CLUBS.map((c) => c).sort((a, b) => a.base - b.base).map((c) => c.id)); store(s); return s;
}

// ------------------------------------------------------------------ the squad
/** how good a player is this Sunday: tired legs and low spirits take a little off */
export const today = (p: Player) => Math.round(ovr(p) * (0.9 + 0.1 * ((p.fit ?? 100) / 100)) + ((p.mood ?? 60) - 60) / 14);
const NEED: Partial<Record<Pos, number>> = {}; for (const p of SLOTS) NEED[p] = (NEED[p] ?? 0) + 1; export { NEED };
export const POSITIONS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K'];
/** the squad is kept in depth order: the first fit players at each position start */
export function starters(s: Save): Player[] { const q = s.squads[s.club], used = new Set<Player>(), out: Player[] = []; for (const pos of SLOTS) { const p = q.find((x) => x.pos === pos && !used.has(x) && !x.out); if (p) { used.add(p); out.push(p); } } return out; }
/** twenty-three to put on the field, as they are today; gaps are filled by whoever turned up */
export function lineup(s: Save): Player[] { const st = [...starters(s)]; return SLOTS.map((pos) => { const i = st.findIndex((p) => p.pos === pos), p = i >= 0 ? st.splice(i, 1)[0] : makePlayer(pos, 40), k = 0.9 + 0.1 * ((p.fit ?? 100) / 100), m = ((p.mood ?? 60) - 60) / 14 + (s.boost ? 2 : 0), f = (v: number) => Math.round(clamp(v * k + m, 20, 99)); return { ...p, spd: f(p.spd), pow: f(p.pow), skl: f(p.skl), yds: 0, tds: 0, tkl: 0, int: 0 }; }); }
export const promote = (s: Save, p: Player) => { const q = s.squads[s.club]; q.splice(q.indexOf(p), 1); const i = q.findIndex((x) => x.pos === p.pos); q.splice(i < 0 ? q.length : i, 0, p); store(s); };
/** put the best fit player first everywhere */
export const autoDepth = (s: Save) => { const q = s.squads[s.club]; q.sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || today(b) - today(a)); store(s); };
export const short = (s: Save) => POSITIONS.map((pos) => ({ pos, n: (NEED[pos] ?? 0) - s.squads[s.club].filter((p) => p.pos === pos && !p.out).length })).filter((x) => x.n > 0);
export function drill(s: Save, p: Player, k: 'spd' | 'pow' | 'skl'): number { if (s.money < DRILL || p.drilled) return 0; s.money -= DRILL; const top = ovr(p) >= (p.pot ?? 99), n = top ? 1 : ri(1, 2 + s.up.gym); p[k] = Math.min(99, p[k] + n); p.drilled = true; p.mood = clamp((p.mood ?? 60) + 3, 0, 100); store(s); return n; }
export function release(s: Save, p: Player) { const q = s.squads[s.club]; q.splice(q.indexOf(p), 1); p.drilled = false; p.mood = 50; if (s.market.length < 16) s.market.push(p); store(s); }
export const askFor = (p: Player) => Math.max(1, Math.round(wage(p) * (1.12 - ((p.mood ?? 60) - 60) / 220)));
/** a new deal at what the player asks for now */
export function renew(s: Save, p: Player): string | null { const a = askFor(p); if (payroll(s) - (p.pay ?? 0) + a > cap(s)) return 'That would go over your wage budget.'; p.pay = a; p.yrs = (p.yrs ?? 0) + 2; p.mood = clamp((p.mood ?? 60) + 8, 0, 100); store(s); return null; }
export function sign(s: Save, p: Player): string | null {
  const f = fee(p), w = wage(p); if (s.money < f) return 'You need more money for the signing fee.'; if (payroll(s) + w > cap(s)) return 'That would go over your wage budget.'; if (s.squads[s.club].length >= FULL) return `You already have ${FULL} players. Release someone first.`;
  s.money -= f; s.market = s.market.filter((q) => q !== p); p.pay = w; p.yrs = 2; p.mood = 72; p.fit = 100; join(s, p); return null;
}
function join(s: Save, p: Player) { const q = s.squads[s.club]; while (q.some((x) => x.num === p.num)) p.num = (p.num % 99) + 1; const i = q.findIndex((x) => x.pos === p.pos && today(x) < today(p)); if (i >= 0) q.splice(i, 0, p); else q.push(p); store(s); }
export function build(s: Save, id: UpId) { const c = upCost(s.up[id]); if (s.up[id] >= MAX_UP || s.money < c) return false; s.money -= c; s.up[id]++; store(s); return true; }

// ------------------------------------------------------------------ trades
const worth = (p: Player) => Math.max(0, ovr(p) - 44) ** 1.6 * (p.age <= 24 ? 1.25 : p.age >= 31 ? 0.6 : 1), PICKW = [260, 130, 60];
export interface Offer { from: string; give: Player | null; round: number | null }
/** what other clubs would give for a player: someone of theirs, or a draft pick */
export function offers(s: Save, p: Player): Offer[] {
  const v = worth(p), out: Offer[] = [], ids = CLUBS.map((c) => c.id).filter((id) => id !== s.club).sort(() => Math.random() - 0.5);
  for (const id of ids) { if (out.filter((o) => o.give).length >= 2) break; const c = s.squads[id].filter((q) => q.pos !== p.pos && Math.abs(worth(q) - v * 0.95) < Math.max(20, v * 0.13)); if (c.length) out.push({ from: id, give: settle(pickOf(c)), round: null }); }
  if (s.stage !== 'draft') { const r = PICKW.findIndex((w) => w <= v * 1.15), id = r >= 0 && ids.find((x) => s.owned[r].includes(x)); if (id) out.push({ from: id, give: null, round: r }); }
  return out;
}
export function trade(s: Save, p: Player, o: Offer): string | null {
  const q = s.squads[s.club], theirs = s.squads[o.from]; if (o.give && payroll(s) - (p.pay ?? 0) + wage(o.give) > cap(s)) return 'Their wages would go over your budget.';
  q.splice(q.indexOf(p), 1);
  // their side keeps one player in every spot
  const slot = o.give ? theirs.indexOf(o.give) : -1, fill = (pos: Pos) => makePlayer(pos, club(o.from).base - 4); if (slot >= 0) theirs[slot] = fill(o.give!.pos); const worst = theirs.filter((x) => x.pos === p.pos).sort((a, b) => ovr(a) - ovr(b))[0]; if (worst && ovr(worst) < ovr(p)) theirs[theirs.indexOf(worst)] = p;
  if (o.give) { o.give.pay = wage(o.give); o.give.yrs = Math.max(1, o.give.yrs ?? 2); o.give.mood = 60; join(s, o.give); } else { const r = s.owned[o.round!]; r[r.indexOf(o.from)] = s.club; } store(s); return null;
}

// ------------------------------------------------------------------ the draft
function order(s: Save, ids: string[]) { s.picks = []; for (let r = 0; r < ROUNDS; r++) for (const id of ids) { const k = CLUBS.findIndex((c) => c.id === id); s.picks.push({ round: r, from: id, owner: s.owned[r][k] }); } s.at = 0; }
/** a scout's guess at how good a rookie is now and could be: [low, high] of each */
export function report(s: Save, p: Player): { now: [number, number]; pot: [number, number] } { const e = p.scouted ? 1 : Math.max(1, 10 - s.up.scout * 2), c = Math.round((p.blur ?? 0) * e * 0.8), o = ovr(p), t = p.pot ?? o; return { now: [o + c - e, o + c + e].map((v) => clamp(v, 25, 99)) as [number, number], pot: [Math.max(o + c, t + c - e), Math.max(o + c + 1, t + c + e)].map((v) => clamp(v, 30, 99)) as [number, number] }; }
export const lookAt = (s: Save, p: Player) => { if (s.money < SCOUT || p.scouted) return false; s.money -= SCOUT; p.scouted = true; store(s); return true; };
export const onClock = (s: Save) => s.stage === 'draft' && s.at < s.picks.length && s.picks[s.at].owner === s.club;
export function draft(s: Save, p: Player) {
  const k = s.picks[s.at], o = ovr(p); if (!k) return; k.got = { id: p.id, name: `${p.first} ${p.last}`, pos: p.pos, o }; s.rookies = s.rookies.filter((x) => x !== p); s.at++;
  if (k.owner === s.club) { p.scouted = true; p.pay = Math.max(1, Math.round(wage(p) * (k.round === 0 ? 0.6 : 0.4))); p.yrs = 3; p.mood = 80; join(s, p); } else { const q = s.squads[k.owner], w = q.filter((x) => x.pos === p.pos).sort((a, b) => ovr(a) - ovr(b))[0]; if (w && ovr(w) < o + 3) q[q.indexOf(w)] = p; } store(s);
}
/** another club picks: mostly on talent, partly on need, never quite right */
export function autoPick(s: Save): Player { const k = s.picks[s.at], q = s.squads[k.owner], score = (p: Player) => ovr(p) * 0.5 + (p.pot ?? 60) * 0.5 + (ovr(p) - Math.min(...q.filter((x) => x.pos === p.pos).map(ovr), 70)) * 0.35 - (p.pos === 'K' ? 14 : 0) + Math.random() * 9; const p = [...s.rookies].sort((a, b) => score(b) - score(a))[0]; draft(s, p); return p; }
export function endDraft(s: Save) { while (s.at < s.picks.length) autoPick(s); s.stage = 'season'; s.owned = own(); s.rookies = classOf(); store(s); }

// ------------------------------------------------------------------ Sundays
export const standings = (s: Save) => CLUBS.map((c) => ({ c, ...s.table[c.id] })).sort((a, b) => b.w - a.w || b.pf - b.pa - (a.pf - a.pa) || b.pf - a.pf);
export function fixture(s: Save): [string, string] | null { if (s.stage === 'season') return s.rounds[s.week].find((g) => g.includes(s.club)) ?? null; if (s.stage === 'semi') return s.semis.find((g) => g.includes(s.club)) ?? null; if (s.stage === 'final') return s.final?.includes(s.club) ? s.final : null; return null; }
/** this Sunday's weather, fixed by the date so the forecast is what happens */
export const weekFronts = (s: Save): Front[] => { const n = s.stage === 'season' ? s.week : 11; return fronts(seeded(s.year * 131 + n * 17), Math.max(0, (n - 4) / 6)); };
export const skyFor = (s: Save): Sky => weekFronts(s)[0].to;
/** what to expect in each quarter */
export const forecast = (s: Save) => { const f = weekFronts(s), h = hourFor(s); return [0, 1, 2, 3].map((q) => { const at = (q + 0.55) / 4, w = [...f].reverse().find((x) => x.at <= at) ?? f[0], l = light(h, at); return { sky: w.to, wind: w.wind, night: l > 1.5 }; }); };
/** pay for the dares that came off */
export function payDares(s: Save, t: Tally): { n: number; pay: number } { const d = s.dares.filter((i) => met(i, t)), pay = d.reduce((a, i) => a + DARES[i].pay, 0); s.money += pay; s.fans = clamp(s.fans + d.length, 5, 100); store(s); return { n: d.length, pay }; }
export const hourFor = (s: Save): 'day' | 'dusk' | 'night' => (s.stage !== 'season' ? 'night' : (['day', 'dusk', 'day', 'day', 'dusk'] as const)[(s.week + s.year) % 5]);
/** offence and defence as they stand; mine counts who is fit */
export const sides = (s: Save, id: string): [number, number] => { const q = id === s.club ? lineup(s) : s.squads[id]; return [offence(q), defence(q)]; };
/** how grand a club's ground is, 0–4 */
export const standOf = (s: Save, id: string) => (id === s.club ? Math.min(4, s.up.stand) : clamp(Math.round((club(id).base - 59) / 4.5), 0, 4));
export const paper = (s: Save, [h, a]: [string, string]): [number, number] => { const [ho, hd] = sides(s, h), [ao, ad] = sides(s, a); return paperScore(ho, hd, ao, ad); };
const note = (s: Save, g: [string, string], r: [number, number]) => { const [hi, lo] = r[0] >= r[1] ? [0, 1] : [1, 0]; s.log.push(`${club(g[hi]).name} ${r[hi]}, ${club(g[lo]).name} ${r[lo]}`); };
const record = (s: Save, g: [string, string], r: [number, number]) => { const [a, b] = [s.table[g[0]], s.table[g[1]]], hw = r[0] > r[1]; a.pf += r[0]; a.pa += r[1]; b.pf += r[1]; b.pa += r[0]; (hw ? a : b).w++; (hw ? b : a).l++; a.form = ((a.form ?? '') + (hw ? 'W' : 'L')).slice(-5); b.form = ((b.form ?? '') + (hw ? 'L' : 'W')).slice(-5); };
export interface After { pay: number; hurt: string[]; fans: number }
/** the week is over: my score if I played, the players I fielded, everyone else's games, wear and tear, the gate */
export function finishWeek(s: Save, mine: [number, number] | null, used?: Player[]): After {
  const g = fixture(s), q = s.squads[s.club], res: After = { pay: 0, hurt: [], fans: 0 }; s.log = [];
  const played = new Set((used ?? starters(s)).map((p) => p.id)); if (used) for (const u of used) { const p = q.find((x) => x.id === u.id); if (p) for (const k of ['yds', 'tds', 'tkl', 'int'] as const) p[k] = (p[k] ?? 0) + (u[k] ?? 0); }
  for (const p of q) { p.drilled = false; if (p.out) p.out--; p.fit = clamp((p.fit ?? 100) + 16 + s.up.clinic * 5, 0, 100); }
  if (g && mine) {
    const home = g[0] === s.club, won = home ? mine[0] > mine[1] : mine[1] > mine[0]; res.fans = won ? ri(2, 5) : -ri(1, 4); s.fans = clamp(s.fans + res.fans, 5, 100);
    res.pay = 25 + (won ? 25 : 0) + (home ? Math.round((25 + s.up.stand * 14) * (0.6 + s.fans / 125)) : 0) + (s.stage !== 'season' ? 30 : 0); s.money += res.pay; note(s, g, mine);
    for (const p of q) { if (!played.has(p.id)) { p.mood = clamp((p.mood ?? 60) - (ovr(p) > 68 ? 3 : 1), 10, 100); continue; } p.gp = (p.gp ?? 0) + 1; p.fit = clamp((p.fit ?? 100) - ri(12, 26), 20, 100); p.mood = clamp((p.mood ?? 60) + (won ? ri(1, 4) : -ri(0, 3)), 10, 100); if (Math.random() < 0.022 - s.up.clinic * 0.0032 + (100 - p.fit) / 4500) { p.out = ri(1, 3); res.hurt.push(`${p.last} is out for ${p.out} ${p.out > 1 ? 'weeks' : 'week'}`); } }
  }
  s.boost = 0; s.dares = three();
  if (s.stage === 'season') {
    for (const f of s.rounds[s.week]) { const r = f === g && mine ? mine : paper(s, f); record(s, f, r); if (f !== g) note(s, f, r); else (s.res ??= [])[s.week] = f[0] === s.club ? [r[0], r[1]] : [r[1], r[0]]; } s.week++; if (s.week >= WEEKS) { const t = standings(s); s.stage = 'semi'; s.semis = [[t[0].c.id, t[3].c.id], [t[1].c.id, t[2].c.id]]; }
  } else if (s.stage === 'semi') { const w = s.semis.map((f) => { const r = f === g && mine ? mine : paper(s, f); if (f !== g) note(s, f, r); return r[0] > r[1] ? f[0] : f[1]; }); s.final = [w[0], w[1]]; s.stage = 'final'; } else if (s.stage === 'final') {
    const f = s.final!, r = f === g && mine ? mine : paper(s, f); if (f !== g) note(s, f, r); s.champ = r[0] > r[1] ? f[0] : f[1]; if (s.champ === s.club) { s.cups++; s.money += 120; res.pay += 120; s.fans = clamp(s.fans + 15, 5, 100); } const t = s.table[s.club]; s.past.unshift({ year: s.year, w: t.w, l: t.l, end: s.champ === s.club ? 'Won the Kettle' : f.includes(s.club) ? 'Lost the final' : s.semis.some((x) => x.includes(s.club)) ? 'Lost a semi-final' : 'Missed the playoffs' }); s.stage = 'over';
  }
  s.market = agents(s, rating(lineup(s)) - 1).concat(s.market.filter(() => Math.random() < 0.3)).slice(0, 14);
  s.letter = null; if (s.stage === 'season' && Math.random() < 0.65) { const left = LETTERS.map((_, i) => i).filter((i) => !s.seen.includes(i)); if (left.length) { s.letter = pickOf(left); s.seen.push(s.letter); } } store(s); return res;
}
const bumpOne = (p: Player, n: number) => { const k = (['spd', 'pow', 'skl', 'skl'] as const)[ri(0, 3)]; p[k] = Math.min(99, p[k] + n); return k; };
export function answer(s: Save, yes: boolean): string {
  const i = s.letter!, q = s.squads[s.club], pay = (n: number) => { s.money = Math.max(0, s.money + n); }, fans = (n: number) => { s.fans = clamp(s.fans + n, 5, 100); }, mood = (n: number) => q.forEach((p) => { p.mood = clamp((p.mood ?? 60) + n, 10, 100); }), better = (p: Player, n = 3) => { bumpOne(p, n); return `${p.first} ${p.last} looks better for it.`; }; let out = '';
  if (i === 0) { if (yes) pay(30), out = 'Sold out by kickoff.'; else mood(8), out = 'Morale has never smelled so good.'; }
  if (i === 1) { if (yes) pay(-25), fans(4), out = 'The cousins sang the whole time.'; else out = 'The ducks are pleased.'; }
  if (i === 2) { if (yes) fans(5), out = 'Every kid in town wants a jersey.'; else out = better(pickOf(q)); }
  if (i === 3) { if (yes) { pay(-15); const f = [...q].sort((a, b) => b.spd - a.spd)[0]; if (Math.random() < 0.55) { f.spd = Math.min(99, f.spd + 4); out = `${f.last} ran through a hedge. Faster, somehow.`; } else out = `${f.last} slept for two days. No change.`; } else out = 'They left by the window.'; }
  if (i === 4) { if (yes) pay(-30), fans(6), out = 'The windows rattled as far as the mill.'; else out = 'It was a long halftime.'; }
  if (i === 5) { if (yes) pay(35), out = 'Front page, above the weather.'; else out = better(q.find((p) => p.pos === 'QB') ?? q[0]); }
  if (i === 6) { if (yes) mood(-4), (out = `${better(pickOf(q))} ${better(pickOf(q))}`); else pay(15), out = 'The collector drove two hours for it.'; }
  if (i === 7) { if (yes) pay(40), fans(-2), out = 'It goes round the corner.'; else fans(3), out = 'People like a tidy fence.'; }
  if (i === 8) { if (yes) { mood(7); q.forEach((p) => { p.fit = 100; }); out = 'Nobody caught anything. Everybody had a fine time.'; } else mood(-4), out = better(pickOf(q)); }
  if (i === 9) { if (yes) pay(25), out = 'Paid in small coins.'; else fans(6), out = 'The goat now leads the team out.'; }
  s.letter = null; store(s); return out;
}

// ------------------------------------------------------------------ winter
/** everyone is a year older; returns who has changed most and who has retired */
export function winter(s: Save): { up: [Player, number][]; down: [Player, number][]; gone: string[] } {
  const moved: [Player, number][] = [], gone: string[] = [];
  for (const c of CLUBS) { const q = s.squads[c.id], me = c.id === s.club; for (const p of [...q]) { const was = ovr(p); p.age++; settle(p); p.trait ??= known(p); const room = (p.pot ?? was) - was, g = p.age <= 26 ? Math.min(7, room * 0.35 + ri(0, 2)) : p.age <= 29 ? ri(-1, 2) : -ri(0, 4); for (const k of ['spd', 'pow', 'skl'] as const) p[k] = Math.round(clamp(p[k] + g * (0.6 + Math.random() * 0.7), 25, 99)); if (me) { p.yrs = (p.yrs ?? 1) - 1; p.fit = 100; p.out = 0; moved.push([p, ovr(p) - was]); } if (p.age >= 36 || (p.age >= 33 && Math.random() < 0.3)) { if (me) { q.splice(q.indexOf(p), 1); gone.push(`${p.first} ${p.last}`); } else q[q.indexOf(p)] = makePlayer(p.pos, c.base - 4 + ri(0, 10), ri(21, 23)); } } }
  // the other clubs have budgets too: each drifts back towards its own level
  for (const c of CLUBS) if (c.id !== s.club) { const q = s.squads[c.id], d = Math.round((c.base + ri(-3, 4) - rating(q)) * 0.75); for (const p of q) for (const k of ['spd', 'pow', 'skl'] as const) p[k] = clamp(p[k] + d, 25, 99); }
  const left = moved.filter(([p]) => s.squads[s.club].includes(p)).sort((a, b) => b[1] - a[1]); s.gone = gone; s.stage = 'sign'; store(s); return { up: left.slice(0, 3).filter((x) => x[1] > 0), down: left.slice(-3).reverse().filter((x) => x[1] < 0), gone };
}
export const expiring = (s: Save) => s.squads[s.club].filter((p) => (p.yrs ?? 1) <= 0);
/** the market takes anyone unsigned; then a new league year and draft day */
export function toDraft(s: Save) {
  for (const p of expiring(s)) release(s, p); const t = standings(s).reverse().map((r) => r.c.id), semi = new Set(s.semis.flat()), ids = [...t.filter((x) => !semi.has(x)), ...t.filter((x) => semi.has(x) && x !== s.champ), ...(s.champ && semi.has(s.champ) ? [s.champ] : [])]; order(s, ids);
  for (const p of s.squads[s.club]) p.yds = p.tds = p.tkl = p.int = p.gp = 0; Object.assign(s, { year: s.year + 1, week: 0, res: [], stage: 'draft', table: blank(), rounds: fixtures(), letter: null, seen: [], semis: [], final: null, champ: null, log: [] }); s.market = agents(s, rating(lineup(s))).concat(s.market).slice(0, 16); store(s);
}
