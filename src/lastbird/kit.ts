/** The guns, the sights, and who is aboard: numbers only. */
export type GunId = 'pistol' | 'ar' | 'ak' | 'smg' | 'shotgun' | 'sniper';
export type OpticId = 'irons' | 'dot' | 'holo' | 'prism' | 'scope';
export type Kind = 'rifle' | 'rusher' | 'breacher' | 'sniper' | 'heavy' | 'captain';
export interface Gun { name: string; kind: string; dmg: number; head: number; rate: number; auto: boolean; mag: number; spare: number; reload: number; empty: number; /** how long to bring it up */ ads: number; hip: number; aim: number; up: number; side: number; pellets: number; /** how fast one moves with it */ move: number; near: number; far: number; least: number; quiet?: boolean; optics: OpticId[] }
export const GUNS: Record<GunId, Gun> = {
  pistol: { name: 'Petrel 9', kind: 'Pistol', dmg: 36, head: 2.6, rate: 0.13, auto: false, mag: 15, spare: 60, reload: 1.3, empty: 1.65, ads: 0.15, hip: 0.03, aim: 0.004, up: 0.017, side: 0.006, pellets: 1, move: 1.04, near: 14, far: 34, least: 0.6, quiet: true, optics: ['irons'] },
  ar: { name: 'Halyard 556', kind: 'Assault rifle', dmg: 34, head: 1.8, rate: 0.076, auto: true, mag: 30, spare: 150, reload: 1.85, empty: 2.35, ads: 0.21, hip: 0.046, aim: 0.0022, up: 0.0108, side: 0.0052, pellets: 1, move: 0.97, near: 32, far: 70, least: 0.72, optics: ['dot', 'holo', 'prism'] },
  ak: { name: 'Volk 762', kind: 'Assault rifle', dmg: 42, head: 1.7, rate: 0.1, auto: true, mag: 30, spare: 120, reload: 2.15, empty: 2.75, ads: 0.25, hip: 0.052, aim: 0.0028, up: 0.0165, side: 0.0075, pellets: 1, move: 0.95, near: 34, far: 75, least: 0.75, optics: ['holo', 'dot', 'prism'] },
  smg: { name: 'Skua 9', kind: 'Submachine gun', dmg: 27, head: 1.6, rate: 0.064, auto: true, mag: 32, spare: 192, reload: 1.6, empty: 2.1, ads: 0.16, hip: 0.03, aim: 0.0042, up: 0.0075, side: 0.0048, pellets: 1, move: 1.05, near: 13, far: 36, least: 0.5, optics: ['holo', 'dot'] },
  shotgun: { name: 'Bosun 12', kind: 'Shotgun', dmg: 24, head: 1.25, rate: 0.72, auto: false, mag: 8, spare: 40, reload: 0.46, empty: 0.46, ads: 0.2, hip: 0.052, aim: 0.034, up: 0.05, side: 0.012, pellets: 9, move: 1, near: 7, far: 20, least: 0.16, optics: ['holo', 'dot'] },
  sniper: { name: 'Longline 338', kind: 'Sniper rifle', dmg: 165, head: 2, rate: 1.15, auto: false, mag: 5, spare: 30, reload: 2.7, empty: 3.3, ads: 0.34, hip: 0.09, aim: 0, up: 0.062, side: 0.01, pellets: 1, move: 0.9, near: 200, far: 400, least: 1, optics: ['scope', 'prism'] },
};
export const GUN_LIST = Object.keys(GUNS) as GunId[];
/** zoom: how much nearer things are; glass: seen in a picture of its own, in the sight */
export const OPTICS: Record<OpticId, { name: string; line: string; zoom: number; glass: number }> = {
  irons: { name: 'Iron sights', line: 'Nothing in the way', zoom: 1.25, glass: 0 }, dot: { name: 'Pinpoint red dot', line: 'Quick, and clear all round', zoom: 1.35, glass: 0 }, holo: { name: 'Ringlight holo', line: 'A ring for near, a dot for far', zoom: 1.35, glass: 0 },
  prism: { name: 'Prism 3.5x', line: 'A chevron at middle distance', zoom: 1.3, glass: 3.5 }, scope: { name: 'Longview 8x', line: 'For the far end of the ship', zoom: 1.3, glass: 8 },
};
export interface Man { hp: number; speed: number; size: number; gun: GunId; /** seconds to bring it on to you, rounds in a burst, between bursts */ wind: number; burst: number; gap: number; dmg: number; /** how far off at 20 m, in metres */ wide: number; score: number; armour?: number }
export const MEN: Record<Kind, Man> = {
  rifle: { hp: 100, speed: 4.9, size: 1, gun: 'ak', wind: 0.42, burst: 4, gap: 0.9, dmg: 11, wide: 0.85, score: 100 }, rusher: { hp: 90, speed: 6.1, size: 0.99, gun: 'smg', wind: 0.3, burst: 6, gap: 0.65, dmg: 8, wide: 1.1, score: 110 },
  breacher: { hp: 130, speed: 5.3, size: 1.02, gun: 'shotgun', wind: 0.5, burst: 1, gap: 1.05, dmg: 8, wide: 1.4, score: 130 }, sniper: { hp: 90, speed: 4.4, size: 1, gun: 'sniper', wind: 1.7, burst: 1, gap: 1.6, dmg: 58, wide: 0.16, score: 160 },
  heavy: { hp: 380, speed: 3.3, size: 1.08, gun: 'ak', wind: 0.6, burst: 16, gap: 1.5, dmg: 9, wide: 1.25, score: 300, armour: 0.55 }, captain: { hp: 420, speed: 5, size: 1.03, gun: 'ar', wind: 0.35, burst: 6, gap: 0.7, dmg: 11, wide: 0.7, score: 600, armour: 0.7 },
};
/** how hard it is: what a hit does, how well they shoot, how many at once shoot to hit, how long there is at the end */
export const HARD = [{ name: 'Deckhand', line: 'Take it in', hurt: 0.5, aim: 1.5, few: 2, clock: 330 }, { name: 'Sailor', line: 'How it is meant to be', hurt: 1, aim: 1, few: 3, clock: 240 }, { name: 'Bosun', line: 'They shoot straight', hurt: 1.5, aim: 0.78, few: 4, clock: 200 }, { name: 'Captain', line: 'Two or three rounds and it is over', hurt: 2.4, aim: 0.62, few: 6, clock: 170 }];
