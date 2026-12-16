/**
 * Mutators: a match's twists on the physics, picked on the Play screen or in a lobby. RocketSim runs
 * them (rs_set_mutators: gravity, the ball's bounce, its top speed, how hard a hit sends it) and the
 * ball's predictor here follows the same numbers (PHYS), so the bots, the shot check and the aerial
 * assist read the ball right. Unlimited boost is the world's own refill (MatchOpts.unlimitedBoost).
 */
export type GravityMut = 'normal' | 'low' | 'moon';
export type BallMut = 'normal' | 'bouncy' | 'fast';
export type BoostMut = 'normal' | 'unlimited';
export interface Mutators {
  gravity: GravityMut;
  ball: BallMut;
  boost: BoostMut;
}

export const NO_MUT: Mutators = { gravity: 'normal', ball: 'normal', boost: 'normal' };

/** gravity as a share of the real game's 650 uu/s² */
export const MUT_GRAVITY: Record<GravityMut, number> = { normal: 1, low: 0.5, moon: 0.22 };
/** e: restitution off the arena; max: top speed (uu/s); hit: a car's hit, scaled */
export const MUT_BALL: Record<BallMut, { e: number; max: number; hit: number }> = {
  normal: { e: 0.6, max: 6000, hit: 1 },
  bouncy: { e: 0.88, max: 6000, hit: 1 },
  fast: { e: 0.6, max: 9000, hit: 1.6 },
};

export const MUT_LABEL = {
  gravity: { normal: 'Normal', low: 'Low', moon: 'Moon' } as Record<GravityMut, string>,
  ball: { normal: 'Normal', bouncy: 'Bouncy', fast: 'Rocket' } as Record<BallMut, string>,
  boost: { normal: 'Normal', unlimited: 'Unlimited' } as Record<BoostMut, string>,
};

/** whatever came in (a save, a lobby message), as mutators: anything unknown is the normal rule */
export function asMut(v: unknown): Mutators {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const pick = <T extends string>(x: unknown, ok: Record<T, unknown>, d: T): T => (typeof x === 'string' && x in ok ? (x as T) : d);
  return {
    gravity: pick(o.gravity, MUT_GRAVITY, 'normal'),
    ball: pick(o.ball, MUT_BALL, 'normal'),
    boost: pick(o.boost, MUT_LABEL.boost, 'normal'),
  };
}

export const isNoMut = (m: Mutators) => m.gravity === 'normal' && m.ball === 'normal' && m.boost === 'normal';

/** the mutators in a few words ('' for none): "Moon gravity · Bouncy ball · Unlimited boost" */
export function mutText(m: Mutators): string {
  const t: string[] = [];
  if (m.gravity !== 'normal') t.push(`${MUT_LABEL.gravity[m.gravity]} gravity`);
  if (m.ball !== 'normal') t.push(`${MUT_LABEL.ball[m.ball]} ball`);
  if (m.boost !== 'normal') t.push(`${MUT_LABEL.boost[m.boost]} boost`);
  return t.join(' · ');
}

/** the physics the predictor runs on (the match's, set by World.start) */
export const PHYS = { G: 650, E: 0.6, MAX: 6000 };

export function applyMut(m: Mutators): void {
  PHYS.G = 650 * MUT_GRAVITY[m.gravity];
  PHYS.E = MUT_BALL[m.ball].e;
  PHYS.MAX = MUT_BALL[m.ball].max;
}
