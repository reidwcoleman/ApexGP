import '@fontsource/lilita-one/400.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './sunny.css';
import { Game } from './game.ts';
const bar = document.getElementById('lbar')!, load = document.getElementById('loading')!, step = document.getElementById('lstep')!, game = new Game(document.getElementById('gl') as HTMLCanvasElement);
game.load((f) => (bar.style.transform = `scaleX(${f})`)).then(
  () => { load.classList.add('done'); (window as unknown as { __sun: Game }).__sun = game; const j = new URLSearchParams(location.search).get('join'); if (j && /^[a-z0-9]{4}$/i.test(j)) game.join(j); },
  (e: Error) => { console.error(e); step.textContent = `Couldn't load the game (${e.message}). Reload the page to try again.`; },
);
