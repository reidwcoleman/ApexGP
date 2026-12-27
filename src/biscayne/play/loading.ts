import { ROOT } from '../bx';
import type { Ctx } from '../ctx';
import { saved } from './save';
import { meter } from '../packs';
import { style } from './ui/style';
/** The first thing seen: Ocean Drive as the title's flight finds it (ui/first.webp, a picture of the game itself, made by tools/biscayne/first_picture.sh), with the name where the title has it. The light comes up as the city arrives,
 *  then the still picture turns into the live one. sys/hud.ts takes it away when that is on the screen */
const WEIGHT: Record<string, number> = { ground: 3, water: .5, buildings: 2.5, props: 1.5, cars: 2, people: 3, traffic: .3, crowd: .3, player: 1, audio: .1, hud: .3 }, /** so many programs the graphics chip needs for the first picture (count them with tools/biscayne/programs.mjs): on a first visit they take longest of all */ PROGRAMS = 108;
const SAY: [string, string][] = [['ground', 'Laying the streets'], ['buildings', 'Raising the towers'], ['props', 'Planting the palms'], ['cars', 'Parking the cars'], ['people', 'Waking the city'], ['hud', 'Starting the engine']];
export function start(c: Ctx) {
  style(); const ui = document.getElementById('ui')!, el = document.createElement('div'), h = c.q.has('hour') ? Number(c.q.get('hour')) : saved.settings.hour; el.className = 'bb-load'; el.innerHTML = `<img alt="" decoding="async" src="${ROOT}ui/first.webp"><div class="dark"></div><div class="bb-shade"></div><div class="bb-t"><div class="bb-brows"><i></i><i></i><i></i></div></div><h1>Biscayne</h1><div class="in"><div class="bb-load-bar"><i></i></div><p>Opening Miami</p></div>`; ui.append(el);
  const bar = el.querySelector<HTMLElement>('.bb-load-bar i')!, dark = el.querySelector<HTMLElement>('.dark')!, img = el.querySelector('img')!, p = el.querySelector('p')!, /* at night the still picture stays dim */ dim = h > 19 || h < 6.3 ? .72 : .12; img.onload = () => img.classList.add('on'); let most = 0, parts = 0;
  const all = Object.values(WEIGHT).reduce((a, b) => a + b, 0), show = (k: number) => { if (k <= most) return; most = k; bar.style.transform = `scaleX(${most.toFixed(3)})`; dark.style.opacity = (.74 + (dim - .74) * most).toFixed(3); };
  c.on('progress', (g: Record<string, number>) => { let sum = 0; for (const [k, w] of Object.entries(WEIGHT)) sum += w * (g['part:' + k] ? 1 : Math.min(.95, g[k] ?? 0)); parts = sum; const now = SAY.find(([k]) => !g['part:' + k]); if (now && p.textContent !== now[1]) p.textContent = now[1]; mix(); });
  /** what has come over the line, byte for byte; what has been made of it; the programs that are there */ const mix = () => { const s = c.sys.engine?.soon, made = s ? Math.min(1, (s.asked - s.pending - s.waiting) / PROGRAMS) : 1; show(.99 * (.28 * Math.min(1, meter.got / meter.want) + .34 * parts / all + .38 * made)); };
  const watch = setInterval(() => { mix(); if (!el.isConnected || document.body.dataset.ready) { show(1); clearInterval(watch); return; } if (parts > all - .01) p.textContent = 'Switching on the light'; }, 60);
  (c.sys as any).loading = el;
}
