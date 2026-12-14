// Splitline: an original first-person sport-bike game. Ride a 1000 cc bike through highway traffic at
// dusk, split lanes, scrape past mirrors, and don't touch anything. One mistake ends the run.
import '../core/perf';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-800.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import './ui.css';
import * as THREE from 'three';
import { chromebook, chromebookPixelRatio, chromebookBadge, setChromebook } from '../core/chromebook';
import { Centerline, LAYOUTS, CHUNK, SAMPLE, buildChunk, makeMaterials, makeSignAtlas, type Chunk, type Layout, type WorldMats, groundOffset, Exits, setExits, RAMP } from './road';
import { Trees } from './trees';
import { loadTreeKit } from '../world/env/treeproto.ts';
import { Sky, LOOKS, type TimeId, type Look } from './sky';
import { Traffic, type Car } from './traffic';
import { BikeSim, Rider, BIKES, Tumble, viewCamera, type Input } from './bike';
import { Post } from './post';
import { Sound } from './audio';
import { Weather, RainFX, SprayFX, WSTATES, type WeatherId, type WeatherPick } from './weather';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const step = (t: string, p: number) => { const l = $('#loading .lstep'); if (l) l.textContent = t; const b = $('#loading .lbar b'); if (b) b.style.width = p * 100 + '%'; };
const touch = matchMedia('(pointer: coarse)').matches;
const Q = new URLSearchParams(location.search);
const LITE = chromebook() || Q.get('lite') === '1';
/** the sun's shadow map, a side (it covers 84 m: 5.5 cm a texel) */
const SHADOW_PX = 1536;
/** Chromebook mode: how much of the scene is kept (1; less on the lowest rungs of its ladder, for a slow processor) */
let cbScene = 1;
const CHUNK_LEN = CHUNK * SAMPLE;

// ---------------------------------------------------------------- modes + save

type ModeId = 'rush' | 'twolane' | 'night' | 'free';
interface Mode { id: ModeId; name: string; blurb: string; layout: Layout['kind']; time: TimeId; density: number; sneaky: number; scored: boolean }
const MODES: Mode[] = [
  { id: 'rush', name: 'Rush Hour', blurb: 'Six-lane interstate in the evening sun. Heavy traffic, every gap counts.', layout: 'divided', time: 'golden', density: 1.35, sneaky: 0.3, scored: true },
  { id: 'twolane', name: 'Two-Lane', blurb: 'Undivided highway. Oncoming traffic, double points over the line.', layout: 'twoway', time: 'day', density: 1.1, sneaky: 0.2, scored: true },
  { id: 'night', name: 'Night Shift', blurb: 'Sodium lamps, wet asphalt, headlights in the mirror.', layout: 'divided', time: 'night', density: 1.0, sneaky: 0.3, scored: true },
  { id: 'free', name: 'Free Ride', blurb: 'Light traffic, no score. Just ride.', layout: 'divided', time: 'day', density: 0.55, sneaky: 0.05, scored: false },
];
interface Save { best: Partial<Record<ModeId, number>>; bike: string; mode: ModeId; time: TimeId | 'auto'; weather: WeatherPick; view: 'pov' | 'chase'; units: 'mph' | 'kmh'; auto: boolean; volume: number; blur: number; rides: number; seenHelp: boolean; xp: number }
const SKEY = 'splitline.v1';
const save: Save = (() => {
  const d: Save = { best: {}, bike: 'k1', mode: 'rush', time: 'auto', weather: 'dynamic', view: 'pov', units: 'mph', auto: true, volume: 0.8, blur: 1, rides: 0, seenHelp: false, xp: 0 };
  try { return { ...d, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return d; }
})();
const persist = () => { try { localStorage.setItem(SKEY, JSON.stringify(save)); } catch { /* */ } };

// ---------------------------------------------------------------- renderer + scene

const canvas = $<HTMLCanvasElement>('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
let maxRatio = LITE ? chromebookPixelRatio(0.7) : Math.min(window.devicePixelRatio || 1, 1.5);
let pixelRatio = Q.get('ratio') ? parseFloat(Q.get('ratio')!) : LITE ? maxRatio : Math.min(maxRatio, 1);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight, false);

const scene = new THREE.Scene();
const world = new THREE.Group();
scene.add(world);
const sky = new Sky(LITE);
scene.add(sky.mesh);
const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
const sun = new THREE.DirectionalLight(0xffffff, 1);
if (!LITE) {
  // real shadows from the sun over the stretch of road round the rider
  renderer.shadowMap.enabled = true;
  // (PCFSoftShadowMap is gone from three: it switched itself to this at the first shadow render, after some
  // materials had already been compiled for the other kind of sampler)
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_PX, SHADOW_PX);
  const sc = sun.shadow.camera;
  sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 20; sc.far = 420;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.2;
}
scene.add(hemi, sun, sun.target);
scene.fog = new THREE.FogExp2(0xaaaaaa, 0.001);

const rider = new Rider(innerWidth / innerHeight);
if (LITE) rider.setLean();
rider.units = save.units;
scene.add(rider.root, rider.shadow);
// (two samples a pixel to start with; the ladder below raises it to four when the machine has the room)
const post = new Post(renderer, scene, rider.camera, { msaa: LITE ? 0 : 2, blur: true, lite: LITE });
post.blurStrength = save.blur;
const sound = new Sound();
sound.volume = save.volume;

// ---------------------------------------------------------------- weather
const weather = new Weather();
const rain = new RainFX(LITE ? 2500 : 9000);
const spray = new SprayFX(LITE ? 250 : 700);
scene.add(rain.mesh, spray.mesh);
const flashLight = new THREE.DirectionalLight(0xc8d4ff, 0);
flashLight.position.set(0.3, 1, 0.2);
scene.add(flashLight, flashLight.target);
/** what the time of day's sky gives, before the weather changes it */
const baseLight = { fog: new THREE.Color(), sunCol: new THREE.Color(), amb: new THREE.Color(), ready: false };
const START_WEATHER: Record<string, WeatherId[]> = { rush: ['cloudy', 'clear', 'drizzle'], twolane: ['cloudy', 'fog', 'clear'], night: ['drizzle', 'rain', 'cloudy'], free: ['clear', 'cloudy'] };
const QW = Q.get('weather') as WeatherPick | null;
function resetWeather() {
  const pick: WeatherPick = QW ?? save.weather;
  const opts = START_WEATHER[mode.id] ?? ['cloudy'];
  weather.reset(pick, opts[Math.floor(Math.random() * opts.length)]);
  weather.hold = pick === 'dynamic' ? 25 + Math.random() * 20 : 1e9;
}
const WEATHER_NEWS: Record<WeatherId, string> = {
  clear: 'Clearing up. The road will dry.', cloudy: 'Clouds rolling in.', drizzle: 'Drizzle. The lines get slick first.',
  rain: 'Rain. Less grip, longer stops: ease off.', storm: 'Storm. Spray, standing water, gusts.', fog: 'Fog bank ahead. Watch for brake lights.',
};
weather.onChange = (id) => { if (state === 'ride') hint(WEATHER_NEWS[id], 3.5); };
weather.onThunder = (loud) => sound.thunder(loud);
const tmpW = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpC = new THREE.Color();
function applyWeather(dt: number) {
  const W = weather.cur, wet = Math.max(weather.wetness, look.wet * 0.45);
  const fl = weather.flash;
  const gloom = Math.min(1, Math.max(0, W.clouds - 0.4) / 0.6);
  // weather fog and cloud take their light from the sky: dim at night (only the city's glow lights them)
  const dim = THREE.MathUtils.clamp(look.skyLevel / 0.5, 0.22, 1);
  // sky
  sky.u.uCloud.value = W.clouds;
  const cc = sky.u.uCloudCol.value as THREE.Color;
  if (baseLight.ready) {
    { const lum = baseLight.fog.r * 0.3 + baseLight.fog.g * 0.59 + baseLight.fog.b * 0.11; cc.copy(baseLight.fog).lerp(tmpC.setRGB(lum * 0.92, lum * 0.97, lum * 1.08), 0.35 + gloom * 0.45).multiplyScalar((1.05 - W.rain * 0.5 - gloom * 0.15) * dim); }
    // fog: thicker and greyer with the weather
    { const amt = Math.min(1, gloom * 0.6 + W.fog * 0.3); (scene.fog as THREE.FogExp2).color.copy(baseLight.fog).lerp(tmpC.copy(cc).multiplyScalar(0.95), amt).multiplyScalar(1 + (Math.min(1, dim * 1.4) - 1) * amt); }
    sky.u.uFog.value.copy((scene.fog as THREE.FogExp2).color);
    if (LITE) rider.paintMirrors((scene.fog as THREE.FogExp2).color, timeId === 'night' ? 1 : timeId === 'dusk' ? 0.5 : 0);
    sun.color.copy(baseLight.sunCol);
  }
  sky.u.uFlash.value = fl;
  sky.u.uHaze.value = 0.35 + W.fog * 0.5;
  sky.u.uFogSky.value = Math.max(0, W.fog - 0.3) * 1.2;
  (scene.fog as THREE.FogExp2).density = look.fogD * (1 + W.fog * 9 + W.rain * 2.5);
  sun.intensity = look.sunI * (1 - gloom * 0.88);
  // the trees: how much of their light is direct sun, the wind in them, rain on the leaves
  if (sun.userData.dir) mats.groundU.uSunW.value.copy(sun.userData.dir as THREE.Vector3);
  if (LITE && sun.userData.dir) {
    // the tree line on the sun's side throws its shadow toward the road: longer as the sun gets low
    const dir = sun.userData.dir as THREE.Vector3, hd = cl.at(sim.s, 0, tmpV);
    const lat = dir.x * Math.cos(hd) + dir.z * Math.sin(hd);          // + : the sun stands to the right
    const reach = Math.min(70, (11 * Math.abs(lat)) / Math.max(dir.y, 0.06));
    const direct = THREE.MathUtils.clamp((sun.intensity - 0.25) / 1.2, 0, 1) * (dir.y > 0.03 ? 1 : 0);
    mats.treeShade.value.set(Math.sign(lat || 1) * (layout.edge + 15), reach, reach > 4 ? direct : 0);
  }
  if (sun.userData.dir) trees.light(sun.userData.dir as THREE.Vector3, Math.min(1, sun.intensity / 3));
  trees.wind.set(2.2 + W.rain * 5 + gloom * 2, 1.1 + W.rain * 3);
  trees.wet.value = wet;
  scene.environmentIntensity = look.envI * (1 - gloom * 0.3) + fl * 2.5;
  flashLight.intensity = fl * 7;
  post.setExposure(look.exposure * (1 + gloom * 0.2));
  post.grade.uniforms.get('uSat')!.value = look.grade.sat * (1 - gloom * 0.28);
  // the road and the tyres
  mats.roadU.uWet.value = wet;
  mats.roadU.uRain.value = W.rain;
  mats.roadU.uRainT.value = tAll;
  sim.wet = wet;
  sim.wind = state === 'ride' ? weather.gust * 1.3 : 0;
  // drivers
  traffic.speedK = 1 - wet * 0.12 - W.fog * 0.12;
  traffic.u.uLampK.value = look.carLights + (Math.max(1, look.carLights) - look.carLights) * Math.max(gloom * 0.6, W.rain);
  // rain round the camera
  rider.camera.getWorldPosition(tmpW);
  const hd = cl.at(sim.s, sim.d, tmpV);
  const bv = state === 'ride' ? sim.v : 0;
  tmpV.set(Math.sin(hd + sim.psi), 0, -Math.cos(hd + sim.psi)).multiplyScalar(bv);
  const windV = new THREE.Vector3(Math.cos(hd), 0, Math.sin(hd)).multiplyScalar(weather.gust * 6 + W.wind * 2);
  tmpC.copy(baseLight.ready ? (scene.fog as THREE.FogExp2).color : cc).multiplyScalar(1.5).addScalar(0.04);
  rain.update(tAll, tmpW, tmpV, W.rain, windV, tmpC, fl);
  // spray off the tyres of the cars close by
  const sprayK = Math.max(0, wet - 0.25) / 0.75;
  if (sprayK > 0 && !LITE || sprayK > 0.5) {
    for (const c of traffic.cars) {
      const gap = Math.abs(c.s - sim.s);
      if (gap > 90 || c.speed < 8) continue;
      if (Math.random() > sprayK * dt * 60 * 0.7) continue;
      const chd = cl.at(c.s - c.dir * c.v.L * 0.38, c.d, tmpW);
      const vx = Math.sin(chd) * c.speed * c.dir, vz = -Math.cos(chd) * c.speed * c.dir;
      const side = Math.random() < 0.5 ? -1 : 1;
      const px = Math.cos(chd) * side * c.v.W * 0.42, pz = Math.sin(chd) * side * c.v.W * 0.42;
      spray.emit(tmpW.x + px, tmpW.y + 0.25, tmpW.z + pz, vx, vz, c.v.truck ? 3 : 1);
    }
  }
  spray.color.copy(tmpC).multiplyScalar(0.8);
  spray.update(dt, sprayK);
  // the visor
  const vu = post.visor.uniforms;
  vu.get('uWater')!.value = state === 'crash' || state === 'over' ? 0 : weather.visor;
  vu.get('uTime')!.value = tAll;
  vu.get('uSpeed')!.value = bv;
  vu.get('uBrow')!.value = 0;
  // (the pass only runs while there is water on the visor)
  if (post.visorPass) post.visorPass.enabled = (vu.get('uWater')!.value as number) > 0.01;
  sound.weather(W.rain, wet, Math.min(1, weather.gust), bv);
}

// ---------------------------------------------------------------- textures

const texLoader = new THREE.TextureLoader();
const loadTex = (url: string, srgb: boolean, repeat = true) =>
  new Promise<THREE.Texture>((res) => texLoader.load(url, (t) => {
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = LITE ? 2 : 8;
    res(t);
  }, undefined, () => res(new THREE.Texture())));
const B = import.meta.env.BASE_URL;

let mats: WorldMats;
let trees: Trees;
let traffic: Traffic;

// ---------------------------------------------------------------- the world for a mode

let mode = MODES.find((m) => m.id === save.mode) ?? MODES[0];
let layout: Layout = LAYOUTS[mode.layout];
let cl = new Centerline(1);
let exits = new Exits(1, LAYOUTS.twoway);
let rampSeen = -1;
let chunks = new Map<number, Chunk>();
let seed = 1;
let look: Look = LOOKS.dusk;
let timeId: TimeId = 'dusk';
let solidsCache: [number, number, number, number][] = [];

function clearWorld() {
  for (const c of chunks.values()) c.dispose();
  chunks.clear();
}

function syncTrees() {
  const all = [];
  for (const c of chunks.values()) for (const t of c.trees) all.push(t);
  trees.set(all);
  solidsCache = [];
  for (const c of chunks.values()) for (const s of c.solids) solidsCache.push(s);
}

function streamChunks(s: number, budget = 1) {
  const first = Math.max(0, Math.floor((s - 220) / CHUNK_LEN));
  const last = Math.floor((s + (LITE ? 1100 + 600 * cbScene : 2400)) / CHUNK_LEN);
  let changed = false;
  for (const [i, c] of chunks) if (i < first || i > last) { c.dispose(); chunks.delete(i); changed = true; }
  for (let i = first; i <= last && budget > 0; i++) {
    if (chunks.has(i)) continue;
    const c = buildChunk(cl, layout, mats, i, seed);
    world.add(c.group);
    // (nothing in a chunk ever moves: its matrices are worked out once, not every frame)
    c.group.updateMatrixWorld(true);
    c.group.traverse((o) => { o.matrixAutoUpdate = false; });
    chunks.set(i, c);
    changed = true;
    budget--;
  }
  if (changed) syncTrees();
  // far down the road the rails and posts are thinner than a pixel: not drawn
  const reach = LITE ? 560 * cbScene : 1250;
  const lit = timeId === 'night' || timeId === 'dusk';
  for (const [i, c] of chunks) {
    const far = i * CHUNK_LEN - s > reach, key = (far ? 1 : 0) + (lit ? 2 : 0);
    if (c.group.userData.far === key) continue;
    c.group.userData.far = key;
    for (const m of c.group.children) {
      if (m.userData.small) m.visible = !far;
      else if (m.userData.glow) m.visible = !far || lit || !LITE;
    }
  }
}

const pmrem = new THREE.PMREMGenerator(renderer);
let lookReady: Promise<void> = Promise.resolve();
let lookSeq = 0;
function applyLook(id: TimeId) {
  if (!LOOKS[id]) id = mode.time; // (a stale or damaged save)
  timeId = id;
  look = LOOKS[id];
  const night = id === 'night';
  const seq = ++lookSeq;
  (scene.fog as THREE.FogExp2).density = look.fogD;
  mats.roadU.uWet.value = look.wet;
  mats.roadU.uLamp.value = look.lamps;
  mats.lamp.emissiveIntensity = look.lamps * 28;
  mats.sign.emissiveIntensity = night ? 0.08 : 0;
  mats.reflector.emissiveIntensity = night ? 0.6 : look.lamps * 0.3 + 0.02;
  traffic.u.uLampK.value = look.carLights;
  traffic.u.uHeadK.value = night ? 1.6 : look.carLights * 0.7;
  (traffic.glare.material as THREE.ShaderMaterial).uniforms.uK.value = night ? 1.2 : look.carLights * 0.45;
  rider.headlight.intensity = night ? 160 : look.headlight * 60;
  post.bloom.intensity = look.bloom;
  const g = post.grade.uniforms;
  g.get('uSat')!.value = look.grade.sat;
  g.get('uContrast')!.value = look.grade.contrast;
  (g.get('uLift')!.value as THREE.Vector3).set(...look.grade.lift);
  (g.get('uGain')!.value as THREE.Vector3).set(...look.grade.gain);
  post.setExposure(look.exposure);
  hemi.intensity = 0;
  lookReady = sky.load(look, pmrem).then((L) => {
    if (seq !== lookSeq) return;
    scene.environment = L.envTex;
    scene.environmentIntensity = look.envI;
    scene.background = null;
    (scene.fog as THREE.FogExp2).color.copy(L.fog);
    baseLight.fog.copy(L.fog); baseLight.sunCol.copy(L.sunColor); baseLight.amb.copy(L.ambient); baseLight.ready = true;
    sun.color.copy(L.sunColor);
    sun.intensity = look.sunI;
    sun.userData.dir = L.sunDir.clone();
  }).catch((e) => console.error('sky', e));
}

function setupMode(m: Mode, time: TimeId) {
  mode = m;
  layout = LAYOUTS[m.layout];
  seed = 1 + Math.floor(Math.random() * 9000);
  clearWorld();
  cl = new Centerline(seed, m.layout === 'twoway' ? 1.6 : 1);
  mats.roadU.uLines.value = layout.lines.map((l) => new THREE.Vector4(l.d, l.w, l.dash, l.yellow));
  mats.roadU.uLanes.value = [0, 1, 2, 3, 4, 5].map((i) => (layout.lanes[i] ? layout.lanes[i].d : 999));
  mats.roadU.uEdge.value = layout.edge;
  mats.groundU.uEdge.value = layout.edge;
  (mats.roadU.uRum.value as THREE.Vector3).set(layout.barrier ? 12.6 : 7.5, layout.barrier ? 1.5 : 0, layout.barrier ? 1 : 0);
  mats.roadU.uLampD.value = layout.barrier ? 0 : layout.rail + 1.5;
  exits = new Exits(seed, layout);
  setExits(exits);
  rampSeen = -1;
  traffic.setRoad(cl, layout);
  traffic.exits = exits;
  rider.surface = (s, d) => exits.surface(s, d);
  traffic.density = m.density * (LITE ? 0.8 * cbScene : 1);
  traffic.sneakiness = m.sneaky;
  traffic.zoneSeed = seed;
  streamChunks(200, 99);
  applyLook(time);
  resetWeather();
}

// ---------------------------------------------------------------- input

const keys = new Set<string>();
const pressed = new Set<string>();
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code); pressed.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  sound.start();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const touchState = { left: false, right: false, gas: false, brake: false, trick: false };
let steerKb = 0;
let padPrev: boolean[] = [];

function readInput(dt: number): Input & { pause: boolean; restart: boolean; toggleAuto: boolean; toggleView: boolean } {
  const k = (...c: string[]) => c.some((x) => keys.has(x));
  const p = (...c: string[]) => c.some((x) => pressed.has(x));
  let thr = k('KeyW', 'ArrowUp') || touchState.gas ? 1 : 0;
  let brk = k('KeyS', 'ArrowDown', 'Space') || touchState.brake ? 1 : 0;
  const want = (k('KeyD', 'ArrowRight') || touchState.right ? 1 : 0) - (k('KeyA', 'ArrowLeft') || touchState.left ? 1 : 0);
  // (keys: a quarter second to full, quicker back through centre; a tap is a small ask)
  const rate = want === 0 ? 14 : Math.sign(want) !== Math.sign(steerKb) && steerKb !== 0 ? 9 : 4;
  steerKb += THREE.MathUtils.clamp(want - steerKb, -rate * dt, rate * dt);
  let steer = steerKb;
  let up = p('KeyE', 'ShiftRight'), down = p('KeyQ', 'ControlRight');
  let pause = p('Escape', 'KeyP'), restart = p('KeyR', 'Enter');
  const toggleAuto = p('KeyT');
  const toggleView = p('KeyC', 'KeyV');
  let trick = k('ShiftLeft', 'KeyX') || touchState.trick ? 1 : 0;
  const pad = navigator.getGamepads?.().find((g) => g && g.connected);
  if (pad) {
    const b = (i: number) => pad.buttons[i]?.pressed ?? false;
    const edge = (i: number) => b(i) && !padPrev[i];
    const rt = pad.buttons[7]?.value ?? 0, lt = pad.buttons[6]?.value ?? 0;
    if (rt > 0.02) thr = Math.max(thr, rt);
    if (lt > 0.02) brk = Math.max(brk, lt);
    const ax = pad.axes[0] ?? 0;
    if (Math.abs(ax) > 0.08) steer = Math.sign(ax) * Math.pow((Math.abs(ax) - 0.08) / 0.92, 1.35);
    up = up || edge(5) || edge(1); down = down || edge(4) || edge(2);
    if (b(0) || b(3)) trick = 1;
    pause = pause || edge(9); restart = restart || edge(0) && state !== 'ride';
    padPrev = pad.buttons.map((x) => x.pressed);
  }
  pressed.clear();
  return { throttle: thr, brake: brk, steer, shiftUp: up, shiftDown: down, pause, restart, toggleAuto, toggleView, trick };
}

// ---------------------------------------------------------------- game state

type State = 'menu' | 'ride' | 'crash' | 'over' | 'paused';
let state: State = 'menu';
let sim = new BikeSim(BIKES[1], cl);
const tumble = new Tumble();
// ---- the crash, seen from outside: the rider thrown down the road, the road marked where they land
const bodyPivot = new THREE.Group();
scene.add(bodyPivot);
let bodyHome: { parent: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion } | null = null;
let camLift = 0;
let bodyK = 1, bleed = 0, crashSide = 1, bodyS = 0, bodyD = 0, bodyWasD = 0, lookOff = 0;
const struck = new Set<number>();
const crashDir = new THREE.Vector3(0, 0, -1), lastBlot = new THREE.Vector3(), camWant = new THREE.Vector3();
const BLOTS = 56;
const blots = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff';
  for (let i = 0; i < 9; i++) { const a = Math.random() * 6.3, r = Math.random() * 20; g.beginPath(); g.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 12 + Math.random() * 20, 9 + Math.random() * 14, Math.random() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3, r = 34 + Math.random() * 26; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1 + Math.random() * 3.5, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a0606, roughness: 0.28, alphaMap: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), BLOTS);
  m.frustumCulled = false; m.count = 0; m.renderOrder = 2;
  scene.add(m);
  return m;
})();
let blotN = 0;
const blotM = new THREE.Matrix4(), blotQ = new THREE.Quaternion(), blotS = new THREE.Vector3(), blotP = new THREE.Vector3();
/** the ground at a place on the road, and under the thrown rider (who is not where the bike slid to) */
const groundAt = (s: number, d: number) => cl.heightAt(s) + (exits.surface(s, d)?.h ?? (Math.abs(d) > layout.edge ? groundOffset(s, d, layout.edge, seed) : 0));
const crashGround = () => groundAt(bodyS, bodyD);
function blot(at: THREE.Vector3, size: number, along?: THREE.Vector3) {
  const yaw = along && along.lengthSq() > 0.01 ? Math.atan2(along.x, along.z) : Math.random() * 6.3;
  blotQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
  blotS.set(size, 1, size * (along ? 1.9 : 1));
  blots.setMatrixAt(blotN % BLOTS, blotM.compose(blotP.set(at.x, crashGround() + 0.02, at.z), blotQ, blotS));
  blotN++;
  blots.count = Math.min(BLOTS, blotN);
  blots.instanceMatrix.needsUpdate = true;
  lastBlot.copy(at);
}
/** back on the bike, clean, for the next ride */
function seatRider() {
  const g = rider.body.group;
  if (bodyHome && g.parent !== bodyHome.parent) { bodyHome.parent.add(g); g.position.copy(bodyHome.p); g.quaternion.copy(bodyHome.q); g.scale.set(1, 1, 1); }
  g.visible = true;
  rider.body.blood.value = 0;
  blotN = 0; blots.count = 0;
  traffic.hazards.length = 0; struck.clear(); lookOff = 0;
}
// ---- door mirrors the bike has taken off, bouncing down the road
const debris = Array.from({ length: 3 }, () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.08), new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.35, metalness: 0.2 }));
  mesh.visible = false; mesh.castShadow = true;
  scene.add(mesh);
  const t = new Tumble(); t.radius = 0.06; t.rest = 0.45; t.drag = 1.3;
  return { mesh, t, life: 0, d: 0 };
});
let debrisN = 0;
function clipMirror(c: Car, away: number) {
  // a knock, not a crash: shoved off the car a hand's width, the bars shaken, a little speed gone
  sim.knock(away * 0.1, away * 0.018, 0.01, 0.28);
  rider.gust(-away, 1);
  sound.smash();
  c.startle = 0.6;
  setTimeout(() => { if (state === 'ride') sound.horn(-away, Math.abs(sim.v - c.speed * c.dir), false); }, 140 + Math.random() * 200);
  run.mirrors++;
  const pts = mode.scored ? Math.round(300 * Math.max(1, run.mult)) : 0;
  run.score += pts;
  pop('Mirror', pts, 'razor');
  // the mirror itself, off down the road
  const d = debris[debrisN++ % debris.length];
  const hd = cl.at(traffic.mirrorS(c), c.d + away * (c.v.W / 2 + 0.12), d.mesh.position);
  d.mesh.position.y += 1.1;
  d.mesh.quaternion.identity();
  const f = tmpV.set(Math.sin(hd), 0, -Math.cos(hd));
  const vel = f.clone().multiplyScalar(c.speed * c.dir * 0.55 + sim.v * 0.3).add(new THREE.Vector3(Math.cos(hd), 0, Math.sin(hd)).multiplyScalar(away * (1.5 + Math.random() * 2)));
  d.t.start(d.mesh, vel);
  d.t.v.y -= 1.5;
  d.mesh.visible = true; d.life = 5; d.d = c.d + away * (c.v.W / 2 + 0.4);
}
let tAll = 0, timeScale = 1, crashT = 0;
const run = { score: 0, combo: 0, comboT: 0, mult: 1, nears: 0, bestCombo: 0, splits: 0, oncoming: 0, lastPass: { t: -9, side: 0 }, banked: 0, startT: 0, trick: '' as '' | 'wheelie' | 'stoppie', trickDist: 0, trickPts: 0, bestWheelie: 0, bestStoppie: 0, razors: 0, draftT: 0, slings: 0, exits: 0, towId: 0, towHold: 0, towAt: -9, goalsDone: 0, mirrors: 0 };
const slide = { v: 0, lean: 0 };

function newRun(attract = false) {
  const spec = BIKES.find((b) => b.id === save.bike) ?? BIKES[1];
  sim = new BikeSim(spec, cl);
  sim.autoShift = save.auto;
  rider.setPaint(spec.color, spec.id);
  const ours = layout.lanes.filter((l) => l.dir > 0).sort((a, b) => a.d - b.d);
  sim.s = 200;
  if (attract) { sim.d = layout.edge - 1.4; sim.v = 0; sim.gear = 1; }
  else { sim.d = ours[Math.floor(ours.length / 2)].d; sim.v = 27; sim.gear = 3; }
  sim.rpm = spec.idle;
  traffic.reset();
  traffic.populate(sim.s);
  // keep the start clear
  traffic.cars = traffic.cars.filter((c) => { const ok = !(c.dir > 0 && ((Math.abs(c.s - sim.s) < 40) || (c.s - sim.s > 0 && c.s - sim.s < 260 && Math.abs(c.d - sim.d) < 2.5))); if (!ok) traffic.drop(c); return ok; });
  Object.assign(run, { score: 0, combo: 0, comboT: 0, mult: 1, nears: 0, bestCombo: 0, splits: 0, oncoming: 0, lastPass: { t: -9, side: 0 }, banked: 0, startT: tAll, trick: '', trickDist: 0, trickPts: 0, bestWheelie: 0, bestStoppie: 0, razors: 0, draftT: 0, slings: 0, exits: 0, towId: 0, towHold: 0, towAt: -9, goalsDone: 0, mirrors: 0 });
  pickGoals();
  if (rider.camera.parent !== rider.head) { rider.head.add(rider.camera); rider.camera.position.set(0, 0, 0); rider.camera.quaternion.identity(); rider.camera.rotation.x = -0.2; }
  rider.cockpit.visible = true;
  seatRider();
  timeScale = 1;
  post.cut();
  post.grade.uniforms.get('uFade')!.value = 0;
  streamChunks(sim.s, 99);
}

// ---------------------------------------------------------------- UI

const ui = $('#ui');
ui.innerHTML = `
<div class="hud" hidden>
  <div class="score"><b class="pts">0</b><span class="mult"></span><i class="ct"><u></u></i></div>
  <div class="pops"></div>
  <div class="goals"></div>
  <div class="draft" hidden><b>Slipstream</b><i><u></u></i></div>
  <div class="speedo"><b class="spd">0</b><span class="unit">mph</span><span class="gear">3</span></div>
  <div class="hint"></div>
  <div class="trick" hidden><b></b><i><u></u></i><span></span></div>
</div>
<div class="touch" ${touch ? '' : 'hidden'}>
  <button data-t="left" aria-label="Lean left">◀</button><button data-t="right" aria-label="Lean right">▶</button>
  <button data-t="trick" class="pedal trick">TRICK</button><button data-t="brake" class="pedal">BRAKE</button><button data-t="gas" class="pedal gas">GAS</button>
</div>
<div class="menu" hidden></div>
<div class="card" hidden></div>
<div class="pause" hidden><div class="pbox"><h2>Paused</h2><button data-a="resume" class="primary">Resume</button><button data-a="restart">Restart</button><button data-a="menu">Menu</button><p class="keys">Esc to resume</p></div></div>
`;
const hud = $('.hud', ui), menu = $('.menu', ui), card = $('.card', ui), pauseEl = $('.pause', ui);
for (const b of ui.querySelectorAll<HTMLButtonElement>('.touch button')) {
  const k = b.dataset.t as keyof typeof touchState;
  const on = (v: boolean) => (e: Event) => { e.preventDefault(); touchState[k] = v; b.classList.toggle('on', v); sound.start(); };
  b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointercancel', on(false)); b.addEventListener('pointerleave', on(false));
}
pauseEl.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('button')?.dataset.a;
  if (a === 'resume') setPaused(false);
  if (a === 'restart') { setPaused(false); startRide(); }
  if (a === 'menu') { setPaused(false); showMenu(); }
});

const fmtSpeed = (v: number) => Math.round(save.units === 'mph' ? v * 2.23694 : v * 3.6);
const unit = () => (save.units === 'mph' ? 'mph' : 'km/h');
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

function showMenu() {
  state = 'menu';
  hud.hidden = true; card.hidden = true; pauseEl.hidden = true;
  setupMode(mode, save.time === 'auto' ? mode.time : save.time);
  newRun(true);
  const bikeBtns = BIKES.map((b) => `<button class="bk ${b.id === save.bike ? 'on' : ''}" data-bike="${b.id}"><i style="background:${b.color}"></i><b>${b.name}</b><span>${b.hp} hp · ${b.blurb}</span></button>`).join('');
  const modeBtns = MODES.map((m) => `<button class="md ${m.id === mode.id ? 'on' : ''}" data-mode="${m.id}"><b>${m.name}</b><span>${m.blurb}</span>${m.scored ? `<em>${save.best[m.id] ? 'Best ' + fmt(save.best[m.id]!) : 'No run yet'}</em>` : '<em>Untimed</em>'}</button>`).join('');
  const times: (TimeId | 'auto')[] = ['auto', 'day', 'golden', 'dusk', 'overcast', 'night'];
  const tnames: Record<string, string> = { auto: 'Mode default', day: 'Sunny', dusk: 'Dusk', overcast: 'Overcast', golden: 'Golden hour', night: 'Night' };
  menu.innerHTML = `
    <div class="mwrap">
      <div class="brand"><h1>SPLIT<span>LINE</span></h1><p><b class="lvl">Rider level ${level()}</b> Highway traffic. One bike. No second chances.</p></div>
      <div class="cols">
        <section><h3>Ride</h3><div class="modes">${modeBtns}</div></section>
        <section><h3>Bike</h3><div class="bikes">${bikeBtns}</div>
          <h3>Settings</h3>
          <div class="opts">
            <label>Time <select data-o="time">${times.map((t) => `<option value="${t}" ${save.time === t ? 'selected' : ''}>${tnames[t]}</option>`).join('')}</select></label>
            <label>Weather <select data-o="weather">${(['dynamic', 'clear', 'cloudy', 'drizzle', 'rain', 'storm', 'fog'] as WeatherPick[]).map((w) => `<option value="${w}" ${save.weather === w ? 'selected' : ''}>${w === 'dynamic' ? 'Dynamic (changes)' : WSTATES[w].name}</option>`).join('')}</select></label>
            <label>Camera <select data-o="view"><option value="pov" ${save.view === 'pov' ? 'selected' : ''}>First person</option><option value="chase" ${save.view === 'chase' ? 'selected' : ''}>Chase</option></select></label>
            <label>Gears <select data-o="auto"><option value="1" ${save.auto ? 'selected' : ''}>Automatic</option><option value="0" ${!save.auto ? 'selected' : ''}>Manual (Q / E)</option></select></label>
            <label>Units <select data-o="units"><option value="mph" ${save.units === 'mph' ? 'selected' : ''}>mph</option><option value="kmh" ${save.units === 'kmh' ? 'selected' : ''}>km/h</option></select></label>
            <label>Motion blur <select data-o="blur"><option value="0" ${save.blur === 0 ? 'selected' : ''}>Off</option><option value="0.6" ${save.blur === 0.6 ? 'selected' : ''}>Subtle</option><option value="1" ${save.blur === 1 ? 'selected' : ''}>Real</option><option value="1.6" ${save.blur === 1.6 ? 'selected' : ''}>Heavy</option></select></label>
            <label>Graphics <select data-o="gfx"><option value="full" ${!LITE ? 'selected' : ''}>Full</option><option value="cb" ${LITE ? 'selected' : ''}>Chromebook mode</option></select></label>
            <label>Volume <input data-o="volume" type="range" min="0" max="1" step="0.05" value="${save.volume}"></label>
          </div>
        </section>
      </div>
      <button class="go primary">Ride <kbd>Enter</kbd></button>
      <p class="keys">${touch ? 'Left buttons lean, right buttons gas and brake. TRICK with gas is a wheelie, with brake a stoppie.' : '<b>W</b> throttle · <b>S</b> brake · <b>A D</b> lean · <b>Shift</b> wheelie (with W) / stoppie (with S) · <b>Q E</b> shift · <b>C</b> camera · <b>Esc</b> pause · gamepad: triggers + left stick'}</p>
    </div>`;
  menu.hidden = false;
  menu.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.onclick = () => {
    const m = MODES.find((x) => x.id === b.dataset.mode)!;
    save.mode = m.id; persist();
    mode = m;
    showMenu();
  });
  menu.querySelectorAll<HTMLButtonElement>('[data-bike]').forEach((b) => b.onclick = () => {
    save.bike = b.dataset.bike!; persist();
    menu.querySelectorAll('[data-bike]').forEach((x) => x.classList.toggle('on', x === b));
    const spec = BIKES.find((x) => x.id === save.bike)!;
    rider.setPaint(spec.color, spec.id);
    sim = new BikeSim(spec, cl); sim.s = 200; sim.d = layout.edge - 1.4;
  });
  menu.querySelectorAll<HTMLSelectElement | HTMLInputElement>('[data-o]').forEach((el) => el.onchange = el.oninput = () => {
    const o = el.dataset.o!;
    if (o === 'time') { save.time = el.value as TimeId | 'auto'; applyLook(save.time === 'auto' ? mode.time : save.time); }
    if (o === 'weather') { save.weather = el.value as WeatherPick; resetWeather(); }
    if (o === 'view') save.view = el.value as 'pov' | 'chase';
    if (o === 'auto') save.auto = el.value === '1';
    if (o === 'units') { save.units = el.value as 'mph' | 'kmh'; rider.units = save.units; }
    if (o === 'blur') { save.blur = parseFloat(el.value); post.blurStrength = save.blur; if (LITE) applyCb(); }
    if (o === 'gfx') { setChromebook(el.value === 'cb'); persist(); location.reload(); return; }
    if (o === 'volume') { save.volume = parseFloat(el.value); sound.setVolume(save.volume); }
    persist();
  });
  $('.go', menu).onclick = () => startRide();
}

function startRide() {
  sound.start();
  menu.hidden = true; card.hidden = true;
  if (state === 'over' || state === 'crash' || state === 'menu') {
    // a fresh stretch of road each run
    setupMode(mode, save.time === 'auto' ? mode.time : save.time);
  }
  newRun();
  state = 'ride';
  hud.hidden = false;
  $('.pts', hud).textContent = '0';
  $('.score', hud).hidden = !mode.scored;
  save.rides++; persist();
  hint(save.seenHelp ? '' : touch ? 'Hold GAS. Lean with the left buttons.' : 'Hold W for throttle, A / D to lean. Pass cars close for points.', 5);
  save.seenHelp = true; persist();
}

let hintT = 0;
function hint(text: string, secs: number) { const el = $('.hint', hud); el.textContent = text; el.classList.toggle('on', !!text); hintT = secs; }

// ---------------------------------------------------------------- goals and the rider's level

/** every ride sets three things to do; each done pays a bonus and experience. The level raises the asks. */
const level = () => Math.floor(Math.sqrt((save.xp || 0) / 400)) + 1;
const levelSpan = (l: number) => [(l - 1) * (l - 1) * 400, l * l * 400];
interface Goal { text: string; need: number; get: () => number; done: boolean }
let goals: Goal[] = [];
function pickGoals() {
  const L = level(), k = Math.min(2.6, 1 + (L - 1) * 0.12);
  const mph = save.units === 'mph';
  const top = 140 + Math.min(6, L - 1) * 8;                       // mph
  const far = 1.5 * k;                                            // miles
  const pool: Goal[] = [
    { text: `${Math.round(10 * k)} near misses`, need: Math.round(10 * k), get: () => run.nears, done: false },
    { text: `${Math.round(3 * k)} razor passes`, need: Math.round(3 * k), get: () => run.razors, done: false },
    { text: `${Math.round(3 * k)} lane splits`, need: Math.round(3 * k), get: () => run.splits, done: false },
    { text: `Hit ${mph ? top : Math.round(top * 1.609)} ${mph ? 'mph' : 'km/h'}`, need: top / 2.237, get: () => sim.topSpeed, done: false },
    { text: `Wheelie ${Math.round(120 * k)} m`, need: Math.round(120 * k), get: () => Math.max(run.bestWheelie, run.trick === 'wheelie' ? run.trickDist : 0), done: false },
    { text: `Ride ${mph ? far.toFixed(1) + ' miles' : (far * 1.609).toFixed(1) + ' km'}`, need: far * 1609.34, get: () => sim.distance, done: false },
    { text: `${Math.round(6 * k)} s in a slipstream`, need: Math.round(6 * k), get: () => run.draftT, done: false },
    { text: `${Math.max(1, Math.round(1.5 * k))} slingshot${Math.round(1.5 * k) > 1 ? 's' : ''}`, need: Math.max(1, Math.round(1.5 * k)), get: () => run.slings, done: false },
    { text: `A chain of ${Math.round(6 * k)}`, need: Math.round(6 * k), get: () => run.bestCombo, done: false },
  ];
  pool.push({ text: 'Clip a mirror off a car', need: 1, get: () => run.mirrors, done: false });
  if (mode.layout === 'divided') pool.push({ text: 'Take an exit', need: 1, get: () => run.exits, done: false });
  goals = [];
  while (goals.length < 3 && pool.length) goals.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  drawGoals();
}
function drawGoals() {
  const el = $('.goals', hud);
  if (el) el.innerHTML = goals.map((g) => `<div class="${g.done ? 'done' : ''}"><i></i>${g.text}</div>`).join('');
}
function checkGoals() {
  for (const g of goals) {
    if (g.done || g.get() < g.need) continue;
    g.done = true;
    run.goalsDone++;
    const bonus = mode.scored ? Math.round(1500 * (1 + (level() - 1) * 0.1)) : 0;
    run.score += bonus;
    pop('Goal: ' + g.text, bonus, 'goal');
    sound.click(0.8);
    drawGoals();
  }
}

function pop(text: string, pts: number, kind: string) {
  const el = h(`<div class="pop ${kind}"><b>${text}</b>${pts ? `<span>+${fmt(pts)}</span>` : ''}</div>`);
  $('.pops', hud).prepend(el);
  setTimeout(() => el.remove(), 1500);
  const all = $('.pops', hud).children;
  for (let i = 4; i < all.length; i++) all[i].remove();
}

function setPaused(p: boolean) {
  if (p && state === 'ride') { state = 'paused'; pauseEl.hidden = false; sound.suspend(); }
  else if (!p && state === 'paused') { state = 'ride'; pauseEl.hidden = true; sound.resume(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

function onPass(e: { car: Car; gap: number; rel: number }) {
  if (state !== 'ride') return;
  const side = Math.sign(e.car.d - sim.d) || 1;
  if (e.gap < 1.6 && e.gap > -0.5) {
    sound.whoosh(side, Math.max(0, 1 - e.gap / 1.6), e.rel);
    // (and its bow wave: a shove and a shake, harder the closer and the faster the pass)
    rider.gust(side, Math.max(0, 1 - e.gap / 1.6) * Math.min(1, e.rel / 45) * (e.car.v.truck ? 1.5 : 1));
  }
  // a driver buzzed that close hits the horn a beat later, and the brake
  if (e.gap < 0.8 && e.rel > 8 && Math.random() < (e.gap < 0.35 ? 0.6 : 0.25)) {
    const car = e.car;
    car.startle = 0.5 + Math.random() * 0.4;
    setTimeout(() => { if (state === 'ride') sound.horn(side, e.rel, car.v.truck); }, 90 + Math.random() * 160);
  }
  // out of its slipstream and past: a slingshot
  if (e.car.id === run.towId && run.towHold > 1.2 && tAll - run.towAt < 3.5 && e.car.dir > 0) {
    run.slings++; run.towHold = 0;
    const pts = mode.scored ? Math.round(400 * Math.max(1, run.mult)) : 0;
    run.score += pts;
    pop('Slingshot', pts, 'split');
  }
  if (!mode.scored || sim.v < 20 || e.gap > 1.5) return;
  const close = Math.max(0, 1 - Math.max(0, e.gap) / 1.5);
  const label = e.gap < 0.35 ? 'Razor' : e.gap < 0.8 ? 'Close' : 'Near miss';
  if (e.gap < 0.35) run.razors++;
  const speedK = 0.6 + Math.min(1.8, sim.v / 45);
  let pts = Math.round((60 + 440 * close * close) * speedK);
  const split = tAll - run.lastPass.t < 0.35 && run.lastPass.side === -side;
  run.lastPass = { t: tAll, side };
  run.combo++;
  run.nears++;
  run.comboT = 4;
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  run.mult = Math.min(8, 1 + Math.floor(run.combo / 3) * 0.5);
  if (e.car.dir < 0) pts *= 2;
  const onOne = sim.pitch > 0.15;
  if (onOne) pts *= 2;
  if (split) { pts *= 2; run.splits++; pop('Lane split', pts * run.mult, 'split'); }
  else pop(onOne ? 'Wheelie pass' : e.car.dir < 0 ? 'Oncoming' : label, pts * run.mult, onOne || e.gap < 0.35 ? 'razor' : '');
  run.score += pts * run.mult;
}

function crash(why: string, carHit?: Car) {
  if (state !== 'ride') return;
  (window as unknown as { __why?: string }).__why = why;
  if (Q.get('nocrash') === '1') return;
  sound.strip(0, 60); rider.rumble = 0; sim.draft = 0;
  state = 'crash';
  crashT = 0;
  sound.crash();
  // the body leaves the bike with the bike's velocity (plus whatever the car gave it)
  const fwd = new THREE.Vector3();
  const hh = cl.at(sim.s, 0, fwd) + sim.psi;
  const vel = new THREE.Vector3(Math.sin(hh), 0, -Math.cos(hh)).multiplyScalar(sim.v);
  if (carHit) vel.multiplyScalar(0.55).add(new THREE.Vector3(Math.sin(hh), 0, -Math.cos(hh)).multiplyScalar(carHit.speed * carHit.dir * 0.4));
  vel.add(new THREE.Vector3(Math.cos(hh), 0, Math.sin(hh)).multiplyScalar(sim.v * Math.sin(sim.psi) * 0.5 + (Math.random() - 0.5) * 3));
  const wp = new THREE.Vector3(); const wq = new THREE.Quaternion();
  rider.camera.getWorldPosition(wp); rider.camera.getWorldQuaternion(wq);
  scene.add(rider.camera);
  rider.camera.position.copy(wp); rider.camera.quaternion.copy(wq);
  slide.v = sim.v * 0.85; slide.lean = sim.lean;
  // the rider leaves the bike: the body turns about its hips, thrown with what speed the crash left it
  const g = rider.body.group;
  if (!bodyHome) bodyHome = { parent: g.parent!, p: g.position.clone(), q: g.quaternion.clone() };
  rider.hideUnseen(false);
  rider.root.updateMatrixWorld(true);
  rider.body.hips(bodyPivot.position);
  bodyPivot.quaternion.identity();
  bodyPivot.updateMatrixWorld(true);
  bodyPivot.attach(g);
  tumble.radius = 0.24; tumble.rest = 0.3; tumble.drag = 0.35; tumble.mu = 0.72;
  tumble.onHit = (sp) => {
    // every landing opens the leathers a little more and leaves its mark on the road
    bleed = Math.min(1, bleed + 0.3 + sp * 0.05);
    rider.body.blood.value = Math.min(0.58, rider.body.blood.value + 0.09 + sp * 0.022);
    blot(tumble.p, 0.45 + sp * 0.09);
    sound.click(1);
  };
  tumble.start(bodyPivot, vel);
  // (thrown a metre or two up, not into the sky: the speed goes into the tumble down the road)
  tumble.v.y = vel.y + 2 + Math.random() * 2.2 + (carHit ? Math.min(2.5, Math.abs(sim.v - carHit.speed * carHit.dir) * 0.05) : 0);
  bodyK = 1; bleed = 0; bodyS = sim.s; bodyD = bodyWasD = sim.d; lookOff = 0;
  struck.clear(); if (carHit) struck.add(carHit.id);
  camLift = 0;
  rider.body.blood.value = carHit ? 0.14 : 0.05;
  rider.body.ragdoll(tAll, 1, true);
  // (off the bike the figure is no longer folded onto the seat: its hips are put back on the point it turns about)
  g.position.sub(rider.body.hips(tmpA).sub(bodyPivot.position));
  crashDir.set(vel.x, 0, vel.z); if (crashDir.lengthSq() < 1) crashDir.set(Math.sin(hh), 0, -Math.cos(hh)); crashDir.normalize();
  crashSide = sim.d > layout.edge * 0.5 ? -1 : 1;
  post.cut();
  timeScale = 0.3;
  hud.hidden = true;
  run.combo = 0;
  void why;
}

function gameOver() {
  state = 'over';
  const best = save.best[mode.id] ?? 0;
  const isBest = mode.scored && run.score > best;
  // experience: what the ride scored, how far it went, and the goals it met
  const was = level();
  const gained = Math.round(run.score / 120 + sim.distance / 40 + run.goalsDone * 250);
  save.xp = (save.xp || 0) + gained; persist();
  const now2 = level(), [lo, hi] = levelSpan(now2);
  if (isBest) { save.best[mode.id] = Math.round(run.score); persist(); }
  const dist = sim.distance / (save.units === 'mph' ? 1609.34 : 1000);
  card.innerHTML = `<div class="cbox">
    <p class="kicker">${mode.name}</p>
    <h2>${isBest ? 'New best' : 'Wrecked'}</h2>
    ${mode.scored ? `<div class="big">${fmt(run.score)}</div>` : ''}
    <div class="stats">
      <div><b>${dist.toFixed(2)}</b><span>${save.units === 'mph' ? 'miles' : 'km'}</span></div>
      <div><b>${fmtSpeed(sim.topSpeed)}</b><span>top ${unit()}</span></div>
      <div><b>${run.nears}</b><span>near misses</span></div>
      <div><b>${run.bestCombo}</b><span>best chain</span></div>
      <div><b>${run.splits}</b><span>lane splits</span></div>
    </div>
    <div class="goalrow">${goals.map((g) => `<span class="${g.done ? 'done' : ''}">${g.text}</span>`).join('')}</div>
    <div class="xp"><b>${now2 > was ? 'Level up: rider level ' + now2 : 'Rider level ' + now2}</b><span>+${fmt(gained)} XP</span><i><u style="width:${Math.round(((save.xp - lo) / (hi - lo)) * 100)}%"></u></i></div>
    ${mode.scored ? `<p class="best">Best ${fmt(Math.max(best, run.score))}</p>` : ''}
    <div class="row"><button class="primary" data-a="again">Ride again <kbd>R</kbd></button><button data-a="menu">Menu</button></div>
  </div>`;
  card.hidden = false;
  card.querySelector<HTMLButtonElement>('[data-a="again"]')!.onclick = () => startRide();
  card.querySelector<HTMLButtonElement>('[data-a="menu"]')!.onclick = () => showMenu();
}

// ---------------------------------------------------------------- collisions

function collide(dt: number) {
  // traffic
  for (const c of traffic.near(sim.s, sim.d, 12)) {
    const ds = c.s - sim.s, dd = c.d - sim.d;
    const ox = c.v.W * 0.43 + 0.3 - Math.abs(dd), oz = c.v.L * 0.48 + 0.95 - Math.abs(ds);
    // a door mirror stands a hand's width proud of the body: the bar end takes it off before anything else touches
    if (!c.v.truck && ox > -0.3 && ox <= 0.1 && Math.abs(traffic.mirrorS(c) - sim.s) < 0.8 && Math.abs(sim.v - c.speed * c.dir) > 4) {
      const bit = traffic.mirrorBit(c, dd < 0);
      if (!((c.mir ?? 0) & bit)) { c.mir = (c.mir ?? 0) | bit; clipMirror(c, -Math.sign(dd) || 1); continue; }
    }
    if (ox > 0 && oz > 0) {
      // rubbing a car's flank at a shallow angle: pushed off it with the bars shaking; anything else is a crash
      const beside = Math.abs(ds) < c.v.L * 0.48 - 0.2;
      const latV = sim.v * Math.sin(sim.psi) - (c.d - (c.prevD ?? c.d)) / Math.max(dt, 1e-3);
      if (beside && ox < 0.18 && Math.abs(latV) < 3.2 && !c.v.truck) {
        const away = -Math.sign(dd);
        sim.knock(away * (ox + 0.02), away * 0.035, 0.03, 0.55);
        sound.click(0.9); sound.whoosh(-away, 1, 10);
        hint('', 0);
        pop('Rubbed', 0, 'razor');
        continue;
      }
      crash('car', c); return;
    }
  }
  // barriers, rails, piers
  for (const [s0, s1, d0, d1] of solidsCache) {
    if (sim.s < s0 - 1 || sim.s > s1 + 1) continue;
    const r = 0.35;
    if (sim.d + r > d0 && sim.d - r < d1) {
      const latV = sim.v * Math.sin(sim.psi);
      const pier = s1 - s0 < 20;
      if (pier || Math.abs(latV) > 4.5 || sim.v > 5 && Math.abs(sim.psi) > 0.35) { crash('wall'); return; }
      // a glancing scrape: pushed back off it
      const mid = (d0 + d1) / 2;
      sim.d = sim.d < mid ? d0 - r - 0.01 : d1 + r + 0.01;
      sim.psi = -sim.psi * 0.3;
      sim.v *= 1 - 0.6 * dt;
      sim.lean *= 0.7;
      if (Math.random() < 0.3) sound.click(0.6);
    }
  }
  const sf = exits.surface(sim.s, sim.d);
  sim.grade = sf ? sf.slope : 0;
  sim.offroad = sf ? (sf.paved ? 0 : Math.min(1, sf.out / 1.5)) : Math.abs(sim.d) > layout.edge ? Math.min(1, (Math.abs(sim.d) - layout.edge) / 1.5) : 0;
  // over the top of an interchange: the quiet way round a jam
  if (sf && sf.paved && sf.h > 6 && rampSeen !== exits.station(sim.s)) { rampSeen = exits.station(sim.s); run.score += 250; run.exits++; pop('Took the exit', 250, 'razor'); }
  if (sim.offroad > 0.6 && sim.v > 40 && Math.random() < dt * 0.8) crash('grass');
}

// ---------------------------------------------------------------- the loop

const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
const mbCars: { a: THREE.Vector3; b: THREE.Vector3; r: number; disp: THREE.Vector3 }[] = Array.from({ length: 12 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 1, disp: new THREE.Vector3() }));
let last = performance.now();
let frameAvg = 16, govT = 0;
// Chromebook mode's own ladder: [megapixels drawn, motion blur, anti-aliasing]. A small integrated GPU is
// bound by the pixels it shades, so the steps are in pixels (whatever the screen's size), then the two
// costly lens passes. It starts low in the middle, gives pixels back when the frame rate sags and takes
// more, then the blur, then the anti-aliasing, when there is room.
const CB_STEPS: [number, number, number, number][] = [[0.17, 0, 0, 0.5], [0.2, 0, 0, 0.7], [0.24, 0, 0, 1], [0.33, 0, 0, 1], [0.45, 0, 0, 1], [0.45, 1, 0, 1], [0.6, 1, 0, 1], [0.6, 1, 1, 1], [0.85, 1, 1, 1], [1.2, 1, 1, 1]];
let cbLevel = Q.get('cb') ? THREE.MathUtils.clamp(parseInt(Q.get('cb')!, 10), 0, CB_STEPS.length - 1) : 3, cbCalm = 0, cbCeil = CB_STEPS.length - 1, cbCeilT = 0;
function applyCb() {
  const [mp, blur, aa, scene] = CB_STEPS[cbLevel];
  // (the lowest rungs also thin the traffic and shorten the view: fewer pixels do nothing for a slow processor)
  cbScene = scene;
  if (traffic) traffic.density = mode.density * 0.8 * scene;
  if (!Q.get('ratio')) {
    pixelRatio = Math.min(Math.min(window.devicePixelRatio || 1, 1), Math.sqrt((mp * 1e6) / Math.max(1, innerWidth * innerHeight)));
    renderer.setPixelRatio(pixelRatio); post.setSize(innerWidth, innerHeight);
  }
  if (post.mbPass) post.mbPass.enabled = blur > 0 && save.blur > 0;
  post.setAA(aa > 0);
}
if (LITE) applyCb();
let zoneCls = 1;
/** 2: ambient occlusion and sun shadows; 1: shadows only; 0: neither */
let fx = Q.get('fx') ? parseInt(Q.get('fx')!, 10) : 2;
function applyFx() { if (post.ao) post.ao.enabled = fx >= 2; }
// Full mode's ladder: [pixel ratio, samples a pixel, effects (0 none, 1 sun shadows, 2 + ambient occlusion)].
// A frame is counted in screen refreshes, so the frame time alone can only say "too slow", never "room to
// spare": the governor used to go down and never come back up. Now it climbs a rung after six steady
// seconds, steps back at once if that proves too much, and leaves that rung alone for a while.
const Q_ALL: [number, number, number][] = [[0.6, 2, 0], [0.7, 2, 0], [0.8, 2, 1], [0.9, 2, 1], [1, 2, 1], [1, 2, 2], [1.15, 2, 2], [1.25, 4, 2], [1.5, 4, 2]];
// (rungs that differ only in a pixel ratio this screen cannot show are left out)
const Q_STEPS = Q_ALL.filter((st, i) => i === 0 || Math.min(st[0], maxRatio) !== Math.min(Q_ALL[i - 1][0], maxRatio) || st[1] !== Q_ALL[i - 1][1] || st[2] !== Q_ALL[i - 1][2]);
let qLevel = Q.get('q') ? THREE.MathUtils.clamp(parseInt(Q.get('q')!, 10), 0, Q_STEPS.length - 1) : Math.max(0, Q_STEPS.findIndex((st) => st[2] === 2)), qCalm = 0, qCeil = Q_STEPS.length - 1, qCeilT = 0;
function applyQ() {
  const [r, ms, f] = Q_STEPS[qLevel];
  if (!Q.get('ratio')) {
    const nr = Math.min(r, maxRatio);
    if (Math.abs(nr - pixelRatio) > 0.005) { pixelRatio = nr; renderer.setPixelRatio(pixelRatio); post.setSize(innerWidth, innerHeight); }
  }
  post.msaa = ms;
  if (!Q.get('fx')) fx = f;
  applyFx();
}
if (!LITE) applyQ(); else applyFx();

const hudEls = new Map<string, { el: HTMLElement; v: string }>();
function setHud(sel: string, v: string, width = false) {
  let h = hudEls.get(sel);
  if (!h || !h.el.isConnected) hudEls.set(sel, (h = { el: $(sel, hud), v: '\u0000' }));
  if (h.v === v) return;
  h.v = v;
  if (width) h.el.style.width = v; else h.el.textContent = v;
}

function frame(now: number) {
  requestAnimationFrame(frame);
  let rdt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frameAvg += (rdt * 1000 - frameAvg) * 0.05;
  const inp = readInput(rdt);
  if (inp.pause) { if (state === 'ride') setPaused(true); else if (state === 'paused') setPaused(false); }
  if (state === 'paused') { post.render(rdt); return; }
  if (inp.toggleAuto) { save.auto = !save.auto; sim.autoShift = save.auto; persist(); hint(save.auto ? 'Automatic gears' : 'Manual gears: Q down, E up', 2); }
  if (inp.restart && (state === 'over' || state === 'menu')) startRide();
  if (inp.toggleView && state === 'ride') { save.view = save.view === 'pov' ? 'chase' : 'pov'; persist(); hint(save.view === 'pov' ? 'First person (C to change)' : 'Chase camera (C to change)', 1.5); post.cut(); }
  const dt = rdt * timeScale;
  tAll += dt;

  if (state === 'ride' || state === 'menu') {
    const i: Input = state === 'ride' ? inp : { throttle: 0, brake: 1, steer: 0, shiftUp: false, shiftDown: false };
    const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
    for (let k = 0; k < sub; k++) {
      sim.step(dt / sub, i);
      if (state === 'ride' && sim.events.length) {
        if (sim.events.includes('lowside')) { crash('lowside'); break; }
        if (sim.events.includes('highside')) { crash('highside'); break; }
        if (sim.events.includes('loop')) { crash('loop'); break; }
        if (sim.events.includes('endo')) { crash('endo'); break; }
        if (sim.events.includes('land')) sound.click(0.8);
        if (sim.events.includes('scrape') && Math.random() < 0.05) sound.click(0.35);
      }
    }
    if (i.shiftUp || i.shiftDown) sound.click(0.25);
    if (state === 'ride') collide(dt);
    if (state === 'ride') {
      // ---- the slipstream: close behind a vehicle, in line with it, the air is already moving
      let tow = 0, towCar: Car | null = null;
      for (const c of traffic.cars) {
        if (c.dir < 0) continue;
        const gap = c.s - sim.s - c.v.L / 2 - 1;
        const reach = c.v.truck ? 70 : 38;
        if (gap < 0.5 || gap > reach || Math.abs(c.d - sim.d) > c.v.W / 2 + 0.45) continue;
        const k = Math.pow(1 - gap / reach, 1.2) * (c.v.truck ? 1 : 0.8) * THREE.MathUtils.clamp((Math.min(sim.v, c.speed + 30) - 12) / 18, 0, 1);
        if (k > tow) { tow = k; towCar = c; }
      }
      sim.draft += (tow - sim.draft) * Math.min(1, dt * 3.5);
      if (towCar && sim.draft > 0.3) {
        if (run.towId !== towCar.id) { run.towId = towCar.id; run.towHold = 0; }
        run.towHold += dt; run.towAt = tAll; run.draftT += dt;
        if (mode.scored) run.score += 70 * sim.draft * dt * Math.max(1, run.mult);
      }
      const de = $('.draft', hud);
      const showTow = sim.draft > 0.18;
      if (de.hidden === showTow) de.hidden = !showTow;
      if (showTow) setHud('.draft u', `${Math.round(sim.draft * 100)}%`, true);
      // ---- rumble strips: the grooves outside the edge line and inside the median's drum the tyres
      const ad = Math.abs(sim.d), rum = mats.roadU.uRum.value as THREE.Vector3;
      let onStrip = ad > rum.x + 0.25 && ad < rum.x + 0.75;
      if (onStrip && sim.d > 0) for (const ax of mats.roadU.uAux.value as THREE.Vector2[]) if (sim.s > ax.x && sim.s < ax.y) onStrip = false;
      if (rum.z > 0 && ad > rum.y - 0.75 && ad < rum.y - 0.25) onStrip = true;
      const strip = onStrip && sim.v > 4 && Math.abs(sim.pitch) < 0.05 ? Math.min(1, sim.v / 30) : 0;
      rider.rumble += (strip - rider.rumble) * Math.min(1, dt * 14);
      sound.strip(rider.rumble, sim.v / 0.3);
      checkGoals();
    } else { sim.draft = 0; rider.rumble = 0; sound.strip(0, 60); }
  } else if (state === 'crash' || state === 'over') {
    crashT += rdt;
    timeScale = Math.min(1, timeScale + rdt * (crashT > 1.2 ? 1.2 : 0.1));
    tumble.step(dt, crashGround);
    if (tumble.grounded) {
      // on the road the body lies down: its length falls level and the spin dies
      const u = tmpA.set(0, 1, 0).applyQuaternion(tumble.q), flat = tmpB.set(u.x, 0, u.z);
      if (flat.lengthSq() > 1e-4) tumble.w.addScaledVector(u.cross(flat.normalize()), 14 * dt);
      tumble.w.multiplyScalar(Math.exp(-dt * 3));
      // sliding, it leaves a smear
      if (bleed > 0.1 && tumble.v.length() > 1 && tumble.p.distanceTo(lastBlot) > 0.7) { blot(tumble.p, 0.22 + bleed * 0.4, tumble.v); bleed *= 0.93; }
    }
    {
      // where the body is on the road; the traffic behind brakes for it and for the bike, and a car that
      // cannot stop in time throws it on down the road
      const h0 = cl.at(bodyS, 0, tmpA);
      const ox = tumble.p.x - tmpA.x, oz = tumble.p.z - tmpA.z;
      bodyS += ox * Math.sin(h0) - oz * Math.cos(h0);
      bodyD = ox * Math.cos(h0) + oz * Math.sin(h0);
      if (tumble.p.y - crashGround() < 0.95) for (const [s0, s1, d0, d1] of solidsCache) {
        if (bodyS < s0 - 0.5 || bodyS > s1 + 0.5 || bodyD + 0.28 < d0 || bodyD - 0.28 > d1) continue;
        // a rail or a barrier: the body is stopped by it and thrown back off it
        const to = bodyWasD < (d0 + d1) / 2 ? d0 - 0.3 : d1 + 0.3, lx = Math.cos(h0), lz = Math.sin(h0);
        tumble.p.x += lx * (to - bodyD); tumble.p.z += lz * (to - bodyD);
        const lat = tumble.v.x * lx + tumble.v.z * lz;
        tumble.v.x -= lx * lat * 1.35; tumble.v.z -= lz * lat * 1.35;
        tumble.v.multiplyScalar(0.8);
        if (Math.abs(lat) > 1.5 && tumble.onHit) tumble.onHit(Math.abs(lat));
        bodyD = to;
        break;
      }
      bodyWasD = bodyD;
      traffic.hazards.length = 0;
      traffic.hazards.push({ s: bodyS, d: bodyD }, { s: sim.s, d: sim.d });
      const along = tumble.v.x * Math.sin(h0) - tumble.v.z * Math.cos(h0);
      if (tumble.p.y - crashGround() < 1.1) for (const c of traffic.near(bodyS, bodyD, 3)) {
        const rel = c.speed * c.dir - along;
        if (struck.has(c.id) || Math.abs(c.d - bodyD) > c.v.W / 2 + 0.25 || Math.abs(c.s - bodyS) > c.v.L / 2 + 0.3 || rel * c.dir < 3) continue;
        struck.add(c.id);
        const side = Math.sign(bodyD - c.d) || 1;
        tumble.v.set(Math.sin(h0), 0, -Math.cos(h0)).multiplyScalar(c.speed * c.dir * 0.85).add(tmpB.set(Math.cos(h0), 0, Math.sin(h0)).multiplyScalar(side * (1.5 + Math.random() * 2.5)));
        tumble.v.y = Math.min(7, 2.5 + Math.abs(rel) * 0.14);
        tumble.w.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 12);
        tumble.p.y += 0.25; tumble.settled = false; tumble.t = 0;
        rider.body.blood.value = Math.min(0.66, rider.body.blood.value + 0.2);
        bleed = 1;
        blot(tumble.p, 0.9);
        c.startle = 2.5;
        sound.crash();
        crashT = Math.min(crashT, 3.4);
      }
    }
    bodyPivot.position.copy(tumble.p); bodyPivot.quaternion.copy(tumble.q);
    bodyK += ((tumble.grounded ? Math.min(1, tumble.v.length() / 14) * 0.7 : 1) - bodyK) * Math.min(1, dt * 5);
    rider.body.ragdoll(tAll, bodyK);
    {
      // the camera: a witness behind and to one side, keeping the body in the frame
      const cam = rider.camera, gy = crashGround();
      camWant.copy(tumble.p).addScaledVector(crashDir, -5.2).addScaledVector(tmpV.set(-crashDir.z, 0, crashDir.x), crashSide * 2.6);
      // (traffic drives through where the witness stands: it rises over any roof that comes at it)
      let lift = 0;
      const camS = bodyS - 5.2, camD = bodyD + crashSide * 2.6;
      for (const c of traffic.near(camS, camD, 9)) if (Math.abs(c.d - camD) < c.v.W / 2 + 0.7 && Math.abs(c.s - camS) < c.v.L / 2 + 5) lift = Math.max(lift, c.v.H + 0.7 - 1.7);
      camLift += (lift - camLift) * Math.min(1, rdt * 7);
      camWant.y = gy + 1.7 + camLift + Math.max(0, tumble.p.y - gy) * 0.35;
      cam.position.lerp(camWant, 1 - Math.exp(-rdt * 14));
      cam.position.y = Math.max(cam.position.y, gy + 1.7 + camLift * 0.98);
      cam.up.set(0, 1, 0);
      // (the result card sits in the middle of the screen: the body is kept to the left of it)
      const rx = -(tumble.p.z - cam.position.z), rz = tumble.p.x - cam.position.x, rl = Math.hypot(rx, rz) || 1;
      const wide = cam.aspect > 1.25 ? 0.6 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect * rl : 0;
      lookOff += ((state === 'over' ? wide : 0) - lookOff) * Math.min(1, rdt * 2.5);
      cam.lookAt(tumble.p.x + (rx / rl) * lookOff, tumble.p.y + 0.15 - lookOff * 0.2, tumble.p.z + (rz / rl) * lookOff);
      cam.fov += (48 - cam.fov) * Math.min(1, rdt * 4); cam.updateProjectionMatrix();
      post.setLens(0.05); post.setSpeed(0);
    }
    // the bike slides on down the road on its side
    slide.v = Math.max(0, slide.v - 7 * dt);
    sim.s += slide.v * Math.cos(sim.psi) * dt;
    sim.d += slide.v * Math.sin(sim.psi) * dt;
    slide.lean += (Math.sign(slide.lean || 1) * 1.45 - slide.lean) * Math.min(1, dt * 4);
    sim.lean = slide.lean;
    sim.v = 0; sim.rpm += (sim.spec.idle - sim.rpm) * dt * 2;
    sim.throttle = 0;
    post.grade.uniforms.get('uFade')!.value = Math.min(0.32, Math.max(0, crashT - 4) * 0.2);
    if (state === 'crash' && (crashT > 6.5 || (tumble.settled && crashT > 3.2))) gameOver();
  }

  // tricks: distance on one wheel pays by the metre (more the steeper it is carried), banked when it comes down
  {
    const el = $('.trick', hud);
    const now: '' | 'wheelie' | 'stoppie' = state !== 'ride' ? '' : sim.pitch > 0.12 ? 'wheelie' : sim.pitch < -0.08 ? 'stoppie' : '';
    if (now && now !== run.trick) { run.trick = now; run.trickDist = 0; run.trickPts = 0; }
    if (now) {
      const step = sim.v * dt;
      run.trickDist += step;
      const steep = now === 'wheelie' ? 0.6 + sim.pitch * 1.6 : 1.5 + -sim.pitch * 4;
      run.trickPts += step * steep * (now === 'wheelie' ? 2.2 : 9);
      const deg = Math.round(Math.abs(sim.pitch) * 57.3);
      const danger = now === 'wheelie' ? THREE.MathUtils.clamp((sim.pitch - 0.3) / 0.85, 0, 1) : THREE.MathUtils.clamp(-sim.pitch / 0.7, 0, 1);
      $('b', el).textContent = now === 'wheelie' ? 'WHEELIE' : 'STOPPIE';
      $('span', el).textContent = `${deg}°  ·  ${Math.round(run.trickDist * (save.units === 'mph' ? 3.281 : 1))} ${save.units === 'mph' ? 'ft' : 'm'}`;
      ($('u', el) as HTMLElement).style.width = `${danger * 100}%`;
      el.classList.toggle('hot', danger > 0.78);
      el.hidden = false;
    } else if (run.trick) {
      if (state === 'ride' && run.trickDist > (run.trick === 'wheelie' ? 12 : 3)) {
        const pts = Math.round(run.trickPts);
        if (mode.scored) run.score += pts * run.mult;
        const d = Math.round(run.trickDist * (save.units === 'mph' ? 3.281 : 1));
        pop(`${run.trick === 'wheelie' ? 'Wheelie' : 'Stoppie'} ${d} ${save.units === 'mph' ? 'ft' : 'm'}`, mode.scored ? pts * run.mult : 0, 'split');
        if (run.trick === 'wheelie') run.bestWheelie = Math.max(run.bestWheelie, run.trickDist); else run.bestStoppie = Math.max(run.bestStoppie, run.trickDist);
        run.comboT = Math.max(run.comboT, 3);
      }
      run.trick = '';
      el.hidden = true;
    }
  }

  // scoring over time
  if (state === 'ride') {
    if (run.comboT > 0) { run.comboT -= dt; if (run.comboT <= 0) { run.combo = 0; run.mult = 1; } }
    if (mode.scored && sim.v > 44) run.score += (sim.v - 44) * 1.5 * dt * run.mult;
    if (mode.scored && layout.kind === 'twoway' && sim.d < -0.3 && sim.v > 25) { run.score += 40 * dt * run.mult; run.oncoming += dt; }
  }

  // weather
  weather.update(dt, state === 'ride' ? sim.v : 0);
  applyWeather(dt);

  // the traffic ahead: say so when it thickens or opens up
  if (state === 'ride') {
    const z = traffic.zoneAt(sim.s + 450);
    const cls = z > 1.9 ? 3 : z > 1.25 ? 2 : z < 0.55 ? 0 : 1;
    if (cls !== zoneCls) {
      if (cls === 3) hint('Traffic jam ahead: split the rows', 3);
      else if (cls === 2 && zoneCls < 2) hint('Heavy traffic ahead', 2.5);
      else if (cls === 0) hint('Open road', 2.5);
      zoneCls = cls;
    }
  }

  // world
  traffic.update(dt, tAll, { s: sim.s, d: sim.d, speed: state === 'ride' ? sim.v : state === 'menu' ? 0 : slide.v }, (e) => onPass(e));
  streamChunks(sim.s, 1);
  const lightsOn = Math.max(timeId === 'night' || timeId === 'dusk' ? 1 : timeId === 'golden' ? 0.6 : 0.3, Math.min(1, weather.cur.rain * 3), weather.cur.fog > 0.5 ? 1 : 0, weather.cur.clouds > 0.85 ? 0.8 : 0);
  if (state !== 'crash' && state !== 'over') {
    const fovK = Math.min(1, Math.max(0, (sim.v - 20) / 60));
    rider.place(sim, cl, tAll, dt, inp.steer, fovK);
    rider.view = state === 'menu' ? 'orbit' : save.view;
    const freeCam = !!(window as unknown as { __freeCam?: boolean }).__freeCam;
    if (!freeCam) viewCamera(rider, scene, sim, tAll, rdt);
    {
      // first person: the parts of the bike the eye can never see are not drawn (their shadow has its own meshes)
      const pov = rider.view === 'pov' && !freeCam && Q.get('unseen') !== '0';
      if (pov && !rider.unseenReady) { rider.root.updateMatrixWorld(true); rider.findUnseen(renderer); }
      rider.hideUnseen(pov);
    }
    post.setLens(rider.view === 'pov' ? 0.2 : 0.06);
    post.setSpeed(state === 'ride' ? rider.speedK : 0);
  } else {
    // keep the bike sliding where the sim puts it
    rider.hideUnseen(false);
    const hd = cl.at(sim.s, sim.d, tmpA);
    rider.root.position.copy(tmpA);
    rider.root.rotation.y = -(hd + sim.psi);
    rider.root.rotation.z = sim.lean;
  }
  rider.drawDash(sim, tAll, lightsOn);
  sky.u.uTime.value = tAll;
  sky.mesh.position.copy(rider.camera.getWorldPosition(tmpA));
  if (sun.userData.dir) {
    // the shadow's box follows the rider, a little ahead, moving in whole texels so the shadows don't swim
    const dir = sun.userData.dir as THREE.Vector3;
    const yaw = rider.root.rotation.y;
    const c = tmpB.copy(rider.groundP).add(tmpV.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(22));
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right);
    const tx = 84 / SHADOW_PX;
    const r = Math.round(c.dot(right) / tx) * tx, u = Math.round(c.dot(up) / tx) * tx, d = c.dot(dir);
    c.set(0, 0, 0).addScaledVector(right, r).addScaledVector(up, u).addScaledVector(dir, d);
    sun.target.position.copy(c);
    sun.position.copy(c).addScaledVector(dir, 220);
    sun.castShadow = !LITE && !(window as unknown as { __noShadow?: boolean }).__noShadow && fx >= 1 && sun.intensity > 0.25 && dir.y > 0.03;
  }
  traffic.sync(lightsOn, tmpA);
  {
    // the nearest lamps light the road
    const L = traffic.lamps.sort((a, b) => a[7] - b[7]);
    const RL = mats.roadU.uRL.value as THREE.Vector4[], RC = mats.roadU.uRC.value as THREE.Vector3[];
    const n = Math.min(RL.length, L.length);
    const k = traffic.u.uLampK.value * (timeId === 'night' ? 1.4 : 1);
    for (let i = 0; i < n; i++) { RL[i].set(L[i][0], L[i][1], L[i][2], L[i][6] * k); RC[i].set(L[i][3], L[i][4], L[i][5]); }
    mats.roadU.uRN.value = n;
    // where a lane joins or leaves on the right (the next two interchanges)
    const AUX = mats.roadU.uAux.value as THREE.Vector2[];
    let ai = 0;
    for (const x of exits.at) {
      if (x < sim.s - 900 || ai >= 4) continue;
      if (x > sim.s + 3200) break;
      AUX[ai++].set(x - RAMP.reach, x - RAMP.split + 26); AUX[ai++].set(x + RAMP.split - 26, x + RAMP.reach);
    }
    for (; ai < 4; ai++) AUX[ai].set(-1, -1);
    mats.roadU.uRPM.value = Math.max(timeId === 'night' ? 1 : timeId === 'dusk' ? 0.35 : 0.05, weather.cur.clouds > 0.8 ? 0.3 : 0);
  }

  // the blur's cars: nearest 12
  const camP = tmpA;
  const mbCap = post.mb ? post.mb.cars : 12;
  const sorted = traffic.cars.map((c) => ({ c, d: Math.abs(c.s - sim.s) + Math.abs(c.d - sim.d) })).sort((a, b) => a.d - b.d).slice(0, mbCap);
  sorted.forEach(({ c }, i) => {
    const m = mbCars[i];
    const hd = cl.at(c.s - c.dir * c.v.L / 2, c.d, m.a);
    cl.at(c.s + c.dir * c.v.L / 2, c.d, m.b);
    m.a.y += c.v.H * 0.45; m.b.y += c.v.H * 0.45;
    m.r = Math.max(c.v.W, c.v.H) / 2 + 0.25;
    m.disp.set(Math.sin(hd), 0, -Math.cos(hd)).multiplyScalar(c.speed * c.dir * dt);
  });
  void camP; void tmpB;
  let nmb = sorted.length;
  if (rider.view !== 'pov' && state !== 'crash' && state !== 'over') {
    // the bike moves with the camera: two capsules (body and rider; wheels and belly) keep it sharp
    // without also freezing the road under it
    nmb = Math.min(mbCap - 2, nmb);
    // (in the bike's own frame, so they lean and pitch with it: local +z is the tail)
    rider.root.updateMatrixWorld();
    const yaw = rider.root.rotation.y;
    const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    for (const [y, r, z0, z1] of [[0.98, 0.62, 1.15, -0.25], [0.4, 0.37, 1.25, -0.45]] as const) {
      const m = mbCars[nmb++];
      rider.root.localToWorld(m.a.set(0, y, z0));
      rider.root.localToWorld(m.b.set(0, y, z1));
      m.r = r;
      m.disp.copy(f).multiplyScalar(sim.v * dt);
    }
  }
  for (const d of debris) {
    if (d.life <= 0) continue;
    d.life -= dt;
    d.t.step(dt, () => groundAt(sim.s, d.d));
    d.mesh.position.copy(d.t.p); d.mesh.quaternion.copy(d.t.q);
    if (d.life <= 0) d.mesh.visible = false;
  }
  trees.update(rider.camera.getWorldPosition(tmpW), tAll);
  post.groundP.copy(rider.groundP); post.groundN.copy(rider.groundN);
  post.prepare(rdt, mbCars.slice(0, nmb));

  // sound
  sound.update({
    rpm: sim.rpm, load: state === 'ride' ? sim.throttle : 0.05, thr: sim.throttle, back: sim.backfire, lim: sim.limiter, cut: sim.shiftT > 0.05 ? 1 : 0,
    on: state === 'over' || state === 'crash' ? Math.max(0, 1 - crashT * 0.8) : 1, v: state === 'crash' || state === 'over' ? tumble.v.length() : sim.v, lean: sim.lean, offroad: sim.offroad, muffle: state === 'menu' ? 0.5 : 0,
  });

  // HUD
  if (state === 'ride') {
    // (each figure is written only when it changes: every write to the page costs a restyle)
    setHud('.spd', String(fmtSpeed(sim.v)));
    setHud('.unit', unit());
    setHud('.gear', String(sim.gear));
    setHud('.pts', fmt(run.score));
    setHud('.mult', run.mult > 1 ? `×${run.mult}` : '');
    setHud('.ct u', `${Math.round(Math.max(0, run.comboT / 4) * 100)}%`, true);
    if (hintT > 0) { hintT -= rdt; if (hintT <= 0) hint('', 0); }
  }

  // the governor: hold the screen's frame rate by trading quality, a rung of the ladder at a time
  govT += rdt;
  if (!LITE && govT > 2 && !Q.get('ratio') && !Q.get('fx') && !Q.get('q')) {
    govT = 0;
    if ((qCeilT -= 2) <= 0) qCeil = Q_STEPS.length - 1;
    // (a rung that proved too much is left alone for a while, or the picture would pump)
    if (frameAvg > 19.5 && qLevel > 0) { qCeil = qLevel - 1; qCeilT = 45; qLevel--; qCalm = 0; applyQ(); frameAvg = 17; }
    else if (frameAvg < 17.6 && qLevel < qCeil) { if (++qCalm >= 3) { qLevel++; qCalm = 0; applyQ(); } }
    else qCalm = 0;
  }

  if (LITE && govT > 2 && !Q.get('ratio') && !Q.get('cb')) {
    govT = 0;
    if ((cbCeilT -= 2) <= 0) cbCeil = CB_STEPS.length - 1;
    // (a step that proved too much is not tried again for a while, or the picture would pump)
    if (frameAvg > 24 && cbLevel > 0) { cbCeil = cbLevel - 1; cbCeilT = 45; cbLevel--; cbCalm = 0; applyCb(); frameAvg = 18; }
    else if (frameAvg < 17.6 && cbLevel < cbCeil) { if (++cbCalm >= 3) { cbLevel++; cbCalm = 0; applyCb(); } }
    else cbCalm = 0;
  }

  // (the mirrors first, with last frame's shadows: the bike is hidden for them, and must be in the sun's map)
  // (the very first time there is no map yet for the mirrors' materials to read: draw one)
  if (!LITE && sun.castShadow && !sun.shadow.map) renderer.shadowMap.needsUpdate = true;
  rider.renderMirrors(renderer, scene, LITE);
  renderer.shadowMap.needsUpdate = true;
  post.render(rdt);
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  if (LITE) applyCb();
  post.setSize(innerWidth, innerHeight);
  rider.camera.aspect = innerWidth / innerHeight;
  rider.camera.updateProjectionMatrix();
});

// ---------------------------------------------------------------- boot

async function boot() {
  try {
    step('Loading the road', 0.05);
    const [asphalt, asphaltN, grass, grassN, concrete, treeKit] = await Promise.all([
      loadTex(`${B}saltwater/tex/asphalt_02_c.webp`, true), loadTex(`${B}saltwater/tex/asphalt_02_n.webp`, false),
      loadTex(`${B}textures/grass_c.webp`, true), loadTex(`${B}textures/grass_n.webp`, false),
      loadTex(`${B}textures/wear_concrete.webp`, true),
      loadTreeKit(),
    ]);
    asphaltN.repeat.set(1 / 3.6, 1 / 3.6);
    grass.repeat.set(1, 1);
    mats = makeMaterials(LAYOUTS.divided, { asphalt, asphaltN, grass, grassN, concrete, signs: makeSignAtlas() }, LITE);
    trees = new Trees(LITE ? 2400 : 4200, treeKit, LITE ? 0 : 320);
    world.add(trees.group);
    step('Loading traffic', 0.2);
    traffic = new Traffic(cl, LAYOUTS.divided);
    world.add(traffic.group);
    await Promise.all([traffic.load((f) => step('Loading traffic', 0.2 + f * 0.6), LITE), rider.load()]);
    step('Building the highway', 0.85);
    await new Promise((r) => setTimeout(r, 30));
    showMenu();
    step('Loading the sky', 0.92);
    await lookReady;
    // compile everything once before the curtain lifts
    renderer.compile(scene, rider.camera);
    step('Ready', 1);
    $('#loading').classList.add('done');
    (window as unknown as { __ready: boolean }).__ready = true;
    requestAnimationFrame(frame);
    if (LITE) chromebookBadge('Splitline');
    if (Q.get('autoplay') === '1') startRide();
  } catch (e) {
    console.error(e);
    const el = $('#loading .lerr');
    if (el) el.textContent = String((e as Error)?.stack || e);
  }
}
(window as unknown as { __sl: unknown }).__sl = { get sim() { return sim; }, get traffic() { return traffic; }, get state() { return state; }, rider, post, scene, renderer, startRide, crash, applyLook, weather, get run() { return run; }, get exits() { return exits; }, keys, get frame() { return frameAvg; }, get ratio() { return pixelRatio; }, get cb() { return cbLevel; }, get q() { return qLevel; }, lite: LITE };
boot();
