import * as THREE from 'three/webgpu';
import type { Ctx, System, Quality } from './ctx';
import { ROOT } from './bx';
import { done, openPacks } from './packs';
import { makeGround, makeLamps, makeMovers, makeSolids } from './shared';
import { makeEngine, rendererOptions } from './engine';
import { gate, watch } from './play/gate';
import { comeBack, watchLoss } from './play/lost';
/** Starts the parts, runs the frame. `?only=ground,buildings` starts just those; a part that fails is reported and left out, the rest go on. */
const PARTS: [string, () => Promise<any>][] = Object.entries(import.meta.glob('./sys/*.ts')).map(([f, go]) => [f.replace(/.*\/(\w+)\.ts/, '$1'), go as any]);
const ORDER = ['ground', 'water', 'buildings', 'props', 'cars', 'people', 'traffic', 'crowd', 'player', 'audio', 'hud'];
const q = new URLSearchParams(location.search), canvas = document.getElementById('gl') as HTMLCanvasElement;
/** what the player chose, or what suits this machine; without WebGPU the page says so and stays there (play/gate.ts) */ const able = await gate(q); if (!able) await new Promise(() => {});
await openPacks();
const quality = able as Quality, renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', trackTimestamp: q.has('gpu'), ...(await rendererOptions(q)) }); await renderer.init();
const camera = new THREE.PerspectiveCamera(58, 1, .12, 9000), scene = new THREE.Scene(), bus = new Map<string, ((d: any) => void)[]>(), prog: Record<string, number> = {};
const nums = (k: string) => q.get(k)?.split(',').map(Number), at = nums('at') ?? [0, 0, 0], movers = makeMovers();
const ctx: Ctx = { renderer, scene, camera, quality, q, env: { hour: Number(q.get('hour') ?? 17.6), rain: Number(q.get('rain') ?? 0), wet: Number(q.get('wet') ?? q.get('rain') ?? 0), night: 0, cloud: Number(q.get('cloud') ?? .25), wind: [2.4, -1.1], storm: Number(q.get('storm') ?? 0), fog: Number(q.get('fog') ?? 0), gust: 0, flash: 0, sun: new THREE.Vector3(0, 1, 0) }, ground: makeGround(), solids: makeSolids(), movers, lamps: makeLamps(), focus: { x: at[0], y: 2, z: at[1], vx: 0, vz: 0, yaw: at[2] || 0 }, sys: {},
  on(e, f) { (bus.get(e) ?? bus.set(e, []).get(e)!).push(f); }, emit(e, d) { for (const f of bus.get(e) ?? []) f(d); }, progress(p, k) { prog[p] = k; for (const f of bus.get('progress') ?? []) f(prog); } };
if (!q.has('only') && !q.has('cam')) await import('./play/loading').then((m) => m.start(ctx)).catch(() => {}); // (the picture while the rest loads)
watchLoss(renderer, ctx); const eng = await makeEngine(ctx); ctx.sys.engine = eng; const fit = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); eng.resize(innerWidth, innerHeight); }; fit(); addEventListener('resize', fit);
const only = q.get('only')?.split(','), live: System[] = [], failed: Record<string, string> = {}, want = PARTS.filter(([n]) => (only ? only.includes(n) : n[0] !== '_')).sort((a, b) => (ORDER.indexOf(a[0]) + 99) % 99 - (ORDER.indexOf(b[0]) + 99) % 99);
/** `?cam=x,y,z,lx,ly,lz[,fov]` holds the camera still for pictures: nothing may move it while `ctx.sys.freeCam` is set */
const cam = nums('cam'); const hold = (v: number[]) => { ctx.sys.freeCam = v; camera.position.set(v[0], v[1], v[2]); camera.lookAt(v[3], v[4], v[5]); if (v[6]) { camera.fov = v[6]; camera.updateProjectionMatrix(); } ctx.focus.x = v[0]; ctx.focus.y = v[1]; ctx.focus.z = v[2]; }; if (cam) hold(cam); else { camera.position.set(at[0], 3, at[1] + 8); camera.lookAt(at[0], 1.5, at[1]); }
/** the world is loaded round the place where the game begins, not round the middle of the bay: ground and houses are ready when the car is put down */
if (!only && !cam && !q.has('at')) { const HOME = [2937, -358]; let [x, z] = HOME; if (q.has('place')) await fetch(ROOT + 'geo/map.json').then((r) => r.json()).then((m) => { const p = m.places.find((o: any) => o.id === q.get('place')); if (p) [x, z] = [p.x, p.z]; }).catch(() => {}); ctx.focus.x = x; ctx.focus.z = z; }
/** what a part needs before it can start; those that need nothing load side by side (most of the wait is unpacking pictures, which other cores do) */
const NEEDS: Record<string, string[]> = { ground: [], cars: [], people: [], water: ['ground'], buildings: ['ground'], props: ['ground'] }, code = new Map(want.map(([n, go]) => [n, go()])), up = new Map<string, Promise<void>>(), order: Record<string, System> = {};
for (const m of code.values()) m.catch(() => {}); /* (told below) */
for (const [i, [n]] of want.entries()) { const wait = NEEDS[n] ?? want.slice(0, i).map((w) => w[0]); up.set(n, (async () => { await Promise.all(wait.map((w) => up.get(w))); try { const m = await code.get(n), s: System = m.default; await s.init(ctx); ctx.sys[n] = s; order[n] = s; ctx.progress('part:' + n, 1); } catch (e) { failed[n] = String((e as Error)?.stack ?? e).slice(0, 600); console.error(`[${n}] did not start:`, e); } })()); }
await Promise.all(up.values()); for (const [n] of want) if (order[n]) live.push(order[n]);
/* what is not on the stage yet but comes within seconds (cars near by, their drivers, the other car's insides): its programs are built now, behind the loading picture, not one by one while the title flies (frames of .2 to .8 s) */
if (!only) await eng.warm?.([ctx.sys.cars?.fleet?.group, ctx.sys.player?.view?.group].filter(Boolean)).catch?.(() => {});
let last = performance.now(), t = 0, frames = 0; const ms: number[] = []; let paused = false;
const step = (dt: number) => { t += dt; movers.turn(); for (const s of live) if (s.update) { try { s.update(dt, t); } catch (e) { failed[s.name] = String((e as Error)?.stack ?? e).slice(0, 600); console.error(`[${s.name}] stopped:`, e); live.splice(live.indexOf(s), 1); break; } } if (ctx.sys.freeCam) hold(ctx.sys.freeCam); };
renderer.setAnimationLoop((now: number) => { const real = Math.min(.1, Math.max(.001, (now - last) / 1000)); ms.push(now - last); if (ms.length > 240) ms.shift(); last = now; if (paused) return; const a = performance.now(); step(real * (ctx.sys.timeScale ?? 1)); eng.frame(real, t); cpu = cpu * .95 + (performance.now() - a) * .05; if (++frames === 3) void drawn().then(() => { document.body.dataset.ready = '1'; comeBack(ctx); watch(quality, q, () => (window as any).BB.stats().fps, () => !eng.tier || eng.scale <= eng.tier.min + .02, () => ctx.sys.player?.screen === 'title'); }); });
/** ready = really on the screen: the graphics chip builds its programs behind our back, for seconds the first time */
const drawn = async () => { const d = (renderer.backend as any).device; if (d) { await d.queue.onSubmittedWorkDone(); while (eng.pending > 0) await new Promise((r) => setTimeout(r, 50)); const n = frames; while (frames < n + 24) await new Promise((r) => setTimeout(r, 30)); await d.queue.onSubmittedWorkDone(); } };
 let cpu = 0;
/** for tests and pictures */
(window as any).BB = { ctx, eng, THREE, later: () => done, cam: (...v: number[]) => hold(v), free: () => { ctx.sys.freeCam = null; }, pause: (p = true) => { paused = p; }, step, failed, stats: () => ({ fps: +(1000 / (ms.reduce((a, b) => a + b, 0) / ms.length)).toFixed(1), worst: Math.round(Math.max(...ms)), cpu: +cpu.toFixed(2), calls: renderer.info.render.drawCalls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, failed: Object.keys(failed), ...Object.fromEntries(live.filter((s) => s.stats).map((s) => [s.name, s.stats!()])) }),
  /** `n` frames of exactly `dt` seconds, drawn whatever the load of the machine, then standing still: to look at frames that follow each other. BB.pause(false) goes on */ tick(n = 1, dt = 1 / 60) { paused = true; for (let i = 0; i < n; i++) { (renderer as any)._nodes.nodeFrame.update(); step(dt); eng.frame(dt, t); } },
  /** true cost of a frame in ms, processor and graphics together, nothing else running */ async bench(n = 40) { paused = true; const dev = (renderer.backend as any).device, f = () => { (renderer as any)._nodes.nodeFrame.update(); step(1 / 60); eng.frame(1 / 60, t); }; for (let i = 0; i < 4; i++) { f(); await dev.queue.onSubmittedWorkDone(); } const c0 = performance.now(); for (let i = 0; i < n; i++) f(); const c1 = performance.now(); await dev.queue.onSubmittedWorkDone(); paused = false; return { ms: +((performance.now() - c0) / n).toFixed(2), cpu: +((c1 - c0) / n).toFixed(2) }; } };
