import * as THREE from 'three';

/**
 * The menus' showroom (not in Chromebook mode): the car on its turntable in a dark photo studio
 * instead of out on the pitch. A glossy black floor that mirrors the car (a flipped copy of it drawn
 * under a translucent floor), a curved cyclorama wall falling away into the dark, tall softboxes
 * behind and long light strips overhead, a beam of light down onto the car with dust turning in it,
 * and a studio light probe so the paint carries real softbox reflections. Sim frame (cm, z up),
 * centred on the turntable.
 */
export interface Showroom {
  group: THREE.Group;
  /** what goes under the floor: the mirrored car and turntable are put in here */
  mirror: THREE.Group;
  /** the studio's light probe, for the car's reflections */
  env: THREE.Texture;
  update(t: number): void;
}

export function buildShowroom(renderer: THREE.WebGLRenderer): Showroom {
  const g = new THREE.Group();
  g.name = 'showroom';
  // the studio's light probe: a lit room of softboxes, prefiltered for every roughness
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(studioProbe(), 0.02).texture;
  pm.dispose();

  // the mirrored car lives under the floor
  const mirror = new THREE.Group();
  mirror.scale.set(1, 1, -1);
  g.add(mirror);

  // the floor: polished black resin, the mirror image showing through it, darker toward the walls
  const floorM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; varying vec2 vP; varying vec3 vW;
      void main(){
        float r = length(vP);
        vec3 V = normalize(cameraPosition - vW);
        // (the floor's normal is the group's up: +y in the view's world)
        float ndv = clamp(abs(V.y), 0.0, 1.0);
        float fres = 0.06 + 0.94 * pow(1.0 - ndv, 5.0);
        vec3 base = mix(vec3(0.016, 0.018, 0.024), vec3(0.004, 0.005, 0.007), smoothstep(300.0, 2200.0, r));
        // a pool of light under the beam
        base += vec3(0.05, 0.055, 0.065) * exp(-r * r / (420.0 * 420.0));
        // faint rings machined into the floor round the turntable
        float ring = exp(-pow((r - 260.0) / 2.5, 2.0)) * 0.35 + exp(-pow((r - 420.0) / 2.0, 2.0)) * 0.18;
        base += vec3(0.83, 1.0, 0.23) * ring * 0.25;
        // how much of the mirror image shows through: more at grazing angles, as a polished floor does
        float a = mix(0.965, 0.9, fres);
        gl_FragColor = vec4(base, a);
      }`,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3200, 96), floorM);
  floor.renderOrder = 1;
  floor.receiveShadow = true;
  g.add(floor);
  // a shadow catcher on top of it: the car's contact shadow on the floor
  const shadowM = new THREE.ShadowMaterial({ opacity: 0.55 });
  const sh = new THREE.Mesh(new THREE.CircleGeometry(1200, 64), shadowM);
  sh.position.z = 0.4;
  sh.receiveShadow = true;
  sh.renderOrder = 2;
  g.add(sh);

  // the cyclorama: a curved wall that meets the floor without a corner, falling to black above
  const cycM = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; varying vec3 vP;
      void main(){
        float h = vP.z;
        float a = atan(vP.y, vP.x);
        vec3 c = mix(vec3(0.03, 0.034, 0.045), vec3(0.004, 0.005, 0.008), smoothstep(0.0, 1400.0, h));
        // a soft horizon of light where the wall turns up from the floor
        c += vec3(0.05, 0.06, 0.08) * exp(-pow((h - 60.0) / 160.0, 2.0));
        // the volt accent line round the room, at eye height
        c += vec3(0.83, 1.0, 0.23) * 0.5 * exp(-pow((h - 240.0) / 2.2, 2.0)) * (0.6 + 0.4 * sin(a * 3.0 + uT * 0.4));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const cyc = new THREE.Mesh(new THREE.CylinderGeometry(3000, 3000, 2400, 96, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1200), cycM);
  g.add(cyc);
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(3000, 64), new THREE.MeshBasicMaterial({ color: 0x010102, side: THREE.DoubleSide }));
  ceil.position.z = 2400;
  g.add(ceil);

  // softboxes: tall panels round the back of the room, long strips overhead (HDR white: they bloom,
  // and the paint and the floor catch them)
  // (a diffuser's glow: bright and even in the middle, a soft edge)
  const box = (w: number, h: number, c: THREE.Color) =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uC: { value: c }, uAsp: { value: new THREE.Vector2(w, h) } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uC; uniform vec2 uAsp; varying vec2 vU;
          void main(){ vec2 e = min(vU, 1.0 - vU) * uAsp; float k = smoothstep(0.0, min(24.0, uAsp.x * 0.35), min(e.x, e.y)); gl_FragColor = vec4(uC * k, k); }`,
      }),
    );
  const warm = new THREE.Color(3.4, 3.2, 3.0);
  const cool = new THREE.Color(2.4, 2.8, 3.4);
  for (let k = 0; k < 6; k++) {
    const a = Math.PI * 0.35 + (k / 5) * Math.PI * 1.3;
    const p = box(46, 1300, (k % 2 ? cool : warm).clone().multiplyScalar(2));
    // (stood up on end, turned to face the turntable)
    p.geometry.rotateX(Math.PI / 2);
    p.rotation.z = a - Math.PI / 2;
    p.position.set(Math.cos(a) * 2900, Math.sin(a) * 2900, 760);
    g.add(p);
  }
  for (let k = -1; k <= 1; k++) {
    const s = box(2600, 70, new THREE.Color(2.6, 2.6, 2.7));
    s.position.set(0, k * 520, 1500);
    g.add(s);
  }
  // a ring of light over the turntable
  const halo = new THREE.Mesh(new THREE.TorusGeometry(380, 6, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.3, 2.5) }));
  halo.position.z = 1250;
  g.add(halo);

  // the beam down onto the car: a soft cone of light, brightest at the top, fading at its edges
  const beamM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){
        float h = clamp(vP.z / 1250.0, 0.0, 1.0);
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float k = edge * (0.25 + 0.75 * h) * smoothstep(0.0, 0.25, h) * 0.085;
        gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * k, k);
      }`,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(300, 520, 1250, 48, 1, true).rotateX(Math.PI / 2).translate(0, 0, 625), beamM);
  beam.renderOrder = 4;
  g.add(beam);

  // dust turning slowly in the beam
  const N = 260;
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = Math.sqrt(Math.random()) * 480;
    const a = Math.random() * Math.PI * 2;
    pos.set([Math.cos(a) * r, Math.sin(a) * r, 40 + Math.random() * 1100], i * 3);
    seed[i] = Math.random();
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const dustM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 } },
    vertexShader: `attribute float seed; uniform float uT; varying float vA;
      void main(){
        vec3 p = position;
        float a = uT * (0.05 + seed * 0.05) + seed * 6.2832;
        p.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xy;
        p.z = mod(p.z + uT * (6.0 + seed * 10.0), 1150.0) + 40.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.5 + seed * 2.5) * 300.0 / max(1.0, -mv.z);
        vA = (0.35 + 0.65 * sin(uT * (0.6 + seed) + seed * 40.0) * 0.5 + 0.5) * (1.0 - length(p.xy) / 520.0);
      }`,
    fragmentShader: 'varying float vA; void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float k = exp(-d * 4.0) * vA * 0.5; gl_FragColor = vec4(vec3(1.0, 0.98, 0.94) * k, k); }',
  });
  const dust = new THREE.Points(dg, dustM);
  dust.frustumCulled = false;
  dust.renderOrder = 5;
  g.add(dust);

  return {
    group: g,
    mirror,
    env,
    update(t) {
      floorM.uniforms.uT.value = t;
      cycM.uniforms.uT.value = t;
      beamM.uniforms.uT.value = t;
      dustM.uniforms.uT.value = t;
    },
  };
}

/**
 * The light probe the paint reflects: a black studio (three.js frame, y up) lit only by softboxes:
 * a big one overhead, long strips down both sides, one behind for a rim and a small one in front.
 * Paint in it is dark and deep with crisp white highlights running along the body, the way a car
 * is photographed.
 */
function studioProbe(): THREE.Scene {
  const sc = new THREE.Scene();
  const dark = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.018, 0.02, 0.026), side: THREE.BackSide });
  sc.add(new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), dark));
  const panel = (w: number, h: number, k: number, pos: [number, number, number], rot: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 0.98, k * 0.95), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.rotation.set(...rot);
    sc.add(m);
  };
  // overhead: the big softbox
  panel(7, 3, 9, [0, 5.9, 0], [Math.PI / 2, 0, 0]);
  // two long strips down the sides
  panel(0.6, 9, 7, [-11.9, 2.5, 0], [0, Math.PI / 2, Math.PI / 2]);
  panel(0.6, 9, 7, [11.9, 2.5, 0], [0, -Math.PI / 2, Math.PI / 2]);
  // a rim light behind, a small key in front
  panel(10, 2.2, 5, [0, 2.5, -11.9], [0, 0, 0]);
  panel(4, 2, 2.6, [0, 1.6, 11.9], [0, Math.PI, 0]);
  // the floor: a faint grey, so the lower body isn't black
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.052, 0.058) }));
  fl.rotation.x = -Math.PI / 2;
  fl.position.y = -5.9;
  sc.add(fl);
  return sc;
}
