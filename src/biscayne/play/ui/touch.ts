import { el } from './style';
/** Big buttons for tablets; they come up at the first touch */
export function touchPads(p: any, into: Element) {
  const T = p.keys.touch, root = el('div', 'bb-touch', '', into), hud = into.querySelector('.bb-hud'); let l = 0, r = 0; const hold = (cls: string, text: string, set: (on: boolean) => void) => { const b = el('button', cls, text, root); const f = (on: boolean) => (e: PointerEvent) => { e.preventDefault(); b.classList.toggle('held', on); if (on) b.setPointerCapture(e.pointerId); set(on); }; b.onpointerdown = f(true); b.onpointerup = b.onpointercancel = f(false); };
  // thumbs press or do not press, like keys: the hands in between make it gradual
  hold('st', '◀\uFE0E', (on) => { l = on ? 1 : 0; T.want = r - l; }); hold('st r', '▶\uFE0E', (on) => { r = on ? 1 : 0; T.want = r - l; }); hold('go', 'Go', (on) => { T.throttle = on ? 1 : 0; }); hold('br', 'Brake', (on) => { T.brake = on ? 1 : 0; }); hold('hb', 'Slide', (on) => { T.hand = on ? 1 : 0; }); const tap = (cls: string, text: string, a: string) => { const b = el('button', cls, text, root); b.onclick = () => p.keys.push(a); }; tap('cam', 'Camera', 'camera'); tap('mp', 'Map', 'map'); tap('ps', 'Menu', 'back');
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !T.on) { T.on = true; hud?.classList.add('bb-touched'); } });
  return { update(dt: number) { root.classList.toggle('on', T.on && p.screen === 'drive'); const w = T.want ?? 0; T.steer += Math.max(-dt * 3.2, Math.min(dt * 3.2, w - T.steer)); } };
}
