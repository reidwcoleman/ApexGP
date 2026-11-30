// Trench Run space combat: the Sabre's flight model, Talons, Ash Squadron wingmen, the dreadnought Vehement and its shield.
// Concord frigate Sentinel, knock out the battlecruiser's four shield projectors and dive into its hangar.
import * as THREE from 'three';
import { A, navBlink } from './assets.js';
import { FX } from './fx.js';
import { terrainMaterial } from './terrain.js';

export const FLEET = { id: 'fleet', mode: 'space', chapter: 'Mission I — Fleet Engagement', exposure: 1.0, playerModel: 'wren', camOff: [3.4, -15, 0.6] };

const V = () => new THREE.Vector3();
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const SCALE = 10; // Requiem model units -> metres

function bl(x, y, z) { return new THREE.Vector3(x, z, -y); } // Blender coords -> three

// ---------------------------------------------------------------- sky + planet shaders
const NOISE = `
float h31(vec3 p){ p = fract(p*0.1031); p += dot(p, p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }
float fbm3(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<6;i++){ s+=a*vn3(p); p*=2.03; a*=0.5; } return s; }`;

function starfield() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uSun: { value: new THREE.Vector3() } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; ${NOISE}
      void main(){
        vec3 d = normalize(vD);
        vec3 c = vec3(0.0);
        // stars: three layers of hashed cells
        for (int l = 0; l < 3; l++) {
          float sc = 180.0 + float(l) * 260.0;
          vec3 g = d * sc; vec3 i = floor(g); vec3 f = fract(g) - 0.5;
          float h = h31(i + float(l) * 17.0);
          float r = length(f);
          float b = smoothstep(0.08 - float(l) * 0.02, 0.0, r) * step(0.93, h);
          vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.7, 0.85, 1.0), h31(i + 3.0));
          c += tint * b * (2.5 - float(l) * 0.6) * pow(h, 6.0) * 4.0;
        }
        // galactic band + nebulae
        float band = exp(-pow(dot(d, normalize(vec3(0.3, 1.0, 0.2))) * 3.2, 2.0));
        float n = fbm3(d * 3.0), n2 = fbm3(d * 7.0 + 4.0);
        c += vec3(0.25, 0.22, 0.3) * band * n * 0.35;
        c += vec3(0.45, 0.12, 0.25) * pow(n2, 3.0) * 0.5 * band;
        c += vec3(0.08, 0.25, 0.35) * pow(fbm3(d * 2.0 + 9.0), 4.0) * 0.8;
        // sun glow
        float s = max(dot(d, normalize(uSun)), 0.0);
        c += vec3(1.0, 0.85, 0.6) * (pow(s, 2000.0) * 40.0 + pow(s, 60.0) * 0.6 + pow(s, 8.0) * 0.08);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m);
  s.scale.setScalar(50000);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}

function planet(sunDir) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sunDir.clone() } },
    vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vW;
      void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vW; uniform vec3 uSun; ${NOISE}
      void main(){
        vec3 p = normalize(vP);
        float lat = p.y;
        float n = fbm3(p * 3.0), n2 = fbm3(p * 14.0 + 3.0), n3 = fbm3(p * 48.0 + 7.0);
        float band = sin(lat * 26.0 + n * 9.0) * 0.5 + 0.5;
        vec3 sand = mix(vec3(0.46, 0.2, 0.08), vec3(0.26, 0.1, 0.05), band);
        sand = mix(sand, vec3(0.62, 0.34, 0.16), smoothstep(0.45, 0.7, n) * 0.8);
        sand = mix(sand, vec3(0.12, 0.06, 0.04), smoothstep(0.56, 0.7, n2) * 0.85);
        sand *= 0.7 + n3 * 0.6;
        sand = mix(sand, vec3(0.85, 0.78, 0.7), smoothstep(0.82, 0.95, abs(lat)));
        float clouds = smoothstep(0.55, 0.8, fbm3(p * 6.0 + vec3(0.0, 0.0, 2.0)));
        vec3 N = normalize(vN);
        vec3 L = normalize(uSun);
        float diff = max(dot(N, L), 0.0);
        vec3 col = mix(sand, vec3(0.8, 0.72, 0.65), clouds * 0.25) * (diff * 0.6 + 0.012);
        vec3 V = normalize(cameraPosition - vW);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 10.0);
        col += vec3(1.0, 0.6, 0.35) * rim * (0.1 + diff) * 0.6;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const p = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), m);
  p.scale.setScalar(9000);
  return p;
}

// space reflections: near-black sky, a hot sun and the warm bulk of the planet below
function spaceEnv(renderer, sunDir, planetDir) {
  const sc = new THREE.Scene();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSun: { value: sunDir.clone().normalize() }, uPl: { value: planetDir.clone().normalize() } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uPl;
      void main(){ vec3 d = normalize(vD);
        vec3 c = vec3(0.010, 0.012, 0.02) + vec3(0.02, 0.025, 0.04) * max(d.y, 0.0);
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.9, 0.75) * (pow(s, 600.0) * 80.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.04);
        float p = dot(d, uPl);
        float disk = smoothstep(0.74, 0.78, p);
        float lit = clamp(dot(normalize(d - uPl * 0.6), uSun) * 0.5 + 0.5, 0.0, 1.0);
        c = mix(c, vec3(0.34, 0.16, 0.07) * (0.08 + 0.5 * lit * lit), disk);
        c += vec3(1.0, 0.55, 0.3) * exp(-pow((p - 0.765) * 40.0, 2.0)) * 0.25 * lit;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), m));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(sc, 0);
  pm.dispose(); m.dispose();
  return rt;
}

// engine plumes: additive cones, brightest at the nozzle
const PLUMES = {};
function makePlumeMat(key, hot, core) {
  if (PLUMES[key]) return PLUMES[key];
  return (PLUMES[key] = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uI: { value: 1 }, uHot: { value: new THREE.Color(...hot) }, uCore: { value: new THREE.Color(...core) } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV; uniform float uI; uniform vec3 uHot, uCore;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float k = 1.0 - vY; float a = pow(k, 1.6) * (0.3 + 0.7 * f) * uI;
        vec3 c = mix(uHot, uCore, pow(k, 4.0)); gl_FragColor = vec4(c * a * 2.2, a); }`,
  }));
}
// nozzle boxes (in the model's own space) from its glow meshes
function nozzleBoxes(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const out = [];
  root.traverse((o) => { if (o.isMesh && /Glow/.test(o.name) && !/Dome|Core|Hangar|Projector/.test(o.name)) out.push(new THREE.Box3().setFromObject(o).applyMatrix4(inv)); });
  return out;
}
function addPlumes(obj, boxes, mat, len) {
  const out = [];
  for (const bx of boxes) {
    const c = bx.getCenter(V());
    const r = Math.max(0.1, Math.min(bx.max.x - bx.min.x, bx.max.y - bx.min.y) * 0.46);
    const pl = new THREE.Mesh(new THREE.ConeGeometry(r, 1, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), mat);
    pl.position.set(c.x, c.y, bx.min.z); pl.scale.z = r * len; pl.renderOrder = 5; pl.frustumCulled = false;
    pl.userData.r = r;
    obj.add(pl); out.push(pl);
  }
  return out;
}

// ---------------------------------------------------------------- the level
export class SpaceLevel {
  constructor(g) {
    this.g = g;
    this.t = 0;
    this.bolts = [];
    this.missiles = [];
    this.lancers = [];
    this.wrens = [];
    this.targets = [];
    this.asteroids = [];
    this.shieldUp = true;
    this.sentinelOn = false;
    this.ui = document.createElement('div');
    this.ui.id = 'space-ui';
    document.getElementById('hud').appendChild(this.ui);
  }
  build() {
    const g = this.g;
    const scene = (g.scene = this.scene0 = new THREE.Scene());
    g.camera.far = 80000; g.camera.near = 0.5; g.camera.updateProjectionMatrix();
    const sunDir = new THREE.Vector3(0.6, 0.35, -0.7).normalize();
    this.sky = starfield(); this.sky.material.uniforms.uSun.value.copy(sunDir); scene.add(this.sky);
    this.planet = planet(sunDir); this.planet.position.set(-6000, -10500, 7000); this.planet.rotation.set(1.3, 0, 0.4); scene.add(this.planet);
    const sun = (this.sun = new THREE.DirectionalLight(0xfff0dd, 3.0));
    sun.position.copy(sunDir).multiplyScalar(1000); scene.add(sun, sun.target);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(2048);
    const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 3000; sun.shadow.bias = -0.0005;
    scene.add(new THREE.HemisphereLight(0x8090b0, 0x302018, 0.3));
    this.envRT = spaceEnv(g.renderer, sunDir, this.planet.position.clone().normalize());
    scene.environment = this.envRT.texture; scene.environmentIntensity = 1.0;
    this.pm = {
      red: makePlumeMat('red', [1.0, 0.18, 0.06], [1.0, 0.7, 0.5]),
      blue: makePlumeMat('blue', [0.2, 0.45, 1.0], [0.8, 0.92, 1.0]),
      amber: makePlumeMat('amber', [1.0, 0.4, 0.12], [1.0, 0.85, 0.6]),
    };
    g.fx = new FX(scene); g.fx.setFog({ color: new THREE.Color(0), density: 0 });
    // player ship
    const def = g.def;
    const ship = (this.ship = A.models[def.playerModel ?? 'ship'].scene.clone(true));
    ship.traverse((o) => { if (o.name === 'ShipGear' || o.name.startsWith('ShipGear')) o.visible = false; if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    this.shipPivot = new THREE.Group(); this.shipPivot.add(ship);
    ship.position.set(0, def.playerModel === 'wren' ? 0 : -3, 0); // centre of mass
    this.camOff = def.camOff ?? [7.5, -30];
    scene.add(this.shipPivot);
    this.glows = [];
    ship.traverse((o) => { if (o.isMesh && /Glow/.test(o.name)) { o.material = o.material.clone(); o.material.toneMapped = false; this.glows.push(o.material); } });
    this.engineLight = new THREE.PointLight(0xffa060, 0, 40, 2); scene.add(this.engineLight);
    // engine plumes: additive cones behind the nozzles, stretched with throttle
    const plumeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uI: { value: 1 } },
      vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV; uniform float uI;
        void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float k = 1.0 - vY; float a = pow(k, 1.4) * (0.35 + 0.65 * f) * uI;
          vec3 c = mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.88, 0.65), pow(k, 4.0)); gl_FragColor = vec4(c * a * 2.2, a); }`,
    });
    this.plumeMat = plumeMat;
    this.plumes = [];
    this.shipPivot.updateMatrixWorld(true);
    const nozzles = [];
    ship.traverse((o) => { if (o.isMesh && /Eng.Glow/.test(o.name)) nozzles.push(new THREE.Box3().setFromObject(o)); });
    if (!nozzles.length) nozzles.push(new THREE.Box3(new THREE.Vector3(-5, -4, -11), new THREE.Vector3(-3.6, -3.6, -10)), new THREE.Box3(new THREE.Vector3(3.6, -4, -11), new THREE.Vector3(5, -3.6, -10)));
    this.nozzles = [];
    for (const bx of nozzles) {
      const c = bx.getCenter(new THREE.Vector3());
      const r = Math.max(0.4, Math.min(bx.max.x - bx.min.x, bx.max.y - bx.min.y) * 0.42);
      const geo = new THREE.ConeGeometry(r, 1, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
      const pl = new THREE.Mesh(geo, plumeMat);
      pl.position.set(c.x, c.y, bx.min.z + 0.2);
      pl.renderOrder = 5;
      this.shipPivot.add(pl); this.plumes.push(pl); this.nozzles.push(pl.position.clone());
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r * 1.15, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.8, 0.7), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      disc.position.set(c.x, c.y, bx.min.z - 0.05); this.shipPivot.add(disc);
    }
    this.pos = new THREE.Vector3(0, 0, 0);
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3(0, 0, 60);
    this.speed = 60; this.throttle = 0.55;
    this.aim = new THREE.Vector2();
    this.rates = new THREE.Vector3();
    this.hull = 100; this.shield = 100; this.boost = 100; this.heat = 0; this.over = false;
    this.cd = { rockets: 0, pulse: 0, flares: 0 }; this.CD = { rockets: 7, pulse: 1, flares: 7 };
    this.enemyMissiles = []; this.flares = [];
    this.lastHit = -10; this.fireT = 0; this.side = 1;
    this.camPos = new THREE.Vector3(0, 6, -22); this.camQ = new THREE.Quaternion();
    this.checkpoint = { p: this.pos.clone(), q: this.quat.clone() };
    // proxy the HUD reads as "the player"
    const self = this;
    g.player = {
      get hp() { return self.hull; }, get armor() { return self.shield; }, get fuel() { return self.boost; }, get heat() { return self.heat; },
      get over() { return self.over; }, get cd() { return self.cd; }, get CD() { return self.CD; }, get vel() { return self.vel; },
      get zoom() { return self.zoom ?? 0; }, get aimTarget() { return self.aimTarget; }, get dead() { return self.dead; },
      pos: this.pos, camYaw: 0, target: { alive: true },
    };
    g.pip = null;
    if (def.env === 'station') this.dummies();
    else {
    // asteroid belt
    this.rockMat = terrainMaterial(A.tex, { sand: 0x5e5048, rockA: 0x5a4c44, rockB: 0x5e5048, rockC: 0x544840, strata: 0 });
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 5; k++) {
      const src = A.props['Rock' + k].children[0];
      const n = 160;
      const im = new THREE.InstancedMesh(src.geometry, this.rockMat, n);
      im.castShadow = im.receiveShadow = true;
      for (let i = 0; i < n; i++) {
        const big = rnd() < 0.08;
        const s = big ? 40 + rnd() * 90 : 3 + rnd() ** 2 * 30;
        const p = new THREE.Vector3((rnd() - 0.5) * 1600, (rnd() - 0.5) * 500 + Math.sin(i) * 40, 500 + rnd() * 1500);
        if (Math.abs(p.x) < 50 && Math.abs(p.y) < 50 && p.z < 700) p.x += 160;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6));
        _m.compose(p, q, new THREE.Vector3(s, s * (0.6 + rnd() * 0.5), s * (0.7 + rnd() * 0.5)));
        im.setMatrixAt(i, _m);
        this.asteroids.push({ p, r: s * 0.85, im, i, q, s: new THREE.Vector3(s, s, s), spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.15) });
      }
      scene.add(im);
    }
    // the Requiem
    const req = (this.requiem = A.models.requiem.scene.clone(true));
    req.scale.setScalar(SCALE);
    req.position.set(150, -60, 3300);
    req.rotation.y = Math.PI * 0.92;
    req.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    scene.add(req);
    req.updateMatrixWorld(true);
    // shield bubble
    const sh = (this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uA: { value: 1 }, uHit: { value: new THREE.Vector3(0, 0, 1) }, uHitT: { value: 9 } },
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV; uniform float uT, uA, uHitT; uniform vec3 uHit;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
          vec2 hx = vec2(atan(vP.z, vP.x) * 18.0, vP.y * 30.0); float hex = smoothstep(0.42, 0.5, abs(fract(hx.x + floor(hx.y) * 0.5) - 0.5) + abs(fract(hx.y) - 0.5) * 0.6);
          float ring = exp(-pow((distance(normalize(vP), normalize(uHit)) - uHitT * 0.8) * 8.0, 2.0)) * exp(-uHitT * 2.0);
          float a = (f * 0.3 + hex * f * f * 0.12 + ring * 1.2) * uA;
          gl_FragColor = vec4(vec3(0.35, 0.75, 1.0) * a * 1.6, a); }`,
    })));
    sh.position.copy(req.localToWorld(bl(0, -2, 1.5)));
    sh.scale.set(130, 110, 340);
    sh.quaternion.copy(req.quaternion);
    scene.add(sh);
    // projectors (objectives) and live turrets
    this.projectors = [];
    for (let i = 0; i < 4; i++) {
      const node = req.getObjectByName(`Projector${i}`);
      const p = node.getWorldPosition(V());
      const light = new THREE.PointLight(0x66e0ff, 30, 120, 2); light.position.copy(p).add(new THREE.Vector3(0, 8, 0)); scene.add(light);
      const pr = { kind: 'projector', node, p, r: 11, hp: 380, maxHp: 380, alive: true, light, name: `Shield projector ${i + 1}` };
      this.projectors.push(pr); this.targets.push(pr);
    }
    this.turrets = [];
    for (let k = 0; k < 8; k += 1) {
      for (const sx of [1, -1]) {
        if ((k + (sx > 0 ? 0 : 1)) % 2) continue;
        const p = req.localToWorld(bl(sx * 2.2, -16 + k * 4.2, 2.8));
        const tu = { kind: 'turret', p, r: 6, hp: 120, maxHp: 120, alive: true, fireT: 2 + Math.random() * 3, name: 'Turret' };
        this.turrets.push(tu); this.targets.push(tu);
      }
    }
    this.hangar = req.localToWorld(bl(0, 2, -4.5));
    this.reqPlumes = addPlumes(req, nozzleBoxes(A.models.requiem.scene), this.pm.amber, 5);
    // hull collision boxes in Requiem local space (blender units)
    this.hullBoxes = [
      new THREE.Box3(new THREE.Vector3(-7.4, -2.6, -26.5), new THREE.Vector3(7.4, 2.8, 20.5)),   // keel + flanks (three local: x, y=z_b, z=-y_b)
      new THREE.Box3(new THREE.Vector3(-9.8, -1.6, 19.0), new THREE.Vector3(9.8, 2.8, 31.3)),   // prow
      new THREE.Box3(new THREE.Vector3(-1.8, 2.5, -12.5), new THREE.Vector3(1.8, 5.4, 17.0)),   // dorsal superstructure
      new THREE.Box3(new THREE.Vector3(-4.3, 2.4, -18.6), new THREE.Vector3(4.3, 9.4, -10.0)),  // tower + bridge
      new THREE.Box3(new THREE.Vector3(-0.4, -4.8, 6.5), new THREE.Vector3(0.4, -2.2, 17.5)),   // ventral fin
      new THREE.Box3(new THREE.Vector3(-4.7, -3.6, -28.8), new THREE.Vector3(4.7, 3.6, -26.0)),  // engines
    ];
    this.reqInv = new THREE.Matrix4().copy(req.matrixWorld).invert();
    // Sentinel (arrives later)
    const sen = (this.sentinel = A.models.sentinel.scene.clone(true));
    sen.scale.setScalar(SCALE * 0.9);
    sen.visible = false;
    sen.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.senPlumes = addPlumes(sen, nozzleBoxes(A.models.sentinel.scene), this.pm.blue, 6);
    scene.add(sen);
    }
    this.lancerNoz = nozzleBoxes(A.models.lancer.scene);
    this.wrenNoz = nozzleBoxes(A.models.wren.scene);
    // space dust: streaks that wrap around the camera and stretch with speed
    const DN = 600;
    this.dustP = Array.from({ length: DN }, () => new THREE.Vector3((Math.random() - 0.5) * 240, (Math.random() - 0.5) * 240, (Math.random() - 0.5) * 240));
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DN * 6), 3));
    this.dust = new THREE.LineSegments(dg, new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.6, 0.7), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dust.frustumCulled = false;
    scene.add(this.dust);
    // overlay pool
    this.marks = [];
    this.lockT = 0;
  }
  dispose() { this.ui.remove(); this.envRT?.dispose(); }

  // ------------------------------------------------------------ spawning
  spawnLancers(n, center, spread = 300) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const o = A.models.lancer.scene.clone(true);
      o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      addPlumes(o, this.lancerNoz, this.pm.red, 9);
      this.g.scene.add(o);
      const p = center.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 0.5, (Math.random() - 0.5) * spread));
      const L = { kind: 'lancer', obj: o, p, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.pos.clone().sub(p).normalize()),
        speed: 100 + Math.random() * 30, hp: 60, maxHp: 60, alive: true, r: 6, mode: 'attack', modeT: 0, fireT: 1 + Math.random() * 2, burst: 0,
        evadeDir: new THREE.Vector3(), name: 'Talon' };
      o.position.copy(p); o.quaternion.copy(L.q);
      this.lancers.push(L); this.targets.push(L); out.push(L);
    }
    return out;
  }
  // stand-ins so the fleet code runs untouched when the level has no dreadnought
  dummies() {
    const far = new THREE.Vector3(0, 0, 1e7);
    this.requiem = new THREE.Group(); this.requiem.position.copy(far); this.g.scene.add(this.requiem); this.requiem.updateMatrixWorld(true);
    this.reqInv = new THREE.Matrix4().copy(this.requiem.matrixWorld).invert();
    this.hullBoxes = []; this.projectors = []; this.turrets = []; this.hangar = far.clone();
    this.shieldUp = false;
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4), new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 }, uHit: { value: new THREE.Vector3() }, uHitT: { value: 9 } } }));
    this.shieldMesh.position.copy(far); this.shieldMesh.visible = false; this.g.scene.add(this.shieldMesh);
    this.sentinel = new THREE.Group(); this.sentinel.position.copy(far); this.sentinel.visible = false; this.g.scene.add(this.sentinel);
    this.senPlumes = [];
    this.g.def.buildEnv?.(this);
  }
  spawnWrens(n, at) {
    const SL = [[-26, 7, -12], [26, 7, -12], [-48, -5, -28], [48, -5, -28]];
    for (let i = 0; i < n; i++) {
      const o = A.models.wren.scene.clone(true);
      o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      addPlumes(o, this.wrenNoz, this.pm.blue, 9);
      this.g.scene.add(o);
      const s = at ?? this.sentinel;
      const p = s.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 80, -30 - Math.random() * 30, (Math.random() - 0.5) * 120));
      const W = { kind: 'wren', obj: o, p, q: s.quaternion.clone(), speed: 120 + Math.random() * 20, vel: V(), hp: 90, alive: true, fireT: 1 + Math.random() * 2,
        burst: 0, prey: null, slot: SL[this.wrens.filter((w) => w.alive).length % SL.length] };
      o.position.copy(p); o.quaternion.copy(W.q);
      this.wrens.push(W);
    }
  }
  updateWren(W, dt) {
    const g = this.g;
    if (!W.alive) {
      if (W.dieT === undefined) return;
      W.dieT += dt;
      W.p.addScaledVector(W.vel, dt * 0.6); W.q.multiply(_q.setFromAxisAngle(W.spinAx, dt * 5));
      W.obj.position.copy(W.p); W.obj.quaternion.copy(W.q);
      if (Math.random() < 0.6) g.fx.spawn(false, W.p, V(), 1.5, 2.5, [0.1, 0.1, 0.1], { size1: 7, a: 0.7 });
      if (W.dieT > 1.4) { g.fx.explosion(W.p, 2.2); g.scene.remove(W.obj); W.dieT = undefined; setTimeout(() => { if (this.g.scene === this.scene0 && this.sentinelOn) this.spawnWrens(1); }, 14000); }
      return;
    }
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(W.q);
    if (!W.noPrey && (!W.prey || !W.prey.alive || Math.random() < dt * 0.15)) {
      let best = null, bs = 2600;
      for (const L of this.lancers) {
        if (!L.alive) continue;
        const sc = L.p.distanceTo(W.p) + L.p.distanceTo(this.pos) * 0.6;
        if (sc < bs) { bs = sc; best = L; }
      }
      W.prey = best;
    }
    let goal, spd = W.speed;
    if (W.prey) {
      const d = W.prey.p.distanceTo(W.p);
      goal = W.prey.p.clone().addScaledVector(W.prey.vel ?? V(), d / 500);
      if (d < 70) goal.addScaledVector(fwd, 200);
    } else {
      goal = this.pos.clone().add(new THREE.Vector3(...W.slot).applyQuaternion(this.quat)).addScaledVector(this.vel, 0.6);
      const d = goal.distanceTo(W.p);
      spd = THREE.MathUtils.clamp(this.speed + (d - 10) * 0.8, 40, 220);
    }
    for (const a of this.asteroids) { const ad = a.p.distanceTo(W.p); if (ad < a.r + 60) goal.add(W.p.clone().sub(a.p).normalize().multiplyScalar(400)); }
    if (this.requiem.position.distanceTo(W.p) < 420) goal.add(W.p.clone().sub(this.requiem.position).normalize().multiplyScalar(600));
    const want = goal.sub(W.p).normalize();
    const ang = Math.acos(THREE.MathUtils.clamp(fwd.dot(want), -1, 1));
    if (ang > 1e-4) W.q.premultiply(_q.setFromAxisAngle(fwd.clone().cross(want).normalize(), Math.min(ang, dt * 1.8))).normalize();
    W.cur = (W.cur ?? spd) + (spd - (W.cur ?? spd)) * Math.min(1, dt * 1.5);
    W.vel.set(0, 0, 1).applyQuaternion(W.q).multiplyScalar(W.cur);
    W.p.addScaledVector(W.vel, dt);
    W.obj.position.copy(W.p); W.obj.quaternion.copy(W.q);
    W.fireT -= dt;
    if (W.prey) {
      const to = W.prey.p.clone().sub(W.p); const d = to.length();
      if (d < 750 && fwd.dot(to.normalize()) > 0.982 && W.fireT <= 0) {
        if (W.burst <= 0) W.burst = 5;
        W.burst--;
        W.fireT = W.burst > 0 ? 0.12 : 1.0 + Math.random();
        for (const sx of [-4.58, 4.58]) {
          const from = new THREE.Vector3(sx, 0.07, 3.8).applyQuaternion(W.q).add(W.p);
          const dir = W.prey.p.clone().addScaledVector(W.prey.vel ?? V(), d / 520).sub(from).normalize();
          dir.x += (Math.random() - 0.5) * 0.025; dir.y += (Math.random() - 0.5) * 0.025;
          this.fire(from, dir.normalize(), 'ally', 520, 14, 'ally');
        }
        const dc = W.p.distanceTo(g.camera.position);
        if (dc < 300) g.audio.blaster('player', dc * 0.1, 0);
      }
    }
  }
  arriveSentinel() {
    const s = this.sentinel;
    s.visible = true;
    this.sentinelOn = true;
    this.sentT = 0;
    s.position.set(-700, 120, -300);
    s.lookAt(new THREE.Vector3(-400, 80, 2600));
    this.g.fx.flash(s.position, 0x99ccff, 400, 1.0, 1500);
    setTimeout(() => { if (this.g.scene === this.scene0) this.spawnWrens(4); }, 2500);
  }

  // ------------------------------------------------------------ weapons
  fire(from, dir, team, speed, dmg, color) {
    const m = new THREE.Mesh(this.g.fx.boltGeo, this.g.fx.boltMat[color]);
    m.scale.set(team === 'enemy' ? 3 : 2.5, team === 'enemy' ? 3 : 2.5, team === 'enemy' ? 10 : 14);
    m.position.copy(from); m.lookAt(from.clone().add(dir));
    this.g.scene.add(m);
    this.bolts.push({ p: from.clone(), v: dir.clone().multiplyScalar(speed).add(team === 'player' ? this.vel : V()), team, dmg, life: 3, m });
  }
  hitTarget(t, dmg, at, byPlayer = true, missile = false) {
    if (!t.alive) return;
    if (t.missileOnly && !missile) { this.g.fx.sparks(at, 6, [0.6, 0.8, 1], 20); return; }
    t.hp -= dmg;
    if (byPlayer) this.g.hud.hit(t.hp <= 0);
    this.g.fx.sparks(at, 8, [1, 0.7, 0.3], 30);
    if (t.hp <= 0) {
      t.alive = false;
      const s = t.kind === 'projector' ? 5 : t.kind === 'turret' ? 2.5 : 3.2;
      this.g.fx.explosion(t.p.clone(), s);
      this.g.audio.explosion(t.p.distanceTo(this.g.camera.position) * 0.15, 1.2);
      if (t.kind === 'lancer') { t.dieT = 0; t.spinAx = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); }
      t.onDeath?.(t);
      if (t.kind === 'projector') { t.light.intensity = 0; t.node.visible = false; this.g.onProjector?.(this.projectors.filter((x) => !x.alive).length); }
      if (t.kind === 'lancer') this.debris(t);
      if (byPlayer) this.g.onKill?.(t, {});
    }
  }

  // a fighter coming apart: hull chunks tumbling out of the fireball, each trailing smoke
  debris(t) {
    let mat = null;
    t.obj.traverse((m) => { if (!mat && m.isMesh && m.material?.map) mat = m.material; });
    this.chunks ??= [];
    for (let i = 0; i < 9; i++) {
      const s = 0.4 + Math.random() * 1.1;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s * (0.6 + Math.random()), s * 0.25, s * (0.5 + Math.random())), mat ?? new THREE.MeshStandardMaterial({ color: 0x222226, metalness: 0.7, roughness: 0.5 }));
      m.position.copy(t.p); this.g.scene.add(m);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(20 + Math.random() * 40).add(t.vel ?? V());
      this.chunks.push({ m, v, spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(10), life: 2.5 + Math.random() * 2, burn: Math.random() < 0.6 });
    }
    this.g.fx.flash(t.p, 0xffa040, 600, 0.3, 80);
  }
  updateChunks(dt) {
    if (!this.chunks) return;
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.life -= dt;
      c.m.position.addScaledVector(c.v, dt); c.v.multiplyScalar(1 - dt * 0.3);
      c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt; c.m.rotation.z += c.spin.z * dt;
      if (c.burn && Math.random() < 0.7) {
        this.g.fx.spawn(true, c.m.position, V(), 0.25, 0.9, [4, 1.5, 0.4], { size1: 0.2 });
        this.g.fx.spawn(false, c.m.position, V(), 1.6, 1.0, [0.1, 0.1, 0.1], { size1: 3.5, a: 0.6 });
      }
      if (c.life <= 0) { this.g.scene.remove(c.m); c.m.geometry.dispose(); this.chunks.splice(i, 1); }
    }
  }

  // ------------------------------------------------------------ update
  update(dt, input) {
    const g = this.g;
    this.t += dt;
    const ctrl = !this.dead && !g.lockControls;
    // ---- flight model: mouse offsets steer, A/D roll, W/S throttle, Shift boost
    if (ctrl && input.locked) {
      this.aim.x = THREE.MathUtils.clamp(this.aim.x + input.mdx * 0.0028 * (g.settings.sens ?? 1), -1, 1);
      this.aim.y = THREE.MathUtils.clamp(this.aim.y + input.mdy * 0.0028 * (g.settings.sens ?? 1), -1, 1);
    }
    if (this.aim.length() > 1) this.aim.normalize();
    this.aim.multiplyScalar(Math.max(0, 1 - dt * 0.6));
    const dz = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.04) / 0.96;
    let roll = ctrl ? (input.key('KeyA') ? 1 : 0) - (input.key('KeyD') ? 1 : 0) : 0;
    // double-tap A or D: barrel roll, a hard sideways jink that nothing can hit
    this.rollCd = Math.max(0, (this.rollCd ?? 0) - dt);
    for (const [k, sd] of [['KeyA', 1], ['KeyD', -1]]) {
      if (ctrl && input.pressed(k)) {
        if (this.t - (this.tap?.[k] ?? -9) < 0.3 && this.rollCd <= 0) { this.rollT = 0.62; this.rollSide = sd; this.rollCd = 1.4; g.audio.whoosh?.(0.5, 400, 2200, 0.3); }
        (this.tap ??= {})[k] = this.t;
      }
    }
    if (this.rollT > 0) { this.rollT = Math.max(0, this.rollT - dt); roll = 0; }
    if (ctrl && input.key('KeyW')) this.throttle = Math.min(1, this.throttle + dt * 0.6);
    if (ctrl && input.key('KeyS')) this.throttle = Math.max(0.15, this.throttle - dt * 0.6);
    const boosting = ctrl && input.key('ShiftLeft') && this.boost > 0;
    this.boost = boosting ? Math.max(0, this.boost - dt * 28) : Math.min(100, this.boost + dt * 14);
    const want = THREE.MathUtils.lerp(35, 135, this.throttle) * (boosting ? 1.7 : 1);
    this.speed += (want - this.speed) * Math.min(1, dt * 1.6);
    const tr = new THREE.Vector3(-dz(this.aim.y) * 1.25, -dz(this.aim.x) * 1.35, roll * 1.9);
    this.rates.lerp(tr, Math.min(1, dt * 5));
    if (this.rollT > 0) this.rates.z = this.rollSide * Math.PI * 2 / 0.62 * Math.sin(Math.PI * this.rollT / 0.62) * 1.57;
    _q.setFromEuler(new THREE.Euler(this.rates.x * dt, this.rates.y * dt, this.rates.z * dt, 'XYZ'));
    this.quat.multiply(_q).normalize();
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.quat);
    this.vel.lerp(fwd.clone().multiplyScalar(this.speed), Math.min(1, dt * 2.5));
    if (this.rollT > 0) {
      const sideV = new THREE.Vector3(-1, 0, 0).applyQuaternion(this.camQ).multiplyScalar(this.rollSide * 55 * Math.sin(Math.PI * this.rollT / 0.62));
      this.pos.addScaledVector(sideV, dt);
    }
    this.pos.addScaledVector(this.vel, dt);
    // collisions: asteroids + cruiser hull + shield bubble
    for (const a of this.asteroids) {
      const d = this.pos.distanceTo(a.p);
      if (d < a.r + 4) {
        const n = this.pos.clone().sub(a.p).normalize();
        this.pos.copy(a.p).addScaledVector(n, a.r + 4.1);
        this.vel.reflect(n).multiplyScalar(0.4);
        this.damage(12 + this.speed * 0.15, this.pos);
        g.fx.sparks(this.pos.clone(), 30, [1, 0.6, 0.3], 20);
      }
    }
    const lp = this.pos.clone().applyMatrix4(this.reqInv);
    for (const b of this.hullBoxes) {
      if (b.containsPoint(lp)) {
        const c = b.getCenter(V());
        const n = lp.clone().sub(c).normalize().transformDirection(this.requiem.matrixWorld).normalize();
        this.pos.addScaledVector(n, 12);
        this.vel.reflect(n).multiplyScalar(0.3);
        this.damage(25, this.pos);
      }
    }
    if (this.shieldUp) {
      const sl = this.pos.clone().sub(this.shieldMesh.position).applyQuaternion(this.shieldMesh.quaternion.clone().invert()).divide(this.shieldMesh.scale);
      const r = sl.length();
      if (r < 1.0) {
        const n = sl.clone().normalize().multiply(this.shieldMesh.scale).applyQuaternion(this.shieldMesh.quaternion).normalize();
        this.pos.addScaledVector(n, 14);
        this.vel.reflect(n).multiplyScalar(0.5);
        this.damage(8, this.pos);
        this.shieldMesh.material.uniforms.uHit.value.copy(sl.normalize()); this.shieldMesh.material.uniforms.uHitT.value = 0;
        g.audio.clank(0.6);
      }
    }
    this.shipPivot.position.copy(this.pos);
    this.shipPivot.quaternion.copy(this.quat);
    // visual bank + engine glow
    this.ship.rotation.z = -this.rates.y * 0.35;
    const eg = 2 + this.throttle * 6 + (boosting ? 8 : 0);
    for (const m of this.glows) m.emissiveIntensity = eg / 3;
    this.engineLight.position.copy(this.pos).addScaledVector(fwd, -24);
    this.engineLight.intensity = eg * 3.5;
    const plen = 3 + this.throttle * 5 + (boosting ? 7 : 0) + Math.random() * 0.6;
    for (const pl of this.plumes) pl.scale.set(1, 1, plen);
    this.plumeMat.uniforms.uI.value = 0.6 + this.throttle * 0.5 + (boosting ? 0.5 : 0);
    g.audio.setJet(boosting);
    // ---- camera: lagging chase
    const zoomT = ctrl && input.mouse(2) ? 1 : 0;
    this.zoom = (this.zoom ?? 0) + (zoomT - (this.zoom ?? 0)) * Math.min(1, dt * 8);
    this.camQ.slerp(this.quat, Math.min(1, dt * 6));
    const off = new THREE.Vector3(0, this.camOff[0] - this.zoom * 2, this.camOff[1] + this.zoom * 8 * (-this.camOff[1] / 30)).applyQuaternion(this.camQ);
    const want2 = this.pos.clone().add(off);
    this.camPos.lerp(want2, Math.min(1, dt * 10));
    const cam = g.camera;
    cam.position.copy(this.camPos);
    if (g.fx.shake > 0) cam.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(g.fx.shake * 1.2));
    cam.up.copy(new THREE.Vector3(0, 1, 0).applyQuaternion(this.camQ));
    const look = this.pos.clone().addScaledVector(fwd, 60).addScaledVector(up, this.camOff[2] ?? 3);
    cam.lookAt(look);
    const fov = 68 + (boosting ? 10 : 0) - this.zoom * 18;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
    this.sky.position.copy(cam.position);
    {
      const arr = this.dust.geometry.attributes.position.array, c = cam.position, H = 120;
      const st = this.vel.clone().multiplyScalar(-0.03 - (boosting ? 0.03 : 0));
      for (let i = 0; i < this.dustP.length; i++) {
        const p = this.dustP[i];
        p.x = c.x + ((((p.x - c.x) + H) % (2 * H)) + 2 * H) % (2 * H) - H;
        p.y = c.y + ((((p.y - c.y) + H) % (2 * H)) + 2 * H) % (2 * H) - H;
        p.z = c.z + ((((p.z - c.z) + H) % (2 * H)) + 2 * H) % (2 * H) - H;
        arr.set([p.x, p.y, p.z, p.x + st.x, p.y + st.y, p.z + st.z], i * 6);
      }
      this.dust.geometry.attributes.position.needsUpdate = true;
    }
    // ---- aim assist target (nearest enemy close to the nose)
    let best = null, bd = 0.995;
    for (const t of this.targets) {
      if (!t.alive) continue;
      const d = t.p.clone().sub(this.pos); const L = d.length();
      if (L > 1600) continue;
      const c = d.normalize().dot(fwd);
      const tol = Math.cos(Math.min(0.2, 6 / Math.max(L, 1) + 0.04));
      if (c > tol && c > bd - 0.01) { bd = c; best = t; }
    }
    this.aimTarget = best;
    // ---- weapons
    this.cd.rockets = Math.max(0, this.cd.rockets - dt);
    this.fireT -= dt;
    if (this.t - (this.lastShot ?? -9) > 0.3) this.heat = Math.max(0, this.heat - (this.over ? 40 : 34) * dt);
    if (this.over && this.heat < 25) this.over = false;
    if (ctrl && input.mouse(0) && !this.over && this.fireT <= 0) {
      this.fireT = 0.11; this.lastShot = this.t; this.heat += 4.5; if (this.heat >= 100) { this.heat = 100; this.over = true; }
      this.side = -this.side;
      const from = new THREE.Vector3(this.side * 6.0, 0.0, 6.5).applyQuaternion(this.quat).add(this.pos);
      let dir = fwd.clone();
      if (best) {
        const tt = best.p.distanceTo(from) / 520;
        const lead = best.p.clone().add(best.vel ? best.vel.clone().multiplyScalar(tt) : V());
        dir = lead.sub(from).normalize();
      }
      dir.x += (Math.random() - 0.5) * 0.006; dir.y += (Math.random() - 0.5) * 0.006;
      this.fire(from, dir.normalize(), 'player', 520, 15, 'player');
      g.audio.blaster('player');
      g.fx.flash(from, 0x66ffe0, 30, 0.05, 20);
    }
    // flares: a fan of burning decoys that pull Lancer missiles away
    this.cd.flares = Math.max(0, this.cd.flares - dt);
    if (ctrl && input.pressed('KeyX') && this.cd.flares <= 0) {
      this.cd.flares = this.CD.flares;
      for (let k = 0; k < 10; k++) {
        const side = new THREE.Vector3((k % 2 ? 1 : -1) * (0.5 + Math.random()), -0.4 - Math.random() * 0.6, -1).applyQuaternion(this.quat).normalize();
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ color: new THREE.Color(6, 4.5, 2.4), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: this.flareTex ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, 'rgba(255,220,160,.8)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() }));
        m.scale.setScalar(5);
        const p = this.pos.clone().addScaledVector(side, 4);
        m.position.copy(p); g.scene.add(m);
        this.flares.push({ p, v: this.vel.clone().multiplyScalar(0.55).addScaledVector(side, 45 + k * 4), life: 3.2, m, delay: k * 0.06 });
      }
      for (const M of this.enemyMissiles) if (Math.random() < 0.95 && this.flares.length) M.tg = this.flares[Math.floor(Math.random() * this.flares.length)];
      g.audio.whoosh?.(0.6, 1800, 400, 0.4);
      g.hud.feed?.('FLARES', 'dodge');
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const F = this.flares[i];
      F.life -= dt; F.v.multiplyScalar(1 - dt * 0.4); F.p.addScaledVector(F.v, dt); F.m.position.copy(F.p);
      F.m.scale.setScalar(4 + Math.sin(F.life * 40) * 0.8);
      if (Math.random() < 0.5) g.fx.spawn(false, F.p, V(), 1.4, 2.2, [0.7, 0.68, 0.65], { size1: 5, a: 0.4, drag: 1 });
      if (F.life <= 0) { g.scene.remove(F.m); this.flares.splice(i, 1); }
    }
    this.updateEnemyMissiles(dt);
    if (ctrl && input.pressed('KeyQ') && this.cd.rockets <= 0) {
      this.cd.rockets = this.CD.rockets;
      const cands = this.targets.filter((t) => t.alive && !t.noLock && t.p.distanceTo(this.pos) < 1400 && t.p.clone().sub(this.pos).normalize().dot(fwd) > 0.7)
        .sort((a, b) => a.p.distanceTo(this.pos) - b.p.distanceTo(this.pos));
      for (let i = 0; i < 4; i++) {
        const tg = cands.length ? cands[i % cands.length] : null;
        setTimeout(() => {
          if (this.dead || !this.g.scene) return;
          const from = new THREE.Vector3((i % 2 ? 1 : -1) * 3, -2, 4).applyQuaternion(this.quat).add(this.pos);
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.2, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.8, roughness: 0.4 }));
          m.position.copy(from); this.g.scene.add(m);
          this.missiles.push({ p: from, v: this.vel.clone().add(fwd.clone().multiplyScalar(40)).add(new THREE.Vector3((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0).applyQuaternion(this.quat)), tg, life: 6, m, t: 0 });
          this.g.audio.rocket();
        }, i * 110);
      }
    }
    // ---- bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      const a = b.p.clone(); b.p.addScaledVector(b.v, dt); b.life -= dt; b.m.position.copy(b.p);
      let hit = false;
      if (b.team === 'player') {
        for (const t of this.targets) {
          if (!t.alive) continue;
          if (segSphere(a, b.p, t.p, t.r)) { this.hitTarget(t, b.dmg, b.p); hit = true; break; }
        }
        if (!hit && this.shieldUp) {
          // shield soaks shots aimed at the hull (not the projectors, which stand proud of it)
          const sl = b.p.clone().sub(this.shieldMesh.position).applyQuaternion(this.shieldMesh.quaternion.clone().invert()).divide(this.shieldMesh.scale);
          if (sl.length() < 1 && !this.projectors.some((p) => p.alive && p.p.distanceTo(b.p) < 40)) {
            hit = true; this.shieldMesh.material.uniforms.uHit.value.copy(sl.normalize()); this.shieldMesh.material.uniforms.uHitT.value = 0;
          }
        }
      } else if (b.team === 'ally') {
        if (b.dmg > 0) for (const L of this.lancers) if (L.alive && segSphere(a, b.p, L.p, L.r)) { this.hitTarget(L, b.dmg, b.p, false); hit = true; break; }
      } else {
        if (!this.dead && segSphere(a, b.p, this.pos, 5)) { this.damage(b.dmg, b.p); hit = true; }
        if (!hit) for (const w of this.wrens) {
          if (!w.alive || !segSphere(a, b.p, w.p, 5)) continue;
          hit = true; w.hp -= b.dmg; g.fx.sparks(b.p, 6, [1, 0.6, 0.3], 20);
          if (w.hp <= 0) { w.alive = false; w.dieT = 0; w.spinAx = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); g.fx.explosion(w.p.clone(), 2.6); }
          break;
        }
      }
      if (!hit) for (const as of this.asteroids) if (as.p.distanceToSquared(b.p) < as.r * as.r) { hit = true; g.fx.sparks(b.p, 4, [1, 0.6, 0.3], 10); break; }
      if (hit || b.life <= 0) { g.scene.remove(b.m); this.bolts.splice(i, 1); }
    }
    // ---- missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const M = this.missiles[i];
      M.t += dt; M.life -= dt;
      if (M.tg && M.tg.alive && M.t > 0.3) M.v.lerp(M.tg.p.clone().sub(M.p).normalize().multiplyScalar(260), Math.min(1, dt * 3.5));
      M.p.addScaledVector(M.v, dt); M.m.position.copy(M.p); M.m.lookAt(M.p.clone().add(M.v));
      g.fx.spawn(false, M.p, V(), 1.6, 1.2, [0.6, 0.58, 0.55], { size1: 4, a: 0.5, drag: 1 });
      g.fx.spawn(true, M.p, V(), 0.1, 1.5, [4, 2, 0.6]);
      const tgt = M.tg && M.tg.alive && M.p.distanceTo(M.tg.p) < M.tg.r + 3 ? M.tg : null;
      if (tgt || M.life <= 0) {
        if (tgt) this.hitTarget(tgt, 75, M.p, true, true);
        g.fx.explosion(M.p, 1.4);
        g.scene.remove(M.m); this.missiles.splice(i, 1);
      }
    }
    // ---- Lancers
    for (const L of this.lancers) this.updateLancer(L, dt);
    for (const W of this.wrens) this.updateWren(W, dt);
    this.updateChunks(dt);
    navBlink(this.t);
    // battle damage: smoke from a hurt engine, then fire
    if (!this.dead && this.hull < 60 && this.nozzles.length) {
      const nz = this.nozzles[Math.floor(this.t * 3) % this.nozzles.length].clone().applyQuaternion(this.quat).add(this.pos);
      if (Math.random() < (this.hull < 30 ? 0.9 : 0.45)) g.fx.spawn(false, nz, this.vel.clone().multiplyScalar(0.2), 1.4, 1.0, [0.12, 0.12, 0.12], { size1: 4, a: 0.55 });
      if (this.hull < 30 && Math.random() < 0.6) g.fx.spawn(true, nz, V(), 0.2, 0.8, [4, 1.4, 0.3], { size1: 0.3 });
      if (this.hull < 30 && Math.random() < dt * 2) g.fx.sparks(nz, 6, [1, 0.6, 0.2], 10);
    }
    const br = 0.85 + Math.sin(this.t * 7) * 0.05 + Math.random() * 0.06;
    this.pm.amber.uniforms.uI.value = br; this.pm.blue.uniforms.uI.value = br; this.pm.red.uniforms.uI.value = 0.9 + Math.random() * 0.15;
    // ---- turrets (flak at the player within range)
    for (const tu of this.turrets) {
      if (!tu.alive) continue;
      const d = tu.p.distanceTo(this.pos);
      tu.fireT -= dt;
      if (d < 1100 && tu.fireT <= 0 && !this.dead) {
        tu.fireT = 1.6 + Math.random() * 1.8;
        const lead = this.pos.clone().addScaledVector(this.vel, d / 300);
        const dir = lead.sub(tu.p).normalize();
        dir.x += (Math.random() - 0.5) * 0.03; dir.y += (Math.random() - 0.5) * 0.03;
        this.fire(tu.p.clone().addScaledVector(dir, 8), dir.normalize(), 'enemy', 300, 7, 'heavy');
      }
    }
    // ---- Sentinel support fire
    if (this.sentinelOn) {
      this.sentT += dt;
      const s = this.sentinel;
      s.position.addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(s.quaternion), dt * (this.sentT < 6 ? 90 : 12));
      if (Math.random() < dt * 2.5) {
        const live = this.lancers.filter((l) => l.alive);
        const tg = live[Math.floor(Math.random() * live.length)];
        const from = s.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 60, 10, (Math.random() - 0.5) * 100));
        const to = tg ? tg.p.clone() : this.requiem.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 200, 0, (Math.random() - 0.5) * 300));
        const dir = to.sub(from).normalize();
        const m = new THREE.Mesh(this.g.fx.boltGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.8, 6), toneMapped: false }));
        m.scale.set(5, 5, 12); m.position.copy(from); m.lookAt(from.clone().add(dir)); g.scene.add(m);
        this.bolts.push({ p: from, v: dir.multiplyScalar(600), team: 'ally', dmg: 0, life: 3, m });
        if (tg && Math.random() < 0.18) setTimeout(() => this.hitTarget(tg, 999, tg.p.clone()), 600);
      }
    }
    // ---- asteroids drift
    for (const a of this.asteroids) {
      if (a.p.distanceToSquared(this.pos) > 600 * 600) continue;
      a.q.multiply(_q.setFromEuler(new THREE.Euler(a.spin.x * dt, a.spin.y * dt, a.spin.z * dt)));
      a.im.setMatrixAt(a.i, _m.compose(a.p, a.q, _v.setScalar(a.r / 0.85)));
      a.im.instanceMatrix.needsUpdate = true;
    }
    // shield
    const su = this.shieldMesh.material.uniforms;
    su.uHitT.value += dt; su.uT.value = this.t;
    su.uA.value += ((this.shieldUp ? 1 : 0) - su.uA.value) * Math.min(1, dt * 1.5);
    this.shieldMesh.visible = su.uA.value > 0.01;
    // regen
    if (this.t - this.lastHit > 4 && !this.dead) this.shield = Math.min(100, this.shield + dt * 18);
    // sun shadow follows
    this.sun.target.position.copy(this.pos);
    this.sun.position.copy(this.pos).addScaledVector(this.sky.material.uniforms.uSun.value, 800);
    this.envUpdate?.(dt);
    this.updateMarks();
  }
  // Lancer missiles: slower to turn than the Kestrel, faster in a straight line. Flares or a barrel roll beat them.
  launchEnemyMissile(L) {
    const g = this.g;
    const from = new THREE.Vector3(0, -1.2, 4).applyQuaternion(L.q).add(L.p);
    const m = new THREE.Group();
    m.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.8, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a2a2c, metalness: 0.7, roughness: 0.45 })));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a1a10, roughness: 0.5 })); tip.position.z = 1.8; m.add(tip);
    m.position.copy(from); g.scene.add(m);
    this.enemyMissiles.push({ p: from, v: L.vel.clone().add(new THREE.Vector3(0, 0, 60).applyQuaternion(L.q)), tg: 'player', life: 9, m, t: 0 });
    g.audio.rocket?.();
    g.hud.feed?.('MISSILE INBOUND — X for flares', 'warn');
  }
  updateEnemyMissiles(dt) {
    const g = this.g;
    const warn = this.enemyMissiles.some((M) => M.tg === 'player' && M.p.distanceTo(this.pos) < 900);
    document.body.classList.toggle('missile-lock', warn && !this.dead);
    if (warn && (this.beepT = (this.beepT ?? 0) - dt) <= 0) { this.beepT = 0.35; g.audio.beep?.(1200, 0.06) ?? g.audio.whoosh?.(0.05, 1500, 1500, 0.08); }
    for (let i = this.enemyMissiles.length - 1; i >= 0; i--) {
      const M = this.enemyMissiles[i];
      M.t += dt; M.life -= dt;
      const tp = M.tg === 'player' ? this.pos : M.tg?.life > 0 ? M.tg.p : null;
      const speed = Math.min(240, 150 + M.t * 40);
      if (tp && M.t > 0.4) {
        const want = tp.clone().sub(M.p).normalize();
        const cur = M.v.clone().normalize();
        const ang = Math.acos(THREE.MathUtils.clamp(cur.dot(want), -1, 1));
        if (ang > 1e-4) cur.applyAxisAngle(cur.clone().cross(want).normalize(), Math.min(ang, dt * 1.25));
        M.v.copy(cur.multiplyScalar(speed));
      }
      M.p.addScaledVector(M.v, dt); M.m.position.copy(M.p); M.m.lookAt(M.p.clone().add(M.v));
      g.fx.spawn(false, M.p, V(), 2.2, 1.4, [0.62, 0.6, 0.58], { size1: 5, a: 0.55, drag: 1 });
      g.fx.spawn(true, M.p, V(), 0.1, 1.8, [5, 1.2, 0.4]);
      let boom = M.life <= 0;
      if (M.tg === 'player' && !this.dead && M.p.distanceTo(this.pos) < 7) {
        if (this.rollT > 0) { M.tg = null; g.hud.feed?.('EVADED', 'dodge'); }
        else { this.damage(24, M.p); boom = true; }
      }
      if (M.tg && M.tg !== 'player' && M.tg.p && M.p.distanceTo(M.tg.p) < 6) boom = true;
      // player cannons can shoot missiles down
      if (boom) { g.fx.explosion(M.p, 1.3); g.scene.remove(M.m); this.enemyMissiles.splice(i, 1); }
    }
  }
  updateLancer(L, dt) {
    if (L.custom && L.alive) return this.customLancer?.(L, dt);
    const g = this.g;
    if (!L.alive) {
      if (L.dieT === undefined) return;
      L.dieT += dt;
      L.p.addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(L.q), L.speed * dt * 0.6);
      L.q.multiply(_q.setFromAxisAngle(L.spinAx, dt * 5));
      L.obj.position.copy(L.p); L.obj.quaternion.copy(L.q);
      if (Math.random() < 0.6) g.fx.spawn(false, L.p, V(), 1.5, 2.5, [0.1, 0.1, 0.1], { size1: 7, a: 0.7 });
      if (L.dieT > 1.4) { g.fx.explosion(L.p, 2.4); g.scene.remove(L.obj); L.dieT = undefined; }
      return;
    }
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(L.q);
    if (L.prey && !L.prey.alive) L.prey = null;
    const tp = L.prey ? L.prey.p : this.pos, tv = L.prey ? L.prey.vel : this.vel;
    const to = tp.clone().sub(L.p);
    const d = to.length();
    L.modeT -= dt;
    let goal;
    if (L.mode === 'attack') {
      goal = tp.clone().addScaledVector(tv, d / 400);
      if (d < 140 || L.modeT < -9) { L.mode = 'break'; L.modeT = 2 + Math.random() * 1.5; L.evadeDir.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().add(fwd).normalize(); }
    } else {
      goal = L.p.clone().addScaledVector(L.evadeDir, 300);
      if (L.modeT <= 0) {
        L.mode = 'attack'; L.modeT = 0;
        const live = this.wrens.filter((w) => w.alive);
        L.prey = live.length && Math.random() < 0.4 ? live[Math.floor(Math.random() * live.length)] : null;
      }
    }
    // avoid rocks and the cruiser
    for (const a of this.asteroids) {
      const ad = a.p.distanceTo(L.p);
      if (ad < a.r + 60) goal.add(L.p.clone().sub(a.p).normalize().multiplyScalar(400));
    }
    const want = goal.sub(L.p).normalize();
    const ang = Math.acos(THREE.MathUtils.clamp(fwd.dot(want), -1, 1));
    if (ang > 1e-4) {
      const ax = fwd.clone().cross(want).normalize();
      L.q.premultiply(_q.setFromAxisAngle(ax, Math.min(ang, dt * 1.5))).normalize();
    }
    L.vel = new THREE.Vector3(0, 0, 1).applyQuaternion(L.q).multiplyScalar(L.speed);
    L.p.addScaledVector(L.vel, dt);
    L.obj.position.copy(L.p); L.obj.quaternion.copy(L.q);
    // a missile now and then, from behind or head-on, never more than two in the air
    L.misT = (L.misT ?? 6 + Math.random() * 14) - dt;
    if (L.misT <= 0 && !L.prey && !this.dead && d < 700 && d > 150 && fwd.dot(to.clone().normalize()) > 0.8 && this.enemyMissiles.length < 2 && this.t > 12) {
      L.misT = 14 + Math.random() * 12;
      this.launchEnemyMissile(L);
    }
    // fire when lined up
    L.fireT -= dt;
    const aimc = fwd.dot(to.clone().normalize());
    if (L.mode === 'attack' && d < 750 && aimc > 0.985 && L.fireT <= 0 && (L.prey || !this.dead)) {
      if (L.burst <= 0) L.burst = 4;
      L.burst--;
      L.fireT = L.burst > 0 ? 0.13 : 1.4 + Math.random();
      for (const sx of [-5.25, 5.25]) {
        const from = new THREE.Vector3(sx, -0.3, 3.6).applyQuaternion(L.q).add(L.p);
        const dir = tp.clone().addScaledVector(tv, d / 380).sub(from).normalize();
        dir.x += (Math.random() - 0.5) * 0.02; dir.y += (Math.random() - 0.5) * 0.02;
        this.fire(from, dir.normalize(), 'enemy', 380, 5, 'enemy');
      }
      const dc = L.p.distanceTo(g.camera.position);
      if (dc < 400) g.audio.blaster('enemy', dc * 0.1, 0);
    }
  }
  damage(d, at) {
    if (this.dead || this.g.godMode) return;
    if (this.rollT > 0) { this.g.hud.feed?.('EVADED', 'dodge'); return; }
    this.lastHit = this.t;
    const s = Math.min(this.shield, d);
    this.shield -= s; d -= s;
    this.hull -= d;
    this.g.audio.hit(s > 0 ? 'armor' : 'flesh', 0.5);
    this.g.fx.shake = Math.max(this.g.fx.shake, 0.25);
    if (this.hull <= 0) {
      this.hull = 0; this.dead = true;
      this.g.fx.explosion(this.pos.clone(), 3);
      this.shipPivot.visible = false;
      this.g.hud.toast('Your Sabre is lost', 'Back to the last checkpoint');
      setTimeout(() => this.respawn(), 3500);
    }
  }
  respawn() {
    if (!this.g.scene) return;
    this.pos.copy(this.checkpoint.p); this.quat.copy(this.checkpoint.q);
    this.vel.set(0, 0, 60).applyQuaternion(this.quat); this.speed = 60;
    this.hull = 100; this.shield = 100; this.dead = false; this.shipPivot.visible = true;
    for (const b of this.bolts) this.g.scene.remove(b.m);
    this.bolts = [];
    for (const L of this.lancers) if (L.alive && L.p.distanceTo(this.pos) < 400) L.p.addScaledVector(L.p.clone().sub(this.pos).normalize(), 400);
  }
  setCheckpoint() { this.checkpoint = { p: this.pos.clone(), q: this.quat.clone() }; }
  inHangar() { return !this.shieldUp && this.pos.distanceTo(this.hangar) < 90; }

  // ------------------------------------------------------------ overlay: target brackets + objective markers
  updateMarks() {
    const cam = this.g.camera;
    const W = innerWidth, H = innerHeight;
    const list = this.targets.filter((t) => t.alive && (t.kind !== 'turret' || t.p.distanceTo(this.pos) < 1200));
    const show = this.showHangar && !this.shieldUp ? [...list, { kind: 'hangar', p: this.hangar, name: 'Hangar' }] : list;
    const nearestObj = show.filter((t) => t.kind === 'projector' || t.kind === 'hangar' || t.objective).sort((a, b) => a.p.distanceTo(this.pos) - b.p.distanceTo(this.pos))[0];
    while (this.marks.length < show.length) { const e = document.createElement('div'); this.ui.appendChild(e); this.marks.push(e); }
    this.marks.forEach((e, i) => {
      const t = show[i];
      if (!t) { e.style.display = 'none'; return; }
      const p = t.p.clone().project(cam);
      const behind = p.z > 1;
      let x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
      const objective = t.kind === 'projector' || t.kind === 'hangar' || t.objective;
      const on = !behind && x > 0 && x < W && y > 0 && y < H;
      if (!on && !objective) { e.style.display = 'none'; return; }
      e.style.display = '';
      const d = Math.round(t.p.distanceTo(this.pos));
      if (!on) {
        // clamp objectives to the screen edge
        let dx = x - W / 2, dy = y - H / 2;
        if (behind) { dx = -dx; dy = -dy; }
        const k = Math.min((W / 2 - 40) / Math.abs(dx || 1), (H / 2 - 40) / Math.abs(dy || 1));
        x = W / 2 + dx * k; y = H / 2 + dy * k;
      }
      e.className = 'sm ' + t.kind + (t === this.aimTarget ? ' aim' : '') + (on ? '' : ' edge');
      e.style.transform = `translate(${x}px, ${y}px)`;
      e.textContent = objective && t === nearestObj ? `${d} m` : '';
    });
  }
}

function segSphere(a, b, c, r) {
  const ab = _v.subVectors(b, a); const L2 = ab.lengthSq();
  let t = L2 > 0 ? c.clone().sub(a).dot(ab) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return a.clone().addScaledVector(ab, t).distanceToSquared(c) < r * r;
}

// ---------------------------------------------------------------- story script
export async function fleetScript(D) {
  const g = D.g, S = g.space;
  D.chapter(FLEET.chapter);
  D.objective('Break through the Talon screen');
  g.audio.music(true, 'explore');
  g.audio.intensity = 0.6;
  S.spawnWrens(3, { position: S.pos.clone().add(new THREE.Vector3(0, 30, -90)), quaternion: S.quat.clone() });
  S.wrens.forEach((w, i) => { w.name = ['Ash Two', 'Ash Three', 'Ash Four'][i]; });
  await D.wait(1.5);
  D.say([['command', 'All wings, the dreadnought Vehement is guarding the approach to the Aegis Platform. Nobody reaches the trench while she is in the sky.'],
    ['lead', 'Ash Lead copies. Ash Squadron, lock S-foils, form up on me.'], ['kessik', 'Coalition pilots. Turn back now and I will let you live long enough to regret it.']]);
  D.prompt('<b>Mouse</b> steer &nbsp; <b>A/D</b> roll &nbsp; <b>W/S</b> throttle &nbsp; <b>Shift</b> boost &nbsp; <b>Click</b> cannons &nbsp; <b>Q</b> torpedoes', 9);
  setTimeout(() => D.prompt('<b>Double-tap A/D</b> barrel roll &nbsp; <b>X</b> flares beat Talon missiles', 7), 9500);
  const w1 = S.spawnLancers(5, new THREE.Vector3(0, 40, 900), 400);
  await D.until(() => w1.filter((l) => l.alive).length <= 1 || S.pos.z > 1600);
  S.setCheckpoint();
  S.arriveSentinel();
  await D.say([
    ['sentinel', 'Frigate Sentinel on station. Ash Lead, we will draw the dreadnought\'s fire.'],
    ['command', 'The Vehement runs her shield off four projectors on the hull. Burn them and the Sentinel can open her up.'],
    ['vex', 'Four projectors. Easy.'],
  ], true);
  D.objective('Destroy the shield projectors (0/4)', true);
  S.spawnLancers(6, new THREE.Vector3(150, 0, 2600), 500);
  let down = 0;
  const lines = [
    [['kessik', 'One projector. You think that matters?'], ['lead', 'One down. Three to go.']],
    [['dax', 'More Talons off their launch rails!'], ['lead', 'Watch your tails. Two more.']],
    [['kessik', 'Wing, scramble everything. They are not to reach the platform.']],
  ];
  g.onProjector = (n) => {
    down = n;
    D.objective(`Destroy the shield projectors (${n}/4)`, true);
    if (n < 4) { D.say(lines[n - 1]); if (n === 2) S.spawnLancers(5, S.requiem.position.clone().add(new THREE.Vector3(0, -100, 0)), 300); }
    S.setCheckpoint();
  };
  await D.until(() => down >= 4);
  S.shieldUp = false;
  g.fx.flash(S.shieldMesh.position, 0x88ccff, 2000, 1.2, 3000);
  g.audio.explosion(200, 1.5);
  // the reactor vent under the keel: torpedoes or cannons
  const reactor = { kind: 'reactor', p: S.hangar.clone(), r: 18, hp: 420, maxHp: 420, alive: true, objective: true, name: 'Reactor vent' };
  S.targets.push(reactor);
  await D.say([['sentinel', 'Her shield is down! The reactor vents under the keel. Hit them with everything.'], ['lead', 'Ash Squadron, follow me in.']], false);
  D.objective('Destroy the Vehement\'s reactor under the keel', true);
  await D.until(() => !reactor.alive);
  // she goes up in pieces, stern to bow
  D.objective('Get clear of the Vehement', true);
  D.say([['lead', 'Reactor is breached! Everybody clear out!'], ['kessik', 'The Vehement... no. Fall back to the platform. All of you.']]);
  for (let k = 0; k < 16; k++) setTimeout(() => {
    if (g.space !== S) return;
    const p = S.requiem.localToWorld(bl((Math.random() - 0.5) * 12, -26 + k * 3.4, (Math.random() - 0.3) * 5));
    g.fx.explosion(p, 8 + Math.random() * 8); g.audio.explosion(p.distanceTo(g.camera.position) * 0.05, 1.6); g.fx.shake = Math.max(g.fx.shake, 0.6);
    if (k === 15) { g.fx.flash(S.requiem.position, 0xffd8a0, 4000, 2, 6000); S.requiem.visible = false; S.hullBoxes = []; }
  }, k * 380);
  await D.wait(8);
  await D.say([['command', 'The Vehement is down. Ash Squadron, the trench is open. Make your run on the Aegis Platform.'], ['lead', 'Copy. Heading in.']], true);
  D.complete('run');
}
