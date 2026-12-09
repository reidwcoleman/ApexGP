import type { Stats, WEvent, World } from './sim/world.ts';

/**
 * Your career: every match you finish is analysed (what you did on the ball and off it, how fast,
 * how high, how you used your boost), rated against who you played, and added to totals kept on
 * this computer. The rating is an Elo-style skill number: a win against stronger opposition moves it
 * most, and how well you played (against what's typical for a match that long) nudges it either way.
 */

/** one match's physical numbers for your car, gathered while it's played */
export class Tracker {
  t = 0;
  superT = 0;
  airT = 0;
  wallT = 0;
  zeroT = 0;
  dist = 0;
  boostUsed = 0;
  bigPads = 0;
  smallPads = 0;
  aerials = 0;
  hardest = 0;
  demoed = 0;
  resets = 0;
  private lastBoost = -1;
  private lastHitAt = -1;

  /** a tick of play (dt seconds) for car `me` */
  tick(w: World, me: number, dt: number): void {
    const c = w.cars[me];
    if (!c || w.phase !== 'play') return;
    this.t += dt;
    if (!c.alive) return;
    const sp = c.vel.len();
    this.dist += sp * dt;
    if (sp > 2200) this.superT += dt;
    if (!c.onGround) this.airT += dt;
    else if (c.surfaceN.z < 0.7) this.wallT += dt;
    if (c.boost < 1) this.zeroT += dt;
    const b = w.devBoost ? w.devBoost(me) : c.boost;
    if (this.lastBoost >= 0 && b < this.lastBoost) this.boostUsed += this.lastBoost - b;
    this.lastBoost = b;
  }

  event(e: WEvent, w: World, me: number): void {
    if (me < 0) return;
    if (e.t === 'hit' && e.car === me) {
      // (one touch is several ticks of contact: count it once)
      if (w.tick - this.lastHitAt > 12) {
        const c = w.cars[me];
        if (c && !c.onGround && w.ball.pos.z > 300) this.aerials++;
      }
      this.lastHitAt = w.tick;
      this.hardest = Math.max(this.hardest, w.ball.vel.len());
    } else if (e.t === 'pad' && e.car === me) {
      if (e.pad >= 0 && PAD_BIG(e.pad)) this.bigPads++;
      else this.smallPads++;
    } else if (e.t === 'demo' && e.car === me) this.demoed++;
    else if (e.t === 'reset' && e.car === me) this.resets++;
  }
}

/** set by the game: whether pad k is a big one */
let PAD_BIG: (k: number) => boolean = () => false;
export function setPadKind(f: (k: number) => boolean): void {
  PAD_BIG = f;
}

export interface MatchReport {
  at: number;
  won: boolean;
  /** goals for, against */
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
  avgSpeed: number;
  boostPerMin: number;
  bigPads: number;
  smallPads: number;
  demoed: number;
  resets: number;
  /** the skill areas, 0…100 */
  areas: Record<AreaId, number>;
  /** this match's overall performance, 0…100 */
  perf: number;
  rating: number;
  delta: number;
  oppRating: number;
  tips: string[];
}

export type AreaId = 'attack' | 'defence' | 'mechanics' | 'speed' | 'boost' | 'teamplay';
export const AREAS: { id: AreaId; name: string }[] = [
  { id: 'attack', name: 'Attack' },
  { id: 'defence', name: 'Defence' },
  { id: 'mechanics', name: 'Mechanics' },
  { id: 'speed', name: 'Speed' },
  { id: 'boost', name: 'Boost use' },
  { id: 'teamplay', name: 'Teamplay' },
];

export interface Career {
  v: 1;
  rating: number;
  peak: number;
  games: number;
  wins: number;
  losses: number;
  mvps: number;
  streak: number;
  best: number;
  minutes: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demos: number;
  touches: number;
  score: number;
  aerials: number;
  hardest: number;
  resets: number;
  dist: number;
  superMin: number;
  areas: Record<AreaId, number>;
  recent: { at: number; won: boolean; gf: number; ga: number; rating: number; delta: number; perf: number; online: boolean; goals: number; saves: number; score: number }[];
}

const KEY = 'boostball.career';
const START = 700;

const zeroAreas = (): Record<AreaId, number> => ({ attack: 0, defence: 0, mechanics: 0, speed: 0, boost: 0, teamplay: 0 });

export function loadCareer(): Career {
  const def: Career = { v: 1, rating: START, peak: START, games: 0, wins: 0, losses: 0, mvps: 0, streak: 0, best: 0, minutes: 0, goals: 0, assists: 0, saves: 0, shots: 0, demos: 0, touches: 0, score: 0, aerials: 0, hardest: 0, resets: 0, dist: 0, superMin: 0, areas: zeroAreas(), recent: [] };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...def, ...raw, areas: { ...def.areas, ...(raw.areas ?? {}) }, recent: Array.isArray(raw.recent) ? raw.recent : [] };
  } catch {
    return def;
  }
}

function saveCareer(c: Career): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* private mode */
  }
}

/** the rank a rating sits in: seven tiers of three divisions, 75 points apiece from 300, Legend
 * past the top; `into` is how far through the division (0…1) */
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Elite', 'Master'];
export const TIER_COLORS = ['#c07a45', '#b8c2d0', '#f2c544', '#45d6c8', '#5aa8ff', '#b47bff', '#ff5a8a', '#ffe6a0'];
export function rank(r: number): { name: string; tier: number; div: number; into: number; color: string } {
  const k = Math.floor((r - 300) / 75);
  if (k >= TIERS.length * 3) return { name: 'Legend', tier: TIERS.length, div: 0, into: 1, color: TIER_COLORS[TIERS.length] };
  const kk = Math.max(0, k);
  const tier = Math.floor(kk / 3);
  const div = kk % 3;
  const into = k < 0 ? 0 : (r - 300 - kk * 75) / 75;
  return { name: `${TIERS[tier]} ${['I', 'II', 'III'][div]}`, tier, div, into: Math.max(0, Math.min(1, into)), color: TIER_COLORS[tier] };
}

/** a bot's skill (0…1) as a rating */
export const botRating = (skill: number) => Math.round(300 + skill * 1100);

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));

/**
 * Score the match: the skill areas, the overall performance, the new rating and a few tips. `w`
 * at the final whistle, `me` your car, `tr` what was tracked.
 */
export function analyse(w: World, me: number, tr: Tracker, online: boolean, mvp: boolean): MatchReport {
  const p = w.players[me];
  const st = { ...w.stats[me] };
  const team = p.team;
  const gf = w.score[team];
  const ga = w.score[1 - team];
  const won = gf > ga;
  const minutes = Math.max(0.5, tr.t / 60);
  const per5 = 5 / minutes;
  const t = Math.max(1, tr.t);
  const superPct = (tr.superT / t) * 100;
  const airPct = (tr.airT / t) * 100;
  const wallPct = (tr.wallT / t) * 100;
  const zeroPct = (tr.zeroT / t) * 100;
  const avgSpeed = tr.dist / t;
  const boostPerMin = tr.boostUsed / minutes;
  const mates = w.players.filter((q, i) => q.team === team && i !== me).length;
  const areas: Record<AreaId, number> = {
    attack: clamp(((st.goals * 3 + st.shots) * per5 * 100) / 12),
    defence: clamp((st.saves * 2.2 * per5 * 100) / 6 + (ga === 0 ? 20 : 0)),
    mechanics: clamp((tr.aerials * per5 * 100) / 7 + clamp((tr.hardest - 1800) / 30, 0, 45) + tr.resets * 15),
    speed: clamp(superPct * 1.8 + (avgSpeed / 1500) * 45),
    boost: clamp((tr.smallPads * per5 * 100) / 45 + (100 - zeroPct) * 0.4 - Math.max(0, boostPerMin - 220) * 0.1),
    teamplay: clamp(((st.assists * 3 + st.touches * 0.2) * per5 * 100) / (mates ? 14 : 18) + (won ? 8 : 0)),
  };
  const perf = Math.round(areas.attack * 0.24 + areas.defence * 0.18 + areas.mechanics * 0.14 + areas.speed * 0.12 + areas.boost * 0.12 + areas.teamplay * 0.2);
  // who you played: bots by their skill, people (whose ratings we can't see) as your equal
  const career = loadCareer();
  const opps = w.players.filter((q) => q.team !== team);
  const oppRating = opps.length ? Math.round(opps.reduce((a, q) => a + (q.bot ? botRating(q.skill) : career.rating), 0) / opps.length) : career.rating;
  const expect = 1 / (1 + 10 ** ((oppRating - career.rating) / 400));
  const margin = Math.min(3, Math.abs(gf - ga));
  const actual = won ? 0.85 + margin * 0.05 : 0.15 - margin * 0.05;
  const k = career.games < 10 ? 60 : career.games < 30 ? 40 : 28;
  const delta = Math.round(k * (actual - expect) + clamp((perf - 50) / 5, -8, 8));
  const rating = Math.max(100, career.rating + delta);
  // the tips: the weakest areas, each with what the numbers said
  const tipFor: Record<AreaId, string> = {
    attack: st.shots === 0 ? 'No shots on goal this match: when the ball is in front of you, hit it at the net' : `${st.shots} shot${st.shots === 1 ? '' : 's'} for ${st.goals} goal${st.goals === 1 ? '' : 's'}: aim for the corners, away from the keeper`,
    defence: st.saves === 0 ? 'No saves: when they attack, get back between the ball and your net first' : `${st.saves} save${st.saves === 1 ? '' : 's'}: rotate back sooner so you meet shots facing the ball`,
    mechanics: tr.aerials === 0 ? 'No aerial touches: jump, tilt back and boost to meet the ball in the air' : `${tr.aerials} aerial touch${tr.aerials === 1 ? '' : 'es'}, hardest hit ${Math.round(tr.hardest * 0.036)} km/h: flip into the ball for more power`,
    speed: `Supersonic ${Math.round(superPct)}% of the match: keep your momentum, land on your wheels and wavedash or flip to stay fast`,
    boost: `${Math.round(zeroPct)}% of the match on empty, ${tr.smallPads} small pad${tr.smallPads === 1 ? '' : 's'}: drive through small pads on your way, don't detour for the big ones`,
    teamplay: st.assists === 0 && mates ? 'No assists: pass it into the middle when a teammate is coming' : `${st.touches} touches: stay involved, follow up your teammates' plays`,
  };
  const tips = (Object.keys(areas) as AreaId[])
    .sort((a, b) => areas[a] - areas[b])
    .slice(0, 3)
    .map((a) => tipFor[a]);
  return { at: Date.now(), won, gf, ga, minutes, online, mvp, st, aerials: tr.aerials, hardest: tr.hardest, superPct, airPct, wallPct, zeroPct, avgSpeed, boostPerMin, bigPads: tr.bigPads, smallPads: tr.smallPads, demoed: tr.demoed, resets: tr.resets, areas, perf, rating, delta, oppRating, tips };
}

/** add a finished match to the career (and keep it) */
export function record(r: MatchReport, tr: Tracker): Career {
  const c = loadCareer();
  c.games++;
  if (r.won) c.wins++;
  else c.losses++;
  c.streak = r.won ? Math.max(1, c.streak + 1) : Math.min(-1, c.streak - 1);
  c.best = Math.max(c.best, c.streak);
  if (r.mvp) c.mvps++;
  c.minutes += r.minutes;
  c.goals += r.st.goals;
  c.assists += r.st.assists;
  c.saves += r.st.saves;
  c.shots += r.st.shots;
  c.demos += r.st.demos;
  c.touches += r.st.touches;
  c.score += r.st.score;
  c.aerials += r.aerials;
  c.hardest = Math.max(c.hardest, r.hardest);
  c.resets += r.resets;
  c.dist += tr.dist;
  c.superMin += tr.superT / 60;
  // (the areas: a running average leaning on the recent matches)
  const a = c.games === 1 ? 1 : 0.25;
  for (const id of Object.keys(c.areas) as AreaId[]) c.areas[id] = Math.round(c.areas[id] * (1 - a) + r.areas[id] * a);
  c.rating = r.rating;
  c.peak = Math.max(c.peak, r.rating);
  c.recent.unshift({ at: r.at, won: r.won, gf: r.gf, ga: r.ga, rating: r.rating, delta: r.delta, perf: r.perf, online: r.online, goals: r.st.goals, saves: r.st.saves, score: r.st.score });
  c.recent.length = Math.min(c.recent.length, 30);
  saveCareer(c);
  return c;
}
