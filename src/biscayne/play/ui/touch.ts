import { ICON } from './kit';
import { icon } from './icons';
import { sheet } from './skin';
import { el } from './style';
/** Buttons for tablets, dark glass with white signs like the prompts; they come up at the first touch */
const CSS = `
.bb-touch{display:none;position:absolute;inset:0;pointer-events:none} .bb-touch.on{display:block} #ui .bb-touch button{position:absolute;pointer-events:auto;background:rgba(30,28,42,.46);border:1.500px solid rgba(255,255,255,.55);border-radius:50%;display:grid;place-items:center;color:#fff;font:700 19px/1 var(--head);letter-spacing:.03em;text-transform:uppercase;touch-action:none;transition:background .1s,transform .1s} #ui .bb-touch button.held{background:rgba(240,124,176,.86);border-color:#fff;color:#17131c;transform:scale(.95)} .bb-touch svg{width:46%;height:46%}
.bb-touch .st{left:max(24px,env(safe-area-inset-left));bottom:28px;width:104px;height:104px} .bb-touch .st.r{left:calc(max(24px,env(safe-area-inset-left)) + 118px)} .bb-touch .go{right:max(24px,env(safe-area-inset-right));bottom:28px;width:118px;height:118px} .bb-touch .br{right:calc(max(24px,env(safe-area-inset-right)) + 130px);bottom:28px;width:92px;height:92px} .bb-touch .hb{right:calc(max(24px,env(safe-area-inset-right)) + 104px);bottom:134px;width:74px;height:74px;font-size:16px}
.bb-touch .cam,.bb-touch .mp,.bb-touch .ps{top:max(16px,env(safe-area-inset-top));width:52px;height:52px} .bb-touch .ps{left:max(24px,env(safe-area-inset-left))} .bb-touch .mp{left:calc(max(24px,env(safe-area-inset-left)) + 64px)} .bb-touch .cam{left:calc(max(24px,env(safe-area-inset-left)) + 128px)}
`;
const TURN = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`, MENU = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>';
export function touchPads(p: any, into: Element) {
  sheet('touch', CSS); const T = p.keys.touch, root = el('div', 'bb-touch', '', into), hud = into.querySelector('.bb-hud'); let l = 0, r = 0; const hold = (cls: string, text: string, name: string, set: (on: boolean) => void) => { const b = el('button', cls, text, root); b.setAttribute('aria-label', name); const f = (on: boolean) => (e: PointerEvent) => { e.preventDefault(); b.classList.toggle('held', on); if (on) b.setPointerCapture(e.pointerId); set(on); }; b.onpointerdown = f(true); b.onpointerup = b.onpointercancel = f(false); };
  // thumbs press or do not press, like keys: the hands in between make it gradual
  hold('st', TURN('M16 4 5 12l11 8z'), 'Left', (on) => { l = on ? 1 : 0; T.want = r - l; }); hold('st r', TURN('M8 4l11 8-11 8z'), 'Right', (on) => { r = on ? 1 : 0; T.want = r - l; }); hold('go', 'Go', 'Go', (on) => { T.throttle = on ? 1 : 0; }); hold('br', 'Brake', 'Brake', (on) => { T.brake = on ? 1 : 0; }); hold('hb', 'Slide', 'Handbrake', (on) => { T.hand = on ? 1 : 0; });
  const tap = (cls: string, sign: string, name: string, a: string) => { const b = el('button', cls, sign, root); b.setAttribute('aria-label', name); b.onclick = () => p.keys.push(a); }; tap('ps', MENU, 'Menu', 'back'); tap('mp', ICON.map, 'Map', 'map'); tap('cam', ICON.photo, 'Next camera', 'camera'); tap('tel', icon('phone'), 'Phone', 'phone');
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !T.on) { T.on = true; hud?.classList.add('bb-touched'); } });
  return { update(dt: number) { root.classList.toggle('on', T.on && p.screen === 'drive'); const w = T.want ?? 0; T.steer += Math.max(-dt * 3.2, Math.min(dt * 3.2, w - T.steer)); } };
}
