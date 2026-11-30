import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { loadAll, A, prop, model, character, navBlink } from './assets.js';
import { Terrain, buildTerrainMesh, terrainMaterial } from './terrain.js';
import { World } from './world.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { Combat } from './combat.js';
import { Player } from './player.js';
import { Pip } from './pip.js';
import { Soldier, Probe, Turret, Generator } from './enemies.js';
import { Walker } from './boss.js';
import { HUD } from './hud.js';
import { Scrub } from './scrub.js';
import { PlayerBike, EnemyBike } from './bike.js';
import { Effect, BlendFunction } from 'postprocessing';
import { Uniform } from 'three';

// filmic grade after tone mapping: cool shadows, warm highlights, a gentle S-curve and fine grain
class GradeEffect extends Effect {
  constructor() {
    super('Grade', `
      uniform float uTime; uniform float uGrain;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c += mix(vec3(-0.010, 0.004, 0.016), vec3(0.016, 0.006, -0.014), smoothstep(0.08, 0.75, l));
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
        c = mix(vec3(l), c, 1.04);
        vec2 q = uv * resolution + fract(uTime * 13.7) * 117.0;
        float n = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c += n * uGrain * (1.0 - l * 0.7);
        outputColor = vec4(c, inputColor.a);
      }`, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uTime', new Uniform(0)], ['uGrain', new Uniform(0.032)]]) });
  }
  update(r, i, dt) { this.uniforms.get('uTime').value += dt ?? 0.016; }
}
import { LEVELS } from './levels.js';
import { playCutscene } from './cutscene.js';
import { SpaceLevel } from './space.js';

const $ = (s) => document.querySelector(s);
const STORY = ['fleet', 'run'];
const CH_INFO = { fleet: ['Part One', 'Fleet Engagement'], run: ['Part Two', 'The Run'] };

// ---------------------------------------------------------------- input
class Input {
  constructor(canvas) {
    this.keys = new Set(); this.prev = new Set(); this.btn = new Set();
    this.mdx = 0; this.mdy = 0; this.locked = false;
    addEventListener('keydown', (e) => { this.keys.add(e.code); if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('mousedown', (e) => this.btn.add(e.button));
    addEventListener('mouseup', (e) => this.btn.delete(e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.locked) { this.mdx += e.movementX; this.mdy += e.movementY; } });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    addEventListener('blur', () => { this.keys.clear(); this.btn.clear(); });
  }
  key(c) { return this.keys.has(c); }
  pressed(c) { return this.keys.has(c) && !this.prev.has(c); }
  mouse(b) { return this.btn.has(b) && this.locked; }
  end() { this.prev = new Set(this.keys); this.mdx = this.mdy = 0; }
}

// ---------------------------------------------------------------- game
class Game {
  constructor() {
    this.canvas = $('#c');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 4000);
    this.input = new Input(this.canvas);
    this.audio = new Audio();
    this.hud = new HUD();
    this.settings = JSON.parse(localStorage.getItem('trench.settings') || '{"sens":1,"quality":"high"}');
    this.progress = JSON.parse(localStorage.getItem('trench.progress') || '{"reached":0,"current":null}');
    this.state = 'menu';
    this.clock = new THREE.Clock();
    addEventListener('resize', () => this.resize());
    this.waiters = [];
    window.__game = this;
  }
  async boot() {
    const lb = $('#loading .lbar div');
    await loadAll(this.renderer, (p) => (lb.style.width = `${p * 100}%`));
    $('#loading').classList.add('done');
    this.setupMenu();
    this.resize();
    this.loop();
    const q = new URLSearchParams(location.search);
    if (q.get('play')) this.startAt(q.get('play'));
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(w, h);
    this.fx?.setScale(h * this.renderer.getPixelRatio());
  }
  saveSettings() { localStorage.setItem('trench.settings', JSON.stringify(this.settings)); }
  saveProgress() { localStorage.setItem('trench.progress', JSON.stringify(this.progress)); }

  // ------------------------------------------------------------ menu
  setupMenu() {
    const menu = $('#menu');
    $('#btn-continue').disabled = !this.progress.current;
    const ch = $('#chapters');
    ch.innerHTML = STORY.map((s, i) => `<button data-ch="${s}" ${i > this.progress.reached ? 'disabled' : ''}>${CH_INFO[s][0]}<span>${CH_INFO[s][1]}</span></button>`).join('');
    menu.querySelectorAll('.buttons button').forEach((b) => b.onclick = () => {
      this.audio.start(); this.audio.ui();
      const a = b.dataset.act;
      if (a === 'new') this.startAt('fleet');
      if (a === 'continue') this.startAt(this.progress.current);
      if (a === 'chapters') { $('#chapters').classList.toggle('hidden'); $('#controls').classList.add('hidden'); }
      if (a === 'controls') { $('#controls').classList.toggle('hidden'); $('#chapters').classList.add('hidden'); }
    });
    ch.querySelectorAll('button').forEach((b) => b.onclick = () => { this.audio.start(); this.startAt(b.dataset.ch); });
    const pause = $('#pause');
    $('#sens').value = this.settings.sens;
    $('#quality').value = this.settings.quality;
    $('#sens').oninput = (e) => { this.settings.sens = +e.target.value; this.saveSettings(); };
    $('#quality').onchange = (e) => { this.settings.quality = e.target.value; this.saveSettings(); this.applyQuality(); if (this.scene) this.setupPost(); };
    pause.querySelectorAll('button').forEach((b) => b.onclick = () => {
      const a = b.dataset.p;
      if (a === 'resume') this.resume();
      if (a === 'restart') { this.resume(); this.respawn(); }
      if (a === 'menu') { pause.classList.add('hidden'); this.toMenu(); }
    });
    this.canvas.addEventListener('click', () => { this.audio.start(); if (this.state === 'play' && !this.input.locked) this.canvas.requestPointerLock(); });
    document.addEventListener('pointerlockchange', () => {
      if (!this.input.locked && this.state === 'play' && !this.noPauseOnUnlock) this.pause();
    });
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.state === 'paused') this.resume();
      if (e.code === 'KeyG' && e.shiftKey && e.altKey) this.godMode = !this.godMode;
    });
  }
  pause() { this.state = 'paused'; $('#pause').classList.remove('hidden'); this.audio.setJet(false); }
  resume() { $('#pause').classList.add('hidden'); this.state = 'play'; this.canvas.requestPointerLock?.(); this.clock.getDelta(); }
  async toMenu() {
    this.unloadLevel();
    this.state = 'menu';
    this.hud.show(false);
    this.audio.music(false);
    $('#menu').classList.remove('hidden');
    this.setupMenu();
  }
  async finish() {
    this.progress.current = null; this.progress.reached = STORY.length - 1; this.saveProgress();
    await this.fade(true);
    this.toMenu();
    $('#fade').classList.remove('on');
  }
  async fade(on) { $('#fade').classList.toggle('on', on); await new Promise((r) => setTimeout(r, 850)); }

  async startAt(stage) {
    this.audio.start();
    const i = STORY.indexOf(stage);
    if (i < 0) return;
    this.progress.current = stage;
    this.progress.reached = Math.max(this.progress.reached, i);
    this.saveProgress();
    await this.fade(true);
    $('#menu').classList.add('hidden');
    this.unloadLevel();
    if (['prologue', 'interlude', 'taken', 'finale', 'ending'].includes(stage)) {
      this.state = 'cutscene';
      this.hud.show(false);
      document.exitPointerLock?.();
      $('#fade').classList.remove('on');
      await playCutscene(stage, this.audio);
      if (stage === 'ending') {
        this.progress.current = null; this.progress.reached = STORY.length - 1; this.saveProgress();
        await this.fade(true);
        this.toMenu();
        $('#fade').classList.remove('on');
        return;
      }
      return this.startAt(STORY[i + 1]);
    }
    this.loadLevel(stage);
    this.state = 'play';
    this.hud.show(true);
    $('#fade').classList.remove('on');
    this.canvas.requestPointerLock?.();
  }

  // ------------------------------------------------------------ level
  applyQuality() {
    const q = this.settings.quality;
    this.renderer.setPixelRatio(q === 'high' ? Math.min(devicePixelRatio, 1.5) : q === 'medium' ? 1 : 0.75);
    if (this.sun) { this.sun.shadow.mapSize.setScalar(q === 'low' ? 1024 : 2048); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.resize();
  }
  loadLevel(id) {
    const [def, script] = LEVELS[id];
    this.levelId = id;
    this.def = def;
    document.body.classList.toggle('space-mode', def.mode === 'space');
    if (def.mode === 'space') {
      this.space = new SpaceLevel(this);
      this.space.build();
      this.enemies = []; this.gens = []; this.pickups = []; this.villagers = []; this.boss = null;
      this.inCombat = true; this.lockControls = false;
      this.setupPost();
      this.applyQuality();
      this.aborted = false;
      this.director = new Director(this);
      script(this.director).catch((e) => { if (e !== 'abort') console.error(e); });
      return;
    }
    this.space = null;
    this.camera.far = 4000; this.camera.near = 0.1; this.camera.updateProjectionMatrix();
    const scene = (this.scene = new THREE.Scene());
    const sky = A.sky[def.sky];
    scene.background = sky.bg;
    scene.environment = sky.env;
    scene.backgroundRotation.y = def.skyRot;
    scene.environmentRotation.y = def.skyRot;
    scene.backgroundIntensity = def.bgI ?? 0.9;
    scene.environmentIntensity = 0.55;
    scene.fog = new THREE.FogExp2(def.fog.color, def.fog.density);
    // sun
    const az = def.sun.az * Math.PI / 180, el = def.sun.el * Math.PI / 180;
    this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const sun = (this.sun = new THREE.DirectionalLight(def.sun.color, def.sun.intensity));
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.settings.quality === 'low' ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 1; sc.far = 400;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(0xbfd4ff, def.palette.sand, 0.35);
    scene.add(hemi);
    // terrain + world
    const T = (this.terrain = new Terrain(def));
    scene.add(buildTerrainMesh(T, A.tex, { res: this.settings.quality === 'low' ? 3 : 2 }));
    this.world = new World(T);
    this.fx = new FX(scene);
    this.fx.setFog(scene.fog);
    this.combat = new Combat(this);
    this.enemies = [];
    this.pickups = [];
    this.villagers = [];
    this.bikes = []; this.ride = null; this.strafeTick = null;
    this.dyn = [];
    // props
    this.fires = [];
    for (const [name, x, z, rot = 0, s = 1] of def.props) this.placeProp(name, x, z, rot, s);
    for (const [x, z, size] of def.fires ?? []) this.fireColumn(new THREE.Vector3(x, this.terrain.height(x, z), z), size, Infinity);
    for (const [x, z, yaw] of def.villagers ?? []) {
      const v = character('villager');
      v.obj.position.set(x, this.world.ground(x, z), z);
      v.obj.rotation.y = yaw;
      v.actions.Idle.play();
      v.actions.Idle.time = Math.random() * 3;
      scene.add(v.obj);
      this.villagers.push(v);
      this.world.addCyl(x, z, 0.35, v.obj.position.y, v.obj.position.y + 1.7);
    }
    this.rockMat = null;
    this.scatterRocks();
    const big = { Hut: 4.2, HutTall: 3.4, Bunker: 6, Wall: 5, Tower: 3, Door: 8, ship: 9, Generator: 2.5, CrateLong: 2, Awning: 2.2 };
    this.scrub = new Scrub(scene, this.terrain, def.bounds, def.palette, def.props.map(([n, x, z]) => [x, z, big[n] ?? 1.2]).concat((def.villagers ?? []).map(([x, z]) => [x, z, 1])));
    this.gens = [];
    // dust motes in the air
    this.motes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.05, color: 0xffe0b0, transparent: true, opacity: 0.5, depthWrite: false }));
    const mp = new Float32Array(600 * 3);
    for (let i = 0; i < mp.length; i++) mp[i] = (Math.random() - 0.5) * 40;
    this.motes.geometry.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes.frustumCulled = false;
    scene.add(this.motes);
    // actors
    this.player = new Player(this);
    this.pip = new Pip(this);
    this.player.spawn(new THREE.Vector3(def.start.x, 0, def.start.z), def.start.yaw);
    this.pip.place(this.player.pos.clone().add(new THREE.Vector3(-0.8, 1.7, -0.3)));
    this.boss = null;
    this.inCombat = false;
    this.lockControls = false;
    // post
    this.setupPost();
    this.applyQuality();
    this.audio.setWind(0.06);
    // script
    this.aborted = false;
    this.director = new Director(this);
    script(this.director).catch((e) => { if (e !== 'abort') console.error(e); });
  }
  scatterRocks() {
    const T = this.terrain, b = this.def.bounds;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const per = [[], [], [], [], []];
    for (let i = 0; i < 9000 && per.flat().length < 420; i++) {
      const x = b.x0 + rnd() * (b.x1 - b.x0), z = b.z0 + rnd() * (b.z1 - b.z0);
      const d = T.open(x, z);
      if (d < -2.5 || d > 3.5) continue;
      const s = d < 0 ? 0.35 + rnd() * 0.9 : 0.8 + rnd() * 2.4;
      per[Math.floor(rnd() * 5)].push([x, z, s, rnd() * 6.28, d]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    per.forEach((list, k) => {
      const src = A.props['Rock' + k].children[0];
      this.rockMat ??= terrainMaterial(A.tex, this.def.palette);
      const im = new THREE.InstancedMesh(src.geometry, this.rockMat, list.length);
      im.castShadow = im.receiveShadow = true;
      list.forEach(([x, z, s, r, d], i) => {
        let y = Math.min(T.height(x, z), T.height(x + s, z), T.height(x - s, z), T.height(x, z + s), T.height(x, z - s)) - 0.3 * s;
        e.set((rnd() - 0.5) * 0.4, r, (rnd() - 0.5) * 0.4);
        m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s * (0.7 + rnd() * 0.5), s));
        im.setMatrixAt(i, m4);
        if (s > 0.9 && d < 3) this.world.addCyl(x, z, s * 0.75, y, y + s * 1.1);
      });
      this.scene.add(im);
    });
  }
  setupPost() {
    this.composer?.dispose();
    const c = (this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType }));
    c.addPass(new RenderPass(this.scene, this.camera));
    if (this.settings.quality === 'high' && this.def.mode !== 'space') {
      const ao = new N8AOPostPass(this.scene, this.camera, innerWidth, innerHeight);
      ao.configuration.aoRadius = 2.2; ao.configuration.distanceFalloff = 0.6; ao.configuration.intensity = 2.2; ao.configuration.halfRes = true;
      ao.setQualityMode('Performance');
      c.addPass(ao);
    }
    const bloom = new BloomEffect({ luminanceThreshold: 1.6, luminanceSmoothing: 0.3, intensity: 0.9, mipmapBlur: true, radius: 0.6 });
    const tm = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.renderer.toneMappingExposure = this.def.exposure;
    const vig = new VignetteEffect({ offset: 0.3, darkness: 0.55 });
    c.addPass(new EffectPass(this.camera, bloom, tm, new GradeEffect(), vig));
    c.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: SMAAPreset.HIGH })));
    this.resize();
  }
  placeProp(name, x, z, rot = 0, s = 1) {
    let o;
    if (name === 'ship') { o = model('ship'); }
    else o = prop(name);
    o.scale.setScalar(s);
    o.rotation.y = rot;
    let y = this.terrain.height(x, z);
    if (/Rock/.test(name)) y -= 0.6 * s;
    else {
      // sit on the lowest point under the footprint so nothing floats
      const r = name === 'ship' ? 4 : name.startsWith('Hut') ? 2.5 : 1;
      for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) y = Math.min(y, this.terrain.height(x + dx, z + dz));
      y -= 0.05;
    }
    o.position.set(x, y, z);
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    this.scene.add(o);
    if (name === 'ship') {
      this.ship = o;
      o.traverse((m) => { if (m.name === 'ShipRampHinge') m.rotation.x = -2.23; });
      const c = Math.cos(rot), sn = Math.sin(rot);
      const add = (lx, lz, hx, hz, y0, y1) => this.world.addBox(x + lx * c + lz * sn, z - lx * sn + lz * c, hx, hz, rot, y + y0, y + y1);
      add(0, 0, 1.6, 8.5, 1.4, 4.0); add(4.6, 3.8, 1.1, 3.8, 1.7, 3.9); add(-4.6, 3.8, 1.1, 3.8, 1.7, 3.9);
      return o;
    }
    if (name === 'Door') { this.door = o; this.world.addFromObject(o); return o; }
    if (name === 'Barrel') return this.fuelDrum(o, x, y, z);
    if (/Rock/.test(name)) { this.rockMat ??= terrainMaterial(A.tex, this.def.palette); o.traverse((m) => { if (m.isMesh) m.material = this.rockMat; }); this.world.addFromObject(o, 'cyl', 0.75); }
    else if (name === 'Condenser' || name === 'Lamp' || name === 'Antenna') this.world.addCyl(x, z, name === 'Condenser' ? 0.45 : 0.2, y, y + 5);
    else if (name === 'Awning') { /* walk under it */ }
    else if (name.startsWith('Hut')) this.world.addFromObject(o, 'cyl', name === 'Hut' ? 0.86 : 0.95);
    else this.world.addFromObject(o, 'box', name === 'Wreck' ? 0.75 : 0.98);
    if (name === 'Tower') o.userData.top = y + 10.5 * s;
    return o;
  }
  // burning wreckage: licking flames, embers and a tall smoke column that leans with the wind
  // ---- speeders
  spawnBike(x, z, yaw) { const b = new PlayerBike(this, x, z, yaw); (this.bikes ??= []).push(b); return b; }
  spawnEnemyBike(x, z, yaw, opts) { const b = new EnemyBike(this, x, z, yaw, opts); b.state = 'combat'; (this.bikes ??= []).push(b); this.enemies.push(b); return b; }
  nearBike() {
    if (this.ride) return false;
    return (this.bikes ?? []).find((b) => b instanceof PlayerBike && b.rideable && b.pos.distanceTo(this.player.pos) < 3.2) ?? false;
  }
  // ---- the Kestrel on autopilot: a low strafing run down Kael's line of sight
  strafeRun() {
    const P = this.player, g = this;
    const f = new THREE.Vector3(Math.sin(P.camYaw), 0, Math.cos(P.camYaw));
    const side = new THREE.Vector3(f.z, 0, -f.x);
    const hits = [];
    for (let k = 0; k < 8; k++) {
      const p = P.pos.clone().addScaledVector(f, 10 + k * 5.5).addScaledVector(side, (k % 2 ? 1 : -1) * 1.5);
      if (this.terrain.open(p.x, p.z) > 0) break;
      p.y = this.terrain.height(p.x, p.z);
      hits.push(p);
    }
    if (hits.length < 2) { this.hud.prompt('No room for a strafing run here', 2); P.cd.strafe = 0; return; }
    this.director.say([['kael', Math.random() < 0.5 ? 'Kestrel. Light them up.' : 'Kestrel, strafe my line.']], false);
    const ship = model('ship');
    ship.traverse((o) => { if (o.name.startsWith('ShipGear')) o.visible = false; if (o.isMesh && /Glow/.test(o.name)) { o.material = o.material.clone(); o.material.toneMapped = false; o.material.emissiveIntensity = 6; } });
    ship.scale.setScalar(0.9);
    this.scene.add(ship);
    const a = P.pos.clone().addScaledVector(f, -140).setY(P.pos.y + 46), mid = hits[Math.floor(hits.length / 2)].clone().setY(hits[0].y + 15), b = P.pos.clone().addScaledVector(f, 220).setY(P.pos.y + 60);
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const L = new THREE.PointLight(0xffa060, 30, 40, 2); this.scene.add(L);
    let t = 0, fired = 0;
    this.audio.whoosh(3.2, 90, 1400, 0.9);
    this.strafeTick = (dt) => {
      t += dt / 3.6;
      if (t >= 1 || !this.scene) { this.scene?.remove(ship); this.scene?.remove(L); this.strafeTick = null; return; }
      const p = curve.getPoint(t), q = curve.getPoint(Math.min(1, t + 0.01));
      ship.position.copy(p);
      ship.lookAt(q);
      ship.rotateZ(Math.sin(t * Math.PI) * 0.25);
      L.position.copy(p).addScaledVector(q.clone().sub(p).normalize(), -12);
      // the guns walk the impacts along the line as the ship passes over
      const want = Math.floor((t - 0.3) / 0.3 * hits.length);
      while (fired < hits.length && fired <= want) {
        const h = hits[fired++];
        const from = p.clone().add(new THREE.Vector3(0, -2, 0));
        g.combat.fire(from, h.clone().setY(h.y + 0.5).sub(from).normalize(), { speed: 260, dmg: 0, team: 'player' });
        setTimeout(() => { if (!g.scene) return; g.combat.blast(h, 5.5, 120, { from: 'player', playerScale: 0 }); g.fx.shake = Math.max(g.fx.shake, 0.35); }, 120);
      }
    };
  }
  fireColumn(p, size = 2, life = 14) {
    const f = { p: p.clone(), size, life, t: 0, light: null };
    if (this.fires.filter((x) => x.light).length < 4) {
      f.light = new THREE.PointLight(0xff7a30, 0, 10 + size * 4, 2);
      f.light.position.copy(p).add(new THREE.Vector3(0, 1 + size * 0.3, 0));
      this.scene.add(f.light);
    }
    this.fires.push(f);
  }
  updateFires(dt) {
    const fx = this.fx, v = new THREE.Vector3();
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.t += dt; f.life -= dt;
      const k = Math.min(1, f.life / 3) * Math.min(1, f.t * 3);
      const s = f.size * k;
      if (s > 0.05) {
        const n = Math.random() < s * dt * 14 ? 1 + Math.floor(s) : 0;
        for (let j = 0; j < n; j++) {
          const q = f.p.clone().add(v.set((Math.random() - 0.5) * s, 0.1, (Math.random() - 0.5) * s));
          fx.spawn(true, q, new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.6 + Math.random() * 1.8 * s, (Math.random() - 0.5) * 0.6), 0.5 + Math.random() * 0.5, 0.35 * s + 0.3, [4, 1.3 + Math.random() * 0.8, 0.3], { size1: 0.12, drag: 0.6 });
        }
        if (Math.random() < dt * (3 + s * 4)) {
          const g = 0.07 + Math.random() * 0.06;
          fx.spawn(false, f.p.clone().setY(f.p.y + 1 + s * 0.6), new THREE.Vector3(0.6 + Math.random() * 0.5, 1.4 + s * 0.5, 0.25), 7 + s * 2.5, 0.8 + s * 0.5, [g, g * 0.95, g * 0.9], { size1: 4 + s * 3.5, a: 0.6, drag: 0.15 });
        }
        if (Math.random() < dt * 4) fx.spawn(true, f.p.clone().setY(f.p.y + 0.5), new THREE.Vector3((Math.random() - 0.5) * 2, 3 + Math.random() * 4, (Math.random() - 0.5) * 2), 1.6, 0.05, [5, 2, 0.4], { size1: 0.02, drag: 0.5 });
      }
      if (f.light) f.light.intensity = (8 + f.size * 6) * k * (0.75 + Math.random() * 0.4);
      if (f.life <= 0) { if (f.light) this.scene.remove(f.light); this.fires.splice(i, 1); }
    }
  }
  // red fuel drums: shoot one and it goes up, taking anything nearby (and other drums) with it
  fuelDrum(o, x, y, z) {
    const bb = new THREE.Box3().setFromObject(o), h = bb.max.y - bb.min.y, r = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
    o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color?.multiply(new THREE.Color(1.25, 0.42, 0.32)); } });
    for (const k of [0.3, 0.72]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, h * 0.07, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8c23a, roughness: 0.6, side: THREE.DoubleSide }));
      band.position.y = bb.min.y - o.position.y + h * k;
      o.add(band);
    }
    const col = this.world.addCyl(x, z, r * 0.95, y, y + h);
    const tg = { team: 'drum', pos: new THREE.Vector3(x, y, z), y0: 0, y1: h, r, alive: true, hp: 22, noLock: true };
    tg.hit = (d) => {
      if (!tg.alive) return;
      tg.hp -= d;
      if (tg.hp > 0) { this.fx.sparks(tg.pos.clone().setY(y + h * 0.6), 6, [1, 0.6, 0.2], 5); return; }
      tg.alive = false; col.on = false; o.visible = false;
      this.world.targets.delete(tg);
      // a beat of fire, then the blast
      this.fx.spawn(true, tg.pos.clone().setY(y + h), new THREE.Vector3(0, 3, 0), 0.25, 1.2, [4, 1.6, 0.3]);
      setTimeout(() => { if (this.scene) { this.combat.blast(tg.pos.clone().setY(y + h * 0.5), 7, 130, { from: 'player', playerScale: 0.45 }); this.fireColumn?.(tg.pos.clone().setY(y), 6); } }, 90);
    };
    this.world.targets.add(tg);
    return o;
  }
  unloadLevel() {
    if (!this.scene) return;
    this.aborted = true;
    this.director?.abort();
    for (const w of this.waiters) w.rej('abort');
    this.waiters = [];
    this.hud.clearSubs();
    this.audio.setJet(false);
    this.audio.music(false);
    this.scene.traverse((o) => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose?.(); });
    this.scene = null;
    this.player = null;
    this.boss = null;
    this.space?.dispose(); this.space = null;
    document.body.classList.remove('space-mode');
  }
  spawnEnemy(type, x, z, opts = {}) {
    let e;
    if (type === 'grunt' || type === 'warden') e = new Soldier(this, x, z, { ...opts, warden: type === 'warden' });
    else if (type === 'probe') e = new Probe(this, x, z, opts);
    else if (type === 'turret') {
      let y = opts.y;
      if (y === 'tower') {
        let best = null, bd = 1e9;
        this.scene.traverse((o) => { if (o.userData.top && Math.hypot(o.position.x - x, o.position.z - z) < bd) { bd = Math.hypot(o.position.x - x, o.position.z - z); best = o; } });
        y = best && bd < 3 ? best.userData.top : this.terrain.height(x, z) + 10.45;
      }
      else if (y === 'ledge') y = this.world.ground(x, z);
      e = new Turret(this, x, z, { ...opts, y: typeof y === 'number' ? y : undefined });
    }
    if (opts.alert) e.alert?.();
    // face toward where the player will come from
    if (e.yaw !== undefined && this.player && !opts.yaw) e.yaw = Math.atan2(this.player.pos.x - x, this.player.pos.z - z);
    this.enemies.push(e);
    return e;
  }
  dropPickup(p) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.32, 12), new THREE.MeshStandardMaterial({ color: 0x40ff90, emissive: 0x20ff70, emissiveIntensity: 2, toneMapped: false }));
    m.position.copy(p).setY(this.world.ground(p.x, p.z) + 0.4);
    this.scene.add(m);
    this.pickups.push(m);
  }
  onKill(e, o = {}) {
    this.kills = (this.kills ?? 0) + 1;
    const st = (this.stats ??= { kills: 0, heads: 0, best: 0, blasts: 0 });
    st.kills++;
    const now = performance.now() / 1000;
    this.combo = now - (this.lastKillT ?? -9) < 4 ? (this.combo ?? 0) + 1 : 1;
    this.lastKillT = now;
    st.best = Math.max(st.best, this.combo);
    if (o.head) { st.heads++; this.hud.feed('HEADSHOT', 'head'); }
    if (o.blast) { st.blasts++; if (!o.head) this.hud.feed('BLOWN AWAY', 'head'); }
    const names = ['', '', 'DOUBLE', 'TRIPLE', 'QUAD', 'RAMPAGE', 'UNSTOPPABLE'];
    if (this.combo >= 2) this.hud.feed(`${names[Math.min(this.combo, 6)]}  x${this.combo}`, 'combo');
    // last soldier of a fight goes down in slow motion
    const P = this.player;
    if (P && e?.pos && this.enemies.length > 1) {
      const rest = this.enemies.filter((x) => x.alive && x !== e && x.pos.distanceTo(P.pos) < 60);
      if (!rest.length && (this.fightKills ?? 0) >= 2) { this.slowT = 0.75; this.audio.whoosh?.(0.4, 300, 120, 0.6); }
      this.fightKills = rest.length ? (this.fightKills ?? 0) + 1 : 0;
    }
  }
  onAlert() {}
  onPlayerDeath() {
    this.hud.toast('Kael is down', 'Back to the last checkpoint');
    this.audio.pip('worry');
    setTimeout(() => this.respawn(), 3200);
  }
  respawn() {
    if (!this.player || !this.checkpointAt) return;
    const c = this.checkpointAt;
    this.combat.clear();
    this.player.spawn(new THREE.Vector3(c.x, 0, c.z), c.yaw);
    this.pip.place(this.player.pos.clone().add(new THREE.Vector3(-0.8, 1.7, 0)));
    // enemies forget for a moment
    for (const e of this.enemies) if (e.alive && e.state === 'combat' && e.pos?.distanceTo(this.player.pos) < 30) { e.shotT = 2.5; }
  }
  onBossStun() { this.hud.toast('Shield down', 'Open fire!'); this.audio.pip('happy'); }
  onBossRecover() { this.hud.prompt('Shield is back up — get Pip close again (<b>F</b>)', 4); }
  onBossPhase(n) {
    if (n === 2) {
      this.director.say([
        ['kreel', 'Teshra was mine, hunter. I gave the order. One song from the Choir, and a forty year war was over by morning.'],
        ['kael', 'You burned a world.'],
        ['kreel', 'I ended a war. The Reach has been quiet ever since. Garrison! To the arena, all of you!'],
      ]);
      for (const [t, x, z] of [['grunt', -12, 74], ['grunt', 12, 74], ['grunt', -4, 78], ['warden', 6, 80]]) this.spawnEnemy(t, x, z, { alert: true });
    }
    if (n === 3) {
      this.director.say([['kreel', 'Your Concord knew, Ironclad. They signed my peace with Teshra still burning.'], ['kael', 'Pip. One more time.'], ['kreel', 'Enough! Tear him apart!']]);
      for (const [t, x, z] of [['warden', -10, 74], ['warden', 10, 74], ['grunt', 0, 78], ['probe', 0, 60]]) this.spawnEnemy(t, x, z, { alert: true });
    }
  }
  onBossDead() {
    this.hud.toast('The Ravager falls', 'Kreel is finished');
    this.director.say([['kreel', 'Then I will take the Lumen myself.'], ['pip', '*frightened chirp*']]);
  }
  checkpoint(x, z, yaw) { this.checkpointAt = { x, z, yaw }; }

  // ------------------------------------------------------------ loop
  loop() {
    requestAnimationFrame(() => this.loop());
    let dt = Math.min(0.05, this.clock.getDelta());
    // bullet time after the last kill of a fight
    this.slowT = Math.max(0, (this.slowT ?? 0) - dt);
    const ts = this.slowT > 0 ? 0.28 : 1;
    this.timeScale = (this.timeScale ?? 1) + (ts - (this.timeScale ?? 1)) * Math.min(1, dt * 12);
    document.body.classList.toggle('slowmo', this.slowT > 0);
    if (this.state === 'play' && this.scene) {
      this.update(dt * this.timeScale);
      this.composer.render(dt);
    } else if (this.state === 'paused' && this.scene) {
      this.composer.render(0);
    }
    this.input.end();
  }
  update(dt) {
    this.time = (this.time ?? 0) + dt;
    if (this.space) {
      this.space.update(dt, this.input);
      this.fx.update(dt, this.camera);
      this.audio.intensity += ((this.space.lancers.some((l) => l.alive) ? 1 : 0.4) - this.audio.intensity) * Math.min(1, dt);
      this.audio.update(dt);
      this.director.update(dt);
      this.hud.update(dt, this);
      document.getElementById('clicktoplay').classList.toggle('on', !this.input.locked && !this.noPauseOnUnlock);
      return;
    }
    const P = this.player;
    P.update(dt, this.input);
    this.pip.update(dt);
    for (const e of this.enemies) e.update(dt);
    for (const b of this.bikes ?? []) if (b instanceof PlayerBike && !b.riding) b.place(dt);
    this.strafeTick?.(dt);
    this.enemies = this.enemies.filter((e) => !e.removed);
    for (const g of this.gens) g.update(dt);
    if (this.boss) this.boss.update(dt);
    this.combat.update(dt);
    for (const v of this.villagers) v.mixer.update(dt);
    // pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const m = this.pickups[i];
      m.rotation.y += dt * 2; m.position.y += Math.sin(this.time * 3) * 0.003;
      if (m.position.distanceTo(P.pos.clone().setY(P.pos.y + 0.5)) < 1.4 && P.hp < 100) {
        P.hp = Math.min(100, P.hp + 35); this.audio.pip('happy'); this.scene.remove(m); this.pickups.splice(i, 1);
      }
    }
    // combat state for music
    const engaged = this.enemies.some((e) => e.alive && e.state === 'combat' && e.pos.distanceTo(P.pos) < 70) || (this.boss && this.boss.active && this.boss.alive);
    this.inCombat = engaged;
    this.audio.intensity += ((engaged ? 1 : 0) - this.audio.intensity) * Math.min(1, dt * (engaged ? 1.5 : 0.25));
    this.audio.update(dt);
    // sun + shadows follow the player (texel snapped)
    const c = P.pos;
    const texel = 96 / this.sun.shadow.mapSize.x;
    const sx = Math.round(c.x / texel) * texel, sz = Math.round(c.z / texel) * texel;
    this.sun.target.position.set(sx, c.y, sz);
    this.sun.position.set(sx, c.y, sz).addScaledVector(this.sunDir, 200);
    // motes drift around the camera
    const mp = this.motes.geometry.attributes.position;
    const cam = this.camera.position;
    for (let i = 0; i < mp.count; i++) {
      let x = mp.getX(i) + dt * 0.6, y = mp.getY(i) + Math.sin(this.time + i) * dt * 0.1, z = mp.getZ(i) + dt * 0.3;
      if (x - cam.x > 20) x -= 40; if (x - cam.x < -20) x += 40;
      if (z - cam.z > 20) z -= 40; if (z - cam.z < -20) z += 40;
      if (y - cam.y > 12) y -= 24; if (y - cam.y < -12) y += 24;
      mp.setXYZ(i, x, y, z);
    }
    mp.needsUpdate = true;
    this.updateFires(dt);
    this.scrub?.update(this.time);
    navBlink(this.time);
    this.fx.update(dt, this.camera);
    this.director.update(dt);
    this.hud.update(dt, this);
    document.getElementById('clicktoplay').classList.toggle('on', !this.input.locked && !this.noPauseOnUnlock);
  }
}

// ---------------------------------------------------------------- the story director (API for level scripts)
class Director {
  constructor(g) { this.g = g; this.pending = []; this.dead = false; }
  abort() { this.dead = true; for (const p of this.pending) p.rej('abort'); this.pending = []; }
  update(dt) {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if (p.test(dt)) { this.pending.splice(i, 1); p.res(); }
    }
  }
  until(test) {
    if (this.dead) return Promise.reject('abort');
    return new Promise((res, rej) => this.pending.push({ test, res, rej }));
  }
  wait(sec) { let t = 0; return this.until((dt) => (t += dt) >= sec); }
  // reached when inside r, or once the player is further along the canyon than the point
  reach(x, z, r) {
    const T = this.g.terrain;
    const [dp, tp] = T.pathDist(x, z);
    return this.until(() => {
      const P = this.g.player;
      if (!P || P.dead) return false;
      if (Math.hypot(P.pos.x - x, P.pos.z - z) < r) return true;
      const [d2, t2] = T.pathDist(P.pos.x, P.pos.z);
      return dp < 30 && d2 < 40 && t2 > tp + 0.05;
    });
  }
  alive(list) { return list.filter((e) => e.alive).length; }
  cleared(list) { return this.until(() => list.every((e) => !e.alive)); }
  spawn(list) { return list.map(([t, x, z, o]) => this.g.spawnEnemy(t, x, z, o)); }
  chapter(t) { this.g.hud.chapter(t); this.g.hud.toast(t.split(' — ')[1] ?? t, t.split(' — ')[0]); }
  objective(t, flash) { this.g.hud.objective(t, flash); }
  say(lines, block) {
    const p = this.g.hud.say(lines, (who) => { if (who === 'pip') this.g.audio.pip(/worr|unhappy/.test(lines.find((l) => l[0] === 'pip')?.[1]) ? 'worry' : 'happy'); });
    return block === false ? Promise.resolve() : p.then(() => { if (this.dead) throw 'abort'; });
  }
  prompt(h, s) { this.g.hud.prompt(h, s); }
  toast(a, b) { this.g.hud.toast(a, b); }
  checkpoint(x, z, yaw) { this.g.checkpoint(x, z, yaw); }
  music(m) { this.g.audio.music(true, m); }
  combatMusic(on) { this.g.audio.bossMode = false; }
  pip(anim, sec) { const P = this.g.pip; P.play(anim); setTimeout(() => P.play('Idle'), sec * 1000); this.g.audio.pip('happy'); }
  // ---- staged story scenes: letterboxed camera shots the director cuts between
  cine(pos, look, fov = 36, opts = {}) {
    this.g.cine = { pos: pos.clone(), look: look.clone(), fov, cut: opts.cut ?? true, drift: opts.drift ?? null };
    document.body.classList.add('cine');
  }
  cineOff() { this.g.cine = null; document.body.classList.remove('cine'); }
  // a two-hander: over-the-shoulder shots that cut to whoever is speaking
  async talk(lines, A, B, extra = {}) {
    const g = this.g, up = new THREE.Vector3(0, 1, 0);
    const ab = B.clone().sub(A).setY(0).normalize(), right = new THREE.Vector3().crossVectors(ab, up).normalize();
    const shots = {
      onB: [A.clone().addScaledVector(ab, -1.15).addScaledVector(right, 0.75).setY(A.y + 1.78), B.clone().setY(B.y + 1.45), 32],
      onA: [B.clone().addScaledVector(ab, 1.15).addScaledVector(right, -0.7).setY(B.y + 1.7), A.clone().setY(A.y + 1.55), 32],
      pip: [A.clone().addScaledVector(ab, 1.6).addScaledVector(right, -1.9).setY(A.y + 1.85), A.clone().addScaledVector(right, -0.85).setY(A.y + 1.75), 30],
      ...extra,
    };
    let last = null;
    const set = (who) => {
      const k = who === 'kael' ? 'onA' : who === 'pip' ? 'pip' : shots[who] ? who : 'onB';
      if (k === last) return; last = k;
      const s = shots[k];
      this.cine(s[0], s[1], s[2], { drift: right.clone().multiplyScalar(k === 'onA' ? -0.03 : 0.03) });
    };
    g.lockControls = true;
    set(lines[0][0]);
    await g.hud.say(lines, (who, text) => { set(who); if (who === 'pip') g.audio.pip(/worr|unhappy|guilty|frighten/.test(text) ? 'worry' : 'happy'); });
    if (this.dead) throw 'abort';
  }
  actor(kind, x, z, yaw, anim = 'Idle') {
    const g = this.g;
    const v = character(kind);
    v.obj.position.set(x, g.world.ground(x, z), z);
    v.obj.rotation.y = yaw;
    const a = v.actions[anim]; a.setLoop(THREE.LoopRepeat); a.play();
    g.scene.add(v.obj);
    g.villagers.push(v);
    return v;
  }
  // Dusthaven square: a Legion sergeant has Old Maro on his knees, asking about the child
  async standoff() {
    const g = this.g, P = g.player;
    const maro = this.actor('villager', -0.8, 151, Math.PI / 2, 'Gesture');
    maro.obj.scale.setScalar(0.97);
    const [sarge, ga, gb] = this.spawn([['warden', 1.5, 151.4], ['grunt', -6, 157], ['grunt', 7.5, 156.5]]);
    sarge.hold = -Math.PI / 2; ga.hold = Math.atan2(5, -6); gb.hold = Math.atan2(-7, -5.5);
    sarge.tag = 'sarge';
    g.lockControls = true;
    // Kael steps up to the edge of the square, ten metres out
    const S = sarge.pos, M = maro.obj.position, mid = S.clone().lerp(M, 0.5);
    P.spawn(new THREE.Vector3(mid.x - 1.5, 0, mid.z - 10), Math.atan2(1.5, 10));
    P.vel?.set(0, 0, 0);
    P.camYaw = Math.atan2(mid.x - P.pos.x, mid.z - P.pos.z); P.camPitch = 0.02;
    const fw = new THREE.Vector3(Math.sin(P.camYaw), 0, Math.cos(P.camYaw)), rt = new THREE.Vector3(-fw.z, 0, fw.x);
    g.pip.place(P.pos.clone().addScaledVector(fw, -1.2).addScaledVector(rt, 0.9).setY(P.pos.y + 1.7));
    const sm = S.clone().sub(M).setY(0).normalize(), side = new THREE.Vector3(-sm.z, 0, sm.x);
    if (side.dot(fw) > 0) side.negate(); // the side facing Kael
    // wide: low behind Kael, the hostage framed beyond him
    this.cine(P.pos.clone().addScaledVector(fw, -2.8).addScaledVector(rt, -1.1).setY(P.pos.y + 1.35), mid.clone().setY(mid.y + 1.2), 34, { drift: fw.clone().multiplyScalar(0.25) });
    await this.g.hud.say([['sarge', 'The child, old man. The one that floats. Where is it?']]);
    // over the sergeant's shoulder onto Maro
    this.cine(S.clone().addScaledVector(sm, 1.1).addScaledVector(side, 0.75).setY(S.y + 1.75), M.clone().setY(M.y + 1.35), 32, { drift: side.clone().multiplyScalar(0.04) });
    await this.g.hud.say([['maro', 'There is no child here. Only dust, and old men.']]);
    // low, from beside Maro, up at the sergeant
    this.cine(M.clone().addScaledVector(sm, -0.9).addScaledVector(side, 1.0).setY(M.y + 1.05), S.clone().setY(S.y + 1.65), 30);
    await this.g.hud.say([['sarge', 'Then you are no use to me.']]);
    const back = fw;
    g.hud.say([['kael', 'Hey.']]);
    await this.wait(1.4);
    if (this.dead) throw 'abort';
    // quickdraw: control comes back in slow motion, Kael already turned toward the gun
    P.camYaw = Math.atan2(S.x - P.pos.x, S.z - P.pos.z) - 0.06; P.camPitch = 0.0;
    this.cineOff();
    g.lockControls = false;
    g.slowT = 3.2;
    this.prompt('<b>QUICKDRAW</b> — shoot the sergeant', 3);
    const t0 = performance.now();
    await this.until(() => !sarge.alive || performance.now() - t0 > 3200);
    if (sarge.alive) {
      // too slow: Pip doesn't wait
      g.pip.setLook(S, 2);
      g.pip.play('Pulse', 0.1); g.audio.pulse();
      g.fx.flash(S.clone().setY(S.y + 1.2), 0x66ffe8, 60, 0.4, 16);
      sarge.target.hit(999, S.clone().setY(S.y + 1.2), S.clone().sub(P.pos).setY(0.3).normalize(), { splash: true, team: 'player' });
    } else g.hud.feed?.('QUICKDRAW', 'combo');
    g.slowT = 0;
    ga.hold = null; gb.hold = null; ga.alert(); gb.alert();
    maro.actions.Gesture.fadeOut(0.4); maro.actions.Idle.reset().fadeIn(0.4).play();
    this.maro = maro;
    return [ga, gb];
  }
  // a warden's grenade puts Kael on the ground, and Pip stops hiding what he is
  async pipSaves() {
    const g = this.g, P = g.player;
    const f = new THREE.Vector3(Math.sin(P.camYaw), 0, Math.cos(P.camYaw));
    const at = P.pos.clone().addScaledVector(f, 1.6).add(new THREE.Vector3(f.z * 1.2, 0, -f.x * 1.2));
    g.fx.explosion(at, 1.1); g.audio.explosion(2, 1.2);
    g.fx.shake = Math.max(g.fx.shake, 0.9);
    P.armor = 0; P.hp = Math.min(P.hp, 26);
    P.knock?.add(f.clone().multiplyScalar(-7));
    g.slowT = 2.2;
    g.pip.shield(7);
    this.say([['kael', 'Pip...?'], ['pip', '*fierce chirp*']], false);
    let t = 0;
    await this.until((dt) => (t += dt) > 1.4);
    // the field bursts: everything within twenty metres goes flat
    g.pip.ringT = 0; g.pip.ring.position.copy(g.pip.pos);
    g.audio.pulse(); g.fx.flash(g.pip.pos, 0x66ffe8, 120, 0.6, 30); g.fx.shake = 0.6;
    for (const tg of g.world.targets) {
      if (!tg.alive || tg.team !== 'enemy' || !tg.owner?.pulse) continue;
      const d = tg.pos.distanceTo(P.pos);
      if (d < 22) tg.owner.pulse(tg.pos.clone().sub(P.pos).setY(0).normalize(), d);
    }
    P.cd.pulse = 0;
  }
  villagersCheer() {
    for (const v of this.g.villagers) {
      const a = v.actions.Gesture; a.reset().setLoop(THREE.LoopRepeat).play(); v.actions.Idle.crossFadeTo(a, 0.4, false);
      // turn to Kael
      const P = this.g.player.pos; v.obj.rotation.y = Math.atan2(P.x - v.obj.position.x, P.z - v.obj.position.z);
    }
  }
  generators() {
    const g = this.g;
    g.gens = g.def.generators.map(([x, z]) => new Generator(g, x, z));
    return g.gens;
  }
  async bossIntro() {
    const g = this.g;
    // the hangar door slides up, the Ravager walks out
    g.lockControls = true;
    const door = g.door;
    const y0 = door.position.y;
    g.boss = new Walker(g, 0, 96, Math.PI);
    g.audio.clank(1); g.audio.explosion(40, 0.6);
    await this.until((dt) => { door.position.y -= dt * 3.2; if (Math.random() < 0.3) g.fx.puff(door.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, -door.position.y + y0 + 0.5, -2)), 2, [0.45, 0.32, 0.24], 1.2, 0.4); return door.position.y < y0 - 13.5; });
    g.world.cols.filter((c) => Math.abs(c.z - door.position.z) < 3 && Math.abs(c.x) < 8).forEach((c) => (c.on = false));
    let t = 0;
    await this.until((dt) => { t += dt; g.boss.pos.z -= dt * 3.2; return t > 5.5; });
    g.boss.active = true;
    g.audio.bossMode = true;
    g.lockControls = false;
  }
  bossDead() { return this.until(() => this.g.boss && !this.g.boss.alive); }
  // Kreel's shuttle drops out of the sky and lifts Pip away in a tractor beam
  async snatch() {
    const g = this.g, P = g.player, pip = g.pip;
    g.lockControls = true;
    if (g.boss) g.boss.active = false;
    g.hud.clearSubs();
    const sh = A.models.lancer.scene.clone(true);
    sh.scale.setScalar(1.6);
    const ahead = new THREE.Vector3(Math.sin(P.camYaw), 0, Math.cos(P.camYaw));
    const over = P.pos.clone().addScaledVector(ahead, 13).add(new THREE.Vector3(ahead.z * 2, -2, -ahead.x * 2));
    const tilt = (dt) => { P.camPitch += (0.42 - P.camPitch) * Math.min(1, dt * 2); };
    pip.obj.position.lerp(over.clone().setY(P.pos.y + 1.6), 0.5);
    sh.position.copy(over).add(new THREE.Vector3(0, 70, 120));
    sh.lookAt(over.clone().setY(over.y + 12));
    g.scene.add(sh);
    g.audio.whoosh(2.0, 120, 1500, 0.6);
    let t = 0;
    await this.until((dt) => { t += dt; tilt(dt); sh.position.lerp(over.clone().setY(over.y + 11), Math.min(1, dt * 1.6)); return t > 2.2; });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.8, 11, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.5, 0.3), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.position.copy(sh.position).add(new THREE.Vector3(0, -5.5, 0));
    g.scene.add(beam);
    const L = new THREE.PointLight(0xff4020, 40, 30, 2); L.position.copy(sh.position).add(new THREE.Vector3(0, -4, 0)); g.scene.add(L);
    this.say([['kael', 'Pip!'], ['kreel', 'The Choir thanks you for the delivery, Ironclad.']], false);
    g.audio.pip('worry');
    pip.play('Pulse');
    const held = pip.update.bind(pip);
    pip.update = (dt) => { pip.mixer.update(dt); pip.obj.position.lerp(sh.position.clone().add(new THREE.Vector3(0, -1, 0)), Math.min(1, dt * 0.7)); pip.obj.rotation.y += dt * 2; };
    t = 0;
    await this.until((dt) => { t += dt; tilt(dt); beam.material.opacity = 0.3 + Math.sin(t * 20) * 0.08; return t > 3.2; });
    g.scene.remove(beam); pip.obj.visible = false; L.intensity = 0;
    t = 0;
    await this.until((dt) => { t += dt; sh.position.add(new THREE.Vector3(0, dt * (10 + t * 30), dt * (5 + t * 20))); return t > 2.5; });
    pip.update = held;
  }
  complete(next) {
    if (this.dead) return;
    this.dead = true;
    const st = this.g.stats;
    this.g.stats = null;
    if (next === null) { this.g.hud.toast('Mission complete', 'Ash Squadron is coming home'); setTimeout(() => this.g.finish(), 5000); return; }
    if (st && st.kills > 0 && !this.g.space) {
      this.g.hud.toast('Chapter complete', `${st.kills} kills &nbsp;·&nbsp; ${st.heads} headshots &nbsp;·&nbsp; best combo x${st.best}${st.blasts ? ` &nbsp;·&nbsp; ${st.blasts} blown away` : ''}`);
      setTimeout(() => this.g.startAt(next), 2600);
    } else this.g.startAt(next);
  }
}

const game = new Game();
game.boot();
