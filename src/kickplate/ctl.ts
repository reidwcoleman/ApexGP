import { chromebook } from '../core/chromebook.ts';
import { saved } from './hud.ts';

/**
 * What the player's hands are on: a mouse, a laptop's trackpad, a touchscreen, or a gamepad. All of them come out as the
 * same few acts, and whichever was used last is the one the prompts are written for.
 *
 * The trackpad way (a Chromebook's, unless told otherwise) never needs a button held down while the finger moves: Space
 * fires, E brings the sights up and leaves them there, and the arrows look round too. Nothing is on Ctrl in any of them:
 * Ctrl and W together shut the tab.
 */
export type Act = 'fire' | 'aim' | 'use' | 'tool' | 'reload' | 'swap' | 'gun1' | 'gun2' | 'gad' | 'feed' | 'mark' | 'knife' | 'board' | 'crouch' | 'climb' | 'run' | 'leanL' | 'leanR' | 'next' | 'pick1' | 'pick2' | 'pick3' | 'pick4' | 'pick5' | 'pick6' | 'go';
export type Kind = 'mouse' | 'trackpad' | 'touch' | 'pad';
type Src = 'key' | 'touch' | 'pad';

const COMMON: Record<string, Act> = { ShiftLeft: 'run', ShiftRight: 'run', KeyC: 'crouch', KeyF: 'use', KeyR: 'reload', KeyG: 'gad', KeyB: 'feed', Digit5: 'feed', Tab: 'board', Digit1: 'gun1', Digit2: 'gun2' };
const KEYS: Record<'mouse' | 'trackpad', Record<string, Act>> = {
  mouse: { ...COMMON, Space: 'climb', KeyQ: 'leanL', KeyE: 'leanR', KeyT: 'tool', KeyV: 'knife', KeyZ: 'mark' },
  trackpad: { ...COMMON, Space: 'fire', KeyE: 'aim', KeyV: 'climb', KeyZ: 'leanL', KeyX: 'leanR', KeyQ: 'tool', KeyH: 'knife', KeyT: 'mark' },
};
/** a gamepad's buttons, by the standard numbering. (X is by itself: a tap reloads, holding it takes hold of things) */
const PAD: Record<number, Act> = { 0: 'climb', 1: 'crouch', 3: 'swap', 4: 'tool', 5: 'gad', 6: 'aim', 7: 'fire', 8: 'board', 11: 'knife', 12: 'feed', 13: 'mark', 14: 'leanL', 15: 'leanR' };
const LABEL: Record<Kind, Partial<Record<Act, string>>> = {
  mouse: { use: 'F', tool: 'T', gad: 'G', feed: 'B', climb: 'Space', crouch: 'C', knife: 'V', next: 'Click', mark: 'Z' }, trackpad: { use: 'F', tool: 'Q', gad: 'G', feed: 'B', climb: 'V', crouch: 'C', knife: 'H', next: 'Space', mark: 'T' },
  touch: { use: 'Hand', tool: 'Tool', gad: 'Throw', feed: 'Screen', climb: 'Climb', crouch: 'Crouch', knife: 'Fist', next: 'Fire', mark: 'Pin' }, pad: { use: 'X', tool: 'LB', gad: 'RB', feed: 'Up', climb: 'A', crouch: 'B', knife: 'R3', next: 'RT', mark: 'Down' },
};
/** what each way of playing is told in the menu */
export const HELP: Record<Kind, [string, string][]> = {
  mouse: [['WASD', 'Move'], ['Shift', 'Run'], ['C', 'Crouch'], ['Q E', 'Lean'], ['Mouse', 'Fire, aim'], ['R', 'Reload'], ['1 2', 'Guns'], ['V', 'Hit with the gun. At a run, a boot: through walls and boards'], ['Space', 'Climb, or in off a rope'], ['F', 'Hold: boards, steel, rope, drill, get a friend up'], ['T', 'Hold: your tool'], ['G', 'Throw or place'], ['B', 'Rover and cameras'], ['Z', 'Mark a spot'], ['Tab', 'Scores'], ['Esc', 'Pause']],
  trackpad: [['WASD', 'Move. W twice to run'], ['One finger, or arrows', 'Look'], ['Space', 'Fire'], ['E', 'Sights up, and down again'], ['R', 'Reload'], ['C', 'Crouch'], ['V', 'Climb, or in off a rope'], ['H', 'Hit with the gun. At a run, a boot: through walls and boards'], ['F', 'Hold: boards, steel, rope, drill, get a friend up'], ['Q', 'Hold: your tool'], ['G', 'Throw or place'], ['B', 'Rover and cameras'], ['T', 'Mark a spot'], ['Z X', 'Lean'], ['Two fingers', 'Swipe for the other gun'], ['Tab', 'Scores']],
  touch: [['Left thumb', 'Move. Push right out to run'], ['Right thumb', 'Look'], ['Fire', 'Slide on it to follow them'], ['Hand', 'Hold: boards, steel, rope, drill, friends'], ['Tool', 'Hold: your tool'], ['Throw', 'Your grenades, wire or charges'], ['Screen', 'Rover and cameras'], ['Fist', 'Hit. At a run, kick through a wall']],
  pad: [['Left stick', 'Move. Press it to run'], ['Right stick', 'Look. Press it to hit, or at a run to kick through a wall'], ['RT LT', 'Fire, aim'], ['A', 'Climb, or in off a rope'], ['B', 'Crouch'], ['X', 'Tap: reload. Hold: boards, steel, rope, drill'], ['Y', 'Other gun'], ['LB', 'Hold: your tool'], ['RB', 'Throw or place'], ['Up', 'Rover and cameras'], ['Down', 'Mark a spot'], ['Left Right', 'Lean'], ['Start', 'Pause']],
};
/** what it needs to know of the game */
export interface Host { playing(): boolean; menu(): boolean; pause(): void; resume(): void; look(dx: number, dy: number): void; /** how far in the sights are, as a share of the full view */ zoom(): number }

const ICON: Record<string, string> = {
  fire: '<circle cx="12" cy="12" r="7"/><path d="M12 1v7M12 16v7M1 12h7M16 12h7"/>', aim: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.5"/>', reload: '<path d="M19 8a8 8 0 1 0 1 6M20 3v6h-6"/>', crouch: '<path d="M4 9l8 7 8-7"/>',
  climb: '<path d="M4 15l8-7 8 7"/>', swap: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>', use: '<path d="M7 12V6a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v7V6a1.5 1.5 0 0 1 3 0v8c0 4-2 7-6 7-3 0-4-2-6-6-1-2 1-3 2-1z"/>', tool: '<path d="M14 6a4 4 0 0 0-5 5l-6 6 3 3 6-6a4 4 0 0 0 5-5l-3 3-3-3z"/>',
  leanL: '<path d="M14 5l-7 7 7 7"/>', leanR: '<path d="M10 5l7 7-7 7"/>', pause: '<path d="M8 5v14M16 5v14"/>', gad: '<circle cx="11" cy="14" r="6"/><path d="M11 8V4h4l3 4"/>', feed: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6"/>', mark: '<path d="M12 21s6-6 6-11a6 6 0 0 0-12 0c0 5 6 11 6 11z"/>', knife: '<path d="M6 11h9a3 3 0 0 1 0 7H9a4 4 0 0 1-4-4v-3a2 2 0 0 1 4 0"/>',
};

export class Ctl {
  layout: 'mouse' | 'trackpad';
  kind: Kind;
  /** which way the feet are asked to go: right, and forward */
  mx = 0; my = 0;
  sens = Number(saved.get('sens', '1'));
  help = saved.get('help', '1') === '1';
  /** the browser will not hold the pointer: it is followed as it is, and the edges of the window turn the view */
  loose = false;
  private readonly held: Record<Src, Set<Act>> = { key: new Set(), touch: new Set(), pad: new Set() };
  private readonly down = new Set<Act>();
  private readonly codes = new Set<string>();
  private aimT = false; private runT = false; private wT = 0;
  private readonly h: Host;
  private readonly gl: HTMLElement;
  private fails = 0; private touchAt = -9999; private wheel = 0; private wheelAt = 0; private swapAt = 0;
  private at = { x: 0.5, y: 0.5 };
  private arrow = 0;

  constructor(gl: HTMLElement, h: Host) {
    this.gl = gl;
    this.h = h;
    this.layout = saved.get('layout', chromebook() ? 'trackpad' : 'mouse') as 'mouse' | 'trackpad';
    this.kind = this.layout;
    document.getElementById('ui')!.dataset.by = this.kind;
    this.listen();
  }
  setLayout(l: 'mouse' | 'trackpad') { this.layout = l; saved.set('layout', l); this.use(l); this.clear(); }
  label(a: Act) { return LABEL[this.kind][a] ?? ''; }
  is(a: Act) { return this.held.key.has(a) || this.held.touch.has(a) || this.held.pad.has(a) || (a === 'aim' && this.aimT) || (a === 'run' && this.runT); }
  /** was it asked for since the last time this was asked */
  take(a: Act) { return this.down.delete(a); }
  /** the frame is over: what nobody took is forgotten */
  done() { this.down.clear(); }
  /** as though it were being held down (for the tests) */
  force(a: Act | 'KeyW', on: boolean) { const q = (a === 'KeyW' ? this.codes : this.held.key) as Set<string>; if (on) q.add(a); else q.delete(a); }
  clear() { for (const s of Object.values(this.held)) s.clear(); this.codes.clear(); this.down.clear(); this.aimT = this.runT = false; this.mx = this.my = 0; this.stick = null; }
  /** sights down, as after running or falling */
  lower() { this.aimT = false; }
  /** does this way of playing need the pointer held */
  get needs() { return (this.kind === 'mouse' || this.kind === 'trackpad') && !this.loose; }

  lock() {
    if (!this.needs || document.pointerLockElement === this.gl) return;
    if (!this.gl.requestPointerLock) { this.loose = true; return; }
    // (a browser says no for a second or so after Esc, so one refusal is nothing: three running is a machine that will not)
    const no = () => { if (++this.fails > 2) this.loose = true; };
    try { void (this.gl.requestPointerLock() as unknown as Promise<void> | undefined)?.then?.(() => (this.fails = 0), no); } catch { no(); }
  }

  private use(k: Kind) {
    if (this.kind === k) return;
    this.kind = k;
    this.show();
    document.getElementById('ui')!.dataset.by = k;
  }
  private press(s: Src, a: Act) {
    if (this.held[s].has(a)) return;
    this.held[s].add(a);
    this.down.add(a);
    if (a === 'aim' && (s === 'touch' || (s === 'key' && this.layout === 'trackpad'))) { this.aimT = !this.aimT; this.held[s].delete('aim'); }
    if (a === 'run') this.aimT = false;
  }
  private turn(dx: number, dy: number) { const k = this.sens * this.h.zoom(); this.h.look(dx * k, dy * k); }

  private listen() {
    const { gl, h } = this, ours = () => performance.now() - this.touchAt > 900; // (a touch is followed by a pretend mouse)
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || !h.playing() || e.ctrlKey || e.metaKey || e.altKey) return;
      this.use(this.layout);
      const a = KEYS[this.layout][e.code];
      if (a || ['Tab', 'Space'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.code === 'Escape' && document.pointerLockElement !== gl) { if (!e.repeat) { if (h.menu()) h.resume(); else h.pause(); } return; }
      if (e.repeat) return;
      this.codes.add(e.code);
      if (e.code === 'KeyW') { const n = performance.now(); if (this.layout === 'trackpad' && n - this.wT < 280) this.runT = true; this.wT = n; }
      if (e.code === 'Enter') this.down.add('go');
      if (e.code === 'Enter' || (e.code === 'Space' && this.layout === 'trackpad')) this.down.add('next');
      if (/^Digit[1-6]$/.test(e.code)) this.down.add(`pick${e.code[5]}` as Act);
      if (a) this.press('key', a);
    });
    addEventListener('keyup', (e) => { this.codes.delete(e.code); if (e.code === 'KeyW') this.runT = false; const a = KEYS[this.layout][e.code]; if (a) this.held.key.delete(a); });
    addEventListener('blur', () => this.clear());
    gl.addEventListener('mousedown', (e) => {
      if (!h.playing() || !ours()) return;
      this.use(this.layout);
      if (this.needs && document.pointerLockElement !== gl) return this.lock();
      if (e.button === 0) { this.press('key', 'fire'); this.down.add('next'); }
      if (e.button === 1) { e.preventDefault(); this.press('key', 'tool'); }
      if (e.button === 2) this.press('key', 'aim');
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.held.key.delete('fire'); if (e.button === 1) this.held.key.delete('tool'); if (e.button === 2) this.held.key.delete('aim'); });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      this.at = { x: e.clientX / innerWidth, y: e.clientY / innerHeight };
      if (!h.playing() || h.menu() || !ours() || (document.pointerLockElement !== gl && !this.loose)) return;
      if (e.movementX || e.movementY) this.use(this.layout);
      let { movementX: x, movementY: y } = e;
      if (this.layout === 'trackpad') { // a short swipe is a small turn and a quick one a big one, so that a corner takes one swipe
        const v = Math.hypot(x, y), k = 1.15 + Math.min(1.5, v * 0.045);
        x *= k; y *= k;
      }
      this.turn(x * 0.0021, y * 0.0021);
    });
    // the wheel, or two fingers on a trackpad: the other gun. One go is one change, however long the trackpad runs on
    addEventListener('wheel', (e) => {
      if (!h.playing() || h.menu()) return;
      e.preventDefault();
      const n = performance.now();
      if (n - this.wheelAt > 260) this.wheel = 0;
      this.wheelAt = n;
      const was = this.wheel;
      this.wheel += Math.abs(e.deltaY) * (e.deltaMode ? 30 : 1);
      if (was < 40 && this.wheel >= 40 && n - this.swapAt > 380) { this.swapAt = n; this.down.add('swap'); }
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === gl) { this.fails = 0; this.loose = false; return; }
      if (this.needs && h.playing()) h.pause();
    });
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; this.touchAt = performance.now(); this.pads(); this.use('touch'); if (document.pointerLockElement) document.exitPointerLock(); this.show(); }, true);
    addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') this.touchAt = performance.now(); }, true);
  }

  // ------------------------------------------------------------------ a touchscreen
  private ui: HTMLElement | null = null;
  private stick: { id: number; x: number; y: number } | null = null;
  /** the thumbs' buttons, made the first time the screen is touched */
  private pads() {
    if (this.ui) return;
    const ui = (this.ui = document.createElement('div')), svg = (k: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
    ui.className = 'touch';
    ui.innerHTML = `<div class="zl"><u><b></b></u></div><div class="zr"></div>${(['fire', 'aim', 'reload', 'crouch', 'climb', 'swap', 'use', 'tool', 'leanL', 'leanR', 'gad', 'feed', 'mark', 'knife'] as const).map((k) => `<button class="t-${k}" data-a="${k}" aria-label="${{ fire: 'Fire', aim: 'Sights', reload: 'Reload', crouch: 'Crouch', climb: 'Climb', swap: 'Other gun', use: 'Take hold', tool: 'Your tool', leanL: 'Lean left', leanR: 'Lean right', gad: 'Throw or place', feed: 'Rover and cameras', mark: 'Mark a spot', knife: 'Hit with the gun' }[k]}">${svg(k)}</button>`).join('')}<button class="t-pause" aria-label="Pause">${svg('pause')}</button>`;
    document.getElementById('ui')!.append(ui);
    const zl = ui.querySelector<HTMLElement>('.zl')!, base = zl.querySelector('u')!, knob = zl.querySelector('b')!, R = 54;
    const hold = (e: PointerEvent) => { e.preventDefault(); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* gone already */ } };
    zl.addEventListener('pointerdown', (e) => { hold(e); if (this.stick) return; this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; base.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;opacity:1`; knob.style.transform = ''; });
    zl.addEventListener('pointermove', (e) => {
      const s = this.stick;
      if (s?.id !== e.pointerId) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / R);
      this.mx = k < 0.18 ? 0 : (dx / l) * k; this.my = k < 0.18 ? 0 : (-dy / l) * k;
      if (l > R * 1.45 && -dy / l > 0.7) this.press('touch', 'run'); else if (l < R * 1.2) this.held.touch.delete('run');
      knob.style.transform = `translate(${(dx / l) * k * R}px, ${(dy / l) * k * R}px)`;
    });
    const off = (e: PointerEvent) => { if (this.stick?.id !== e.pointerId) return; this.stick = null; this.mx = this.my = 0; this.held.touch.delete('run'); base.style.opacity = ''; };
    zl.addEventListener('pointerup', off); zl.addEventListener('pointercancel', off);
    // looking: the open right side, and the fire button too, so that a shot can be steered
    const last = new Map<number, [number, number]>();
    for (const z of [ui.querySelector<HTMLElement>('.zr')!, ui.querySelector<HTMLElement>('.t-fire')!, ui.querySelector<HTMLElement>('.t-aim')!]) {
      z.addEventListener('pointerdown', (e) => { hold(e); last.set(e.pointerId, [e.clientX, e.clientY]); if (z.className === 'zr') this.down.add('next'); });
      z.addEventListener('pointermove', (e) => { const p = last.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], k = 0.0046 * (1 + Math.min(1, Math.hypot(dx, dy) * 0.03)); last.set(e.pointerId, [e.clientX, e.clientY]); if (!this.h.menu()) this.turn(dx * k, dy * k); });
      for (const n of ['pointerup', 'pointercancel'] as const) z.addEventListener(n, (e) => last.delete(e.pointerId));
    }
    ui.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => {
      const a = b.dataset.a as Act;
      b.addEventListener('pointerdown', (e) => { hold(e); b.classList.add('held'); this.press('touch', a); });
      for (const n of ['pointerup', 'pointercancel'] as const) b.addEventListener(n, () => { b.classList.remove('held'); this.held.touch.delete(a); });
    });
    ui.querySelector('.t-pause')!.addEventListener('click', () => this.h.pause());
    ui.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** the thumbs' buttons are there only while there is something to do with them. what: the ones of use just now */
  show(what?: { use: boolean; tool: boolean; gad: boolean; feed: boolean; crouch: boolean }) {
    const u = this.ui;
    if (!u) return;
    // (not over the card before a round: that has buttons of its own)
    u.classList.toggle('on', this.kind === 'touch' && this.h.playing() && !this.h.menu() && !document.querySelector('#ui .card:not([hidden])'));
    if (!what) return;
    for (const k of ['use', 'tool', 'gad', 'feed'] as const) u.querySelector('.t-' + k)!.classList.toggle('no', !what[k]);
    u.querySelector('.t-crouch')!.classList.toggle('held', what.crouch);
    u.querySelector('.t-aim')!.classList.toggle('held', this.aimT);
  }

  // ------------------------------------------------------------------ every frame
  private was = new Set<number>(); private xAt = 0; private quick = 0;
  tick(dt: number) {
    const c = this.codes, h = this.h, key = (k: string) => (c.has(k) ? 1 : 0);
    this.gamepad(dt);
    if (!this.stick && this.kind !== 'pad') { this.mx = key('KeyD') - key('KeyA'); this.my = key('KeyW') - key('KeyS'); }
    if (h.menu()) return;
    // the arrows: slow for the first moment, to put the sights just so, and then quick
    const x = key('ArrowRight') - key('ArrowLeft'), y = key('ArrowDown') - key('ArrowUp');
    this.arrow = x || y ? Math.min(1, this.arrow + dt / 0.45) : 0;
    if (x || y) { const v = 0.55 + 2.35 * this.arrow ** 1.6; this.turn(x * v * dt, y * v * 0.62 * dt); }
    if (this.loose && this.kind !== 'touch' && this.kind !== 'pad') { const e = (v: number) => (v < 0.05 ? v / 0.05 - 1 : v > 0.95 ? (v - 0.95) / 0.05 : 0); this.turn(e(this.at.x) * 2.6 * dt, e(this.at.y) * 1.3 * dt); }
  }
  private gamepad(dt: number) {
    let p: Gamepad | null = null;
    try { for (const g of navigator.getGamepads?.() ?? []) if (g?.connected && g.buttons.length >= 12) { p = g; break; } } catch { return; /* not allowed here */ }
    if (!p) { if (this.kind === 'pad') { this.held.pad.clear(); this.mx = this.my = 0; this.use(this.layout); if (this.h.playing() && !this.h.menu()) this.h.pause(); } return; }
    const dead = (x: number, y: number) => { const l = Math.hypot(x, y), k = l < 0.15 ? 0 : Math.min(1, (l - 0.15) / 0.8) / l; return [x * k, y * k]; };
    const [lx, ly] = dead(p.axes[0] ?? 0, p.axes[1] ?? 0), [rx, ry] = dead(p.axes[2] ?? 0, p.axes[3] ?? 0), on = new Set<number>();
    p.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.35) on.add(i); });
    if (on.size || lx || ly || rx || ry) this.use('pad');
    if (this.kind !== 'pad') { this.was = on; return; }
    const hit = (i: number) => on.has(i) && !this.was.has(i), let_ = (i: number) => !on.has(i) && this.was.has(i), H = this.held.pad;
    if (!this.h.playing() || this.h.menu()) this.browse(hit);
    else {
      const card = document.querySelector<HTMLElement>('#ui .card:not([hidden])');
      if (card) this.browse(hit, card);
      this.mx = lx; this.my = -ly;
      for (const [i, a] of Object.entries(PAD)) { if (hit(Number(i)) && !card) this.press('pad', a); if (let_(Number(i))) H.delete(a); }
      if (hit(2)) this.xAt = performance.now();
      if (on.has(2) && performance.now() - this.xAt > 170) this.press('pad', 'use');
      if (let_(2)) { if (H.has('use')) H.delete('use'); else this.down.add('reload'); }
      if (hit(10)) this.runT = !this.runT;
      if (Math.hypot(lx, ly) < 0.5) this.runT = false;
      if (hit(7) || hit(0)) this.down.add('next');
      if (hit(9)) this.h.pause();
      // fine near the middle; held right over, it goes on gathering speed
      const l = Math.hypot(rx, ry);
      this.quick = l > 0.96 ? Math.min(1, this.quick + dt / 0.5) : 0;
      if (l) { const v = (l ** 1.7 * 2.7 + this.quick * 1.7) / l; this.turn(rx * v * dt, ry * v * 0.7 * dt); }
    }
    this.was = on;
  }
  /** round the buttons of a menu with the D-pad, A to press, B or Start to go back */
  private browse(hit: (i: number) => boolean, root: HTMLElement | null = document.querySelector<HTMLElement>('#ui .menu:not([hidden])')) {
    if (!root) return;
    if ((hit(9) || hit(1)) && this.h.playing() && this.h.menu()) return this.h.resume();
    const list = [...root.querySelectorAll<HTMLElement>('button, summary')].filter((e) => e.offsetParent), cur = document.activeElement as HTMLElement;
    const dx = (hit(15) ? 1 : 0) - (hit(14) ? 1 : 0), dy = (hit(13) ? 1 : 0) - (hit(12) ? 1 : 0);
    if (hit(0)) { if (list.includes(cur)) cur.click(); else (root.querySelector<HTMLElement>('.go') ?? list[0])?.focus(); return; }
    if (!dx && !dy) return;
    if (!list.includes(cur)) { (root.querySelector<HTMLElement>('.go') ?? list[0])?.focus(); return; }
    const a = cur.getBoundingClientRect(), mid = (r: DOMRect) => [r.x + r.width / 2, r.y + r.height / 2], [cx, cy] = mid(a);
    let best: HTMLElement | null = null, bd = 1e9;
    for (const e of list) { const [x, y] = mid(e.getBoundingClientRect()), along = (x - cx) * dx + (y - cy) * dy, off = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx); if (along > 4 && along + off * 2.2 < bd) { bd = along + off * 2.2; best = e; } }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
  }
}
