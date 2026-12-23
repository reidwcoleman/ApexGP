import { chromebook } from '../core/chromebook.ts';
import { still, saved } from './hud.ts';
import { LOW } from './look.ts';

const bar = document.getElementById('lbar')!, load = document.getElementById('loading')!, step = document.getElementById('lstep')!, q = new URLSearchParams(location.search);
still(document.getElementById('ltrace') as HTMLCanvasElement, '#ff3345', 3, 420, 72);
const tier = Number(q.get('tier') ?? saved.get('tier', chromebook() ? '0' : '2'));
// (before anything that draws is made: low is another way of drawing)
LOW.on = tier === 0;
Promise.all([import('./play.ts'), import('./stage.ts')]).then(async ([{ Play }, { Stage }]) => {
  const stage = new Stage(document.getElementById('gl') as HTMLCanvasElement);
  stage.tier = tier;
  const play = new Play(stage);
  await play.load((f) => (bar.style.clipPath = `inset(0 ${100 - f * 100}% 0 0)`));
  load.classList.add('done');
  (window as unknown as { __fl: unknown }).__fl = { stage, play };
}).catch((e: Error) => { console.error(e); step.textContent = `Couldn't load the game (${e.message}). Reload the page to try again.`; });
