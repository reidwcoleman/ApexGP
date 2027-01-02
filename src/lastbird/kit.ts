/** The guns, the sights, and who is aboard: numbers only. */
export type GunId = 'pistol' | 'ar' | 'ak' | 'smg' | 'shotgun' | 'sniper' | 'dmr' | 'lmg';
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
  dmr: { name: 'Warden 762', kind: 'Marksman rifle', dmg: 72, head: 2.1, rate: 0.17, auto: false, mag: 16, spare: 80, reload: 2.1, empty: 2.65, ads: 0.25, hip: 0.06, aim: 0.0008, up: 0.027, side: 0.007, pellets: 1, move: 0.95, near: 60, far: 140, least: 0.85, optics: ['prism', 'dot', 'holo', 'scope'] },
  lmg: { name: 'Capstan 556', kind: 'Machine gun', dmg: 35, head: 1.6, rate: 0.082, auto: true, mag: 100, spare: 200, reload: 4.1, empty: 4.7, ads: 0.34, hip: 0.058, aim: 0.0034, up: 0.0098, side: 0.0068, pellets: 1, move: 0.88, near: 36, far: 90, least: 0.75, optics: ['holo', 'dot', 'prism'] },
};
/** what has been bolted on to a gun */
export interface Fit { muzzle: '' | 'quiet' | 'brake'; grip: '' | 'post' | 'stop'; laser: boolean; big: boolean; optic: OpticId | null }
export const PLAIN: Fit = { muzzle: '', grip: '', laser: false, big: false, optic: null };
export interface Piece { id: 'quiet' | 'brake' | 'post' | 'stop' | 'laser' | 'big'; slot: 'muzzle' | 'grip' | 'laser' | 'big'; name: string; line: string; /** how many to put down with the gun before it is yours */ need: number }
export const PIECES: Piece[] = [
  { id: 'brake', slot: 'muzzle', name: 'Muzzle brake', line: 'Kicks up a third less', need: 5 }, { id: 'quiet', slot: 'muzzle', name: 'Quiet 55', line: 'Hard to hear, no flash, a little less punch', need: 25 },
  { id: 'stop', slot: 'grip', name: 'Hand stop', line: 'Comes up to the eye faster', need: 10 }, { id: 'post', slot: 'grip', name: 'Post grip', line: 'Steadier in a long burst', need: 18 },
  { id: 'laser', slot: 'laser', name: 'Laser', line: 'Much tighter from the hip', need: 35 }, { id: 'big', slot: 'big', name: 'Big magazine', line: 'Half as many again, slower to change', need: 50 },
];
/** which pieces go on which gun */
export const TAKES: Record<GunId, Piece['id'][]> = { ar: ['brake', 'quiet', 'stop', 'post', 'laser', 'big'], ak: ['brake', 'quiet', 'stop', 'post', 'laser', 'big'], smg: ['brake', 'quiet', 'laser', 'big'], pistol: ['quiet', 'laser', 'big'], shotgun: ['laser'], sniper: ['brake', 'quiet', 'big'], dmr: ['brake', 'quiet', 'laser', 'big'], lmg: ['brake', 'quiet', 'laser'] };
const made = new Map<string, Gun>();
/** a gun's numbers with its pieces on */
export function spec(w: { id: GunId; fit?: Fit }): Gun {
  const g = GUNS[w.id], f = w.fit; if (!f) return g; const key = `${w.id}${f.muzzle}${f.grip}${f.laser}${f.big}`; let q = made.get(key); if (q) return q; q = { ...g };
  if (f.muzzle === 'quiet') { q.quiet = true; q.dmg *= 0.94; q.near *= 0.85; q.up *= 0.9; } if (f.muzzle === 'brake') { q.up *= 0.66; q.side *= 0.8; } if (f.grip === 'post') { q.up *= 0.84; q.side *= 0.55; } if (f.grip === 'stop') q.ads *= 0.76; if (f.laser) q.hip *= 0.52; if (f.big) { q.mag = w.id === 'ar' ? 60 : Math.round(g.mag * 1.5); q.reload *= 1.14; q.empty *= 1.14; }
  made.set(key, q); return q;
}
/** what the voice in your ear can do for you, and how many in a row it takes */
export type Help = 'scan' | 'strike' | 'drone';
export const HELPS: { id: Help; name: string; need: number }[] = [{ id: 'scan', name: 'Scan', need: 4 }, { id: 'strike', name: 'Missile strike', need: 8 }, { id: 'drone', name: 'Gun drone', need: 13 }];
/** small changes for the better, one after every wave */
export interface Mods { dmg: number; reload: number; move: number; hp: number; heal: number; rate: number; head: number; leech: number; boom: number; kick: number; spare: number; streak: number; blast: number }
export const MODS: Mods = { dmg: 1, reload: 1, move: 1, hp: 100, heal: 1, rate: 1, head: 1, leech: 0, boom: 0, kick: 1, spare: 0, streak: 0, blast: 1 };
export const PERKS: { id: string; name: string; line: string; most: number; put: (m: Mods) => void }[] = [
  { id: 'hard', name: 'Hard rounds', line: 'Every round does 15% more', most: 4, put: (m) => (m.dmg *= 1.15) }, { id: 'hands', name: 'Quick hands', line: 'Reload a quarter faster', most: 3, put: (m) => (m.reload *= 0.75) }, { id: 'feet', name: 'Light feet', line: 'Move 8% faster', most: 3, put: (m) => (m.move *= 1.08) },
  { id: 'vest', name: 'Heavier vest', line: 'Take 35 more before you fall', most: 4, put: (m) => (m.hp += 35) }, { id: 'heal', name: 'Second wind', line: 'Get your health back twice as fast', most: 2, put: (m) => (m.heal *= 2) }, { id: 'rate', name: 'Worked trigger', line: 'Every gun fires 12% faster', most: 3, put: (m) => (m.rate *= 0.88) },
  { id: 'head', name: 'Sharp eye', line: 'Headshots do half as much again', most: 2, put: (m) => (m.head *= 1.5) }, { id: 'leech', name: 'Adrenaline', line: 'Each one you put down gives back 12 health', most: 3, put: (m) => (m.leech += 12) }, { id: 'boom', name: 'Live ones', line: 'One in four goes off when he falls', most: 2, put: (m) => (m.boom += 0.25) },
  { id: 'kick', name: 'Steady arms', line: 'A quarter less recoil', most: 3, put: (m) => (m.kick *= 0.75) }, { id: 'belt', name: 'Deep pockets', line: 'Each one you put down gives back 4 rounds', most: 3, put: (m) => (m.spare += 4) }, { id: 'line', name: 'Open line', line: 'Sparrow helps two kills sooner', most: 1, put: (m) => (m.streak += 2) }, { id: 'blast', name: 'Bigger bangs', line: 'Grenades and drums hit half as hard again', most: 2, put: (m) => (m.blast *= 1.5) },
];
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
  heavy: { hp: 380, speed: 3.3, size: 1.08, gun: 'lmg', wind: 0.6, burst: 16, gap: 1.5, dmg: 9, wide: 1.25, score: 300, armour: 0.55 }, captain: { hp: 420, speed: 5, size: 1.03, gun: 'ar', wind: 0.35, burst: 6, gap: 0.7, dmg: 11, wide: 0.7, score: 600, armour: 0.7 },
};
/** how hard it is: what a hit does, how well they shoot, how many at once shoot to hit, how long there is at the end */
export const HARD = [{ name: 'Deckhand', line: 'Take it in', hurt: 0.36, aim: 1.7, few: 2, clock: 330 }, { name: 'Sailor', line: 'How it is meant to be', hurt: 1, aim: 1, few: 3, clock: 240 }, { name: 'Bosun', line: 'They shoot straight', hurt: 1.5, aim: 0.78, few: 4, clock: 200 }, { name: 'Captain', line: 'Two or three rounds and it is over', hurt: 2, aim: 0.7, few: 5, clock: 170 }];
