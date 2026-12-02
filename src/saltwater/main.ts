import '../core/perf';
import * as THREE from 'three';
import '@fontsource/bungee/400.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow/800.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import { loadKit, loadLayers } from './assets/kit';
import { City } from './world/city';
import { Sky } from './world/sky';
import { Water } from './world/water';
import { Grass } from './world/grass';
import { Pipeline } from './render/post';
import { shared } from './render/kitMaterial';
import { Game } from './game/game';
import { loadPeople, setPeopleCore, setPeopleRest } from '../people/Humans';
import { BODIES_M, BODIES_F } from './entities/human';
import { chromebook, chromebookBadge } from '../core/chromebook';

/**
 * Saltwater: an original open-world game set in Coral Bay, a made-up South Florida city.
 * Every building, car and prop was modelled and baked in Blender (blender/saltwater) with
 * scanned CC0 materials; the skies are CC0 HDR photographs.
 */

const canvas = document.getElementById('game') as HTMLCanvasElement;
const loading = document.getElementById('loading')!;
const bar = document.getElementById('loadbar')!;
const params = new URLSearchParams(location.search);
/** Chromebook mode (core/chromebook.ts): no AO, no shadow cascades, no grass, half-size building textures, fewer pixels (render/post.ts) */
const lean = chromebook();
chromebookBadge('Saltwater');

const prog: Record<string, number> = { tex: 0, b: 0, c: 0, p: 0, sky: 0, people: 0 };
const setProg = (k: string, v: number) => {
  prog[k] = v;
  const t = Object.values(prog).reduce((a, b) => a + b, 0) / Object.keys(prog).length;
  bar.style.width = `${Math.round(t * 100)}%`;
};

/** boot stage timings (ms), for profiling the load */
const bootT: Record<string, number> = {};
const T0 = performance.now();
const mark = (k: string) => (bootT[k] = Math.round(performance.now() - T0));
(window as unknown as { swBoot: unknown }).swBoot = bootT;

async function boot() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.15, 6000);
  const pipe = new Pipeline(canvas, scene, camera, { ao: params.get('ao') !== '0' && !lean });
  const sky = new Sky(scene, pipe.renderer, params.has('nocsm') || lean ? undefined : camera);
  if (params.has('time')) sky.hour = parseFloat(params.get('time')!);
  // street clothes, plus the police uniform
  setPeopleCore([...BODIES_M, ...BODIES_F, 'Pilot_Male_03']);
  setPeopleRest(false);
  const peopleP = loadPeople().then((k) => {
    setProg('people', 1);
    return k;
  });
  const [buildings, cars, props, lod] = await Promise.all([
    loadKit('buildings', (f) => setProg('b', f)),
    loadKit('cars', (f) => setProg('c', f)),
    loadKit('props', (f) => setProg('p', f)),
    loadKit('buildings_lod').catch(() => undefined),
  ]);
  mark('kits');
  const [tex] = await Promise.all([loadLayers(buildings.layers, lean ? 512 : 1024, (f) => setProg('tex', f)), sky.load((f) => setProg('sky', f))]);
  mark('tex');
  const city = new City({ buildings, props, lod }, tex);
  scene.add(city.group);
  mark('city');
  const water = new Water(city.map, city.heightField());
  scene.add(water.mesh);
  sky.skyMirrors.push({ mat: water.material, k: 1.0 });
  sky.update(0);
  mark('water');
  const grass = new Grass(city.map, city.collide);
  if (!lean) scene.add(grass.mesh);
  mark('grass');
  const people = await peopleP;
  mark('people');
  const game = new Game({ scene, camera, pipe, sky, city, cars, tex, canvas, params, people });
  mark('game');
  // compile every shader behind the loading screen
  await pipe.renderer.compileAsync(scene, camera);
  mark('compile');
  (window as unknown as { saltwater: unknown }).saltwater = { game, city, sky, scene, camera, pipe };
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 900);
  const timer = new THREE.Timer();
  timer.connect(document);
  let acc = 0, frames = 0;
  const fpsEl = document.getElementById('fps');
  const loop = () => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 20);
    shared.uTime.value += dt;
    game.update(dt);
    sky.update(game.paused ? 0 : dt, game.focus);
    city.update(camera.position);
    if (!lean) grass.update(camera.position);
    pipe.exposure = sky.exposure;
    pipe.render(dt);
    acc += dt;
    frames++;
    if (acc > 0.5) {
      if (fpsEl) fpsEl.textContent = `${Math.round(frames / acc)} fps` + (params.has('debug') ? ` · ${sky.hourLabel} sun ${sky.sunDir.toArray().map((v) => v.toFixed(2))} calls ${pipe.renderer.info.render.calls} tris ${(pipe.renderer.info.render.triangles / 1e6).toFixed(2)}M` + (game.inCar ? ` car v${game.inCar.speed.toFixed(1)} t${game.inCar.throttle.toFixed(1)} b${game.inCar.brake.toFixed(1)} hb${+game.inCar.handbrake} hp${Math.round(game.inCar.health)} imp${game.inCar.impact.toFixed(1)}` : '') + ` traffic ${game.traffic.cars.length} peds ${game.peds.list.length} cops ${game.police.cops.length}` + game.police.cops.slice(0, 2).map((c) => ` [${c.state} d${Math.round(c.car.pos.distanceTo(game.focus))} v${c.car.speed.toFixed(1)} p${c.path.length} st${c.stuck.toFixed(1)} rv${c.reverse.toFixed(1)} th${c.car.throttle.toFixed(1)} hp${Math.round(c.car.health)} y${c.car.pos.y.toFixed(1)}]`).join('') : '');
      game.fps = frames / acc;
      if (params.has('debug')) document.title = `me ${Math.round(game.focus.x)},${Math.round(game.focus.z)} ` + (game.police.cops.slice(0, 1).map((c) => `[${c.state} at ${Math.round(c.car.pos.x)},${Math.round(c.car.pos.z)} yaw${c.car.yaw.toFixed(1)} v${c.car.speed.toFixed(1)} st${c.car.steer.toFixed(1)} path ${c.path.map((p) => Math.round(p.x) + ',' + Math.round(p.z)).join(' ')}]`).join(' ') || 'no cops');
      pipe.adapt(game.fps);
      acc = 0;
      frames = 0;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  console.error(e);
  loading.innerHTML = `<div class="err">Couldn't start: ${String(e?.message ?? e)}</div>`;
});
