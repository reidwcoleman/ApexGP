import { Play } from './play.ts';
import { Stage } from './stage.ts';

const stage = new Stage(document.getElementById('gl') as HTMLCanvasElement), play = new Play(stage);
const bar = document.getElementById('lbar')!, load = document.getElementById('loading')!, step = document.getElementById('lstep')!;
play.load((f) => (bar.style.transform = `scaleX(${f})`)).then(
  () => { load.classList.add('done'); (window as unknown as { __kp: unknown }).__kp = { stage, play }; const j = new URLSearchParams(location.search).get('join'); if (j && /^[a-z0-9]{4}$/i.test(j)) play.join(j); },
  (e: Error) => { console.error(e); step.textContent = `Couldn't load the game (${e.message}). Reload the page to try again.`; },
);
