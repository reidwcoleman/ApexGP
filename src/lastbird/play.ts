import * as THREE from 'three';
import { chromebook } from '../core/chromebook.ts';
import { loadPeople, setPeopleCore, setPeopleRest } from '../people/Humans.ts';
import { Body, CAST } from './folk.ts';
import { Fx } from './fx.ts';
import { Hands } from './hands.ts';
import { Hud, type Options } from './hud.ts';
import { GUNS, MEN, OPTICS, type GunId, type Kind } from './kit.ts';
import { AMMO, BIRD, CASES, INTEL, PANES } from './level.ts';
import { armMat, loadArms, LOW, stuff, U, type Part } from './look.ts';
import { SAY, STAGES } from './mission.ts';
import { FINISHES, Progress, saved } from './progress.ts';
import { aimDir, idle, Sim, type Foe } from './sim.ts';
import { Sound } from './sound.ts';
import type { V3 } from './space.ts';
import type { Stage } from './stage.ts';

type State = 'menu' | 'play' | 'pause' | 'dead' | 'leave' | 'won';
type Act = 'jump' | 'sprint' | 'crouch' | 'melee' | 'nade' | 'reload' | 'use' | 'swap' | 'optic' | 'fire' | 'sights';
const MOUSE: Record<string, Act> = { Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'crouch', KeyV: 'melee', KeyG: 'nade', KeyR: 'reload', KeyF: 'use', KeyE: 'use', KeyQ: 'swap', KeyT: 'optic' }, PAD_: Record<string, Act> = { Space: 'fire', KeyE: 'sights', KeyQ: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'crouch', KeyV: 'melee', KeyG: 'nade', KeyR: 'reload', KeyF: 'use', KeyX: 'swap', KeyT: 'optic' };
const rad = THREE.MathUtils.degToRad, ease = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }, METAL = /cont|white|dark|deck|coam|hatch|hold|steel|tread|grate|crane|funnel|hull|bulwark|pad|drum|door|lining/;

export class Play {
  readonly sim = new Sim(); readonly snd = new Sound(); readonly prog = new Progress(); hud!: Hud; hands!: Hands; fx!: Fx; state: State = 'menu'; readonly o: Options; readonly stage: Stage; /** tests hold the clock themselves */ halt = false;
  private readonly bodies: Body[] = []; private make!: (k: Kind) => Body; private readonly keys = new Set<string>(); private readonly tapped = new Set<Act>(); private readonly mouse = [false, false, false]; private wheel = 0; private sights = false; private slot = -1; private onPad = false; private padWas: boolean[] = [];
  yaw = 0; pitch = 0; private fov = 75; private dip = 0; private dipV = 0; private roll = 0; private shake = 0; private bob = 0; private steps = 0; private upLeft = 0; private hurtK = 0; private slowK = 0; private rushK = 0; private white = 0; private t = 0; private menuT = 0; private endT = 0; private row = 0; private rowT = 0; private heartT = 0; private cover = 0; private coverT = 0; private smokeT = 0; private alarm = 0; private beat = 0; private readonly queue: { id: string; at: number }[] = []; private talkT = 0; private aimX = 0; private aimY = 0;
  private readonly drops = new Map<number, THREE.Object3D>(); private readonly balls = new Map<number, THREE.Mesh>(); private gunOf!: (g: GunId, o: string) => THREE.Group; private ballGeo!: THREE.BufferGeometry; private ballMat!: THREE.Material; private readonly cases: THREE.Group[] = []; private readonly ammo: THREE.Group[] = []; private readonly intel: THREE.Group[] = []; private charge!: THREE.Group; private readonly doorFly = { t: -1, v: new THREE.Vector3() };
  constructor(stage: Stage) { this.stage = stage; this.o = { tier: stage.tier, sens: +saved.get('sens', '1'), vol: +saved.get('vol', '0.8'), music: +saved.get('music', '0.55'), fov: +saved.get('fov', '95'), layout: saved.get('layout', chromebook() ? 'trackpad' : 'mouse') as Options['layout'], hard: +saved.get('hard', '1'), motion: +saved.get('motion', matchMedia('(prefers-reduced-motion: reduce)').matches ? '0.35' : '1') }; }

  async load(step: (f: number) => void) {
    let n = 0; const tick = () => step(Math.min(0.96, ++n / 42)); setPeopleCore(CAST); setPeopleRest(false); this.snd.fetch(Object.keys(SAY)); const got = <T>(p: Promise<T>) => p.then((v) => { tick(); return v; });
    const [, arms, lite, kit] = await Promise.all([this.stage.load(tick), got(loadArms(LOW.on ? 'arms_low' : 'arms')), got(loadArms('arms_low')), got(loadPeople())]), hand = LOW.on ? await loadArms('arms_hands') : arms; const st = this.stage, mat = armMat(false), geos = new Map([...lite].map(([k, p]) => [k, p.geo]));
    this.fx = new Fx(this.sim.s, { gear: stuff('gear', true) }, (p) => this.snd.brass(p)); st.scene.add(this.fx.group); const all = new Map<string, Part>([...arms, ...[...hand].filter(([k]) => k.startsWith('hand'))]); this.hands = new Hands(all, st.scene, st.scope.texture); st.unseen.push(this.hands.root, this.hands.flash);
    const wear = (c: number) => { const m = armMat(false) as THREE.MeshStandardMaterial; m.color.set(c).multiplyScalar(2.6); return m; }, helmet = geos.get('helmet') ?? null;
    this.make = (k) => { const b = new Body(kit, k, MEN[k].size, geos, mat, helmet, this.sim.s, st.scene, wear); this.bodies.push(b); return b; };
    for (const [k, c] of (LOW.on ? [['rifle', 6], ['rusher', 3], ['breacher', 2], ['sniper', 3], ['heavy', 1], ['captain', 1]] : [['rifle', 9], ['rusher', 4], ['breacher', 3], ['sniper', 5], ['heavy', 1], ['captain', 1]]) as [Kind, number][]) { for (let i = 0; i < c; i++) this.make(k); await new Promise((r) => setTimeout(r)); tick(); }
    this.gunOf = (g, o) => { const q = new THREE.Group(); for (const [k, geo] of geos) if (k.split('_')[0] === g || (k === 's_' + o)) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; if (k.startsWith('s_')) m.position.set(0, g === 'sniper' ? 0.1065 : 0.1, g === 'shotgun' ? 0.05 : 0.02); q.add(m); } return q; };
    const piece = (name: string) => { const g = new THREE.Group(); for (const [k, p] of st.parts) { const [a, m] = k.split('/'); if (a === name && m) { const q = new THREE.Mesh(p.geo, stuff(m, true)); q.castShadow = q.receiveShadow = !/^(lamp|led)/.test(m); g.add(q); } } return g; };
    CASES.forEach((c) => { const g = new THREE.Group(), q = this.gunOf(c.gun as GunId, c.optic); q.rotation.set(0, Math.PI / 2, Math.PI / 2 - 0.08, 'YXZ'); q.position.set(-0.12, 0.5, 0); g.add(piece('case'), q); g.position.set(...c.at); g.rotation.y = (c.turn * Math.PI) / 2; this.cases.push(g); st.scene.add(g); });
    AMMO.forEach((a) => { const g = piece('ammo'), h = piece('ammo'); h.position.set(0.42, 0, 0.08); h.rotation.y = 0.5; g.add(h); g.position.set(a[0], a[1], a[2]); g.rotation.y = a[0]; this.ammo.push(g); st.scene.add(g); }); INTEL.forEach((a) => { const g = piece('intel'); g.position.set(...a); g.rotation.y = 0.5; this.intel.push(g); st.scene.add(g); }); this.charge = piece('charge'); this.charge.visible = false; st.scene.add(this.charge);
    this.ballGeo = new THREE.SphereGeometry(0.045, 14, 10); this.ballGeo.scale(1, 1.25, 1); { const c = this.ballGeo.attributes.position.count; this.ballGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c * 3).map((_, i) => [0.05, 0.07, 0.04][i % 3]), 3)); this.ballGeo.setAttribute('rm', new THREE.BufferAttribute(new Float32Array(c * 4).map((_, i) => (i % 4 ? 0 : 0.6)), 4)); } this.ballMat = armMat(false);
    this.snd.volume = this.o.vol; this.snd.music = this.o.music; this.snd.clear = (a, b) => this.sim.s.clear(a, b);
    this.hud = new Hud({ play: (i) => this.begin(i), resume: () => this.resume(), menu: () => this.home(), again: () => { this.resume(); this.sim.again(); this.fresh(); }, set: (k, v) => this.set(k, v), finish: (id) => { this.prog.finish = id; this.prog.save(); this.coat(); }, tick: () => this.snd.tick() }, this.prog); this.hud.layout = this.o.layout; this.coat(); this.listen();
    // everything drawn once out of sight, so nothing is made in the middle of a fight
    for (const b of this.bodies) b.p.root.visible = b.gun.visible = true; this.hands.root.visible = true; for (const g of ['ar', 'sniper', 'smg'] as GunId[]) { this.sim.p.guns = [{ id: g, optic: GUNS[g].optics[0], mag: 1, spare: 1 }, { id: g, optic: 'prism', mag: 1, spare: 1 }]; this.hands.update(0.016, this.sim.p, st.cam, false); await st.r.compileAsync(st.scene, st.cam); } st.scoping = !LOW.on; this.stroll(); st.render(true); st.scoping = false; for (const b of this.bodies) b.hide(); this.home(); step(1);
    let last = performance.now(); const go = (now: number) => { requestAnimationFrame(go); const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; if (!this.halt) this.frame(dt); }; requestAnimationFrame(go);
  }
  private coat() { (this.hands.paint as THREE.MeshStandardMaterial).color.setRGB(...this.prog.coat); }

  // -------------------------------------------------------------------------------- hands on it
  private set(k: keyof Options, v: number | string) { if (k === 'tier') { saved.set('tier', String(v)); if ((Number(v) === 0) !== LOW.on) { location.reload(); return; } this.stage.tier = Number(v); this.stage.quality(); } (this.o as unknown as Record<string, unknown>)[k] = v; saved.set(k, String(v)); if (k === 'vol') this.snd.setVolume(Number(v)); if (k === 'music') this.snd.setMusic(Number(v)); if (k === 'layout') this.hud.layout = v as 'mouse'; }
  private lock() { const c = this.stage.r.domElement; if (document.pointerLockElement === c) return; try { const p = c.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* it plays without */ } }
  private listen() {
    const c = this.stage.r.domElement;
    addEventListener('keydown', (e) => {
      if (this.state === 'play' && !e.metaKey && !e.ctrlKey && (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash'].includes(e.code) || MOUSE[e.code])) e.preventDefault(); if (e.repeat) return; this.onPad = false; if (this.hud.layout !== this.o.layout) this.hud.layout = this.o.layout;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (this.state === 'play' || this.state === 'dead') this.pause(); else if (this.state === 'pause' && e.code === 'KeyP') this.resume(); return; } this.keys.add(e.code); if (this.state !== 'play') return;
      const a = (this.o.layout === 'trackpad' ? PAD_ : MOUSE)[e.code]; if (a) this.tapped.add(a); if (a === 'sights') this.sights = !this.sights; const d = /^Digit([12])$/.exec(e.code); if (d) this.slot = +d[1] - 1;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.mouse.fill(false); if (this.state === 'play') this.pause(); });
    addEventListener('mousedown', (e) => { if (this.state !== 'play') return; this.lock(); this.onPad = false; this.mouse[e.button] = true; }); addEventListener('mouseup', (e) => (this.mouse[e.button] = false)); addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('wheel', (e) => { if (this.state === 'play') this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('mousemove', (e) => { if (this.state !== 'play' || document.pointerLockElement !== c || Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return; this.turn(e.movementX * 0.0021, e.movementY * 0.0021); });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== c && this.state === 'play' && !this.onPad) this.pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });
  }
  private zoom() { const w = this.sim.gun; if (!w) return 1; const o = OPTICS[w.optic], a = this.sim.p.aiming; return 1 + ((o.glass ? 1 / o.glass ** 0.8 : 1 / o.zoom) - 1) * a; }
  private turn(x: number, y: number) { const k = this.o.sens * this.zoom(); this.yaw -= x * k; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - y * k)); }
  private input(dt: number) {
    const i = idle(), K = this.keys, T = this.tapped, l = this.o.layout === 'trackpad' ? PAD_ : MOUSE, down = (a: Act) => { for (const k in l) if (l[k] === a && K.has(k)) return true; return false; };
    i.x = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0); i.z = (K.has('KeyS') ? 1 : 0) - (K.has('KeyW') ? 1 : 0); const ax = (K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0), ay = (K.has('ArrowDown') ? 1 : 0) - (K.has('ArrowUp') ? 1 : 0); if (ax || ay) this.turn(ax * dt * 2.5, ay * dt * 1.6);
    i.jump = T.has('jump'); i.sprint = down('sprint'); i.crouch = T.has('crouch'); i.reload = T.has('reload'); i.melee = T.has('melee'); i.nade = T.has('nade'); let hold = down('nade'); i.use = T.has('use'); i.useHeld = down('use'); i.swap = T.has('swap') || !!this.wheel; i.optic = T.has('optic'); i.slot = this.slot; i.fire = this.mouse[0] || down('fire') || T.has('fire'); i.aim = this.mouse[2] || this.sights; i.help = this.o.layout === 'trackpad' ? 0.6 : 0;
    const g = navigator.getGamepads?.().find((q) => q && q.mapping === 'standard');
    if (g) { const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85), b = g.buttons.map((q) => q.value > 0.35), hit = (n: number) => b[n] && !this.padWas[n]; if (b.some(Boolean) || g.axes.some((v) => Math.abs(v) > 0.4)) { this.onPad = true; this.hud.layout = 'pad'; }
      if (this.onPad) { i.x = dz(g.axes[0]) || i.x; i.z = dz(g.axes[1]) || i.z; const x = dz(g.axes[2]), y = dz(g.axes[3]), slow = this.over() ? 0.5 : 1; this.turn(Math.sign(x) * Math.abs(x) ** 1.8 * dt * 3.9 * slow, Math.sign(y) * Math.abs(y) ** 1.8 * dt * 2.5 * slow); i.jump ||= hit(0); i.crouch ||= hit(1); i.reload ||= hit(2); i.use ||= hit(2); i.useHeld ||= b[2]; i.swap ||= hit(3); i.nade ||= hit(5) || hit(4); hold ||= b[5] || b[4]; i.sprint ||= b[10]; i.melee ||= hit(11); i.aim ||= b[6]; i.fire ||= b[7]; i.optic ||= hit(12); i.help = 0.9; if (hit(10)) this.padRun = !this.padRun; if (i.z > -0.5) this.padRun = false; i.sprint ||= this.padRun; if (hit(9)) this.pause(); } this.padWas = b; }
    this.sim.nadeHeld = hold; T.clear(); this.wheel = 0; this.slot = -1; i.yaw = this.yaw + this.aimX; i.pitch = this.pitch + this.aimY; return i;
  }
  private padRun = false;
  /** is somebody close to the middle of the sights? (a stick slows over them) */
  private over() { const d = aimDir(this.yaw, this.pitch), e = this.sim.eye(); return this.sim.foes.some((f) => { const x = f.x - e.x, y = f.y + 1.2 - e.y, z = f.z - e.z, l = Math.hypot(x, y, z); return f.alive && l < 60 && (x * d.x + y * d.y + z * d.z) / l > 1 - 0.5 * (0.7 / l) ** 2 - 0.0008; }); }

  // -------------------------------------------------------------------------------- beginnings and ends
  private fresh() { this.yaw = this.sim.p.yaw; this.pitch = 0; this.sights = false; this.keys.clear(); this.tapped.clear(); this.mouse.fill(false); this.hurtK = this.shake = this.slowK = this.white = this.upLeft = 0; this.queue.length = 0; this.talkT = 0; this.hud.hushed(); this.snd.hush(); this.coverT = 0; this.cover = -1; this.hud.dark(false); for (const b of this.bodies) b.hide(); for (const d of this.drops.values()) d.removeFromParent(); this.drops.clear(); for (const d of this.balls.values()) d.removeFromParent(); this.balls.clear(); this.fx.clear(); this.stage.mend(); this.sim.s.panes.forEach((p, i) => { if (!p.s.on) this.stage.shatter(i); }); this.stage.doors.get('bridge')!.visible = this.sim.s.gates[0].on; this.stage.doors.get('aft')!.visible = this.sim.s.gates[1].on; this.doorFly.t = -1; this.charge.visible = false; this.stage.bird.position.set(BIRD.x, BIRD.y, BIRD.z); this.stage.bird.rotation.set(0, BIRD.yaw, 0); this.stage.bird.visible = true; this.stage.spin = 0; this.alight = false; }
  home() { this.state = 'menu'; this.sim.reset(this.o.hard); this.sim.ev.length = 0; this.fresh(); document.exitPointerLock?.(); this.snd.hush(); this.hands.show(false); this.stage.film.set('black', 0); const s = this.stage.sea; s.list = s.trim = s.sink = 0; this.hud.home({ ...this.o }); }
  begin(from = 0) { this.snd.start(); this.sim.reset(this.o.hard); this.sim.ev.length = 0; if (from) this.sim.mission.skip(from); else { this.sim.mission.begin(0); } this.fresh(); this.state = 'play'; this.hud.play(true); this.hands.show(true); this.lock(); this.stage.sea.list = this.stage.sea.trim = this.stage.sea.sink = 0; this.stage.film.set('black', 1); this.wake = from ? 0.6 : 2.4; }
  private wake = 0;
  pause() { if (this.state !== 'play') return; this.state = 'pause'; document.exitPointerLock?.(); this.hud.pause({ ...this.o }); } resume() { this.snd.start(); this.state = 'play'; this.hud.play(true); this.lock(); }

  // -------------------------------------------------------------------------------- a frame
  /** the widest the eye sees up and down, for the width that was asked for */
  private base() { return 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(rad(this.o.fov) / 2) / Math.max(this.stage.cam.aspect, 1.25))); }
  frame(dt: number) {
    this.t += dt; const s = this.sim, st = this.stage, live = this.state === 'play' || this.state === 'dead'; let wdt = 0;
    if (live) {
      // (the eye does not sit still behind a long scope)
      const p = s.p, w = s.gun, gl = w && OPTICS[w.optic].glass > 1 ? p.aiming : 0, wob = (s.steady ? 0.1 : 1) * (1 - p.low * 0.45) * (w && OPTICS[w.optic].glass > 4 ? 1 : 0.35) * gl; this.aimX = (Math.sin(this.t * 0.83) * 0.0034 + Math.sin(this.t * 2.1) * 0.0008) * wob; this.aimY = (Math.sin(this.t * 1.13 + 1) * 0.0031 + Math.cos(this.t * 1.9) * 0.0008) * wob;
      const i = this.state === 'play' ? this.input(dt) : idle(); i.yaw = this.yaw + this.aimX; i.pitch = this.pitch + this.aimY; const n = dt > 0.022 ? Math.min(4, Math.ceil(dt / 0.0167)) : 1; for (let k = 0; k < n; k++) { s.step(dt / n, i); this.heard(); Object.assign(i, { jump: false, crouch: false, reload: false, melee: false, nade: false, use: false, swap: false, optic: false, slot: -1 }); } wdt = dt * s.pace;
      if (p.up || p.side) { this.pitch = Math.min(1.5, this.pitch + p.up); this.yaw += p.side; this.upLeft += p.up * 0.55; p.up = p.side = 0; } if (this.upLeft > 0) { const d = this.upLeft * (1 - Math.exp(-dt * 7.5)); this.pitch -= d; this.upLeft -= d; }
    } else { this.tapped.clear(); this.menuT += dt; }
    // ---- she leans
    const m = s.mission, S = st.sea, over = m.sunk; if (live) { const k = 1 - Math.exp(-dt * 0.5); S.list += (over * 0.17 - S.list) * k; S.trim += (over * 0.05 - S.trim) * k; S.sink += (over * 3.2 - S.sink) * k; } this.alarm += ((over > 0 && (live || this.state === 'pause') ? 1 : 0) - this.alarm) * (1 - Math.exp(-dt * 2)); U.alarm.value = this.alarm; U.flick.value = this.alarm * 0.5; if (over > 0 && !this.alight) this.ablaze();
    this.folk(wdt); if (wdt) for (const b of this.bodies) if (b.limp) b.lie(wdt); this.things(wdt); this.doorStep(wdt);
    if (live) this.place(dt); else if (this.state === 'menu') this.stroll(); else if (this.state === 'leave' || this.state === 'won') this.leave(dt);
    st.spin += ((this.state === 'leave' || this.state === 'won' ? 1 : m.last ? Math.min(1, m.spool * 1.05) : 0) - st.spin) * (1 - Math.exp(-dt * 1.2)); this.roof(dt); this.funnel(wdt || (this.state !== 'pause' ? dt : 0)); this.fx.glint(s.foes.filter((f) => f.kind === 'sniper' && f.glint > 0).map((f) => ({ x: f.x - Math.sin(f.yaw) * 0.6, y: f.y + 1.55, z: f.z - Math.cos(f.yaw) * 0.6, k: f.glint })));
    this.fx.update(this.state === 'pause' ? 0 : wdt || dt); st.update(this.state === 'pause' ? 0 : wdt || dt); this.film(dt); this.noise(dt); st.render(this.state === 'menu'); if (this.state === 'play') this.screen(dt);
    if (this.state === 'dead' && (this.endT -= dt) < 0) { s.again(); this.fresh(); this.state = 'play'; this.hud.play(true); this.hands.show(true); this.lock(); }
  }
  private film(dt: number) {
    const f = this.stage.film, s = this.sim, p = s.p, live = this.state === 'play' || this.state === 'dead', e = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-dt * k)); this.hurtK = Math.max(0, this.hurtK - dt * 2); this.slowK = e(this.slowK, s.pace < 0.7 && live ? 1 : 0, 9); this.rushK = e(this.rushK, live && p.sprint > 0.5 && p.tac > 0 ? 0.5 : p.slide > 0 ? 0.7 : 0, 8); this.white = Math.max(0, this.white - dt * 1.7); this.wake = Math.max(0, this.wake - dt); f.set('hurt', Math.min(1, this.hurtK)); f.set('low', live ? Math.max(0, 1 - p.hp / 62) : 0); f.set('aim', live && !s.gun ? 0 : live ? p.aiming * 0.6 : 0); f.set('slow', this.slowK); f.set('rush', this.rushK); f.set('white', Math.min(1, this.white)); if (this.state !== 'leave' && this.state !== 'won') f.set('black', Math.min(1, this.wake));
  }
  private noise(dt: number) {
    const s = this.sim, S = this.snd, p = s.p, c = this.stage.cam.position, live = this.state === 'play' || this.state === 'dead'; S.listen({ x: c.x, y: c.y, z: c.z }, this.yaw); S.place(live ? this.cover : 0, live && p.y < -0.5, this.alarm * (this.state === 'pause' ? 0.2 : 1), s.pace, live ? 1 - p.hp / 100 : 0); S.creak(dt, s.mission.sunk);
    const fight = s.foes.filter((f) => f.mode === 'fight').length, lvl = this.state === 'menu' ? 1 : this.state === 'pause' ? 0.8 : this.state === 'leave' || this.state === 'won' ? 5 : s.mission.clock > 0 ? 5 : fight > 3 || s.mission.n === 7 && fight ? 4 : fight ? 3 : s.foes.length ? 1.6 : 1; S.score(lvl, dt);
    { const b = this.stage.bird.position, x = b.x - c.x, z = b.z - c.z, l = Math.hypot(x, b.y + 2 - c.y, z); S.rotor(this.stage.spin > 0.02 ? Math.min(1, 9 / l) * (this.state === 'pause' ? 0.3 : 1) : 0, this.stage.spin, Math.max(-0.7, Math.min(0.7, (x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) / (l + 3)))); }
    if (live && p.hp < 42 && s.phase === 'play' && (this.heartT -= dt) < 0) { this.heartT = 0.62 + p.hp * 0.008; S.heart(); } this.talkT -= dt; if (this.talkT <= 0 && this.queue.length && this.state !== 'pause') { const q = this.queue.shift()!; const d = S.say(q.id); this.talkT = Math.max(2.6, d + 0.35); this.hud.say(q.id, d); }
  }
  private say(id: string, now = false) { if (now) { this.queue.length = 0; this.talkT = 0; } if (!this.queue.some((q) => q.id === id)) this.queue.push({ id, at: this.t }); if (this.queue.length > 3) this.queue.shift(); }
  /** how much is over one's head */
  private roof(dt: number) { if ((this.coverT -= dt) < 0) { this.coverT = 0.15; const c = this.stage.cam.position; let n = 0; for (const [x, z] of [[0, 0], [0.35, 0.1], [-0.3, 0.25], [0.05, -0.4]]) { const l = Math.hypot(x, 1, z); if (this.sim.s.ray({ x: c.x, y: c.y, z: c.z }, { x: x / l, y: 1 / l, z: z / l }, 16)) n++; } this.coverTo = n / 4; } if (this.cover < 0) this.cover = this.coverTo; this.cover += (this.coverTo - this.cover) * (1 - Math.exp(-dt * 5)); this.fx.wet(Math.max(0, 1 - this.cover * 1.3)); }
  private coverTo = 0;
  private funnel(dt: number) { if (!dt || (this.smokeT -= dt) > 0) return; this.smokeT = 0.16; this.fx.exhaust({ x: (Math.random() - 0.5) * 1.4, y: 16.7, z: 40.2 }, 1); }

  /** where the eye is */
  private place(dt: number) {
    const s = this.sim, p = s.p, c = this.stage.cam, e = s.eye(), sp = Math.hypot(p.vx, p.vz), side = p.vx * Math.cos(this.yaw) - p.vz * Math.sin(this.yaw), dead = s.phase === 'dead' ? 1 : 0, M = this.o.motion; this.dipV += (-this.dip * 190 - this.dipV * 19) * dt; this.dip += this.dipV * dt;
    if (p.grounded && p.slide <= 0 && sp > 0.8 && !dead) { const was = Math.floor(this.steps); this.steps += dt * sp * (p.sprint > 0.5 ? 0.27 : 0.33); if (Math.floor(this.steps) !== was) { const f = s.s.floorUnder(p.x, p.y + 0.1, p.z); void f; this.snd.step(null, p.crouch ? 0.4 : p.sprint > 0.5 ? 1.25 : 0.85, this.cover < 0.5 || p.y < -0.5); } }
    this.bob += ((p.grounded && p.slide <= 0 ? Math.min(1, sp / 7) : 0) - this.bob) * (1 - Math.exp(-dt * 9)); const up = this.stage.sea.up(new THREE.Vector3()), lean = -Math.asin(THREE.MathUtils.clamp(up.x * Math.cos(this.yaw) - up.z * Math.sin(this.yaw), -0.5, 0.5)) * 0.62 * M;
    this.roll += ((p.slide > 0 ? 0.045 : 0) - side * 0.0035 * M + dead * 0.7 - this.roll) * (1 - Math.exp(-dt * 8)); this.shake = Math.max(0, this.shake - dt * 1.5); const k = this.shake * this.shake * M, t = this.t * 29, B = this.steps * Math.PI, climb = p.mantle ? Math.sin(Math.min(1, p.mantle.t) * Math.PI) : 0;
    c.position.set(e.x, e.y + this.dip + Math.abs(Math.sin(B)) * (0.026 + p.sprint * 0.03) * this.bob * M * (1 - p.aiming * 0.85) - dead * Math.min(1.25, (2.4 - this.endT) * 1.5), e.z); c.rotation.set(this.pitch + this.aimY + Math.sin(t * 1.1) * 0.032 * k - climb * 0.1, this.yaw + this.aimX + Math.sin(t * 1.37 + 2) * 0.032 * k, this.roll + lean + Math.cos(B) * (0.003 + p.sprint * 0.006) * this.bob * M + Math.sin(t * 0.9 + 4) * 0.05 * k + climb * 0.035, 'YXZ');
    const base = this.base(), w = s.gun, o = w ? OPTICS[w.optic] : null, bt = Math.tan(rad(base) / 2), fast = p.sprint * (p.tac > 0 ? 5 : 3) + (p.slide > 0 ? 4 : 0), low = LOW.on && o && o.glass && this.hands.glass > 0.6, want = low ? 2 * THREE.MathUtils.radToDeg(Math.atan(bt / o.glass)) : 2 * THREE.MathUtils.radToDeg(Math.atan((bt * (1 + fast * 0.012)) / (1 + ((o?.zoom ?? 1) - 1) * p.aiming)));
    this.fov = low ? want : this.fov + (want - this.fov) * (1 - Math.exp(-dt * (p.aiming > 0 ? 22 : 11))); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); this.hands.update(dt * Math.max(0.4, s.pace), p, c, s.steady); if (dead) this.hands.show(false);
    // ---- what the glass sees
    const st = this.stage; st.scoping = !LOW.on && !!o && o.glass > 0 && this.hands.glass > 0.12 && !dead; if (st.scoping && o && w) { const q = st.scam; q.position.copy(c.position); q.quaternion.copy(c.quaternion); q.fov = 2 * THREE.MathUtils.radToDeg(Math.atan((this.hands.rim(w.optic) * bt) / o.glass)); q.updateProjectionMatrix(); q.updateMatrixWorld(); }
  }
  /** the menu: slowly round her, out over the water */
  private stroll() { const c = this.stage.cam, t = this.menuT * 0.03 + 0.55, a = 2.35 + Math.sin(t) * 0.55; this.stage.scoping = false; c.position.set(Math.sin(a) * 74, 13 + Math.sin(t * 1.7) * 6, -28 + Math.cos(a) * 92); c.up.set(0, 1, 0); c.lookAt(-14, 2, -2); c.rotateZ(0); c.fov = 42; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.fov = this.base(); this.yaw = c.rotation.y; }
  private v = new THREE.Vector3(); private v2 = new THREE.Vector3();
  /** up and away, and what is left behind */
  private leave(dt: number) {
    this.endT += dt; const t = this.endT, st = this.stage, b = st.bird, c = st.cam, S = st.sea, f = st.film; st.scoping = false; const go = ease((t - 1.6) / 3) , far = Math.max(0, t - 3); S.list += dt * 0.011; S.trim += dt * 0.014; S.sink += dt * (0.25 + t * 0.05);
    const lift = ease(t / 4) * 9 + far * 2.1, out = far * far * 1.7 + far * 3; b.position.set(BIRD.x - ease((t - 2.5) / 5) * 26 - far * 3.2, BIRD.y + lift, BIRD.z + Math.min(160, out)); b.rotation.set(go * 0.2 * Math.min(1, far / 2 + 0.3), -0.18 * ease((t - 2) / 4), 0.13 * ease((t - 2.5) / 2) * (1 - ease((t - 8) / 4)) + Math.sin(t * 1.6) * 0.012, 'YXZ');
    if (t < 4.4) { c.position.set(9.5 - t * 0.7, 7.1 + t * 0.35, 58.5 - t * 0.4); this.v.copy(b.position).y += 1.6; c.lookAt(this.v); c.fov = 52; } else if (t < 8.6) { const k = t - 4.4; this.v2.set(b.position.x - 15 + k * 1.2, b.position.y + 3.4 + k * 0.4, b.position.z + 15); c.position.copy(this.v2); this.v.set(b.position.x * 0.55, b.position.y * 0.6, b.position.z * 0.55 + 8); c.lookAt(this.v); c.fov = 60; } else { const k = t - 8.6; c.position.set(-96 + k * 1.6, 15 + k * 0.7, 62 + k * 2.4); this.v.set(0, 3, 12 + k * 1.4); c.lookAt(this.v); c.fov = 46; }
    c.updateProjectionMatrix(); c.updateMatrixWorld(); if (Math.random() < dt * 1.3 && t > 2) { const p = { x: (Math.random() - 0.5) * 20, y: 3 + Math.random() * 6, z: -60 + Math.random() * 110 }; this.fx.blast(p, 2.2 + Math.random() * 1.6); this.snd.blast(p, true); } f.set('black', t < 0.5 ? 1 - t * 2 : t > 13.4 && this.state === 'leave' ? ease((t - 13.4) / 1.2) : 0);
    if (t > 14.6 && this.state === 'leave') { this.state = 'won'; f.set('black', 0.0); const s = this.sim, P = this.prog, had = new Set(FINISHES.filter((q) => q.won(P)).map((q) => q.id)), was = P.won[s.hard], rec = !was || s.time < was; if (rec) P.won[s.hard] = s.time; P.papers = Math.max(P.papers, s.papers); P.save(); document.exitPointerLock?.(); this.hud.won(s, this.o, rec && !!was, FINISHES.filter((q) => q.won(P) && !had.has(q.id)).map((q) => q.name)); }
  }
  private alight = false;
  /** what burns once her bottom is gone */
  private ablaze() { this.alight = true; for (const [x, y, z, k] of [[-5.5, 1.8, -24.6, 1.6], [6, 1.8, -50, 2], [-7, 0.2, 10.4, 1.1], [3, 9.1, 29.5, 1.0]]) this.fx.burn({ x, y, z }, k); }
  private doorStep(dt: number) { const f = this.doorFly; if (f.t < 0 || !dt) return; const d = this.stage.doors.get('bridge')!; f.t += dt; f.v.y -= 9 * dt; d.position.addScaledVector(f.v, dt); d.rotation.x += dt * 3.2; d.rotation.z += dt * 2; const y = 9.05; if (d.position.y < y) { d.position.y = y; f.v.multiplyScalar(0.5); f.v.y = 0; d.rotation.x = Math.round(d.rotation.x / (Math.PI / 2)) * (Math.PI / 2); if (f.t > 1.4) f.t = -1; } }

  // -------------------------------------------------------------------------------- the crew, and things
  private body(id: number) { return this.bodies.find((b) => b.id === id); }
  private folk(dt: number) { if (!dt) return; for (const f of this.sim.foes) { let b = this.body(f.id); if (!b) { b = this.bodies.find((q) => q.free && q.kind === f.kind) ?? this.bodies.filter((q) => q.kind === f.kind && q.limp).sort((x, y) => y.limpT - x.limpT)[0]; if (b) b.hide(); else b = this.make(f.kind); b.take(f); } b.update(dt, f, this.stage.cam); } for (const b of this.bodies) if (b.id && !b.limp && !this.sim.foes.some((f) => f.id === b.id)) b.hide(); }
  private things(dt: number) {
    const s = this.sim, seen = new Set<number>(); for (const d of s.drops) { seen.add(d.id); let g = this.drops.get(d.id); if (!g) { g = this.gunOf(d.gun, d.optic); g.rotation.set(0, d.id * 2.4, Math.PI / 2, 'YXZ'); g.position.set(d.x, d.y, d.z); this.drops.set(d.id, g); this.stage.scene.add(g); } g.visible = d.t > 4 || Math.sin(d.t * 14) > -0.3; } for (const [id, g] of this.drops) if (!seen.has(id)) { g.removeFromParent(); this.drops.delete(id); }
    seen.clear(); for (const n of s.nades) { seen.add(n.id); let m = this.balls.get(n.id); if (!m) { m = new THREE.Mesh(this.ballGeo, this.ballMat); this.balls.set(n.id, m); this.stage.scene.add(m); } m.position.set(n.x, n.y, n.z); m.rotation.x += dt * 11; m.rotation.z += dt * 8; } for (const [id, m] of this.balls) if (!seen.has(id)) { m.removeFromParent(); this.balls.delete(id); }
    this.cases.forEach((g, i) => { const on = s.cases[i]; g.children[1].visible = on; }); this.intel.forEach((g, i) => (g.visible = s.intel[i])); this.ammo.forEach((g, i) => (g.visible = s.ammo[i] > 0));
  }
  private screen(dt: number) {
    const s = this.sim, p = s.p, c = this.stage.cam, M = s.mission.stage.mark(s); let mark: { x: number; y: number; d: number; off: boolean } | null = null;
    if (M) { const v = this.v.set(M.x, M.y, M.z), d = v.distanceTo(c.position); v.project(c); const back = v.z > 1; let x = v.x, y = v.y; if (back) { x = -x; y = -1; } const off = back || Math.abs(x) > 0.92 || Math.abs(y) > 0.84; if (off) { const k = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.84, 1e-3); x /= k; y /= k; } mark = { x: (x * 0.5 + 0.5) * innerWidth, y: (0.5 - y * 0.5) * innerHeight, d, off }; }
    this.hud.task(this.task, s.papers); this.hud.update(dt, s, s.spread(), Math.tan(rad(c.fov) / 2), mark, this.hands.glass, LOW.on); this.rowT -= dt;
  }
  private task = '';

  // -------------------------------------------------------------------------------- what happened
  private heard() {
    const s = this.sim, S = this.snd, F = this.fx, p = s.p, st = this.stage, H = this.hands, kick = (k: number) => (this.shake = Math.min(1, this.shake + k));
    for (const v of s.ev) switch (v.e) {
      case 'shot':
        if (v.mine) { H.shot(v.gun); S.shot(v.gun, null); const m = H.muzzle, d = aimDir(this.yaw, this.pitch), big = v.gun === 'shotgun' ? 1.8 : v.gun === 'sniper' ? 2 : v.gun === 'smg' ? 0.5 : 1; F.light(m, 4.2 * big, 0.055, [1, 0.64, 0.32]); F.muzzle(m, d, true, big); if (v.gun !== 'sniper' || p.aiming < 0.5) v.to.forEach((t, i) => i % 3 === 0 && F.line(m, t, true)); kick({ pistol: 0.1, smg: 0.085, ar: 0.12, ak: 0.16, shotgun: 0.42, sniper: 0.5 }[v.gun]); if (v.gun === 'shotgun') setTimeout(() => S.mech('pump', 0.5), 210); if (v.gun === 'sniper') setTimeout(() => S.mech('rebolt', 0.55), 280);
          const eject = () => { const c = Math.cos(this.yaw), q = Math.sin(this.yaw), o = H.port, k = 1.5 + Math.random(); F.shell({ x: o.x + q * 0.1, y: o.y, z: o.z + c * 0.1 }, { x: c * k + p.vx, y: 1.5 + Math.random() * 0.8, z: -q * k + p.vz }, v.gun === 'shotgun' ? 'shell' : 'brass', v.gun === 'sniper' ? 0.9 : v.gun === 'pistol' || v.gun === 'smg' ? 0.4 : 0.52); }; if (v.gun === 'shotgun') setTimeout(eject, 260); else if (v.gun === 'sniper') setTimeout(eject, 430); else eject();
        } else { S.shot(v.gun, v.from); this.body(v.id)?.shot(); const f = s.foes.find((q) => q.id === v.id); if (f) F.muzzle(v.from, aimDir(f.yaw, f.pitch), false, v.gun === 'sniper' ? 1.6 : 1); F.light(v.from, 2, 0.05, [1, 0.52, 0.22]); v.to.forEach((t, i) => i % 2 === 0 && F.line(v.from, t, false)); } break;
      case 'mark': { const m = METAL.test(v.m); F.mark(v.at, v.n, v.m); if (Math.random() < 0.5) S.mark(v.at, m); break; }
      case 'hit': this.body(v.id)?.hit(v.dir, Math.min(0.9, v.dmg * 0.014)); S.hit(v.head, v.armour); if (v.armour) F.spark(v.at, 5, [7, 4, 1.6], { x: -v.dir.x, y: 0.3, z: -v.dir.z }); else F.blood(v.at, v.dir, false); this.hud.mark(false, v.head); break;
      case 'kill': this.body(v.id)?.fall(v.dir, v.hard, v.vel, v.head); if (v.how !== 'blast') F.blood(v.at, v.dir, true); S.flesh(v.at); this.row = this.rowT > 0 ? this.row + 1 : 1; this.rowT = 2.6; S.kill(v.head, this.row); this.hud.mark(true, v.head); this.hud.pop(v.score, v.tags.length ? v.tags : ['']); break;
      case 'hurt': S.hurt(); this.hurtK = Math.min(1, this.hurtK + 0.25 + v.dmg * 0.02); kick(0.16 + v.dmg * 0.01); if (v.from) this.hud.from(Math.atan2(-(v.from.x - p.x), -(v.from.z - p.z))); break;
      case 'whip': S.whip(v.at); kick(0.05); break;
      case 'reload': { const L = v.len * 1000, end = v.empty && v.gun !== 'shotgun' ? 0.8 : 1; if (v.gun === 'shotgun') break; setTimeout(() => p.reload > 0 && S.mech('magout'), L * 0.2 * end); setTimeout(() => p.reload > 0 && S.mech('magin'), L * 0.56 * end); if (v.empty) setTimeout(() => p.reload > 0 && S.mech(v.gun === 'sniper' ? 'rebolt' : 'bolt'), L * 0.8); break; }
      case 'part': S.mech('shell'); break; case 'loaded': break; case 'dry': S.mech('dry', 0.4); break; case 'swap': H.swap(); S.swish(0.22); S.mech('magin', 0.16); break; case 'optic': S.mech('shell', 0.3); this.hud.note(`${OPTICS[v.id].name}. ${OPTICS[v.id].line}`, 1.8); break;
      case 'jump': S.swish(0.16); break; case 'land': this.dipV -= Math.min(3.2, v.v * 0.2); H.land(v.v); S.land(v.v); break; case 'slide': S.slide(); F.dust(p, 1); break; case 'mantle': S.climb(); break; case 'melee': H.melee(); S.melee(v.hit); if (v.hit) kick(0.35); break; case 'pin': S.pin(); break; case 'throw': S.swish(0.34); break; case 'bounce': S.bounce(v.at); break; case 'foenade': S.alert(v.at); break;
      case 'blast': { F.blast(v.at, v.r / 5.6); S.blast(v.at); const d = this.v.set(v.at.x, v.at.y, v.at.z).distanceTo(st.cam.position); kick(Math.max(0, 1 - d * 0.045)); break; }
      case 'drum': F.mend(); { const q = s.s.drums[v.i]; F.burn({ x: q.x0 + 0.28, y: q.y0, z: q.z0 + 0.28 }, 0.7, 9); } break; case 'pane': st.shatter(v.i); F.shatter(PANES[v.i].a, PANES[v.i].b, v.at, v.dir); S.glass(v.at); break;
      case 'got': S.got(); if (v.what in GUNS) this.hud.note(GUNS[v.what as GunId].name); else if (v.what === 'rounds') this.hud.note(`+${v.n} rounds`, 1); else if (v.what === 'nade') this.hud.note('+1 grenade', 1.2); else if (v.what === 'ammo') this.hud.note('Ammunition full', 1.4); else if (v.what === 'papers') this.hud.note(`Papers ${v.n} of 5`); else if (v.what === 'charge') { this.charge.position.set(11.12, 9.95, 15.3); this.charge.rotation.set(0, Math.PI / 2, 0); this.charge.rotateX(Math.PI / 2); this.charge.visible = true; S.pin(); this.hud.note('Stand clear', 1.6); } break;
      case 'spot': { const f = s.foes.find((q) => q.id === v.id); if (f) S.alert(f); break; }
      case 'stage': { this.task = v.task; if (v.n > this.prog.far) { this.prog.far = v.n; this.prog.save(); } if (!(v.n === 9 && s.mission.spool > 0)) this.hud.title(v.n); if (v.n) S.task(); break; }
      case 'say': this.say(v.id, v.id === 'breach' || v.id === 'scuttle' || v.id === 'ready'); break; case 'check': break;
      case 'breach': this.charge.visible = false; F.blast({ x: 10.2, y: 10.2, z: 15.3 }, 0.55); S.blast({ x: 11.4, y: 10, z: 15.3 }); S.slow(); this.white = 0.22; kick(0.8); this.doorFly.t = 0; this.doorFly.v.set(-9, 2.5, 1); st.doors.get('bridge')!.visible = true; break;
      case 'open': if (v.id === 'aft') { const d = st.doors.get('aft')!; d.visible = false; } break;
      case 'scuttle': S.boom(1.5); S.slow(); kick(1); this.white = 0.25; this.dipV -= 4; F.blast({ x: -3, y: 2, z: -50 }, 5); F.blast({ x: 4, y: 2, z: -24 }, 4); break;
      case 'rumble': kick(v.k * 0.8); S.boom(0.35 + v.k * 0.6); if (v.at && v.at.z < p.z - 18) F.blast(v.at, 2.4); break; case 'engine': S.got(); break;
      case 'dead': this.state = 'dead'; this.endT = 2.4; this.hud.dark(true, v.why, 'Back to where this part began'); S.hush(); S.hurt(); break;
      case 'won': this.state = 'leave'; this.endT = 0; this.hud.play(false); this.hud.dark(false); this.hands.show(false); S.away(); this.queue.length = 0; this.say('away', true); setTimeout(() => this.stage.film.set('white', 0), 0); this.sim.ev = []; return;
    }
    s.ev.length = 0;
  }
  /** for tests */
  foe(f: Foe) { return this.body(f.id); } where(): V3 { return this.sim.p; } stageName() { return STAGES[this.sim.mission.n].id; }
}
