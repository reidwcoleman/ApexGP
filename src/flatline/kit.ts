/** Flatline's numbers: the guns, the people who come for you, and what there is to choose between waves. */
export type GunId = 'pistol' | 'smg' | 'shotgun' | 'carbine' | 'dmr' | 'rocket' | 'katana';
export interface Gun { name: string; dmg: number; pellets: number; gap: number; auto: boolean; mag: number; /** seconds */ reload: number; ads: number; /** radians */ hip: number; aim: number; up: number; side: number; /** metres till it starts to fade, and what is left of it far off */ far: number; keep: number; pierce: number; zoom: number; push: number }
export const GUNS: Record<GunId, Gun> = {
  pistol: { name: 'Finch .45', dmg: 34, pellets: 1, gap: 0.135, auto: false, mag: 14, reload: 1.05, ads: 0.12, hip: 0.012, aim: 0.002, up: 0.016, side: 0.005, far: 30, keep: 0.6, pierce: 0, zoom: 62, push: 1.5 },
  smg: { name: 'Wasp 9', dmg: 17, pellets: 1, gap: 0.058, auto: true, mag: 36, reload: 1.35, ads: 0.15, hip: 0.026, aim: 0.008, up: 0.0062, side: 0.0044, far: 18, keep: 0.5, pierce: 0, zoom: 60, push: 0.8 },
  shotgun: { name: 'Harrow 12', dmg: 14, pellets: 10, gap: 0.62, auto: false, mag: 6, reload: 1.7, ads: 0.2, hip: 0.062, aim: 0.042, up: 0.05, side: 0.012, far: 9, keep: 0.2, pierce: 0, zoom: 64, push: 1.6 },
  carbine: { name: 'Corrie 5', dmg: 27, pellets: 1, gap: 0.088, auto: true, mag: 30, reload: 1.6, ads: 0.2, hip: 0.024, aim: 0.0025, up: 0.0095, side: 0.0045, far: 40, keep: 0.7, pierce: 1, zoom: 52, push: 1.2 },
  rocket: { name: 'Party Popper', dmg: 165, pellets: 1, gap: 0.62, auto: false, mag: 4, reload: 1.9, ads: 0.24, hip: 0.006, aim: 0.001, up: 0.05, side: 0.012, far: 200, keep: 1, pierce: 0, zoom: 58, push: 0 },
  katana: { name: 'Last Word', dmg: 125, pellets: 1, gap: 0.34, auto: true, mag: 1, reload: 1, ads: 0.2, hip: 0.004, aim: 0.004, up: 0, side: 0, far: 200, keep: 1, pierce: 0, zoom: 66, push: 5 },
  dmr: { name: 'Lantern 7', dmg: 105, pellets: 1, gap: 0.42, auto: false, mag: 8, reload: 1.9, ads: 0.26, hip: 0.05, aim: 0.0005, up: 0.034, side: 0.01, far: 90, keep: 0.9, pierce: 4, zoom: 30, push: 4 },
};
export const GUN_LIST: GunId[] = ['pistol', 'smg', 'shotgun', 'carbine', 'dmr', 'rocket', 'katana'];

export type FoeId = 'suit' | 'gunner' | 'blade' | 'breacher' | 'sniper' | 'bruiser' | 'broker' | 'shield' | 'barman';
export interface Kind {
  name: string; hp: number; speed: number; gun: GunId | null; /** how much bigger than most */ size: number;
  /** metres they like to keep from you */ near: number; far: number;
  /** seconds they take aim, rounds in a burst, seconds between them and after them */ wind: number; burst: number; gap: number; rest: number;
  dmg: number; /** metres a second their rounds fly: slow enough to see and step out of */ fly: number; spread: number;
  /** the beats a kill is worth */ beats: number; score: number; /** the share of a hit to the body that gets through */ armour: number; /** how far a boot sends them */ light: number;
}
export const KINDS: Record<FoeId, Kind> = {
  suit: { name: 'Suit', hp: 54, speed: 4.4, gun: 'pistol', size: 1, near: 5, far: 15, wind: 0.55, burst: 3, gap: 0.24, rest: 1.5, dmg: 7, fly: 34, spread: 0.035, beats: 17, score: 100, armour: 1, light: 1 },
  gunner: { name: 'Gunner', hp: 85, speed: 4.8, gun: 'smg', size: 1, near: 6, far: 17, wind: 0.5, burst: 7, gap: 0.1, rest: 1.7, dmg: 5, fly: 36, spread: 0.06, beats: 21, score: 150, armour: 1, light: 1 },
  blade: { name: 'Blade', hp: 48, speed: 7.7, gun: null, size: 1, near: 0, far: 0, wind: 0.32, burst: 1, gap: 0, rest: 0.8, dmg: 15, fly: 0, spread: 0, beats: 18, score: 150, armour: 1, light: 1.15 },
  breacher: { name: 'Breacher', hp: 170, speed: 4.1, gun: 'shotgun', size: 1.05, near: 2.5, far: 8.5, wind: 0.62, burst: 1, gap: 0, rest: 1.5, dmg: 5, fly: 30, spread: 0.085, beats: 30, score: 250, armour: 0.62, light: 0.75 },
  sniper: { name: 'Sniper', hp: 55, speed: 4.6, gun: 'dmr', size: 1, near: 12, far: 60, wind: 1.7, burst: 1, gap: 0, rest: 2.2, dmg: 27, fly: 150, spread: 0.002, beats: 26, score: 250, armour: 1, light: 1.1 },
  shield: { name: 'Bouncer', hp: 95, speed: 3.9, gun: 'pistol', size: 1.06, near: 2, far: 9, wind: 0.7, burst: 2, gap: 0.3, rest: 1.6, dmg: 7, fly: 32, spread: 0.04, beats: 28, score: 250, armour: 1, light: 0.9 },
  barman: { name: 'Barman', hp: 60, speed: 4.7, gun: null, size: 1, near: 8, far: 19, wind: 0.75, burst: 1, gap: 0, rest: 2.6, dmg: 0, fly: 0, spread: 0, beats: 22, score: 200, armour: 1, light: 1.05 },
  bruiser: { name: 'Bruiser', hp: 640, speed: 3.3, gun: 'carbine', size: 1.24, near: 4, far: 16, wind: 0.85, burst: 18, gap: 0.085, rest: 1.9, dmg: 6, fly: 34, spread: 0.07, beats: 60, score: 800, armour: 0.7, light: 0.3 },
  broker: { name: 'The Broker', hp: 2200, speed: 5.4, gun: 'carbine', size: 1.12, near: 7, far: 18, wind: 0.6, burst: 8, gap: 0.09, rest: 1.35, dmg: 5.5, fly: 38, spread: 0.055, beats: 100, score: 5000, armour: 0.8, light: 0.16 },
};

/** the waves: who comes, how many may be up at once, and whether some of them come by helicopter */
export interface Wave { who: Partial<Record<FoeId, number>>; up: number; heli?: number; name: string; /** the gunship comes too, and has to be brought down */ ship?: boolean; /** a twist: this one, or whichever comes up */ twist?: true | TwistId }
export const WAVES: Wave[] = [
  { name: 'Last orders', who: { suit: 10 }, up: 5 },
  { name: 'The regulars', who: { suit: 8, gunner: 4, blade: 2 }, up: 6 },
  { name: 'On the house', who: { suit: 7, gunner: 4, blade: 4, barman: 3 }, up: 8, twist: true },
  { name: 'By air', who: { suit: 5, gunner: 8, blade: 4, shield: 2 }, up: 9, heli: 5 },
  { name: 'The gunship', who: { suit: 6, gunner: 5, blade: 4, bruiser: 1 }, up: 5, ship: true },
  { name: 'Lights out', who: { suit: 6, gunner: 5, blade: 9, barman: 2 }, up: 9, twist: 'dark' },
  { name: 'Long shadows', who: { suit: 6, gunner: 7, breacher: 3, sniper: 3, shield: 3 }, up: 10, twist: true },
  { name: 'Second flight', who: { gunner: 10, breacher: 4, sniper: 2, blade: 6, barman: 3 }, up: 11, heli: 6, twist: true },
  { name: 'Two doormen', who: { suit: 6, gunner: 8, blade: 6, shield: 4, bruiser: 2 }, up: 11, twist: true },
  { name: 'The Broker', who: { gunner: 6, blade: 4, breacher: 2, broker: 1 }, up: 8 },
];
/** night falls once the gunship is down */
export const NIGHT = 5;
/** past the tenth it goes on for as long as you do */
export function waveAt(n: number): Wave {
  if (n < WAVES.length) return WAVES[n];
  const k = n - WAVES.length + 1;
  return { name: 'Overtime ' + k, who: { suit: 7, gunner: 8 + k, blade: 6 + k, breacher: 3 + k, sniper: 2 + (k >> 1), shield: 2 + (k >> 1), barman: 2 + (k >> 1), bruiser: 1 + (k >> 1), ...(k % 5 === 0 ? { broker: 1 } : {}) }, up: Math.min(15, 11 + (k >> 1)), twist: true, ...(k % 5 === 3 ? { ship: true } : k % 2 === 0 ? { heli: 6 } : {}) };
}
/** something about a wave that changes how it is played. Dealt out differently every run */
export type TwistId = 'moon' | 'fuse' | 'knives' | 'gold' | 'crowd' | 'glass' | 'dark';
export const TWISTS: Record<TwistId, { name: string; line: string }> = {
  moon: { name: 'Moon shot', line: 'Everything weighs half as much' },
  fuse: { name: 'Short fuse', line: 'Everyone you kill explodes' },
  knives: { name: 'Sharp company', line: 'Nobody brought a gun. Here is a sword' },
  gold: { name: 'Golden handshake', line: 'Catch the gold ones. They pay' },
  crowd: { name: 'Happy hour', line: 'Twice the people, half as tough' },
  glass: { name: 'House of glass', line: 'One hit kills them. Yours cost double' },
  dark: { name: 'Lights out', line: 'There is a torch on your gun' },
};
/** things that fall out of people when your pulse is up */
export type BoostId = 'overdose' | 'livewire' | 'clear' | 'bigbeat';
export const BOOSTS: Record<BoostId, { name: string; line: string; secs: number; c: [number, number, number] }> = {
  overdose: { name: 'Overdose', line: 'Double damage, endless rounds', secs: 9, c: [1, 0.16, 0.2] },
  livewire: { name: 'Live wire', line: 'Lightning for anybody near you', secs: 10, c: [0.25, 0.75, 1] },
  clear: { name: 'Everybody clear', line: 'The whole roof is ready to be finished', secs: 0, c: [1, 0.95, 0.8] },
  bigbeat: { name: 'Big beat', line: '45 beats', secs: 0, c: [0.3, 1, 0.45] },
};

export type PerkId = 'big' | 'cold' | 'hollow' | 'bounce' | 'glass' | 'lung' | 'skates' | 'hands' | 'mags' | 'boot' | 'powder' | 'overtime' | 'pins' | 'paddles' | 'feather' | 'close' | 'twins' | 'shards' | 'wind' | 'storm' | 'comet' | 'pins2' | 'magnet' | 'rush';
export interface Perk { name: string; line: string; /** how many times it can be taken */ max: number }
export const PERKS: Record<PerkId, Perk> = {
  big: { name: 'Big Heart', line: 'Your heart holds 25 more beats.', max: 3 },
  cold: { name: 'Cold Blood', line: 'Your heart runs down 18% slower.', max: 3 },
  hollow: { name: 'Hollow Points', line: 'Headshot kills give back 60% more.', max: 2 },
  bounce: { name: 'Ricochet', line: 'Rounds that hit a wall jump to somebody nearby.', max: 1 },
  glass: { name: 'Glass Cannon', line: '+40% damage. You take 20% more.', max: 2 },
  lung: { name: 'Third Lung', line: 'One more dash.', max: 2 },
  skates: { name: 'Black Ice', line: 'Longer slides, and +60% damage while sliding.', max: 1 },
  hands: { name: 'Quick Hands', line: 'Reload and swap 40% faster.', max: 2 },
  mags: { name: 'Deep Pockets', line: 'Magazines hold half as much again.', max: 2 },
  boot: { name: 'Steel Toe', line: 'Your kick hits everyone in front, much harder.', max: 1 },
  powder: { name: 'Powder Keg', line: 'Headshot kills explode.', max: 1 },
  overtime: { name: 'Borrowed Time', line: 'Bullet time lasts 60% longer.', max: 2 },
  pins: { name: 'Loose Pins', line: 'Two more grenades a wave, with a bigger blast.', max: 2 },
  paddles: { name: 'Paddles', line: 'Your heart can be restarted once more each wave.', max: 1 },
  feather: { name: 'Hang Time', line: '+50% damage in the air, and a third jump.', max: 1 },
  twins: { name: 'Two of Them', line: 'A second Finch .45. Both fire as fast as you like.', max: 1 },
  shards: { name: 'Mind the Glass', line: 'Glass you break cuts everyone near it.', max: 1 },
  wind: { name: 'Second Wind', line: 'Every kill gives you your dash back.', max: 1 },
  storm: { name: 'Defibrillator', line: 'Shocks jump to three more people, twice as hard.', max: 2 },
  comet: { name: 'Comet', line: 'Dashing through people hurts them, and leaves fire behind.', max: 1 },
  pins2: { name: 'Bowling Night', line: 'Anybody you throw explodes where they land.', max: 1 },
  magnet: { name: 'Deep Magnet', line: 'Drops fly to you, and power-ups come twice as often.', max: 1 },
  rush: { name: 'Overkill', line: '+8% damage for every step of your pulse.', max: 2 },
  close: { name: 'Bad Breath', line: 'Kills within four metres give back 40% more.', max: 2 },
};
/** how hard the heart is beating: it goes up with every kill done with some style */
export const PULSE = ['Resting', 'Steady', 'Racing', 'Pounding', 'Red-lining', 'Immortal'];
