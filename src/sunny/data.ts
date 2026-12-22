/** Sunny Side Down: what everything is called and what it does. Nothing in here knows about the picture. */
export interface V3 { x: number; y: number; z: number }
export type GunId = 'spudder' | 'mill' | 'popper' | 'skewer' | 'corker' | 'triple' | 'jammer' | 'snapper';
export interface Gun {
  id: GunId; name: string; kind: string; line: string;
  dmg: number; rpm: number; mag: number; spare: number; reload: number; auto: boolean;
  /** half the cone, radians: from the hip, aimed; and what each shot adds */
  hip: number; ads: number; bloom: number; pellets: number;
  /** full damage up to here, `far` of it from `fade` on */
  near: number; fade: number; far: number; crown: number;
  kick: number; zoom: number; walk: number; muzzle: [number, number, number];
  burst?: number;
  lob?: { v: number; up: number; r: number };
}
const g = (o: Gun) => o;
export const GUNS: Record<GunId, Gun> = {
  spudder: g({ id: 'spudder', name: 'Spudder', kind: 'All-rounder', line: 'Potatoes, quickly. Good at everything.', dmg: 17, rpm: 540, mag: 26, spare: 104, reload: 1.9, auto: true, hip: 0.03, ads: 0.009, bloom: 0.004, pellets: 1, near: 18, fade: 40, far: 0.6, crown: 1.5, kick: 0.011, zoom: 1.35, walk: 1, muzzle: [0, 0.1, -1.06] }),
  mill: g({ id: 'mill', name: 'Pepper Mill', kind: 'Fast and close', line: 'Seasons everyone within reach.', dmg: 10, rpm: 950, mag: 42, spare: 168, reload: 1.7, auto: true, hip: 0.042, ads: 0.022, bloom: 0.0025, pellets: 1, near: 10, fade: 26, far: 0.45, crown: 1.4, kick: 0.006, zoom: 1.2, walk: 1.08, muzzle: [0, 0.09, -1.02] }),
  popper: g({ id: 'popper', name: 'Matinee', kind: 'Up close', line: 'Popcorn, both barrels.', dmg: 13, rpm: 78, mag: 5, spare: 25, reload: 2.2, auto: false, hip: 0.075, ads: 0.06, bloom: 0, pellets: 9, near: 6, fade: 17, far: 0.2, crown: 1.2, kick: 0.05, zoom: 1.12, walk: 1, muzzle: [0, 0.13, -0.98] }),
  skewer: g({ id: 'skewer', name: 'Long Skewer', kind: 'Far away', line: 'One stick, one scope, one chance.', dmg: 78, rpm: 48, mag: 4, spare: 20, reload: 2.5, auto: false, hip: 0.08, ads: 0.0004, bloom: 0, pellets: 1, near: 90, fade: 120, far: 1, crown: 1.6, kick: 0.06, zoom: 3.6, walk: 0.92, muzzle: [0, 0.1, -1.76] }),
  corker: g({ id: 'corker', name: 'Corker', kind: 'Steady hands', line: 'One pop at a time. Three make a mess.', dmg: 38, rpm: 230, mag: 9, spare: 45, reload: 1.8, auto: false, hip: 0.026, ads: 0.003, bloom: 0.011, pellets: 1, near: 30, fade: 60, far: 0.75, crown: 1.6, kick: 0.024, zoom: 1.9, walk: 0.98, muzzle: [0, 0.09, -1.06] }),
  jammer: g({ id: 'jammer', name: 'Jam Session', kind: 'Splash', line: 'Lobs whole jars. The floor stays sticky.', dmg: 80, rpm: 52, mag: 3, spare: 12, reload: 2.7, auto: false, hip: 0.012, ads: 0.006, bloom: 0, pellets: 1, near: 0, fade: 0, far: 1, crown: 1, kick: 0.05, zoom: 1.15, walk: 0.94, muzzle: [0, 0.12, -1.04], lob: { v: 24, up: 1.6, r: 2.9 } }),
  triple: g({ id: 'triple', name: 'Triple Toast', kind: 'Bursts', line: 'Three slices a pull. Land them all.', dmg: 21, rpm: 150, mag: 24, spare: 96, reload: 2, auto: false, burst: 3, hip: 0.026, ads: 0.006, bloom: 0.004, pellets: 1, near: 22, fade: 46, far: 0.65, crown: 1.5, kick: 0.012, zoom: 1.6, walk: 1, muzzle: [0, 0.09, -0.98] }),
  snapper: g({ id: 'snapper', name: 'Snapper', kind: 'Sidearm', line: 'A clothes peg with a grudge.', dmg: 21, rpm: 330, mag: 12, spare: 999, reload: 1.1, auto: false, hip: 0.02, ads: 0.008, bloom: 0.006, pellets: 1, near: 14, fade: 34, far: 0.55, crown: 1.5, kick: 0.014, zoom: 1.25, walk: 1.06, muzzle: [0, 0.09, -0.42] }),
};
export const PRIMARIES: GunId[] = ['spudder', 'mill', 'popper', 'skewer', 'corker', 'triple', 'jammer'];
export const CHILLI = { dmg: 115, r: 4.6, fuse: 1.7, v: 17, up: 4, carry: 2, most: 3 };
export const SPOON = { dmg: 55, reach: 2.1, every: 0.65 };

export type ModeId = 'ffa' | 'teams' | 'pan' | 'nest';
/** goal 0: it never ends. The others go round by round, without stopping */
export const MODES: Record<ModeId, { id: ModeId; name: string; line: string; teams: boolean; goal: number; size: number }> = {
  ffa: { id: 'ffa', name: 'Free for All', line: 'Every egg for itself', teams: false, goal: 0, size: 12 },
  teams: { id: 'teams', name: 'Two Baskets', line: 'Orange against blue', teams: true, goal: 0, size: 14 },
  pan: { id: 'pan', name: 'Hot Pan', line: 'Only the side with the golden pan can score', teams: true, goal: 20, size: 14 },
  nest: { id: 'nest', name: 'King of the Nest', line: 'Stand on the nest to claim it. Then it moves', teams: true, goal: 5, size: 14 },
};
/** every fifth egg in a row, without being cracked oneself */
export type Perk = 'shell' | 'hands' | 'double';
export const PERKS: { id: Perk; name: string; line: string }[] = [{ id: 'shell', name: 'Hard-boiled', line: '100 extra health' }, { id: 'hands', name: 'Hot hands', line: 'Faster shooting and reloading for 20 seconds' }, { id: 'double', name: 'Double yolk', line: 'Twice the crumbs until you crack' }];
export const TEAMS = [{ name: 'Orange', color: '#f0862a' }, { name: 'Blue', color: '#4a7fe0' }];
export type Level = 'soft' | 'medium' | 'hard';
export const LEVELS: Record<Level, { name: string; react: number; err: number; turn: number; burst: number }> = {
  soft: { name: 'Soft-boiled', react: 0.75, err: 0.115, turn: 4.5, burst: 0.45 },
  medium: { name: 'Medium', react: 0.45, err: 0.062, turn: 7, burst: 0.7 },
  hard: { name: 'Hard-boiled', react: 0.24, err: 0.03, turn: 11, burst: 0.95 },
};
export const BOTS = ['Benedict', 'Florentine', 'Omelia', 'Huevo', 'Frittata', 'Meringue', 'Custard', 'Quichely', 'Nogbert', 'Souffle', 'Dippy', 'Soldier Sam', 'Speckles', 'Poachy', 'Albumen Al', 'Dozen Dan', 'Clutch', 'Tamago', 'Shakshuka', 'Bantam', 'Yolanda', 'Eggward', 'Shelly B', 'Ovidio'];

export interface Look { hat: string; color: string; pattern: string; boots: string }
export const COLORS: [string, string, number][] = [['Farmhouse', '#f3dcc0', 1], ['Snow', '#faf6ee', 1], ['Duck egg', '#b9dcd6', 1], ['Speckled hen', '#d9a679', 1], ['Butter', '#f7d774', 2], ['Rhubarb', '#f2a3b1', 3], ['Pistachio', '#b8d68c', 4], ['Lilac', '#c9b3e6', 6], ['Paprika', '#e0633f', 8], ['Ocean', '#5b9bd0', 10], ['Burnt toast', '#6b4a3a', 13], ['Midnight', '#3a3f63', 16]];
export const PATTERNS: [string, string, number][] = [['Plain', 'plain', 1], ['Freckles', 'freckles', 1], ['Stripes', 'stripes', 2], ['Dots', 'dots', 3], ['Zigzag', 'zigzag', 5], ['Gingham', 'gingham', 7], ['Daisies', 'daisies', 9], ['Hearts', 'hearts', 11], ['Waves', 'waves', 14], ['Terrazzo', 'terrazzo', 17], ['Gold leaf', 'gold', 20], ['Smile', 's_smile', 2], ['Star', 's_star', 2], ['Bolt', 's_bolt', 3], ['Heart', 's_heart', 3], ['Target', 's_target', 4], ['Paw', 's_paw', 5], ['Cross eyes', 's_dizzy', 6], ['Number one', 's_one', 8], ['Flame', 's_flame', 9], ['Fried egg', 's_fried', 12]];
export const HATS: [string, string, number][] = [['No hat', '', 1], ['Bobble hat', 'hat_bobble', 1], ['Bucket hat', 'hat_bucket', 2], ['Party hat', 'hat_party', 3], ['Sprout', 'hat_leaf', 4], ['Paper boat', 'hat_boat', 5], ['Chef', 'hat_chef', 6], ['Flowerpot', 'hat_pot', 8], ['Propeller cap', 'hat_prop', 10], ['Road cone', 'hat_cone', 12], ['Horned helmet', 'hat_viking', 14], ['Rubber duck', 'hat_ducky', 16], ['Top hat', 'hat_top', 18], ['Crown', 'hat_crown', 22]];
export const BOOTS: [string, string, number][] = [['Red', '#d8432f', 1], ['Mustard', '#e6a628', 1], ['Navy', '#2f4a78', 2], ['Moss', '#5f8a4c', 4], ['Pink', '#ee86a4', 7], ['Black', '#2d2a32', 9], ['Gold', '#e8b93c', 19]];
export const cleanLook = (l: Partial<Look> | undefined): Look => ({
  hat: HATS.some((h) => h[1] === l?.hat) ? l!.hat! : '', color: COLORS.some((c) => c[1] === l?.color) ? l!.color! : COLORS[0][1],
  pattern: PATTERNS.some((p) => p[1] === l?.pattern) ? l!.pattern! : 'plain', boots: BOOTS.some((b) => b[1] === l?.boots) ? l!.boots! : BOOTS[0][1],
});
/** points it takes to get from this level to the next */
export const need = (lv: number) => 400 + lv * 150;
/** what a hat or a shell costs in crumbs, by where it stands in its row */
export const price = (tier: number) => (tier <= 1 ? 0 : 40 + tier * 45);
export type Deed = 'crack' | 'crown' | 'five' | 'spoon' | 'chilli' | GunId;
/** three things to do today, the same three for everyone; each is worth 150 crumbs */
export function goals(day: number): { what: Deed; n: number; text: string }[] {
  const g = PRIMARIES[day % PRIMARIES.length], h = PRIMARIES[(day * 3 + 2) % PRIMARIES.length], a = [{ what: 'crack' as Deed, n: 20, text: 'Crack 20 eggs' }, { what: 'crown' as Deed, n: 6, text: 'Crack 6 with a headshot' }, { what: 'five' as Deed, n: 2, text: 'Get 2 streaks of five' }, { what: 'spoon' as Deed, n: 2, text: 'Crack 2 with the spoon' }, { what: 'chilli' as Deed, n: 3, text: 'Crack 3 with chillies' }];
  return [a[day % a.length], { what: g, n: 8, text: `Crack 8 with the ${GUNS[g].name}` }, g === h ? a[(day + 2) % a.length] : { what: h, n: 5, text: `Crack 5 with the ${GUNS[h].name}` }];
}
export const REWARD = 150;
