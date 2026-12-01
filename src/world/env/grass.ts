import * as THREE from 'three';
import type { WorldMap } from './worldmap.ts';
import { SURF } from '../Track.ts';
import { noiseTexture } from './textures.ts';
import { weatherUniforms } from '../weatherUniforms.ts';
import { CAR_WAKE_GLSL, wakeUniforms } from './treematerial.ts';

/**
 * Grass blades on the verges, in the few dozen metres of circuit around the camera.
 *
 * Built in track space, so it follows every curve and knows the surfaces exactly:
 *   tFrame   centreline + right vector per metre of lap (RGBA32F, texelFetch)
 *   tGround  per metre of lap × 0.5 m lateral bins over ±LAT: R = grass density (only on
 *            SURF.GRASS, not near other roads, pits, crossings, buildings), G = terrain height
 *            relative to the road plane at that point, B = mown lawn (short) ↔ rough (long)
 * One draw: a fixed set of blade triangles laid out over TILES metres of lap; each frame the
 * window slides to the camera's position along the lap (whole metres, so blades never swim).
 * Blades shrink away with distance and fade out by FADE m; nothing is drawn when the camera is
 * far from the circuit (TV towers, helicopter). Wind sway from the shared weather wind, and the
 * wake of a passing car (treematerial.ts carWake) flattens and ruffles the verge for a second.
 * No shadow casting; receives shadows and the scene's lighting and haze.
 */

const LAT = 18;
const BIN = 0.5;
const BINS = Math.round((2 * LAT) / BIN) + 1;
const TILES = 64;
/** High and up: the window runs on to TILES_FAR metres, the extra tiles at FAR_DENS of the density (the LOD thins them that much anyway) */
const TILES_FAR = 116;
const FAR_DENS = 0.4;
/** metres of the window behind the camera */
const BACK = 12;
// (34 → 56, 2026-11-26: from a low trackside lens AC's verges are a carpet; ours were sparse sticks)
const PER_M2 = 56;
/** metres each blade starts below the ground it grows from (see the vertex shader) */
const SINK = 0.2;
/** metres the blades' tops are lifted over tGround's height (0: tGround now holds the verge ribbon's own height) */
const LIFT = 0;
/** the trackside ground ribbon's height under the road plane (trackside/surfaces.ts GRASS_Y) */
const VERGE_Y = -0.035;
/** blades per tuft: each instance is a little clump (the blades a lawn is made of, not one in a square foot) */
const TUFT = 3;
const FADE: [number, number] = [18, 30];
const FADE_FAR: [number, number] = [40, 66];
const ROW = 2048;

export interface GrassBuild {
  mesh: THREE.Mesh;
  update(camera: THREE.Camera, elapsed: number): void;
  setEnabled(on: boolean): void;
  /** High and up: blades on out to ~66 m instead of ~30 m */
  setLong(on: boolean): void;
}

export function buildGrass(map: WorldMap, palette: { lawn: THREE.Color; meadow: THREE.Color; straw: THREE.Color }): GrassBuild {
  const track = map.track;
  const n = track.n;
  // ---- centreline frames
  const rows = Math.ceil(n / ROW);
  const fr = new Float32Array(ROW * rows * 2 * 4);
  for (let i = 0; i < n; i++) {
    const x = i % ROW, y = Math.floor(i / ROW);
    const a = (y * ROW + x) * 4, b = ((y + rows) * ROW + x) * 4;
    fr[a] = track.px[i];
    fr[a + 1] = track.py[i];
    fr[a + 2] = track.pz[i];
    fr[b] = track.rx[i];
    fr[b + 1] = track.ry[i];
    fr[b + 2] = track.rz[i];
  }
  const tFrame = new THREE.DataTexture(fr, ROW, rows * 2, THREE.RGBAFormat, THREE.FloatType);
  tFrame.minFilter = tFrame.magFilter = THREE.NearestFilter;
  tFrame.needsUpdate = true;

  // ---- ground: density, height offset, lawn
  const gd = new Uint16Array(BINS * n * 4);
  const toH = THREE.DataUtils.toHalfFloat;
  const H0 = toH(0), H1 = toH(1), H035 = toH(0.35);
  const nearCross = new Uint8Array(n);
  for (const c of track.crossings) for (const k of [c.lower, c.upper]) for (let d = -30; d <= 30; d++) nearCross[(((k + d) % n) + n) % n] = 1;
  const p = new THREE.Vector3();
  let grassBins = 0;
  const t0 = performance.now();
  const pitSide = track.pit.side;
  for (let i = 0; i < n; i++) {
    let prevH = 0;
    // the pit lane and its approaches (cheaper than a world-space pit-zone test per bin)
    const pitHere = track.inPit(i - 25) || track.inPit(i + 25) || track.inPit(i);
    for (let b = 0; b < BINS; b++) {
      const lat = -LAT + b * BIN;
      const q = (i * BINS + b) * 4;
      let dens = 0;
      let dh = prevH;
      const a = Math.abs(lat);
      const side = lat < 0 ? -1 : 1;
      const bar = side < 0 ? track.barrierL[i] : track.barrierR[i];
      if (!nearCross[i] && a < bar - 0.35 && a > track.halfWidth[i] + 1.5 && track.surfaceAt(i, lat) === SURF.GRASS) {
        track.point(i, lat, 0, p);
        // not where another part of the circuit (or the pit lane) runs close by
        const d = map.distToTrack(p.x, p.z);
        if (d > a - 3 && !(pitHere && side === pitSide) && !map.excluded(p.x, p.z, 0.5)) {
          dens = 1;
          grassBins++;
          // thinner right at the barrier foot and at the tarmac edge
          dens *= Math.min(1, (bar - 0.35 - a) / 1.2 + 0.25);
          // (2026-12-01: every blade bin lies on the trackside ground ribbon — the road plane carried out
          // to the barrier, GRASS_Y under it (trackside/surfaces.ts) — and the terrain is carved ~0.3 m
          // under that near the circuit, so rooting the blades on the terrain buried all but the tallest
          // tips. And the first grass bin of a row inherited a 0 offset from the tarmac before it: a strip
          // of full-height blades standing off every grass edge like a hedge. The ground they grow from is
          // the ribbon, or the terrain where it rises through it)
          dh = Math.max(map.height(p.x, p.z) - p.y, VERGE_Y);
        }
      }
      gd[q] = dens === 0 ? H0 : dens === 1 ? H1 : toH(dens);
      gd[q + 1] = dh === prevH && b > 0 ? gd[q - 3] : toH(Math.max(-8, Math.min(8, dh)));
      prevH = dh;
      gd[q + 2] = a < track.halfWidth[i] + 12 ? H1 : H035;
      // A: how far into the grass from its edge on the track side (0 at the edge … 1 from 1.5 m in): a cut
      // edge is trimmed and trodden short, not a wall of full-height blades
      let edge = 1;
      if (dens > 0) for (let k = 1; k <= 3; k++) if (track.surfaceAt(i, lat - side * k * BIN) !== SURF.GRASS) { edge = (k - 1) / 3; break; }
      gd[q + 3] = edge === 1 ? H1 : toH(edge);
    }
  }
  const bakeMs = performance.now() - t0;
  const tGround = new THREE.DataTexture(gd, BINS, n, THREE.RGBAFormat, THREE.HalfFloatType);
  tGround.minFilter = tGround.magFilter = THREE.LinearFilter;
  tGround.wrapS = THREE.ClampToEdgeWrapping;
  tGround.wrapT = THREE.RepeatWrapping;
  tGround.needsUpdate = true;

  // ---- blades: TILES metres × ±LAT, PER_M2, one triangle each (then the sparser far tiles, drawn on Ultra and up)
  const nearCount = Math.round(TILES * 2 * LAT * PER_M2);
  const count = nearCount + Math.round((TILES_FAR - TILES) * 2 * LAT * PER_M2 * FAR_DENS);
  const V = 3 * TUFT;
  const aBlade = new Float32Array(count * V * 4);
  const aCorner = new Float32Array(count * V);
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < count; k++) {
    const tile = k < nearCount ? Math.floor(rnd() * TILES) : TILES + Math.floor(rnd() * (TILES_FAR - TILES));
    const lat = -LAT + rnd() * 2 * LAT;
    const ds = rnd();
    const r = rnd();
    for (let c = 0; c < V; c++) {
      aBlade.set([tile, lat, ds, r], (k * V + c) * 4);
      aCorner[k * V + c] = c;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * V * 3), 3));
  geo.setAttribute('aBlade', new THREE.BufferAttribute(aBlade, 4));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(aCorner, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  geo.setDrawRange(0, nearCount * V);

  const uniforms = {
    tFrame: { value: tFrame },
    tGround: { value: tGround },
    tNoise: { value: noiseTexture() },
    uS0: { value: 0 },
    /** +1: the window runs ahead of the camera along the lap, −1: back down it (looking backwards) */
    uDir: { value: 1 },
    uN: { value: n },
    uRows: { value: rows },
    uTime: { value: 0 },
    /** dev: > 0 draws every blade this tall (m) regardless of the masks */
    uDebug: { value: 0 },
    uFade: { value: new THREE.Vector2(FADE[0], FADE[1]) },
    uLawnC: { value: palette.lawn },
    uMeadowC: { value: palette.meadow },
    uStrawC: { value: palette.straw },
    uWind: weatherUniforms.uWind,
    uWet: weatherUniforms.uWetness,
    uSnowCover: weatherUniforms.uSnowCover,
    ...wakeUniforms,
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aBlade;
attribute float aCorner;
uniform highp sampler2D tFrame;
uniform sampler2D tGround;
uniform sampler2D tNoise;
uniform float uS0, uDir, uN, uRows, uTime, uDebug;
uniform vec2 uFade, uWind;
uniform vec3 uLawnC, uMeadowC, uStrawC;
varying vec3 vGC;
varying float vGH;
varying float vGRoot;
vec3 gFetch( float i, float row ) {
  i = mod( i, uN );
  return texelFetch( tFrame, ivec2( int( mod( i, ${ROW}.0 ) ), int( floor( i / ${ROW}.0 ) + row * uRows ) ), 0 ).xyz;
}
float gHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
${CAR_WAKE_GLSL}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed;
{
  float tileS = uS0 + ( uDir > 0.0 ? aBlade.x - ${BACK.toFixed(1)} : ${(BACK - 1).toFixed(1)} - aBlade.x );
  // the far tiles carry FAR_DENS of the blades: the distance LOD keeps all of them
  float tileDens = aBlade.x < ${TILES.toFixed(1)} ? 1.0 : ${FAR_DENS.toFixed(2)};
  // per-metre variety: shift the lateral pattern and the along-track offset
  float hsh = gHash( vec2( mod( tileS, uN ), 3.7 ) );
  float lat = mod( aBlade.y + ${LAT.toFixed(1)} + hsh * 7.31, ${(2 * LAT).toFixed(1)} ) - ${LAT.toFixed(1)};
  float s = tileS + fract( aBlade.z + hsh * 0.37 );
  float i0 = floor( s );
  float f = s - i0;
  vec3 c = mix( gFetch( i0, 0.0 ), gFetch( i0 + 1.0, 0.0 ), f );
  vec3 r = mix( gFetch( i0, 1.0 ), gFetch( i0 + 1.0, 1.0 ), f );
  vec4 g = texture2D( tGround, vec2( ( lat + ${LAT.toFixed(1)} ) / ${(2 * LAT + BIN).toFixed(2)} + ${(BIN / 2 / (2 * LAT + BIN)).toFixed(5)}, ( mod( s, uN ) + 0.5 ) / uN ) );
  vec3 base = c + r * lat;
  // (2026-11-26: the verge surface — the trackside ground mesh — sits up to ~10 cm above the height in
  // tGround, so the short lawn blades were buried whole and the verges read as flat paint. Every blade
  // now starts SINK below its base and grows that much longer: buried where the ground is higher, never
  // floating where it isn't)
  base.y += g.g + ${LIFT.toFixed(2)} - ${SINK.toFixed(2)};
  // which blade of the tuft and which corner of it
  float bi = floor( aCorner / 3.0 + 0.01 );
  float cc = aCorner - bi * 3.0;
  float rnd = fract( aBlade.w + bi * 0.618 );
  {
    float oa = aBlade.w * 39.7 + bi * 2.09;
    base += vec3( cos( oa ), 0.0, sin( oa ) ) * ( 0.025 + 0.045 * fract( aBlade.w * 7.1 + bi * 0.37 ) ) * step( 0.5, bi );
  }
  float dist = length( base - cameraPosition );
  // density: surface mask, and thinning with distance (fewer, slightly larger blades far off)
  float lod = mix( 1.0, 0.35, smoothstep( 6.0, uFade.y, dist ) );
  float keep = step( aBlade.w, g.r * min( 1.0, lod / tileDens ) );
  float fade = 1.0 - smoothstep( uFade.x, uFade.y, dist );
  // clumps: tufts of taller grass and bare patches
  float clump = texture2D( tNoise, base.xz * 0.37 ).a;
  float mown = g.b;
  // (2026-12-01: a circuit's verges are cut to a few centimetres — in the onboard footage they lie flat
  // as a carpet right up to the run-off; 13–26 cm × up to 1.4 in the clumps read as a raised bank)
  float h = mix( mix( 0.045, 0.1, rnd ), mix( 0.2, 0.46, rnd * rnd ), 1.0 - mown ) * ( 0.75 + 0.5 * clump ) * mix( 0.3, 1.0, g.a );
  // (and none in the first few metres: a few hundred blades to the square metre seen from a metre off
  // are single green triangles on the lawn texture — there the texture alone reads truer)
  h *= fade * keep * ( 1.0 - 0.35 * ( 1.0 - lod ) ) * smoothstep( 1.8, 5.5, dist );
  h += step( 0.001, h ) * ${SINK.toFixed(2)};
  if ( uDebug < 0.0 ) h *= -uDebug;
  // (wider than a real blade: there are a few hundred to the square metre, not tens of thousands, and
  // at 2–3 cm they stood apart as dark spikes on the ground texture instead of knitting into a sward)
  float w = mix( 0.03, 0.05, fract( rnd * 13.1 ) ) * ( 1.0 + 0.6 * ( 1.0 - lod ) + dist * 0.003 );
  float yaw = fract( rnd * 91.7 ) * 6.2832;
  vec3 side = vec3( cos( yaw ), 0.0, sin( yaw ) );
  vec3 face = vec3( -side.z, 0.0, side.x );
  // lean: random curl plus the wind (gusting)
  float wl = length( uWind );
  vec2 wd = wl > 0.1 ? uWind / wl : vec2( 0.8, 0.6 );
  float gust = sin( uTime * 1.7 + base.x * 0.35 + base.z * 0.21 ) * 0.5 + 0.5;
  vec3 lean = face * ( fract( rnd * 7.3 ) - 0.5 ) * mix( 0.5, 1.1, mown ) + vec3( wd.x, 0.0, wd.y ) * ( 0.08 + wl * 0.03 ) * ( 0.4 + 0.6 * gust );
  // a passing car's wake: the blades lie over after it and whip back (each at its own phase)
  if ( h > 0.004 ) {
    vec4 wk = carWake( base );
    lean += ( wk.xyz + vec3( side.x, 0.0, side.z ) * sin( uTime * 23.0 + rnd * 40.0 ) * wk.w * 0.35 ) * 0.75;
  }
  transformed = base;
  if ( cc < 0.5 ) transformed -= side * w;
  else if ( cc < 1.5 ) transformed += side * w;
  else { vec3 tip = vec3( 0.0, 1.0, 0.0 ) + lean; transformed += tip * min( 1.0, 1.15 / length( tip ) ) * h; }
  if ( uDebug > 0.0 ) { transformed = base + ( cc < 0.5 ? -side * 0.1 : cc < 1.5 ? side * 0.1 : vec3( 0.0, uDebug * ( 0.1 + g.r ), 0.0 ) ); h = uDebug; }
  if ( h < 0.004 ) transformed = vec3( 0.0, -1e5, 0.0 );
  vGH = cc > 1.5 ? 1.0 : 0.0;
  // (the dark thatch only reads up close: further out a dark-rooted blade is a black stick)
  vGRoot = mix( 0.55, 0.9, smoothstep( 5.0, 18.0, dist ) );
  // colour: the ground palette, fresh green to straw, lighter tips
  float dry = texture2D( tNoise, base.xz * 0.0041 + vec2( 0.37, 0.19 ) ).g;
  vec3 col = mix( uMeadowC, uLawnC, mown );
  col = mix( col, uStrawC, smoothstep( 0.45, 0.8, dry ) * ( 1.0 - mown * 0.6 ) * 0.7 + fract( rnd * 3.7 ) * 0.12 );
  // every blade its own shade, a few dead straw ones in the lawn
  // (lifted with the verge shader's lush lawn — trackside/materials.ts GRASS_FRAG — or the blades stand
  // darker than the ground they grow from)
  // (the same yellower summer green as the verge under it: materials.ts GRASS_FRAG)
  vGC = col * vec3( 1.2, 1.14, 0.74 ) * ( 0.85 + 0.45 * fract( rnd * 5.3 ) );
  vGC = mix( vGC, uStrawC * 0.9, step( 0.93, fract( rnd * 11.7 ) ) * 0.7 );
  // ...and the sward varies field by field: blue-green rye in the hollows, yellower on the crowns
  {
    float sp = texture2D( tNoise, base.xz * 0.032 + vec2( 0.27, 0.71 ) ).g;
    vGC = mix( vGC, vGC * vec3( 0.84, 0.95, 1.08 ), smoothstep( 0.5, 0.8, sp ) * 0.5 );
    vGC = mix( vGC, vGC * vec3( 1.1, 1.05, 0.8 ), smoothstep( 0.45, 0.2, sp ) * 0.4 );
  }
  // mown stripes: the blades of each pass lie the way the mower went — that lean is most of a lawn's
  // stripes — brighter where they lean away from the eye; the same bands as the ground under them
  // (trackside/materials.ts GRASS_FRAG: period 12 m on the diagonal, each pass its own strength)
  if ( mown > 0.5 ) {
    vec3 tg = gFetch( i0 + 1.0, 0.0 ) - gFetch( i0, 0.0 );
    tg = normalize( vec3( tg.x, 0.0, tg.z ) + vec3( 1e-5 ) );
    float sx = ( s + lat * 0.55 ) / 12.0 + 0.12 * sin( s * 0.045 + lat * 0.11 ) + 0.08 * sin( s * 0.017 - lat * 0.07 );
    float band = ( fract( sx ) < 0.5 ? 1.0 : -1.0 ) * ( 0.55 + 0.45 * gHash( vec2( floor( sx ), 7.3 ) ) );
    vec3 toEye = normalize( vec3( cameraPosition.x - base.x, 0.0, cameraPosition.z - base.z ) + vec3( 1e-5 ) );
    vGC *= 1.0 - 0.22 * band * dot( toEye, tg );
    transformed += tg * band * 0.06 * vGH;
  }
  if ( uDebug > 0.0 ) vGC = vec3( g.r, clamp( g.g * 0.2 + 0.5, 0.0, 1.0 ), g.b );
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGC;\nvarying float vGH;\nvarying float vGRoot;\nuniform float uWet;\nuniform float uSnowCover;`)
      // dark in the thatch at the root, the sun-bleached tip paler and yellower: what makes a lawn read as blades
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix( vGC * vGRoot, vGC * vec3( 1.35, 1.32, 1.05 ), vGH * vGH ) * mix( 1.0, 0.7, uWet );\n// buried in snow to the tips (a frost: white-rimed blades)\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.78, 0.81, 0.86 ), uSnowCover * mix( 0.95, 0.7, vGH ) );`)
      .replace('normal *= faceDirection;', '')
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
float gNear = 1.0 - ( vGRoot - 0.3 ) / 0.6;
reflectedLight.indirectDiffuse *= mix( mix( 0.85, 0.45, gNear ), 1.0, vGH );
reflectedLight.directDiffuse *= mix( mix( 0.92, 0.7, gNear ), 1.0, vGH );`,
      );
  };
  mat.customProgramCacheKey = () => 'apex-grass-v15';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'grass_blades';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.userData.stats = { grassBins, bins: BINS * n, blades: nearCount, bladesLong: count, bakeMs: Math.round(bakeMs) };
  mesh.userData.uniforms = uniforms;

  const cam = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  let hint = -1;
  let enabled = true;
  return {
    mesh,
    update(camera, elapsed) {
      uniforms.uTime.value = elapsed;
      if (!enabled) {
        mesh.visible = false;
        return;
      }
      camera.getWorldPosition(cam);
      const pr = track.project(cam.x, cam.z, hint, 60);
      hint = pr.index;
      const far = Math.abs(pr.lateral) > LAT + 25 || cam.y - track.heightAt(pr.s) > 30;
      mesh.visible = !far;
      if (far) return;
      camera.getWorldDirection(fwd);
      const i = pr.index;
      const j = (i + 3) % n;
      const along = fwd.x * (track.px[j] - track.px[i]) + fwd.z * (track.pz[j] - track.pz[i]);
      // the window runs on ahead of where the camera looks
      uniforms.uS0.value = Math.floor(pr.s);
      uniforms.uDir.value = along >= 0 ? 1 : -1;
    },
    setLong(on) {
      geo.setDrawRange(0, (on ? count : nearCount) * V);
      uniforms.uFade.value.set(...(on ? FADE_FAR : FADE));
    },
    setEnabled(on) {
      enabled = on;
      if (!on) mesh.visible = false;
    },
  };
}
