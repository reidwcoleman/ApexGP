/** Kickplate's guns and the people who carry them: numbers only. All of them made up for this game. */

export type GunId = 'carbine' | 'smg' | 'shotgun' | 'dmr' | 'pistol';
export interface Gun {
  name: string;
  note: string;
  /** a round to the chest up close; what is left of it at `far` metres */
  dmg: number; far: number; keep: number;
  pellets: number;
  /** seconds between rounds */
  gap: number;
  auto: boolean;
  mag: number; spare: number;
  /** seconds: a reload with one in the chamber, and with none; bringing the sights up */
  reload: number; empty: number; ads: number;
  /** radians: spread from the hip, and down the sights */
  hip: number; aim: number;
  /** what each round does to the aim: up, and to the side (radians), and how it wanders */
  up: number; side: number;
  /** how much a round does to a sheet of board (1 knocks a cell out), and how many sheets, planks and the like it goes through */
  tear: number; pierce: number;
  /** view when aiming, degrees; a body's speed carrying it */
  zoom: number; speed: number;
  loud: number;
}
export const GUNS: Record<GunId, Gun> = {
  carbine: { name: 'Corrie 5', note: 'Steady all-rounder. Goes through board.', dmg: 41, far: 40, keep: 0.72, pellets: 1, gap: 0.082, auto: true, mag: 30, spare: 120, reload: 2.1, empty: 2.7, ads: 0.24, hip: 0.045, aim: 0.0016, up: 0.0092, side: 0.0042, tear: 0.42, pierce: 4, zoom: 50, speed: 1, loud: 42 },
  smg: { name: 'Wasp 9', note: 'Fast and light. Best inside a room.', dmg: 28, far: 22, keep: 0.55, pellets: 1, gap: 0.062, auto: true, mag: 32, spare: 128, reload: 1.8, empty: 2.3, ads: 0.17, hip: 0.032, aim: 0.0026, up: 0.0064, side: 0.0046, tear: 0.3, pierce: 2, zoom: 56, speed: 1.05, loud: 34 },
  shotgun: { name: 'Harrow 12', note: 'Makes its own doors. Useless across a street.', dmg: 19, far: 12, keep: 0.25, pellets: 9, gap: 0.72, auto: false, mag: 7, spare: 35, reload: 0.52, empty: 0.7, ads: 0.24, hip: 0.052, aim: 0.034, up: 0.05, side: 0.012, tear: 0.9, pierce: 1, zoom: 60, speed: 1, loud: 50 },
  dmr: { name: 'Lantern 7', note: 'Two to the chest. Slow, loud, through anything.', dmg: 68, far: 70, keep: 0.85, pellets: 1, gap: 0.24, auto: false, mag: 15, spare: 60, reload: 2.4, empty: 3, ads: 0.32, hip: 0.06, aim: 0.0007, up: 0.024, side: 0.008, tear: 0.75, pierce: 6, zoom: 32, speed: 0.95, loud: 52 },
  pistol: { name: 'Finch .45', note: 'Quick to hand.', dmg: 36, far: 22, keep: 0.6, pellets: 1, gap: 0.14, auto: false, mag: 12, spare: 36, reload: 1.4, empty: 1.8, ads: 0.13, hip: 0.024, aim: 0.0028, up: 0.016, side: 0.005, tear: 0.36, pierce: 2, zoom: 60, speed: 1.08, loud: 32 },
};
export const GUN_LIST = Object.keys(GUNS) as GunId[];

export type Tool = 'ram' | 'cutter' | 'eye' | 'gas' | 'sheet' | 'snag' | 'listen' | 'patch';
export interface Person {
  id: string;
  name: string;
  role: string;
  side: 'in' | 'hold';
  tool: Tool;
  count: number;
  guns: GunId[];
  /** the share of a hit that gets through what they wear, and how fast they are in it */
  soak: number; speed: number;
  note: string;
}
/** side 'in' breaks in, side 'hold' keeps them out */
export const PEOPLE: Person[] = [
  { id: 'dace', name: 'Dace', role: 'Opens walls', side: 'in', tool: 'cutter', count: 3, guns: ['carbine', 'shotgun'], soak: 0.9, speed: 1, note: 'A frame charge that takes a doorway out of any inside wall or floor.' },
  { id: 'holt', name: 'Holt', role: 'First through', side: 'in', tool: 'ram', count: 99, guns: ['shotgun', 'smg'], soak: 0.78, speed: 0.93, note: 'A ram: one swing takes a boarded door down, two a wall.' },
  { id: 'pim', name: 'Pim', role: 'Looks first', side: 'in', tool: 'eye', count: 2, guns: ['smg', 'dmr'], soak: 1, speed: 1.07, note: 'Throws a small camera that sticks. Your side sees who it sees.' },
  { id: 'vesper', name: 'Vesper', role: 'Covers the way out', side: 'in', tool: 'gas', count: 3, guns: ['dmr', 'carbine'], soak: 0.9, speed: 1, note: 'Smoke, for a crossing or for getting a case out.' },
  { id: 'mott', name: 'Mott', role: 'Armours the room', side: 'hold', tool: 'sheet', count: 4, guns: ['carbine', 'shotgun'], soak: 0.78, speed: 0.93, note: 'Bolts steel over inside walls. Nothing but a ram gets through it.' },
  { id: 'wick', name: 'Wick', role: 'Slows them down', side: 'hold', tool: 'snag', count: 3, guns: ['smg', 'shotgun'], soak: 0.9, speed: 1, note: 'A wire across a way in: it clatters, marks and staggers whoever hits it.' },
  { id: 'orla', name: 'Orla', role: 'Hears through walls', side: 'hold', tool: 'listen', count: 99, guns: ['smg', 'dmr'], soak: 1, speed: 1.07, note: 'Puts an ear to the building: footsteps near her show for a moment.' },
  { id: 'bram', name: 'Bram', role: 'Keeps them up', side: 'hold', tool: 'patch', count: 3, guns: ['carbine', 'smg'], soak: 0.9, speed: 1, note: 'Patches himself or a friend up by half.' },
];
export const person = (id: string) => PEOPLE.find((p) => p.id === id) ?? PEOPLE[0];

/** where a hit lands: how much more or less it does */
export const PART = { head: 4, chest: 1, belly: 0.9, limb: 0.7 } as const;
export type Part = keyof typeof PART;

/** what a round does at this range */
export const at = (g: Gun, d: number) => g.dmg * (1 - (1 - g.keep) * Math.min(1, Math.max(0, d - g.far * 0.3) / (g.far * 0.7)));
