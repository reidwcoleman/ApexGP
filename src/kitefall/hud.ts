import './kitefall.css';
import { HALF, SIZE, clamp } from './shared.ts';
import { AREAS, N, areaAt, type Island } from './island.ts';
import type { Actor, Match } from './match.ts';
import { AMMO, ITEMS, TIERS, WEAPONS, statsOf } from './arms.ts';
import type { Mat } from './structure.ts';
import type { Ways } from './ways.ts';
import { REALM } from './realmkit.ts';
import { cap, key, type Do } from './keys.ts';

const el = <T extends HTMLElement = HTMLDivElement>(tag: string, cls = '', html = '', to?: HTMLElement): T => {
  const e = document.createElement(tag) as T;
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  to?.appendChild(e);
  return e;
};
/** (telling the page again what it already knows makes it work out its styles again: only ever say what's new) */
export const hide = (e: HTMLElement, on: boolean) => { if (e.hidden !== on) e.hidden = on; };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const ICON = {
  heart: '<svg class="ic" viewBox="0 0 24 24"><path fill="#fff" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>',
  flask: '<svg class="ic" viewBox="0 0 24 24"><path fill="#fff" d="M12 2 21 5v7c0 5-3.800 8.500-9 10.500C6.800 20.500 3 17 3 12V5z"/></svg>',
  wood: '<svg viewBox="0 0 32 24"><g stroke="#4b2a12" stroke-width="1.200"><path fill="#b9783f" d="M8 3h18a4 4 0 0 1 0 8H8z"/><ellipse cx="8" cy="7" rx="3.600" ry="4" fill="#f0cf98"/><path fill="#c98a4c" d="M7 12h18a4.500 4.500 0 0 1 0 9H7z"/><ellipse cx="7" cy="16.500" rx="4" ry="4.500" fill="#f7dcab"/><ellipse cx="7" cy="16.500" rx="1.700" ry="2" fill="none"/></g></svg>',
  stone: '<svg viewBox="0 0 32 24"><g stroke="#5c2212" stroke-width="1.200" stroke-linejoin="round"><path fill="#e58a5c" d="M3 9 19 3l11 4-16 7z"/><path fill="#c2603a" d="M3 9v7l11 5v-7z"/><path fill="#a84c2b" d="M14 14v7l16-7V7z"/></g><path fill="#7a3018" d="m10 8 4-1.500 3 1.100-4 1.600zM17 5.400l3.500-1.300 3 1.100-3.500 1.400z"/></svg>',
  metal: '<svg viewBox="0 0 32 24"><g stroke="#2e3a48" stroke-width="1.200" stroke-linejoin="round"><path fill="#dfe8f2" d="M4 7 23 2l6 2.500L10 10z"/><path fill="#8fa1b5" d="M4 7v3l4 1.600V16l-4-1.500V18l6 3v-3.500l-2-.8v-4.600l2 .8V10z"/><path fill="#b4c3d4" d="M10 10v3l19-5.500v-3zM10 17.500V21l19-6v-3.300z"/></g></svg>',
  people: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12a4.500 4.500 0 100-9 4.500 4.500 0 000 9zm0 2c-5 0-8.500 2.600-8.500 5.500V21h17v-1.500C20.500 16.600 17 14 12 14z"/></svg>',
  gold: '<svg viewBox="0 0 24 24"><path fill="#c98a1e" d="M5 8h14l3 10H2z"/><path fill="#ffc63a" d="M6.200 8h11.600l1.700 6H4.500z"/><path fill="#fff0b0" d="M8 9.400h4l-.5 2H7.300z"/></svg>',
  axe: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.500a8 8 0 0 0-8 8c0 2.900 1.500 5 3.500 6.300V20a1.500 1.500 0 0 0 1.500 1.500h6a1.500 1.500 0 0 0 1.500-1.500v-3.200c2-1.300 3.500-3.400 3.500-6.300a8 8 0 0 0-8-8zM8.800 13.400a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm6.400 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.400"/><path d="M12 8.500V13l3 2M9.500 2.500h5" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>',
};
const B3 = (top: string, left: string, right = '') => `<svg viewBox="0 0 32 26"><g stroke="#cfeaff" stroke-width="1.300" stroke-linejoin="round"><path fill="#5fb8ff" d="${top}"/><path fill="#1e78e0" d="${left}"/>${right ? `<path fill="#3a97f5" d="${right}"/>` : ''}</g></svg>`;
const SHAPE = {
  wall: B3('M6 6 22 2l4 2L10 8z', 'M6 6v15l4 2.500V8z', 'M10 8v15.500l16-4.500V4z'),
  floor: B3('M2 12 17 5l13 6-15 8z', 'M2 12v3l13 7v-3z', 'M15 19v3l15-8v-3z'),
  ramp: B3('M4 17 20 3l8 3-14 15z', 'M4 17v3l10 4v-3z', 'M14 21v3l14-4V6z'),
  cone: B3('M16 3 3 17l10 5z', 'M16 3 13 22l16-6z'),
};

export class Hud {
  /** (where the copy that rehearses is put, instead of the real one's place) */
  private static stage: HTMLElement | null = null;
  root = Hud.stage ?? document.getElementById('ui')!;
  play = el('div', 'kf-hud off', '', this.root);
  private h = { hp: -1, sh: -1, where: '', php: '' };
  private e: Record<string, HTMLElement> = {};
  private slots: HTMLElement[] = [];
  private map!: HTMLCanvasElement;
  private chart: CanvasRenderingContext2D;
  private big: CanvasRenderingContext2D;
  private comp: CanvasRenderingContext2D;
  private nums: { e: HTMLElement; x: number; y: number; z: number; t: number; id: number; v: number; dx: number }[] = [];
  private dirs: { e: HTMLElement; by: number; x: number; z: number; t: number; life: number; k: string }[] = [];
  icons = new Map<string, HTMLCanvasElement>();
  private last: Record<string, string> = {};

  constructor() {
    const p = this.play, e = this.e;
    const v = el('div', 'vit', `<div class="stam"><i></i></div><div class="row s">${ICON.flask}<div class="bar"><u></u><i></i></div><b>0</b></div><div class="row h">${ICON.heart}<div class="bar"><u></u><i></i></div><b>100</b></div>`, p);
    [e.shB, e.hpB] = [...v.querySelectorAll<HTMLElement>('b')];
    [e.shI, e.hpI] = [...v.querySelectorAll<HTMLElement>('.bar i')];
    [e.shU, e.hpU] = [...v.querySelectorAll<HTMLElement>('.bar u')];
    e.stam = v.querySelector('.stam')!;
    const bag = el('div', 'bag', '', p), m = el('div', 'mats', '', bag);
    el('span', 'key', key('bag'), m).dataset.d = 'bag';
    for (const k of ['wood', 'stone', 'metal']) e[k] = el('div', '', `${ICON[k as 'wood']}<span>0</span>`, m);
    e.gold = el('div', 'gold', `${ICON.gold}<span>0</span>`, m);
    // what there is to build with, always in sight; lit when it's in hand
    e.bmode = el('div', 'bmode', `<span class="key q" data-d="build">${key('build')}</span>` + (['wall', 'floor', 'ramp', 'cone'] as const).map((k) => `<div data-k="${k}"><span class="key" data-d="${k}">${key(k)}</span>${SHAPE[k]}</div>`).join(''), bag);
    const low = el('div', 'low', '', bag), held = el('div', 'heldb', '', low);
    e.ammo = el('div', 'ammo', '', held);
    e.wname = el('div', 'wname', '', held);
    const s = el('div', 'slots', '', low);
    for (let i = 0; i < 6; i++) this.slots.push(el('div', 'slot' + (i ? '' : ' axe'), `<div class="t"><canvas width="128" height="128"></canvas><span class="n"></span></div><span class="key k">${i ? key(('s' + i) as Do) : key('axe')}</span>`, s));
    const c = el('div', 'chart', `<canvas width="310" height="310"></canvas><span class="key" data-d="map">${key('map')}</span>`, p);
    this.chart = c.querySelector('canvas')!.getContext('2d')!;
    el('div', 'info', `<span class="zone">${ICON.clock}<b></b></span><span>${ICON.people}<b class="l"></b></span><span>${ICON.axe}<b class="k">0</b></span>`, c);
    e.zone = c.querySelector('.zone')!;
    e.left = c.querySelector('.l')!;
    e.where = el('div', 'where sh', '', c);
    e.kills = c.querySelector('.k')!;
    const cm = el('div', 'comp', '<canvas width="680" height="52"></canvas>', p);
    this.comp = cm.querySelector('canvas')!.getContext('2d')!;
    e.feed = el('div', 'feed sh', '', p);
    e.cross = el('div', 'cross', '<i class="d"></i><i class="h"></i><i class="h"></i><i class="v"></i><i class="v"></i>', p);
    e.php = el('div', 'php sh', '<i></i><b></b>', p);
    e.php.hidden = true;
    e.mark = el('div', 'mark', '<svg viewBox="0 0 40 40"><path d="M6 6l9 9M34 6l-9 9M6 34l9-9M34 34l-9-9" fill="none"/></svg>', p);
    e.nums = el('div', 'nums', '', p);
    e.dirs = el('div', 'dirs', '', p);
    e.hint = el('div', 'hint sh', '', p);
    e.prog = el('div', 'prog sh', '<span></span><div><i></i></div>', p);
    e.say = el('div', 'say sh', '<div class="a"></div><div class="b"></div>', p);
    e.elim = el('div', 'elim sh', '', p);
    e.emotes = el('div', 'emotes sh', '<i></i>' + [0, 1, 2, 3, 4, 5, 6, 7].map((n) => `<div style="--a:${n * 45}deg"><img alt=""><span></span></div>`).join('') + '<p></p>', p);
    e.spec = el('div', 'spec sh', '', p);
    const lc = el('div', 'leftcol', '', p);
    e.crew = el('div', 'mates sh', '', lc);
    e.guide = el('div', 'guide sh', '', lc);
    e.errand = el('div', 'errand sh', '', p);
    e.prize = el('div', 'prize', '', p);
    e.tip = el('div', 'tip sh', '', p);
    e.tags = el('div', 'tags sh', '', this.root);
    e.scope = el('div', 'scope', '<div class="dark"></div><i></i><svg viewBox="-50 -50 100 100"></svg><div class="read"><b></b><span></span></div>', this.root);
    e.stop = el('div', 'stop', '<svg viewBox="0 0 20 20"><path d="M4 4l12 12M16 4L4 16"/></svg>', p);
    this.root.insertBefore(e.scope, this.play);
    e.big = el('div', 'bigmap', '<div class="mapside"></div><canvas width="1400" height="1400"></canvas>', this.root);
    this.big = e.big.querySelector('canvas')!.getContext('2d')!;
    e.mapside = e.big.querySelector('.mapside')!;
    this.grab = el('div', 'grab sh', '<div><b>Click to play</b><span>Your mouse locks to the game. <span class="key">Esc</span> lets it go</span></div>', this.root);
    e.inv = el('div', 'panel inv', '', this.root);
    for (const k of ['hint', 'prog', 'emotes', 'spec', 'scope', 'stop', 'big', 'guide', 'inv']) e[k].hidden = true;
    this.grab.hidden = true;
  }
  /**
   * Everything the match can put on the screen, painted once behind the loading screen by a copy that's then thrown away. The first time the browser
   * meets a kind of shadow, glow or glass it stops to work out how it's drawn: half a second, if that's the moment your feet touch the ground
   */
  static async rehearse() {
    const stage = document.createElement('div');
    stage.id = 'ui'; // (dressed by the same rules; it comes after the real one, which is still the one that's found)
    document.body.appendChild(stage);
    Hud.stage = stage;
    const h = new Hud(), s = stage.style, e = h.e, wait = (n: number) => new Promise<void>((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); setTimeout(r, 1500); });
    Hud.stage = null;
    try {
      Object.assign(s, { opacity: '0.02', zIndex: '60', pointerEvents: 'none' });
      h.show(true);
      const p = (): [number, number, number] => [200, 200, 0.5];
      h.guide('fight');
      h.say('Candy Carnival', 'New place');
      h.hint('E', 'Open');
      h.prog('Opening', 0.5);
      h.buildBar(true, 'wall');
      h.cross(20, true, true, false);
      h.left({ hp: 50, max: 100, mat: 'wood' });
      h.hit(true);
      h.number(1, 0, 0, 0, 30, true, false), h.number(2, 0, 0, 0, 30, false, true);
      h.struck(1, 5, 5, 'hp', 30), h.struck(2, -5, 5, 'sh', 30), h.struck(3, 5, -5, 'near', 0);
      h.feed('a', 'b', 'eliminated', true);
      h.took('a', 1), h.tip('a'), h.errand('a', 1), h.spectating('a');
      h.tags([{ id: 'm1', html: 'a<small>9 m</small>', x: 300, y: 300, cls: 'mate', o: 1 }, { id: 'p1', html: '<i></i>a', x: 400, y: 300, cls: 'ping go', o: 1 }]);
      for (const k of ['stop', 'grab'] as const) (k === 'grab' ? h.grab : e[k]).hidden = false;
      h.frame(0.016, p, 0);
      await wait(14);
      // and over the glass, the map, the wheel and the bag, which cover the rest
      h.scope(1, { id: 'longsight', zoom: 4, speed: 300, fov: 16, far: 100, foe: false, x: 0, y: 0 });
      e.emotes.hidden = e.big.hidden = e.inv.hidden = false;
      e.inv.innerHTML = '<div class="in"><h2>a</h2><div class="stock"><div class="big"><button class="it full r3 on"><b>1</b></button><button class="it r1"></button></div></div></div><div class="acts"><button class="b1">a</button></div>';
      for (let t = 0; t < 5; t++) h.slots[t + 1].className = 'slot full r' + t + (t ? '' : ' on');
      await wait(14);
    } catch (x) { console.warn('rehearsal', x); }
    stage.remove();
  }
  /** what to click when the browser has let the mouse go */
  grab!: HTMLElement;
  /** keys have changed: write the new ones on everything that shows one */
  rekey() {
    this.slots.forEach((e, i) => (e.querySelector('.k')!.textContent = i ? key(('s' + i) as Do) : key('axe')));
    this.play.querySelectorAll<HTMLElement>('.key[data-d]').forEach((q) => (q.textContent = key(q.dataset.d as Do)));
    this.guideK = '';
  }
  private guideK = '';
  /** the keys that matter just now, down the left-hand side */
  guide(k: '' | 'fight' | 'build' | 'edit' | 'air') {
    if (k === this.guideK) return;
    this.guideK = k;
    hide(this.e.guide, !k);
    const M = (s: string) => `<span class="key">${s}</span>`, move = `${cap('fore')}${cap('left')}${cap('back')}${cap('right')}`;
    const L: Record<string, [string, string][]> = {
      // (the other keys are written beside the things they open)
      fight: [['Move', move], ['Jump', cap('jump')], ['Sprint', cap('sprint')], ['Crouch, slide', cap('crouch')], ['Reload', cap('reload')], ['Emote', cap('emote')]],
      build: [['Place', M('Left click')], ['Material', M('Right click')], ['Rotate', cap('turn')], ['Edit', cap('edit')], ['Repair', cap('mend')]],
      edit: [['Pick tiles', M('Left click')], ['Reset', M('Right click')], ['Confirm', cap('edit')]],
      air: [['Steer', move], ['Jump, open glider', cap('jump')]],
    };
    if (k) this.e.guide.innerHTML = L[k].map(([n, c]) => `<div><span>${n}</span><span>${c}</span></div>`).join('');
  }
  private inv: { a: () => Actor | null; swap: (x: number, y: number) => void; drop: (n: number) => void; done: () => void } | null = null;
  private held = -1;
  bagShow(f: Hud['inv']) {
    this.inv = f;
    this.held = -1;
    this.last.inv = '';
    hide(this.e.inv, !f);
    if (f) this.bagDraw();
  }
  /** the five slots up close: press one then another to swap them, or drop it at your feet */
  bagDraw() {
    const f = this.inv, a = f?.a();
    if (!f || !a) return;
    const now = JSON.stringify([a.slots, a.ammo, a.mats, a.gold, a.cur, this.held]);
    if (this.last.inv === now) return;
    this.last.inv = now;
    const at = (document.activeElement as HTMLElement | null)?.dataset?.f, b = (this.e.inv.innerHTML = '', el('div', 'in', '<h2>Inventory</h2>', this.e.inv)), card = el('div', 'card1', '', b), right = el('div', 'stock', '', b);
    const have = (t: string, l: [string, string, number][]) => (el('h3', '', t, right), el('div', 'have', l.map(([n, i, v]) => `<div class="${v ? '' : 'no'}">${i}<b>${v}</b><span>${n}</span></div>`).join(''), right)), dot = (k: string) => `<i class="am ${k}"></i>`;
    have('Materials', [['Wood', ICON.wood, a.mats.wood], ['Stone', ICON.stone, a.mats.stone], ['Metal', ICON.metal, a.mats.metal], ['Gold', ICON.gold, a.gold]]);
    have('Ammo', (Object.keys(AMMO) as (keyof typeof AMMO)[]).map((k) => [AMMO[k].name, dot(k), a.ammo[k]]));
    el('h3', '', 'Equipped', right);
    const row = el('div', 'big', '', right);
    a.slots.forEach((s, n) => {
      const W = s && WEAPONS[s.id], t = el<HTMLButtonElement>('button', `it${s ? ' full r' + s.tier : ''}${this.held === n ? ' on' : ''}${a.cur === n + 1 ? ' cur' : ''}`, `<span class="key">${key(('s' + (n + 1)) as Do)}</span>`, row);
      t.type = 'button';
      t.dataset.f = 's' + n;
      t.setAttribute('aria-label', s ? `Slot ${n + 1}: ${W ? W.name : ITEMS[s.id].name}. Press to move it` : `Slot ${n + 1}, empty`);
      const im = s && this.icons.get(s.id + s.tier);
      if (im) { const v = el<HTMLCanvasElement>('canvas', '', '', t); v.width = v.height = 128; v.getContext('2d')!.drawImage(im, 0, 0, 128, 128); }
      if (s) el('b', '', String(W ? s.mag : s.n), t);
      t.onclick = () => {
        if (this.held < 0) this.held = s ? n : -1;
        else { const h = this.held; this.held = -1; if (h !== n) f.swap(h, n); }
        this.bagDraw();
      };
    });
    el('p', 'say2', this.held < 0 ? 'Click an item to look at it or move it' : 'Click another slot to swap them', right);
    // the one picked out, or else the one in hand, up close
    const n = this.held >= 0 ? this.held : a.cur - 1, s = a.slots[n];
    if (s) {
      const W = WEAPONS[s.id], it = ITEMS[s.id], q = W && statsOf(s.id, s.tier), im = this.icons.get(s.id + s.tier), pic = el('div', 'pic r' + s.tier, '', card);
      if (im) { const v = el<HTMLCanvasElement>('canvas', '', '', pic); v.width = v.height = 128; v.getContext('2d')!.drawImage(im, 0, 0, 128, 128); }
      el('p', '', `<span class="rar r${s.tier}">${TIERS[s.tier].name}</span>`, card);
      el('h4', '', W ? W.name : it.name, card);
      const rows: [string, string][] = q ? [['Damage', String(q.dmg)], ['Shots a second', q.rate.toFixed(1)], ['Reload', q.reload.toFixed(1) + ' s'], ['Magazine', String(q.mag)], ['Ammo', String(a.ammo[W.ammo])]] : [['Carried', String(s.n)], ...(it.hp ? [['Health', '+' + it.hp] as [string, string]] : []), ...(it.sh ? [['Shield', '+' + it.sh] as [string, string]] : []), ...(it.use ? [['Takes', it.use + ' s'] as [string, string]] : [])];
      el('div', 'rows', rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join(''), card);
      const d = el<HTMLButtonElement>('button', 'b3', 'Drop', card);
      d.type = 'button';
      d.dataset.f = 'd' + n;
      d.onclick = () => ((this.held = -1), f.drop(n), this.bagDraw());
    } else el('p', 'say2', 'Nothing in hand. Pick an item to see what it does.', card);
    const ac = el('div', 'acts', '', this.e.inv), d = el<HTMLButtonElement>('button', 'b1', 'Close', ac);
    d.type = 'button';
    d.onclick = () => f.done();
    if (at) (this.e.inv.querySelector(`[data-f="${at}"]`) as HTMLElement | null)?.focus();
  }
  /** pictures asked for that aren't drawn yet */
  readonly want = new Set<string>();
  /** a picture that was still being drawn has come: whatever slot was waiting for it asks again */
  fresh() { for (const k in this.last) if (/^s\d/.test(k)) delete this.last[k]; }
  private set(k: string, v: string) {
    if (this.last[k] === v) return;
    this.last[k] = v;
    this.e[k].innerHTML = v;
  }

  /** the island drawn as a chart, once */
  drawMap(isl: Island, lean = false) {
    // (a slower machine draws it at half the fineness: a quarter of the work, and it's shown smaller than that anyway)
    const c = (this.map = document.createElement('canvas')), S = SIZE, by = lean ? 2 : 1, W = S / by;
    c.width = c.height = W;
    const g = c.getContext('2d')!, im = g.createImageData(W, W), d = im.data, Hh = isl.h, T = isl.tone, P = isl.splat;
    const hash = (x: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const q = [0, 0, 0], to = (r: number, gr: number, b: number, t: number) => { q[0] += (r - q[0]) * t; q[1] += (gr - q[1]) * t; q[2] += (b - q[2]) * t; };
    for (let z = 0; z < S; z += by)
      for (let x = 0; x < S; x += by) {
        const i = z * S + x, n = z * N + x, h = Hh[n], x0 = Math.max(x - 2, 0), x1 = Math.min(x + 2, S), z0 = Math.max(z - 2, 0), z1 = Math.min(z + 2, S);
        const gx = (Hh[z * N + x1] - Hh[z * N + x0]) / (x1 - x0), gz = (Hh[z1 * N + x] - Hh[z0 * N + x]) / (z1 - z0);
        let s = 1;
        if (h < 0) {
          // the sea: pale where it shoals, dark where it's deep, white where it breaks, and faint lines every fathom or so
          const dp = clamp(-h / 8.5);
          q[0] = 150; q[1] = 222; q[2] = 212;
          to(74, 172, 190, clamp(dp * 2.2));
          to(38, 110, 150, clamp(dp * 1.6 - 0.55));
          if (h > -0.55) to(252, 248, 236, 1 + h / 0.55);
          else if (h > -7 && -h % 2.1 < 0.13) to(190, 232, 228, 0.22);
        } else {
          // the land in fields, not in grains: each point takes the colour of the ground about it
          let r = 0, gr = 0, b = 0;
          for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) { const k = (clamp(z + a * 3, 0, S - 1) * S + clamp(x + e * 3, 0, S - 1)) * 4; r += T[k]; gr += T[k + 1]; b += T[k + 2]; }
          const av = (r + gr + b) / 27;
          q[0] = av + (r / 9 - av) * 1.18; q[1] = av + (gr / 9 - av) * 1.18; q[2] = av + (b / 9 - av) * 1.18;
          const wood = P[i * 4 + 2] / 255, sand = P[i * 4 + 1] / 255, path = P[i * 4] / 255, town = P[i * 4 + 3] / 255;
          if (wood > 0.02) {
            to(58, 118, 66, clamp((wood - 0.25) * 2.4) * 0.6);
          }
          to(240, 222, 172, sand);
          to(202, 192, 176, town);
          if (Math.hypot(gx, gz) > 0.7) av < 95 ? to(44, 36, 42, 0.8) : to(238, 231, 212, 0.9);
          // higher ground is paler, as it is on any chart
          to(246, 240, 224, clamp((h - 20) / 70) * 0.38);
          s = clamp(1 - (gx * 0.8 + gz * 0.6) * 0.6, 0.76, 1.18);
          // roads: pale, with a darker edge
          if (path > 0.52) (q[0] = 226), (q[1] = 228), (q[2] = 232), (s = 0.8 + s * 0.2);
          else if (path > 0.42) to(70, 84, 92, 0.55);
          // and the shore inked in
          if (h < 1.2 && (Hh[z * N + x1] < 0 || Hh[z * N + x0] < 0 || Hh[z1 * N + x] < 0 || Hh[z0 * N + x] < 0)) (q[0] = 52), (q[1] = 70), (q[2] = 72), (s = 1);
        }
        const o = ((z / by) * W + x / by) * 4;
        for (let k = 0; k < 3; k++) d[o + k] = q[k] * s;
        d[o + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    g.scale(1 / by, 1 / by);
    // running water
    g.lineCap = g.lineJoin = 'round';
    for (const s of isl.streams) {
      if (s.sea) continue;
      for (const [c, k] of [['#3d8f98', 2.2], ['#7fd0cf', 1.2]] as const) { g.strokeStyle = c; g.lineWidth = Math.max(2, s.pts[s.pts.length >> 1].w * k); g.beginPath(); s.pts.forEach((p, n) => (n ? g.lineTo(p.x + HALF, p.z + HALF) : g.moveTo(p.x + HALF, p.z + HALF))); g.stroke(); }
    }
    // fire, and where it runs
    g.strokeStyle = '#ff8a2a';
    g.lineWidth = 5;
    for (const L of isl.flows) { g.beginPath(); L.forEach((p, n) => (n ? g.lineTo(p.x + HALF, p.z + HALF) : g.moveTo(p.x + HALF, p.z + HALF))); g.stroke(); }
    for (const q of isl.lava) { const c = g.createRadialGradient(q.x + HALF, q.z + HALF, 4, q.x + HALF, q.z + HALF, q.r + 2); c.addColorStop(0, '#ffe08a'); c.addColorStop(0.55, '#ff8a2a'); c.addColorStop(1, '#c23a1c'); g.fillStyle = c; g.beginPath(); g.arc(q.x + HALF, q.z + HALF, q.r + 2, 0, 7); g.fill(); }
    // the streets of a place laid out on a grid
    for (const [t, c] of [['walk', '#cfd5dd'], ['paving', '#c3c9d1'], ['runway', '#566070'], ['street', '#e2e4e8'], ['crossing', '#e2e4e8']] as const) { g.fillStyle = c; const h = t === 'walk' ? 2 : 4; for (const p of isl.props) if (p.t === t) g.fillRect(p.x + HALF - h, p.z + HALF - h, h * 2, h * 2); }
    // the great things, each with a shadow as long as it is tall
    const big = isl.props.filter((p) => REALM[p.t] && REALM[p.t].r[0] > 3 && !/coaster|spin|arch/.test(p.t)).map((p) => ({ p, R: Math.min(REALM[p.t].r[0], p.t === 'elder' ? 26 : 40) * p.s, h: REALM[p.t].r[2] * p.s })).sort((a, b) => a.p.y + a.h - b.p.y - b.h);
    const HUE: Record<string, string> = { clocktw: '#3fae98', drum: '#c98a3a', gear: '#d9a23a', sky: '#6fb6e6', isle: '#7ed25a', icepal: '#8fd0f6', igloo: '#ffffff', icearch: '#8fd0f6', donjon: '#3f74dc', elder: '#2f9a4c', pod: '#d9683a', pyra: '#e3b45a', ahut: '#f2dcae', obelisk: '#ffcf4a', pagoda: '#2f8f80', blossom: '#ff9fcb', basalt: '#3a343e', forge: '#ff7a2a', ctower: '#f7f8fa', hangar: '#dfe6ee', plane: '#e2433a', cargo: '#5a8fd0', stage: '#2f6bff', crane: '#ff8a2b', bigwheel: '#ff8fc0', sundae: '#ffd0e4', lolly: '#ff6aa8', cupcake: '#ffa8cf', colossus: '#c9c2b2', bighand: '#c9c2b2', reactor: '#5fe8ff', cooltower: '#d8574a', hexlab: '#e8eef2', prism: '#c65ae6', geode: '#a99a86', flip: '#e59ab0', tilt: '#e8c46a', silo: '#d8574a', towermill: '#f4efe4' };
    for (const pass of [0, 1]) for (const { p, R, h } of big) {
      const x = p.x + HALF, z = p.z + HALF, hue = /^shroom/.test(p.t) ? '#' + p.tint.toString(16).padStart(6, '0') : HUE[Object.keys(HUE).find((k) => p.t.startsWith(k)) ?? ''] ?? '#d8cfbd', sq = /^(sky[134]|pyra|pagoda|donjon|flip|tilt)/.test(p.t), box = /^cargo/.test(p.t) ? [1.9, 3.95] : /^hangar/.test(p.t) ? [11, 9] : /^crane/.test(p.t) ? [3, 3] : null, shape = (r: number, dx: number, dz: number) => { g.beginPath(); box ? g.rect(x + dx - box[0] + R - r, z + dz - box[1] + R - r, Math.max(1, (box[0] - R + r) * 2), Math.max(1, (box[1] - R + r) * 2)) : sq ? g.rect(x + dx - r * 0.72, z + dz - r * 0.72, r * 1.44, r * 1.44) : g.arc(x + dx, z + dz, r, 0, 7); g.fill(); };
      if (!pass) { g.fillStyle = 'rgba(18,34,40,.16)'; for (let n = 1; n <= 3; n++) shape(R, Math.min(26, h * 0.3) * (n / 3), Math.min(20, h * 0.22) * (n / 3)); continue; }
      g.fillStyle = 'rgba(18,34,40,.75)'; shape(R + 1.4, 0, 0); g.fillStyle = /^cargo/.test(p.t) ? '#' + p.tint.toString(16).padStart(6, '0') : hue; shape(R, 0, 0); g.fillStyle = 'rgba(255,255,255,.3)'; if (R > 4 && !box) shape(R * 0.55, -R * 0.12, -R * 0.14);
    }
    // every roof, with the shadow it throws
    g.fillStyle = 'rgba(18, 34, 40, .38)';
    for (const p of isl.pieces) if (p.kind === 'ramp' || p.kind === 'cone' || (p.kind === 'floor' && p.j > 1)) if (p.v !== 'stair') g.fillRect(p.i * 4 + 1.6, p.k * 4 + 1.8, 4, 4);
    for (const p of isl.pieces) if (p.kind === 'ramp' || p.kind === 'cone' || (p.kind === 'floor' && p.j > 1)) {
      g.fillStyle = '#' + p.tint.toString(16).padStart(6, '0');
      g.globalAlpha = p.v === 'stair' ? 0 : 0.9;
      g.fillRect(p.i * 4, p.k * 4, 4, 4);
    }
    g.globalAlpha = 1;
  }
  private plot(g: CanvasRenderingContext2D, W: number, cx: number, cz: number, span: number, m: Match, me: { x: number; z: number; yaw: number }, names: boolean, friends: Actor[], ways?: Ways) {
    const k = W / span, X = (x: number) => (x - cx) * k + W / 2, Z = (z: number) => (z - cz) * k + W / 2;
    g.fillStyle = '#266e96';
    g.fillRect(0, 0, W, W);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.map, X(-HALF), Z(-HALF), SIZE * k, SIZE * k);
    if (ways) {
      g.strokeStyle = 'rgba(255,243,220,.5)';
      g.lineWidth = W / (names ? 420 : 170);
      for (const q of ways.ropes) g.beginPath(), g.moveTo(X(q.ax), Z(q.az)), g.lineTo(X(q.bx), Z(q.bz)), g.stroke();
      for (const s of m.skiffs) (g.fillStyle = '#ffb347'), (g.strokeStyle = '#0a1236'), (g.lineWidth = W / 300), g.save(), g.translate(X(s.b.x), Z(s.b.z)), g.rotate(Math.PI - s.yaw), g.beginPath(), g.ellipse(0, 0, W / (names ? 190 : 80), W / (names ? 95 : 40), 0, 0, 7), g.stroke(), g.fill(), g.restore();
    }
    const z = m.zone;
    if (z.phase >= 0) {
      g.save();
      g.beginPath();
      g.rect(0, 0, W, W);
      g.moveTo(X(z.x) + z.r * k, Z(z.z));
      g.arc(X(z.x), Z(z.z), z.r * k, 0, Math.PI * 2, true);
      g.closePath();
      g.fillStyle = 'rgba(108,40,210,.45)';
      g.fill('evenodd');
      g.restore();
      g.lineWidth = W / 110;
      g.strokeStyle = '#fff';
      g.beginPath();
      g.arc(X(z.nx), Z(z.nz), z.nr * k, 0, 7);
      g.stroke();
    }
    if (m.ferry.t < m.ferry.dur) {
      g.strokeStyle = '#ffee1f';
      g.setLineDash([W / 40, W / 60]);
      g.lineWidth = W / 120;
      g.beginPath();
      g.moveTo(X(m.ferry.x0), Z(m.ferry.z0));
      g.lineTo(X(m.ferry.x1), Z(m.ferry.z1));
      g.stroke();
      g.setLineDash([]);
      const f = m.ferryAt();
      g.fillStyle = '#ffee1f';
      g.beginPath();
      g.arc(X(f.x), Z(f.z), W / 55, 0, 7);
      g.fill();
    }
    for (const c of m.chests) if (c.big && !c.open) {
      g.fillStyle = '#f5ab38';
      g.strokeStyle = '#0a1236';
      g.lineWidth = 2;
      g.beginPath();
      g.rect(X(c.x) - W / 70, Z(c.z) - W / 70, W / 35, W / 35);
      g.fill();
      g.stroke();
    }
    if (names) {
      // the squares a crew calls places by
      g.textAlign = 'center';
      g.strokeStyle = 'rgba(255,255,255,.14)';
      g.lineWidth = Math.max(1, W / 1100);
      g.font = `700 ${W / 66}px 'Archivo Variable', 'Arial Black', sans-serif`;
      g.fillStyle = 'rgba(255,255,255,.7)';
      for (let n = 0; n <= 8; n++) {
        const u = X(-HALF + (n * SIZE) / 8), v = Z(-HALF + (n * SIZE) / 8);
        g.beginPath(), g.moveTo(u, 0), g.lineTo(u, W), g.moveTo(0, v), g.lineTo(W, v), g.stroke();
        if (n < 8) g.fillText('ABCDEFGH'[n], X(-HALF + ((n + 0.5) * SIZE) / 8), W / 38), g.fillText(String(n + 1), W / 62, Z(-HALF + ((n + 0.5) * SIZE) / 8) + W / 170);
      }
      // one plate for each district (places that lie close together share a name), the towns a size up
      g.lineJoin = 'round';
      (g as unknown as { fontStretch: string }).fontStretch = 'expanded';
      for (const p of AREAS) {
        const big = p.big, f = W / (big ? 50 : 60), x = X(p.x), y = Z(p.z) - (p.of.length > 1 ? -f * 0.3 : W / 64), t = p.name.toUpperCase();
        g.font = `italic 900 ${f}px 'Archivo Variable', 'Arial Black', sans-serif`;
        g.lineWidth = f * 0.32;
        g.strokeStyle = 'rgba(6,12,38,.92)';
        g.strokeText(t, x, y);
        g.fillStyle = '#fff';
        g.fillText(t, x, y);
      }
    }
    if (names) for (const h of m.holds) {
      // whose strongbox it is, while they still have it
      if (!m.byId.get(h.cap)?.alive) continue;
      const s = W / 70, x = X(h.x), y = Z(h.z) + W / 46;
      g.beginPath();
      g.moveTo(x - s, y + s * 0.7), g.lineTo(x - s, y - s * 0.6), g.lineTo(x - s * 0.45, y), g.lineTo(x, y - s * 0.9), g.lineTo(x + s * 0.45, y), g.lineTo(x + s, y - s * 0.6), g.lineTo(x + s, y + s * 0.7);
      g.closePath();
      g.fillStyle = '#f2b63a';
      g.lineWidth = W / 260;
      g.strokeStyle = 'rgba(6,12,38,.9)';
      g.stroke();
      g.fill();
    }
    const arrow = (x: number, zz: number, yaw: number, c: string) => {
      g.save();
      g.translate(X(x), Z(zz));
      g.rotate(Math.PI - yaw);
      const s = W / (names ? 60 : 26);
      g.beginPath();
      g.moveTo(0, -s);
      g.lineTo(s * 0.72, s * 0.8);
      g.lineTo(0, s * 0.36);
      g.lineTo(-s * 0.72, s * 0.8);
      g.closePath();
      g.fillStyle = c;
      g.strokeStyle = '#0a1236';
      g.lineWidth = s * 0.22;
      g.stroke();
      g.fill();
      g.restore();
    };
    for (const q of m.pings) if (q.k !== 'foe' || m.t - q.t < 6) {
      if (!friends.some((f) => f.id === q.by) && q.by !== m.viewer?.id) continue;
      g.fillStyle = q.k === 'foe' ? '#ff5a44' : q.k === 'loot' ? '#f5ab38' : '#35c8ff';
      g.strokeStyle = '#0a1236';
      g.lineWidth = W / 260;
      const s2 = W / (names ? 80 : 34), px = Math.min(W - s2, Math.max(s2, X(q.x))), pz = Math.min(W - s2, Math.max(s2, Z(q.z)));
      g.beginPath();
      g.moveTo(px, pz);
      g.lineTo(px - s2 * 0.6, pz - s2 * 1.3);
      g.arc(px, pz - s2 * 1.5, s2 * 0.64, Math.PI * 0.9, Math.PI * 0.1);
      g.closePath();
      g.stroke();
      g.fill();
    }
    if (ways && friends.length) for (const b of ways.bells) (g.fillStyle = '#f5ab38'), g.beginPath(), g.arc(X(b.x), Z(b.z), W / (names ? 260 : 100), 0, 7), g.fill();
    for (const a of friends) if (a.alive) arrow(a.b.x, a.b.z, a.yaw, a.down ? '#ff5a44' : '#35c8ff');
    arrow(me.x, me.z, me.yaw, '#fff');
  }
  private dial: HTMLCanvasElement | null = null;
  charts(m: Match, me: { x: number; z: number; yaw: number }, wide: boolean, big: boolean, friends: Actor[], ways?: Ways) {
    hide(this.e.big, !big);
    if (big) this.beside(m);
    if (big) this.plot(this.big, 1400, 0, 0, HALF * 1.972, m, me, true, friends, ways);
    else this.plot(this.chart, 310, me.x, me.z, wide ? 520 : 210, m, me, false, friends, ways);
    const g = this.comp, W = 680, deg = ((((Math.PI - me.yaw) * 180) / Math.PI) % 360 + 360) % 360;
    g.clearRect(0, 0, W, 52);
    // (lettered once, all the way round and a bit over, then slid along)
    if (!this.dial && document.fonts.check("900 30px 'Archivo Variable'")) {
      const c = (this.dial = document.createElement('canvas')), q = c.getContext('2d')!;
      (c.width = Math.ceil(490 * 5.6)), (c.height = 52);
      q.textAlign = 'center';
      q.lineWidth = 5;
      q.strokeStyle = 'rgba(6,12,38,.8)';
      for (let a = -60; a <= 420; a += 15) {
        const r = (a + 360) % 360, n = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[r];
        (q as unknown as { fontStretch: string }).fontStretch = 'expanded';
        q.font = n ? "900 28px 'Archivo Variable'" : "700 15px 'Archivo Variable'";
        q.fillStyle = n ? '#fff' : '#fff';
        q.strokeText(n ?? String(r), (a + 65) * 5.6, 32);
        q.fillText(n ?? String(r), (a + 65) * 5.6, 32);
      }
    }
    if (this.dial) g.drawImage(this.dial, W / 2 - (deg + 65) * 5.6, 0);
    g.fillStyle = '#fff';
    g.beginPath(), g.moveTo(W / 2 - 7, 52), g.lineTo(W / 2, 42), g.lineTo(W / 2 + 7, 52), g.fill();
  }

  /** what the map page says beside the map: the storm, who's left, what you're after and what the marks mean */
  quests: () => { t: string; did: number; n: number; done: boolean }[] = () => [];
  private beside(m: Match) {
    const z = m.zone, t = Math.ceil(m.zoneLeft), q = this.quests();
    this.set('mapside', `<h2>Map</h2><div class="zn${z.closing ? ' warn' : ''}"><small>${z.phase < 0 ? 'Storm' : z.closing ? 'Storm is closing' : 'Storm closes in'}</small><b>${z.phase < 0 ? 'Not yet' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`}</b></div><div class="zn"><small>Players left</small><b>${m.left}</b></div><h3>Daily quests</h3>${q.map((e) => `<div class="qq${e.done ? ' done' : ''}"><span>${esc(e.t)}</span><b>${e.done ? 'Done' : `${e.did}/${e.n}`}</b></div>`).join('')}<h3>Key</h3><ul><li><i class="safe"></i>Next safe zone</li><li><i class="storm"></i>Storm</li><li><i class="crate"></i>Supply drop</li><li><i class="boss"></i>Boss</li></ul><p><span class="key">Click</span>Mark a place</p><p><span class="key">${key('map')}</span>Close</p>`);
  }
  private looks = 0;
  vitals(a: Actor, m: Match) {
    const e = this.e, hp = Math.ceil(a.hp), sh = Math.ceil(a.sh);
    if (hp !== this.h.hp) (this.h.hp = hp), (e.hpI.style.transform = e.hpU.style.transform = `scaleX(${hp / 100})`), (e.hpB.textContent = String(hp));
    if (sh !== this.h.sh) (this.h.sh = sh), (e.shI.style.transform = e.shU.style.transform = `scaleX(${sh / 100})`), (e.shB.textContent = String(sh));
    e.stam.style.opacity = a.stamina < 0.99 ? '1' : '0';
    (e.stam.firstElementChild as HTMLElement).style.transform = `scaleX(${a.stamina})`;
    this.set('left', String(m.left));
    // the name of the district you're in, under the map
    if (this.looks++ % 10 === 0) { const w = a.air ? '' : areaAt(a.b.x, a.b.z)?.name ?? ''; if (w !== this.h.where) (this.h.where = w), w && (e.where.textContent = w), e.where.classList.toggle('on', !!w); }
    this.set('kills', String(a.kills));
    const z = m.zone, t = Math.ceil(m.zoneLeft), out = m.outside(a.b.x, a.b.z) > 0 && z.phase >= 0;
    const zt = z.phase < 0 ? 'Safe' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    if (this.last.zt !== zt + z.closing + out) (this.last.zt = zt + z.closing + out), (e.zone.querySelector('b')!.textContent = zt), e.zone.classList.toggle('warn', z.closing || out);
  }
  pockets(a: Actor, mat: Mat, bare = false) {
    const gk = a.gold + '|' + a.keys.length + bare;
    if (this.last.gold !== gk) {
      this.last.gold = gk;
      this.e.gold.querySelector('span')!.textContent = `${a.gold}${a.keys.length ? ' + key' : ''}`;
      for (const k of ['wood', 'stone', 'metal', 'bmode']) this.e[k].style.display = bare ? 'none' : '';
    }
    for (const k of ['wood', 'stone', 'metal'] as Mat[]) {
      const e = this.e[k], v = String(a.mats[k]);
      if (this.last['m' + k] !== v) (this.last['m' + k] = v), (e.querySelector('span')!.textContent = v);
      e.classList.toggle('on', a.build && k === mat);
    }
    this.slots.forEach((e, i) => {
      const s = i ? a.slots[i - 1] : null, id = i ? (s ? s.id + s.tier : '') : 'axe0', n = !s ? '' : WEAPONS[s.id] ? String(s.mag) : String(s.n);
      const key = id + '|' + n;
      e.classList.toggle('on', a.cur === i && !a.build);
      if (this.last['s' + i] === key && this.icons.size) return;
      this.last['s' + i] = key;
      const c = e.querySelector('canvas')!.getContext('2d')!, im = this.icons.get(id);
      c.clearRect(0, 0, 128, 128);
      if (im) c.drawImage(im, 0, 0, 128, 128); else if (id) this.want.add(id);
      e.className = `slot${i ? '' : ' axe'}${s ? ' full r' + s.tier : ''}${a.cur === i && !a.build ? ' on' : ''}`;
      (e.querySelector('.n') as HTMLElement).textContent = i ? n : '';
    });
    const s = a.slot, W = s && WEAPONS[s.id];
    this.set('ammo', a.build ? '' : W ? `${s!.mag || (a.ammo[W.ammo] ? 0 : '')}${s!.mag || a.ammo[W.ammo] ? `<small>${a.ammo[W.ammo]}</small>` : '<em>No ammo</em>'}` : '');
    this.set('wname', a.build ? '' : W ? W.name : s ? ITEMS[s.id].name : 'Pickaxe');
  }
  buildBar(on: boolean, kind: string) {
    const k = on ? kind : '';
    if (this.last.bk === k) return;
    this.last.bk = k;
    this.e.bmode.classList.toggle('live', on);
    for (const d of this.e.bmode.children as unknown as HTMLElement[]) d.classList.toggle('on', on && d.dataset.k === kind);
  }
  private crossed = '';
  cross(spread: number, foe: boolean, show: boolean, dot: boolean) {
    const c = this.e.cross;
    hide(c, !show);
    if (!show) return;
    const k = c.children as unknown as HTMLElement[], s = Math.round(spread * 2) / 2, was = `${s}${dot}${foe}`;
    if (was === this.crossed) return;
    this.crossed = was;
    c.classList.toggle('foe', foe);
    const v = dot ? 'none' : '';
    for (let i = 1; i < 5; i++) k[i].style.display = v;
    k[1].style.transform = `translateX(${-s - 6}px)`;
    k[2].style.transform = `translateX(${s + 6}px)`;
    k[3].style.transform = `translateY(${-s - 6}px)`;
    k[4].style.transform = `translateY(${s + 6}px)`;
  }
  /** where a shot would stop short, when the barrel isn't clear */
  stop(p: { x: number; y: number } | null) {
    const e = this.e.stop;
    hide(e, !p);
    if (p) e.style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - p.y * 0.5) * innerHeight}px)`;
  }
  private glass = '';
  /** the view down a scope, k of the way to the eye */
  scope(k: number, s: { id: string; zoom: number; speed: number; fov: number; far: number; foe: boolean; x: number; y: number } | null) {
    const e = this.e.scope;
    hide(e, k <= 0);
    if (k <= 0 || !s) return;
    const [dark, ring, svg, read] = e.children as unknown as [HTMLElement, HTMLElement, SVGElement, HTMLElement], q = 1 - (1 - k) ** 3;
    if (this.glass !== s.id) {
      this.glass = s.id;
      // marks where the round will have fallen to, worked out from how fast it flies
      const vh = 100 / ((s.fov * Math.PI) / 180), bolt = s.speed < 150, at = bolt ? [50, 100, 150] : [100, 200, 300], y = (d: number) => ((5 * d) / (2 * s.speed * s.speed)) * vh;
      svg.innerHTML = `<path class="l" d="M-50 0H-1.6M1.6 0H50M0 -50V-1.6M0 1.6V50"/><path class="b" d="M-50 0H-15M15 0H50M0 15V50"/>${at.map((d, n) => `<path class="l" d="M${-1.5 + n * 0.3} ${y(d).toFixed(2)}H${1.5 - n * 0.3}"/>`).join('')}<circle class="c" r=".2"/>`;
    }
    void read;
    // the tube opens out as it comes to the eye, and its edge swims a little as you swing it
    const z = 0.25 + 0.75 * q;
    dark.style.transform = `translate(${s.x * 0.5}vh, ${s.y * 0.5}vh) scale(${z})`;
    ring.style.transform = `translate(${s.x * 0.14}vh, ${s.y * 0.14}vh) scale(${z})`;
    svg.style.opacity = String(Math.max(0, q * 2 - 1));
  }
  hit(head: boolean) {
    const m = this.e.mark;
    m.classList.remove('go', 'hd');
    void m.offsetWidth;
    m.classList.add('go');
    if (head) m.classList.add('hd');
  }
  number(id: number, x: number, y: number, z: number, v: number, head: boolean, shield: boolean) {
    // the same target, struck again quickly: one number, growing
    const n = this.nums.find((q) => q.id === id && q.t < 0.45);
    if (n) {
      n.v += v;
      n.t = 0;
      n.x = x;
      n.y = y;
      n.z = z;
      n.e.textContent = String(n.v);
      if (head) n.e.className = 'h';
      return;
    }
    const e = el('span', head ? 'h' : shield ? 's' : '', String(v), this.e.nums);
    this.nums.push({ e, x, y, z, t: 0, id, v, dx: (Math.random() - 0.5) * 40 });
  }
  /** shot at, from over there: an arc round the middle of the view with a point on it, red when it hurt, blue when the shield took it, only an outline when it missed.
   *  It keeps to where the shot came from as you turn, and more from the same gun make it new again */
  struck(by: number, x: number, z: number, k: 'hp' | 'sh' | 'near', d: number) {
    let q = this.dirs.find((o) => o.by === by);
    if (q && k === 'near' && q.k !== 'near' && q.t < 1) return void ((q.x = x), (q.z = z));
    if (!q) {
      if (this.dirs.length > 5) this.dirs.shift()!.e.remove();
      this.dirs.push((q = { e: el('i', '', '<svg viewBox="-130 -130 260 260"><path d="M-54.7 -84.3 Q-53.0 -91.8 -46.0 -94.4 A105 105 0 0 1 46.0 -94.4 Q53.0 -91.8 54.7 -84.3 Q47.5 -82.3 42.1 -86.3 A96 96 0 0 0 -42.1 -86.3 Q-47.5 -82.3 -54.7 -84.3ZM-13 -110 L0 -130 L13 -110 Q0 -114 -13 -110Z"/></svg>', this.e.dirs), by, x, z, t: 0, life: 1, k: '' }));
    }
    Object.assign(q, { x, z, t: 0, life: k === 'near' ? 1.3 : 2.4 });
    if (q.k !== k) q.e.className = q.k = k;
    q.e.style.setProperty('--s', String(k === 'near' ? 0.92 : 1 + Math.min(0.25, d / 240)));
    const p = q.e.firstElementChild as SVGElement;
    p.getAnimations?.().forEach((o) => o.cancel());
    if (k !== 'near') p.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' });
  }
  frame(dt: number, project: (x: number, y: number, z: number) => [number, number, number], yaw: number, mx = 0, mz = 0) {
    for (const n of this.nums) {
      n.t += dt;
      const p = project(n.x, n.y, n.z), u = n.t / 0.95;
      n.e.style.transform = `translate(${p[0] + n.dx}px, ${p[1] - 20 - 46 * (1 - (1 - Math.min(1, u)) ** 2)}px) translate(-50%,-50%) scale(${1 + 0.5 * Math.exp(-n.t * 16)})`;
      n.e.style.opacity = p[2] > 1 ? '0' : String(clamp((1 - u) * 3));
      if (u >= 1) n.e.remove();
    }
    this.nums = this.nums.filter((n) => n.t < 0.95);
    for (const d of this.dirs) {
      d.t += dt;
      d.e.style.transform = `rotate(${(yaw - Math.atan2(d.x - mx, d.z - mz)).toFixed(3)}rad) scale(var(--s))`;
      d.e.style.opacity = clamp((d.life - d.t) * 2.5).toFixed(2);
      if (d.t > d.life) d.e.remove();
    }
    this.dirs = this.dirs.filter((d) => d.t <= d.life);
  }
  /** what's left of the built piece under the crosshair */
  left(p: { hp: number; max: number; mat: string } | null) {
    const e = this.e.php, k = p ? `${Math.ceil(p.hp)}|${p.max}|${p.mat}` : '';
    if (k === this.h.php) return;
    this.h.php = k;
    hide(e, !p);
    if (!p) return;
    e.className = 'php sh ' + p.mat;
    (e.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, p.hp / p.max)})`;
    e.lastElementChild!.textContent = `${Math.ceil(p.hp)} / ${p.max}`;
  }
  hint(key: string, text: string) {
    hide(this.e.hint, !text);
    if (text) this.set('hint', (key ? `<span class="key">${key}</span>` : '') + text);
  }
  prog(text: string, u: number) {
    hide(this.e.prog, !text);
    if (!text) return;
    this.e.prog.querySelector('span')!.textContent = text;
    this.e.prog.querySelector('i')!.style.transform = `scaleX(${clamp(u)})`;
  }
  /** there's something more pressing than a headline: it goes, if it isn't about you or the squall */
  calm(all = false) {
    if (!this.soft && !all) return;
    this.soft = false;
    for (const o of this.e.say.getAnimations()) if (+(o.currentTime ?? 0) < 3000) o.currentTime = 3000;
  }
  private soft = false;
  say(a: string, b = '', soft = false) {
    this.soft = soft;
    const e = this.e.say;
    this.saidAt = performance.now();
    e.querySelector('.a')!.textContent = a;
    e.querySelector('.b')!.textContent = b;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
  }
  took(name: string, n: number, how = '', far = 0) {
    const e = this.e.elim;
    e.innerHTML = how ? `<i>Knocked</i><b>${esc(name)}</b>` : `<i>Eliminated</i><b>${esc(name)}</b>${far > 60 ? `<small>${Math.round(far)} m</small>` : ''}${n > 1 ? `<u>${n}</u>` : ''}`;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
  }
  feed(by: string, who: string, how: string, me: boolean) {
    const t = by ? `<b>${esc(by)}</b> <em>${how}</em> <b>${esc(who)}</b>` : `<b>${esc(who)}</b> <em>${how}</em>`, e = el('div', me ? 'me' : '', t, this.e.feed);
    while (this.e.feed.children.length > 5) this.e.feed.firstElementChild!.remove();
    setTimeout(() => e.remove(), 6500);
  }
  /** labels pinned to places in the world */
  tags(l: { id: string; html: string; x: number; y: number; cls: string; o: number }[]) {
    const have = this.tagE;
    for (const [id, e] of have) if (!l.some((q) => q.id === id)) e.remove(), have.delete(id);
    // names that would sit on top of each other stack up instead
    const set: { x: number; y: number }[] = [], u = innerHeight / 45;
    for (const q of [...l].sort((a, b) => b.y - a.y)) {
      if (q.cls.startsWith('mate')) { for (const o of set) if (Math.abs(o.x - q.x) < u * 7 && Math.abs(o.y - q.y) < u * 1.7) q.y = o.y - u * 1.7; set.push(q); }
      let e = have.get(q.id);
      if (!e) have.set(q.id, (e = el('div', '', '', this.e.tags)));
      if (e.dataset.h !== q.html) (e.innerHTML = q.html), (e.dataset.h = q.html);
      if (e.dataset.c !== q.cls) (e.className = q.cls), (e.dataset.c = q.cls);
      e.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  private tagE = new Map<string, HTMLElement>();
  /** friends' health, down the left */
  crew(l: Actor[], m: Match) {
    this.set('crew', l.map((a) => `<div class="${!a.alive ? 'gone' : a.down ? 'dn' : ''}"><span>${esc(a.name)}</span><i class="s"><b style="transform:scaleX(${a.alive && !a.down ? Math.round(a.sh / 5) / 20 : 0})"></b></i><i><b style="transform:scaleX(${a.alive ? Math.round(a.hp / 5) / 20 : 0})"></b></i></div>`).join(''));
    void m;
  }
  private saidAt = -1e9;
  tip(t: string) {
    // a headline has the same place on the screen: the tip waits for it
    if (performance.now() - this.saidAt < 4600) t = '';
    this.e.tip.classList.toggle('on', !!t);
    if (t) this.set('tip', t);
  }
  errand(t: string, xp: number) {
    const e = this.e.errand;
    e.innerHTML = `<span>Quest complete</span><b>${esc(t)}</b><em>+${xp} XP</em>`;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
  }
  /** something won: a skin, a dance, a kite */
  prize(img: string, how: string, name: string) {
    const e = this.e.prize;
    e.innerHTML = `${img.startsWith('<') ? `<i>${img}</i>` : img ? `<img src="${img}" alt="">` : '<i></i>'}<div><span>${esc(how)}</span><b>${esc(name)}</b></div>`;
    e.classList.remove('go');
    void e.offsetWidth;
    e.classList.add('go');
  }
  private wheelP = -1;
  /** the wheel of waves and dances: eight at a time, one lit by where the mouse has been pushed */
  emotes(on: boolean, page = 0, sel = -1, v: number[] = [0, 0], names: string[] = [], pics: string[] = []) {
    const e = this.e.emotes;
    hide(e, !on);
    if (!on) return;
    const d = [...e.querySelectorAll('div')] as HTMLElement[];
    const pages = Math.ceil(names.length / 8), k = page + names.length * 10;
    if (this.wheelP !== k) { this.wheelP = k; d.forEach((q, n) => { const u = pics[page * 8 + n] ?? '', i = q.firstElementChild as HTMLImageElement; q.lastElementChild!.textContent = names[page * 8 + n] ?? ''; i.hidden = !u; if (u) i.src = u; }); }
    d.forEach((q, n) => q.classList.toggle('on', n === sel));
    (e.firstElementChild as HTMLElement).style.transform = `translate(${v[0] * 0.03}em, ${v[1] * 0.03}em)`;
    e.querySelector('p')!.innerHTML = sel >= 0 && names[page * 8 + sel] ? `<b>${names[page * 8 + sel]}</b>Click, or let go` : `<b>Emotes</b>Push the mouse toward one<small>${pages > 1 ? `Scroll for more · ${page + 1} of ${pages}` : ''}</small>`;
  }

  spectating(name: string) {
    hide(this.e.spec, !name);
    if (name) this.set('spec', `Watching <b>${esc(name)}</b>`);
  }
  show(on: boolean) {
    this.play.classList.toggle('off', !on);
    if (!on) hide(this.e.scope, true), hide(this.e.big, true);
  }
  clear() {
    this.e.feed.innerHTML = '';
    this.spectating('');
    this.hint('', '');
    this.prog('', 0);
  }
}
export { el, esc, AMMO };
