import { key, sheet } from './skin';
import { el } from './style';
/** A short list to choose from while the game goes on behind it: when to wake up, what to wear, what to have done to the house. Arrows or W and S, Enter or E; the mouse; pad: cross and A. Escape or B closes it */
export interface Item { text: string; /** at the right: a price, "now" */ right?: string; off?: boolean; go(): void; /** it stays open afterwards (a price list) */ stay?: boolean }
const CSS = `
.c-box{position:absolute;right:calc(120 * var(--u));top:50%;transform:translateY(-50%);width:calc(460 * var(--u));padding:calc(26 * var(--u)) calc(28 * var(--u)) calc(22 * var(--u));background:linear-gradient(100deg,rgba(38,34,52,.94),rgba(44,40,58,.9));color:var(--white);font:400 calc(25 * var(--u))/1.2 var(--text);opacity:0;visibility:hidden;transition:opacity .18s,visibility .18s;z-index:6} .c-box.on{opacity:1;visibility:visible;pointer-events:auto}
.c-box h2{margin:0 0 calc(4 * var(--u));font:800 calc(50 * var(--u))/1 var(--head);letter-spacing:.01em;text-transform:uppercase} .c-box p{margin:0 0 calc(18 * var(--u));color:var(--dim2);font-size:calc(21 * var(--u))} .c-box p:empty{display:none}
#ui .c-box button{display:flex;justify-content:space-between;align-items:center;gap:calc(16 * var(--u));width:100%;min-height:calc(56 * var(--u));padding:0 calc(16 * var(--u));background:none;border:0;border-radius:0;color:inherit;font:inherit;text-align:left;position:relative;cursor:pointer} .c-box button::after{content:'';position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,rgba(255,255,255,.26),transparent 96%)} #ui .c-box button.at{background:linear-gradient(100deg,#fff,#f4f4f5 52%,rgba(255,255,255,.5));color:#111} .c-box button span:last-child{font-variant-numeric:tabular-nums;opacity:.75;white-space:nowrap} .c-box button.off{opacity:.45}
.c-foot{display:flex;gap:calc(22 * var(--u));margin-top:calc(18 * var(--u));font-size:calc(20 * var(--u))} .c-foot span{display:inline-flex;align-items:center;gap:calc(9 * var(--u))}
`;
export class Choice {
  up = false; private root: HTMLElement | null = null; private items: Item[] = []; private at = 0; private shut: (() => void) | null = null; private stick = 0; private since = 0;
  constructor(private p: any) {
    addEventListener('keydown', (e) => { if (!this.up || e.metaKey || e.ctrlKey) return; const c = e.code, k = /^(ArrowUp|KeyW)$/.test(c) ? -1 : /^(ArrowDown|KeyS)$/.test(c) ? 1 : 0; if (!k && !/^(Enter|KeyE|Space|Escape|Backspace|Digit\d)$/.test(c)) return; e.preventDefault(); e.stopImmediatePropagation(); if (k) this.move(k); else if (e.repeat || performance.now() - this.since < 180) return; else if (/^Digit/.test(c)) { const i = Number(c.slice(5)) - 1; if (this.items[i]) { this.at = i; this.mark(); this.take(); } } else if (c === 'Escape' || c === 'Backspace') this.close(); else this.take(); }, { capture: true });
    p.keys.first.push((a: string) => { if (!this.up) return false; if (p.keys.kind === 'pad') { if (a === 'enter' || a === 'use') this.take(); else if (a === 'back') this.close(); else if (a === 'phone') this.move(-1); } else if (a === 'back') this.close(); return true; });
  }
  open(title: string, sub: string, items: Item[], shut?: () => void) {
    sheet('choice', CSS); this.root ??= el('div', 'c-box', '', document.getElementById('ui')!); const R = this.root; R.setAttribute('role', 'dialog'); R.setAttribute('aria-label', title); R.innerHTML = '<h2></h2><p></p><div></div><div class="c-foot"></div>'; R.children[0].textContent = title; R.children[1].textContent = sub; this.items = items; this.shut = shut ?? null; this.at = Math.max(0, items.findIndex((i) => !i.off));
    items.forEach((it, i) => { const b = el('button', it.off ? 'off' : '', '<span></span><span></span>', R.children[2] as Element); b.tabIndex = -1; b.children[0].textContent = it.text; b.children[1].textContent = it.right ?? ''; b.onpointermove = () => { if (this.at !== i) { this.at = i; this.mark(); } }; b.onclick = () => { this.at = i; this.mark(); this.take(); }; }); const pad = this.p.keys.kind === 'pad'; R.children[3].innerHTML = `<span>Choose${key(pad ? 'A' : 'E')}</span><span>Leave it${key(pad ? 'B' : 'Esc')}</span>`; this.mark(); R.classList.add('on'); this.up = true; this.since = performance.now(); this.p.keys.catchable = false; this.p.keys.free?.();
  }
  private move(d: number) { this.at = (this.at + d + this.items.length) % this.items.length; this.mark(); this.p.phone?.ping?.(false); }
  private mark() { this.root!.querySelectorAll('button').forEach((b, i) => b.classList.toggle('at', i === this.at)); }
  private take() { const i = this.items[this.at]; if (!i || i.off) return; if (!i.stay) this.close(); i.go(); }
  close() { if (!this.up) return; this.up = false; this.root?.classList.remove('on'); this.p.keys.down.clear(); const f = this.shut; this.shut = null; f?.(); }
  /** the cross and the stick of a pad */
  update() { if (!this.up) return; if (this.p.screen !== 'drive') { this.close(); return; } const g = this.p.keys.pad as Gamepad | null; if (!g) return; const y = (g.buttons[13]?.pressed ? 1 : 0) + (Math.abs(g.axes[1]) > .6 ? Math.sign(g.axes[1]) : 0), n = performance.now(); if (!y) this.stick = 0; else if (n > this.stick) { this.stick = n + (this.stick ? 160 : 330); this.move(Math.sign(y)); } }
}
