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
import { loadKits, loadBodies, Scans } from './assets/kit';
import { grab, progress, frameJobs, inFrame } from './assets/grab';
import { City } from './world/city';
import { Sky } from './world/sky';
import { Water } from './world/water';
import { Grass } from './world/grass';
import { Pipeline } from './render/post';
import { shared } from './render/kitMaterial';
import { warmShaders } from './render/warm';
import { Game } from './game/game';
import { loadPeople, setPeopleCore, setPeopleRest } from '../people/Humans';
import { loadAvatar } from '../people/rocketbox';
import { BODIES_M, BODIES_F } from './entities/human';
import { chromebook, chromebookBadge } from '../core/chromebook';

/**
 * Saltwater: an original open-world game set in Coral Bay, a made-up South Florida city.
 * Every building, car and prop is modelled in Kiln (kiln/saltwater) with scanned CC0 materials; the skies are CC0
 * HDR photographs. It starts on about 6 MB (the city, the cars' far versions, half-size scans, this hour's sky, four
 * people); the rest streams in behind the game (assets/grab.ts, tools/saltwater/pack.mjs).
 */

const canvas = document.getElementById('game') as HTMLCanvasElement;
const loading = document.getElementById('loading')!;
const bar = document.getElementById('loadbar')!;
const params = new URLSearchParams(location.search);
/** Chromebook mode (core/chromebook.ts): no AO, no shadow cascades, no grass, half-size building textures, fewer pixels (render/post.ts) */
const lean = chromebook();
chromebookBadge('Saltwater');

/** the bar follows the bytes, then the last of the building work */
let built = 0;
const barT = setInterval(() => {
  const f = progress.want ? progress.got / progress.want : 0;
  bar.style.width = `${Math.round(f * 80 + built * 20)}%`;
}, 60);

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
  // (the whole-screen passes' shaders build while the downloads are on their way)
  pipe.render(0);
  // you and three others first, the rest of the street behind the game
  const first = ['Male_Adult_08', 'Male_Adult_01', 'Female_Adult_01', 'Female_Adult_04'];
  setPeopleCore(first);
  setPeopleRest(false);
  const peopleP = loadPeople();
  const scans = new Scans(pipe.renderer);
  // the sky is tiny and comes first; with it the big shaders can be built while the rest downloads
  let stage: THREE.Scene | null = null;
  const warm = sky.load().then(() => {
    stage = warmShaders(pipe, sky, scans);
    mark('warm');
  });
  void grab('city', true);
  void grab('cars', true);
  void grab('tex_lo', true);
  const [{ buildings, props, buildings_lod: lod }, { cars }] = await Promise.all([loadKits('city'), loadKits('cars'), scans.load('tex_lo'), warm]);
  const tex = scans;
  built = 0.3;
  mark('assets');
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
  built = 0.6;
  const people = await peopleP;
  mark('people');
  const game = new Game({ scene, camera, pipe, sky, city, cars, tex, canvas, params, people });
  mark('game');
  // compile every shader behind the loading screen
  sky.update(0, game.focus);
  sky.prime();
  bootT.warmed = pipe.renderer.info.programs!.length;
  await pipe.compile();
  const programs = pipe.renderer.info.programs!.length;
  stage = null;
  pipe.render(0);
  bootT.programs = programs;
  bootT.late = pipe.renderer.info.programs!.length - programs;
  mark('compile');
  (window as unknown as { saltwater: unknown }).saltwater = { game, city, sky, scene, camera, pipe };
  clearInterval(barT);
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 900);
  const timer = new THREE.Timer();
  timer.connect(document);
  let acc = 0, frames = 0;
  const fpsEl = document.getElementById('fps');
  const loop = () => {
    frameJobs();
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

  // ---------------- behind the game: the full cars, the rest of the people, the other skies, the sharp scans
  const later = async () => {
    await loadBodies(cars).then(() => mark('bodies'));
    for (const n of [...BODIES_M, ...BODIES_F, 'Pilot_Male_03']) if (!people.avatars.has(n)) people.avatars.set(n, await loadAvatar(n));
    game.story.recast();
    await game.peds.mix(22, () => game.focus, inFrame);
    mark('everyone');
    await sky.rest();
    if (!lean) await scans.load('tex_hi', true);
    mark('sharp');
  };
  later().catch((e) => console.warn('streaming', e)); // (the game plays on with what it has)
}

boot().catch((e) => {
  console.error(e);
  loading.innerHTML = `<div class="err">Couldn't start: ${String(e?.message ?? e)}</div>`;
});
