import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import { chromebook } from '../core/chromebook.ts';
import { LOW } from './look.ts';

const bar = document.getElementById('lbar')!, load = document.getElementById('loading')!, step = document.getElementById('lstep')!, q = new URLSearchParams(location.search);
let kept: string | null = null; try { kept = localStorage.getItem('lastbird.tier'); } catch { /* no storage */ }
const tier = Number(q.get('tier') ?? kept ?? (chromebook() ? '0' : '2'));
// (before anything that draws is made: low is another way of drawing)
LOW.on = tier === 0;
const canvas = document.getElementById('gl') as HTMLCanvasElement, show = (f: number) => (bar.style.transform = `scaleX(${f})`);
(q.has('view')
  ? import('./stage.ts').then(async ({ Stage }) => { const stage = new Stage(canvas); stage.tier = tier; await stage.load(() => {}); (window as unknown as { __lb: unknown }).__lb = { stage }; })
  : Promise.all([import('./play.ts'), import('./stage.ts')]).then(async ([{ Play }, { Stage }]) => { const stage = new Stage(canvas); stage.tier = tier; const play = new Play(stage); await play.load(show); (window as unknown as { __lb: unknown }).__lb = { stage, play }; })
).then(() => load.classList.add('done')).catch((e: Error) => { console.error(e); step.textContent = `Couldn't load the game (${e.message}). Reload the page to try again.`; });
