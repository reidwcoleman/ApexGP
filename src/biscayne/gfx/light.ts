import * as THREE from 'three/webgpu';
import { Fn, mix, vec3, vec4, float, vec2, mat4, sampler, samplerComparison, texture, cubeTexture, positionWorld, normalWorld, normalView, cameraPosition, cameraWorldMatrix, cameraViewMatrix, positionViewDirection, roughness, specularColorBlended, diffuseContribution, screenCoordinate, velocity, output, mrt, clearcoat, clearcoatRoughness, clearcoatNormalView, property, packHalf2x16, positionView } from 'three/tsl';
import { W, K, E } from './core';
import { LAMPS, LAMP_BUF } from './lamps';
void packHalf2x16; void mat4; void positionView;
/** One light for the whole city, used by every lit material through the renderer's lighting (nobody has to do anything): sun with shadows, sky with the city's own occlusion, bounce, mirrors, lamps.
 *  Screen-space light (short-range occlusion and bounce, mirrors on the road) comes from the last frame, looked up where this piece of surface was then: so it is mixed in properly, before the material reflects it. */

/** the sky and the player's surroundings by roughness: two columns of octahedral pictures, 256, 128, 64, 32, 16 dots, and one of plain irradiance */
export const ATLAS = { w: 528, h: 400 };
export const ENV_WGSL = K(`
const AT = array<vec3f, 6>(vec3f(0.0, 0.0, 256.0), vec3f(0.0, 264.0, 128.0), vec3f(136.0, 264.0, 64.0), vec3f(208.0, 264.0, 32.0), vec3f(208.0, 304.0, 16.0), vec3f(232.0, 304.0, 16.0));
/* place and size of a level's picture (worked out, not looked up in a list: a list with a running number lives in slow memory) */
fn envTile(l: i32) -> vec3f { let z = exp2(8.0 - f32(min(l, 4))); return select(select(select(vec3f(select(208.0, 232.0, l == 5), 304.0, z), vec3f(208.0, 264.0, z), l == 3), vec3f(136.0, 264.0, z), l == 2), vec3f(0.0, select(0.0, 264.0, l == 1), z), l < 2); }
fn envLevel(t: texture_2d<f32>, s: sampler, d: vec3f, l: i32, col: f32) -> vec4f { let a = envTile(l); let u = envEnc(d) * a.z + 4.0 + a.xy + vec2f(col * 264.0, 0.0); return textureSampleLevel(t, s, u / vec2f(528.0, 400.0), 0.0); }
fn envLod(r: f32) -> f32 { if (r < 0.15) { return r / 0.15; } if (r < 0.35) { return 1.0 + (r - 0.15) / 0.2; } if (r < 0.6) { return 2.0 + (r - 0.35) / 0.25; } return min(4.0, 3.0 + (r - 0.6) / 0.4); }
fn envRough(l: i32) -> f32 { return array<f32, 5>(0.0, 0.15, 0.35, 0.6, 1.0)[l]; }
fn envAt(t: texture_2d<f32>, s: sampler, d: vec3f, r: f32, col: f32) -> vec4f { let l = envLod(r); let i = i32(floor(l)); let a = envLevel(t, s, d, i, col); if (l - f32(i) < 0.01) { return a; } return mix(a, envLevel(t, s, d, i + 1, col), l - f32(i)); }
/* rough: one of two neighbouring levels by the noise of the frame (one look instead of two; the joined frames mix them) */
fn envSome(t: texture_2d<f32>, s: sampler, d: vec3f, r: f32, col: f32, n: f32) -> vec4f { if (r < 0.35) { return envAt(t, s, d, r, col); } return envLevel(t, s, d, i32(min(4.0, floor(envLod(r) + n))), col); }
fn envIrr(t: texture_2d<f32>, s: sampler, d: vec3f, col: f32) -> vec3f { return envLevel(t, s, d, 5, col).rgb; }
`);
const CITY_WGSL = K(`
struct Place { v: f32, vSide: f32, lit: f32, roof: f32, lamps: vec3f, h: f32, sh: f32 };
fn openAt(v: vec4f, h: f32) -> f32 { if (h < 8.0) { return mix(v.x, v.y, sat((h - 1.0) / 7.0)); } if (h < 25.0) { return mix(v.y, v.z, (h - 8.0) / 17.0); } if (h < 60.0) { return mix(v.z, v.w, (h - 25.0) / 35.0); } return mix(v.w, 1.0, sat((h - 60.0) / 90.0)); }
fn placeAt($E, c: texture_2d_array<f32>, s: sampler, P: vec3f, N: vec3f) -> Place { var o: Place; let m = (*e)[E_MAP]; let uv = (P.xz + N.xz * 6.0 - m.xy) * m.zw; o.h = max(P.y - 1.5, 0.0); if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { o.v = 1.0; o.vSide = 1.0; o.lit = 1.0; o.sh = -99.0; return o; }
  let v = textureSampleLevel(c, s, uv, 0, 0.0); let i = textureSampleLevel(c, s, uv, 1, 0.0); o.v = openAt(v, o.h); o.vSide = o.v; o.lit = i.g; o.roof = i.b; o.lamps = textureSampleLevel(c, s, uv, 2, 0.0).rgb * (*e)[E_LIGHTCOL].w; return o; }
`);
const CUT = new Set((new URLSearchParams(location.search).get('cut') ?? '').split(','));
/** n places spread evenly over a disc of radius 1 */
const spots = (n: number): [number, number][] => Array.from({ length: n }, (_, k) => { const a = k * 2.399963, r = Math.sqrt((k + .5) / n); return [Math.cos(a) * r, Math.sin(a) * r]; }), turned = (p: [number, number]) => `vec2f(ro.x * ${p[0].toFixed(5)} - ro.y * ${p[1].toFixed(5)}, ro.y * ${p[0].toFixed(5)} + ro.x * ${p[1].toFixed(5)})`.replaceAll('- ro.y * -', '+ ro.y * ').replaceAll('+ ro.x * -', '- ro.x * ');
const SHADOW_WGSL = K(`
/* x: 0 = in shadow, 1 = in the sun. Edge softness grows with the distance to what casts it, as the sun is a disc. y: how much of its tone is left to chance here (wide half shade): the joining of frames then waits longer before it believes one picture */
fn sunSeen($E, map: texture_depth_2d_array, cs: sampler_comparison, city: texture_2d_array<f32>, cityS: sampler, P: vec3f, N: vec3f, px: vec2f, most: i32) -> vec2f {
  let L = (*e)[E_LIGHT].xyz; let nl = dot(N, L); var i = 0; var q = vec3f(0.0); var info = vec4f(0.0); var fade = 1.0;
  for (; i < 4; i++) { let k = E_C0 + u32(i) * 4u; info = (*e)[k + 3u]; if (info.w < 0.5) { i = 4; break; } let p = vec4f(P + N * info.x * (0.8 + 2.2 * (1.0 - sat(nl))), 1.0); q = vec3f(dot((*e)[k], p), dot((*e)[k + 1u], p), dot((*e)[k + 2u], p)); let ed = max(abs(q.x - 0.5), abs(q.y - 0.5)); let m = 0.47; if (ed < m) { fade = 1.0 - smoothstep(m - 0.05, m, ed); if (i < 3 && ign(px + 7.3, (*e)[E_MISC].x) > fade) { continue; } break; } }
  var far = 1.0; if (i >= 3) { let m = (*e)[E_MAP]; let uv = (P.xz + (N.xz * 5.0 + normalize(L.xz + 1e-4) * 4.0) - m.xy) * m.zw; if (all(uv > vec2f(0.0)) && all(uv < vec2f(1.0))) { let S = textureSampleLevel(city, cityS, uv, 1, 0.0).r; far = smoothstep(S - 2.0, S + 5.0, P.y + 1.0); } if (i >= 4) { return vec2f(far, 0.0); } }
  let noise = ign(px, (*e)[E_MISC].x) * 6.2831853; let size = 2.0 * info.z / info.x; let rz = q.z + (0.02 + info.x * 0.9) / info.y; let step = 1.0 / (2.0 * info.z);
  /* how the depth of this very surface goes on beside the dot: every look at the map is compared with that. Compared with the dot's own depth, whatever the sun only grazes (doors and wheel arches in the evening, house walls along the street) shaded itself in grey blotches */ let kc = E_C0 + u32(i) * 4u; var gr = -vec2f(dot(N, (*e)[kc].xyz), dot(N, (*e)[kc + 1u].xyz)) / max(nl, 0.06); gr *= select(0.0, min(1.0, 7.0 * step / max(length(gr), 1e-6)) * dot((*e)[kc + 2u].xyz, L) / (step * step), nl > 0.0);
  /* (the looks at the map are written out in fours, not in a loop: the chip then fetches them side by side instead of waiting for each) how far away is what stands in the way */
  let R = min(info.z * 0.06, 1.6); let ro = vec2f(cos(noise), sin(noise)); let moon = (*e)[E_SUNTOA].w > 0.99; var soft = info.x * step; var wide = 0.0; if (!moon) { let br = R * step; let b4 = vec4f(${spots(4).map((p, k) => `textureLoad(map, vec2i((q.xy${k ? ` + ${turned(p)} * br` : ''}) * size), i, 0)`).join(', ')}); let r4 = vec4f(rz) + vec4f(0.0, ${spots(4).slice(1).map((p) => `dot(${turned(p)}, gr)`).join(', ')}) * br; /* (the first one looks straight at the sun: four thrown wide of it all went through the windows of a car now and then, and shaded gloves, vents and dashboard got white specks of full sun) */
  let hit = select(vec4f(0.0), vec4f(1.0), b4 > r4); let n = dot(hit, vec4f(1.0)); if (n < 0.5) { return vec2f(select(1.0, mix(far, 1.0, fade), i == 3), 0.0); } let gap = dot(hit, b4 - r4) / n * info.y; soft = clamp(gap * 0.0100, info.x * 0.75, R) * step; wide = select(sat(soft * 2.0 * info.z * 14.0 - 0.2), 0.0, n > 3.5); } /* (the moon's shade has one softness everywhere) */ let P8 = q.xy;
  var s = dot(vec4f(${spots(8).filter((_, k) => k % 2 === 1).map((p) => `textureSampleCompareLevel(map, cs, P8 + ${turned(p)} * soft, i, rz + dot(${turned(p)}, gr) * soft)`).join(', ')}), vec4f(0.25));
  /* four agree: done. Else it is an edge: four more */ if (s > 0.02 && s < 0.98) { wide = max(wide, sat(soft * 2.0 * info.z * 14.0 - 0.2)); } if (most > 4 && i < 2 && !moon && ((s > 0.02 && s < 0.98) || wide > 0.0)) { s = s * 0.5 + dot(vec4f(${spots(8).filter((_, k) => k % 2 === 0).map((p) => `textureSampleCompareLevel(map, cs, P8 + ${turned(p)} * soft, i, rz + dot(${turned(p)}, gr) * soft)`).join(', ')}), vec4f(0.125)); }
  if (i == 3) { s = mix(far, s, fade); } return vec2f(s, wide); }
/* the last hand's breadth, which no map resolves: march through last frame's distances toward the light (what moves by itself is marked there and left out: its shadow would trail behind) */
fn contact($E, dep: texture_2d<f32>, P: vec3f, N: vec3f, px: vec2f, z: f32) -> f32 {
  if (z > 60.0) { return 1.0; } let L = (*e)[E_LIGHT].xyz; let len = min(0.10 + z * 0.02, 0.7); let j = ign(px + 3.1, (*e)[E_MISC].x); let vp = emat(e, E_PVP); let a = vp * vec4f(P + N * (0.004 + z * 0.0012), 1.0); let b = vp * vec4f(L * len, 0.0); let res = (*e)[E_RES].xy; var o = 0.0; /* how much deeper the next dot of the same surface lies: ground seen flat shaded itself in rows of black dots from twenty metres on */ let foot = z / ((*e)[E_PROJ1].y * res.y * 0.5) / max(abs(dot(N, normalize((*e)[E_EYE].xyz - P))), 0.02); if (foot > 0.24) { return 1.0; } let g0 = 0.004 + z * 0.0016 + foot; let g1 = 0.06 + len * 0.55;
  ${[0, 1, 2].map((g) => `{ let t = pow((vec3f(${g * 3}.0, ${g * 3 + 1}.0, ${g * 3 + 2}.0) + j) / 9.0, vec3f(1.4)); let w = a.w + b.w * t; let u = ((a.x + b.x * t) / w * 0.5 + 0.5) * res.x; let v = (0.5 - (a.y + b.y * t) / w * 0.5) * res.y; let d = vec3f(${[0, 1, 2].map((q) => `textureLoad(dep, vec2i(vec2f(u[${q}], v[${q}])), 0).r`).join(', ')}); let gap = w - d; let h = select(vec3f(0.0), 1.0 - t * t * 0.7, (d > vec3f(0.0)) & (gap > vec3f(g0)) & (gap < vec3f(g1)) & (u > vec3f(0.0)) & (v > vec3f(0.0))); o = max(o, max(h.x, max(h.y, h.z))); }`).join('\n  ')}
  return 1.0 - o * (1.0 - smoothstep(40.0, 60.0, z)) * (1.0 - smoothstep(0.10, 0.24, foot)); }
`);
/** ?cut=contact,sun,screen,mirror,lamps,uncover leaves parts of the light out, to find what costs how much */
/** everything but the lamps. out: 0 = sky and bounce on the surface (irradiance), w = sun; 1 = mirror light for the base, w = occlusion; 2 = mirror light for the clear coat */
const AMBIENT = (o: { full: boolean; taps: number; /** the last hand's breadth of shadow */ near?: boolean; /** occlusion, bounce and mirrors from the picture */ screen?: boolean }) => W(`fn cityLight${o.full ? 'Main' + o.taps : 'Cube'}($E, city: texture_2d_array<f32>, cityS: sampler, atlas: texture_2d<f32>, atlasS: sampler, sm: texture_depth_2d_array, smC: sampler_comparison${o.full ? ', cube: texture_cube<f32>, cubeS: sampler, dep: texture_2d<f32>, gi: texture_2d<f32>, ssr: texture_2d<f32>, hd: texture_2d<f32>, see: texture_2d<f32>' : ''}, P: vec3f, N: vec3f, V: vec3f, rough: f32, Nc: vec3f, rc: f32, cc: f32, px: vec2f, vel: vec2f, thin: f32, PS: vec3f) -> mat4x4f {
  var out = mat4x4f(); let pl = placeAt(e, city, cityS, P, N); let L = (*e)[E_LIGHT].xyz; let Lc = (*e)[E_LIGHTCOL].rgb; let nl = dot(N, L); let G = (*e)[E_GLOW].rgb;
  /* sun */
  var sun = 1.0; let m = (*e)[E_MAP]; let cl = (P.xz - (*e)[E_CLOUD].yz * 0.0 - m.xy) * m.zw; if (all(cl > vec2f(0.0)) && all(cl < vec2f(1.0))) { sun = textureSampleLevel(city, cityS, cl, 3, 0.0).r; }
  let vz = dot(P - (*e)[E_EYE].xyz, (*e)[E_FORWARD].xyz); /* under street lamps the moon is one part in ten: there its shade is not looked up */ let moon = select(0.0, smoothstep(2.0, 5.0, lum(pl.lamps) / max(lum(Lc), 1e-6)), (*e)[E_SUNTOA].w > 0.99);
  if (${CUT.has('sun') ? 'false && ' : ''}moon < 1.0 && (nl > -0.02 || thin > 0.0)) { let seen = sunSeen(e, sm, smC, city, cityS, PS, N, px, ${o.full ? `select(${o.taps}, ${Math.max(3, o.taps >> 1)}, thin > 0.5)` : o.taps}); sun *= seen.x; out[3].x = seen.y; ${o.full ? 'if (' + (CUT.has('contact') || !o.near ? 'false && ' : '') + 'sun > 0.01 && thin < 0.5 && (*e)[E_SUNTOA].w < 0.99) { sun *= contact(e, dep, P, N, px, vz); }' : ''} } else if (moon < 1.0) { sun = 0.0; } if (moon > 0.0) { sun = mix(sun, 0.3 * step(0.0, nl), moon); }
  /* between towers at night: a thousand lit windows and the glow of the whole city, not the moon. Where a tower stood before the moon the street was pitch black, with a hard edge right across it */ let town = select(0.0, 1.0 - smoothstep(0.55, 0.9, pl.v), (*e)[E_SUNTOA].w > 0.99); sun = mix(sun, 0.4, town * 0.85);
  /* sky, and light thrown back by the ground and the walls */
  let up = envIrr(atlas, atlasS, vec3f(0.0, 1.0, 0.0), 0.0); let sky = envIrr(atlas, atlasS, N, 0.0); let gE = Lc * max(L.y, 0.0) * pl.lit + up * pl.v + pl.lamps * 0.9; let warm = (*e)[E_BOUNCE].rgb; let gL = gE * warm; let wL = (Lc * mix(0.30, 0.62, (*e)[E_BOUNCE].w) * max(pl.lit, 0.45 * (*e)[E_BOUNCE].w) * sat(1.0 - L.y * 0.5) + up * pl.v * 0.42 + pl.lamps * 0.35) * vec3f(0.44, 0.41, 0.37);
  let down = 0.5 - 0.5 * N.y; let shut = 1.0 - pl.v; var irr = sky * mix(pl.v, 1.0, 0.04) + gL * down * mix(1.0, 0.75, sat(pl.h / 120.0)) + wL * shut * (0.55 + 0.45 * (1.0 - abs(N.y)));
  /* streets too far for single lamps are lit from the map */ let away = smoothstep(150.0, 235.0, distance(P.xz, (*e)[E_EYE].xz)); irr += G * (0.5 + 2.3 * town) + pl.lamps * (0.15 + away * exp(-pl.h * 0.12) * (0.25 + 0.75 * max(N.y, 0.0)));
  var ao = 1.0;
  ${o.full && !o.screen ? 'let srs = vec4f(0.0);' : ''}
  ${o.full && o.screen ? `
  /* last frame's screen light at the place where this point was: four half-size dots, weighed by whether they show the same surface */
  let hs = (*e)[E_HALF].xy; let uv0 = (px + (*e)[E_JIT].xy * vec2f(-0.5, 0.5) * (*e)[E_RES].xy) * (*e)[E_RES].zw - vel * vec2f(0.5, -0.5); let g = uv0 * hs - 0.5; let g0 = floor(g); let fr = g - g0; let zp = -(emat(e, E_PVIEW) * vec4f(P, 1.0)).z; let hp = emat(e, E_PVP) * vec4f(P, 1.0); let mv = length((uv0 - vec2f(hp.x, -hp.y) / hp.w * 0.5 - 0.5) * (*e)[E_RES].xy); let goes = mv > 1.0; /* does this piece move by itself? About as fast as the mark in the old distances asks for: then either answer fits */ let sure = mv < 0.6 || mv > 1.6;
  var W0 = 0.0; var gis = vec4f(0.0); var srs = vec4f(0.0); let glossy = min(rough, select(1.0, rc, cc > 0.05)) < 0.6;
  if (${CUT.has('screen') ? 'false && ' : ''}thin < 0.5 && all(uv0 > vec2f(0.0)) && all(uv0 < vec2f(1.0))) { let tol = 0.014 + 2.4 / ((*e)[E_PROJ1].y * hs.y * max(abs(dot(N, V)), 0.03)); let spot = px * (*e)[E_RES].zw; /* the road right behind the player's car: its shade travels with the car, so it is looked up on the screen and not on the road */ let tail = ${!CUT.has('uncover')} && !goes && vz < 7.5 && abs(spot.x - 0.5) < 0.23 && spot.y > 0.76; let one = clamp(vec2i(floor(g + vec2f(ign(px + 5.9, (*e)[E_MISC].x), ign(px + 47.3, (*e)[E_MISC].x)))), vec2i(0), vec2i(hs) - 1); let far1 = select(zp, vz, goes); /* the shade by lamps lies in the same half-size dots and is looked up in the same places */ let dusk = (*e)[E_SUNTOA].w > 0.02; var sv = vec2f(0.0);
    if (${!CUT.has('one')} && !tail) { let d1 = textureLoad(hd, one, 0).r; let m1 = textureLoad(dep, one * 2 + 1, 0).r; let g1 = textureLoad(gi, one, 0); let r1 = textureLoad(ssr, one, 0); if (abs(d1 - far1) < max(vz, 0.1) * tol * 0.8 && ((m1 < 0.0) == goes || !sure)) { W0 = 1.0; gis = g1; srs = select(vec4f(0.0), r1, glossy); if (dusk) { sv = textureLoad(see, one, 0).rg; } } }
    /* (that is nearly always so: the joined frames make the mean of the four. Else all of them are weighed; and where none fits, just uncovered (road behind the car): what the same place on the screen had, if it lay as far away. Behind something that travels with the camera that is the right shade) */
    if (W0 == 0.0) { let c1 = vec2i(spot * hs); let z0 = max(vz, 0.1) * tol; for (var i = select(0, 4, tail); i < ${CUT.has('uncover') ? 4 : 7}; i++) { if (i == 4 && W0 > 0.03) { break; } let own = i < 4; let c = clamp(select(c1 + vec2i(select(0, 1, i == 5), select(0, 3, i == 6)), vec2i(g0) + vec2i(i & 1, i >> 1), own), vec2i(0), vec2i(hs) - 1); let d = textureLoad(hd, c, 0).r; let m = textureLoad(dep, c * 2 + 1, 0).r; let g1 = textureLoad(gi, c, 0); let r1 = textureLoad(ssr, c, 0);
      let df = (d - select(vz, far1, own)) / (z0 * select(1.5, 1.0, own)); let w = select(0.4, select(1.0 - fr.x, fr.x, (i & 1) == 1) * select(1.0 - fr.y, fr.y, i > 1) + 0.02, own) * exp(-df * df) * select(0.02, 1.0, (m < 0.0) == goes || !sure); if (w > 1e-3) { W0 += w; gis += g1 * w; srs += r1 * w; if (dusk) { sv += textureLoad(see, c, 0).rg * w; } } } if (!glossy) { srs = vec4f(0.0); } } if (dusk && W0 > 0.02) { out[3].y = 1.0 - sv.y / W0; out[3].z = 1.0 - sv.x / W0; } }
  if (W0 > 0.02) { gis /= W0; srs /= W0; ao = pow(gis.a, 1.25); irr = irr * ao + gis.rgb; } else { srs = vec4f(0.0); }
  ` : ''}
  /* mirrors (leaves hardly have any: their sheen is the light around them) */
  if (thin > 0.5) { out[1] = vec4f(irr / PI, ao); out[0] = vec4f(irr, sun); return out; }
  let sinH = clamp(1.0 - pl.v, 0.0, 0.97); let dcube = distance(P, (*e)[E_CUBE].xyz); let wc = (*e)[E_CUBE].w * (1.0 - smoothstep(28.0, 75.0, dcube));
  let dice = ign(px + 21.7, (*e)[E_MISC].x);
  for (var k = 0; k < ${CUT.has('mirror') ? 0 : 2}; k++) { if (k == 1 && cc < 0.02) { break; } let n = select(Nc, N, k == 0); let r = select(rc, rough, k == 0); var R = reflect(-V, n); R = normalize(mix(R, n, r * r * r * r * 0.7)); let hz = R.y + 0.02;
    ${o.full ? `let wl = select(wc, 1.0, r > 0.35 && wc > 0.97);` : ''}
    let soft = 0.05 + r * 0.55; var rad = vec3f(0.0); ${o.full ? 'if (wl < 1.0) {' : '{'} let sk = ${o.full ? 'envSome' : 'envAt'}(atlas, atlasS, normalize(vec3f(R.x, max(R.y, 0.015), R.z)), r, 0.0${o.full ? ', dice' : ''}).rgb; let wallL = wL / PI * (0.75 + 0.5 * sat(1.0 - R.y)) + G * 0.1; let gndL = gL / PI; let low = mix(gndL, wallL, smoothstep(-0.10 - r * 0.3, 0.02 + r * 0.3, R.y)); let hs2 = mix(sinH, sinH * 0.75, r);
    rad = mix(low, sk, smoothstep(hs2 - soft, hs2 + soft, hz + 0.03)); }
    ${o.full ? `if (wl > 0.0) { let C = (*e)[E_CUBE].xyz; var t = 34.0; if (R.y < -0.02) { t = min(t, (P.y - (C.y - 1.1)) / -R.y); } let dir = normalize(P + R * max(t, 0.2) - C); var lo = envSome(atlas, atlasS, dir, max(r, 0.15), 1.0, dice).rgb; if (r < 0.15) { /* lacquer and glass: the picture itself, as soft as the surface is and no softer. (A sharp picture laid over a blurred one, as it was, looks like dust on the paint) */ let size = f32(textureDimensions(cube).x); var sh = textureSampleLevel(cube, cubeS, vec3f(CUBEX dir.x, dir.yz), max(log2(r * r * 0.9 * size + 1e-4), (*e)[E_TUNE].x)); /* a sign or a lamp is a handful of dots in this small picture: held back at night, or it stands as hard coloured specks on paint and puddles */ sh = vec4f(sh.rgb * min(1.0, mix(12.0, 1.6, (*e)[E_SUNTOA].w) / max(max(sh.r, max(sh.g, sh.b)), 1e-3)), sh.a); let sskyd = normalize(vec3f(dir.x, max(dir.y, 0.015), dir.z)); lo = mix(sh.rgb + envLevel(atlas, atlasS, sskyd, 0, 0.0).rgb * (1.0 - sh.a), lo, smoothstep(0.09, 0.15, r)); } rad = mix(rad, lo, wl); }
    if ((k == 0 && cc < 0.05) || k == 1) { let a = srs.a * (1.0 - smoothstep(0.42, 0.6, r)); rad = mix(rad, srs.rgb, a); }` : ''}
    if (k == 0) { out[1] = vec4f(rad, ao); } else { out[2] = vec4f(rad, 0.0); } }
  out[0] = vec4f(irr, sun); return out; }`.replaceAll('CUBEX', '-'), [ENV_WGSL, CITY_WGSL, SHADOW_WGSL]);

/** haze between the eye and what is seen, coloured by the sky behind it */
const HAZE = W(`fn cityHaze($E, atlas: texture_2d<f32>, atlasS: sampler, col0: vec4f, P: vec3f, eye: vec3f) -> vec4f { var col = col0; /* in the small picture of the surroundings a lamp or a sign is one or two dots: held back before it is filtered. Held back afterwards, the soft dot became a hard white square in every puddle */ if ((*e)[E_TUNE].y > 0.5) { col = vec4f(col.rgb * min(1.0, mix(24.0, 1.3, (*e)[E_SUNTOA].w) / max(max(col.r, max(col.g, col.b)), 1e-3)), col.a); } let v = P - eye; let d = length(v); let r = v / max(d, 1e-3); let H = (*e)[E_FOG].w; let y0 = max(eye.y, 0.0); let dy = r.y * d; var dens = exp(-y0 / H); if (abs(dy) > 1.0) { dens = dens * (1.0 - exp(-dy / H)) * H / dy; }
  let od = (*e)[E_FOG].rgb * d * dens; let T = exp(-od); let a = envLevel(atlas, atlasS, normalize(vec3f(r.x, max(r.y, 0.035), r.z)), 1, 0.0).rgb; return vec4f(col.rgb * T + a * (1.0 - T), col.a); }`, [ENV_WGSL]);

export interface LightTex { city: THREE.Texture; atlas: THREE.Texture; shadow: THREE.DepthTexture; cube: THREE.CubeTexture; depth: THREE.Texture; gi: THREE.Texture; ssr: THREE.Texture; hd: THREE.Texture; see: THREE.Texture; grid: THREE.Texture }
let nodes: any = null;
const makeNodes = (t: LightTex) => { const n: any = {}; for (const [k, v] of Object.entries(t)) n[k] = (v as any).isCubeTexture ? cubeTexture(v as any) : texture(v as any); n.cityS = sampler(n.city); n.atlasS = sampler(n.atlas); n.cubeS = sampler(n.cube); n.smC = samplerComparison(n.shadow); return n; };

/** what a material may say about itself beyond three's own values (set these on the material): `thinNode` vec3 = colour of the sunlight that comes through (leaves, awnings, cloth, umbrellas); `skinNode` float 0..1 = light creeps around the edge of the shade, red first */
export interface Extra { thinNode?: any; skinNode?: any; /** float 0..1: how far coloured lamps (neon) lose their colour here, toward a warm street light as bright: faces and hair stay faces */ tameNode?: any; /** where in the world the sun's shadows are asked for this dot, if not where it lies (flat pictures of trees: they would cut themselves in half) */ sunAt?: any }
/** how much of the light of this dot is left to chance (see sunSeen); goes with the normals to the joining of frames */
const CHANCE: any = (property as any)('float', 'cityChance');
export class CityLights extends (THREE as any).LightsNode {
  static get type() { return 'CityLights'; }
  constructor(private mode: 'main' | 'cube', private fn: any) { super(); }
  get hasLights() { return true; }
  customCacheKey() { return this.mode === 'main' ? 7001 : 7002; }
  getBuiltinLights() { return []; }
  getHash() { return 'city-' + this.mode; }
  setupLights(b: any, lightNodes: any[]) {
    super.setupLights(b, lightNodes); const x = b.context, mat = b.material as Extra & THREE.MeshPhysicalNodeMaterial, main = this.mode === 'main', lm = x.lightingModel, r = x.reflectedLight, coat = lm.clearcoat === true;
    const N = normalWorld, V = cameraPosition.sub(positionWorld).normalize(), Nc = coat ? clearcoatNormalView.transformDirection(cameraWorldMatrix) : N, rc = coat ? clearcoatRoughness : float(1), cc = coat ? clearcoat : float(0), thin = mat.thinNode ?? null, skin = mat.skinNode ?? null;
    const a: any = { e: E, city: nodes.city, cityS: nodes.cityS, atlas: nodes.atlas, atlasS: nodes.atlasS, sm: nodes.shadow, smC: nodes.smC, P: positionWorld, N, V, rough: roughness, Nc, rc, cc, px: screenCoordinate, vel: main ? velocity : vec2(0), thin: thin ? float(1) : skin ? float(.25) : float(0), PS: mat.sunAt ?? positionWorld };
    if (main) Object.assign(a, { cube: nodes.cube, cubeS: nodes.cubeS, dep: nodes.depth, gi: nodes.gi, ssr: nodes.ssr, hd: nodes.hd, see: nodes.see });
    const o = this.fn(a).toVar('lightSum'); if (main) CHANCE.assign(o.element(3).x); const sunE = E.element(2).rgb.mul(o.element(0).w).toVar('citySun'), Lw = E.element(1).xyz, Lv = Lw.transformDirection(cameraViewMatrix);
    lm.direct({ lightDirection: Lv, lightColor: sunE, reflectedLight: r, lightNode: this }, b);
    if (thin) r.directDiffuse.addAssign(sunE.mul(vec3(thin)).mul(N.dot(Lw).negate().max(0)).mul(1 / Math.PI));
    if (skin) { const nl = N.dot(Lw), w = vec3(.32, .12, .06).mul(float(skin)); r.directDiffuse.addAssign(sunE.mul(diffuseContribution).mul(nl.add(w).div(w.add(1)).max(0).sub(nl.max(0)).max(0)).mul(1 / Math.PI)); }
    x.irradiance.addAssign(o.element(0).xyz.add(thin ? o.element(0).xyz.mul(vec3(thin)).mul(.35) : vec3(0))); x.radiance.addAssign(o.element(1).xyz); x.iblIrradiance.addAssign(vec3(0)); if (coat) lm.clearcoatRadiance.addAssign(o.element(2).xyz); if (main) x.ambientOcclusion.mulAssign(o.element(1).w.mul(.5).add(.5)); // (the diffuse part already has it; mirrors get half)
    if (CUT.has('lamps')) return; const l = LAMPS({ e: E, lp: LAMP_BUF, grid: nodes.grid, P: positionWorld, N, V, rough: thin ? (roughness as any).max(.55) : roughness, f0: specularColorBlended, Nc, rc, cc, wrap: skin ? float(skin).mul(.25) : float(0), shade: main ? o.element(3).yz.oneMinus() : vec2(1) }).toVar('lampSum');
    const tame = (v: any, k: number) => { if (!mat.tameNode) return v; const a = vec3(v).toVar(), hi = a.r.max(a.g).max(a.b), lo = a.r.min(a.g).min(a.b), sat = hi.sub(lo).div(hi.max(1e-6)).smoothstep(.35, .75); return mix(a, vec3(1.13, .985, .76).mul(a.dot(vec3(.2126, .7152, .0722))), sat.mul(float(mat.tameNode)).mul(k)); };
    r.directDiffuse.addAssign(tame(l.element(0).xyz, 1).mul(diffuseContribution).mul(1 / Math.PI)); r.directSpecular.addAssign(tame(l.element(1).xyz, .6)); if (coat) lm.clearcoatSpecularDirect.addAssign(l.element(2).xyz);
  }
}
export class CityLighting extends (THREE as any).Lighting {
  main: any; cube: any; capture = false;
  constructor(t: LightTex, taps: number, near = true, screen = true) { super(); nodes = makeNodes(t); this.main = new CityLights('main', AMBIENT({ full: true, taps, near, screen })); this.cube = new CityLights('cube', AMBIENT({ full: false, taps: 1 })); }
  getNode(s: any) { return s.isScene ? (this.capture ? this.cube : this.main) : super.getNode(s); }
}
export const hazeNode = () => HAZE({ e: E, atlas: nodes.atlas, atlasS: nodes.atlasS, col0: output, P: positionWorld, eye: cameraPosition });
export { nodes as lightNodes };

/** what the main picture writes besides colour: normal and gloss for mirrors (see-through things leave what lies behind them), and movement */
const octV = W(`fn gbufPack(n: vec3f, r: f32, a: f32) -> vec4f { return vec4f(octEnc(normalize(n)), r, a); }`);
export const makeMRT = () => { const g = Fn((_: any, { material: m }: any) => { const std = m.isMeshStandardNodeMaterial === true, coat = m.useClearcoat === true || m.clearcoat > 0; let n: any = normalView, r: any = std ? roughness : float(1); if (coat) { const k = clearcoat.greaterThan(.05); n = k.select(clearcoatNormalView, normalView); r = k.select(clearcoatRoughness, roughness); } return octV({ n, r, a: m.transparent ? float(0) : std ? CHANCE.clamp(0, 1).mul(-.5).add(1) : float(1) }); })(); const M = (mrt as any)({ output, gbuf: g, velocity }); M.setBlendMode('gbuf', new (THREE as any).BlendMode(THREE.NormalBlending)); return M; };
/** smoke, glass and marks leave the movement of what stands behind them: a puff of smoke knows nothing of its own (nothing of theirs, all of what is there) */
export const keepWhatIsThere = () => { const b = new (THREE as any).BlendMode(THREE.CustomBlending); b.blendSrc = b.blendSrcAlpha = THREE.ZeroFactor; b.blendDst = b.blendDstAlpha = THREE.OneFactor; b.blendEquation = b.blendEquationAlpha = THREE.AddEquation; return b; };
/** things of the air (glow, beams, rain) add light only: normals and movement stay those of what lies behind */
export const airMRT = () => { const keep = (n: any) => n, M = (mrt as any)({ output, gbuf: vec4(0), velocity: vec4(0) }), add = new (THREE as any).BlendMode(THREE.AdditiveBlending); add.premultiplyAlpha = add.premultipliedAlpha = true; /* one + one: these targets have no alpha to read */ M.setBlendMode('gbuf', add); M.setBlendMode('velocity', add); void keep; return M; };
void positionViewDirection; void property; void vec4;
