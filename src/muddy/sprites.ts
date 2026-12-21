// Muddy Sunday: the people, drawn as letters. Every frame is a head, a body and a pair of legs stacked up,
// coloured from the club's kit, outlined, then muddied. Facing right; flipped for the other way.
import type { Kit } from './data.ts';

// H helmet, h its shade, L its shine, T stripe, M face mask, S skin, s skin shade, E eye, J jersey, j its shade,
// W number and trim, P trousers, p their shade, C sock, K boot, B ball, b ball lace
const HEAD = [
  '....HHTTH.....',
  '..HHHLHTTHH...',
  '..HHLHHHTTH...',
  '.hHHHHHHSSSS..',
  '.hHHHHHMSESE..',
  '.hhHHHHMSSSM..',
  '..hhhHHMMMMM..',
];
const HEAD_DOWN = ['..............', ...HEAD.slice(0, 6)];
type Rows = string[];
const TORSO: Record<string, Rows> = {
  run0: ['..WJJJJJJJ....', '.JJJJJJJJJJ...', '.JjJWWJJJJSS..', 'SS.jWWJJj.SS..', 'S..jJJJJj.....'],
  run1: ['..WJJJJJJJ....', '.JJJJJJJJJJ...', '.JjJWWJJJJJS..', '.JSjWWJJjSS...', '..SSJJJJj.....'],
  ball: ['..WJJJJJJJ....', '.JJJJJJJJJJ...', '.JjJWWJJJJJ...', '.jJjWWJBBBSS..', '...jJJJBbB....'],
  stand: ['..WJJJJJJJ....', '.JJJJJJJJJJ...', '.JjJWWJJjJJ...', '.S.jWWJJj.S...', '.S.jJJJJj.S...'],
  ready: ['..............', '...WJJJJJJJ...', '..JJJJJJJJJJ..', '..JjJWWJJjJS..', '...jjJJJj..SS.'],
  throw: ['SWJJJJJJJJ....', 'SJJJJJJJJJJSS.', '...JWWJJJ..S..', '...jWWJJj.....', '...jJJJJj.....'],
  catch: ['..WJJJJJJJ.SS.', '.JJJJJJJJJJJS.', '..JJWWJJJ.....', '...jWWJJj.....', '...jJJJJj.....'],
  block: ['..WJJJJJJJ....', '.JJJJJJJJJJSS.', '...JWWJJJJJSS.', '...jWWJJj.....', '...jJJJJj.....'],
  cheer: ['SWJJJJJJJJ.S..', 'SJJJJJJJJJJS..', '...JWWJJJ.....', '...jWWJJj.....', '...jJJJJj.....'],
};
const LEGS: Record<string, Rows> = {
  r0: ['...PPPPPP.....', '..pPP.PPPP....', '.pPP...PPP....', '.CC.....CC....', 'KC.......CK...', 'KK.......KKK..'],
  r1: ['...PPPPPP.....', '...pPPPPP.....', '...pPPPP......', '..pP.CC.......', '.CC..CK.......', 'KK...KKK......'],
  r2: ['...PPPPPP.....', '..PPPPpPP.....', '.PPP..pPP.....', '.CC....pCC....', 'KC......CK....', 'KK......KKK...'],
  r3: ['...PPPPPP.....', '...PPPPP......', '....PPPPP.....', '....CC.pP.....', '....CK..CC....', '....KKK.KK....'],
  stand: ['...PPPPPP.....', '...PPPpPP.....', '...PP..PP.....', '...CC..CC.....', '...CC..CC.....', '...KKK.KKK....'],
  crouch: ['..PPPPPPP.....', '.PPPP.PPPP....', '.pPP...PPP....', '..CC....CC....', '..CC....CC....', '..KKK...KKK...'],
};
const F = (torso: string, legs: string, head: Rows = HEAD): Rows => [...head, ...TORSO[torso], ...LEGS[legs]];
const FRAMES: Record<string, Rows> = {
  run0: F('run0', 'r0'), run1: F('run1', 'r1'), run2: F('run0', 'r2'), run3: F('run1', 'r3'),
  ball0: F('ball', 'r0'), ball1: F('ball', 'r1'), ball2: F('ball', 'r2'), ball3: F('ball', 'r3'),
  stand: F('stand', 'stand'), ready: F('ready', 'crouch', HEAD_DOWN), throw: F('throw', 'r3'), catch: F('catch', 'r1'),
  block0: F('block', 'r3'), block1: F('block', 'r1'), cheer0: F('cheer', 'stand'), cheer1: F('cheer', 'r1'), hold: F('ball', 'stand'),
};
export const FW = 14, FH = 18, PADX = 3, PADY = 3;
const SKIN = [['#f0c39a', '#cf9a72'], ['#dba577', '#b47f54'], ['#b27a4e', '#8c5b37'], ['#8a5735', '#683f25'], ['#5d3a26', '#432819']];

const hex = (c: string) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function mix(a: string, b: string, t: number) { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })!]; }

function paint(rows: Rows, kit: Kit, tone: number, mud: number, seed: number): HTMLCanvasElement {
  const w = rows[0].length + PADX * 2, h = rows.length + PADY * 2, [c, g] = canvas(w, h);
  const ink = '#1a1420', dark = (v: string, t = 0.32) => mix(v, '#1d1433', t);
  const pal: Record<string, string> = {
    H: kit.helm, h: dark(kit.helm), L: mix(kit.helm, '#ffffff', 0.55), T: kit.stripe, M: mix(kit.stripe, '#d8dbe2', 0.75), S: SKIN[tone][0], s: SKIN[tone][1], E: ink,
    J: kit.jersey, j: dark(kit.jersey), W: kit.trim, P: kit.pants, p: dark(kit.pants, 0.25), C: kit.sock, K: '#2a2230', B: '#9a5326', b: '#f2e4cf',
  };
  const at = (x: number, y: number) => (rows[y]?.[x] ?? '.') !== '.';
  let s = seed * 9301 + 49297; const rr = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let y = -1; y <= rows.length; y++) for (let x = -1; x <= rows[0].length; x++) {
    if (at(x, y)) {
      let col = pal[rows[y][x]];
      // mud climbs from the boots
      if (mud > 0) { const low = (y - 5) / (rows.length - 5), chance = mud * (low < 0 ? 0.12 : 0.25 + low * 0.75); const v = rr(); if (v < chance && 'JjPpCWHhK'.includes(rows[y][x])) col = v < chance * 0.4 ? '#4a3223' : '#6b4a30'; }
      g.fillStyle = col; g.fillRect(x + PADX, y + PADY, 1, 1);
    } else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) { g.fillStyle = ink; g.fillRect(x + PADX, y + PADY, 1, 1); }
  }
  return c;
}
/** quarter turn: how a diving or fallen player lies */
const lay = (rows: Rows): Rows => { const h = rows.length, w = rows[0].length, out: Rows = []; for (let y = 0; y < w; y++) { let r = ''; for (let x = 0; x < h; x++) r += rows[h - 1 - x][y]; out.push(r); } return out; };
const trim = (rows: Rows) => rows.filter((r) => /[^.]/.test(r));
const DIVE = trim(lay(F('catch', 'r2'))), DOWN = trim(lay(F('stand', 'r3')));

const cache = new Map<string, HTMLCanvasElement>();
export type Frame = keyof typeof FRAMES | 'dive' | 'down';
export function sprite(kit: Kit, frame: string, tone: number, face: 1 | -1, mud: number): HTMLCanvasElement {
  const m = Math.min(4, Math.round(mud * 4)), key = `${kit.helm}${kit.jersey}${kit.pants}|${frame}|${tone}|${face}|${m}`;
  let c = cache.get(key);
  if (!c) {
    const rows = frame === 'dive' ? DIVE : frame === 'down' ? DOWN : FRAMES[frame], src = paint(rows, kit, tone, m * 0.2, frame.length + tone * 7 + m);
    if (face === 1) c = src; else { const [f, g] = canvas(src.width, src.height); g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); c = f; }
    cache.set(key, c);
  }
  return c;
}
/** a helmet for the scoreboard and the club list */
export function helmet(kit: Kit, scale = 4): HTMLCanvasElement {
  const rows = ['....HHHTT....', '..HHHHHHTTH..', '.HHLLHHHHTTH.', '.HLHHHHHHHTH.', 'hHHHHHHHHHHH.', 'hHHHHHH......', 'hhHHhHHMMMMMM', '.hhHHHHM...M.', '.hhhhHHMMMMM.', '..hhhh.......'];
  const src = paint(rows, kit, 0, 0, 1), [c, g] = canvas(src.width * scale, src.height * scale); g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0, c.width, c.height); return c;
}
