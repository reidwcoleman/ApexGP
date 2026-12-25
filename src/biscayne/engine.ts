import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, metalness, roughness, velocity, vec2, vec4, sample, packNormalToRGB, unpackRGBToNormal, color, mix, positionWorldDirection, dot, max, pow } from 'three/tsl';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { traa } from 'three/examples/jsm/tsl/display/TRAANode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { CSMShadowNode } from 'three/examples/jsm/csm/CSMShadowNode.js';
import { U } from './uniforms';
import type { Ctx } from './ctx';
/** FIRST VERSION, only so that everyone can see their work: sun with cascades, plain sky, contact shade, history, bloom, film. The engine builder replaces it. */
export async function makeEngine(c: Ctx) {
  const { renderer: r, scene, camera } = c; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.15; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const sun = new THREE.DirectionalLight(0xffffff, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 1; sun.shadow.camera.far = 1200; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; const csm = new CSMShadowNode(sun, { cascades: 3, maxFar: 420, mode: 'practical' }); (sun.shadow as any).shadowNode = csm; scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x8a7f70, 1.4); scene.add(hemi); const d = positionWorldDirection, up = max(d.y, 0), sd = max(dot(d, U.sunDir), 0); const sky = mix(mix(color(0xcfdce6), color(0x2f6fc4), pow(up, .45)), color(0x070b1c), U.night).add(U.sunColor.mul(pow(sd, 900).mul(40).add(pow(sd, 12).mul(.25)))); scene.backgroundNode = sky;
  const pm = new THREE.PMREMGenerator(r), envS = new THREE.Scene(); envS.backgroundNode = sky; let rt: any = null, last = -9; scene.fog = new THREE.FogExp2(0xbfd2e2, .00022);
  const p = pass(scene, camera); p.setMRT(mrt({ output, normal: packNormalToRGB(normalView), mr: vec2(metalness, roughness), velocity })); const col = p.getTextureNode('output'), dep = p.getTextureNode('depth'), nt = p.getTextureNode('normal'), vel = p.getTextureNode('velocity'); const nor = sample((uv: any) => unpackRGBToNormal(nt.sample(uv))); const a = ao(dep, nor as any, camera); a.resolutionScale = .5; a.radius.value = .6; const lit = vec4(col.rgb.mul(a.getTextureNode().r), 1), hist = traa(lit, dep, vel, camera); const pipe = new THREE.RenderPipeline(r); pipe.outputNode = hist.add(bloom(hist, .25, .5, 1.2));
  return {
    pipe, sun, csm,
    frame(dt: number, t: number) { const e = c.env, h = (e.hour - 6) / 12 * Math.PI, alt = Math.sin(h), az = Math.cos(h); e.sun.set(az, alt * .95, .42).normalize(); e.night = THREE.MathUtils.smoothstep(-alt, -.12, .08); U.time.value = t; U.dt.value = dt; U.night.value = e.night; U.wet.value = e.wet; U.rain.value = e.rain; U.cloud.value = e.cloud; U.eye.value.copy(camera.position); U.wind.value.set(...e.wind);
      const day = 1 - e.night, low = 1 - Math.min(1, Math.max(0, alt) * 2.2); if (e.night > .9) e.sun.set(-.3, .8, -.4).normalize(); U.sunDir.value.copy(e.sun); sun.color.setRGB(1, 1 - .42 * low, 1 - .72 * low); sun.intensity = 5 * day + .12; U.sunColor.value.copy(sun.color).multiplyScalar(day); hemi.intensity = .35 + 1.0 * day; sun.position.copy(camera.position).addScaledVector(e.sun, 500); sun.target.position.copy(camera.position); if (Math.abs(e.hour - last) > .05) { last = e.hour; rt?.dispose(); rt = pm.fromScene(envS); scene.environment = rt.texture; scene.environmentIntensity = .5; }
      pipe.render(); },
    resize(w: number, h: number) { r.setSize(w, h, false); if ((csm as any).camera) csm.updateFrustums(); },
  };
}
