// Deep Cut's rules: the prompt bank parsed, answers matched (case, accents, plurals, small typos),
// and how rare each answer is. A prompt's answers are listed most common first; an answer's share of
// players follows a Zipf-like curve over that order, so the first few are what nearly everyone says
// and the tail is what almost nobody does.
import { BANK } from './bank.ts';
import { BANK2 } from './bank2.ts';
import { BANK3, HEADS } from './bank3.ts';
import { BANK4, EXTEND } from './bank4.ts';
import { HEADS4 } from './heads4.ts';
import { BANK5 } from './bank5.ts';

export type TierId = 'pebble' | 'copper' | 'silver' | 'gold' | 'emerald' | 'diamond';
export interface Tier { id: TierId; name: string; color: string; ink: string; depth: number; emoji: string; min: number }

// share thresholds: an answer at or above `min` of players lands in that tier
export const TIERS: Tier[] = [
  { id: 'pebble', name: 'Pebble', color: '#a89b8c', ink: '#3b322a', depth: 50, emoji: '🪨', min: 0.08 },
  { id: 'copper', name: 'Copper', color: '#d0763c', ink: '#3a1d0c', depth: 120, emoji: '🟧', min: 0.03 },
  { id: 'silver', name: 'Silver', color: '#b8c4cf', ink: '#26313b', depth: 220, emoji: '⬜', min: 0.012 },
  { id: 'gold', name: 'Gold', color: '#f3b52f', ink: '#3d2a00', depth: 340, emoji: '🟨', min: 0.005 },
  { id: 'emerald', name: 'Emerald', color: '#2fbf71', ink: '#06301a', depth: 480, emoji: '🟩', min: 0.0018 },
  { id: 'diamond', name: 'Diamond', color: '#74d8ff', ink: '#06283a', depth: 650, emoji: '💎', min: 0 },
];
export const tierById = (id: TierId) => TIERS.find((t) => t.id === id)!;
export const tierOf = (share: number) => TIERS.find((t) => share >= t.min)!;

export type Rule = { kind: 'start'; v: string } | { kind: 'len'; v: number } | { kind: 'has'; v: string } | { kind: 'end'; v: string } | { kind: 'words'; v: number } | { kind: 'double'; v: '' };
export interface Answer { name: string; rank: number; share: number; tier: Tier }
export interface Prompt {
  id: string; cat: string; text: string; answers: Answer[];
  /** every listed answer's spellings, by rank */
  lists: string[][];
  /** for a cut prompt ("starts with P", "5 letters", "has a Z"): the prompt it was cut from, and its rule */
  parent?: Prompt; rule?: Rule;
  /** answers from this rank on came from Wikidata (bank4.ts): known, but only an exact or near-exact
   *  spelling counts for them, so a typo of a common answer isn't taken for an obscure one */
  core?: number;
  /** the whole-bank group a prompt belongs to (a parent and its letter prompts share one) */
  family: string;
  // (built on first use: see ensure())
  index?: Map<string, number>; keys?: string[]; ends?: Map<string, Set<number>>; sounds?: Map<string, number>; soundKeys?: string[];
}

const SMALL = new Set(['of', 'and', 'the', 'in', 'on', 'a', 'an', 'de', 'du', 'la', 'le', 'da', 'di', 'von', 'van', 'der', 'to', 'for', 'at', 'with', 'n']);
const UPPER = new Set(['nyc', 'la', 'uk', 'uae', 'usa', 'drc', 'kfc', 'bbq', 'mlk', 'iss', 'atv', 'suv', 'rv', 'ceo', 'dj', 'asl', 'pe', 'ps5', 'ps4', 'ps3', 'ps2', 'n64', 'nes', 'snes', 'gba', 'psp', 'ds', '3ds', 'hp', 'ibm', 'amd', 'lg', 'ea', 'bmw', 'gmc', 'vw', 'byd', 'mg', 'tvr', 'ssc', 'jfk', 'fdr', 'lbj', 'edm', 'dnb', 'mma', 'f1', 'gta', 'fnaf', 'bts', 'ccr', 'ysl', 'apc', 'dc', 'sga', 'ufo', 'nba', 'nfl', 'mlb', 'tv', 'diy', 'ap', 'us', 'rc', 'dkny', 'apc', 'cos', 'xl', 'ii', 'jj', 'cv', 'jmw', 'k2', 'qpr', 'rnb', 'gps', 'a1', 'hp', 'ds', 'byd', 'nio', 'amc', 'ac', 'w', 'x', 'bk']);
const DISPLAY: Record<string, string> = {
  acdc: 'AC/DC', mcdonalds: "McDonald's", rnb: 'R&B', 'r&b': 'R&B', mms: "M&M's", 'm&m': "M&M's", 'h&m': 'H&M', 'a&w': 'A&W', 'd&d': 'D&D', 'a.p.c.': 'A.P.C.', 'r.e.m.': 'R.E.M.', rem: 'R.E.M.',
  iphone: 'iPhone', 'wall-e': 'WALL-E', 'c-3po': 'C-3PO', 'r2-d2': 'R2-D2', 'bb-8': 'BB-8', 'k-2so': 'K-2SO', 'ig-11': 'IG-11', 'ig-88': 'IG-88', 'l3-37': 'L3-37', '4-lom': '4-LOM', 'bd-1': 'BD-1',
  'ho-oh': 'Ho-Oh', 'mr mime': 'Mr. Mime', 'q*bert': 'Q*bert', 'x-ray': 'X-ray', 'k-pop/kpop': 'K-pop', 'k-pop': 'K-pop', 'lo-fi': 'Lo-fi', 'j-pop': 'J-pop', 'c-pop': 'C-pop', 'tiktok': 'TikTok', 'youtube': 'YouTube', 'linkedin': 'LinkedIn', 'whatsapp': 'WhatsApp',
  'paypal': 'PayPal', 'spacex': 'SpaceX', 'openai': 'OpenAI', 'playstation': 'PlayStation', 'oneplus': 'OnePlus', 'github': 'GitHub', 'gitlab': 'GitLab', 'bereal': 'BeReal', 'wechat': 'WeChat', 'gopro': 'GoPro', 'mongodb': 'MongoDB', 'servicenow': 'ServiceNow', 'godaddy': 'GoDaddy',
  'dr pepper': 'Dr Pepper', 'ps vita': 'PS Vita', '7up': '7UP', 'coke': 'Coke', 'nsync': 'NSYNC', 'abba': 'ABBA', 'u2': 'U2', 'blackpink': 'BLACKPINK', 'exo': 'EXO', 'txt': 'TXT', 'ive': 'IVE', 'itzy': 'ITZY', 'newjeans': 'NewJeans', 'le sserafim': 'LE SSERAFIM', 'ateez': 'ATEEZ', 'enhypen': 'ENHYPEN',
  javascript: 'JavaScript', typescript: 'TypeScript', html: 'HTML', css: 'CSS', sql: 'SQL', php: 'PHP', sas: 'SAS', spss: 'SPSS', cobol: 'COBOL', fortran: 'FORTRAN', basic: 'BASIC', matlab: 'MATLAB', vba: 'VBA', abap: 'ABAP', apl: 'APL', vhdl: 'VHDL', nascar: 'NASCAR', usb: 'USB', hdmi: 'HDMI', ssd: 'SSD', bios: 'BIOS', gpu: 'GPU', cpu: 'CPU', ram: 'RAM', psl: 'PSL', bmx: 'BMX', mma: 'MMA', nhl: 'NHL', psv: 'PSV', psg: 'PSG', lol: 'LOL', 'spongebob': 'SpongeBob', 'spongebob squarepants': 'SpongeBob SquarePants', 'mckinley': 'McKinley', 'mcenroe': 'McEnroe', 'mcgonagall': 'McGonagall', 'macaroni': 'Macaroni', 'iss': 'ISS', 'diy': 'DIY', 'atv': 'ATV', 'suv': 'SUV', 'me!': 'ME!', 'kfc': 'KFC', 'meta': 'Meta', 'the 1975': 'The 1975',
};

const deaccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** the matching key: lowercase, no accents, no articles at the front, letters and digits only */
export function norm(s: string): string {
  let t = deaccent(s.toLowerCase()).replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  t = t.replace(/^(the|a|an) /, '');
  return t.replace(/ /g, '');
}
/** the singular forms a key might be (pears -> pear, cherries -> cherry, peaches -> peach) */
function singulars(k: string): string[] {
  const out: string[] = [];
  if (k.length > 4 && k.endsWith('ies')) out.push(k.slice(0, -3) + 'y');
  if (k.length > 4 && k.endsWith('es')) out.push(k.slice(0, -2));
  if (k.length > 3 && k.endsWith('s') && !k.endsWith('ss')) out.push(k.slice(0, -1));
  return out;
}

function pretty(alias: string): string {
  const raw = alias.trim();
  if (DISPLAY[raw]) return DISPLAY[raw];
  return raw.split(' ').map((w, i) => {
    if (DISPLAY[w]) return DISPLAY[w];
    if (UPPER.has(w)) return w.toUpperCase();
    if (/^mc[a-z]/.test(w)) return 'Mc' + w[2].toUpperCase() + w.slice(3);
    if (i > 0 && SMALL.has(w)) return w;
    return w.split('-').map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p)).join('-');
  }).join(' ');
}

// share of players for the answer at `rank` (0 = most common) in a list of n: a Zipf-like curve with a
// long tail kept back for everything nobody listed
const ZIPF = 1.4;
function shares(n: number): number[] {
  const w = Array.from({ length: n }, (_, r) => 1 / Math.pow(r + 1, ZIPF));
  const tail = Math.pow(n + 0.5, 1 - ZIPF) / (ZIPF - 1) * 0.6;
  const total = w.reduce((a, b) => a + b, 0) + tail;
  return w.map((x) => x / total);
}

const wordsOf = (s: string) => deaccent(s.toLowerCase()).replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an) /, '').split(' ').filter(Boolean);

function makePrompt(cat: string, text: string, lists: string[][], family: string, extra: Partial<Prompt> = {}): Prompt {
  const sh = shares(lists.length);
  const answers: Answer[] = lists.map((al, r) => ({ name: al[0] === 'acdc' ? 'AC/DC' : pretty(al[0]), rank: r, share: sh[r], tier: tierOf(sh[r]) }));
  return { id: norm(text), cat, text, answers, lists, family, ...extra };
}
/** the lookups a prompt's matching needs, built the first time it is played */
function ensure(p: Prompt) {
  if (p.index) return;
  const index = new Map<string, number>();
  p.lists.forEach((al, r) => al.forEach((a) => { const k = norm(a); if (!index.has(k)) index.set(k, r); }));
  // singulars of every listed form, where they don't collide with a listed answer
  p.lists.forEach((al, r) => al.forEach((a) => singulars(norm(a)).forEach((s) => { if (!index.has(s)) index.set(s, r); })));
  // the first or last words of a longer name ("jacksonville" for the Jacksonville Jaguars): an answer
  // when only one listed name starts or ends that way
  const ends = new Map<string, Set<number>>();
  p.lists.forEach((al, r) => al.forEach((a) => {
    const w = wordsOf(a);
    for (let i = 1; i < w.length; i++) for (const part of [w.slice(0, i).join(''), w.slice(i).join('')]) {
      if (part.length < 5) continue;
      if (!ends.has(part)) ends.set(part, new Set());
      ends.get(part)!.add(r);
    }
  }));
  // how each listed form sounds, for answers spelled the way they're said ("shiwawa", "jiraff")
  const sounds = new Map<string, number>();
  for (const [k, r] of index) { const sk = sound(k); if (sk.length >= 3 && !sounds.has(sk)) sounds.set(sk, r); }
  Object.assign(p, { index, keys: [...index.keys()], ends, sounds, soundKeys: [...sounds.keys()] });
}

function readBank(src: string): { cat: string; text: string; lists: string[][] }[] {
  const out: { cat: string; text: string; lists: string[][] }[] = [];
  for (const block of src.split(/^## /m).slice(1)) {
    const nl = block.indexOf('\n');
    const [cat, text] = block.slice(0, nl).split('|').map((s) => s.trim());
    out.push({ cat, text, lists: readList(block.slice(nl + 1)) });
  }
  return out;
}
function readList(body: string): string[][] {
  const seen = new Set<string>();
  const lists: string[][] = [];
  for (const it of body.split(';').map((s) => s.trim()).filter(Boolean)) {
    // ("ac/dc" keeps its slash)
    const aliases = it === 'ac/dc' ? ['acdc', 'ac dc', 'ac/dc'] : it.split('/').map((a) => a.trim()).filter(Boolean);
    const k = norm(aliases[0]);
    if (!k || seen.has(k)) continue;
    aliases.forEach((a) => seen.add(norm(a)));
    lists.push(aliases);
  }
  return lists;
}
/** one long list from several: a hand-written head of the commonest answers, then the source lists
 *  taken a rank at a time, so each one's common answers come before anyone's rare ones */
function merged(head: string[][], sources: string[][][]): string[][] {
  const seen = new Set<string>();
  const out: string[][] = [];
  const add = (al: string[]) => { const ks = al.map(norm); if (ks.some((k) => seen.has(k))) return; ks.forEach((k) => seen.add(k)); out.push(al); };
  head.forEach(add);
  const longest = Math.max(0, ...sources.map((l) => l.length));
  for (let r = 0; r < longest; r++) for (const l of sources) if (l[r]) add(l[r]);
  return out;
}

// cut prompts: a big list narrowed by a rule ("Name a fruit that starts with P", "Name any animal with
// exactly 5 letters", "Name a food with the letter Z in it"). The order (and so the rarity) carries over.
const lettersOf = (al: string[]) => norm(al[0]).replace(/[^a-z]/g, '');
function ruleOk(al: string[], r: Rule): boolean {
  const k = lettersOf(al);
  if (r.kind === 'start') return /^[a-z]/.test(norm(al[0])) && k[0] === r.v.toLowerCase();
  if (r.kind === 'len') return !/[^a-z]/.test(norm(al[0])) && !al[0].includes(' ') && k.length === r.v;
  if (r.kind === 'end') return k.length > 2 && k[k.length - 1] === r.v.toLowerCase();
  if (r.kind === 'words') return wordsOf(al[0]).length === r.v;
  if (r.kind === 'double') return /([a-z])\1/.test(k);
  return k.includes(r.v.toLowerCase());
}
/** why an answer doesn't fit a cut prompt's rule */
export function ruleMiss(name: string, r: Rule): string {
  if (r.kind === 'start') return `${name} doesn't start with ${r.v}`;
  if (r.kind === 'len') return `${name} doesn't have exactly ${r.v} letters`;
  if (r.kind === 'end') return `${name} doesn't end with ${r.v}`;
  if (r.kind === 'words') return `${name} isn't ${r.v} words long`;
  if (r.kind === 'double') return `${name} has no double letter`;
  return `${name} has no ${r.v} in it`;
}
function cutText(text: string, r: Rule) {
  const base = text.replace(/, past or present$/, '').replace(/, or [^,]+$/, '').replace(/ \([^)]*\)$/, '').replace(/ (from )?anywhere in the world$/, '');
  if (r.kind === 'start') return `${base} that starts with ${r.v}`;
  if (r.kind === 'len') return `${base} with exactly ${r.v} letters`;
  if (r.kind === 'end') return `${base} that ends with ${r.v}`;
  if (r.kind === 'words') return `${base} that's ${r.v === 2 ? 'two' : 'three'} words long`;
  if (r.kind === 'double') return `${base} with a double letter (like the PP in apple)`;
  return `${base} with the letter ${r.v} in it`;
}
function cuts(n: number): { rules: Rule[]; min: number; per: number }[] {
  const out: { rules: Rule[]; min: number; per: number }[] = [];
  const A = 'ABCDEFGHIJKLMNOPRSTUVWY'.split('');
  if (n >= 45) out.push({ rules: A.map((v) => ({ kind: 'start', v }) as Rule), min: 8, per: n >= 400 ? 26 : n >= 120 ? 16 : 10 });
  if (n >= 90) out.push({ rules: [3, 4, 5, 6, 7, 8, 9, 10, 11].map((v) => ({ kind: 'len', v }) as Rule), min: 10, per: 9 });
  if (n >= 120) out.push({ rules: 'ZXQJKVWYBHFG'.split('').map((v) => ({ kind: 'has', v }) as Rule), min: 10, per: n >= 400 ? 12 : 5 });
  if (n >= 80) out.push({ rules: 'AEYNSRTLDOHK'.split('').map((v) => ({ kind: 'end', v }) as Rule), min: 10, per: n >= 400 ? 12 : 6 });
  if (n >= 60) out.push({ rules: [{ kind: 'words', v: 2 }, { kind: 'words', v: 3 }, { kind: 'double', v: '' }], min: 10, per: 3 });
  return out;
}

function build(): Prompt[] {
  const base = [...readBank(BANK), ...readBank(BANK2), ...readBank(BANK3)];
  const byText = new Map(base.map((b) => [b.text, b]));
  const written = base.slice();
  // the giant "any" categories
  for (const h of readBank(HEADS)) {
    const from = (h.cat.split('<')[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const cat = h.cat.split('<')[0].trim();
    const sources = written.filter((b) => from.some((f) => b.text.toLowerCase().includes(f.toLowerCase()))).map((b) => b.lists);
    base.push({ cat, text: h.text, lists: merged(h.lists, sources) });
  }
  // the everyday prompts (bank5.ts)
  for (const b of readBank(BANK5)) if (!base.some((x) => x.text === b.text)) base.push(b);
  // more answers for written prompts, after the written ones
  const core = new Set<string[]>();
  for (const b of base) b.lists.forEach((al) => core.add(al));
  for (const e of readBank(EXTEND)) {
    const b = base.find((x) => x.text === e.text);
    if (!b) continue;
    const seen = new Set(b.lists.flatMap((al) => al.map(norm)));
    for (const al of e.lists) if (!al.some((a) => seen.has(norm(a)))) { b.lists.push(al); al.forEach((a) => seen.add(norm(a))); }
  }
  // new prompts: the best-known 150 count as written
  // (a written head of what people say first goes in front of the Wikidata order)
  const heads4 = new Map(readBank(HEADS4).map((h) => [h.text, h.lists]));
  for (const b of readBank(BANK4)) {
    if (base.some((x) => x.text === b.text)) continue;
    const head = heads4.get(b.text) ?? [];
    const seen = new Set(head.flatMap((al) => al.map(norm)));
    const tail = b.lists.filter((al) => !al.some((a) => seen.has(norm(a))));
    b.lists = [...head, ...tail];
    b.lists.slice(0, head.length + 120).forEach((al) => core.add(al));
    base.push(b);
  }
  const coreOf = (lists: string[][]) => { let n = 0; while (n < lists.length && core.has(lists[n])) n++; return n < lists.length ? n : undefined; };
  const out: Prompt[] = [];
  const ids = new Set<string>();
  for (const b of base) {
    if (ids.has(norm(b.text))) continue;
    ids.add(norm(b.text));
    const p = makePrompt(b.cat, b.text, b.lists, norm(b.text), { core: coreOf(b.lists) });
    out.push(p);
    if (b.cat === 'Words' || /starts with|ends with|rhymes|letters|in it|words long|double/i.test(b.text)) continue;
    for (const c of cuts(b.lists.length)) {
      const made = c.rules.map((r) => ({ r, l: b.lists.filter((al) => ruleOk(al, r)) })).filter((x) => x.l.length >= c.min).sort((x, y) => y.l.length - x.l.length).slice(0, c.per);
      for (const { r, l } of made) {
        const t = cutText(b.text, r);
        if (ids.has(norm(t)) || byText.has(t)) continue;
        ids.add(norm(t));
        out.push(makePrompt(b.cat, t, l, p.family, { parent: p, rule: r, core: coreOf(l) }));
      }
    }
  }
  return out;
}

// Every prompt is meant to be easy: anyone can name a fruit, so the only hard part is naming one nobody
// else does. Prompts that test knowledge instead (a constellation, a figure skater, a chess player) and
// letter puzzles (exactly 9 letters, has a Q, ends with K) stay out of play. Their lists still back old
// saves (BY_ID), but they are never asked. A "starts with" prompt stays only when it is still easy: at
// least 15 well-known answers start with that letter.
const HARD = new Set([
  'Name a horse breed', 'Name a cat breed', 'Name a Premier League club, past or present', 'Name a Formula 1 driver, past or present',
  'Name a Formula 1 circuit', 'Name a group of animals word', 'Name a famous golfer', 'Name a European soccer club outside England',
  'Name a skateboard or snowboard trick', 'Name a constellation', 'Name a programming language', 'Name a palindrome',
  'Name a type of rock or mineral', 'Name a city in the UK', 'Name a city in Australia', 'Name a volcano', 'Name a waterfall',
  'Name a famous castle', 'Name a Mexican state', 'Name a Canadian province or territory', 'Name a famous hockey player',
  'Name a famous WWE wrestler', 'Name a famous movie director', 'Name an album', 'Name a philosopher', 'Name a mathematician',
  'Name an astronaut', 'Name a chess player', 'Name a fashion designer', 'Name a supermodel', 'Name a cyclist', 'Name a swimmer',
  'Name a track and field athlete', 'Name a figure skater', 'Name a racing driver', 'Name a British prime minister',
  'Name a famous museum', 'Name a stadium or arena', 'Name a cathedral or famous church', 'Name a cocktail',
  'Name a soccer club anywhere in the world', 'Name a famous battle',
]);
// lists of people by surname or full name, where "starts with K" is a puzzle rather than an easy ask
const NO_LETTER = /scientist|painter|explorer|king or queen|writer|composer|inventor|comedian|car model|historical figure|athlete|player|boxer|quarterback|rapper|director/i;
function easy(p: Prompt): boolean {
  if (!p.parent) return !HARD.has(p.text);
  if (!easy(p.parent) || p.rule?.kind !== 'start' || NO_LETTER.test(p.parent.text)) return false;
  return (p.core ?? p.answers.length) >= 15;
}
/** every prompt ever made, including the ones no longer asked (old saves and recaps look them up) */
export const ALL = build();
/** the prompts in play */
export const PROMPTS = ALL.filter(easy);
export const BY_ID = new Map(ALL.map((p) => [p.id, p]));
export const IN_PLAY = new Set(PROMPTS.map((p) => p.id));
/** the prompts written by hand (no letter cuts) */
export const BASE_COUNT = PROMPTS.filter((p) => !p.parent).length;

// keys next to each other on a keyboard: hitting the wrong one of a pair costs less than a real misspelling
const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const NEAR = new Set<string>();
ROWS.forEach((row, y) => [...row].forEach((c, x) => {
  for (const [dy, dx] of [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, -1]]) {
    const o = ROWS[y + dy]?.[x + dx];
    if (o) NEAR.add(c + o);
  }
}));
const subCost = (a: string, b: string) => (a === b ? 0 : NEAR.has(a + b) ? 0.6 : 1);

// Damerau-Levenshtein (adjacent swaps count once, near-key slips 0.6), stopping early past `max`
function dist(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = a.length, n = b.length;
  let p2 = new Array(n + 1).fill(0), p1 = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    let best = cur[0];
    for (let j = 1; j <= n; j++) {
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + subCost(a[i - 1], b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 0.8);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    [p2, p1, cur] = [p1, cur, p2];
  }
  return p1[n];
}
/** how far off a spelling may be: about a third of the letters, from 4 letters up */
const allowed = (len: number) => (len <= 3 ? 0 : Math.min(4, Math.max(1, len * 0.3)));

/** a rough "how it sounds" key: ph=f, c=k/s, z=s, soft g=j, silent letters gone, vowel runs one mark, doubles single */
export function sound(k: string): string {
  let s = k.replace(/[^a-z0-9]/g, '');
  if (s.length < 3) return s;
  s = s.replace(/^(kn|gn|pn|ps|wr)/, (m) => m[1])
    .replace(/mb$/, 'm').replace(/ph/g, 'f').replace(/ght/g, 't').replace(/gh/g, 'g')
    .replace(/tch/g, 'ch').replace(/sch/g, 'sk').replace(/ck/g, 'k')
    .replace(/hu(?=[aeiou])/g, 'w').replace(/qu/g, 'kw').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's').replace(/(sh|ch|ti(?=[aeiou]))/g, 'X').replace(/c/g, 'k')
    .replace(/z/g, 's').replace(/dg(?=[eiy])/g, 'j').replace(/g(?=[eiy])/g, 'j')
    .replace(/wh/g, 'w').replace(/y/g, 'i').replace(/th/g, 't')
    .replace(/(.)h/g, '$1');
  s = s.replace(/(.)\1+/g, '$1').replace(/[aeiou]+/g, '*').replace(/(.)\1+/g, '$1').replace(/\*$/, '');
  return s;
}

export interface Match { answer: Answer; exact: boolean }
/** what an answer typed for this prompt counts as, or null if it isn't on the list */
export function match(p: Prompt, typed: string): Match | null {
  ensure(p);
  const k = norm(typed);
  if (!k) return null;
  // (the prompt's own words aren't answers: "river" for "Name a river")
  if (k.length > 2 && wordsOf(p.text).some((w) => w === k || singulars(k).includes(w))) return null;
  const index = p.index!, keys = p.keys!, sounds = p.sounds!, soundKeys = p.soundKeys!, endsMap = p.ends!;
  const direct = (key: string) => (index.has(key) ? p.answers[index.get(key)!] : null);
  const hit = direct(k) ?? singulars(k).map(direct).find(Boolean) ?? null;
  if (hit) return { answer: hit, exact: true };
  // the first or last words of a longer name ("jacksonville")
  const core = p.core ?? p.answers.length;
  const end = endsMap.get(k);
  if (end && end.size === 1 && ([...end][0] < core || k.length >= 6)) return { answer: p.answers[[...end][0]], exact: false };
  // a listed answer inside a longer phrase ("pikachu the pokemon", "golden retriever dog")
  const words = wordsOf(typed);
  let phrase: Answer | null = null, plen = 0;
  if (words.length <= 5) {
    for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= words.length; j++) {
      if (j - i === words.length) continue;
      const sub = words.slice(i, j).join('');
      if (sub.length < 4 || sub.length <= plen) continue;
      const a = direct(sub) ?? singulars(sub).map(direct).find(Boolean);
      if (a && words.length - (j - i) <= 2) { phrase = a; plen = sub.length; }
    }
  }
  if (phrase) return { answer: phrase, exact: false };
  // a misspelling: the closest listed spelling, the more common answer on a tie
  let best: Answer | null = null, bd = 99;
  for (const key of keys) {
    const cap = Math.min(allowed(k.length), allowed(key.length));
    if (!cap || Math.abs(key.length - k.length) > cap) continue;
    const d = dist(k, key, cap);
    if (d > cap) continue;
    const a = p.answers[index.get(key)!];
    if (a.rank >= core && (d > 1 || k.length < 6)) continue;
    if (d < bd - 1e-6 || (Math.abs(d - bd) < 1e-6 && best && a.rank < best.rank)) { best = a; bd = d; }
  }
  if (best) return { answer: best, exact: false };
  // spelled the way it sounds
  const sk = sound(k);
  if (sk.length >= 3 && sounds.has(sk) && (sounds.get(sk)! < core || sk.length >= 5)) return { answer: p.answers[sounds.get(sk)!], exact: false };
  if (sk.length >= 6) {
    const cap = sk.length >= 9 ? 2 : 1;
    for (const key of soundKeys) {
      if (key.length < 6 || Math.abs(key.length - sk.length) > cap) continue;
      const d = dist(sk, key, cap);
      if (d > cap) continue;
      const a = p.answers[sounds.get(key)!];
      if (a.rank >= core) continue;
      if (d < bd - 1e-6 || (Math.abs(d - bd) < 1e-6 && best && a.rank < best.rank)) { best = a; bd = d; }
    }
    if (best) return { answer: best, exact: false };
  }
  // the start of exactly one answer ("pomegr", "tyrann")
  if (k.length >= 5) {
    const starts = new Set<number>();
    for (const key of keys) if (key.startsWith(k) && k.length >= key.length * 0.55 && index.get(key)! < core) starts.add(index.get(key)!);
    if (starts.size === 1) return { answer: p.answers[[...starts][0]], exact: false };
  }
  return null;
}

export const pct = (share: number) => {
  const v = share * 100;
  if (v >= 10) return Math.round(v) + '%';
  if (v >= 1) return v.toFixed(1).replace(/\.0$/, '') + '%';
  if (v >= 0.1) return v.toFixed(1) + '%';
  return '<0.1%';
};

// ---- days and picks -------------------------------------------------------------------------------
export const EPOCH = Date.UTC(2026, 11, 7); // Dig #1
export function dayNumber(d = new Date()): number {
  const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.floor((local - EPOCH) / 86400000) + 1;
}
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffled<T>(arr: T[], seed: number): T[] {
  const r = rng(seed), a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const DAILY = 7;
const fnv = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// The bank is split in two for good: the Daily's prompts (two in five) and everything else (Bottomless and
// parties). Free play never hands out a prompt a future Daily will ask.
export const DAILY_POOL = PROMPTS.filter((p) => fnv(p.id) % 5 < 2);
export const FREE_POOL = PROMPTS.filter((p) => fnv(p.id) % 5 >= 2);
/** a shuffled order where the same family (a list and its letter cuts) doesn't come up within `gap` picks */
function spread(list: Prompt[], seed: number, gap: number): Prompt[] {
  const rest = shuffled(list, seed), out: Prompt[] = [];
  while (rest.length) {
    const recent = new Set(out.slice(-gap).map((p) => p.family));
    let i = rest.findIndex((p) => !recent.has(p.family));
    if (i < 0) i = 0;
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}
const cycles = new Map<number, Prompt[]>();
/** the day's prompts: the Daily pool walked in a spread-out shuffled order, so no prompt comes back until every other one has had its day */
export function dailyPrompts(day: number): Prompt[] {
  const n = DAILY_POOL.length, out: Prompt[] = [];
  for (let k = 0; k < DAILY; k++) {
    const pos = (day - 1) * DAILY + k, cycle = Math.floor(pos / n);
    if (!cycles.has(cycle)) cycles.set(cycle, spread(DAILY_POOL, 9173 + cycle * 7919, 14));
    out.push(cycles.get(cycle)![pos % n]);
  }
  return out;
}
/** today's Daily for this player: the shared seven, except any they have already seen (from an older
 *  word list, or a Daily they played before an update), swapped for unseen Daily prompts */
export function dailyFor(day: number, seen: Set<string>): Prompt[] {
  const base = dailyPrompts(day);
  const used = new Set(base.map((p) => p.id));
  const spare = DAILY_POOL.filter((p) => !seen.has(p.id) && !used.has(p.id)).sort((a, b) => fnv(a.id + day) - fnv(b.id + day));
  return base.map((p) => { if (!seen.has(p.id)) return p; const s = spare.shift(); if (s) used.add(s.id); return s ?? p; });
}
/** the next free-play prompt for this player: one never seen, not from a family seen lately; once
 *  everything has been seen, the one seen longest ago */
export function nextFree(seen: string[], r: () => number, also: Set<string> = new Set()): Prompt {
  const seenSet = new Set(seen);
  const fams = new Set(seen.slice(-40).map((id) => BY_ID.get(id)?.family));
  const fresh = FREE_POOL.filter((p) => !seenSet.has(p.id) && !also.has(p.id));
  const pool = fresh.filter((p) => !fams.has(p.family));
  const pick = pool.length ? pool : fresh;
  if (pick.length) return pick[Math.floor(r() * pick.length)];
  const order = new Map(seen.map((id, i) => [id, i]));
  return FREE_POOL.slice().sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1))[0];
}
/** a few answers nobody thinks of, for the reveal */
export function deepCuts(p: Prompt, n: number, seed: number, not?: Answer): Answer[] {
  // (written answers first: the ones from Wikidata's long tail are real but often too obscure to show off)
  const core = p.core ?? p.answers.length;
  const of = (id: string, written: boolean) => shuffled(p.answers.filter((a) => a.tier.id === id && a !== not && (a.rank < core) === written), seed);
  return [...of('diamond', true), ...of('emerald', true), ...of('gold', true), ...of('diamond', false).slice(0, 40)].slice(0, n);
}
