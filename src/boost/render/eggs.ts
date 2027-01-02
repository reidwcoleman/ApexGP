import * as THREE from 'three';
import type { MapId } from './looks.ts';

/**
 * The crowd: eggs, as the real game's is (looked at close up in its own stands). Plain, matt, faceless, each one
 * a card in the shape of an egg, shaded as if it were round and stood facing the pitch, its foot hidden behind the
 * step. Near half wear their end's colour in one of a few shades, the rest are pastels; now and then one is painted in
 * two halves (in the city, often), and at the seaside they've come in straw hats, caps and sunglasses. Every one
 * bobs and rocks to its own slow beat, hops when the ball nears a goal, and when one goes in that team's end leaps while
 * the other's sinks. A flag here and there over their heads.
 *
 * Two triangles a fan and one draw for all of them, the same in both modes: nothing here is a picture or a model file.
 */
export interface EggStyle {
  /** how big (1: 86 cm across, 116 tall), how far apart along the row, what share of the seats are taken */
  size: number;
  gap: number;
  full: number;
  /** how far up off the step they sit (the bench) */
  lift: number;
  /** the share in the team's colours, and painted in two halves */
  team: number;
  halves: number;
  /** 0 every pastel, 1 only pale ones (pink, cream, sky), 2 hats and sunglasses */
  kind: 0 | 1 | 2;
}
export function eggStyle(id: MapId): EggStyle {
  const s: EggStyle = { size: 1, gap: 0.94, full: 0.95, lift: 0.22, team: 0.46, halves: 0.05, kind: 0 };
  if (id === 'temple') return { ...s, size: 1.3, gap: 1.75, full: 0.78, lift: 0, team: 0.62, halves: 0, kind: 1 };
  if (id === 'coliseum') return { ...s, size: 1.22, gap: 1.12, lift: 0 };
  if (id === 'tokyo') return { ...s, halves: 0.28 };
  if (id === 'miami') return { ...s, gap: 1.02, team: 0.66, halves: 0, kind: 2 };
  return s;
}

const COLOURS = /* glsl */ `
const vec3 BLUES[4] = vec3[4](vec3(0.014, 0.19, 0.8), vec3(0.02, 0.3, 0.88), vec3(0.012, 0.055, 0.66), vec3(0.1, 0.5, 0.86));
const vec3 ORNGS[4] = vec3[4](vec3(0.88, 0.16, 0.012), vec3(0.88, 0.25, 0.025), vec3(0.74, 0.08, 0.022), vec3(0.92, 0.4, 0.07));
const vec3 PASTL[14] = vec3[14](vec3(0.8, 0.75, 0.66), vec3(0.62, 0.67, 0.74), vec3(0.28, 0.75, 0.6), vec3(0.12, 0.62, 0.63), vec3(0.47, 0.32, 0.74), vec3(0.78, 0.33, 0.62),
  vec3(0.4, 0.47, 0.2), vec3(0.78, 0.65, 0.12), vec3(0.48, 0.26, 0.15), vec3(0.8, 0.19, 0.14), vec3(0.78, 0.74, 0.68), vec3(0.2, 0.55, 0.3), vec3(0.66, 0.05, 0.46), vec3(0.11, 0.56, 0.08));
vec3 eggColour(float a, float b, bool blue){
  int k = int(b * 3.999);
  if (a < TEAM) return blue ? BLUES[k] : ORNGS[k];
  #if KIND == 1
  return k < 2 ? vec3(0.8, 0.58, 0.72) : k < 3 ? vec3(0.8, 0.75, 0.7) : blue ? vec3(0.26, 0.5, 0.76) : vec3(0.86, 0.42, 0.2);
  #else
  // (the loud two at the end of the list only now and then)
  return PASTL[int(pow(b, 1.12) * 13.999)];
  #endif
}`;

/** seats: where each fan sits (metres, z up) and which way it faces (radians, 0 along +y) */
export function crowd(group: THREE.Group, seats: Float32Array, st: EggStyle, lean: boolean, U: Record<string, THREE.IUniform>, glsl: { vert: string; common: string; tail: string }): void {
  const n = seats.length / 4;
  if (!n) return;
  const wide = st.kind === 2 ? 1.72 : 1.04, tall = st.kind === 2 ? 1.42 : 1.04;
  const defines: Record<string, string> = { KIND: String(st.kind), TEAM: st.team.toFixed(3), HALVES: st.halves.toFixed(3) };
  if (lean) Object.assign(defines, { BB_LEAN: '', BB_GRADE: '', W_LEAN: '', W_AIR: '1.0' });
  const at = new THREE.InstancedBufferAttribute(seats, 4);
  // ---- what every vertex shader here needs: who it is, how lively it is, where it stands
  const WHO = /* glsl */ `
    attribute vec4 at;
    ${lean ? '' : 'uniform float uT, uEx, uScorer;\nfloat h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }'}
    varying vec3 vW;
    // 0 sat down … 1 and over, leaping: with the play, and by whose goal it was
    float cheerOf(float z){
      float side = z > 0.0 ? -1.0 : 1.0;
      return uEx * (uScorer == 0.0 ? 0.55 : side * uScorer > 0.0 ? 1.35 : 0.06);
    }`;
  const head = glsl.vert;

  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('at', at);
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    name: 'world-eggs',
    side: THREE.DoubleSide,
    defines,
    uniforms: U,
    vertexShader: /* glsl */ `
      ${lean ? head : ''}
      ${WHO}
      varying vec2 vE; varying vec3 vR, vUp, vO; varying vec3 vA, vB; varying vec3 vS;
      ${COLOURS}
      void main(){
        float id = float(gl_InstanceID);
        float r = h1(id * 1.7 + 2.0), r2 = h1(id * 2.9 + 11.0), r3 = h1(id * 4.3 + 5.0), r4 = h1(id * 6.1 + 23.0);
        vec3 w = (modelMatrix * vec4(at.xyz, 1.0)).xyz;
        float cheer = cheerOf(w.z);
        float sz = SIZE * (0.94 + 0.12 * r3);
        // out over the pitch; turned a little to whoever's looking, so that none is ever seen edge on
        vec3 f = vec3(-sin(at.w), 0.0, -cos(at.w));
        vec3 to = normalize(vec3(cameraPosition.x - w.x, 1e-4, cameraPosition.z - w.z));
        float fr = dot(f, to) < 0.0 ? -1.0 : 1.0;
        vec3 o = normalize(f * fr + to * 0.7);
        vec3 x = vec3(o.z, 0.0, -o.x);
        // its own slow beat, and hopping when there's something to hop about
        float beat = abs(sin(uT * (4.2 + 3.2 * r) + r2 * 40.0));
        float y = 0.07 * sin(uT * (1.7 + 1.5 * r) + r2 * 40.0) + cheer * beat * (0.34 + 0.3 * r4);
        float a = (r4 - 0.5) * 0.3 + sin(uT * (1.0 + 0.9 * r2) + r * 50.0) * (0.09 + 0.12 * min(cheer, 1.0));
        float sq = 1.0 + 0.1 * min(cheer, 1.0) * (beat - 0.5);
        vec2 q = position.xy * vec2(${wide.toFixed(2)}, ${tall.toFixed(2)});
        vE = q;
        q *= vec2(0.43 / sq, 0.58 * sq) * sz;
        float c = cos(a), s = sin(a);
        // (rocked about its foot)
        q.y += 0.5 * sz;
        q = vec2(c * q.x + s * q.y, c * q.y - s * q.x);
        vec3 up = normalize(vec3(0.0, 1.0, 0.0) - f * 0.1);
        w += x * q.x + up * (q.y + 0.07 * sz + y * sz) + vec3(0.0, LIFT, 0.0);
        vW = w;
        vR = x * c - up * s; vUp = up * c + x * s; vO = o;
        bool blue = at.y < 0.0;
        vA = eggColour(r, r2, blue);
        vB = r3 < HALVES ? eggColour(1.0, fract(r2 * 7.3), blue) : vec3(-1.0);
        vS = vec3(r3, r4, r);
        ${lean ? `vL = lightAt(w, normalize(o * 0.45 + vec3(0.0, 0.8, 0.0)), 0.95) + 0.1; vF = hazeAt(w, 1.0); vKind = dot(x, uSunDir) * 0.22;` : ''}
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${glsl.common}
      varying vec2 vE; varying vec3 vR, vUp, vO; varying vec3 vA, vB; varying vec3 vS;
      float oval(vec2 p, vec2 r){ return length(p / r); }
      void main(){
        // the egg: fuller at the foot than the crown
        vec2 e = vec2(vE.x / (1.0 - 0.075 * vE.y), vE.y);
        float d = dot(e, e);
        vec3 n3 = vec3(e, sqrt(max(1.0 - d, 0.0)));
        vec3 alb = vB.x >= 0.0 && e.x > 0.22 * (1.0 - e.y * e.y) * (vS.y - 0.5) ? vB : vA;
        // (its edge: as soft as a pixel where the screen can show that)
        float edge = sqrt(d), cov = smoothstep(0.0, 1.0, (1.0 - edge) / max(fwidth(edge), 1e-4) + 0.5);
        bool in_ = cov > ${lean ? '0.3' : '0.5'}, worn = false;
        #if KIND == 2
        {
          // dressed for the beach: a wide straw hat with a ribbon, a cap worn to one side, sunglasses
          float k = vS.x, s = vS.y < 0.5 ? -1.0 : 1.0;
          bool hat = k < 0.26, cap = k >= 0.26 && k < 0.44;
          bool specs = hat ? vS.y > 0.45 : k > 0.72 || (cap && vS.y > 0.6);
          if (specs && in_) {
            vec2 g = vec2(abs(e.x), e.y - 0.16);
            if (oval(g - vec2(0.36, -0.03 * g.x), vec2(0.27, 0.2)) < 1.0 || (g.x < 0.2 && abs(g.y - 0.06) < 0.035)) {
              alb = vS.z < 0.25 ? vec3(0.2, 0.008, 0.012) : vec3(0.012);
              alb += smoothstep(0.1, 0.0, abs(g.x - 0.3 - g.y * 0.7)) * 0.05;
            }
          }
          if (hat) {
            vec2 b = vec2(vE.x, vE.y - 0.5 + vE.x * vE.x * 0.07);
            float brim = oval(b, vec2(1.6, 0.24)), crown = oval(vec2(vE.x, vE.y - 0.5), vec2(0.72, 0.84));
            if (crown < 1.0 && vE.y > 0.5) {
              in_ = worn = true;
              alb = vE.y < 0.7 ? (vS.z < 0.5 ? vec3(0.3, 0.02, 0.025) : vec3(0.02, 0.11, 0.05)) : vec3(0.6, 0.33, 0.1);
              n3 = vec3(vE.x / 0.72, (vE.y - 0.5) / 0.84 * 0.8 + 0.1, 0.6);
            } else if (brim < 1.0) {
              in_ = worn = true;
              alb = vec3(0.62, 0.35, 0.11) * (0.72 + 0.4 * smoothstep(-0.2, 0.15, b.y)) * (0.94 + 0.12 * step(0.5, fract(brim * 7.0)));
              n3 = vec3(vE.x * 0.25, 0.8, 0.4);
            }
          } else if (cap) {
            vec3 cloth = vS.z < 0.5 ? vec3(0.55, 0.06, 0.03) : vec3(0.05, 0.2, 0.42), peak = vS.z < 0.5 ? vec3(0.03, 0.26, 0.09) : vec3(0.7, 0.66, 0.58);
            vec2 b = vec2(vE.x * s - 0.72, vE.y - 0.4 + vE.x * s * 0.1);
            float dome = oval(vec2(vE.x, vE.y - 0.36), vec2(0.98, 0.72));
            if (oval(vE - vec2(0.0, 1.09), vec2(0.13, 0.07)) < 1.0) { in_ = worn = true; alb = peak; }
            if (dome < 1.0 && vE.y > 0.36) {
              in_ = worn = true;
              alb = cloth * (1.0 - 0.3 * smoothstep(0.045, 0.02, abs(abs(vE.x) - 0.4 * sqrt(max(1.0 - dome * dome, 0.0)))));
              n3 = vec3(vE.x / 0.98, (vE.y - 0.36) / 0.72, 0.55);
            }
            if (oval(b, vec2(0.74, 0.12)) < 1.0) { in_ = worn = true; alb = peak; n3 = vec3(0.2 * s, 0.85, 0.4); }
          }
        }
        #endif
        if (!in_) discard;
        // (darker low down, where it sits among the rest)
        float ao = mix(0.42, 1.0, smoothstep(-1.0, 0.25, vE.y));
        ${lean
          ? 'vec3 c = alb * vL * (0.66 + 0.36 * n3.y + 0.14 * n3.z + n3.x * vKind) * ao;\n        OUT(air(c, 1.0))'
          : 'vec3 n = normalize(vR * n3.x + vUp * n3.y + vO * n3.z);\n        vec3 c = lit(alb, n, 0.025, ao) + alb * 0.1 * ao;\n        OUT(air(c, 1.0))'}
        ${glsl.tail}
        ${lean ? 'gl_FragColor.a = worn ? 1.0 : cov;' : ''}
      }`,
  });
  mat.alphaToCoverage = lean;
  mat.vertexShader = mat.vertexShader.replace(/\bSIZE\b/g, st.size.toFixed(3)).replace(/\bLIFT\b/g, st.lift.toFixed(3));
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 1;
  m.name = 'fans';
  group.add(m);

  // ---- the flags: a pole held up out of the crowd, rocked from side to side, the cloth streaming from it
  const every = Math.round((lean ? 150 : 60) / (st.gap * st.size));
  const held: number[] = [];
  for (let i = Math.floor(every / 2); i < n; i += every) held.push(...seats.subarray(i * 4, i * 4 + 4));
  const W = lean ? 5 : 10, pos: number[] = [], idx: number[] = [];
  // (x: along the cloth 0…1, or −1 on the pole; y: up it)
  for (const x of [-0.5, 0.5]) pos.push(x, 0, 1, x, 1, 1);
  idx.push(0, 2, 1, 1, 2, 3);
  for (let i = 0; i <= W; i++) pos.push(i / W, 0, 0, i / W, 1, 0);
  for (let i = 0; i < W; i++) {
    const a = 4 + i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const fg = new THREE.InstancedBufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fg.setIndex(idx);
  fg.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(held), 4));
  fg.instanceCount = held.length / 4;
  const fm = new THREE.ShaderMaterial({
    name: 'world-flags',
    side: THREE.DoubleSide,
    defines,
    uniforms: U,
    vertexShader: /* glsl */ `
      ${lean ? head : ''}
      ${WHO}
      varying vec3 vC; varying vec3 vNf; varying vec3 vP;
      void main(){
        float id = float(gl_InstanceID), r = h1(id * 3.7 + 1.0), r2 = h1(id * 5.9 + 7.0);
        vec3 w = (modelMatrix * vec4(at.xyz, 1.0)).xyz;
        float cheer = min(cheerOf(w.z), 1.2), ph = uT * (1.5 + 0.7 * r + 1.6 * cheer) + r2 * 30.0;
        vec3 f = vec3(-sin(at.w), 0.0, -cos(at.w)), x = vec3(f.z, 0.0, -f.x);
        float a = sin(ph) * (0.28 + 0.4 * cheer) + (r - 0.5) * 0.3;
        vec3 up = normalize(vec3(0.0, cos(a), 0.0) + x * sin(a) + f * 0.16), side = normalize(cross(up, f));
        // (the cloth drags behind the way the pole's going)
        float dir = -cos(ph), H = (2.5 + 0.5 * r2) * (0.75 + 0.25 * SIZE);
        vec3 p;
        vNf = f;
        if (position.z > 0.5) p = up * position.y * H + normalize(cross(up, normalize(cameraPosition - w))) * position.x * 0.05;
        else {
          float u = position.x, h = 1.0 * (1.0 - 0.3 * u), wave = sin(u * 6.5 - uT * 7.0 + r * 20.0);
          float out_ = mix(0.55, 1.0, min(abs(dir) * 1.4, 1.0)) * sign(dir + 1e-4);
          p = up * (H - h * (1.0 - position.y) - 0.28 * u * u * (1.15 - abs(dir)) - 0.02) - side * out_ * u * 1.55 + f * (wave * 0.17 * u);
          vNf = normalize(f + side * cos(u * 6.5 - uT * 7.0 + r * 20.0) * 0.75 * u);
        }
        w += p + vec3(0.0, LIFT + 0.5 * SIZE, 0.0);
        vW = w;
        bool blue = at.y < 0.0;
        vC = blue ? vec3(0.016, 0.16, 0.8) : vec3(0.88, 0.17, 0.014);
        vP = vec3(position.xy, position.z + (r2 > 0.6 ? 0.25 : 0.0));
        ${lean ? 'vL = lightAt(w, normalize(vNf * 0.5 + vec3(0.0, 0.7, 0.0)), 1.0) * (0.85 + 0.25 * vNf.x) + 0.08; vF = hazeAt(w, 1.0); vKind = 0.0;' : ''}
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`.replace(/\bSIZE\b/g, st.size.toFixed(3)).replace(/\bLIFT\b/g, st.lift.toFixed(3)),
    fragmentShader: /* glsl */ `
      ${glsl.common}
      varying vec3 vC; varying vec3 vNf; varying vec3 vP;
      void main(){
        vec3 alb = vec3(0.45, 0.46, 0.48);
        if (vP.z < 0.5) {
          // (our own colours: the team's with a pale bar, or pale with the team's)
          bool pale = vP.z > 0.1;
          float bar = step(abs(vP.y - 0.5), 0.15);
          alb = mix(pale ? vec3(0.78) : vC, pale ? vC : vec3(0.8), bar);
        }
        ${lean ? 'vec3 c = alb * vL;' : 'vec3 n = normalize(vNf) * (gl_FrontFacing ? 1.0 : -1.0);\n        vec3 c = lit(alb, n, 0.05, 1.0) + alb * (0.12 + 0.25 * uSunCol * max(-dot(n, uSunDir), 0.0));'}
        OUT(air(c, 1.0))
        ${glsl.tail}
      }`,
  });
  const fl = new THREE.Mesh(fg, fm);
  fl.frustumCulled = false;
  fl.name = 'fanflags';
  if (held.length) group.add(fl);
}
