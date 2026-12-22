/** Sunny Side Down: what everything is called and what it does. Nothing in here knows about the picture. */
export interface V3 { x: number; y: number; z: number }
export type GunId = 'spudder' | 'mill' | 'popper' | 'skewer' | 'corker' | 'triple' | 'jammer' | 'snapper';
export interface Gun {
  id: GunId; name: string; kind: string; line: string;
  dmg: number; rpm: number; mag: number; spare: number; reload: number; auto: boolean;
  /** half the cone, radians: from the hip, aimed; and what each shot adds */
  hip: number; ads: number; bloom: number; pellets: number;
  /** full damage up to here, `far` of it from `fade` on */
  near: number; fade: number; far: number;
  kick: number; zoom: number; walk: number; muzzle: [number, number, number];
  burst?: number;
  lob?: { v: number; up: number; r: number };
}
const g = (o: Gun) => o;
export const GUNS: Record<GunId, Gun> = {
  spudder: g({ id: 'spudder', name: 'Spudder', kind: 'All-rounder', line: 'Potatoes, quickly. Good at everything.', dmg: 29, rpm: 570, mag: 30, spare: 240, reload: 1.8, auto: true, hip: 0.028, ads: 0.009, bloom: 0.0045, pellets: 1, near: 16, fade: 42, far: 0.55, kick: 0.011, zoom: 1.35, walk: 1, muzzle: [0, 0.1, -1.06] }),
  mill: g({ id: 'mill', name: 'Pepper Mill', kind: 'Fast and close', line: 'A big mill and a heavy hand. Run right at them.', dmg: 21, rpm: 900, mag: 40, spare: 200, reload: 2, auto: true, hip: 0.04, ads: 0.024, bloom: 0.0025, pellets: 1, near: 8, fade: 24, far: 0.35, kick: 0.006, zoom: 1.2, walk: 1.08, muzzle: [0, 0.09, -1.02] }),
  popper: g({ id: 'popper', name: 'Matinee', kind: 'Up close', line: 'Two barrels of popcorn. One is enough up close.', dmg: 10, rpm: 200, mag: 2, spare: 24, reload: 1.7, auto: false, hip: 0.085, ads: 0.066, bloom: 0, pellets: 17, near: 5, fade: 15, far: 0.12, kick: 0.05, zoom: 1.12, walk: 1, muzzle: [0, 0.13, -0.98] }),
  skewer: g({ id: 'skewer', name: 'Long Skewer', kind: 'Far away', line: 'One stick at a time. Stand still, hit the middle.', dmg: 165, rpm: 60, mag: 1, spare: 14, reload: 1.65, auto: false, hip: 0.08, ads: 0.0004, bloom: 0, pellets: 1, near: 90, fade: 120, far: 1, kick: 0.06, zoom: 3.6, walk: 0.92, muzzle: [0, 0.1, -1.76] }),
  corker: g({ id: 'corker', name: 'Corker', kind: 'Steady hands', line: 'One pop at a time. Two in the middle will do.', dmg: 66, rpm: 250, mag: 15, spare: 60, reload: 1.9, auto: false, hip: 0.026, ads: 0.003, bloom: 0.013, pellets: 1, near: 30, fade: 60, far: 0.75, kick: 0.024, zoom: 1.9, walk: 0.98, muzzle: [0, 0.09, -1.06] }),
  jammer: g({ id: 'jammer', name: 'Jam Session', kind: 'Splash', line: 'Lobs whole jars. The floor stays sticky.', dmg: 140, rpm: 60, mag: 1, spare: 6, reload: 1.5, auto: false, hip: 0.012, ads: 0.006, bloom: 0, pellets: 1, near: 0, fade: 0, far: 1, kick: 0.05, zoom: 1.15, walk: 0.94, muzzle: [0, 0.12, -1.04], lob: { v: 24, up: 1.6, r: 2.9 } }),
  triple: g({ id: 'triple', name: 'Triple Toast', kind: 'Bursts', line: 'Three slices a pull. Land them all.', dmg: 35, rpm: 135, mag: 24, spare: 150, reload: 1.9, auto: false, burst: 3, hip: 0.026, ads: 0.006, bloom: 0.004, pellets: 1, near: 22, fade: 46, far: 0.65, kick: 0.012, zoom: 1.6, walk: 1, muzzle: [0, 0.09, -0.98] }),
  snapper: g({ id: 'snapper', name: 'Snapper', kind: 'Sidearm', line: 'A clothes peg with a grudge.', dmg: 26, rpm: 320, mag: 15, spare: 999, reload: 1.1, auto: false, hip: 0.02, ads: 0.008, bloom: 0.006, pellets: 1, near: 12, fade: 32, far: 0.55, kick: 0.014, zoom: 1.25, walk: 1.06, muzzle: [0, 0.09, -0.42] }),
};
export const PRIMARIES: GunId[] = ['spudder', 'mill', 'popper', 'skewer', 'corker', 'triple', 'jammer'];
export const CHILLI = { dmg: 115, r: 4.6, fuse: 1.7, v: 17, up: 4, carry: 1, most: 3 };
/** a shot through the very middle does all of its damage, one that only grazes the shell this much of it */
export const EDGE = 0.4;
export const SPOON = { dmg: 55, reach: 2.1, every: 0.65 };

export type ModeId = 'ffa' | 'teams' | 'pan' | 'nest';
/** goal 0: it never ends. The others go round by round, without stopping */
export const MODES: Record<ModeId, { id: ModeId; name: string; line: string; teams: boolean; goal: number; size: number }> = {
  ffa: { id: 'ffa', name: 'Free for All', line: 'Every egg for itself', teams: false, goal: 0, size: 12 },
  teams: { id: 'teams', name: 'Two Baskets', line: 'Orange against blue', teams: true, goal: 0, size: 14 },
  pan: { id: 'pan', name: 'Hot Pan', line: 'Only the side with the golden pan can score', teams: true, goal: 20, size: 14 },
  nest: { id: 'nest', name: 'King of the Nest', line: 'Stand on the nest to claim it. Then it moves', teams: true, goal: 5, size: 14 },
};
/** every fifth egg in a row without being cracked oneself, one after the other, and round again */
export type Perk = 'shell' | 'mash' | 'full' | 'hands' | 'double';
export const PERKS: { id: Perk; name: string; line: string }[] = [{ id: 'shell', name: 'Hard-boiled', line: '100 extra health' }, { id: 'mash', name: 'Egg beater', line: 'Twice the damage until you crack' }, { id: 'full', name: 'Second helping', line: 'Every magazine full, and three chillies' }, { id: 'hands', name: 'Hot hands', line: 'Faster shooting and reloading for 20 seconds' }, { id: 'double', name: 'Double yolk', line: 'Twice the crumbs until you crack' }];
/** what whoever opened a private match may change about it */
export interface Rules { pull: number; dmg: number; heal: number; /** the guns that may be used, a bit each */ guns: number }
export const PLAIN: Rules = { pull: 1, dmg: 1, heal: 1, guns: 127 };
const lim = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : 1);
export const cleanRules = (r: Partial<Rules> | undefined): Rules => ({ pull: lim(r?.pull, 0.25, 1.5), dmg: lim(r?.dmg, 0.25, 3), heal: lim(r?.heal, 0, 4), guns: Number(r?.guns) & 127 || 127 });
/** who fills the places nobody has taken in a match among friends */
export type Crew = 'none' | 'few' | 'full';
export const CREWS: Record<Crew, { name: string; n: number }> = { none: { name: 'No bots', n: 0 }, few: { name: 'A few bots', n: 4 }, full: { name: 'Lots', n: 99 } };
/** things to say without typing: strangers meet here, and many of them are children */
export const SAYINGS = ['Good game!', 'Nice shot!', 'Hello!', 'Follow me', 'Help!', 'On my way', 'Oops, sorry', 'That was close'];
export const TEAMS = [{ name: 'Orange', color: '#f0862a' }, { name: 'Blue', color: '#4a7fe0' }];
export type Level = 'auto' | 'soft' | 'medium' | 'hard';
/** how good the bots are, 0 to 1; auto (-1): as good as whoever they are up against */
export const LEVELS: Record<Level, { name: string; skill: number }> = { auto: { name: 'My level', skill: -1 }, soft: { name: 'Easy', skill: 0.12 }, medium: { name: 'Medium', skill: 0.45 }, hard: { name: 'Hard', skill: 0.85 } };
/** what a player's skill (0 to 1) becomes: up a little for each bot cracked, more on a streak; down for each time cracked by one, more when nothing has gone right for a while */
export const SKILL = 0.24;
export const better = (s: number, streak: number) => Math.min(0.96, s + 0.014 + Math.min(12, streak) * 0.0016);
export const worse = (s: number, streak: number) => Math.max(0.02, s - (streak ? 0.026 : 0.05));
export const BOTS = ['Benedict', 'Florentine', 'Omelia', 'Huevo', 'Frittata', 'Meringue', 'Custard', 'Quichely', 'Nogbert', 'Souffle', 'Dippy', 'Soldier Sam', 'Speckles', 'Poachy', 'Albumen Al', 'Dozen Dan', 'Clutch', 'Tamago', 'Shakshuka', 'Bantam', 'Yolanda', 'Eggward', 'Shelly B', 'Ovidio'];

export interface Look { hat: string; color: string; pattern: string; boots: string; /** what each gun is painted: a letter for every gun, in the order of SKINNED */ skins: string }
export const COLORS: [string, string, number][] = [['Farmhouse', '#f3dcc0', 1], ['Snow', '#faf6ee', 1], ['Duck egg', '#b9dcd6', 1], ['Speckled hen', '#d9a679', 1], ['Butter', '#f7d774', 2], ['Rhubarb', '#f2a3b1', 3], ['Pistachio', '#b8d68c', 4], ['Lilac', '#c9b3e6', 6], ['Paprika', '#e0633f', 8], ['Ocean', '#5b9bd0', 10], ['Burnt toast', '#6b4a3a', 13], ['Midnight', '#3a3f63', 16]];
export const PATTERNS: [string, string, number][] = [['Plain', 'plain', 1], ['Freckles', 'freckles', 1], ['Stripes', 'stripes', 2], ['Dots', 'dots', 3], ['Zigzag', 'zigzag', 5], ['Gingham', 'gingham', 7], ['Daisies', 'daisies', 9], ['Hearts', 'hearts', 11], ['Waves', 'waves', 14], ['Terrazzo', 'terrazzo', 17], ['Gold leaf', 'gold', 20], ['Smile', 's_smile', 2], ['Star', 's_star', 2], ['Bolt', 's_bolt', 3], ['Heart', 's_heart', 3], ['Target', 's_target', 4], ['Paw', 's_paw', 5], ['Cross eyes', 's_dizzy', 6], ['Number one', 's_one', 8], ['Flame', 's_flame', 9], ['Fried egg', 's_fried', 12]];
export const HATS: [string, string, number][] = [['No hat', '', 1], ['Bobble hat', 'hat_bobble', 1], ['Bucket hat', 'hat_bucket', 2], ['Party hat', 'hat_party', 3], ['Sprout', 'hat_leaf', 4], ['Paper boat', 'hat_boat', 5], ['Chef', 'hat_chef', 6], ['Flowerpot', 'hat_pot', 8], ['Propeller cap', 'hat_prop', 10], ['Road cone', 'hat_cone', 12], ['Horned helmet', 'hat_viking', 14], ['Rubber duck', 'hat_ducky', 16], ['Top hat', 'hat_top', 18], ['Crown', 'hat_crown', 22]];
export const BOOTS: [string, string, number][] = [['Red', '#d8432f', 1], ['Mustard', '#e6a628', 1], ['Navy', '#2f4a78', 2], ['Moss', '#5f8a4c', 4], ['Pink', '#ee86a4', 7], ['Black', '#2d2a32', 9], ['Gold', '#e8b93c', 19]];
/** paint for the guns: main colour, second, trim; and how it shines */
export interface Skin { name: string; tier: number; c: [string, string, string]; kind?: 'metal' | 'gloss' | 'glow' }
export const SKINNED: GunId[] = [...PRIMARIES, 'snapper'];
export const SKINS: Record<string, Skin> = {
  b: { name: 'Butter and jam', tier: 2, c: ['#ffd75e', '#8e1f3a', '#fff3d2'] }, c: { name: 'Mint choc', tier: 3, c: ['#8fe3c0', '#4a2c20', '#fff6e8'] }, d: { name: 'Blueberry', tier: 4, c: ['#3d5bd6', '#1d2456', '#9fd0ff'] }, e: { name: 'Watermelon', tier: 5, c: ['#ff5470', '#1f8a52', '#d8f7b0'] },
  f: { name: 'Liquorice', tier: 6, c: ['#23222b', '#e8317f', '#ffd23c'], kind: 'gloss' }, g: { name: 'Zebra crossing', tier: 7, c: ['#f7f7f2', '#1c1c22', '#ff7a1c'] }, h: { name: 'Lavender', tier: 8, c: ['#b99bf2', '#5b3f9c', '#ffe9a8'], kind: 'gloss' }, i: { name: 'Copper pan', tier: 10, c: ['#d97b4a', '#5a2c1c', '#ffd9b0'], kind: 'metal' },
  j: { name: 'Glacier', tier: 12, c: ['#a8ecff', '#1f6fa8', '#ffffff'], kind: 'gloss' }, k: { name: 'Lava cake', tier: 15, c: ['#2a1614', '#ff5a1c', '#ffb52e'], kind: 'glow' }, l: { name: 'Silver service', tier: 18, c: ['#e6ecf2', '#8a97a6', '#3b4656'], kind: 'metal' }, m: { name: 'Solid gold', tier: 24, c: ['#ffd02e', '#ffab12', '#fff2b8'], kind: 'metal' },
};
export const skinOf = (l: Look, g: GunId) => { const k = l.skins[SKINNED.indexOf(g)]; return k && SKINS[k] ? k : ''; };
export const cleanLook = (l: Partial<Look> | undefined): Look => ({
  hat: HATS.some((h) => h[1] === l?.hat) ? l!.hat! : '', color: COLORS.some((c) => c[1] === l?.color) ? l!.color! : COLORS[0][1],
  pattern: PATTERNS.some((p) => p[1] === l?.pattern) ? l!.pattern! : 'plain', boots: BOOTS.some((b) => b[1] === l?.boots) ? l!.boots! : BOOTS[0][1],
  skins: SKINNED.map((_, i) => { const k = typeof l?.skins === 'string' ? l.skins[i] : ''; return k && SKINS[k] ? k : 'a'; }).join(''),
});
/** points it takes to get from this level to the next */
export const need = (lv: number) => 400 + lv * 150;
/** what a hat or a shell costs in crumbs, by where it stands in its row */
export const price = (tier: number) => (tier <= 1 ? 0 : 40 + tier * 45);
export type Deed = 'crack' | 'middle' | 'five' | 'spoon' | 'chilli' | GunId;
/** three things to do today, the same three for everyone; each is worth 150 crumbs */
export function goals(day: number): { what: Deed; n: number; text: string }[] {
  const g = PRIMARIES[day % PRIMARIES.length], h = PRIMARIES[(day * 3 + 2) % PRIMARIES.length], a = [{ what: 'crack' as Deed, n: 20, text: 'Crack 20 eggs' }, { what: 'middle' as Deed, n: 6, text: 'Crack 6 right through the middle' }, { what: 'five' as Deed, n: 2, text: 'Get 2 streaks of five' }, { what: 'spoon' as Deed, n: 2, text: 'Crack 2 with the spoon' }, { what: 'chilli' as Deed, n: 3, text: 'Crack 3 with chillies' }];
  return [a[day % a.length], { what: g, n: 8, text: `Crack 8 with the ${GUNS[g].name}` }, g === h ? a[(day + 2) % a.length] : { what: h, n: 5, text: `Crack 5 with the ${GUNS[h].name}` }];
}
export const REWARD = 150;
