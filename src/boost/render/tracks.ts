import * as THREE from 'three';
import { ARENA } from '../sim/arena.ts';

/**
 * What the tyres leave on the pitch, in every mode: a strip laid on the ground exactly where each one
 * went, drawn only there (no map of the whole pitch to redraw each frame). On grass a slide digs
 * between the blades: soil shows first where the turf is lowest and the tallest blades still stand in
 * it, torn turf is thrown up along both sides, and it closes over again as it heals. Rolling lays the
 * blades over, pale looking along them and dark against them. On the city's deck it's rubber, matt
 * over the wet; in snow, packed ruts down to the frozen turf.
 *
 * Every strip is one instance in one draw. The piece each wheel is still laying lives in the first
 * LIVE slots and is sent again each frame; finished pieces go round a ring behind them and are sent
 * once, their age worked out on the GPU.
 */

/** 8 cars × 4 wheels, and the ball */
const LIVE = 33;
/** floats a piece: ax ay bx by | nax nay nbx nby | along half-width slide0 slide1 | born kind */
const F = 14;

interface Wheel {
  /** laying a piece now */
  on: boolean;
  ax: number;
  ay: number;
  nx: number;
  ny: number;
  bx: number;
  by: number;
  along: number;
  skid0: number;
  skid: number;
  hw: number;
}

export interface TrackLook {
  /** 0 grass, 1 the city's deck */
  deck: number;
  /** the pitch is under snow */
  snow: number;
}

export class Tracks {
  readonly mesh: THREE.Mesh;
  private readonly cap: number;
  private readonly data: Float32Array;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly wheels: Wheel[] = Array.from({ length: LIVE }, () => ({ on: false, ax: 0, ay: 0, nx: 0, ny: 0, bx: 0, by: 0, along: 0, skid0: 0, skid: 0, hw: 0 }));
  private head = 0;
  private used = 0;
  private last = -1e9;
  private from = -1;
  private wrapped = false;
  private liveWas = false;
  readonly u: Record<string, THREE.IUniform>;

  constructor(lean: boolean, shared: Record<string, THREE.IUniform>, defines: Record<string, string>) {
    this.cap = lean ? 1500 : 3200;
    this.data = new Float32Array((LIVE + this.cap) * F);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, F, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('iP', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('iN', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute('iS', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    g.setAttribute('iT', new THREE.InterleavedBufferAttribute(this.buf, 2, 12));
    g.instanceCount = 0;
    this.u = { ...shared, uTime: { value: 0 }, uDeck: { value: 0 }, uSnowK: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      defines,
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // (the ground darkened, and soil or a sheen laid over it: both at once, premultiplied)
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 iP, iN, iS; attribute vec2 iT;
        uniform float uTime, uSnowK;
        varying vec2 vP; varying vec4 vS; varying vec3 vD;
        void main(){
          float t = position.x, s = position.y;
          // (how far healed: a slide lasts, a rolled track stands back up soon)
          float k = mix(iS.z, iS.w, t);
          float life = mix(mix(7.0, 24.0, smoothstep(0.0, 0.25, max(iS.z, iS.w))), 75.0, uSnowK);
          float age = (uTime - iT.x) / life;
          vec2 a = mix(iP.xy, iP.zw, t);
          vec2 n = mix(iN.xy, iN.zw, t);
          float hw = iS.y * 1.75;
          vP = a + n * s * hw;
          vec2 d = iP.zw - iP.xy;
          vS = vec4(s * 1.75, iS.x + length(d) * t, k, 1.0 - age);
          vD = vec3(d / max(length(d), 1e-3), iT.y);
          vec4 mv = modelViewMatrix * vec4(vP, 0.5, 1.0);
          gl_Position = age < 1.0 && iS.y > 0.0 ? projectionMatrix * mv : vec4(0.0, 0.0, -2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTurf, uNoise, uSnowMap;
        uniform vec3 uFlat;
        uniform float uDeck, uSnowK, uDay;
        varying vec2 vP; varying vec4 vS; varying vec3 vD;
        // one layer over the ones before (c: premultiplied)
        void over(inout vec3 c, inout float a, vec3 c1, float a1){ c = c1 * a1 + c * (1.0 - a1); a = a1 + a * (1.0 - a1); }
        void main(){
          float s = abs(vS.x), life = clamp(vS.w, 0.0, 1.0), k = vS.z;
          float heal = smoothstep(0.0, 0.55, life);
          // streaks along the way it went, and patches (one look-up, four numbers)
          vec4 n = texture2D(uNoise, vec2(vS.y / 620.0, vS.x * 0.045 + vD.z));
          vec3 cam = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y) * 100.0;
          vec3 v = normalize(vec3(vP, 0.0) - cam);
          float rag = s + (n.r - 0.5) * 0.55;
          float core = 1.0 - smoothstep(0.72, 1.12, rag);
          vec3 c = vec3(0.0);
          float a = 0.0;
          if (uDeck > 0.5) {
            // rubber: matt black over the wet, ribbed by the tread, worn through in streaks
            float ink = core * k * heal * mix(0.82 + 0.18 * sin(vS.x * 11.0), 1.0, smoothstep(0.5, 0.9, k)) * smoothstep(0.05, 0.45, n.g + k * 0.4);
            #ifdef BB_GRADE
            // (Chromebook mode's deck is nearer a mirror: a smear that breaks it up shows as dull grey, not black)
            // (on a pale floor, black)
            vec3 rub = uDeck < 1.5 ? vec3(0.062, 0.062, 0.08) * (0.55 + 0.85 * n.g) : vec3(0.02, 0.02, 0.023) * (0.55 + 0.9 * n.g);
            #else
            vec3 rub = vec3(0.017, 0.017, 0.021) * (0.55 + 0.9 * n.g);
            #endif
            over(c, a, rub, min(ink * 0.92 + core * (1.0 - k) * 0.24 * heal, 0.93));
            // (the water squeezed out along both sides catches the light)
            over(c, a, vec3(0.06, 0.07, 0.1), exp(-pow((s - 1.15) / 0.22, 2.0)) * (0.3 + 0.7 * k) * heal * (0.2 + 0.8 * n.b) * 0.34);
          } else {
            vec3 tf = texture2D(uTurf, vP / 320.0).rgb;
            float hi = min(tf.g * 1.6, 1.0);
            float tread = 0.86 + 0.14 * sin(vS.x * 10.0);
            // how deep the tyre bit, and what still stands in it: the tallest blades last
            float bite = core * k * heal * (0.62 + 0.75 * n.g) * tread;
            float soil = smoothstep(hi - 0.16, hi + 0.2, bite * 1.12);
            // laid blades: pale along the way they lie, dark against it
            float al = dot(normalize(v.xy + 1e-4), vD.xy);
            float laid = core * life * mix(0.6, 1.0, step(0.05, k)) * tread;
            over(c, a, al > 0.0 ? vec3(0.16, 0.25, 0.075) * (0.3 + 2.2 * tf.g) : vec3(0.012, 0.03, 0.006), laid * abs(al) * 0.36);
            // torn, bruised turf round a slide: yellowed, darker, its lowest parts in shade
            over(c, a, vec3(0.115, 0.115, 0.03) * (0.25 + 2.0 * tf.g), (1.0 - smoothstep(0.85, 1.5, rag)) * smoothstep(0.02, 0.45, k) * heal * 0.55);
            // the soil, dark and damp in the groove, dry crumbs in it
            over(c, a, mix(vec3(0.062, 0.045, 0.03), vec3(0.165, 0.128, 0.086), n.b * 0.6 + tf.g * 0.7) * (0.65 + 0.6 * n.a), soil * 0.95);
            // clods of turf thrown up along the sides
            over(c, a, vec3(0.15, 0.12, 0.05) * (0.25 + 2.2 * tf.g), exp(-pow((s - 1.28) / 0.2, 2.0)) * smoothstep(0.3, 0.9, k) * heal * smoothstep(0.52, 0.68, n.b) * step(0.42, hi) * 0.8);
            if (uSnowK > 0.5) {
              // through the snow: packed grey and hard, down to the frozen turf in a slide, a bank pushed up each side
              float cover = smoothstep(0.12, 0.5, texture2D(uSnowMap, vP * vec2(${(0.5 / ARENA.X).toExponential(6)}, ${(0.5 / (ARENA.Y + ARENA.GOAL_D)).toExponential(6)}) + 0.5).r);
              vec3 pack = mix(vec3(0.31, 0.36, 0.43) * (0.8 + 0.35 * n.g) * tread, vec3(0.075, 0.09, 0.045), smoothstep(0.35, 0.8, k * (0.55 + 0.9 * n.r)) * 0.85);
              vec3 sc = vec3(0.0);
              float sa = 0.0;
              over(sc, sa, pack, core * heal * (0.5 + 0.45 * smoothstep(0.0, 0.3, k)));
              over(sc, sa, vec3(0.7, 0.75, 0.82), exp(-pow((s - 1.3) / 0.22, 2.0)) * heal * (0.2 + 0.5 * k));
              c = mix(c, sc, cover);
              a = mix(a, sa, cover);
            }
            c *= uFlat;
          }
          if (a < 0.004) discard;
          // (toned as a solid colour, then thinned)
          gl_FragColor = vec4(c / a, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a);
        }`,
    });
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  private write(at: number, w: Wheel, nbx: number, nby: number, t: number, i: number): void {
    const d = this.data;
    const o = at * F;
    d[o] = w.ax;
    d[o + 1] = w.ay;
    d[o + 2] = w.bx;
    d[o + 3] = w.by;
    d[o + 4] = w.nx;
    d[o + 5] = w.ny;
    d[o + 6] = nbx;
    d[o + 7] = nby;
    d[o + 8] = w.along;
    d[o + 9] = w.hw;
    d[o + 10] = w.skid0;
    d[o + 11] = w.skid;
    d[o + 12] = t;
    d[o + 13] = (i * 0.137) % 1;
  }

  /** a finished piece into the ring */
  private keep(w: Wheel, nbx: number, nby: number, t: number, i: number): void {
    this.write(LIVE + this.head, w, nbx, nby, t, i);
    if (this.from < 0) this.from = this.head;
    this.head++;
    this.used = Math.max(this.used, this.head);
    if (this.head >= this.cap) {
      this.head = 0;
      this.wrapped = true;
    }
    this.last = t;
  }

  /** wheel i (0…31, the ball 32) is on the ground at (x, y): how hard it's sliding, how wide it is */
  lay(i: number, x: number, y: number, hw: number, skid: number, t: number): void {
    const w = this.wheels[i];
    if (Math.abs(x) > ARENA.X || Math.abs(y) > ARENA.Y) return this.lift(i, t);
    if (!w.on || (w.bx - x) ** 2 + (w.by - y) ** 2 > 400 * 400) {
      w.on = true;
      w.ax = w.bx = x;
      w.ay = w.by = y;
      w.nx = w.ny = 0;
      w.along = 0;
      w.hw = hw;
      // (a mark starts from nothing, not with a square end)
      w.skid0 = w.skid = 0;
      return;
    }
    w.bx = x;
    w.by = y;
    w.skid = skid;
    const dx = x - w.ax;
    const dy = y - w.ay;
    const l = Math.hypot(dx, dy);
    if (l < 1) return;
    const nx = -dy / l;
    const ny = dx / l;
    if (!w.nx && !w.ny) {
      w.nx = nx;
      w.ny = ny;
    }
    // (long pieces on the straight, short ones round a bend and where the slide comes and goes)
    const turn = 1 - (nx * w.nx + ny * w.ny);
    if (l > 260 || (l > 22 && (turn > 0.004 || Math.abs(skid - w.skid0) > 0.09))) {
      this.keep(w, nx, ny, t, i);
      w.along += l;
      w.ax = x;
      w.ay = y;
      w.nx = nx;
      w.ny = ny;
      w.skid0 = skid;
    }
  }

  /** wheel i is off the ground */
  lift(i: number, t: number): void {
    const w = this.wheels[i];
    if (!w.on) return;
    const dx = w.bx - w.ax;
    const dy = w.by - w.ay;
    const l = Math.hypot(dx, dy);
    if (l > 2) {
      w.skid = 0;
      this.keep(w, -dy / l, dx / l, t, i);
    }
    w.on = false;
  }

  clear(): void {
    this.data.fill(0);
    for (const w of this.wheels) w.on = false;
    this.head = this.used = 0;
    this.from = -1;
    this.last = -1e9;
    this.wrapped = false;
    this.buf.clearUpdateRanges();
    this.buf.needsUpdate = true;
    this.mesh.visible = false;
  }

  /** once a frame, after the wheels: send what changed */
  update(t: number, look: TrackLook): void {
    this.u.uTime.value = t;
    this.u.uDeck.value = look.deck;
    this.u.uSnowK.value = look.snow;
    let live = false;
    for (let i = 0; i < LIVE; i++) {
      const w = this.wheels[i];
      const l = w.on ? Math.hypot(w.bx - w.ax, w.by - w.ay) : 0;
      if (l > 1) {
        this.write(i, w, -(w.by - w.ay) / l, (w.bx - w.ax) / l, t, i);
        live = true;
      } else this.data[i * F + 9] = 0;
    }
    const show = live || t - this.last < (look.snow ? 75 : 24);
    this.mesh.visible = show;
    this.geo.instanceCount = LIVE + this.used;
    this.buf.clearUpdateRanges();
    if (live || this.liveWas) this.buf.addUpdateRange(0, LIVE * F);
    if (this.from >= 0) {
      if (this.wrapped) {
        this.buf.addUpdateRange((LIVE + this.from) * F, (this.cap - this.from) * F);
        if (this.head) this.buf.addUpdateRange(LIVE * F, this.head * F);
      } else this.buf.addUpdateRange((LIVE + this.from) * F, (this.head - this.from) * F);
    }
    if (this.buf.updateRanges.length) this.buf.needsUpdate = true;
    this.liveWas = live;
    this.from = -1;
    this.wrapped = false;
  }
}
