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
import { loadKits, loadBodies, loadBody, litePeople, nearCars, smallCars, Scans } from './assets/kit';
import { grab, progress, frameJobs, inFrame } from './assets/grab';
import { City } from './world/city';
import { Sky } from './world/sky';
import { Water } from './world/water';
import { Grass } from './world/grass';
import type { Pipeline } from './render/post';
import { shared } from './render/kitMaterial';
import { Game } from './game/game';
import { loadPeople, setPeopleCore, setPeopleRest } from '../people/Humans';
import { loadAvatar, lean as leanPeople } from '../people/rocketbox';
import { BODIES_M, BODIES_F } from './entities/human';
import { chromebookNote } from '../core/chromebook';
import { LITE } from './lite/lite';
import { LitePipeline } from './lite/pipeline';
import { GroundShadow } from './lite/shadow';
import { carCame } from './lite/cars';
import { Vehicle } from './entities/vehicle';
import { syncAtStart } from './account';

/**
 * Saltwater: an original open-world game set in Coral Bay, a made-up South Florida city.
 * Every building, car and prop is modelled in Kiln (kiln/saltwater) with scanned CC0 materials; the skies are CC0
 * HDR photographs. It starts on about 6 MB (the city, the cars' far versions, half-size scans, this hour's sky, four
 * people); the rest streams in behind the game (assets/grab.ts, tools/saltwater/pack.mjs).
 */

const canvas = document.getElementById('game') as HTMLCanvasElement;
// a machine short of memory can have its graphics process restarted under the game, which leaves a black screen for good:
// start again (the save is kept), but not round and round
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  let n = 0;
  try {
    n = +(sessionStorage.getItem('saltwater.lost') ?? 0);
    sessionStorage.setItem('saltwater.lost', String(n + 1));
  } catch {
    n = 9;
  }
  if (n < 2) location.reload();
  else {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:30;display:grid;place-items:center;background:#0b0f14;color:#fff;font:600 18px/1.5 Barlow,system-ui,sans-serif;text-align:center;padding:24px';
    d.innerHTML = '<div>This computer ran out of graphics memory.<br>Close some other tabs, then <button style="margin-top:14px;padding:10px 22px;border:0;border-radius:99px;background:#ffd166;font:700 16px Barlow,system-ui">Start again</button></div>';
    d.querySelector('button')!.addEventListener('click', () => location.reload());
    document.body.appendChild(d);
  }
});
const loading = document.getElementById('loading')!;
const bar = document.getElementById('loadbar')!;
const params = new URLSearchParams(location.search);
/** a Chromebook gets the light renderer (lite/lite.ts) */
if (LITE) chromebookNote('Saltwater');
leanPeople.on = LITE;
leanPeople.full = ['Male_Adult_08']; // (you)
if (LITE) leanPeople.index = litePeople;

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
  // (a signed-in player's progress comes down while the city does)
  const synced = syncAtStart();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.15, 6000);
  // (each renderer is fetched only where it is used)
  const lite = LITE ? new LitePipeline(canvas, scene, camera) : null;
  const pipe = lite ? (lite as unknown as Pipeline) : new (await import('./render/post')).Pipeline(canvas, scene, camera, { ao: params.get('ao') !== '0' });
  const sky = new Sky(scene, pipe.renderer, params.has('nocsm') || LITE ? undefined : camera);
  if (params.has('time')) sky.hour = parseFloat(params.get('time')!);
  // (the whole-screen passes' shaders build while the downloads are on their way)
  if (!LITE) pipe.render(0);
  // you and three others first, the rest of the street behind the game
  const first = LITE ? ['Male_Adult_08', 'Female_Adult_01'] : ['Male_Adult_08', 'Male_Adult_01', 'Female_Adult_01', 'Female_Adult_04'];
  setPeopleCore(first);
  setPeopleRest(false);
  const peopleP = loadPeople();
  const scans = new Scans(pipe.renderer);
  scans.cars = new Scans(pipe.renderer);
  scans.sets = new Scans(pipe.renderer);
  // the sky is tiny and comes first; with it the big shaders can be built while the rest downloads
  let stage: THREE.Scene | null = null;
  const warm = sky.load().then(async () => {
    if (!LITE) stage = (await import('./render/warm')).warmShaders(pipe, sky, scans);
    mark('warm');
  });
  const scanPack = LITE ? 'tex_lite' : 'tex_lo';
  const cityPack = LITE ? 'city_lite' : 'city';
  void grab(cityPack, true);
  const carKit = LITE ? 'lite' : 'cars';
  void grab(carKit, true);
  void grab(scanPack, true);
  const carPack = LITE ? 'cartex_lite' : 'cartex';
  void grab(carPack, true);
  const setPack = LITE ? 'sets_lite' : 'sets', setTex = LITE ? 'settex_lite' : 'settex';
  void grab(setPack, true);
  void grab(setTex, true);
  const [{ buildings, props, buildings_lod: lod }, { cars, far: smalls }, { sets }] = await Promise.all([loadKits(cityPack), loadKits(carKit), loadKits(setPack), scans.load(scanPack), warm, scans.cars.load(carPack), scans.sets.load(setTex)]);
  for (const [k, o] of sets.objects) props.objects.set(k, o);
  // (the light renderer starts on its small cars)
  if (LITE) smallCars(cars, smalls);
  const tex = scans;
  built = 0.3;
  mark('assets');
  const city = new City({ buildings, props, lod }, tex);
  scene.add(city.group);
  // (?nocull: draw every building and prop in range, looked at or not, to compare)
  if (params.has('nocull')) city.cullOn = false;
  mark('city');
  const skyline = LITE ? undefined : city.heightField();
  if (skyline) {
    // (smoothed for the cars' paint: a door bends what it mirrors, and six-metre steps show as blocks)
    const soft = skyline.tex.clone();
    soft.minFilter = soft.magFilter = THREE.LinearFilter;
    soft.needsUpdate = true;
    shared.tCityH.value = soft;
  }
  if (skyline) shared.uCityH.value.set(skyline.x0, skyline.z0, skyline.w, skyline.h);
  const water = new Water(city.map, skyline);
  scene.add(water.mesh);
  if (!LITE) sky.skyMirrors.push({ mat: water.material, k: 1.0 });
  sky.update(0);
  mark('water');
  const grass = LITE ? null : new Grass(city.map, city.collide);
  if (grass) {
    scene.add(grass.mesh);
    grass.seen = (x, y, z, r) => city.visible(x, y, z, r);
    grass.tick = () => city.cullTick;
  }
  mark('grass');
  built = 0.6;
  const people = await peopleP;
  await synced;
  mark('people');
  const game = new Game({ scene, camera, pipe, sky, city, cars, tex, canvas, params, people });
  mark('game');
  let ground: GroundShadow | null = null;
  if (!lite) city.settle();
  if (lite) {
    city.settle();
    water.mesh.updateMatrixWorld(true);
    ground = new GroundShadow(lite.renderer, city.casters());
    Vehicle.wantBody = (t) => void loadBody(cars, t);
    if (game.inCar) void loadBody(cars, game.inCar.type);
  }
  // compile every shader behind the loading screen
  sky.update(0, game.focus);
  sky.prime();
  bootT.warmed = pipe.renderer.info.programs!.length;
  await pipe.compile();
  ground?.update(game.focus, sky.sunDir, true);
  const programs = pipe.renderer.info.programs!.length;
  stage = null;
  pipe.render(0);
  bootT.programs = programs;
  bootT.late = pipe.renderer.info.programs!.length - programs;
  if (lite) lite.shaders.live = true;
  mark('compile');
  (window as unknown as { saltwater: unknown }).saltwater = { game, city, sky, scene, camera, pipe };
  // (the first few frames, when the graphics card takes everything in, are drawn behind the loading screen)
  let curtain = 8;
  const raise = () => {
    clearInterval(barT);
    loading.classList.add('done');
    setTimeout(() => loading.remove(), 900);
  };
  setTimeout(() => curtain > 0 && ((curtain = 0), raise()), 2500);
  const timer = new THREE.Timer();
  timer.connect(document);
  let acc = 0, frames = 0, busy = 0, seaOut = false;
  const fpsEl = document.getElementById('fps');
  const loop = () => {
    const t0 = performance.now();
    frameJobs();
    timer.update();
    const dt = Math.min(timer.getDelta(), 1 / 20);
    shared.uTime.value += dt;
    game.update(dt);
    sky.update(game.paused ? 0 : dt, game.focus);
    city.update(camera.position);
    city.cull(camera, LITE ? null : sky.sunDir);
    // the sky and the sea go with you (a jet flies right out of the map)
    sky.dome.position.copy(camera.position);
    const out = Math.hypot(camera.position.x, camera.position.z) > 2200;
    if (out || seaOut) {
      water.mesh.position.x = out ? camera.position.x : 200;
      water.mesh.position.z = out ? camera.position.z : 0;
      water.mesh.updateMatrixWorld(true);
      seaOut = out;
    }
    grass?.update(camera.position);
    ground?.update(game.focus, sky.sunDir);
    pipe.exposure = sky.exposure;
    if (!LITE) {
      pipe.sunShafts?.(sky.sunDir, 1 - sky.night, sky.sun.color);
      sky.haze(pipe);
      const c = game.inCar;
      if (c) pipe.keep.set(c.pos.x, c.pos.y + 0.7, c.pos.z, c.halfL * 1.12);
      else pipe.keep.set(game.focus.x, game.focus.y + 0.9, game.focus.z, 1.2);
    }
    pipe.render(dt);
    if (curtain > 0 && --curtain === 0) raise();
    busy += performance.now() - t0;
    acc += dt;
    frames++;
    if (acc > 0.5) {
      if (fpsEl) fpsEl.textContent = `${Math.round(frames / acc)} fps` + (params.has('debug') ? ` · ${sky.hourLabel} sun ${sky.sunDir.toArray().map((v) => v.toFixed(2))} calls ${pipe.renderer.info.render.calls} inst ${city.cullStats.drawn}/${city.cullStats.total} tris ${(pipe.renderer.info.render.triangles / 1e6).toFixed(2)}M` + (game.inCar ? ` car v${game.inCar.speed.toFixed(1)} t${game.inCar.throttle.toFixed(1)} b${game.inCar.brake.toFixed(1)} hb${+game.inCar.handbrake} hp${Math.round(game.inCar.health)} imp${game.inCar.impact.toFixed(1)}` : '') + ` traffic ${game.traffic.cars.length} peds ${game.peds.list.length} cops ${game.police.cops.length}` + game.police.cops.slice(0, 2).map((c) => ` [${c.state} d${Math.round(c.car.pos.distanceTo(game.focus))} v${c.car.speed.toFixed(1)} p${c.path.length} st${c.stuck.toFixed(1)} rv${c.reverse.toFixed(1)} th${c.car.throttle.toFixed(1)} hp${Math.round(c.car.health)} y${c.car.pos.y.toFixed(1)}]`).join('') : '');
      game.fps = frames / acc;
      if (params.has('debug')) document.title = `me ${Math.round(game.focus.x)},${Math.round(game.focus.z)} ` + (game.police.cops.slice(0, 1).map((c) => `[${c.state} at ${Math.round(c.car.pos.x)},${Math.round(c.car.pos.z)} yaw${c.car.yaw.toFixed(1)} v${c.car.speed.toFixed(1)} st${c.car.steer.toFixed(1)} path ${c.path.map((p) => Math.round(p.x) + ',' + Math.round(p.z)).join(' ')}]`).join(' ') || 'no cops');
      if (lite) {
        if (!document.hidden) lite.adapt(game.fps, busy / frames);
        game.crowd = lite.crowd;
      } else pipe.adapt(game.fps);
      busy = 0;
      acc = 0;
      frames = 0;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // ---------------- behind the game: the full cars, the rest of the people, the other skies, the sharp scans
  const later = async () => {
    const folk = game.crowd2.build(inFrame, game.focus).then(() => mark('folk'));
    // (the street fills first: it is what you see)
    await Promise.race([folk, new Promise((r) => setTimeout(r, 12000))]);
    if (!LITE) await loadBodies(cars).then(() => mark('bodies'));
    else {
      await nearCars(cars, (t) => carCame(cars, t)).then(() => mark('cars'));
      await loadBodies(buildings, 'blds').then(() => mark('blds'));
    }
    for (const n of [...BODIES_M, ...BODIES_F, 'Pilot_Male_03']) if (!people.avatars.has(n)) people.avatars.set(n, await loadAvatar(n));
    game.story.recast();
    if (lite) {
      // what a chase or a new car would otherwise stop the game for
      for (let o = (await inFrame(), game.police.standby()), first = true; o; o = (await inFrame(), game.police.standby())) {
        if (first) await lite.compile(o.root);
        first = false;
      }
    }
    await folk;
    await game.peds.mix(LITE ? 13 : 22, () => game.focus, inFrame);
    mark('everyone');
    await sky.rest();
    if (!LITE) await scans.load('tex_hi', true);
    mark('sharp');
  };
  later().catch((e) => console.warn('streaming', e)); // (the game plays on with what it has)
}

boot().catch((e) => {
  console.error(e);
  loading.innerHTML = `<div class="err">Couldn't start: ${String(e?.message ?? e)}</div>`;
});
