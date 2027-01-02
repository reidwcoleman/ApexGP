import { rng } from './shared.ts';

/** What carries over between matches: experience, the day's errands, the season's pass, and the skins, dances, kites and trails they earn. All in this browser, and none of it for sale. */
export const KITES: { name: string; c: [number, number]; at: number; /** from the pass, not from a level */ pass?: boolean }[] = [
  { name: "Character's own", c: [0, 0], at: 1 }, { name: 'Cherry and cream', c: [0xd9502e, 0xf4ead2], at: 2 }, { name: 'Deep teal', c: [0x14506e, 0x35d0c3], at: 3 }, { name: 'Buttercup', c: [0xf2b63a, 0xfff3dc], at: 5 },
  { name: 'Heather', c: [0x8a4fa8, 0xe6c3ef], at: 7 }, { name: 'Pine and gold', c: [0x1f5a43, 0xf2b63a], at: 9 }, { name: 'Coral', c: [0xff6f61, 0xffd9c2], at: 12 }, { name: 'Midnight', c: [0x1b1f4a, 0x8fb7ff], at: 15 },
  { name: 'Red and blue', c: [0xe02d2d, 0x1d4fd8], at: 18 }, { name: 'Jade and bronze', c: [0x2fa08c, 0xc97a44], at: 22 }, { name: 'Violet storm', c: [0x4a3a86, 0xc9d8ff], at: 27 }, { name: 'Legendary', c: [0xf5ab38, 0x14202a], at: 33 },
  // the season's own
  ...([['Ultraviolet', 0x5b3fa8, 0xf0a8ff], ['Picnic', 0xc8322c, 0xf6e3c4], ['Sky high', 0x3a7bd5, 0xd9f2ff], ['Marmalade', 0xf08a24, 0x4a2c12], ['Camo green', 0x2f6a3a, 0xb7d66a], ['Pearl', 0xf4efe6, 0xb8c6d8], ['Foxglove', 0xd24f9a, 0x2a1840], ['Black and gold', 0x20262c, 0xd9a441], ['Sunburst', 0xffd34d, 0xe8502a], ['Neon night', 0x1a1038, 0x35e0d0]] as [string, number, number][]).map(([name, a, b]) => ({ name, c: [a, b] as [number, number], at: 0, pass: true })),
];
export const TRAILS: { name: string; c: [number, number, number][]; at: number; pass?: boolean }[] = [
  { name: 'None', c: [], at: 1 }, { name: 'Ribbons', c: [[1.6, 0.35, 0.15], [1.6, 1.4, 1.1]], at: 4 }, { name: 'Ice spray', c: [[0.3, 1.6, 1.6], [1.4, 1.7, 1.8]], at: 8 }, { name: 'Embers', c: [[4, 1.4, 0.25], [4, 2.6, 0.6]], at: 13 }, { name: 'Northern light', c: [[0.4, 2.6, 1.4], [1.6, 0.7, 3]], at: 20 }, { name: 'Gold dust', c: [[4, 2.8, 0.7]], at: 30 },
  ...([['Lavender', [[1.6, 0.8, 2.6], [2.4, 1.6, 3]]], ['Petals', [[3, 1, 1.6], [3, 2.2, 2.4]]], ['Toxic', [[0.3, 1.8, 1.2], [1, 2.6, 2]]], ['Firefly', [[4, 2.4, 0.5], [4, 3.4, 1.4]]], ['Frost', [[1.6, 2.4, 3.4], [3, 3.2, 3.6]]], ['Thunderhead', [[1.2, 0.6, 3.4], [0.4, 2.6, 3.2]]], ['Rainbow', [[4, 0.6, 0.4], [4, 3, 0.4], [0.5, 3, 0.8], [0.5, 1.4, 4], [2.4, 0.6, 3.6]]]] as [string, [number, number, number][]][]).map(([name, c]) => ({ name, c, at: 0, pass: true })),
];
export type Deed = 'home' | 'dealt' | 'chest' | 'timber' | 'build' | 'rope' | 'sail' | 'head' | 'lift' | 'top10' | 'dance' | 'win' | 'match' | 'slide' | 'hook' | 'cut' | 'crate' | 'eat' | 'buy' | 'forge' | 'fire' | 'fish' | 'bounce' | 'captain' | 'guard';
const ERRANDS: { k: Deed; n: number; t: string; xp: number }[] = [
  { k: 'home', n: 3, t: 'Eliminate 3 players', xp: 400 }, { k: 'dealt', n: 600, t: 'Deal 600 damage', xp: 350 }, { k: 'chest', n: 5, t: 'Open 5 chests', xp: 300 }, { k: 'timber', n: 400, t: 'Gather 400 wood, stone or metal', xp: 300 },
  { k: 'build', n: 30, t: 'Put up 30 pieces', xp: 300 }, { k: 'rope', n: 3, t: 'Ride 3 ziplines', xp: 250 }, { k: 'sail', n: 600, t: 'Drive a car 600 metres', xp: 300 }, { k: 'head', n: 4, t: 'Land 4 headshots', xp: 400 },
  { k: 'top10', n: 2, t: 'Finish in the last ten twice', xp: 450 }, { k: 'dance', n: 3, t: 'Dance, wave or cheer 3 times', xp: 200 }, { k: 'match', n: 3, t: 'Play 3 matches', xp: 300 }, { k: 'slide', n: 10, t: 'Slide 10 times', xp: 250 }, { k: 'cut', n: 8, t: 'Cut 8 windows or doorways in your walls', xp: 300 }, { k: 'crate', n: 1, t: 'Open a supply crate', xp: 350 },
  { k: 'captain', n: 1, t: 'Beat a boss and take the key', xp: 500 }, { k: 'fish', n: 4, t: 'Catch 4 fish', xp: 300 }, { k: 'buy', n: 2, t: 'Buy 2 things from a shop', xp: 250 }, { k: 'forge', n: 2, t: 'Upgrade a weapon twice', xp: 300 }, { k: 'bounce', n: 5, t: 'Bounce 5 times at Candy Carnival', xp: 250 }, { k: 'eat', n: 6, t: 'Eat 6 apples, mushrooms or coconuts', xp: 200 },
];
const PAY: Partial<Record<Deed, number>> = { home: 90, dealt: 0.35, chest: 25, timber: 0.15, build: 2, rope: 15, sail: 0.05, head: 25, lift: 60, captain: 120, guard: 30, fish: 15, win: 500, match: 60 };
/** something won: a skin ('juno~night'), a dance (its id), a kite or a trail (its number in the list) */
export interface Reward { kind: 'skin' | 'emote' | 'kite' | 'trail'; id: string; /** where it comes from: the pass tier, or how it's earned */ tier?: number; how?: string }
export const SEASON = { n: 1, name: 'Touchdown', tiers: 50, step: 700 };
// (ten of the sixteen sailors there are to win come up the pass, the last of them at the top; between them, outfits for the first eight)
const SKIN_AT: Record<number, string> = { 1: 'blitz', 5: 'juno~deep', 6: 'wren', 10: 'jack~rise', 11: 'brick', 16: 'ember', 20: 'sarge~heath', 21: 'nettle', 25: 'juno~chalk', 26: 'dozer', 30: 'tansy~chalk', 31: 'vega', 36: 'clank', 40: 'mochi~night', 41: 'bit', 45: 'juno~night', 46: 'hush~night', 50: 'rex' };
const NEW_EMOTES = ['d:jig', 'd:salute', 'd:crab', 'd:anchor', 'd:spyglass', 'd:sidestep', 'd:row', 'd:flex', 'd:kite', 'd:bell', 'd:shiver', 'd:laugh', 'd:clockwork', 'd:shrug', 'd:twirl'];
/** the season's fifty tiers, in order: a skin, a dance, a kite, a trail, a skin, and round again */
export const PASS: Reward[] = (() => {
  const out: Reward[] = [], k0 = KITES.findIndex((k) => k.pass), t0 = TRAILS.findIndex((t) => t.pass);
  let e = 0, k = 0, t = 0;
  for (let n = 1; n <= SEASON.tiers; n++) {
    const m = n % 5;
    if (SKIN_AT[n]) out.push({ kind: 'skin', id: SKIN_AT[n], tier: n });
    else if (m === 3) out.push({ kind: 'kite', id: String(k0 + k++), tier: n });
    else if (m === 4 && t < TRAILS.length - t0) out.push({ kind: 'trail', id: String(t0 + t++), tier: n });
    else out.push({ kind: 'emote', id: NEW_EMOTES[e++], tier: n });
  }
  return out;
})();
/** skins for things done over a whole career */
export const FEATS: { k: Deed; n: number; skin: string; t: string }[] = [
  { k: 'match', n: 5, skin: 'cluck', t: 'Play 5 matches' }, { k: 'match', n: 25, skin: 'reed~rise', t: 'Play 25 matches' }, { k: 'match', n: 60, skin: 'jack~chalk', t: 'Play 60 matches' },
  { k: 'home', n: 10, skin: 'tansy~deep', t: 'Eliminate 10 players' }, { k: 'home', n: 50, skin: 'sable', t: 'Eliminate 50 players' }, { k: 'home', n: 150, skin: 'tansy~night', t: 'Eliminate 150 players' },
  { k: 'win', n: 1, skin: 'octavia', t: 'Win a match' }, { k: 'win', n: 5, skin: 'sarge~chalk', t: 'Win 5 matches' }, { k: 'win', n: 15, skin: 'juno~gilt', t: 'Win 15 matches' },
  { k: 'chest', n: 60, skin: 'jack~deep', t: 'Open 60 chests' }, { k: 'fish', n: 15, skin: 'mochi~deep', t: 'Catch 15 fish' }, { k: 'head', n: 30, skin: 'hush~chalk', t: 'Land 30 headshots' },
  { k: 'build', n: 400, skin: 'reed~moss', t: 'Put up 400 pieces' }, { k: 'captain', n: 5, skin: 'hush~gilt', t: 'Beat 5 bosses' },
];
const OUTFIT_IDS = ['deep', 'rise', 'heath', 'moss', 'chalk', 'night', 'gilt'], SCULPTS = ['ace', 'juno', 'sarge', 'tansy', 'jack', 'mochi', 'hush', 'reed'];
/** every other skin is somewhere on the island: in a chest, on a captain, or waiting for whoever wins */
/** three sailors nobody is handed: they are won, or taken from a captain */
export const RARE = ['zib', 'bones', 'flurry'];
export const FINDS: string[] = SCULPTS.flatMap((c) => OUTFIT_IDS.map((o) => `${c}~${o}`)).filter((q) => !Object.values(SKIN_AT).includes(q) && !FEATS.some((f) => f.skin === q));
/** how likely each thing is to have a skin in it */
const LUCK = { chest: 0.03, crate: 0.14, captain: 0.3, top10: 0.2, win: 1 };
/** for a realm never visited before */
export const DISCOVER = 150;
interface Save { /** realms they've been to */ realms?: string[]; xp: number; wins: number; homes: number; games: number; day: string; did: Record<string, number>; paid: string[]; kite: number; trail: number; /** every deed, ever */ life: Record<string, number>; /** all that's been won: 'skin:juno~night' */ have: string[]; /** won, and not yet looked at */ fresh: string[] }
const KEY = 'kitefall.log.v1', today = () => new Date().toLocaleDateString('en-CA');
/** each level asks a little more than the last */
export const levelOf = (xp: number) => { let l = 1, need = 400; while (xp >= need) (xp -= need), l++, (need = 400 + l * 90); return { level: l, into: xp, need }; };

/** characters that took over from somebody: whoever had the old one has the new one */
const HEIRS: Record<string, string> = { marlow: 'ace', brine: 'sarge', wick: 'jack', gull: 'mochi', flint: 'vega', salt: 'dozer', fathom: 'clank', cog: 'bit', lure: 'zib', pip: 'blitz', brack: 'brick', tide: 'rex', puffin: 'cluck' };
export const renamed = (skin: string) => { const [id, o] = skin.split('~'); return (HEIRS[id] ?? id) + (o ? '~' + o : ''); };
export class Progress {
  s: Save = { xp: 0, wins: 0, homes: 0, games: 0, day: '', did: {}, paid: [], kite: 0, trail: 0, life: {}, have: [], fresh: [] };
  /** told whenever something is won */
  onGain: (r: Reward) => void = () => {};
  /** this match's takings */
  got = 0;
  onDone: (text: string, xp: number) => void = () => {};
  constructor() {
    try { Object.assign(this.s, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* none yet */ }
    // (what was won before the cast was redrawn is theirs still, under the new names)
    for (const l of ['have', 'fresh'] as const) this.s[l] = [...new Set(this.s[l].map((q) => (q.startsWith('skin:') ? 'skin:' + renamed(q.slice(5)) : q)))];
    // (a career that began before the pass did still counts)
    const s = this.s;
    s.life.match ??= s.games; s.life.home ??= s.homes; s.life.win ??= s.wins;
    this.roll();
    this.check(true);
  }
  private roll() {
    if (this.s.day !== today()) (this.s.day = today()), (this.s.did = {}), (this.s.paid = []);
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private window */ }
  }
  errands() {
    this.roll();
    const r = rng([...this.s.day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)), l = [...ERRANDS], out: (typeof ERRANDS)[number][] = [];
    while (out.length < 3) out.push(l.splice(Math.floor(r() * l.length), 1)[0]);
    return out.map((e) => ({ ...e, did: Math.min(e.n, Math.floor(this.s.did[e.k] ?? 0)), done: this.s.paid.includes(e.k) }));
  }
  add(k: Deed, n = 1) {
    const s = this.s, pay = (PAY[k] ?? 0) * n;
    s.did[k] = (s.did[k] ?? 0) + n;
    s.life[k] = (s.life[k] ?? 0) + n;
    if (k === 'win') s.wins++;
    if (k === 'home') s.homes++;
    if (k === 'match') s.games++;
    this.earn(pay);
    for (const e of this.errands()) if (!e.done && (s.did[e.k] ?? 0) >= e.n) s.paid.push(e.k), this.earn(e.xp), this.onDone(e.t, e.xp);
  }
  earn(n: number) {
    this.s.xp += n;
    this.got += n;
    this.check();
  }
  /** how far up the pass: the tier reached, and the way to the next */
  get pass() {
    const x = Math.floor(this.s.xp), tier = Math.min(SEASON.tiers, 1 + Math.floor(x / SEASON.step));
    return { tier, into: tier >= SEASON.tiers ? SEASON.step : x % SEASON.step, need: SEASON.step };
  }
  has(kind: Reward['kind'], id: string): boolean {
    if (kind === 'skin') return SCULPTS.includes(id) || this.s.have.includes('skin:' + id);
    if (kind === 'emote') return !NEW_EMOTES.includes(id) || this.s.have.includes('emote:' + id);
    const l = kind === 'kite' ? KITES : TRAILS, q = l[+id];
    return !!q && (q.pass ? this.s.have.includes(kind + ':' + id) : this.level.level >= q.at);
  }
  /** the first time they set foot in a realm: how many that makes, or nothing if they've been */
  reach(id: string): number {
    const l = (this.s.realms ??= []);
    if (l.includes(id)) return 0;
    l.push(id);
    this.earn(DISCOVER);
    this.save();
    return l.length;
  }
  private gain(r: Reward, quiet = false) {
    const key = r.kind + ':' + r.id;
    if (this.s.have.includes(key)) return false;
    this.s.have.push(key);
    this.s.fresh.push(key);
    if (!quiet) this.onGain(r);
    return true;
  }
  /** hand over whatever the pass and the feats now owe */
  private check(quiet = false) {
    const t = this.pass.tier, s = this.s;
    for (const r of PASS) if (r.tier! <= t) this.gain(r, quiet);
    for (const f of FEATS) if ((s.life[f.k] ?? 0) >= f.n) this.gain({ kind: 'skin', id: f.skin, how: f.t }, quiet);
  }
  /** was there a skin in it? The rarest are only ever won or taken from a captain */
  find(from: keyof typeof LUCK, r = Math.random): Reward | null {
    if (r() > LUCK[from]) return null;
    const rare = from === 'win' || from === 'captain', new1 = rare && r() < 0.4 ? RARE.filter((q) => !this.s.have.includes('skin:' + q)) : [];
    const left = new1.length ? new1 : FINDS.filter((q) => !this.s.have.includes('skin:' + q) && (rare || !/~(gilt|night)$/.test(q)));
    if (!left.length) return null;
    const got: Reward = { kind: 'skin', id: left[Math.floor(r() * left.length)], how: from === 'win' ? 'Won' : from === 'captain' ? 'From a boss' : 'Found in a chest' };
    this.gain(got);
    return got;
  }
  /** every skin this sailor may wear */
  wardrobe(all: string[]) {
    return all.filter((q) => this.has('skin', q));
  }
  /** the NEW marks go once they've been looked at */
  seen(kind?: Reward['kind']) {
    this.s.fresh = kind ? this.s.fresh.filter((q) => !q.startsWith(kind + ':')) : [];
    this.save();
  }
  get level() {
    return levelOf(Math.floor(this.s.xp));
  }
}
