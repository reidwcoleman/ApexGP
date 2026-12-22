import { chromebook } from '../core/chromebook.ts';
import { PLANS } from './building.ts';
import { saved } from './hud.ts';
import { LOW } from './look.ts';

const bar = document.getElementById('lbar')!, load = document.getElementById('loading')!, step = document.getElementById('lstep')!;
const q = new URLSearchParams(location.search), plan = q.get('map') ?? saved.get('map', 'tannery'), tier = Number(saved.get('tier', chromebook() ? '0' : '2'));
// (before anything that draws is made: low is another way of drawing)
LOW.on = tier === 0;
Promise.all([import('./play.ts'), import('./stage.ts')]).then(async ([{ Play, START }, { Stage }]) => {
  START.tier = tier;
  START.plan = PLANS.find((p) => p.id === plan)?.id ?? 'tannery';
  const stage = new Stage(document.getElementById('gl') as HTMLCanvasElement), play = new Play(stage);
  await play.load((f) => (bar.style.transform = `scaleX(${f})`));
  load.classList.add('done');
  (window as unknown as { __kp: unknown }).__kp = { stage, play };
  const j = q.get('join');
  if (j && /^[a-z0-9]{4}$/i.test(j)) play.join(j);
}).catch((e: Error) => { console.error(e); step.textContent = `Couldn't load the game (${e.message}). Reload the page to try again.`; });
