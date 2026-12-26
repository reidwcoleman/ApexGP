import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { CSMShadowNode } from 'three/examples/jsm/csm/CSMShadowNode.js';
import { U } from '../uniforms';
import { sunAt, sunThrough, unitAt, SUN_LUX } from './atmos';
import type { Ctx } from '../ctx';
const { pass, uniform, vec3, positionWorldDirection, dot, max, pow, mix, smoothstep, vec2, mx_fractal_noise_float } = TSL as any;
/** The picture where the browser has no WebGPU (three's WebGL 2 side draws it): the same hours, sun and units as the real engine, with ordinary lights, two shadow maps, a drawn sky, the twelve nearest lamps, glow and film. */
export async function makeSimple(c: Ctx) {
  const { renderer: r, scene, camera } = c, gl = (r.backend as any).isWebGLBackend === true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; camera.layers.enable(3); /* buildings and the own car live there (see gfx/shadows.ts LAYER) */ r.shadowMap.type = THREE.PCFShadowMap;
  const sun = new THREE.DirectionalLight(0xffffff, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 1; sun.shadow.camera.far = 900; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; const csm = new CSMShadowNode(sun, { cascades: 2, maxFar: 220, mode: 'practical' }); (sun.shadow as any).shadowNode = csm; scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x8a7f70, 1); scene.add(hemi);
  const zen = uniform(new THREE.Color()), hor = uniform(new THREE.Color()), sc = uniform(new THREE.Color()), d: any = positionWorldDirection, up = max(d.y, 0), sd = max(dot(d, U.sunDir), 0), cp = d.xz.div(max(d.y, .04)).mul(.7).add(vec2(U.time.mul(.002), 0)), cl = smoothstep(.05, .5, (mx_fractal_noise_float as any)(cp, 5)).mul(smoothstep(.03, .2, d.y)).mul(.85);
  const clear = mix(vec3(hor), vec3(zen), pow(up, .5)).add(vec3(sc).mul(pow(sd, 1200).mul(60).add(pow(sd, 10).mul(.12)))); scene.backgroundNode = mix(clear, vec3(hor).mul(.9).add(vec3(sc).mul(.16)), cl) as any; scene.fogNode = null; const fog = scene.fog = new THREE.FogExp2(0xffffff, .00011);
  const pm = new THREE.PMREMGenerator(r), envS = new THREE.Scene(); envS.backgroundNode = clear as any; let env: any = null, last = -9; const lamps = Array.from({ length: 12 }, () => { const l = new THREE.PointLight(0xffffff, 0, 30, 2); l.position.y = -99; scene.add(l); return l; });
  const p = pass(scene, camera), col = p.getTextureNode('output'), pipe = new THREE.RenderPipeline(r); pipe.outputNode = col.add(bloom(col, .22, .5, 1.3)); const v = new THREE.Vector3(), moon = new THREE.Vector3(.55, .62, .34).normalize(), s = new THREE.Vector3(); let n = 0;
  return {
    pipe, sun, csm, pending: 0, simple: true, webgl: gl, warm: async (o: THREE.Object3D) => { await (r as any).compileAsync(o, camera, scene); },
    frame(dt: number, t: number) {
      const e = c.env; sunAt(e.hour, s); const alt = Math.asin(s.y) * 180 / Math.PI, unit = unitAt(alt), toa = SUN_LUX * unit, night = 1 - THREE.MathUtils.smoothstep(alt, -7, 2.5), isMoon = alt < -5.5; e.night = night; e.sun.copy(isMoon ? moon : s); if (!isMoon) e.sun.y = Math.max(e.sun.y, .02); e.sun.normalize(); sunThrough(.02, s.y, v).multiplyScalar(toa * THREE.MathUtils.smoothstep(alt, -1.2, .8)); if (isMoon) v.set(.034, .043, .055); const L = Math.max(v.x, v.y, v.z, 1e-3);
      U.time.value = t; U.dt.value = dt; U.night.value = night; U.wet.value = e.wet; U.rain.value = e.rain; U.cloud.value = e.cloud; U.storm.value = e.storm; U.fog.value = e.fog; U.gust.value = e.gust; U.flash.value = e.flash; U.eye.value.copy(camera.position); U.wind.value.set(e.wind[0], e.wind[1]); U.sunDir.value.copy(e.sun); U.sunColor.value.setRGB(v.x, v.y, v.z); U.unit.value = unit; sun.color.setRGB(v.x / L, v.y / L, v.z / L); sun.intensity = L;
      const k = THREE.MathUtils.smoothstep(alt, -9, 12); zen.value.setRGB(.012 + .07 * k, .018 + .19 * k, .045 + .48 * k); hor.value.setRGB(.05 + .42 * k + .5 * v.x / 6 * (1 - k), .04 + .52 * k + .22 * v.y / 6, .045 + .62 * k); sc.value.setRGB(v.x, v.y, v.z).multiplyScalar(.6); hemi.color.copy(hor.value).lerp(zen.value, .4); hemi.intensity = 1.6; hemi.groundColor.setRGB(.1 * v.x * .4 + .02, .09 * v.y * .4 + .02, .08 * v.z * .4 + .02); (fog.color as THREE.Color).copy(hor.value);
      sun.position.copy(camera.position).addScaledVector(e.sun, 400); sun.target.position.copy(camera.position); if (Math.abs(e.hour - last) > .08) { last = e.hour; env?.dispose(); env = pm.fromScene(envS); scene.environment = env.texture; scene.environmentIntensity = .7; }
      if (n++ % 15 === 0) { const near = [...(c.lamps as any).list].filter((l: any) => l.power > 20 && night > .05).map((l: any) => [(l.x - camera.position.x) ** 2 + (l.z - camera.position.z) ** 2, l]).sort((a: any, b: any) => a[0] - b[0]).slice(0, 12); lamps.forEach((o, i) => { const l: any = near[i]?.[1]; if (!l) { o.intensity = 0; return; } o.position.set(l.x, l.y, l.z); o.color.setRGB(l.r, l.g, l.b); o.intensity = l.power * unit * night * (l.on ? l.on() : 1) * (l.dir ? .6 : 1); o.distance = l.reach; }); }
      r.toneMappingExposure = .82 + night * .98; pipe.render();
    },
    resize(w: number, h: number) { const k = Math.min(1, 1600 / w); r.setPixelRatio(1); r.setSize(Math.round(w * k), Math.round(h * k), false); if ((csm as any).camera) csm.updateFrustums(); },
    timings: () => ({}), stats: () => ({ simple: true }),
  };
}
