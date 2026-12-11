/** keyboard + mouse (pointer lock) + gamepad, read as actions */
export class Input {
  readonly keys = new Set<string>();
  private pressed = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  buttons = 0;
  private clicked = 0;
  locked = false;
  /** virtual keys for tests (?test=...) */
  readonly virtual = new Set<string>();

  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      // typing in a box (the chat): not for the game
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('gamepadconnected', () => (this.padded = true));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    el.addEventListener('mousedown', (e) => {
      this.buttons |= 1 << e.button;
      this.clicked |= 1 << e.button;
      if (!this.locked && e.button === 0) {
        try {
          void (el.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => undefined);
        } catch {
          /* not allowed right now */
        }
      }
    });
    addEventListener('mouseup', (e) => (this.buttons &= ~(1 << e.button)));
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    addEventListener('wheel', (e) => (this.wheel += Math.sign(e.deltaY)), { passive: true });
    document.addEventListener('pointerlockchange', () => (this.locked = document.pointerLockElement === el));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(code: string) {
    return this.keys.has(code) || this.virtual.has(code);
  }
  /** pressed since the last endFrame */
  hit(code: string) {
    return this.pressed.has(code);
  }
  press(code: string) {
    this.pressed.add(code);
  }
  mouse(b: number) {
    return (this.buttons & (1 << b)) !== 0 || this.virtual.has('Mouse' + b);
  }
  click(b: number) {
    return (this.clicked & (1 << b)) !== 0;
  }

  /** (asking the browser for its gamepads isn't free, and this is read several times a frame: only once one has been
   *  plugged in, and once a frame) */
  private padded = false;
  private padNow: Gamepad | null | undefined = undefined;
  private pad(): Gamepad | null {
    if (!this.padded) return null;
    if (this.padNow === undefined) this.padNow = this.findPad();
    return this.padNow;
  }
  private findPad(): Gamepad | null {
    const ps = navigator.getGamepads?.() ?? [];
    for (const p of ps) if (p && p.connected) return p;
    return null;
  }

  /** -1..1 axes */
  get moveX() {
    const p = this.pad();
    const k = (this.down('KeyD') || this.down('ArrowRight') ? 1 : 0) - (this.down('KeyA') || this.down('ArrowLeft') ? 1 : 0);
    return k || (p && Math.abs(p.axes[0]) > 0.15 ? p.axes[0] : 0);
  }
  get moveY() {
    const p = this.pad();
    const k = (this.down('KeyW') || this.down('ArrowUp') ? 1 : 0) - (this.down('KeyS') || this.down('ArrowDown') ? 1 : 0);
    return k || (p && Math.abs(p.axes[1]) > 0.15 ? -p.axes[1] : 0);
  }
  get throttle() {
    const p = this.pad();
    return Math.max(this.down('KeyW') || this.down('ArrowUp') ? 1 : 0, p ? p.buttons[7]?.value ?? 0 : 0);
  }
  get brake() {
    const p = this.pad();
    return Math.max(this.down('KeyS') || this.down('ArrowDown') ? 1 : 0, p ? p.buttons[6]?.value ?? 0 : 0);
  }
  get steer() {
    const p = this.pad();
    const k = (this.down('KeyA') || this.down('ArrowLeft') ? 1 : 0) - (this.down('KeyD') || this.down('ArrowRight') ? 1 : 0);
    return k || (p && Math.abs(p.axes[0]) > 0.12 ? -p.axes[0] : 0);
  }
  get lookX() {
    const p = this.pad();
    return p && Math.abs(p.axes[2]) > 0.15 ? p.axes[2] : 0;
  }
  get lookY() {
    const p = this.pad();
    return p && Math.abs(p.axes[3]) > 0.15 ? p.axes[3] : 0;
  }

  endFrame() {
    this.padNow = undefined;
    this.pressed.clear();
    this.clicked = 0;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
  }
}
