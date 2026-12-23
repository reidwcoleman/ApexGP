import * as THREE from 'three';
import { loadPeople, setPeopleCore, setPeopleRest } from '../people/Humans.ts';
import { chromebook } from '../core/chromebook.ts';
import { Body, CAST } from './folk.ts';
import { Fx } from './fx.ts';
import { Hands } from './hands.ts';
import { Hud, saved, type Options } from './hud.ts';
import { BOOSTS, GUNS, GUN_LIST, KINDS, NIGHT, TWISTS, type FoeId, type GunId } from './kit.ts';
import { PAINTS, Progress } from './progress.ts';
import { PANES } from './level.ts';
import { armMat, asArm, loadArms, LOW, RIM, stuff, U, type Part } from './look.ts';
import { aimDir, idle, Sim, type Drop, type Foe } from './sim.ts';
import { Noise } from './sound.ts';
import type { V3 } from './space.ts';
import type { Stage } from './stage.ts';

type State = 'menu' | 'play' | 'pause' | 'over' | 'won';
const MOUSE: Record<string, string> = { Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyC: 'crouch', KeyF: 'kick', KeyV: 'kick', KeyR: 'reload', KeyG: 'nade', KeyQ: 'slow', KeyE: 'hook' };
const PAD_: Record<string, string> = { Space: 'fire', KeyE: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyC: 'crouch', KeyF: 'kick', KeyV: 'jump', KeyR: 'reload', KeyG: 'nade', KeyQ: 'slow', KeyX: 'sights', KeyZ: 'hook' };

export class Play {
  readonly sim = new Sim(); readonly snd = new Noise(); readonly prog = new Progress();
  hud!: Hud; hands!: Hands; fx!: Fx;
  state: State = 'menu';
  readonly o: Options;
  private readonly bodies: Body[] = [];
  private make!: (k: FoeId) => Body;
  private readonly keys = new Set<string>(); private readonly tapped = new Set<string>(); private mouse = [false, false, false]; private wheel = 0; private sights = false;
  private yaw = Math.PI; private pitch = 0; private onPad = false; private padWas: boolean[] = [];
  private choice = 1; private slideX = 0;
  // the eye
  private fov = 0; private dip = 0; private dipV = 0; private roll = 0; private shake = 0; private bob = 0; private upLeft = 0; private hurtK = 0; private killK = 0; private rushK = 0; private stopK = 0; private slowK = 0; private freeze = 0; private steps = 0;
  private readonly drops = new Map<number, THREE.Group>(); private dropGeo!: (g: Drop['gun']) => THREE.Group;
  private readonly balls = new Map<number, THREE.Mesh>(); private ballGeo!: THREE.BufferGeometry;
  private t = 0; private menuT = 0; private tips = -1; private tipAt = 0; private overAt = 0;
  /** tests hold the clock themselves */ halt = false;
  constructor(readonly stage: Stage) {
    const cb = chromebook();
    this.o = { tier: stage.tier, sens: +saved.get('sens', '1'), vol: +saved.get('vol', '0.8'), music: +saved.get('music', '0.6'), fov: +saved.get('fov', '100'), layout: saved.get('layout', cb ? 'trackpad' : 'mouse') as Options['layout'], hard: +saved.get('hard', '1') };
  }

  async load(step: (f: number) => void) {
    let n = 0; const tick = () => step(Math.min(0.94, ++n / 42));
    setPeopleCore(CAST); setPeopleRest(false);
    const got = <T>(p: Promise<T>) => p.then((v) => { tick(); return v; });
    const [, arms, lite, gear, kit] = await Promise.all([this.stage.load(tick), got(loadArms(LOW.on ? 'arms_low' : 'arms')), got(loadArms(LOW.on ? 'arms_low' : 'arms_lite')), got(loadArms('gear_low')), got(loadPeople())]);
    const st = this.stage, parts = st.parts, mat = armMat(false), guns = new Map([...lite].filter(([k]) => GUN_LIST.includes(k.split('_')[0] as GunId)).map(([k, p]) => [k, p.geo]));
    this.fx = new Fx(this.sim.s, st.extra, (p) => this.snd.click(p, 5200));
    st.scene.add(this.fx.group);
    this.hands = new Hands(new Map([...arms].filter(([k]) => !['helmet', 'vest', 'holster', 'belt'].includes(k)).concat([['katana', asArm(st.extra, 'katana')], ['rocket', asArm(st.extra, 'rocket')]])) as Map<string, Part>, st.scene);
    this.hands.boot(this.boot());
    st.unseen.push(this.hands.root, this.hands.flash, this.fx.group);
    const wear = (c: number) => { const m = armMat(false) as THREE.MeshStandardMaterial; m.color.set(c).multiplyScalar(2.4); return m; };
    const piece = (from: Map<string, Part>, name: string) => [...from].filter(([k]) => k.split('/')[0] === name).map(([k, p]) => [p.geo, stuff(k.split('/')[1], true)] as [THREE.BufferGeometry, THREE.Material]);
    const knife = piece(st.extra, 'katana'), jar = piece(parts, 'bottle0'), plate = piece(st.extra, 'shield');
    const dress = arms.has('vest') ? arms : lite;
    this.make = (k) => { const b = new Body(kit, k, KINDS[k].size, guns, mat, k === 'barman' ? jar : knife, k === 'shield' ? plate : null, dress, this.sim.s, st.scene, wear); this.bodies.push(b); return b; };
    for (const [k, c] of (LOW.on ? [['suit', 4], ['gunner', 3], ['blade', 3], ['breacher', 1], ['sniper', 1], ['bruiser', 1], ['shield', 1], ['barman', 1], ['broker', 1]] : [['suit', 7], ['gunner', 6], ['blade', 5], ['breacher', 3], ['sniper', 2], ['bruiser', 2], ['shield', 3], ['barman', 2], ['broker', 1]]) as [FoeId, number][]) { for (let i = 0; i < c; i++) this.make(k); await new Promise((r) => setTimeout(r)); tick(); }
    const halo = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.75, 0.35), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), ring = new THREE.RingGeometry(0.3, 0.36, 28).rotateX(-Math.PI / 2);
    this.ballGeo = gear.get('frag')!.geo;
    this.dropGeo = (g) => { const o = new THREE.Group(), in_ = new THREE.Group();
      if (g in BOOSTS) { // (a power-up: its shape, in its colour, with a pillar of light over it)
        const c = BOOSTS[g as keyof typeof BOOSTS].c, m = this.tint(g, c); for (const [k, p] of st.extra) { const [n, q] = k.split('/'); if (n === g) in_.add(new THREE.Mesh(p.geo, q === 'boost' ? m : stuff(q, true))); }
        in_.scale.setScalar(1.25); const beam = new THREE.Mesh(this.beam ??= new THREE.CylinderGeometry(0.12, 0.3, 5, 20, 1, true).translate(0, 2.3, 0), this.tint(g + 'b', c, true)), hoop = new THREE.Mesh(ring, this.tint(g + 'b', c, true)); hoop.scale.setScalar(2.2); hoop.position.y = -0.09; o.add(in_, beam, hoop); in_.position.y = 0.75; return o;
      }
      if (g === 'katana' || g === 'rocket') { for (const [k, p] of st.extra) if (k.split('/')[0] === g) in_.add(new THREE.Mesh(p.geo, stuff(k.split('/')[1], true))); in_.position.y = 0.4; in_.rotation.z = g === 'katana' ? 0.5 : 0.25; const q = new THREE.Mesh(ring, halo); q.position.y = -0.09; q.scale.setScalar(1.6); o.add(in_, q); return o; }
      if (g === 'nade') { const m = new THREE.Mesh(this.ballGeo, mat); m.scale.setScalar(1.8); in_.add(m); } else for (const [k, geo] of guns) if (k.split('_')[0] === g) { const m = new THREE.Mesh(geo, mat); m.position.z = -0.12; in_.add(m); } in_.position.y = 0.35; in_.rotation.z = 0.25; const r = new THREE.Mesh(ring, halo); r.position.y = -0.09; o.add(in_, r); return o; };
    this.snd.small = LOW.on; this.snd.volume = this.o.vol;
    this.snd.clear = (a, b) => this.sim.s.clear(a, b);
    this.hud = new Hud({ play: () => this.begin(), again: () => this.begin(), resume: () => this.resume(), menu: () => this.home(), onward: () => { this.state = 'play'; this.hud.show(true); this.lock(); }, pick: (i) => this.take(i), set: (k, v) => this.set(k, v), wear: (k, v) => { if (k === 'gun') this.prog.gun = v as GunId; else this.prog.paint = v; this.prog.save(); this.wear(); } }, this.prog);
    this.wear();
    st.onThunder = (k) => { if (this.state === 'play') this.snd.thunder(k); };
    this.hud.layout = this.o.layout;
    this.hud.onBeat = (k) => { if (this.state === 'play' && k > 0.5) this.snd.heart(1); };
    this.listen();
    this.home();
    // everything drawn once out of sight, so nothing is made in the middle of a fight
    for (const b of this.bodies) b.p.root.visible = b.gun.visible = true;
    this.hands.root.visible = true; const shown = [...GUN_LIST, 'nade' as const, ...(Object.keys(BOOSTS) as (keyof typeof BOOSTS)[])].map((g) => this.dropGeo(g)); st.scene.add(...shown); st.dusk(false);
    this.place(0); await st.r.compileAsync(st.scene, st.cam); st.render();
    for (const q of shown) q.removeFromParent();
    for (const b of this.bodies) b.hide();
    step(1);
    let last = performance.now();
    const go = (now: number) => { requestAnimationFrame(go); const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; if (!this.halt) this.frame(dt); };
    requestAnimationFrame(go);
  }
  private beam: THREE.BufferGeometry | null = null; private readonly tints = new Map<string, THREE.Material>();
  private tint(k: string, c: [number, number, number], soft = false) { let m = this.tints.get(k); if (!m) { m = soft ? new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(...c) } }, vertexShader: 'varying float h, e; void main() { h = position.y / 4.8; vec4 v = modelViewMatrix * vec4( position, 1.0 ); vec3 n = normalize( normalMatrix * normal ); e = abs( dot( n, normalize( - v.xyz ) ) ); gl_Position = projectionMatrix * v; }', fragmentShader: 'varying float h, e; uniform vec3 c; void main() { float k = pow( clamp( 1.0 - h, 0.0, 1.0 ), 2.2 ) * smoothstep( 0.0, 0.9, e ) * 0.42; gl_FragColor = vec4( c * k, 1.0 ); }' }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(1.5) }); this.tints.set(k, m); } return m; }
  private wear() { const c = PAINTS[this.prog.paint]?.c; (this.hands.paint as THREE.MeshStandardMaterial).color.setRGB(...(c ?? [1, 1, 1]) as [number, number, number]); }
  /** a boot and the end of a trouser leg, for the kick */
  private boot(): Part {
    // (the sole faces away, the toes are up, and the leg comes back and down from the heel)
    const print = (k: number) => { const o = new THREE.Shape(), P = [[0.036, -0.1], [0.04, -0.06], [0.034, 0.0], [0.05, 0.09], [0.047, 0.15], [0.024, 0.19]].map(([x, y]) => [x * k, y * k]); o.moveTo(0, -0.118 * k); o.splineThru([...P, [0, 0.2 * k], ...P.map(([x, y]) => [-x * 0.94, y]).reverse(), [0, -0.118 * k]].map(([x, y]) => new THREE.Vector2(x, y))); return o; };
    const solid = (k: number, d: number, bev: number) => new THREE.ExtrudeGeometry(print(k), { depth: d, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 4, curveSegments: 5 });
    const sole = solid(1.06, 0.018, 0.006).translate(0, 0, -0.03), top = solid(0.86, 0.034, 0.02).translate(0, 0, 0.004), welt = solid(1.0, 0.006, 0.004).translate(0, 0, -0.006);
    const ankle = new THREE.CylinderGeometry(0.047, 0.05, 0.17, 18).rotateX(Math.PI / 2).translate(0, -0.055, 0.11), leg = new THREE.CylinderGeometry(0.068, 0.108, 0.66, 20, 1).rotateX(-Math.PI / 2).rotateZ(Math.PI).translate(0, -0.062, 0.46), cuff = new THREE.TorusGeometry(0.067, 0.008, 8, 22).translate(0, -0.062, 0.135);
    const laces = [0.0, 0.028, 0.056].map((y) => new THREE.CapsuleGeometry(0.0042, 0.05, 3, 6).rotateZ(Math.PI / 2 + (y - 0.028) * 4).translate(0, 0.02 + y, 0.062 - y * 0.1));
    const paint = (q: THREE.BufferGeometry, c: number[], r: number) => { const n = q.attributes.position.count, u = q.index ? q.toNonIndexed() : q.clone(), m = u.attributes.position.count; void n; u.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m * 3).map((_, i) => c[i % 3]), 3)); u.setAttribute('rm', new THREE.BufferAttribute(new Float32Array(m * 4).map((_, i) => [r, 0, 0, 0][i % 4]), 4)); u.deleteAttribute('uv'); return u; };
    const l = [paint(sole, [0.2, 0.12, 0.06], 0.8), paint(welt, [0.09, 0.05, 0.025], 0.7), paint(top, [0.016, 0.012, 0.011], 0.32), paint(ankle, [0.016, 0.012, 0.011], 0.36), paint(leg, [0.045, 0.05, 0.075], 0.95), paint(cuff, [0.04, 0.045, 0.068], 0.95), ...laces.map((q) => paint(q, [0.25, 0.2, 0.16], 0.9))], out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color', 'rm']) { const s = l[0].getAttribute(k).itemSize, all = l.flatMap((q) => Array.from(q.getAttribute(k).array)); out.setAttribute(k, new THREE.BufferAttribute(new Float32Array(all), s)); }
    return { geo: out.rotateX(0.3).rotateY(0.42).rotateZ(0.16), lo: new THREE.Vector3(), hi: new THREE.Vector3() };
  }

  // -------------------------------------------------------------------------------- hands on it
  private set(k: keyof Options, v: number | string) {
    if (k === 'tier') { saved.set('tier', String(v)); const was = LOW.on; if ((Number(v) === 0) !== was) { location.reload(); return; } this.stage.tier = Number(v); this.stage.quality(); }
    (this.o as unknown as Record<string, unknown>)[k] = v; saved.set(k, String(v));
    if (k === 'vol') this.snd.setVolume(Number(v));
    if (k === 'music' && this.snd.music) this.snd.music.volume = Number(v);
    if (k === 'layout') this.hud.layout = v as 'mouse';
  }
  private lock() { const c = this.stage.r.domElement; if (document.pointerLockElement === c) return; try { const p = c.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* it plays without */ } }
  private listen() {
    const c = this.stage.r.domElement;
    addEventListener('keydown', (e) => {
      if (this.state === 'play' && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyF', 'KeyG', 'Quote', 'Slash'].includes(e.code) && !e.metaKey && !e.ctrlKey) e.preventDefault();
      if (e.repeat) return;
      this.onPad = false; this.hud.layout = this.o.layout;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (this.state === 'play') this.pause(); else if (this.state === 'pause' && e.code === 'KeyP') this.resume(); return; }
      this.keys.add(e.code);
      const a = (this.o.layout === 'trackpad' ? PAD_ : MOUSE)[e.code]; if (a) this.tapped.add(a);
      if (a === 'sights') this.sights = !this.sights;
      const d = /^Digit([1-7])$/.exec(e.code); if (d) { if (this.sim.phase === 'pick') this.take(+d[1] - 1); else this.tapped.add('gun' + d[1]); }
      if (this.sim.phase === 'pick' && this.state === 'play') { if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.choice = Math.max(0, this.choice - 1); if (e.code === 'ArrowRight' || e.code === 'KeyD') this.choice = Math.min(2, this.choice + 1); if (e.code === 'Enter') this.take(this.choice); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse = [false, false, false]; if (this.state === 'play') this.pause(); });
    addEventListener('mousedown', (e) => { if (this.state !== 'play') return; if ((e.target as HTMLElement).closest?.('.cards button')) return; this.lock(); this.onPad = false; if (this.sim.phase === 'pick') { if (this.t - this.pickAt > 0.45) this.take(this.choice); return; } this.mouse[e.button] = true; });
    addEventListener('mouseup', (e) => (this.mouse[e.button] = false));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (this.state === 'play') this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('mousemove', (e) => {
      if (this.state !== 'play' || document.pointerLockElement !== c) return;
      // (a browser now and then hands over one wild jump: left out)
      if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;
      if (this.sim.phase === 'pick') { this.slideX = Math.max(-240, Math.min(240, this.slideX + e.movementX)); this.choice = this.slideX < -90 ? 0 : this.slideX > 90 ? 2 : 1; return; }
      this.turn(e.movementX * 0.0021, e.movementY * 0.0021);
    });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== c && this.state === 'play' && !this.onPad) this.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });
  }
  private turn(x: number, y: number) { const k = this.o.sens * (1 + (Math.tan((GUNS[this.sim.p.held].zoom * Math.PI) / 360) / Math.tan(this.base() * Math.PI / 360) - 1) * this.sim.p.aiming); this.yaw -= x * k; this.pitch = Math.max(-1.52, Math.min(1.52, this.pitch - y * k)); }
  private input(dt: number) {
    const i = idle(), K = this.keys, T = this.tapped, l = this.o.layout === 'trackpad' ? PAD_ : MOUSE, down = (a: string) => Object.entries(l).some(([k, v]) => v === a && K.has(k));
    i.x = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0); i.z = (K.has('KeyS') ? 1 : 0) - (K.has('KeyW') ? 1 : 0);
    const ax = (K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0), ay = (K.has('ArrowDown') ? 1 : 0) - (K.has('ArrowUp') ? 1 : 0);
    if (ax || ay) this.turn(ax * dt * 2.7, ay * dt * 1.8);
    i.jump = T.has('jump'); i.jumpHeld = down('jump'); i.dash = T.has('dash'); i.crouch = down('crouch'); i.kick = T.has('kick'); i.reload = T.has('reload'); i.nade = T.has('nade'); i.slow = T.has('slow');
    i.fire = this.mouse[0] || down('fire') || T.has('fire'); i.aim = this.mouse[2] || this.sights;
    i.hook = T.has('hook'); i.hooking = down('hook');
    if (this.wheel) i.next = Math.sign(this.wheel);
    for (let n = 1; n <= 7; n++) if (T.has('gun' + n)) i.gun = GUN_LIST[n - 1];
    i.help = this.o.layout === 'trackpad' ? 0.7 : 0;
    // ---- a gamepad
    const g = navigator.getGamepads?.().find((q) => q && q.mapping === 'standard');
    if (g) {
      const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), b = g.buttons.map((q) => q.value > 0.35), hit = (n: number) => b[n] && !this.padWas[n];
      if (b.some(Boolean) || g.axes.some((v) => Math.abs(v) > 0.4)) { this.onPad = true; this.hud.layout = 'pad'; }
      if (this.onPad) {
        i.x = dz(g.axes[0]) || i.x; i.z = dz(g.axes[1]) || i.z;
        const x = dz(g.axes[2]), y = dz(g.axes[3]), near = this.near() ? 0.55 : 1; this.turn(Math.sign(x) * Math.abs(x) ** 1.7 * dt * 4.1 * near, Math.sign(y) * Math.abs(y) ** 1.7 * dt * 2.7 * near);
        i.jump ||= hit(0); i.jumpHeld ||= b[0]; i.crouch ||= b[1]; i.reload ||= hit(2); i.slow ||= hit(3); i.dash ||= hit(4); i.hook ||= hit(5); i.hooking ||= b[5]; i.kick ||= hit(11); i.aim ||= b[6]; i.fire ||= b[7]; i.nade ||= hit(12); if (hit(15)) i.next = 1; if (hit(14)) i.next = -1; i.help = 1;
        if (this.sim.phase === 'pick') { if (hit(14)) this.choice = Math.max(0, this.choice - 1); if (hit(15)) this.choice = Math.min(2, this.choice + 1); if (hit(0)) this.take(this.choice); i.jump = false; }
        if (hit(9)) this.pause();
      }
      this.padWas = b;
    }
    T.clear(); this.wheel = 0;
    i.yaw = this.yaw; i.pitch = this.pitch;
    return i;
  }
  /** is somebody close to the middle of the sights? (a stick slows over them) */
  private near() { const d = aimDir(this.yaw, this.pitch), e = this.sim.eye(); return this.sim.foes.some((f) => { const x = f.x - e.x, y = f.y + 1.2 - e.y, z = f.z - e.z, l = Math.hypot(x, y, z); return f.alive && (x * d.x + y * d.y + z * d.z) / l > 1 - 0.5 * (0.7 / l) ** 2 - 0.0008; }); }

  // -------------------------------------------------------------------------------- beginnings and ends
  home() { this.state = 'menu'; this.wipe(); this.sim.reset(); document.exitPointerLock?.(); this.hands?.show(false); this.hud.menu(this.o, +saved.get('best', '0'), +saved.get('bestWave', '0')); }
  private wipe() { for (const b of this.bodies) b.hide(); for (const d of this.drops.values()) d.removeFromParent(); this.drops.clear(); for (const d of this.balls.values()) d.removeFromParent(); this.balls.clear(); this.fx?.clear(); this.stage.mend(); this.snd.rotor(0, 0); }
  begin(wave = 0) {
    this.snd.begin(); if (this.snd.music) this.snd.music.volume = this.o.music;
    this.wipe(); this.sim.reset(); this.sim.easy = [0.68, 1, 1.25][this.o.hard];
    this.yaw = 0; this.pitch = 0; this.sights = false; this.keys.clear(); this.tapped.clear(); this.mouse = [false, false, false];
    this.hurtK = this.stopK = this.slowK = this.shake = 0;
    this.state = 'play'; this.hud.show(true); this.hands.show(true); this.lock();
    this.tips = saved.get('met2', '0') === '1' ? 99 : 0; this.tipAt = 3.4;
    this.stage.dusk(false); this.sim.tally.hard = this.o.hard; this.checkT = 1;
    const P = this.prog; if (wave || !this.sim.equip({ gun: P.gun, nades: P.has('nades'), dash: P.has('dash'), rage: P.has('rage'), perk: P.has('perk') })) this.sim.start(wave);
  }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; document.exitPointerLock?.(); this.hud.pause(this.o); }
  resume() { this.state = 'play'; this.hud.show(true); this.lock(); }
  private pickAt = 0; private checkT = 1; private darkK = 0; private row = 0; private rowT = 0;
  /** has this run finished any contract? */
  private contracts() { this.sim.tally.score = this.sim.score; for (const c of this.prog.check(this.sim.tally)) { this.hud.toast(`Contract: ${c.name}`, c.says + ', from now on'); this.snd.done(); } }
  private take(i: number) { const s = this.sim; if (s.phase !== 'pick' || !s.offer[i]) return; s.take(s.offer[i]); this.hud.pick([], () => 0, 0); this.mouse[0] = false; }

  // -------------------------------------------------------------------------------- a frame
  private base() { const a = this.stage.cam.aspect; return (2 * Math.atan(Math.tan((this.o.fov * Math.PI) / 360) / Math.max(a, 1.2)) * 180) / Math.PI; }
  frame(dt: number) {
    this.t += dt; U.time.value += dt * this.sim.pace;
    const s = this.sim, on = this.state === 'play' || this.state === 'over';
    let wdt = 0;
    if (this.state === 'play' || (this.state === 'over')) {
      this.freeze -= dt;
      const real = this.freeze > 0 ? dt * 0.18 : dt, i = this.state === 'play' ? this.input(dt) : idle();
      i.yaw = this.yaw; i.pitch = this.pitch;
      const n = real > 0.022 ? 2 : 1;
      for (let k = 0; k < n; k++) { s.step(real / n, i); this.heard(); Object.assign(i, { jump: false, dash: false, kick: false, reload: false, nade: false, slow: false, hook: false, next: 0, gun: null }); }
      wdt = real * s.pace;
      if (s.p.up || s.p.side) { this.pitch = Math.min(1.52, this.pitch + s.p.up * 0.75); this.yaw += s.p.side * 0.8; this.upLeft += s.p.up * 0.5; s.p.up = s.p.side = 0; }
      if (this.upLeft > 0) { const d = this.upLeft * (1 - Math.exp(-dt * 9)); this.pitch -= d; this.upLeft -= d; }
    } else { this.tapped.clear(); this.menuT += dt; }
    this.folk(wdt); this.lying(wdt); this.things(wdt);
    if (on) this.place(dt); else if (this.state !== 'pause') this.stroll();
    const lasers = s.foes.filter((f) => f.kind === 'sniper' && f.wind > 0).map((f) => ({ a: { x: f.x - Math.sin(f.yaw) * 0.7, y: f.y + 1.44, z: f.z - Math.cos(f.yaw) * 0.7 }, b: f.aimAt, hot: f.wind < 0.3 }));
    if (s.ship && s.ship.mode === 'wind') { const S = s.ship; lasers.unshift({ a: { x: S.x + Math.sin(S.yaw) * 2.6, y: S.y + 0.5, z: S.z + Math.cos(S.yaw) * 2.6 }, b: S.aim, hot: S.wait < 0.35 }); }
    this.fx.update(wdt || (this.state === 'menu' ? dt : 0), s.shots, lasers, this.stage.cam.position, s.marks, s.fires);
    if (s.ship && wdt) { const S = s.ship, q = S.hp / S.max; if (S.dead >= 0 ? true : q < 0.5 && Math.random() < 0.35) this.fx.plume({ x: S.x + (Math.random() - 0.5), y: S.y + 2.2, z: S.z + (Math.random() - 0.5) }, S.dead >= 0 ? 2 : q < 0.25 ? 1 : 0); }
    // the hook's line, out of the left hand
    { const h = s.p.hook, c = this.stage.cam, m = c.matrixWorld.elements; this.fx.line_(h && on ? { x: c.position.x - m[0] * 0.42 - m[4] * 0.5 - m[8] * 0.4, y: c.position.y - m[1] * 0.42 - m[5] * 0.5 - m[9] * 0.4, z: c.position.z - m[2] * 0.42 - m[6] * 0.5 - m[10] * 0.4 } : null, h, dt); }
    // the lights cut: the torch on the gun comes on
    this.darkK += ((s.twist === 'dark' && s.phase === 'fight' && on ? 1 : 0) - this.darkK) * (1 - Math.exp(-dt * 3)); { const x = U.night.value * (LOW.on ? 0.8 : 0.35); U.dark.value = this.darkK * (1 + x) - x; } U.torchK.value = this.darkK;
    { const c = this.stage.cam; U.torchP.value.copy(c.position); c.getWorldDirection(U.torchD.value); }
    this.hands.twin = s.has('twins') > 0;
    this.stage.update(wdt || (this.state === 'menu' ? dt : 0), s);
    // ---- the sound of it
    const p = s.p, e = this.stage.cam.position; this.snd.listen({ x: e.x, y: e.y, z: e.z }, this.yaw);
    const lvl = this.state === 'menu' ? 0 : s.phase === 'fight' ? Math.max(1.2 + s.wave * 0.12, 1 + s.pulse, s.foes.some((f) => f.kind === 'broker') ? 4.2 : 0) : s.phase === 'dead' ? 0 : 1.2;
    U.beat.value = this.snd.music?.update(dt, { level: lvl, pace: this.state === 'play' ? 0.45 + 0.55 * s.pace : 1, stop: p.arrest > 0 && this.state === 'play', dull: Math.max(p.slow ? 0.62 : 0, this.state === 'pause' || s.phase === 'pick' ? 0.8 : 0, s.phase === 'dead' ? 0.9 : 0), quiet: this.state === 'pause' ? 0.5 : 1 }) ?? 0;
    { const q = e; this.snd.rain(this.stage.night && on ? (Math.abs(q.x) < 13 && Math.abs(q.z) < 9 && q.y < 4.6 ? 0.35 : 1) : 0); }
    if ((s.heliT >= 0 || s.ship) && on) { const h = this.stage.heliAt, x = h.x - e.x, z = h.z - e.z, l = Math.hypot(x, h.y - e.y, z); this.snd.rotor(Math.min(1, 16 / l) * (this.state === 'play' ? 1 : 0.3), Math.max(-0.8, Math.min(0.8, (x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) / l))); } else this.snd.rotor(0, 0);
    // ---- the heart, on the picture
    const f = this.stage.film, ease = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-dt * k));
    this.stopK = ease(this.stopK, (p.arrest > 0 || s.phase === 'dead') && on ? 1 : 0, 6); this.slowK = ease(this.slowK, p.slow && on ? 1 : 0, 9); this.hurtK = Math.max(0, this.hurtK - dt * 2.2); this.killK = Math.max(0, this.killK - dt * 5); this.rushK = ease(this.rushK, p.dashT > 0 ? 1 : Math.max(0, Math.hypot(p.vx, p.vz) - 10) * 0.06, 12);
    f.set('stop', this.stopK); f.set('slow', this.slowK); f.set('hurt', Math.min(1, this.hurtK)); f.set('kill', this.killK); f.set('rush', on ? this.rushK : 0); f.set('weak', on && p.heart < 30 && p.arrest <= 0 ? (1 - p.heart / 30) * (0.6 + 0.4 * U.beat.value) : 0); RIM.value = 1 + this.slowK * 1.5 + this.darkK * 3.5 + U.night.value * (LOW.on ? 3 : 1.1);
    if (LOW.on) { const c = this.stage.r.domElement, w = this.stopK > 0.5 ? 'grayscale(1) contrast(1.15)' : this.slowK > 0.5 ? 'saturate(.55) hue-rotate(-8deg)' : ''; if (c.style.filter !== w) c.style.filter = w; }
    this.stage.render();
    if (this.state === 'play') {
      const g = GUNS[p.held]; this.hud.update(dt, s, (g.hip * (1 - p.aiming) + g.aim * p.aiming) * (g.pellets > 1 ? 1 : 1 + p.bloom * 0.8), this.stage.cam.fov);
      this.prompt(); if ((this.checkT -= dt) < 0) { this.checkT = 1; this.contracts(); } this.rowT -= dt;
      if (s.phase === 'pick') this.hud.pick(s.offer, (q) => s.has(q), this.choice);
      if (this.tips < 8 && s.phase === 'fight' && (this.tipAt -= dt) < 0) { this.hud.hint(this.tips++); this.tipAt = 6.5; if (this.tips >= 8) saved.set('met2', '1'); }
    }
    if (this.state === 'over' && this.overAt > 0 && (this.overAt -= dt) <= 0) { this.contracts(); const best = +saved.get('best', '0'), rec = s.score > best; if (rec) { saved.set('best', String(s.score)); saved.set('bestWave', String(s.wave + 1)); } document.exitPointerLock?.(); this.hud.over(this.o, s, rec && best > 0); }
  }
  /** the menu's own view: slowly round the roof, past the sign */
  private stroll() {
    const c = this.stage.cam, a = 0.62 + Math.sin(this.menuT * 0.045) * 0.42, r = 27 + Math.sin(this.menuT * 0.07) * 3;
    c.position.set(Math.sin(a) * r * -0.86, 3.6 + Math.sin(this.menuT * 0.06) * 1.1, Math.cos(a) * r * 0.8); c.up.set(0, 1, 0); c.lookAt(-7.5, 4.2, 2); c.fov = 50; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  private place(dt: number) {
    const p = this.sim.p, c = this.stage.cam, e = this.sim.eye(), sp = Math.hypot(p.vx, p.vz), side = p.vx * Math.cos(this.yaw) - p.vz * Math.sin(this.yaw);
    this.dipV += (-this.dip * 190 - this.dipV * 19) * dt; this.dip += this.dipV * dt;
    if (p.grounded && p.slide <= 0 && sp > 1) { const was = Math.floor(this.steps); this.steps += dt * this.sim.own * sp * 0.29; if (Math.floor(this.steps) !== was) this.snd.step(null, 0.8, p.wet ? 'cloth' : 'stone'); }
    this.bob += ((p.grounded && p.slide <= 0 ? Math.min(1, sp / 8) : 0) - this.bob) * (1 - Math.exp(-dt * 9));
    const wall = p.wall > 0 && !p.grounded ? (p.wx * Math.cos(this.yaw) - p.wz * Math.sin(this.yaw)) * -0.11 : 0, dead = this.sim.phase === 'dead' ? 1 : 0;
    this.roll += ((p.slide > 0 ? 0.055 : 0) - side * 0.0032 + wall + dead * 0.6 - this.roll) * (1 - Math.exp(-dt * 9));
    this.shake = Math.max(0, this.shake - dt * 1.7);
    const k = this.shake * this.shake, t = this.t * 31, B = this.steps * Math.PI;
    c.position.set(e.x, e.y + this.dip + Math.abs(Math.sin(B)) * 0.035 * this.bob * (1 - p.aiming * 0.8) - dead * Math.min(1.2, (1.6 - this.overAt) * 1.4), e.z);
    c.rotation.set(this.pitch + Math.sin(t * 1.1) * 0.03 * k, this.yaw + Math.sin(t * 1.37 + 2) * 0.03 * k, this.roll + Math.cos(B) * 0.004 * this.bob + Math.sin(t * 0.9 + 4) * 0.045 * k, 'YXZ');
    const base = this.base(), g = GUNS[p.held], fast = Math.min(9, Math.max(0, sp - 8.6) * 1.1) + (p.dashT > 0 ? 6 : 0) + this.slowK * 5;
    const want = (base + fast) * (1 - p.aiming) + Math.min(base, g.zoom) * p.aiming;
    this.fov = this.fov ? this.fov + (want - this.fov) * (1 - Math.exp(-dt * 14)) : want;
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
    if (this.state === 'play' || this.state === 'menu') this.hands.update(dt * (this.state === 'menu' ? 1 : Math.max(0.35, this.sim.own)), p, c, { aim: 0 });
    if (dead) this.hands.show(false);
  }

  /** the key over whoever is ready to be finished, if they are near enough */
  private prompt() {
    const s = this.sim, p = s.p, c = this.stage.cam; let best: Foe | null = null, l = 7.5;
    if (!p.shock) for (const f of s.foes) if (f.alive && f.dazed > 0) { const d = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z); if (d < l) { l = d; best = f; } }
    if (!best) return this.hud.fin(null);
    const v = this.v.set(best.x, best.y + 1.5, best.z).project(c); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return this.hud.fin(null);
    this.hud.fin((v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight);
  }
  // -------------------------------------------------------------------------------- the people
  private body(id: number) { return this.bodies.find((b) => b.id === id); }
  private folk(dt: number) {
    if (!dt) return;
    for (const f of this.sim.foes) { let b = this.body(f.id); if (!b) { b = this.cast(f); } b.update(dt, f, this.stage.cam, this.sim.t); }
  }
  private cast(f: Foe): Body {
    let b = this.bodies.find((q) => q.free && q.kind === f.kind);
    if (!b) { const lying = this.bodies.filter((q) => q.kind === f.kind && q.limp).sort((x, y) => y.limpT - x.limpT)[0]; if (lying) { lying.hide(); b = lying; } else b = this.make(f.kind); }
    b.take(f);
    return b;
  }
  private lying(dt: number) { if (dt) for (const b of this.bodies) if (b.limp) b.lie(dt); }
  private readonly v = new THREE.Vector3();
  private things(dt: number) {
    const s = this.sim, seen = new Set<number>();
    for (const d of s.drops) { seen.add(d.id); let g = this.drops.get(d.id); if (!g) { g = this.dropGeo(d.gun); this.drops.set(d.id, g); this.stage.scene.add(g); } g.position.set(d.x, d.y, d.z); g.children[0].rotation.y += dt * 2; g.children[0].position.y = 0.35 + Math.sin(s.t * 3 + d.id) * 0.05; g.visible = d.t > 4 || Math.sin(d.t * 14) > -0.3; }
    for (const [id, g] of this.drops) if (!seen.has(id)) { g.removeFromParent(); this.drops.delete(id); }
    seen.clear();
    for (const n of s.nades) { seen.add(n.id); let m = this.balls.get(n.id); if (!m) { m = new THREE.Mesh(this.ballGeo, this.ballMat ??= armMat(false)); m.scale.setScalar(1.5); this.balls.set(n.id, m); this.stage.scene.add(m); } m.position.set(n.x, n.y, n.z); m.rotation.x += dt * 13; m.rotation.z += dt * 9; if (dt && Math.random() < 0.7) this.fx.spark(n, 1, n.mine ? [2, 5, 6] : [8, 1, 0.4]); }
    for (const [id, m] of this.balls) if (!seen.has(id)) { m.removeFromParent(); this.balls.delete(id); }
  }
  private ballMat: THREE.Material | null = null;

  // -------------------------------------------------------------------------------- what happened
  private heard() {
    const s = this.sim, S = this.snd, F = this.fx, p = s.p, st = this.stage;
    const kick = (k: number) => (this.shake = Math.min(1, this.shake + k));
    for (const v of s.ev) switch (v.e) {
      case 'shot':
        if (v.mine && v.id === 0) {
          this.hands.shot(v.gun); if (v.gun === 'rocket') S.rocket(null); else if (v.gun !== 'katana') S.shot(v.gun, null); const m = this.hands.muzzle, d = aimDir(this.yaw, this.pitch), big = v.gun === 'shotgun' ? 1.8 : v.gun === 'dmr' ? 1.5 : 1;
          F.light(m, 3.4 * big, 0.06, [1, 0.62, 0.3]); F.muzzle(m, d, true, big); v.to.forEach((t, i) => i % 2 === 0 && F.line(m, t, true));
          kick({ pistol: 0.06, smg: 0.04, carbine: 0.06, shotgun: 0.3, dmr: 0.26, rocket: 0.4, katana: 0 }[v.gun]);
          if (v.gun !== 'dmr' && v.gun !== 'rocket') { const c = Math.cos(this.yaw), q = Math.sin(this.yaw); F.shell({ x: m.x + q * 0.35, y: m.y + 0.02, z: m.z + c * 0.35 }, { x: c * (1.6 + Math.random()) + p.vx, y: 1.8 + Math.random(), z: -q * (1.6 + Math.random()) + p.vz }, v.gun === 'shotgun'); }
        } else if (v.mine) v.to.forEach((t) => F.line(v.from, t, false));
        else { if (v.gun !== 'rocket' && v.gun !== 'katana') S.shot(v.gun, v.from); const f = s.foes.find((q) => q.id === v.id); this.body(v.id)?.shot(); if (f) F.muzzle(v.from, aimDir(f.yaw, f.pitch), false, 1); F.light(v.from, 1.7, 0.05, [1, 0.5, 0.2]); }
        break;
      case 'hit': { const b = this.body(v.id); b?.hit(v.dir, Math.min(0.9, v.dmg * 0.012)); if (v.how !== 'kick' && v.how !== 'blast') { S.flesh(v.at, v.head); F.blood(v.at, v.dir, v.head, false); } if (v.how !== 'fall') this.hud.mark(false, v.head); break; }
      case 'kill': {
        this.body(v.id)?.fall(v.dir, v.hard, v.vel, v.head);
        if (v.how !== 'fall' && v.how !== 'blast') F.blood(v.at, v.dir, v.head, true);
        this.row = this.rowT > 0 ? this.row + 1 : 1; this.rowT = 2.4; S.kill(v.head, this.row); this.hud.mark(true, v.head); this.hud.say(v.tags, v.beats, v.score); this.killK = 1;
        if (v.head || v.how === 'kick' || v.how === 'wall' || v.how === 'katana') this.freeze = 0.05;
        if (this.row >= 4) this.hud.tell(['Four', 'Five', 'Six', 'Seven', 'Massacre'][Math.min(4, this.row - 4)], 'in a row');
        break;
      }
      case 'mark': F.mark(v.at, v.n, v.m); if (Math.random() < 0.6) S.hit(v.at, ['dark', 'steel', 'brass', 'none'].includes(v.m) ? 'metal' : ['wood', 'crate', 'planks'].includes(v.m) ? 'wood' : 'stone'); break;
      case 'pane': st.shatter(v.i); F.shatter(PANES[v.i].a, PANES[v.i].b, v.at, v.dir); S.glass(v.at); break;
      case 'heater': st.heaterGone(v.i); break;
      case 'blast': { F.blast(v.at, v.r / 5); { const f = s.s.floorUnder(v.at.x, v.at.y + 0.2, v.at.z); if (f > -2 && v.at.y - f < 2) F.ring({ x: v.at.x, y: f + 0.04, z: v.at.z }, v.r * 1.15, 0.45, [5, 1.8, 0.5]); } S.bang(v.at); const d = this.v.set(v.at.x, v.at.y, v.at.z).distanceTo(st.cam.position); kick(Math.max(0, 0.95 - d * 0.045)); break; }
      case 'hurt': S.hurt(); this.hurtK = Math.min(1, this.hurtK + 0.3 + v.dmg * 0.025); kick(0.12 + v.dmg * 0.012); if (v.from) { const x = v.from.x - p.x, z = v.from.z - p.z; this.hud.hurt(-Math.atan2(-x, -z) + this.yaw); } break;
      case 'whip': S.whip(v.at); break;
      case 'reload': S.click(null, 1700, 2); break; case 'loaded': S.click(null, 2600, 2); break; case 'dry': S.click(null, 3400); break; case 'swap': S.click(null, 1500); break;
      case 'jump': S.swish(); if (v.n === 3) F.dust(p, 1); break;
      case 'land': this.dipV -= Math.min(3.4, v.v * 0.2); this.hands.land(v.v * 0.5); S.step(null, Math.min(3, v.v * 0.22), 'stone'); if (v.v > 9) { F.dust(p, 2); kick(0.12); } break;
      case 'dash': S.dash(); break; case 'slide': S.slide(); F.dust(p, 1); break;
      case 'vent': S.vent(v.at); F.vent(v.at); kick(0.2); break;
      case 'kick': this.hands.kick(); S.boot(v.hit); if (v.hit) kick(0.32); break;
      case 'throw': S.pin(null); break; case 'bounce': S.click(v.at, 1300); break;
      case 'splash': F.splash(v.at, Math.min(9, v.v)); S.splash(Math.min(9, v.v)); break;
      case 'arrest': S.stop(); kick(0.6); break; case 'restart': S.restart(); kick(0.7); this.killK = 1; break;
      case 'dead': S.stop(); this.state = 'over'; this.overAt = 1.6; break;
      case 'slow': S.slow(v.on); break;
      case 'got': S.got(); if (v.fresh && v.what in GUNS) this.hud.tip(v.what === 'katana' ? 'Last Word. Swing it at their fire' : GUNS[v.what as GunId].name, 2.4); break;
      case 'wave': S.wave(); if (!s.twist) this.hud.tell(v.name, `Wave ${v.n + 1}`); break;
      case 'twist': this.hud.tell(TWISTS[v.id].name, TWISTS[v.id].line); break;
      case 'hook': S.hook(v.hit); if (v.hit) { kick(0.1); F.spark(v.to, 8, [2, 5, 6]); if (!v.pull) S.reel(); } break; case 'unhook': break;
      case 'daze': { const f = s.foes.find((q) => q.id === v.id); if (f) { S.daze(f); F.ring({ x: f.x, y: f.y + 0.05, z: f.z }, 1.5, 0.4, [0.3, 2.6, 4]); } break; }
      case 'shock': S.shock(); this.hands.hit(); F.light(v.at, 26, 0.35, [0.3, 0.75, 1]); F.ring({ x: v.at.x, y: v.at.y - 1.1, z: v.at.z }, 7, 0.5, [0.5, 3.4, 5.5]); for (let k = 0; k < 7; k++) { const a = Math.random() * 6.28, q = 1 + Math.random() * 2; F.zap(v.at, { x: v.at.x + Math.cos(a) * q, y: v.at.y + (Math.random() - 0.6) * 2, z: v.at.z + Math.sin(a) * q }, 0.7); } F.spark(v.at, 30, [1.5, 5, 9]); kick(0.6); this.freeze = 0.09; break;
      case 'zap': F.zap(v.from, v.to); S.zap(v.to); break;
      case 'parry': S.parry(); F.spark(v.at, 16, [9, 5, 2]); F.light(v.at, 5, 0.1, [1, 0.7, 0.4]); kick(0.08); break;
      case 'slice': this.hands.swing(); S.slice(v.hit); if (v.hit) kick(0.22); break;
      case 'clang': S.clang(v.at, v.broke); F.spark(v.at, v.broke ? 18 : 6, [6, 4, 2]); if (v.broke) this.body(v.id)?.disarm(aimDir(this.yaw, 0)); break;
      case 'boost': S.boost(); this.killK = 1; F.ring({ x: p.x, y: p.y + 0.05, z: p.z }, 6, 0.6, BOOSTS[v.id].c.map((q) => q * 4) as [number, number, number]); this.hud.tell(BOOSTS[v.id].name, BOOSTS[v.id].line); break;
      case 'burn': S.glass(v.at); F.light(v.at, 9, 0.3, [1, 0.45, 0.12]); for (let k = 0; k < 14; k++) F.trail({ x: v.at.x + (Math.random() - 0.5) * 2, y: v.at.y + 0.3, z: v.at.z + (Math.random() - 0.5) * 2 }, true); break;
      case 'mend': st.mend(); s.s.panes.forEach((q, i) => { if (!q.s.on) st.shatter(i); }); break;
      case 'night': st.dusk(true); break;
      case 'ship': this.hud.tip('Bring down the gunship. There is a launcher out front', 6); break;
      case 'rocket': if (Math.hypot(v.from.x - p.x, v.from.z - p.z) > 4) S.rocket(v.from); break;
      case 'shiphit': S.hit(v.at, 'metal'); F.spark(v.at, 6, [7, 3.4, 1]); this.hud.mark(false, false); break;
      case 'shipdown': S.bang(st.heliAt); F.blast(st.heliAt, 1.6); this.hud.tell('Gunship down', 'It is getting late'); this.hud.mark(true, true); kick(0.8); this.freeze = 0.12; break;
      case 'crash': F.blast(v.at, 3.4); S.bang({ x: v.at.x * 0.6, y: 0, z: v.at.z * 0.6 }); kick(0.7); break;
      case 'finale': this.killK = 1; break;
      case 'clear': S.up(); this.hud.tell('Clear', 'Your heart settles'); break;
      case 'perks': this.choice = 1; this.slideX = 0; this.pickAt = this.t; break;
      case 'took': S.up(); break;
      case 'heli': this.hud.tip('Helicopter coming in over the pad', 4); break;
      case 'lift': if (v.open) S.ding({ x: v.i ? 2 : -2, y: 2, z: -5 }); break;
      case 'boss': this.hud.tell('The Broker', 'He has the antidote'); break;
      case 'won': this.state = 'won'; { const best = +saved.get('best', '0'); if (s.score > best) { saved.set('best', String(s.score)); saved.set('bestWave', String(s.wave + 1)); } } document.exitPointerLock?.(); this.hud.won(this.o, s); break;
      case 'slash': this.body(v.id)?.slash(); S.swish(); break;
      case 'wind': { const f = s.foes.find((q) => q.id === v.id); if (f?.kind === 'sniper') S.warn(f); break; }
      case 'land2': S.thump({ x: p.x, y: p.y, z: p.z }); break;
    }
    s.ev.length = 0;
  }
}
