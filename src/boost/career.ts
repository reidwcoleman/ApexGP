import type { Stats, WEvent, World } from './sim/world.ts';
import { mirror } from './save.ts';

/**
 * Your career: every rated match you finish (against bots or online) is analysed, rated, and added
 * to totals kept on this computer (and backed up, see save.ts), so it's all there when you come back.
 *
 * Ratings: one per playlist (1v1, 2v2, 3v3, 4v4), Glicko style. Each has a rating and an uncertainty
 * (RD): a new playlist starts uncertain and moves fast through five placement matches, then settles;
 * time away lets the uncertainty grow back a little. A match is scored on the result (with a little
 * for the margin) and on how you played, and judged against your team's and the other team's
 * strength: bots by their skill, people by the ratings their games send (online).
 */

/** one match's numbers for your car, gathered while it's played */
export class Tracker {
  t = 0;
  superT = 0;
  airT = 0;
  wallT = 0;
  zeroT = 0;
  fullT = 0;
  boostT = 0;
  dist = 0;
  boostUsed = 0;
  bigPads = 0;
  smallPads = 0;
  aerials = 0;
  hardest = 0;
  demoed = 0;
  resets = 0;
  jumps = 0;
  dodges = 0;
  clears = 0;
  possT = 0;
  ourPossT = 0;
  offT = 0;
  defT = 0;
  goalSideT = 0;
  kickoffs = 0;
  kickoffsWon = 0;
  fastestGoal = 0;
  aerialGoals = 0;
  private lastBoost = -1;
  private lastHitAt = -1;
  /** a kickoff being decided: the tick of its first touch (0 while nobody's touched it) */
  private kick: { first: number } | null = null;

  /** a tick of play (dt seconds) for car `me` */
  tick(w: World, me: number, dt: number): void {
    const c = w.cars[me];
    const p = w.players[me];
    if (!c || !p || w.phase !== 'play') return;
    this.t += dt;
    // (blue attacks +y)
    const dir = p.team === 0 ? 1 : -1;
    const t0 = w.touches[0];
    if (t0) {
      if (t0[0] === me) this.possT += dt;
      if (w.players[t0[0]]?.team === p.team) this.ourPossT += dt;
    }
    // a kickoff: won if the ball's in their half 2.5 s after the first touch
    if (this.kick && this.kick.first && w.tick - this.kick.first > 300) {
      this.kickoffs++;
      if (w.ball.pos.y * dir > 0) this.kickoffsWon++;
      this.kick = null;
    }
    if (!c.alive) return;
    const sp = c.vel.len();
    this.dist += sp * dt;
    if (sp > 2200) this.superT += dt;
    if (!c.onGround) this.airT += dt;
    else if (c.surfaceN.z < 0.7) this.wallT += dt;
    const b = w.devBoost ? w.devBoost(me) : c.boost;
    if (b < 1) this.zeroT += dt;
    if (b >= 99) this.fullT += dt;
    this.boostT += b * dt;
    if (this.lastBoost >= 0 && b < this.lastBoost) this.boostUsed += this.lastBoost - b;
    this.lastBoost = b;
    const ny = (c.pos.y * dir) / 5120;
    if (ny > 1 / 3) this.offT += dt;
    else if (ny < -1 / 3) this.defT += dt;
    // goal side: between the ball and your own net
    if ((w.ball.pos.y - c.pos.y) * dir > 0) this.goalSideT += dt;
  }

  event(e: WEvent, w: World, me: number): void {
    if (me < 0) return;
    const p = w.players[me];
    const dir = p?.team === 1 ? -1 : 1;
    if (e.t === 'go') this.kick = { first: 0 };
    if (e.t === 'hit') {
      if (this.kick && !this.kick.first) this.kick.first = w.tick;
      if (e.car !== me) return;
      // (one touch is several ticks of contact: count it once)
      if (w.tick - this.lastHitAt > 12) {
        const c = w.cars[me];
        if (c && !c.onGround && w.ball.pos.z > 300) this.aerials++;
        // a clear: out of your own third, sent up the field
        if ((w.ball.pos.y * dir) / 5120 < -1 / 3 && w.ball.vel.y * dir > 900) this.clears++;
      }
      this.lastHitAt = w.tick;
      this.hardest = Math.max(this.hardest, w.ball.vel.len());
    } else if (e.t === 'pad' && e.car === me) {
      if (e.pad >= 0 && PAD_BIG(e.pad)) this.bigPads++;
      else this.smallPads++;
    } else if (e.t === 'demo' && e.car === me) this.demoed++;
    else if (e.t === 'reset' && e.car === me) this.resets++;
    else if (e.t === 'jump' && e.car === me) this.jumps++;
    else if (e.t === 'dodge' && e.car === me) this.dodges++;
    else if (e.t === 'goal' && e.scorer === me) {
      this.fastestGoal = Math.max(this.fastestGoal, e.speed);
      if (e.z > 300) this.aerialGoals++;
    }
  }
}

/** set by the game: whether pad k is a big one */
let PAD_BIG: (k: number) => boolean = () => false;
export function setPadKind(f: (k: number) => boolean): void {
  PAD_BIG = f;
}

export type AreaId = 'attack' | 'defence' | 'positioning' | 'mechanics' | 'speed' | 'boost' | 'teamplay';
export const AREAS: { id: AreaId; name: string }[] = [
  { id: 'attack', name: 'Attack' },
  { id: 'defence', name: 'Defence' },
  { id: 'positioning', name: 'Positioning' },
  { id: 'mechanics', name: 'Mechanics' },
  { id: 'speed', name: 'Speed' },
  { id: 'boost', name: 'Boost use' },
  { id: 'teamplay', name: 'Teamplay' },
];
const zeroAreas = (): Record<AreaId, number> => ({ attack: 0, defence: 0, positioning: 0, mechanics: 0, speed: 0, boost: 0, teamplay: 0 });

/** the playlists: by team size, and Heatseeker (any size) on its own */
export type ListId = '1' | '2' | '3' | '4' | 'H';
export const LISTS: { id: ListId; name: string }[] = [
  { id: '1', name: 'Duel 1v1' },
  { id: '2', name: 'Doubles 2v2' },
  { id: '3', name: 'Standard 3v3' },
  { id: '4', name: 'Chaos 4v4' },
  { id: 'H', name: 'Heatseeker' },
];
/** a playlist's place in the ratings players send each other online */
const LIST_IX: Record<ListId, number> = { '1': 0, '2': 1, '3': 2, '4': 3, H: 4 };
export const PLACEMENTS = 5;

export interface Rate {
  r: number;
  rd: number;
  games: number;
  wins: number;
  losses: number;
  peak: number;
  /** when last played (ms) */
  at: number;
}

export interface MatchReport {
  at: number;
  list: ListId;
  won: boolean;
  abandoned: boolean;
  gf: number;
  ga: number;
  minutes: number;
  online: boolean;
  mvp: boolean;
  st: Stats;
  aerials: number;
  hardest: number;
  superPct: number;
  airPct: number;
  wallPct: number;
  zeroPct: number;
  avgBoost: number;
  avgSpeed: number;
  boostPerMin: number;
  bigPads: number;
  smallPads: number;
  demoed: number;
  resets: number;
  dodges: number;
  clears: number;
  possPct: number;
  teamPossPct: number;
  offPct: number;
  defPct: number;
  goalSidePct: number;
  kickoffs: number;
  kickoffsWon: number;
  fastestGoal: number;
  aerialGoals: number;
  shootPct: number;
  areas: Record<AreaId, number>;
  perf: number;
  /** the playlist's rating before and after, and its uncertainty after */
  before: number;
  rating: number;
  delta: number;
  rd: number;
  placement: number;
  teamRating: number;
  oppRating: number;
  tips: string[];
}

export interface Career {
  v: 2;
  lists: Record<ListId, Rate>;
  games: number;
  wins: number;
  losses: number;
  abandons: number;
  mvps: number;
  streak: number;
  best: number;
  minutes: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demos: number;
  demoed: number;
  touches: number;
  score: number;
  aerials: number;
  aerialGoals: number;
  hardest: number;
  fastestGoal: number;
  resets: number;
  clears: number;
  dodges: number;
  kickoffs: number;
  kickoffsWon: number;
  bigPads: number;
  smallPads: number;
  dist: number;
  superMin: number;
  airMin: number;
  possMin: number;
  areas: Record<AreaId, number>;
  recent: { at: number; list: ListId; won: boolean; gf: number; ga: number; rating: number; delta: number; perf: number; online: boolean; goals: number; assists: number; saves: number; score: number; abandoned?: boolean; mvp?: boolean }[];
}

const KEY = 'boostball.career';
const START = 700;
const RD0 = 300;
const RD_MIN = 55;

const newRate = (): Rate => ({ r: START, rd: RD0, games: 0, wins: 0, losses: 0, peak: START, at: 0 });

function blank(): Career {
  return { v: 2, lists: { '1': newRate(), '2': newRate(), '3': newRate(), '4': newRate(), H: newRate() }, games: 0, wins: 0, losses: 0, abandons: 0, mvps: 0, streak: 0, best: 0, minutes: 0, goals: 0, assists: 0, saves: 0, shots: 0, demos: 0, demoed: 0, touches: 0, score: 0, aerials: 0, aerialGoals: 0, hardest: 0, fastestGoal: 0, resets: 0, clears: 0, dodges: 0, kickoffs: 0, kickoffsWon: 0, bigPads: 0, smallPads: 0, dist: 0, superMin: 0, airMin: 0, possMin: 0, areas: zeroAreas(), recent: [] };
}

export function loadCareer(): Career {
  const def = blank();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (raw.v === 2) return { ...def, ...raw, lists: { ...def.lists, ...(raw.lists ?? {}) }, areas: { ...def.areas, ...(raw.areas ?? {}) }, recent: Array.isArray(raw.recent) ? raw.recent : [] };
    // (a career from before playlists: its one rating becomes 2v2's, the totals carry over)
    if (raw.v === 1) {
      const c = { ...def };
      for (const k of Object.keys(def) as (keyof Career)[]) if (typeof def[k] === 'number' && typeof raw[k] === 'number') (c as Record<string, unknown>)[k] = raw[k];
      c.v = 2;
      c.lists['2'] = { r: raw.rating ?? START, rd: Math.max(RD_MIN, RD0 - (raw.games ?? 0) * 25), games: raw.games ?? 0, wins: raw.wins ?? 0, losses: raw.losses ?? 0, peak: raw.peak ?? START, at: Date.now() };
      c.areas = { ...def.areas, ...(raw.areas ?? {}) };
      c.recent = (Array.isArray(raw.recent) ? raw.recent : []).map((m: Career['recent'][number]) => ({ ...m, list: '2', assists: m.assists ?? 0 }));
      return c;
    }
  } catch {
    /* unreadable: a fresh one */
  }
  return def;
}

function saveCareer(c: Career): void {
  const s = JSON.stringify(c);
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* private mode */
  }
  mirror(KEY, s);
}

/** the rank a rating sits in: seven tiers of three divisions, 75 points apiece from 300, Legend
 * past the top; `into` is how far through the division (0…1), `next` the one above */
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Elite', 'Master'];
export const TIER_COLORS = ['#c9814b', '#b8c2d0', '#f2c544', '#45d6c8', '#5aa8ff', '#b47bff', '#ff5a8a', '#ffe6a0'];
const DIVS = ['I', 'II', 'III'];
export function rank(r: number): { name: string; tier: number; div: number; into: number; color: string; next: string; toNext: number } {
  const k = Math.floor((r - 300) / 75);
  const top = TIERS.length * 3;
  if (k >= top) return { name: 'Legend', tier: TIERS.length, div: -1, into: 1, color: TIER_COLORS[TIERS.length], next: '', toNext: 0 };
  const kk = Math.max(0, k);
  const tier = Math.floor(kk / 3);
  const div = kk % 3;
  const into = k < 0 ? 0 : (r - 300 - kk * 75) / 75;
  const nk = kk + 1;
  const next = nk >= top ? 'Legend' : `${TIERS[Math.floor(nk / 3)]} ${DIVS[nk % 3]}`;
  return { name: `${TIERS[tier]} ${DIVS[div]}`, tier, div, into: Math.max(0, Math.min(1, into)), color: TIER_COLORS[tier], next, toNext: Math.max(1, Math.ceil(300 + nk * 75 - r)) };
}

/** a bot's skill (0…1) as a rating */
export const botRating = (skill: number) => Math.round(300 + skill * 1100);

/** your ratings for sending to the others in an online match: [1v1, 2v2, 3v3, 4v4, Heatseeker] */
export function myRatings(): number[] {
  const c = loadCareer();
  return (['1', '2', '3', '4', 'H'] as ListId[]).map((k) => Math.round(c.lists[k].r));
}

/** the best placed playlist, for the main page */
export function headline(c: Career): { list: ListId; rate: Rate } | null {
  const played = (Object.keys(c.lists) as ListId[]).filter((k) => c.lists[k].games > 0);
  if (!played.length) return null;
  // (a placed one before one in placements, then the highest)
  played.sort((a, b) => Number(c.lists[b].games >= PLACEMENTS) - Number(c.lists[a].games >= PLACEMENTS) || c.lists[b].r - c.lists[a].r);
  return { list: played[0], rate: c.lists[played[0]] };
}

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const Q = Math.LN10 / 400;
const gRD = (rd: number) => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));

/** the bigger team's size */
function teamSize(w: World): number {
  return Math.max(1, Math.min(4, Math.max(w.players.filter((p) => p.team === 0).length, w.players.filter((p) => p.team === 1).length)));
}

/** the playlist of a match: Heatseeker, or the bigger team's size */
export function listOf(w: World): ListId {
  if (w.heatOn) return 'H';
  return String(teamSize(w)) as ListId;
}

/**
 * Score the match: the skill areas, the overall performance, the new rating and a few tips. `w` at
 * the final whistle (or when you left), `me` your car, `tr` what was tracked. `abandoned`: you left
 * a match that was still on (counted as a loss).
 */
export function analyse(w: World, me: number, tr: Tracker, online: boolean, mvp: boolean, abandoned = false): MatchReport {
  const p = w.players[me];
  const st = { ...w.stats[me] };
  const team = p.team;
  const gf = w.score[team];
  const ga = w.score[1 - team];
  const won = !abandoned && gf > ga;
  const list = listOf(w);
  const size = teamSize(w);
  const minutes = Math.max(0.5, tr.t / 60);
  // (rates per five minutes; a short match isn't blown up past what a full one could show)
  const per5 = 5 / Math.max(2.5, minutes);
  const t = Math.max(1, tr.t);
  const pct = (v: number) => (v / t) * 100;
  const superPct = pct(tr.superT);
  const airPct = pct(tr.airT);
  const wallPct = pct(tr.wallT);
  const zeroPct = pct(tr.zeroT);
  const offPct = pct(tr.offT);
  const defPct = pct(tr.defT);
  const goalSidePct = pct(tr.goalSideT);
  const possPct = pct(tr.possT);
  const teamPossPct = pct(tr.ourPossT);
  const avgSpeed = tr.dist / t;
  const avgBoost = tr.boostT / t;
  const boostPerMin = tr.boostUsed / minutes;
  const shootPct = st.shots ? (st.goals / st.shots) * 100 : 0;
  // (a player's share of the work shrinks with the team: rates are judged per teammate)
  const share = size;
  const areas: Record<AreaId, number> = {
    attack: clamp(((st.goals * 3 + st.shots) * per5 * share * 100) / 30 + Math.min(20, shootPct * 0.2)),
    defence: clamp(((st.saves * 2.5 + tr.clears) * per5 * share * 100) / 22 + (ga === 0 ? 15 : 0)),
    positioning: clamp(goalSidePct * 0.75 + (100 - Math.abs(offPct - defPct)) * 0.25 - Math.max(0, defPct - 55) * 0.5),
    mechanics: clamp((tr.aerials * per5 * share * 100) / 18 + clamp((tr.hardest - 1800) / 30, 0, 35) + tr.resets * 12 + Math.min(15, ((tr.dodges * per5) / 30) * 15) + Math.min(10, wallPct)),
    speed: clamp(superPct * 1.7 + (avgSpeed / 1500) * 45),
    boost: clamp(((tr.smallPads * per5) / 24) * 45 + (100 - zeroPct) * 0.35 + Math.min(20, avgBoost * 0.4) - Math.max(0, pct(tr.fullT) - 30) * 0.4),
    // (alone in a 1v1, teamplay is owning the ball: possession and kickoffs)
    teamplay:
      size > 1
        ? clamp(((st.assists * 3 + st.touches * 0.25) * per5 * share * 100) / 40 + teamPossPct * 0.25 + (tr.kickoffs ? (tr.kickoffsWon / tr.kickoffs) * 15 : 0))
        : clamp(possPct * 1.1 + (tr.kickoffs ? (tr.kickoffsWon / tr.kickoffs) * 35 : 15)),
  };
  const perf = Math.round(areas.attack * 0.2 + areas.defence * 0.16 + areas.positioning * 0.14 + areas.mechanics * 0.12 + areas.speed * 0.1 + areas.boost * 0.1 + areas.teamplay * 0.18);

  // the rating: this playlist's, its uncertainty grown back a little for every day away
  const career = loadCareer();
  const rt = { ...career.lists[list] };
  const days = rt.at ? (Date.now() - rt.at) / 86400000 : 0;
  rt.rd = Math.min(RD0, Math.sqrt(rt.rd * rt.rd + 15 * 15 * days));
  // who you played with and against: bots by their skill, people by the ratings they sent, else as you
  const strength = (q: World['players'][number]) => (q.bot ? botRating(q.skill) : (q.rt?.[LIST_IX[list]] ?? rt.r));
  const others = w.players.filter((q, i) => i !== me);
  const mates = others.filter((q) => q.team === team);
  const opps = others.filter((q) => q.team !== team);
  const teamRating = Math.round((rt.r + mates.reduce((a, q) => a + strength(q), 0)) / (mates.length + 1));
  const oppRating = opps.length ? Math.round(opps.reduce((a, q) => a + strength(q), 0) / opps.length) : rt.r;
  // (bots' strength is known; people's less so)
  const oppRD = opps.some((q) => !q.bot) ? 160 : 70;
  // the result, nudged by the margin, blended with how you played
  const margin = Math.min(3, Math.abs(gf - ga));
  const result = won ? 0.88 + margin * 0.04 : abandoned ? 0 : 0.12 - margin * 0.04;
  const s = result * 0.82 + (perf / 100) * 0.18;
  // (your own rating counts for a share of your team's: the gap you're judged on is the teams')
  const gap = teamRating - oppRating;
  const g = gRD(oppRD);
  const E = 1 / (1 + 10 ** ((-g * gap) / 400));
  const d2 = 1 / (Q * Q * g * g * E * (1 - E));
  const denom = 1 / (rt.rd * rt.rd) + 1 / d2;
  let delta = (Q / denom) * g * (s - E);
  // (never more than 120 a match, and a win never costs you)
  delta = Math.max(-120, Math.min(120, delta));
  if (won) delta = Math.max(1, delta);
  if (!won) delta = Math.min(-1, delta);
  const before = Math.round(rt.r);
  const rating = Math.max(100, Math.round(rt.r + delta));
  const rd = Math.max(RD_MIN, Math.sqrt(1 / denom));
  const placement = rt.games + 1;

  // the tips: the weakest areas, each with what the numbers said
  const n = (v: number, one: string, many = one + 's') => `${v} ${v === 1 ? one : many}`;
  const tipFor: Record<AreaId, string> = {
    attack: st.shots === 0 ? 'No shots on goal: when the ball is in front of you, hit it at the net' : `${n(st.shots, 'shot')} for ${n(st.goals, 'goal')} (${Math.round(shootPct)}%): aim for the far corner, away from the keeper`,
    defence: st.saves === 0 ? `No saves${tr.clears ? ` (${n(tr.clears, 'clear')})` : ''}: when they attack, get back between the ball and your net first` : `${n(st.saves, 'save')}, ${n(tr.clears, 'clear')}: meet shots facing the ball, not chasing it`,
    positioning: `Goal side of the ball ${Math.round(goalSidePct)}% of the time: rotate back past your teammates before you challenge`,
    mechanics: tr.aerials === 0 ? 'No aerial touches: jump, tilt back and boost to meet the ball in the air' : `${n(tr.aerials, 'aerial touch', 'aerial touches')}, hardest hit ${Math.round(tr.hardest * 0.036)} km/h: flip into the ball for more power`,
    speed: `Supersonic ${Math.round(superPct)}% of the match: keep your momentum, land on your wheels and flip to stay fast`,
    boost: `${Math.round(zeroPct)}% on empty, ${n(tr.smallPads, 'small pad')}: drive through small pads on your way, don't detour for big ones`,
    teamplay: size > 1 && st.assists === 0 ? `No assists, ${Math.round(teamPossPct)}% team possession: pass it into the middle when a teammate is coming` : `You had the ball last ${Math.round(possPct)}% of the time${tr.kickoffs ? `, won ${tr.kickoffsWon} of ${tr.kickoffs} kickoffs` : ''}: follow up your team's plays and keep the ball moving`,
  };
  const tips = (Object.keys(areas) as AreaId[])
    .sort((a, b) => areas[a] - areas[b])
    .slice(0, 3)
    .map((a) => tipFor[a]);
  return { at: Date.now(), list, won, abandoned, gf, ga, minutes, online, mvp, st, aerials: tr.aerials, hardest: tr.hardest, superPct, airPct, wallPct, zeroPct, avgBoost, avgSpeed, boostPerMin, bigPads: tr.bigPads, smallPads: tr.smallPads, demoed: tr.demoed, resets: tr.resets, dodges: tr.dodges, clears: tr.clears, possPct, teamPossPct, offPct, defPct, goalSidePct, kickoffs: tr.kickoffs, kickoffsWon: tr.kickoffsWon, fastestGoal: tr.fastestGoal, aerialGoals: tr.aerialGoals, shootPct, areas, perf, before, rating, delta: rating - before, rd, placement, teamRating, oppRating, tips };
}

/** add a finished (or abandoned) match to the career, and keep it */
export function record(r: MatchReport, tr: Tracker): Career {
  const c = loadCareer();
  const L = c.lists[r.list];
  L.r = r.rating;
  L.rd = r.rd;
  L.games++;
  if (r.won) L.wins++;
  else L.losses++;
  L.peak = Math.max(L.peak, r.rating);
  L.at = r.at;
  c.games++;
  if (r.won) c.wins++;
  else c.losses++;
  if (r.abandoned) c.abandons++;
  c.streak = r.won ? Math.max(1, c.streak + 1) : Math.min(-1, c.streak - 1);
  c.best = Math.max(c.best, c.streak);
  if (r.mvp) c.mvps++;
  c.minutes += r.minutes;
  c.goals += r.st.goals;
  c.assists += r.st.assists;
  c.saves += r.st.saves;
  c.shots += r.st.shots;
  c.demos += r.st.demos;
  c.demoed += r.demoed;
  c.touches += r.st.touches;
  c.score += r.st.score;
  c.aerials += r.aerials;
  c.aerialGoals += r.aerialGoals;
  c.hardest = Math.max(c.hardest, r.hardest);
  c.fastestGoal = Math.max(c.fastestGoal, r.fastestGoal);
  c.resets += r.resets;
  c.clears += r.clears;
  c.dodges += r.dodges;
  c.kickoffs += r.kickoffs;
  c.kickoffsWon += r.kickoffsWon;
  c.bigPads += r.bigPads;
  c.smallPads += r.smallPads;
  c.dist += tr.dist;
  c.superMin += tr.superT / 60;
  c.airMin += tr.airT / 60;
  c.possMin += tr.possT / 60;
  // (the areas: a running average leaning on the recent matches; an abandoned one doesn't count)
  if (!r.abandoned) {
    const a = c.games === 1 ? 1 : 0.25;
    for (const id of Object.keys(c.areas) as AreaId[]) c.areas[id] = Math.round((c.areas[id] ?? r.areas[id]) * (1 - a) + r.areas[id] * a);
  }
  c.recent.unshift({ at: r.at, list: r.list, won: r.won, gf: r.gf, ga: r.ga, rating: r.rating, delta: r.delta, perf: r.perf, online: r.online, goals: r.st.goals, assists: r.st.assists, saves: r.st.saves, score: r.st.score, abandoned: r.abandoned || undefined, mvp: r.mvp || undefined });
  c.recent.length = Math.min(c.recent.length, 50);
  saveCareer(c);
  return c;
}
