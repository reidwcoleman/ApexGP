/** Keys, gamepad and touch as one set of wishes. Held things are read every frame; presses come once through `pressed()` */
export type Act = 'camera' | 'horn' | 'lights' | 'flash' | 'reset' | 'photo' | 'time' | 'map' | 'up' | 'down' | 'back' | 'radio' | 'enter' | 'hud' | 'weather';
export interface Held { steer: number; throttle: number; brake: number; hand: number; horn: boolean; behind: boolean; /** real sticks and pedals: already gradual */ stick: boolean; lookX: number; lookY: number; /** for flying: x, up, ahead */ fly: [number, number, number]; fast: boolean }
const KEYS: Record<string, Act> = { KeyC: 'camera', KeyL: 'lights', KeyR: 'reset', KeyF: 'photo', KeyT: 'time', KeyM: 'map', KeyE: 'up', KeyQ: 'down', Escape: 'back', KeyN: 'radio', Enter: 'enter', KeyU: 'hud', KeyG: 'weather' };
/** standard gamepad buttons */
const PAD: [number, Act][] = [[3, 'camera'], [2, 'down'], [1, 'up'], [12, 'lights'], [13, 'radio'], [14, 'time'], [15, 'photo'], [8, 'map'], [9, 'back'], [11, 'reset'], [0, 'enter']];
export class Controls {
  down = new Set<string>(); private queue: Act[] = []; private was: boolean[] = []; pad: Gamepad | null = null; /** what was used last */ kind: 'keys' | 'pad' | 'touch' = 'keys'; touch = { on: false, steer: 0, throttle: 0, brake: 0, hand: 0, horn: false };
  /** mouse: dragging turns the view */ mx = 0; my = 0; wheel = 0; drag = false;
  constructor(canvas: HTMLElement) {
    addEventListener('keydown', (e) => { if (this.typing(e)) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (!e.repeat && !e.metaKey && !e.ctrlKey) { this.down.add(e.code); this.kind = 'keys'; const a = KEYS[e.code]; if (a) this.queue.push(a); } });
    addEventListener('keyup', (e) => { this.down.delete(e.code); }); addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.kind = 'touch'; this.drag = true; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointerup', () => { this.drag = false; }); canvas.addEventListener('pointercancel', () => { this.drag = false; });
    canvas.addEventListener('pointermove', (e) => { if (this.drag) { this.mx += e.movementX; this.my += e.movementY; } }); canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 60); }, { passive: true }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('gamepadconnected', () => { this.kind = 'pad'; });
  }
  private typing(e: Event) { const t = e.target as HTMLElement; return t instanceof HTMLInputElement && t.type !== 'range' || t instanceof HTMLTextAreaElement; }
  push(a: Act) { this.queue.push(a); }
  /** what was pressed since last time */ pressed(): Act[] { const q = this.queue; this.queue = []; return q; }
  read(): Held {
    const k = (...c: string[]) => c.some((x) => this.down.has(x)), h: Held = { steer: (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0), throttle: k('KeyW', 'ArrowUp') ? 1 : 0, brake: k('KeyS', 'ArrowDown') ? 1 : 0, hand: k('Space') ? 1 : 0, horn: k('KeyH'), behind: k('KeyV'), stick: false, lookX: 0, lookY: 0, fly: [(k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0), (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0), (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0)], fast: k('ShiftLeft', 'ShiftRight') };
    this.pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.mapping === 'standard') ?? null; const p = this.pad; if (p) {
      const dead = (v: number, d = .09) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d), sx = dead(p.axes[0]), rt = p.buttons[7].value, lt = p.buttons[6].value; if (Math.abs(sx) + rt + lt > .05) this.kind = 'pad'; if (this.kind === 'pad') { if (!h.steer) { h.steer = Math.sign(sx) * Math.abs(sx) ** 1.5; h.stick = true; } h.throttle = Math.max(h.throttle, rt); h.brake = Math.max(h.brake, lt); }
      if (p.buttons[0].pressed) h.hand = 1; if (p.buttons[10]?.pressed) h.horn = true; if (p.buttons[5]?.pressed) h.behind = true; h.lookX = dead(p.axes[2]); h.lookY = dead(p.axes[3]); h.fly[0] += sx; h.fly[2] -= dead(p.axes[1]); h.fly[1] += rt - lt; PAD.forEach(([b, a]) => { const on = !!p.buttons[b]?.pressed; if (on && !this.was[b]) this.queue.push(a); this.was[b] = on; }); }
    const t = this.touch; if (t.on && (t.steer || t.throttle || t.brake || t.hand || t.horn)) { h.steer = t.steer; h.throttle = t.throttle; h.brake = t.brake; h.hand = t.hand; h.horn ||= t.horn; h.stick = true; this.kind = 'touch'; }
    return h;
  }
  /** strong = the heavy motor, weak = the fine one, 0..1 */
  rumble(strong: number, weak: number, ms = 60) { const v = (this.pad as any)?.vibrationActuator; if (v && this.kind === 'pad') v.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch?.(() => {}); }
}
