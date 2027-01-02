import '../core/perf';
import '@fontsource/titillium-web/600.css';
import '@fontsource/titillium-web/700.css';
import '@fontsource/titillium-web/700-italic.css';
import '@fontsource/titillium-web/900.css';
import './ui.css';
import { Game } from './game.ts';
import { restoreSave } from './save.ts';
import { chromebook, chromebookBadge } from '../core/chromebook';
import { loadRocketSim } from './sim/rocketsim.ts';
import { loadCarBodies } from './render/carmodel.ts';
import { loadFx } from './render/particles.ts';
import { loadBall } from './render/ball.ts';
import { fetchRest, fetchWorld, loadWorlds } from './render/world.ts';
import { asMap, type MapId } from './render/looks.ts';

/** Boostball's own page (boost.html): nothing of the racing game is loaded. */

declare global {
  interface Window {
    __boost?: Game;
    __ready?: boolean;
  }
}

const loading = document.getElementById('loading')!;
const bar = loading.querySelector('.lbar b') as HTMLElement;
const step = loading.querySelector('.lstep') as HTMLElement;
const err = loading.querySelector('.lerr') as HTMLElement;
const set = (f: number, s: string) => {
  bar.style.width = `${Math.round(f * 100)}%`;
  step.textContent = s;
};
const tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
// (how long each loading step took, logged once: the console line to look at when loading feels slow)
const t0 = performance.now();
const took: string[] = [];
let tl = t0;
const lap = (what: string) => {
  const t = performance.now();
  took.push(`${what} ${Math.round(t - tl)}`);
  tl = t;
};

/** the arena that's up first (the link's, or your own pick), and the park, where normal mode's menus stand */
const firstArenas = (): MapId[] => {
  let own: unknown = null;
  try {
    own = JSON.parse(localStorage.getItem('boostball.profile') ?? '{}').map;
  } catch {
    /* no storage: the park */
  }
  const first = asMap(new URLSearchParams(location.search).get('map') ?? own);
  return chromebook() ? [first] : [first, 'park'];
};

try {
  await tick();
  set(0.1, 'Painting the lines');
  // (the physics downloads while the fonts do)
  const physics = loadRocketSim();
  const bodies = loadCarBodies(`${import.meta.env.BASE_URL}boost/`);
  const sheet = loadFx(`${import.meta.env.BASE_URL}boost/`);
  // (a ball that won't load is a plain grey one)
  const worlds = Promise.all([loadWorlds(`${import.meta.env.BASE_URL}boost/`, firstArenas()), loadBall(`${import.meta.env.BASE_URL}boost/`).catch((e) => console.warn('[boost] the ball did not load', e))]);
  // (the HUD's faces, so the first frame of the menu is already in them)
  await Promise.all([document.fonts.load('800 40px "Barlow Condensed"'), document.fonts.load('700 16px "Barlow"'), document.fonts.load('500 16px "Barlow"')]).catch(() => undefined);
  if (chromebook()) document.documentElement.classList.add('lean');
  set(0.25, 'Starting the physics');
  await physics;
  await bodies;
  await worlds;
  await sheet;
  lap('physics');
  set(0.35, 'Building the stadium');
  // (your car and your career, put back from the mirror if the quick store lost them)
  await restoreSave();
  // (a pick only the mirror knew of)
  await Promise.all(firstArenas().map(fetchWorld));
  const game = new Game(document.getElementById('gl') as HTMLCanvasElement, document.getElementById('ui')!);
  window.__boost = game;
  chromebookBadge('Boostball');
  lap('stadium');
  await tick();
  set(0.6, 'Warming up the engines');
  game.boot();
  lap('boot');
  await game.warm();
  lap('shaders');
  set(1, 'Kickoff');
  game.start();
  lap('start');
  console.info(`[boost] loaded in ${Math.round(performance.now() - t0)} ms: ${took.join(', ')}`);
  loading.classList.add('done');
  fetchRest();
  // (Chromebook mode, the very first time: how do you want to play?)
  game.ui.maybeSetup();
  setTimeout(() => loading.remove(), 900);
  const q = new URLSearchParams(location.search);
  setTimeout(() => (window.__ready = true), Number(q.get('settle') ?? 1200));
} catch (e) {
  console.error(e);
  err.textContent = String((e as Error)?.stack ?? e);
}
