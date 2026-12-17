import { noInput, type Input } from './sim/car.ts';
import { chromebook } from '../core/chromebook';

/**
 * Keyboard + mouse + gamepad into the car's controls, through rebindable actions. The defaults are
 * the genre's PC layout: W/S drive (S/W pitch in the air), A/D steer and yaw, right mouse jump,
 * left mouse boost, Left Shift powerslide and air roll, Q/E air roll left/right, Space ball cam,
 * Tab scoreboard. A controller uses the console layout: R2/L2 drive, Cross jump, Circle boost,
 * Square powerslide and air roll, Triangle ball cam, R3 look behind, Options pause, the touchpad
 * scoreboard. PlayStation pads are read through the standard mapping, or their raw HID layout where
 * the browser gives no standard one; DualSense / DualShock rumble on hits, demos and goals.
 *
 * The right stick swings the camera round the car; the d-pad (or 1–4) opens quick chat, a second
 * press picks the line. A jump or boost tap shorter than a physics tick is held for one tick so it
 * still counts. Holding air roll turns left/right into roll (yaw stops), as in the real game. Away from the car
 * (menus, the lobby, pause) the pad's d-pad / stick moves a focus ring, Cross presses, Circle backs out.
 */

export type Act =
  | 'forward'
  | 'reverse'
  | 'left'
  | 'right'
  | 'pitchUp'
  | 'pitchDown'
  | 'jump'
  | 'boost'
  | 'slide'
  | 'airRoll'
  | 'rollLeft'
  | 'rollRight'
  | 'ballCam'
  | 'behind'
  | 'board'
  | 'reset'
  | 'pause'
  | 'chat1'
  | 'chat2'
  | 'chat3'
  | 'chat4'
  | 'keeper';

export const ACTS: { id: Act; name: string; pad: boolean }[] = [
  { id: 'forward', name: 'Drive forward', pad: true },
  { id: 'reverse', name: 'Reverse', pad: true },
  { id: 'left', name: 'Steer left', pad: false },
  { id: 'right', name: 'Steer right', pad: false },
  { id: 'pitchUp', name: 'Pitch up (nose up)', pad: false },
  { id: 'pitchDown', name: 'Pitch down', pad: false },
  { id: 'jump', name: 'Jump', pad: true },
  { id: 'boost', name: 'Boost', pad: true },
  { id: 'slide', name: 'Powerslide', pad: true },
  { id: 'airRoll', name: 'Air roll', pad: true },
  { id: 'rollLeft', name: 'Air roll left', pad: true },
  { id: 'rollRight', name: 'Air roll right', pad: true },
  { id: 'ballCam', name: 'Ball cam', pad: true },
  { id: 'behind', name: 'Look behind', pad: true },
  { id: 'board', name: 'Scoreboard', pad: true },
  { id: 'reset', name: 'Reset ball (free play) · skip replay', pad: true },
  { id: 'pause', name: 'Pause', pad: true },
  { id: 'chat1', name: 'Quick chat: information', pad: true },
  { id: 'chat2', name: 'Quick chat: compliments', pad: true },
  { id: 'chat3', name: 'Quick chat: reactions', pad: true },
  { id: 'chat4', name: 'Quick chat: apologies', pad: true },
  { id: 'keeper', name: 'Change keeper (Heatseeker)', pad: true },
];

export type KeyBinds = Record<Act, [string, string]>;
export type PadBinds = Record<Act, number>;

export const DEFAULT_KEYS: KeyBinds = {
  forward: ['KeyW', 'ArrowUp'],
  reverse: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  pitchUp: ['KeyS', 'ArrowDown'],
  pitchDown: ['KeyW', 'ArrowUp'],
  jump: ['Mouse2', ''],
  boost: ['Mouse0', ''],
  slide: ['ShiftLeft', ''],
  airRoll: ['ShiftLeft', ''],
  rollLeft: ['KeyQ', ''],
  rollRight: ['KeyE', ''],
  ballCam: ['Space', ''],
  behind: ['Mouse1', ''],
  board: ['Tab', ''],
  reset: ['Enter', 'Backspace'],
  pause: ['Escape', ''],
  chat1: ['Digit1', ''],
  chat2: ['Digit2', ''],
  chat3: ['Digit3', ''],
  chat4: ['Digit4', ''],
  keeper: ['KeyG', ''],
};

/**
 * Chromebook layout: all on the keyboard. A Chromebook has a touchpad, where a right click is a
 * two-finger tap and ChromeOS mutes the pad while keys are held, so nothing important sits on a mouse
 * button. Left hand on WASD: thumb Space jumps, little finger Shift boosts, C or Z powerslides and air
 * rolls (C turning left, Z turning right: see extraKeys), F is ball cam; or K / J / L on the right hand with the arrows. Nothing is bound to Ctrl
 * (Ctrl+W closes the tab), Alt (Alt+E / Alt+F open Chrome's menu) or Search.
 */
export const CHROMEBOOK_KEYS: KeyBinds = {
  forward: ['KeyW', 'ArrowUp'],
  reverse: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  pitchUp: ['KeyS', 'ArrowDown'],
  pitchDown: ['KeyW', 'ArrowUp'],
  jump: ['Space', 'KeyK'],
  boost: ['ShiftLeft', 'KeyJ'],
  slide: ['KeyC', 'KeyL'],
  airRoll: ['KeyC', 'KeyL'],
  rollLeft: ['KeyQ', 'KeyU'],
  rollRight: ['KeyE', 'KeyO'],
  ballCam: ['KeyF', 'KeyI'],
  behind: ['KeyV', ''],
  board: ['Tab', ''],
  reset: ['Enter', 'KeyR'],
  pause: ['Escape', 'KeyP'],
  chat1: ['Digit1', ''],
  chat2: ['Digit2', ''],
  chat3: ['Digit3', ''],
  chat4: ['Digit4', ''],
  keeper: ['KeyG', ''],
};

/**
 * keys that do an action beside its two bound ones: Z partners C for the powerslide and air roll (the
 * Chromebook layout's). Turning right the index finger is on D and can't reach C, but the ring finger is
 * free for Z; turning left it's the other way round. Only while Z isn't bound to anything itself.
 */
const PARTNER: Partial<Record<Act, [string, string]>> = { slide: ['KeyC', 'KeyZ'], airRoll: ['KeyC', 'KeyZ'] };
export function extraKeys(k: KeyBinds, a: Act): string[] {
  const pt = PARTNER[a];
  if (!pt || (k[a][0] !== pt[0] && k[a][1] !== pt[0])) return [];
  for (const x of Object.keys(k) as Act[]) if (PARTNER[x]?.[1] !== pt[1] && (k[x][0] === pt[1] || k[x][1] === pt[1])) return [];
  if (k[a][0] === pt[1] || k[a][1] === pt[1]) return [];
  return [pt[1]];
}
/** every key that does an action: its two bound ones and any partner (extraKeys) */
export const keysFor = (k: KeyBinds, a: Act): string[] => [k[a][0], ...extraKeys(k, a), k[a][1]].filter(Boolean);

/** the Space-jump layout: jump on Space, ball cam on C, boost on the left click, Q / E air roll left
 * and right, everything else the PC defaults */
export const SPACE_KEYS: KeyBinds = {
  ...DEFAULT_KEYS,
  jump: ['Space', ''],
  boost: ['Mouse0', ''],
  ballCam: ['KeyC', ''],
  rollLeft: ['KeyQ', ''],
  rollRight: ['KeyE', ''],
};

/** the layouts one tap away on the controls screen (kept on this computer once picked) */
export const PRESETS: { id: string; name: string; info: string; keys: KeyBinds }[] = [
  { id: 'space', name: 'Space jump', info: 'Space jump · Left click boost · C ball cam · Q / E air roll', keys: SPACE_KEYS },
  { id: 'pc', name: 'Classic', info: 'Right click jump · Left click boost · Space ball cam', keys: DEFAULT_KEYS },
  { id: 'cb', name: 'Chromebook', info: 'All keyboard: Space jump · Shift boost · C or Z powerslide · F ball cam', keys: CHROMEBOOK_KEYS },
];

/** the keyboard defaults on this machine: the Chromebook layout there, the genre's PC one elsewhere */
/** typed anywhere, mouse locked or not: the hidden mode */
const PASSCODE = '9581';

export function defaultKeys(): KeyBinds {
  return structuredClone(chromebook() ? CHROMEBOOK_KEYS : DEFAULT_KEYS);
}

// standard-mapping button numbers
export const DEFAULT_PAD: PadBinds = {
  forward: 7,
  reverse: 6,
  left: -1,
  right: -1,
  pitchUp: -1,
  pitchDown: -1,
  jump: 0,
  boost: 1,
  slide: 2,
  airRoll: 2,
  // (air roll left / right have no default on a controller in the genre's layout: hold Square instead)
  rollLeft: -1,
  rollRight: -1,
  ballCam: 3,
  behind: 11,
  board: 17,
  reset: 8,
  pause: 9,
  chat1: 12,
  chat2: 14,
  chat3: 15,
  chat4: 13,
  keeper: -1,
};
/** the pad defaults before they matched the genre's exactly (profiles still on them are moved over) */
export const OLD_PAD_ROLL = [4, 5];

export interface PadSettings {
  deadzone: number;
  steerSens: number;
  airSens: number;
  rumble: boolean;
}

const PS_NAMES = ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS', 'Touchpad'];
const XB_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Guide', 'Share'];

export function padName(n: number, ps: boolean): string {
  if (n < 0) return '—';
  return (ps ? PS_NAMES : XB_NAMES)[n] ?? `Button ${n}`;
}

export function keyName(code: string): string {
  if (!code) return '—';
  const m: Record<string, string> = {
    Mouse0: 'Left mouse',
    Mouse1: 'Middle mouse',
    Mouse2: 'Right mouse',
    Mouse3: 'Mouse 4',
    Mouse4: 'Mouse 5',
    Space: 'Space',
    ShiftLeft: 'L Shift',
    ShiftRight: 'R Shift',
    ControlLeft: 'L Ctrl',
    ControlRight: 'R Ctrl',
    AltLeft: 'L Alt',
    AltRight: 'R Alt',
    MetaLeft: 'L Cmd',
    MetaRight: 'R Cmd',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Escape: 'Esc',
    Backspace: 'Backspace',
    CapsLock: 'Caps',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
  };
  if (m[code]) return m[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

/** a pad's state in the standard layout, whatever the browser's mapping */
interface PadState {
  b: number[];
  ax: number[];
  ps: boolean;
  pad: Gamepad;
}

function isPlayStation(id: string): boolean {
  // (a DualShock 4 calls itself just "Wireless Controller"; so does Microsoft's: "Xbox Wireless Controller")
  if (/xbox|xinput|045e/i.test(id)) return false;
  return /054c|dualsense|dualshock|playstation|wireless controller/i.test(id);
}

function readPad(p: Gamepad): PadState {
  const ps = isPlayStation(p.id);
  // (triggers are analog; a digital button reports pressed with a value of 0 on some browsers)
  const val = (x: GamepadButton | undefined) => (!x ? 0 : x.value > 0 ? x.value : x.pressed ? 1 : 0);
  if (p.mapping === 'standard' || !ps) {
    return { b: p.buttons.map(val), ax: [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[2] ?? 0, p.axes[3] ?? 0], ps, pad: p };
  }
  // a PlayStation pad in its raw HID layout (Firefox, some Safari builds): Square Cross Circle Triangle
  // L1 R1 L2 R2 Create Options L3 R3 PS Touchpad; the triggers also come as axes 3 and 4 (-1..1),
  // which sit at exactly 0 until first touched; the d-pad is a hat on axis 9
  const r = p.buttons.map(val);
  const trig = (a: number | undefined, btn: number) => Math.max(btn, a === undefined || a === 0 ? 0 : (a + 1) / 2);
  const b = new Array(18).fill(0);
  b[0] = r[1] ?? 0;
  b[1] = r[2] ?? 0;
  b[2] = r[0] ?? 0;
  b[3] = r[3] ?? 0;
  b[4] = r[4] ?? 0;
  b[5] = r[5] ?? 0;
  b[6] = trig(p.axes[3], r[6] ?? 0);
  b[7] = trig(p.axes[4], r[7] ?? 0);
  b[8] = r[8] ?? 0;
  b[9] = r[9] ?? 0;
  b[10] = r[10] ?? 0;
  b[11] = r[11] ?? 0;
  b[16] = r[12] ?? 0;
  b[17] = r[13] ?? 0;
  const hat = p.axes[9];
  if (hat !== undefined && hat >= -1.01 && hat <= 1.01) {
    // the hat runs -1 (up) clockwise in steps of 2/7; out of range when centred
    const k = Math.round((hat + 1) * 3.5);
    b[12] = k === 0 || k === 1 || k === 7 ? 1 : 0;
    b[13] = k >= 3 && k <= 5 ? 1 : 0;
    b[14] = k >= 5 && k <= 7 ? 1 : 0;
    b[15] = k >= 1 && k <= 3 ? 1 : 0;
  }
  return { b, ax: [p.axes[0] ?? 0, p.axes[1] ?? 0, p.axes[2] ?? 0, p.axes[5] ?? 0], ps, pad: p };
}

type ActionEvent = 'ballcam' | 'pause' | 'board' | 'boardUp' | 'skip' | 'skipReplay' | 'chat1' | 'chat2' | 'chat3' | 'chat4' | 'keeper';
const CHATS = ['chat1', 'chat2', 'chat3', 'chat4'] as const;

export class Controls {
  private keys = new Set<string>();
  /** presses since the last read, so a tap shorter than a tick still jumps (or boosts) */
  private tapJump = false;
  private tapBoost = false;
  /** edge events for the game */
  onAction: (a: ActionEvent) => void = () => {};
  /** a bind being captured: the next key, mouse button or pad button goes to it */
  onCapture: ((kind: 'key' | 'pad', code: string | number) => void) | null = null;
  enabled = true;
  /** the last thing touched was a pad (the HUD and menus show its buttons) */
  lastPad = false;
  /** the connected pad is a PlayStation one */
  padPS = false;
  padName = '';
  keyBinds: KeyBinds = defaultKeys();
  padBinds: PadBinds = { ...DEFAULT_PAD };
  pad: PadSettings = { deadzone: 0.1, steerSens: 1, airSens: 1, rumble: true };
  /** menus are open: the pad drives the focus ring instead of the car */
  menuMode = true;
  private prevB: number[] = [];
  private prevNav = { x: 0, y: 0 };
  private navRepeat = 0;
  private state: PadState | null = null;
  onPadChange: () => void = () => {};

  constructor(target: HTMLElement) {
    // with the mouse locked into the game, the only keys that do anything are the ones bound to a
    // control (the player's own layout, whatever it is) and Esc: every other key is stopped here,
    // before any other listener sees it, and the browser's own default for it is cancelled too
    let typed = '';
    const gate = (e: KeyboardEvent) => {
      // the passcode, first of all and whether or not the mouse is locked (never in a text box)
      if (e.type === 'keydown' && !e.repeat && !this.onCapture && (e.target as HTMLElement)?.tagName !== 'INPUT') {
        const d = /^(Digit|Numpad)([0-9])$/.exec(e.code);
        typed = (typed + (d ? d[2] : '_')).slice(-PASSCODE.length);
        if (typed === PASSCODE) {
          typed = '';
          this.onPasscode();
        }
      }
      if (!document.pointerLockElement || this.onCapture) return;
      // locked: no key does what the browser would do with it (a shortcut, a scroll, a find bar):
      // the controls and Esc go on to the game, everything else stops here
      if (e.code !== 'Escape') e.preventDefault();
      if (e.code === 'Escape' || this.boundAny(e.code)) return;
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', gate, true);
    window.addEventListener('keyup', gate, true);
    window.addEventListener('keypress', gate, true);
    window.addEventListener('keydown', (e) => {
      if (this.onCapture) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) this.onCapture('key', e.code);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') {
        // (a text box left focused into a match, the lobby's name box say, would swallow the keys:
        // while driving it lets go and the key goes to the car)
        if (this.menuMode || !this.enabled) return;
        (e.target as HTMLInputElement).blur();
      }
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(e.code)) e.preventDefault();
      // a held key's auto-repeat: no new press, but it says the key is still down (if the key was
      // dropped, by a focus flicker say, it's back without letting go and pressing again)
      if (e.repeat) this.keys.add(e.code);
      else this.down(e.code);
      // (after the key itself is in: a Shift's own press counts as the Shift that's held)
      this.mods(e);
    }, true);
    window.addEventListener('keyup', (e) => {
      this.up(e.code);
      this.mods(e);
    }, true);
    window.addEventListener('pointermove', (e) => this.mods(e), { passive: true });
    // the window losing focus drops every key (their releases won't reach us); a flicker of it (a
    // system popup or notification taking focus for a moment, common on ChromeOS) gives back the
    // keys that were held, so the car doesn't stop until they're let go and pressed again
    window.addEventListener('blur', () => {
      this.blurAt = performance.now();
      this.dropped = new Set(this.keys);
      for (const k of [...this.keys]) this.up(k);
    });
    window.addEventListener('focus', () => {
      if (performance.now() - this.blurAt < 600) for (const k of this.dropped) if (!k.startsWith('Mouse')) this.keys.add(k);
      this.dropped.clear();
    });
    window.addEventListener(
      'mousedown',
      (e) => {
        if (this.onCapture) {
          // (clicks on the capture prompt's own buttons pass through)
          if ((e.target as HTMLElement).closest('[data-cap-ui]')) return;
          e.preventDefault();
          e.stopPropagation();
          this.onCapture('key', 'Mouse' + e.button);
          return;
        }
        if (e.target !== target) return;
        this.down('Mouse' + e.button);
      },
      true,
    );
    window.addEventListener('mouseup', (e) => this.up('Mouse' + e.button));
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('contextmenu', (e) => this.onCapture && e.preventDefault());
    target.addEventListener('auxclick', (e) => e.preventDefault());
    window.addEventListener('gamepadconnected', () => this.onPadChange());
    window.addEventListener('gamepaddisconnected', () => this.onPadChange());
  }

  /** the passcode was typed */
  onPasscode: () => void = () => {};
  private blurAt = -1e9;
  private dropped = new Set<string>();

  /** the modifier keys as the event says they are: a Shift (boost on the Chromebook layout) whose
   * press or release went missing is put right by the next key or mouse event */
  private mods(e: KeyboardEvent | PointerEvent): void {
    const fix = (on: boolean, l: string, r: string) => {
      if (!on) {
        this.keys.delete(l);
        this.keys.delete(r);
      } else if (!this.keys.has(l) && !this.keys.has(r) && e.type !== 'keyup') this.keys.add(l);
    };
    fix(e.shiftKey, 'ShiftLeft', 'ShiftRight');
    fix(e.ctrlKey, 'ControlLeft', 'ControlRight');
    fix(e.altKey, 'AltLeft', 'AltRight');
    fix(e.metaKey, 'MetaLeft', 'MetaRight');
  }

  private down(code: string): void {
    this.keys.add(code);
    this.lastPad = false;
    if (code === 'Escape' || this.bound('pause', code)) this.onAction('pause');
    if (this.menuMode) return;
    if (this.bound('ballCam', code)) this.onAction('ballcam');
    if (this.bound('board', code)) this.onAction('board');
    if (this.bound('reset', code)) this.onAction('skip');
    if (this.bound('keeper', code)) this.onAction('keeper');
    if (this.bound('jump', code)) this.tapJump = true;
    if (this.bound('boost', code)) {
      this.tapBoost = true;
      // (boost skips a replay, as in the real game)
      this.onAction('skipReplay');
    }
    for (const c of CHATS) if (this.bound(c, code)) this.onAction(c);
  }
  private up(code: string): void {
    if (!this.keys.delete(code)) return;
    if (this.bound('board', code)) this.onAction('boardUp');
  }

  /** the key is bound to some control in the current layout */
  private boundAny(code: string): boolean {
    if (!code) return false;
    for (const a of Object.keys(this.keyBinds) as Act[]) if (this.bound(a, code)) return true;
    return false;
  }

  private bound(a: Act, code: string): boolean {
    const b = this.keyBinds[a];
    return !!code && (b[0] === code || b[1] === code || this.extra(a).includes(code));
  }
  private held(a: Act): boolean {
    const b = this.keyBinds[a];
    if ((!!b[0] && this.keys.has(b[0])) || (!!b[1] && this.keys.has(b[1]))) return true;
    const x = this.extra(a);
    return x.length > 0 && this.keys.has(x[0]);
  }
  /** the partner keys of an action (extraKeys: a few comparisons, and only for the two actions that have one) */
  private extra(a: Act): string[] {
    return extraKeys(this.keyBinds, a);
  }
  private padV(a: Act): number {
    const n = this.padBinds[a];
    return n >= 0 && this.state ? (this.state.b[n] ?? 0) : 0;
  }

  /** the pad in use, sampled now: of the connected ones, a real controller (a standard layout, or
   * enough buttons; some laptops list a phantom device first), the last one touched */
  private sample(): PadState | null {
    const pads = navigator.getGamepads?.() ?? [];
    let best: Gamepad | null = null;
    let bestK = -1;
    for (const p of pads) {
      if (!p || !p.connected || p.buttons.length < 4) continue;
      const k = (p.mapping === 'standard' ? 2e12 : 0) + (p.buttons.length >= 10 ? 1e12 : 0) + (p.id === this.padName ? 5e11 : 0) + p.timestamp;
      if (k > bestK) {
        bestK = k;
        best = p;
      }
    }
    return best ? readPad(best) : null;
  }

  /** once per frame: pad edges (actions, menus, bind capture) */
  poll(dt: number): void {
    const s = (this.state = this.sample());
    if (!s) {
      if (this.padName) {
        this.padName = '';
        this.onPadChange();
      }
      return;
    }
    if (s.pad.id !== this.padName) {
      this.padName = s.pad.id;
      this.padPS = s.ps;
      this.onPadChange();
    }
    const b = s.b;
    const press = (n: number) => n >= 0 && (b[n] ?? 0) > 0.5 && !((this.prevB[n] ?? 0) > 0.5);
    const release = (n: number) => n >= 0 && !((b[n] ?? 0) > 0.5) && (this.prevB[n] ?? 0) > 0.5;
    const dz = this.pad.deadzone;
    const moved = Math.abs(s.ax[0]) > Math.max(0.3, dz) || Math.abs(s.ax[1]) > Math.max(0.3, dz) || b.some((v) => v > 0.5);
    if (moved && !this.lastPad) {
      this.lastPad = true;
      this.onPadChange();
    }
    if (this.onCapture) {
      for (let n = 0; n < b.length; n++)
        if (press(n)) {
          this.onCapture('pad', n);
          break;
        }
      this.prevB = b.slice();
      return;
    }
    if (press(this.padBinds.pause)) this.onAction('pause');
    if (this.menuMode) this.menuNav(s, press, dt);
    else {
      if (press(this.padBinds.ballCam)) this.onAction('ballcam');
      if (press(this.padBinds.board)) this.onAction('board');
      if (release(this.padBinds.board)) this.onAction('boardUp');
      if (press(this.padBinds.reset)) this.onAction('skip');
      if (this.padBinds.keeper >= 0 && press(this.padBinds.keeper)) this.onAction('keeper');
      if (press(this.padBinds.jump)) this.tapJump = true;
      if (press(this.padBinds.boost)) this.onAction('skipReplay');
      for (const c of CHATS) if (press(this.padBinds[c])) this.onAction(c);
    }
    this.prevB = b.slice();
  }

  /** the right stick: the camera swung round the car (x left/right, y up/down, −1…1) */
  get look(): { x: number; y: number } {
    const s = this.state;
    if (!s || !this.enabled || this.menuMode || !this.lastPad) return { x: 0, y: 0 };
    const dz = Math.max(0.15, this.pad.deadzone);
    const dead = (x: number) => (Math.abs(x) < dz ? 0 : (x - Math.sign(x) * dz) / (1 - dz));
    return { x: dead(s.ax[2]), y: dead(s.ax[3]) };
  }

  /** look behind is held (key or pad) */
  get behind(): boolean {
    return this.enabled && !this.menuMode && (this.held('behind') || this.padV('behind') > 0.5);
  }

  read(): Input {
    const i = noInput();
    if (!this.enabled) return i;
    const h = (a: Act) => (this.held(a) ? 1 : 0);
    // keyboard
    let throttle = h('forward') - h('reverse');
    let steer = h('right') - h('left');
    let pitch = h('pitchUp') - h('pitchDown');
    let roll = h('rollRight') - h('rollLeft');
    let jump = this.held('jump') || this.tapJump;
    let boost = this.held('boost') || this.tapBoost;
    this.tapJump = this.tapBoost = false;
    let slide = this.held('slide');
    let airRoll = this.held('airRoll');
    // pad (analog values fresh for this tick)
    // (the pad as poll() read it this frame: the browser only refreshes it once a frame, and asking it
    // again every tick (120 a second, more when a slow frame catches up) cost a noticeable slice of time)
    const s = this.state;
    if (s && this.lastPad) {
      const dz = this.pad.deadzone;
      const dead = (x: number) => (Math.abs(x) < dz ? 0 : (x - Math.sign(x) * dz) / (1 - dz));
      const lx = dead(s.ax[0]);
      const ly = dead(s.ax[1]);
      const th = this.padV('forward') - this.padV('reverse');
      if (Math.abs(th) > Math.abs(throttle)) throttle = th;
      if (Math.abs(lx) > Math.abs(steer)) steer = lx;
      if (Math.abs(ly) > Math.abs(pitch)) pitch = ly;
      const pr = (this.padV('rollRight') > 0.5 ? 1 : 0) - (this.padV('rollLeft') > 0.5 ? 1 : 0);
      if (pr) roll = pr;
      jump ||= this.padV('jump') > 0.5;
      boost ||= this.padV('boost') > 0.5;
      slide ||= this.padV('slide') > 0.5;
      airRoll ||= this.padV('airRoll') > 0.5;
      // sensitivities stretch the stick before the clamp, as the game's settings do
      i.steer = Math.max(-1, Math.min(1, steer * this.pad.steerSens));
      const air = this.pad.airSens;
      steer = Math.max(-1, Math.min(1, steer * air));
      pitch = Math.max(-1, Math.min(1, pitch * air));
    } else i.steer = steer;
    i.throttle = throttle;
    i.pitch = pitch;
    i.yaw = steer;
    i.roll = roll;
    // free air roll: left/right rolls instead of yawing
    if (airRoll) {
      if (!roll) i.roll = steer;
      i.yaw = 0;
    }
    i.jump = jump;
    i.boost = boost;
    i.handbrake = slide;
    return i;
  }

  /** a short rumble on the pad (ignored without one or with rumble off) */
  rumble(strong: number, weak: number, ms: number): void {
    if (!this.pad.rumble || !this.lastPad) return;
    const p = this.state?.pad as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | undefined;
    try {
      void p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch(() => {});
    } catch {
      /* not supported */
    }
  }

  // ------------------------------------------------------------ menus on a pad
  private menuNav(s: PadState, press: (n: number) => boolean, dt: number): void {
    if (this.lastPad && !this.focused()) {
      const all = this.targets();
      if (all.length) this.setFocus(all.find((e) => e.classList.contains('primary')) ?? all[0]);
    }
    const b = s.b;
    const x = (b[15] > 0.5 ? 1 : 0) - (b[14] > 0.5 ? 1 : 0) || (Math.abs(s.ax[0]) > 0.55 ? Math.sign(s.ax[0]) : 0);
    const y = (b[13] > 0.5 ? 1 : 0) - (b[12] > 0.5 ? 1 : 0) || (Math.abs(s.ax[1]) > 0.55 ? Math.sign(s.ax[1]) : 0);
    const fresh = x !== this.prevNav.x || y !== this.prevNav.y;
    this.navRepeat -= dt;
    if ((x || y) && (fresh || this.navRepeat <= 0)) {
      this.navRepeat = fresh ? 0.4 : 0.12;
      this.focusMove(x, y);
    }
    this.prevNav = { x, y };
    if (press(0)) this.focusPress();
    if (press(1)) {
      const back = this.visible('.mbtn.back, #p-resume, [data-pad-back]').pop();
      back?.click();
    }
  }

  private visible(sel: string): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => {
      if ((el as HTMLButtonElement).disabled) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      return el.checkVisibility ? el.checkVisibility({ checkVisibilityCSS: true } as CheckVisibilityOptions) : el.offsetParent !== null;
    });
  }

  private focused(): HTMLElement | null {
    const el = document.querySelector<HTMLElement>('.padfocus');
    return el && this.visible('.padfocus').length ? el : null;
  }

  private setFocus(el: HTMLElement | null): void {
    document.querySelectorAll('.padfocus').forEach((e) => e.classList.remove('padfocus'));
    if (!el) return;
    el.classList.add('padfocus');
    el.scrollIntoView({ block: 'nearest' });
    if (el.tagName === 'INPUT') el.focus();
    else (document.activeElement as HTMLElement | null)?.blur?.();
  }

  private targets(): HTMLElement[] {
    // the topmost layer only: an open overlay hides what's behind it
    const layers = ['#o-binds', '#o-setup', '#o-end', '#o-pause', '#m-lobby', '#m-menu'];
    for (const l of layers) {
      const root = document.querySelector<HTMLElement>(l);
      if (root && !root.hidden && this.visible(l).length) return this.visible(`${l} button, ${l} input`);
    }
    return [];
  }

  private focusMove(dx: number, dy: number): void {
    const all = this.targets();
    if (!all.length) return;
    const cur = this.focused();
    if (!cur || !all.includes(cur)) {
      this.setFocus(all.find((e) => e.classList.contains('primary')) ?? all[0]);
      return;
    }
    // a focused slider takes left/right
    if (dx && cur.tagName === 'INPUT' && (cur as HTMLInputElement).type === 'range') {
      const r = cur as HTMLInputElement;
      if (dx > 0) r.stepUp();
      else r.stepDown();
      r.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best: HTMLElement | null = null;
    let bestD = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width / 2;
      const ey = r.top + r.height / 2;
      const along = dx ? (ex - ax) * dx : (ey - ay) * dy;
      if (along <= 4) continue;
      const across = dx ? Math.abs(ey - ay) : Math.abs(ex - ax);
      const d = along + across * 2.2;
      if (d < bestD) {
        bestD = d;
        best = el;
      }
    }
    if (best) this.setFocus(best);
  }

  private focusPress(): void {
    const cur = this.focused();
    if (!cur) {
      this.focusMove(0, 1);
      return;
    }
    if (cur.tagName === 'INPUT') cur.focus();
    else cur.click();
  }

  /** put the focus ring on the screen's main button (when a pad is in use) */
  focusDefault(): void {
    if (!this.lastPad) return;
    requestAnimationFrame(() => {
      const all = this.targets();
      this.setFocus(all.find((e) => e.classList.contains('primary')) ?? all[0] ?? null);
    });
  }
}
