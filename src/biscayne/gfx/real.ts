import * as THREE from 'three/webgpu';
import { velocity, outputStruct } from 'three/tsl';
import { E, eset, eget, emat, rt, NEAREST, label, Timings } from './core';
import { Atmos, sunAt, sunThrough, unitAt, SUN_LUX, AIR } from './atmos';
import { Clouds } from './clouds';
import { City } from './city';
import { Env } from './env';
import { Shadows } from './shadows';
import { LampSystem } from './lamps';
import { CityLighting, hazeNode, makeMRT, airMRT } from './light';
import { Screen, type Tier } from './screen';
import { Rain } from './rain';
import { U } from '../uniforms';
import type { Ctx, Quality } from '../ctx';
void E; void outputStruct;
/** The real engine (WebGPU). One frame: hour and air -> clouds (a strip) -> shadows -> surroundings (one side) -> lamps -> the picture -> what the picture gives the next one (mirrors, bounce) -> joined, glow, exposure, film. */
interface Set { scale: number; min: number; shadow: number; cascades: number; slow: number; taps: number; cube: number; cubeEvery: number; clouds: [number, number]; glows: number; tier: Tier }
export const TIERS: Record<Quality, Set> = {
  low: { scale: .5, min: .42, shadow: 1024, cascades: 3, slow: 2, taps: 5, cube: 96, cubeEvery: 3, clouds: [1536, 384], glows: 500, tier: { ssr: 0, gi: 0, bounce: false, levels: 5 } },
  medium: { scale: .58, min: .45, shadow: 1536, cascades: 4, slow: 2, taps: 6, cube: 128, cubeEvery: 2, clouds: [2048, 512], glows: 900, tier: { ssr: 40, gi: 5, bounce: false, levels: 6 } },
  high: { scale: .67, min: .5, shadow: 2048, cascades: 4, slow: 1, taps: 8, cube: 256, cubeEvery: 2, clouds: [3072, 768], glows: 1600, tier: { ssr: 56, gi: 6, bounce: true, levels: 6 } },
  ultra: { scale: .85, min: .6, shadow: 3072, cascades: 4, slow: 1, taps: 12, cube: 320, cubeEvery: 1, clouds: [4096, 1024], glows: 2400, tier: { ssr: 80, gi: 9, bounce: true, levels: 7 } },
};
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const lerp = THREE.MathUtils.lerp, ss = THREE.MathUtils.smoothstep;

export async function makeReal(c: Ctx) {
  const { renderer: r, scene, camera } = c, S = TIERS[c.quality] ?? TIERS.high; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = false; r.autoClear = true; r.setClearColor(0x000000, 1); r.info.autoReset = false;
  const time = new Timings(); time.setRenderer(r); if ((r.backend as any).trackTimestamp) (r as any).inspector = time;
  // Two small changes to how three makes pipelines. (1) Programs of things on the stage are built beside the frame, many at a time; a thing shows up when its program is ready, the picture never waits for it.
  // (2) polygonOffset is written for ordinary depth; here near is 1 and far is 0, so it is turned round for everyone.
  const pu = (r.backend as any).pipelineUtils, mk = pu.createRenderPipeline.bind(pu); let pending = 0;
  pu.createRenderPipeline = (o: any, p: any) => { const m = o.material, side = p === null && o.object.isQuadMesh !== true, list: Promise<any>[] | null = side ? [] : p; if (m.polygonOffset) { m.polygonOffsetFactor *= -1; m.polygonOffsetUnits *= -1; } try { mk(o, list); } finally { if (m.polygonOffset) { m.polygonOffsetFactor *= -1; m.polygonOffsetUnits *= -1; } } if (side) for (const q of list!) { pending++; void q.finally(() => { pending--; }); } };

  // (3) three sends every `DynamicDrawUsage` buffer to the chip again in every pass, changed or not (11 ms a frame with all the plants). Here only what has a new version goes.
  const at0 = (r as any)._attributes, up0 = at0.update.bind(at0); at0.update = (a: any, type: any) => { const d = at0.get(a); if (d.version !== undefined && d.version >= at0._getBufferAttribute(a).version) return; up0(a, type); };

  const atmos = new Atmos(), sun = sunAt(c.env.hour); atmos.update(r, sun); const clouds = new Clouds(r, atmos, S.clouds[0], S.clouds[1]), city = new City(r, clouds, atmos), shadows = new Shadows(S.shadow, S.cascades, S.slow), rain = new Rain();
  const newMain = () => { const m = new THREE.RenderTarget(4, 4, { count: 3, type: THREE.HalfFloatType, format: THREE.RGBAFormat, ...NEAREST, generateMipmaps: false, depthBuffer: true }); m.textures.forEach((t, i) => { t.name = ['output', 'gbuf', 'velocity'][i]; }); m.textures[0].minFilter = m.textures[0].magFilter = THREE.LinearFilter; m.textures[2].format = THREE.RGFormat; m.depthTexture = dt0(); return m; }, dt0 = () => { const d = new THREE.DepthTexture(4, 4, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; }, main = newMain(); main.depthTexture!.name = 'main.depth';
  const screen = new Screen({ color: main.textures[0], gbuf: main.textures[1], vel: main.textures[2], depth: main.depthTexture! }, S.tier), env = new Env(atmos, clouds, S.cube), lamps = new LampSystem(S.glows, screen.lastZ.texture);
  const lighting = new CityLighting({ city: city.map.texture, atlas: env.atlas.texture, shadow: shadows.depth, cube: env.cube.texture, depth: screen.lastZ.texture, gi: screen.lastGi.texture, ssr: screen.lastSsr.texture, hd: screen.lastHd.texture, lamps: lamps.dat, grid: lamps.grid }, S.taps); (r as any).lighting = lighting;
  const M = makeMRT(), MA = airMRT(); env.finish(new (THREE as any).MRTNode({ velocity: (env.mesh.material as any).velNode })); scene.fogNode = hazeNode() as any; scene.add(env.mesh); const air = new THREE.Scene(); air.add(lamps.glowMesh, lamps.beams, rain.mesh); air.matrixWorldAutoUpdate = false; camera.layers.enable(3);

  // --- the hour ---
  const lightCol = new THREE.Vector3(), light = new THREE.Vector3(), v = new THREE.Vector3(), moonDir = new THREE.Vector3(.55, .62, .34).normalize(); let unit = 1, alt = 0;
  const hour = () => { const e = c.env; sunAt(e.hour, sun); alt = Math.asin(sun.y) * 180 / Math.PI; unit = unitAt(alt); const night = 1 - ss(alt, -7, 2.5), cl = e.cloud, over = ss(cl, .55, 1); e.night = night; const useMoon = alt < -5.5; light.copy(useMoon ? moonDir : sun); if (!useMoon) light.y = Math.max(light.y, .012); light.normalize(); e.sun.copy(light);
    const toa = SUN_LUX * unit; sunThrough(.02, sun.y, v); const low = ss(alt, -1.2, .8); if (useMoon) lightCol.set(.62, .78, 1).multiplyScalar(.055 * ss(-alt, 5.5, 9)); else lightCol.copy(v).multiplyScalar(toa * low); lightCol.multiplyScalar(1 - .97 * over);
    const glow = .055 * ss(-alt, 1, 9) * (1 + over); eset('SUN', sun.x, sun.y, sun.z, alt); eset('LIGHT', light.x, light.y, light.z, cl); eset('LIGHTCOL', lightCol.x, lightCol.y, lightCol.z, unit); eset('SUNTOA', toa * (1 - .35 * over), toa * (1 - .35 * over), toa * (1 - .35 * over), night); eset('GLOW', glow * 1, glow * .70, glow * .50, useMoon ? ss(-alt, 5.5, 9) * (1 - over) : 0); eset('BOUNCE', .26, .235, .2, 0);
    const hz = 1 + e.rain * 9 + over * 1.5; eset('FOG', (AIR.mie[0] + AIR.mieAbs + AIR.ray[0]) * hz / 1000, (AIR.mie[1] + AIR.mieAbs + AIR.ray[1]) * hz / 1000, (AIR.mie[2] + AIR.mieAbs + AIR.ray[2]) * hz / 1000, 1350); const cc = eget('CLOUD'); eset('CLOUD', cl ** 1.7, cc.y, cc.z, 0);
    eset('EXP', lerp(.27, .15, night), lerp(.6, .6, night), lerp(2, 3.4, night), .6); U.sunColor.value.setRGB(lightCol.x, lightCol.y, lightCol.z); U.sunDir.value.copy(light); U.night.value = night; U.unit.value = unit; const s = toa * .12; U.skyColor.value.setRGB(s * .7 + .01, s * .9 + .012, s * 1.2 + .02); };
  let W = 1600, H = 900, scale = S.scale, w = 0, h = 0, n = 0, first = true, lastHour = -1, lampN = 0; const proj = new THREE.Matrix4(), pvp = new THREE.Matrix4(), pv = new THREE.Matrix4(), tmp = new THREE.Matrix4(), fwd = new THREE.Vector3(), flat = new THREE.Vector3(), at = new THREE.Vector3(), lastEye = new THREE.Vector3(1e9, 0, 0); let lastJ = [0, 0];
  const size = () => { w = Math.max(64, Math.round(W * scale / 2) * 2); h = Math.max(64, Math.round(H * scale / 2) * 2); main.setSize(w, h); screen.size(w, h, W, H); for (const t of screen.copies) { r.initRenderTarget(t); } r.setRenderTarget(screen.lastGi as any); r.setClearColor(0x000000, 1); r.clear(true, false, false); r.setRenderTarget(null); };
  velocity.setProjectionMatrix(proj);
  /** things that belong to the player's own car (they would fill the mirror they stand in): anything on layer `main` only is left out by itself */
  const own = (o: any) => o.userData.noReflect === true;
  // --- holding the frame rate: the inner picture shrinks when frames get long, grows back when there is room ---
  let slow = 0, quickN = 0, dynamic = c.q.get('dyn') !== '0', lastChange = 0; const fit = (dt: number, t: number) => { if (!dynamic || t - lastChange < 2.5 || dt > .09) return; const ms = dt * 1000; slow = slow * .96 + (ms > 21 ? .04 : 0); quickN = quickN * .98 + (ms < 14 ? .02 : 0); let s = scale; if (slow > .55 && scale > S.min) s = Math.max(S.min, scale * .9); else if (quickN > .9 && scale < S.scale) s = Math.min(S.scale, scale * 1.08); if (s !== scale) { scale = s; slow = quickN = 0; lastChange = t; size(); } };
  const skip = new Set<string>(); let stamp: any = null;
  const eng = {
    /** programs still being built: 0 = everything on the stage is drawn */ get pending() { return pending; }, unit: () => unit, screen, city, clouds, shadows, lamps, env, lighting, time, tier: S, get size() { return [w, h, W, H]; }, set dynamic(b: boolean) { dynamic = b; }, get scale() { return scale; }, set scale(s: number) { scale = s; size(); },
    frame(dt: number, t: number) {
      const e = c.env; r.info.reset(); (r as any)._nodes; if (first || Math.abs(e.hour - lastHour) > .3) screen.reset = Math.max(screen.reset, first ? 3 : 1); lastHour = e.hour; hour();
      U.time.value = t; U.dt.value = dt; U.wet.value = e.wet; U.rain.value = e.rain; U.cloud.value = e.cloud; U.eye.value.copy(camera.position); U.wind.value.set(e.wind[0], e.wind[1]);
      camera.updateMatrixWorld(); if ((camera as any)._reversedDepth !== (r as any).reversedDepthBuffer || camera.coordinateSystem !== r.coordinateSystem) { (camera as any)._reversedDepth = (r as any).reversedDepthBuffer; camera.coordinateSystem = r.coordinateSystem; } camera.updateProjectionMatrix(); proj.copy(camera.projectionMatrix); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      const j = (n % 24) + 1, jx = (halton(j, 2) - .5) * 2 / w, jy = (halton(j, 3) - .5) * 2 / h; n++; fwd.set(0, 0, -1).transformDirection(camera.matrixWorld); flat.set(fwd.x, 0, fwd.z).normalize(); if (lastEye.distanceTo(camera.position) > 60) { screen.reset = Math.max(screen.reset, 2); eget('CUBE').w = 0; } const jumped = lastEye.distanceTo(camera.position) > 60; lastEye.copy(camera.position);
      eset('EYE', camera.position.x, camera.position.y, camera.position.z, t); eset('FORWARD', fwd.x, fwd.y, fwd.z, 0); eset('MISC', n, dt, e.wet, e.rain); eset('RES', w, h, 1 / w, 1 / h); eset('OUT', W, H, 1 / W, 1 / H); eset('HALF', Math.ceil(w / 2), Math.ceil(h / 2), 0, 0); eset('WIND', e.wind[0], e.wind[1], 0, 0); void lastJ; void tmp;
      if (first) { pv.copy(camera.matrixWorldInverse); pvp.multiplyMatrices(proj, pv); } emat('PVP', pvp); emat('PVIEW', pv); emat('VIEW', camera.matrixWorldInverse); emat('PROJ', proj);
      // the sky and what follows from the hour
      const newSky = atmos.update(r, sun); if (!skip.has('sky')) { clouds.update(r, light.y > .02 ? light : sun, e.cloud ** 1.7, e.wind, dt); city.update(light); env.sky(r, newSky); }
      if (!skip.has('shadows')) shadows.update(r, scene, at.set(lerp(camera.position.x, c.focus.x, .7), Math.min(camera.position.y, 60), lerp(camera.position.z, c.focus.z, .7)), flat, light);
      if (!skip.has('lamps')) lamps.update(c, unit, dt, 1 + e.rain * 1.5 + e.wet * .4); if (n % 90 === 5 && lamps.count((c.lamps as any).list)) { city.setLamps(lamps.ground((c.lamps as any).list, city.bounds, city.w, city.h)); lampN++; }
      if (!skip.has('around') && (first || jumped || n % S.cubeEvery === 0)) env.around(r, scene, lighting, at.set(c.focus.x, Math.max(c.focus.y + 1.1, camera.position.y - 6), c.focus.z), own, first || jumped);
      rain.update(camera, e.rain, dt, t, unit);
      // the picture
      const p = camera.projectionMatrix.elements; p[8] -= jx; p[9] -= jy; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); eset('JIT', jx, jy, lastJ[0], lastJ[1]); lastJ = [jx, jy]; emat('IVP', tmp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert());
      label.now = 'picture'; r.setMRT(M); r.setRenderTarget(main as any); if (!skip.has('picture')) r.render(scene, camera); r.setMRT(null); label.now = '';
      p[8] += jx; p[9] += jy; camera.projectionMatrixInverse.copy(proj).invert(); r.setRenderTarget(null);
      if (!skip.has('picture')) screen.render(r, skip, () => { if (!lamps.glowMesh.visible && !lamps.beams.visible && !rain.mesh.visible) return; const q = camera.projectionMatrix.elements; q[8] -= jx; q[9] -= jy; r.autoClear = false; r.setRenderTarget(main as any); r.setMRT(MA); label.now = 'air'; r.render(air, camera); label.now = ''; r.setMRT(null); r.autoClear = true; q[8] += jx; q[9] += jy; r.setRenderTarget(null); }); pv.copy(camera.matrixWorldInverse); pvp.multiplyMatrices(proj, pv); first = false; if (n % 20 === 0) time.read(r); fit(dt, t);
    },
    resize(a: number, b: number) { const k = Math.min(1, 1920 / a) * (c.quality === 'ultra' ? 1 : 1); W = Math.round(a * k); H = Math.round(b * k); r.setPixelRatio(1); r.setSize(W, H, false); size(); },
    /** builds the programs of things that are not on the stage yet (picture, reflections, shadows), so that nothing appears late: `await eng.warm(objects)` while loading. They are drawn once into a stamp-sized picture nobody sees */
    async warm(objects: THREE.Object3D | THREE.Object3D[]) {
      const l = Array.isArray(objects) ? objects : [objects], back = l.map((o) => o.parent), others = scene.children.map((o) => [o, o.visible] as const), cull: THREE.Object3D[] = [], hid: THREE.Object3D[] = []; for (const [o] of others) o.visible = false; for (const o of l) { if (!o.parent) scene.add(o); o.traverse((x) => { if (x.frustumCulled) { cull.push(x); x.frustumCulled = false; } if (!x.visible) { hid.push(x); x.visible = true; } }); let q = o.parent; while (q) { if (!q.visible) { hid.push(q); q.visible = true; } q = q.parent; } }
      const cam = camera.clone(); cam.layers.enableAll(); if (!stamp) { stamp = newMain(); stamp.setSize(8, 8); } r.setMRT(M); r.setRenderTarget(stamp as any); r.render(scene, cam); r.setMRT(null); lighting.capture = true; r.setRenderTarget(env.stamp); r.render(scene, cam); lighting.capture = false; shadows.warm(r, scene); r.setRenderTarget(null);
      for (const x of cull) x.frustumCulled = true; for (const x of hid) x.visible = false; for (const [o, v] of others) o.visible = v; l.forEach((o, i) => { if (!back[i]) scene.remove(o); }); while (pending > 0) await new Promise((k) => setTimeout(k, 30));
    },
    skip,
    /** true cost of each part in ms: the whole frame with and without it (nothing else may run: takes a few seconds) */
    async costs(k = 24) { const d = (r.backend as any).device, B = (window as any).BB, run = async () => { const a = await B.bench(k); await d.queue.onSubmittedWorkDone(); return a; }; dynamic = false; await run(); const all = await run(), o: Record<string, any> = { all: all.ms, cpu: all.cpu }; for (const s of ['sky', 'shadows', 'around', 'lamps', 'mirrors', 'bounce', 'join', 'glow']) { skip.add(s); const b = await run(); skip.delete(s); o[s] = +(all.ms - b.ms).toFixed(2); } skip.add('picture'); const b = await run(); skip.delete('picture'); o.pictureAndScreen = +(all.ms - b.ms).toFixed(2); dynamic = true; return o; },
    timings: () => ({ ...time.ms, all: +Object.values(time.ms).reduce((a, b) => a + b, 0).toFixed(2) }),
    stats: () => ({ hour: +c.env.hour.toFixed(2), alt: +alt.toFixed(1), unit: +unit.toPrecision(3), size: [w, h], lamps: lamps.lit, lampsKnown: (c.lamps as any).list.size, calls: r.info.render.drawCalls, tris: r.info.render.triangles, shadow: shadows.calls, around: env.cubeCalls }),
  };
  hour(); eset('EYE', camera.position.x, camera.position.y, camera.position.z, 0); eset('MISC', 1, .016, 0, 0); atmos.update(r, sun); clouds.first(r, light.y > .02 ? light : sun, c.env.cloud ** 1.7); await city.load(); void rt; return eng;
}
