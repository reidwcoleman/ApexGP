// Muddy Sunday: opponents that keep pace. A level up to 1 is remembered between games; it moves after each one, and
// inside a game it leans a little towards whoever is behind. No DOM.
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const START = 0.25;
/** as gentle as it gets: below the easiest fixed setting, for someone new to football */
export const LOW = -0.35;
/** what the level is right now, with the score as it stands (mine minus theirs) and how far through we are */
export const pace = (level: number, lead: number, far: number) => clamp(level + clamp(lead, -21, 21) * 0.011 * (0.5 + far * 0.5), LOW, 1);
/** the level to start the next game at */
export function learn(level: number, lead: number, simmed = false): number { if (simmed) return level; const big = Math.min(28, Math.abs(lead)); return clamp(level + (lead > 0 ? 0.03 + big * 0.002 : lead < 0 ? -0.085 - big * 0.004 : 0), LOW, 1); }
export const word = (v: number) => (v < 0.2 ? 'Gentle' : v < 0.42 ? 'Steady' : v < 0.65 ? 'Fair' : v < 0.85 ? 'Tough' : 'Mean');
