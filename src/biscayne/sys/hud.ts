import type { Ctx, System } from '../ctx';
import { BigMap } from '../play/ui/bigmap';
import { Chart } from '../play/ui/chart';
import { Glass } from '../play/ui/drive';
import { Menus } from '../play/ui/menus';
import { el, style } from '../play/ui/style';
import { sheet } from '../play/ui/skin';
import { Phone } from '../play/ui/phone';
import { Radio } from '../play/ui/radio';
import { touchPads } from '../play/ui/touch';
/** Everything flat: title, garage, settings, map, photo mode and the instruments (play/ui/*). It draws what sys/player.ts says and hands clicks back to it */
let glass: Glass, phone: Phone, radio: Radio, menus: Menus, map: BigMap, pads: { update(dt: number): void }, black: HTMLElement, p: any, c: Ctx, last = 0, was = '', off = false, ms = 0;
export default {
  name: 'hud',
  async init(ctx) {
    c = ctx; p = c.sys.player; if (!p) return; if (c.q.has('cam') || c.q.get('hud') === '0') off = true; style(); sheet('base', ''); const ui = document.getElementById('ui')!; const chart = new Chart(p.city); glass = new Glass(c, p, chart, ui); pads = touchPads(p, ui); map = new BigMap(c, p, chart, ui); p.phone = phone = new Phone(c, p, ui); p.radio = radio = new Radio(c, p, ui); menus = new Menus(c, p, ui); black = el('div', 'bb-black', '', ui); await document.fonts?.load('700 20px "Barlow Condensed"').catch(() => {});
    // the loading picture goes when the first real frames are on the screen
    const l = c.sys.loading as HTMLElement | undefined, t0 = performance.now(), gone = () => { if (document.body.dataset.ready || performance.now() - t0 > 12000) { p.fade = 0; p.title.start(p.screen !== 'title'); l?.classList.add('off'); setTimeout(() => l?.remove(), 1000); this_started(); } else setTimeout(gone, 60); }; gone();
  },
  update() {
    if (!p) return; const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now; if (off) { (document.getElementById('ui')!).style.display = 'none'; return; } if (p.screen !== was) { was = p.screen; menus.show(was); map.root.classList.toggle('on', was === 'map'); (map.root as any).inert = was !== 'map'; if (was === 'map') map.open(); if (was === 'drive') (document.activeElement as HTMLElement)?.blur?.(); }
    glass.update(dt); phone.update(dt); radio.update(dt); menus.update(); pads.update(dt); if (was === 'map') map.update(dt); const o = p.fade.toFixed(2); if (black.style.opacity !== o) black.style.opacity = o; ms = ms * .95 + (performance.now() - now) * .05;
  },
  stats: () => ({ ms: +ms.toFixed(2), screen: was }),
} satisfies System;
function this_started() { c.emit('started'); }
