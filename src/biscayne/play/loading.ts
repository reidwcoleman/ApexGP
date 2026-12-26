import type { Ctx } from '../ctx';
import { style } from './ui/style';
/** The first thing seen: the name, and a line that fills as the city arrives. sys/hud.ts takes it away when the picture is live */
const WEIGHT: Record<string, number> = { ground: 3, water: .5, buildings: 3, props: 2, cars: 2, people: 2, traffic: .5, crowd: .5, player: 1, audio: .3, hud: .2 };
export function start(c: Ctx) {
  style(); const ui = document.getElementById('ui')!, el = document.createElement('div'); el.className = 'bb-load'; el.innerHTML = '<div class="bb-load-in"><div class="bb-brows"><i></i><i></i><i></i></div><h1>Biscayne</h1><div class="bb-load-bar"><i></i></div><p>Opening Miami</p></div>'; ui.append(el); const bar = el.querySelector<HTMLElement>('.bb-load-bar i')!, p = el.querySelector('p')!; let most = 0;
  const say: Record<string, string> = { ground: 'Laying the streets', buildings: 'Raising the towers', props: 'Planting the palms', cars: 'Warming the engine', people: 'Waking the city', player: 'Almost there' };
  c.on('progress', (g: Record<string, number>) => { let sum = 0, all = 0; for (const [k, w] of Object.entries(WEIGHT)) { all += w; const d = g['part:' + k] ? 1 : Math.min(.95, g[k] ?? 0); sum += w * d; if (d > 0 && d < 1 && say[k]) p.textContent = say[k]; } most = Math.max(most, sum / all); bar.style.transform = `scaleX(${most})`; });
  (c.sys as any).loading = el;
}
