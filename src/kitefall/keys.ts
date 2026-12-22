import { prefs, savePrefs } from './game.ts';

/**
 * What each key does. The defaults are the layout people already know from building battle royales on a PC;
 * any of them can be changed in Controls, and only the changes are kept.
 */
export type Do =
  | 'fore' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'crouch' | 'auto'
  | 'use' | 'reload' | 'axe' | 's1' | 's2' | 's3' | 's4' | 's5'
  | 'build' | 'wall' | 'floor' | 'ramp' | 'cone' | 'edit' | 'turn' | 'mend'
  | 'bag' | 'map' | 'emote' | 'ping' | 'trap';
/** what it's called, its key, and a second key that always works too */
const A: Record<Do, [string, string, string?]> = {
  fore: ['Forward', 'KeyW', 'ArrowUp'], left: ['Left', 'KeyA', 'ArrowLeft'], back: ['Back', 'KeyS', 'ArrowDown'], right: ['Right', 'KeyD', 'ArrowRight'],
  jump: ['Jump, climb, open kite', 'Space'], sprint: ['Sprint', 'ShiftLeft', 'ShiftRight'], crouch: ['Crouch (tap), slide (hold)', 'ControlLeft', 'ControlRight'], auto: ['Auto run', 'Equal', 'NumLock'],
  use: ['Use, open, pick up', 'KeyE'], reload: ['Reload', 'KeyR'], axe: ['Axe in hand', 'KeyF'],
  s1: ['Slot 1', 'Digit1'], s2: ['Slot 2', 'Digit2'], s3: ['Slot 3', 'Digit3'], s4: ['Slot 4', 'Digit4'], s5: ['Slot 5', 'Digit5'],
  build: ['Building or weapons', 'KeyQ'], wall: ['Wall', 'KeyZ'], floor: ['Floor', 'KeyX'], ramp: ['Stairs', 'KeyC'], cone: ['Roof', 'KeyV'],
  edit: ['Edit', 'KeyG'], turn: ['Rotate', 'KeyR'], mend: ['Repair', 'KeyH'],
  bag: ['Inventory', 'Tab', 'KeyI'], map: ['Map', 'KeyM'], emote: ['Emote', 'KeyB'], ping: ['Place marker', ''], trap: ['Trap in hand', 'KeyT'],
};
/** how the Controls page sets them out; a name with no action belongs to the mouse */
export const GROUPS: [string, (Do | [string, string])[]][] = [
  ['Movement', ['fore', 'left', 'back', 'right', 'jump', 'sprint', 'crouch', 'auto']],
  ['Combat and more', [['Fire', 'Left click'], ['Aim', 'Right click'], 'reload', 'use', 'axe', ['Next, last slot', 'Wheel'], 'bag', 'map', 'emote', ['Place marker', 'Middle click'], ['Pause', 'Esc']]],
  ['Building', ['build', 'wall', 'floor', 'ramp', 'cone', 'trap', ['Place', 'Left click'], ['Change material', 'Right click'], 'turn', 'edit', ['Pick edit tiles', 'Left click'], ['Reset edit', 'Right click'], 'mend']],
  ['Slots', ['s1', 's2', 's3', 's4', 's5']],
  ['Cars', [['Get in, get out', 'E'], ['Drive, steer', 'W A S D'], ['Boost', 'Shift'], ['Handbrake', 'Space'], ['Change seat', 'Ctrl'], ['Shoot from a seat', 'Left click']]],
];
export const title = (d: Do) => A[d][0];
const main = (d: Do) => prefs.keys?.[d] ?? A[d][1];
/** every key that does this now: a second key steps aside if it has been given another job */
export function codes(d: Do): string[] {
  const m = main(d), two = A[d][2], out = m ? [m] : [];
  if (two && !Object.entries(prefs.keys ?? {}).some(([k, c]) => c === two && k !== d)) out.push(two);
  return out;
}
const NAME: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', Equal: '=', Minus: '-', Backquote: '`', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Backspace', Enter: 'Enter', Tab: 'Tab' };
export const keyName = (c: string) => NAME[c] ?? c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
export const key = (d: Do) => keyName(main(d)) || 'Not set';
export const cap = (d: Do) => `<span class="key">${key(d)}</span>`;
/** which jobs may share a key: turning a piece and loading a gun never happen at once */
const APART: Do[][] = [['turn', 'reload']];
export function bind(d: Do, code: string) {
  const K = { ...(prefs.keys ?? {}) }, was = main(d);
  // whatever had that key takes this one's old key in exchange
  for (const o of Object.keys(A) as Do[]) if (o !== d && main(o) === code && !APART.some((p) => p.includes(o) && p.includes(d))) K[o] = was;
  K[d] = code;
  for (const o of Object.keys(K) as Do[]) if (K[o] === A[o][1]) delete K[o];
  prefs.keys = K;
  savePrefs();
}
export const standard = () => { prefs.keys = {}; savePrefs(); };
