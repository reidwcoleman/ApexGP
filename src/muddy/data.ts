// Muddy Sunday: the league. Twelve made-up small-town clubs, their colours, and the people who play for them.
// No DOM in here: tools/muddy/sim.mjs runs it under node.
export type Pos = 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'DL' | 'LB' | 'CB' | 'S' | 'K';
export interface Player {
  id: number; first: string; last: string; pos: Pos; num: number; age: number; tone: number;
  /** 0–99 each. `skl` is the position's craft: accuracy, hands, blocking, rushing, tackling, cover, kicking */
  spd: number; pow: number; skl: number;
  /** season totals */
  yds?: number; tds?: number; tkl?: number; int?: number; gp?: number;
  /** the office: wage, years left, morale and legs (0–100), weeks hurt, how good they could be, trained this week, year signed */
  pay?: number; yrs?: number; mood?: number; fit?: number; out?: number; pot?: number; drilled?: boolean; blur?: number; scouted?: boolean; rookie?: boolean; /** something they are known for; null when nothing yet */ trait?: Trait | null;
}
export type Trait = 'cannon' | 'cool' | 'slippery' | 'truck' | 'glue' | 'burner' | 'wall' | 'motor' | 'hitter' | 'hawk' | 'mudder' | 'boot';
export const TRAITS: Record<Trait, { name: string; note: string; pos: Pos[] }> = {
  cannon: { name: 'Cannon arm', note: 'Throws further and faster', pos: ['QB'] }, cool: { name: 'Ice cold', note: 'Pressure does not spoil the throw', pos: ['QB'] }, slippery: { name: 'Slippery', note: 'Cuts and spins cost less and work more', pos: ['RB', 'WR'] }, truck: { name: 'Truck', note: 'Runs through arm tackles', pos: ['RB', 'TE'] },
  glue: { name: 'Glue hands', note: 'Catches in a crowd', pos: ['WR', 'TE'] }, burner: { name: 'Burner', note: 'A step faster than the numbers say', pos: ['WR', 'RB', 'CB', 'S'] }, wall: { name: 'Brick wall', note: 'Holds blocks longer', pos: ['OL', 'TE'] }, motor: { name: 'Never stops', note: 'Sheds blocks sooner', pos: ['DL', 'LB'] },
  hitter: { name: 'Big hitter', note: 'Tackles stick, and the ball comes loose', pos: ['LB', 'S', 'DL'] }, hawk: { name: 'Ball hawk', note: 'Takes passes away', pos: ['CB', 'S'] }, mudder: { name: 'Mudder', note: 'Mud does not slow them down', pos: ['RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S'] }, boot: { name: 'Big boot', note: 'Kicks go further', pos: ['K'] },
};
/** what a player is known for: the better they are, the likelier it is to be something */
export function known(p: Player): Trait | null { const h = Math.abs(Math.sin(p.id * 127.1 + p.num * 3.7)) % 1, q = (h * 7919) % 1, list = (Object.keys(TRAITS) as Trait[]).filter((t) => TRAITS[t].pos.includes(p.pos)); return h < 0.1 + Math.max(0, ovr(p) - 55) * 0.013 ? list[Math.floor(q * list.length)] : null; }
export interface Kit { helm: string; stripe: string; jersey: string; trim: string; pants: string; sock: string }
export interface Club {
  id: string; town: string; name: string; abbr: string; home: Kit; away: Kit; main: string; alt: string;
  /** how good they start out, and how they like to play (0 ground … 1 air) */
  base: number; air: number; motto: string; group: 'Creek' | 'Ridge';
}
const kit = (helm: string, stripe: string, jersey: string, trim: string, pants: string, sock: string): Kit => ({ helm, stripe, jersey, trim, pants, sock });
const pale = (main: string, alt: string, tint = '#f3f1ea'): Kit => kit(main, alt, tint, main, main, tint);

export const CLUBS: Club[] = [
  { id: 'mil', town: 'Millbrook', name: 'Herons', abbr: 'MIL', main: '#1f8a8c', alt: '#f6e7b4', home: kit('#1f8a8c', '#f6e7b4', '#1f8a8c', '#f6e7b4', '#f6e7b4', '#14595e'), away: pale('#1f8a8c', '#f6e7b4'), base: 66, air: 0.62, motto: 'Stand still, then strike', group: 'Creek' },
  { id: 'cop', town: 'Copper Falls', name: 'Smelters', abbr: 'COP', main: '#c5642c', alt: '#2b2730', home: kit('#2b2730', '#e58a45', '#c5642c', '#2b2730', '#2b2730', '#e58a45'), away: pale('#c5642c', '#2b2730', '#efe6df'), base: 73, air: 0.4, motto: 'Hot metal, cold mornings', group: 'Ridge' },
  { id: 'sal', town: 'Saltmarsh', name: 'Crabbers', abbr: 'SAL', main: '#d23a3f', alt: '#22335c', home: kit('#d23a3f', '#ffffff', '#22335c', '#ffffff', '#d23a3f', '#ffffff'), away: pale('#d23a3f', '#22335c'), base: 69, air: 0.55, motto: 'Sideways if we have to', group: 'Creek' },
  { id: 'pin', town: 'Pinecrest', name: 'Loggers', abbr: 'PIN', main: '#2d6b3c', alt: '#d8a24a', home: kit('#d8a24a', '#2d6b3c', '#2d6b3c', '#f4e3bd', '#d8a24a', '#2d6b3c'), away: pale('#2d6b3c', '#d8a24a'), base: 71, air: 0.28, motto: 'Everything falls eventually', group: 'Ridge' },
  { id: 'dus', town: 'Dustfall', name: 'Scorpions', abbr: 'DUS', main: '#e09a2b', alt: '#5a2f22', home: kit('#5a2f22', '#e09a2b', '#e09a2b', '#5a2f22', '#5a2f22', '#e09a2b'), away: pale('#5a2f22', '#e09a2b', '#f5ead2'), base: 64, air: 0.7, motto: 'Mind where you step', group: 'Ridge' },
  { id: 'har', town: 'Harbor Nine', name: 'Foghorns', abbr: 'HAR', main: '#5f7d9c', alt: '#ffd84d', home: kit('#5f7d9c', '#ffd84d', '#5f7d9c', '#ffd84d', '#e8edf1', '#3a5068'), away: pale('#5f7d9c', '#ffd84d'), base: 62, air: 0.5, motto: 'You will hear us first', group: 'Creek' },
  { id: 'app', town: 'Applewick', name: 'Pressers', abbr: 'APP', main: '#a4243b', alt: '#8fbf4d', home: kit('#a4243b', '#8fbf4d', '#a4243b', '#f3ecd6', '#f3ecd6', '#8fbf4d'), away: pale('#a4243b', '#8fbf4d'), base: 60, air: 0.45, motto: 'Under pressure since 1911', group: 'Creek' },
  { id: 'nig', town: 'Nightjar City', name: 'Lamplighters', abbr: 'NIG', main: '#5b3a91', alt: '#ffcf4a', home: kit('#ffcf4a', '#5b3a91', '#5b3a91', '#ffcf4a', '#5b3a91', '#ffcf4a'), away: pale('#5b3a91', '#ffcf4a'), base: 78, air: 0.66, motto: 'We keep the lights on', group: 'Ridge' },
  { id: 'fro', town: 'Frostholm', name: 'Plows', abbr: 'FRO', main: '#6fb9dd', alt: '#f0712c', home: kit('#ffffff', '#f0712c', '#6fb9dd', '#ffffff', '#ffffff', '#f0712c'), away: kit('#ffffff', '#f0712c', '#f0712c', '#ffffff', '#ffffff', '#6fb9dd'), base: 68, air: 0.3, motto: 'Straight up the middle', group: 'Ridge' },
  { id: 'bel', town: 'Bellweather', name: 'Goats', abbr: 'BEL', main: '#7a1f3d', alt: '#e9e2d2', home: kit('#e9e2d2', '#7a1f3d', '#7a1f3d', '#e9e2d2', '#e9e2d2', '#7a1f3d'), away: pale('#7a1f3d', '#e9e2d2'), base: 65, air: 0.5, motto: 'Stubborn on fourth', group: 'Ridge' },
  { id: 'quo', town: 'Old Quarry', name: 'Moles', abbr: 'OLD', main: '#474b57', alt: '#f07fa0', home: kit('#474b57', '#f07fa0', '#474b57', '#f07fa0', '#2f323b', '#f07fa0'), away: pale('#474b57', '#f07fa0'), base: 67, air: 0.22, motto: 'Happiest in the dirt', group: 'Creek' },
  { id: 'sun', town: 'Sunfield', name: 'Beekeepers', abbr: 'SUN', main: '#f2c230', alt: '#26231f', home: kit('#f2c230', '#26231f', '#26231f', '#f2c230', '#f2c230', '#26231f'), away: pale('#d9a514', '#26231f'), base: 63, air: 0.75, motto: 'Stay calm, wear the hat', group: 'Creek' },
];
export const club = (id: string) => CLUBS.find((c) => c.id === id)!;

const FIRST = 'Abel Ames Arlo Asa Barrett Beau Bram Cal Casper Cedric Clem Colby Cyrus Dario Desmond Dov Eamon Elias Emeka Enzo Ezra Felix Finch Gideon Griff Hank Harlan Hollis Ike Isaac Ivo Jabari Jasper Jory Kai Keon Kofi Lamar Leif Linus Lonnie Lucian Malik Marcel Milo Moses Nash Nico Obi Odell Omar Orson Otis Pavel Percy Quill Rafa Ravi Reuben Roscoe Rufus Sami Silas Sol Tariq Theo Tobin Ty Ulric Virgil Wade Walt Wendell Wyatt Xavi Yusuf Zeke'.split(' ');
const LAST = 'Abernathy Adeyemi Alder Ashworth Baptiste Barrow Birch Blackwood Boone Bracken Bramble Calloway Cobb Copeland Crane Dabney Delacroix Dunmore Eastwick Ellery Fairweather Fenn Figueroa Fontaine Gable Garrity Goodspeed Grubb Hale Hargrove Hatch Holloway Hyde Ibarra Ives Jessup Kestrel Kilbride Kincaid Larkin Ledbetter Lowe Mabry Marsh Mbeki Mercer Moss Nakoa Nettles Oakes Okafor Ortega Pell Pettibone Pike Plum Quigley Rainey Ransom Reyes Rook Rourke Sato Shale Sparrow Stoker Strand Sutter Tallow Tamm Thackeray Thorne Trask Tuttle Underhill Vance Vega Waverly Whitlock Winslow Wren Yarrow Yates Zeller'.split(' ');

/** the eleven either side of the ball, and the kicker */
export const SLOTS: Pos[] = ['QB', 'RB', 'WR', 'WR', 'WR', 'TE', 'OL', 'OL', 'OL', 'OL', 'OL', 'DL', 'DL', 'DL', 'DL', 'LB', 'LB', 'LB', 'CB', 'CB', 'S', 'S', 'K'];
export const POS_NAME: Record<Pos, string> = { QB: 'Quarterback', RB: 'Running back', WR: 'Receiver', TE: 'Tight end', OL: 'Lineman', DL: 'Pass rusher', LB: 'Linebacker', CB: 'Cornerback', S: 'Safety', K: 'Kicker' };
export const SKILL_NAME: Record<Pos, string> = { QB: 'Accuracy', RB: 'Footwork', WR: 'Hands', TE: 'Hands', OL: 'Blocking', DL: 'Rushing', LB: 'Tackling', CB: 'Cover', S: 'Cover', K: 'Accuracy' };
/** what a position is like: added to a player's level for speed, power, craft */
const SHAPE: Record<Pos, [number, number, number]> = { QB: [-8, 2, 4], RB: [10, 0, 2], WR: [12, -14, 4], TE: [-2, 6, 0], OL: [-26, 14, 6], DL: [-12, 12, 5], LB: [2, 5, 4], CB: [12, -12, 4], S: [8, -2, 2], K: [-14, 5, 5] };
const WEIGHT: Record<Pos, [number, number, number]> = { QB: [0.15, 0.25, 0.6], RB: [0.45, 0.2, 0.35], WR: [0.45, 0.05, 0.5], TE: [0.25, 0.3, 0.45], OL: [0.05, 0.4, 0.55], DL: [0.2, 0.35, 0.45], LB: [0.3, 0.25, 0.45], CB: [0.4, 0.05, 0.55], S: [0.4, 0.15, 0.45], K: [0, 0.45, 0.55] };
const NUMS: Record<Pos, [number, number]> = { QB: [1, 19], RB: [20, 39], WR: [80, 89], TE: [40, 49], OL: [60, 79], DL: [90, 99], LB: [50, 59], CB: [21, 32], S: [33, 45], K: [2, 9] };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const pickOf = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
export const ri = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const bell = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;

let nextId = 1;
export const bumpIds = (over: number) => { nextId = Math.max(nextId, over + 1); };
export function makePlayer(pos: Pos, level: number, age = ri(21, 32)): Player {
  const s = SHAPE[pos], v = (k: number) => Math.round(clamp(level + s[k] + bell() * 11, 25, 99));
  const p: Player = { id: nextId++, first: pickOf(FIRST), last: pickOf(LAST), pos, num: ri(...NUMS[pos]), age, tone: ri(0, 4), spd: v(0), pow: v(1), skl: v(2) }; p.trait = known(p); return p;
}
/** one number for a player, on the same scale whatever they play */
export function ovr(p: Player) {
  const w = WEIGHT[p.pos], s = SHAPE[p.pos];
  return Math.round(clamp((p.spd - s[0]) * w[0] + (p.pow - s[1]) * w[1] + (p.skl - s[2]) * w[2], 20, 99));
}
/** no two people in a list share a surname */
export function distinct(list: Player[], taken: Player[] = []) { const names = new Set(taken.map((p) => p.last)); for (const p of list) { let n = 0; while (names.has(p.last) && n++ < 40) p.last = pickOf(LAST); names.add(p.last); } return list; }
export function makeSquad(level: number): Player[] {
  const used = new Set<number>(), names = new Set<string>();
  return SLOTS.map((pos) => {
    const p = makePlayer(pos, level + bell() * 7);
    while (used.has(p.num)) p.num = (p.num % 99) + 1;
    used.add(p.num);
    while (names.has(p.last)) p.last = pickOf(LAST); names.add(p.last);
    return p;
  });
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
export const avgOf = avg;
export const offence = (s: Player[]) => Math.round(avg(s.slice(0, 11).map((p) => ovr(p) * (p.pos === 'QB' ? 2 : 1))) * (11 / 12));
export const defence = (s: Player[]) => Math.round(avg(s.slice(11, 22).map(ovr)));
export const rating = (s: Player[]) => Math.round((offence(s) + defence(s)) / 2);
