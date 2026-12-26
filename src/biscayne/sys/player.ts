import * as THREE from 'three/webgpu';
import { KIND, type Ctx, type Mover, type System } from '../ctx';
import { LIGHT, PAINTS, SPECS, type CarSpec, type CarView, type HeroId } from '../cars/api';
import { CarSim, Hands } from '../play/sim';
import { specOf } from '../play/specs';
import { Body, type Bump } from '../play/collide';
import { SEA, citySurface } from '../play/surface';
import { Cameras, Photo, VIEWS } from '../play/cameras';
import { Controls, type Act } from '../play/input';
import { Bot } from '../play/bot';
import { Tiles, loadCity, type City } from '../play/city';
import { Fun, type Toast } from '../play/fun';
import { Fx } from '../play/fx';
import { RoadMarks } from '../play/marks';
import { Title } from '../play/title';
import { Garage } from '../play/garage';
import type { Way } from '../play/net';
import { keep, saved, type ViewName } from '../play/save';
/** The player: the car as a machine (play/sim.ts), what it meets (collide.ts), where it is seen from (cameras.ts), what the keys do.
 *  `ctx.sys.player` for others: sim, spec, screen, city, route, fun, settings, `jump(place)`, `setCar(id, paint)`, `open(screen)`.
 *  ?drive=1 no title  ?place=id  ?car=id  ?paint=key  ?auto=1 a bot drives along the lanes  ?view=chase|far|hood|bumper|cockpit|film */
export type Screen = 'title' | 'drive' | 'garage' | 'settings' | 'map' | 'photo' | 'pause';
/** hours that T steps through */
export const HOURS: [number, string][] = [[8.2, 'Morning'], [11, 'Late morning'], [14, 'Afternoon'], [17.6, 'Golden hour'], [18.6, 'Dusk'], [20.5, 'Night'], [1, 'Small hours']];
const PLAYER_ID = 1e6, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), V = THREE.Vector3;
class Player implements System {
  name = 'player'; c!: Ctx; sim!: CarSim; spec!: CarSpec; id: HeroId = 'fulgor'; view: CarView | null = null; body!: Body; hands = new Hands(); keys!: Controls; cams!: Cameras; photo!: Photo; city!: City; fun!: Fun; fx!: Fx; marks!: RoadMarks; title!: Title; garage!: Garage; saved = saved; settings = saved.settings;
  screen: Screen = 'title'; /** what settings and garage go back to */ private from: Screen = 'title'; /** 1 = black */ fade = 1; private fadeTo = 0; private job: (() => void | Promise<unknown>) | null = null; /** the line to follow on the map */ route: (Way & { name: string }) | null = null; street = ''; zone: { id: string; name: string } | null = null; bot: Bot | null = null; me!: Mover; lights = 0; horn = false; /** 0 dry, then seconds in the water */ sunk = 0; /** wheels: kerb thumps and so on for the sound, taken away by it */ thumps: { k: number; wheel: number }[] = []; toasts: Toast[] = []; hourTo: number | null = null;
  private tiles: Tiles | null = null; private last = 0; private tick = 0; private stuck = 0; private gearWas = 1; private pressR = 0; private scareT = 0; private autoOn = false; private blend: { t: number; p: THREE.Vector3; q: THREE.Quaternion; fov: number } | null = null; private frozen = false; private spots = new Map<HeroId, CarView>(); private ghost: any = null; private flashT = 0; private wayT = 0; private zoneT = 0; private offT = 0; private told = new Map<string, number>();
  async init(c: Ctx) {
    this.c = c; const q = c.q; c.progress('player', .1); this.city = await loadCity(); c.progress('player', .5); if (!c.sys.ground) this.tiles = new Tiles(c, this.city);
    this.keys = new Controls(c.renderer.domElement); this.cams = new Cameras(c); this.photo = new Photo(c); this.fun = new Fun(c, this.city, (t) => this.say(t)); this.fx = new Fx(c); this.marks = new RoadMarks(c, this.fun); this.title = new Title(c, this); this.garage = new Garage(c, this);
    const s = this.settings; this.cams.view = (q.get('view') as ViewName) || s.camera; this.id = (q.get('car') as HeroId) in SPECS && SPECS[q.get('car') as HeroId].kind === 'hero' ? q.get('car') as HeroId : saved.car; this.setCar(this.id, q.get('paint') ?? undefined, false);
    if (!q.has('hour')) c.env.hour = s.hour; if (!q.has('rain') && !q.has('cloud')) this.weather(s.weather, true);
    this.me = { id: PLAYER_ID, kind: 'player', x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, hl: this.spec.length / 2, hw: this.spec.width / 2, mass: this.spec.mass, struck: () => {} /* (blows are worked out here, in collide.ts, for both sides) */ }; c.movers.all.add(this.me); this.mount();
    const at = q.get('at')?.split(',').map(Number), p = this.city.places.find((p) => p.id === q.get('place')) ?? this.city.places[0]; if (at && !q.has('place')) { const n = this.city.net.near(at[0], at[1], undefined, at[2], 400); await this.put(n?.x ?? at[0], n?.z ?? at[1], n?.yaw ?? at[2] ?? 0, n?.y); } else await this.put(p.x, p.z, p.yaw, p.y);
    this.autoOn = q.get('auto') === '1'; const straight = q.get('drive') === '1' || this.autoOn || (q.has('only') && !q.has('title')) || q.has('cam'); this.screen = straight ? 'drive' : 'title'; if (straight) this.fade = 0; else this.title.start();
    c.on('prop_down', (e: any) => { if (e.by !== PLAYER_ID) return; const v = this.sim.speed || 1; this.sim.tap(-this.sim.vx / v, -this.sim.vz / v, e.x, e.z, Math.min(400, e.mass * .6)); this.view?.hit(e.x, e.y + .5, e.z, -this.sim.vx / v, 0, -this.sim.vz / v, Math.min(9, v * .4)); this.cams.bump(.3); this.keys.rumble(.6, .5, 120); this.fun.crash(e.mass > 60 ? v : 0); });
    c.progress('player', 1);
  }
  say(t: Toast) { this.toasts.push(t); }
  /** a new car body for the same place */
  private mount() { const s = specOf(this.id); void s; this.body = new Body(this.sim, this.c.solids, this.c.movers, this.me, this.spec, (b) => this.bumped(b)); this.sim.after = () => this.body.step(this.dtStep); this.sim.hurt.set(this.settings.damage); this.me.hl = this.spec.length / 2; this.me.hw = this.spec.width / 2; this.me.mass = this.spec.mass; }
  private dtStep = 1 / 240; /** the last place where all was well */ private sane = [0, 2, 0, 0];
  setCar(id: HeroId, paint?: string, remember = true) {
    const old = this.sim, was = this.view; this.spec = SPECS[id]; const drift = this.settings.handling === 'drift', sim = new CarSim(specOf(id), this.surface ??= citySurface(this.c.ground, (x, z) => this.city.known(x, z)), drift); if (drift) sim.assist = 1; this.sim = sim; const col = paint && PAINTS[paint] ? paint : saved.paint[id];
    if (!was || was.id !== id) { let v = this.spots.get(id) ?? null; if (!v && this.c.sys.cars?.make) { v = this.c.sys.cars.make(id, { paint: col }) as CarView; this.spots.set(id, v); } for (const o of this.spots.values()) o.group.visible = o === v; this.view = v ?? this.plain(); } else if (paint) was.repaint(paint); if (paint && this.view && was?.id !== id) this.view.repaint(paint);
    this.id = id; if (remember) { saved.car = id; if (col) saved.paint[id] = col; keep(); } if (old && this.me) { sim.place(old.x, old.z, old.yaw, 0, old.y + .5); this.mount(); } this.view?.inside(this.cams.view === 'cockpit' && this.screen === 'drive');
  }
  private surface: any;
  /** no cars part: a box with wheels, so that the rest can be tried */
  private plain(): CarView { const s = this.spec, g = new THREE.Group(), m = new THREE.MeshStandardNodeMaterial({ color: 0xd24a10, roughness: .4 }), b = new THREE.Mesh(new THREE.BoxGeometry(s.width, .6, s.length), m), t = new THREE.Mesh(new THREE.BoxGeometry(s.width * .7, .45, s.length * .4), m); b.position.set(0, .5, s.ahead); t.position.set(0, .95, s.ahead - .2); b.castShadow = true; g.add(b, t); g.rotation.order = 'YXZ'; this.c.scene.add(g); const st: any = {}; return { id: this.id, spec: s, group: g, state: st, set(o) { Object.assign(st, o); if (o.x !== undefined) { g.position.set(st.x, st.y, st.z); g.rotation.set(st.pitch, st.yaw, st.roll); } }, hit() {}, damage: 0, repair() {}, inside(on) { g.visible = !on; }, eye: (o) => { g.updateMatrixWorld(); return o.set(...s.eye).applyMatrix4(g.matrixWorld); }, repaint() {}, screen() {}, remove() { g.removeFromParent(); } }; }
  /** puts the car somewhere at once (the ground there must arrive first) */
  async put(x: number, z: number, yaw: number, y?: number, v = 0) {
    this.frozen = true; const f = this.c.focus; f.x = x; f.z = z; f.y = y ?? 3; f.vx = f.vz = 0; f.yaw = yaw; this.sim.x = x; this.sim.z = z; this.sim.y = y ?? 3; await this.tiles?.around(x, z); const t0 = performance.now(); while (!this.c.ground.loaded(x, z) && this.city.known(x, z) && performance.now() - t0 < 15000) { this.c.sys.ground?.update?.(1 / 60, 0); await new Promise((r) => setTimeout(r, 30)); }
    this.sim.place(x, z, yaw, v, (y ?? this.c.ground.at(x, z)?.y ?? 2) + .5); this.sim.hurt.mend(); this.view?.repair(); this.hands.reset(); this.cams.cut(); this.sunk = 0; this.stuck = 0; if (this.bot) this.bot = null; this.frozen = false; this.show(0); this.follow();
  }
  /** fades to black, does it, fades back */
  black(job: () => void | Promise<unknown>) { if (this.job) return; this.fadeTo = 1; this.job = job; }
  jump(p: { x: number; z: number; yaw: number; y: number; name?: string } | string) { if (typeof p === 'string') { const f = this.city.places.find((q: any) => q.id === p); if (!f) return; p = f; } const to = p; this.black(() => this.put(to.x, to.z, to.yaw, to.y)); }
  /** back on the nearest lane, mended */
  reset() { const s = this.sim, N = this.city.net, road = (l: number) => N.a.kind[l] === 0, y = Math.max(1, s.y), n = N.near(s.x, s.z, y, s.yaw, 160, road) ?? N.near(s.x, s.z, y, s.yaw, 4000, road); if (n) this.black(() => this.put(n.x, n.z, n.yaw, n.y)); }
  setRoute(p: { x: number; z: number; y?: number; yaw?: number; name: string } | null) { this.route = null; if (!p) return; const n = this.city.net, s = this.sim, a = n.near(s.x, s.z, s.y, s.yaw, 200), b = n.near(p.x, p.z, p.y, undefined, 200), w = a && b && n.way(a, b); if (w) this.route = { ...w, name: p.name }; else this.say({ title: 'No road leads there', kind: 'bad' }); }
  open(s: Screen) {
    if (s === this.screen) return; const was = this.screen; if (s === 'garage') { this.from = was; this.black(async () => { this.screen = 'garage'; await this.garage.enter(); }); return; } if (was === 'garage') { this.black(async () => { await this.garage.leave(); this.screen = s === 'title' ? 'title' : 'drive'; if (this.screen === 'title') this.title.start(true); this.view?.inside(this.screen === 'drive' && this.cams.view === 'cockpit'); }); return; }
    if (s === 'settings') this.from = was; if (was === 'settings' && s !== 'title' && s !== 'drive') s = this.from; if (was === 'photo') { this.photo.end(); this.cams.cut(); } if (s === 'photo') this.photo.start(new V(this.sim.x + this.sim.F[0] * this.spec.ahead, this.sim.y + .62, this.sim.z + this.sim.F[2] * this.spec.ahead), this.sim.yaw); if (was === 'title' && s === 'drive') { const cam = this.c.camera; this.blend = { t: 0, p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov }; this.cams.cut(); saved.intro = 1; keep(); }
    this.screen = s; this.view?.inside(s === 'drive' && this.cams.view === 'cockpit'); this.c.sys.timeScale = s === 'photo' || s === 'map' || s === 'pause' || (s === 'settings' && this.from !== 'title') ? 1e-4 : 1; this.c.emit('screen', { screen: s });
  }
  /** one step back: what Escape does */
  back() { const s = this.screen; if (s === 'drive') this.open('pause'); else if (s === 'settings') { const to = this.from; this.screen = 'pause'; this.open(to === 'settings' ? 'pause' : to); if (to === 'pause') { this.screen = 'pause'; this.c.emit('screen', { screen: 'pause' }); } } else if (s === 'garage') this.open(this.from === 'title' ? 'title' : 'drive'); else if (s !== 'title') this.open('drive'); }
  setView(v: ViewName) { this.cams.view = v; this.settings.camera = v; keep(); this.cams.cut(); this.view?.inside(v === 'cockpit' && this.screen === 'drive'); this.c.emit('camera', { mode: v }); }
  setHandling(h: 'grip' | 'drift') { this.settings.handling = h; keep(); const o = this.sim, sp = o.speed; this.setCar(this.id, undefined, false); this.sim.place(o.x, o.z, o.yaw, sp > 3 ? o.v : 0, o.y + .5); }
  weather(w: 'clear' | 'cloudy' | 'rain', now = false) { this.settings.weather = w; keep(); if (now) { const e = this.c.env, t = this.sky(); e.cloud = t[0]; e.rain = t[1]; e.wet = t[1] ? 1 : 0; } }
  private sky(): [number, number] { return { clear: [.18, 0], cloudy: [.72, 0], rain: [1, .75] }[this.settings.weather] as [number, number]; }
  /** the next hour on the list, the sun moves there in a few seconds */
  nextHour() { const h = this.hourTo ?? this.c.env.hour; let k = HOURS.findIndex(([x]) => Math.abs(x - h) < .3); if (k < 0) k = HOURS.reduce((b, [x], i) => (Math.abs(x - h) < Math.abs(HOURS[b][0] - h) ? i : b), 0); const n = HOURS[(k + 1) % HOURS.length]; this.hourTo = n[0]; this.settings.hour = n[0]; keep(); this.say({ title: n[1], kind: 'info' }); }
  private act(a: Act) {
    if (a === 'back') { this.back(); return; } const drive = this.screen === 'drive'; if (a === 'photo') { if (drive) this.open('photo'); else if (this.screen === 'photo') this.open('drive'); return; } if (a === 'map') { if (drive || this.screen === 'map') this.open(drive ? 'map' : 'drive'); return; } if (a === 'radio') { this.c.sys.audio?.nextStation?.(); return; } if (!drive) return;
    if (a === 'camera') { const i = VIEWS.findIndex((v) => v.id === this.cams.view), n = VIEWS[(i + 1) % VIEWS.length]; this.setView(n.id); this.say({ title: n.name, kind: 'info' }); } else if (a === 'reset') this.reset(); else if (a === 'time') this.nextHour(); else if (a === 'lights') { this.lights = (this.lights + 1) % 3; this.say({ title: ['Lights automatic', 'Low beam', 'High beam'][this.lights], kind: 'info' }); this.flashT = this.lights === 2 ? 0 : .12; } else if (a === 'hud') { this.settings.hud = !this.settings.hud; keep(); } else if (a === 'weather') { const o = ['clear', 'cloudy', 'rain'] as const, n = o[(o.indexOf(this.settings.weather) + 1) % 3]; this.weather(n); this.say({ title: { clear: 'Clear sky', cloudy: 'Clouds', rain: 'Rain' }[n], kind: 'info' }); }
    else if ((a === 'up' || a === 'down') && this.settings.manual) this.sim.change(a === 'up' ? 1 : -1); else if (a === 'enter' && this.fun.here && !this.fun.run && this.sim.speed < 14) this.sprint(this.fun.here);
  }
  sprint(s: any) { this.black(async () => { this.screen = 'drive'; this.c.sys.timeScale = 1; await this.put(s.x, s.z, s.yaw, s.y); this.fun.begin(s); this.route = { ...s.way, name: s.to.name }; }); }
  private bumped(b: Bump) {
    const c = this.c, s = this.sim, k = Math.min(1, b.v / 14); if (b.what === 'person') { this.cams.bump(.1); c.emit('scare', { x: b.x, z: b.z, r: 22, why: 'hit' }); c.emit('play:person', b); return; }
    this.cams.bump(.2 + k); this.keys.rumble(.4 + k, .3 + k, 120 + 200 * k); if (b.v > 1.5) { c.emit('crash', { x: b.x, y: b.y, z: b.z, v: b.v, by: PLAYER_ID, with: b.with?.id, what: b.what }); if (b.v > 3) c.emit('scare', { x: b.x, z: b.z, r: 12 + b.v * 1.2, why: 'crash' }); }
    if (b.v > 1.2 && this.settings.damage) { this.view?.hit(b.x, b.y, b.z, b.nx, 0, b.nz, b.v); const lx = (b.x - s.x) * s.L[0] + (b.z - s.z) * s.L[2], lz = (b.x - s.x) * s.F[0] + (b.z - s.z) * s.F[2]; for (const t of s.hurt.take(lx, lz, b.nx * s.L[0] + b.nz * s.L[2], b.nx * s.F[0] + b.nz * s.F[2], b.v, b.what === 'car' ? 'car' : b.what === 'post' ? 'post' : 'wall', Math.max(0, b.v - 3) * .011, [], s.wheels, this.id === 'marea' || this.id === 'fulgor' ? 1 : 0)) this.say({ title: t, kind: 'bad' }); }
    if (b.v > 2.2 || (b.what === 'wall' && s.scrape > .3)) this.fx.sparks(b.x, b.y, b.z, b.nx, b.nz, s.vx, s.vz, Math.min(26, 3 + b.v * 1.3)); this.fun.crash(b.v);
  }
  /** ground under the car is water: it splashes, floats a moment, goes down; then back on a road */
  private water(dt: number) {
    const s = this.sim, wet = s.y < .1 && s.wheels.every((w) => w.kind === KIND.water); if (!this.sunk && wet) { this.sunk = .001; this.fx.splash(s.x + s.F[0] * 1.5, s.z + s.F[2] * 1.5, s.vx, s.vz, Math.min(1.6, .5 + s.speed / 25)); this.c.emit('play:splash', { x: s.x, z: s.z, v: s.speed }); this.cams.bump(.8); this.fun.crash(9); } if (!this.sunk) return; this.sunk += dt;
    const k = Math.exp(-dt * 2.2); s.vx *= k; s.vz *= k; s.vy += ((this.sunk < 1.3 ? Math.max(-1.5, Math.min(2, (-.28 - s.y) * 3)) : -.85) - s.vy) * Math.min(1, dt * 11); s.w[0] = s.w[1] = s.w[2] = 0; if (this.sunk > .6) { const a = dt * .13, F = s.F, U = s.U; for (let i = 0; i < 3; i++) { const f = F[i]; F[i] -= U[i] * a; U[i] += f * a; } } if (Math.random() < dt * 9) this.fx.puff({ x: s.x + (Math.random() - .5) * 3, y: .05, z: s.z + (Math.random() - .5) * 3, r: .15, grow: .5, life: .7, a: .5, cr: .85, cg: .92, cb: .93, vy: .4 }); if (this.sunk > 3.4 && !this.job) this.reset();
  }
  update(dt: number) {
    const c = this.c, now = performance.now(), real = Math.min(.1, this.last ? (now - this.last) / 1000 : dt); this.last = now; const s = this.sim; this.tick++; const live = c.sys.timeScale !== 1e-4 && !this.frozen, drive = this.screen === 'drive';
    for (const a of this.keys.pressed()) this.act(a); const h = this.keys.read(), k = this.keys; const paused = !live;
    // fade and what waits behind it
    if (this.fadeTo !== this.fade) { const d = real / (this.fadeTo ? .22 : .5); this.fade = this.fadeTo > this.fade ? Math.min(1, this.fade + d) : Math.max(0, this.fade - d); } if (this.job && this.fade >= 1) { const j = this.job; this.job = async () => {}; void Promise.resolve(j()).then(() => new Promise((r) => setTimeout(r, 140))).finally(() => { this.job = null; this.fadeTo = 0; }); }
    if (live) {
      // ---- the driver
      let inp = { throttle: 0, brake: 0, steer: 0, hand: 0, reverse: false }; this.horn = drive && h.horn; if (this.autoOn && drive) inp = this.auto(dt) as any; else if (drive && !this.sunk && !(this.fun.run && this.fun.run.wait > 0)) { const d = this.hands.drive(Math.max(dt, .001), s, h.steer, h.throttle, h.brake, h.stick); inp = { ...d, hand: h.hand, reverse: h.brake > .1 }; } else if (!drive || this.sunk || this.fun.run) { inp.hand = 1; if (!drive) inp.brake = s.speed > 1 ? .5 : 0; }
      s.assist = this.settings.help; s.wet = c.env.wet; s.manual = this.settings.manual && !this.autoOn; if (s.manual && s.v < .5 && s.gear > 1 && h.throttle < .1) s.gear = 1;
      // ---- the machine: whole steps that end at this picture
      this.body.look(); const n = Math.max(1, Math.round(dt * 240)), e = this.dtStep = dt / n; for (let i = 0; i < n; i++) { s.step(e, inp); if (s.kerb) { this.thumps.push({ k: s.kerb, wheel: s.kerbAt }); if (s.kerb > .25) { this.cams.bump(s.kerb * .35); this.keys.rumble(s.kerb * .7, s.kerb, 70); } if (s.kerb > 1.05 && s.speed > 18 && this.settings.damage) this.fx.sparks(s.x + s.F[0], s.y + .1, s.z + s.F[2], 0, 0, s.vx, s.vz, 5); s.kerb = 0; } } if (this.thumps.length > 8) this.thumps.splice(0, this.thumps.length - 8);
      if (s.hurt.step(dt, s.thr * Math.min(1, s.rpm / s.spec.redline), s.speed)) this.say({ title: 'Engine overheated', sub: 'R mends the car', kind: 'bad' });
      if (!Number.isFinite(s.x + s.y + s.z + s.vx + s.vz + s.F[0])) { console.warn('[player] lost its numbers', JSON.stringify(inp), this.sane); const g = this.sane; s.L = [1, 0, 0]; s.U = [0, 1, 0]; s.F = [0, 0, 1]; s.steer = 0; this.bot = null; this.hands.reset(); s.place(g[0], g[2], g[3], 0, g[1] + .5); } else if (this.tick % 30 === 0 && s.air < .1) this.sane = [s.x, s.y, s.z, s.yaw];
      this.water(dt); if (s.gear !== this.gearWas) { c.emit('play:shift', { up: s.gear > this.gearWas }); this.gearWas = s.gear; if (s.speed > 6) this.keys.rumble(.12, .2, 50); }
      if (s.slipR > .16 || s.slipF > .16) if (this.tick % 5 === 0) this.keys.rumble(.05, Math.min(.35, Math.max(s.slipR, s.slipF)), 90);
      // upside down, off the map, fallen through: back to a road
      const B = this.city.bounds; if ((s.flipped > 2 || s.y < SEA - 3 || s.x < B[0] + 6 || s.x > B[2] - 6 || s.z < B[1] + 6 || s.z > B[3] - 6) && !this.job) { if (s.x < B[0] + 6 || s.x > B[2] - 6 || s.z < B[1] + 6 || s.z > B[3] - 6) this.say({ title: 'The map ends here', kind: 'info' }); s.vx = s.vz = 0; this.reset(); }
      this.fx.wheels(dt, s, c.env.wet, KIND.water); this.scareT -= dt; if (this.scareT < 0) { this.scareT = .35; if (this.horn) { c.emit('horn', { x: s.x, z: s.z }); } if (s.speed > 5 && s.wheels.some((w) => w.kind === KIND.sidewalk || w.kind === KIND.path || w.kind === KIND.sand)) c.emit('scare', { x: s.x + s.vx * .7, z: s.z + s.vz * .7, r: 5 + s.speed * .7, why: 'car' }); }
      this.fun.update(dt, s, drive && !this.sunk, !this.autoOn); this.runGhost(); if (this.tiles && this.tick % 20 === 0) void this.tiles.around(s.x + s.vx, s.z + s.vz);
    }
    this.fx.update(live ? dt : 0); this.follow(); if (this.tick % 12 === 0) this.whereAmI(dt * 12); if (this.tick % 40 === 7) this.marks.update(); this.day(real, live); this.show(live ? dt : 0);
    // ---- the picture
    if (!c.sys.freeCam) {
      if (this.screen === 'title' || (this.screen === 'settings' && this.from === 'title')) this.title.camera(real); else if (this.screen === 'garage') this.garage.update(real, k.drag ? k.mx : 0, k.drag ? k.my : 0, k.wheel, h); else if (this.screen === 'photo') this.photo.update(real, k.mx, k.my, k.wheel, h.fly, h.fast);
      else { const L = this.cams.look; L.behind = h.behind && drive; if (drive) { if (this.settings.mouse || k.kind === 'touch') this.cams.turn(real, k.mx * .005 + h.lookX * real * 2.6, k.my * .004 + h.lookY * real * 1.6, k.drag, s.speed); } if (!paused || this.tick < 9) { this.cams.shake = this.settings.shake; this.cams.update(dt, s, this.view, { ...this.spec, ahead: this.spec.ahead, eye: this.spec.eye }); if (this.blend) { const b = this.blend, cam = c.camera; b.t += real / 2.1; const e = b.t >= 1 ? 1 : b.t * b.t * b.t * (b.t * (b.t * 6 - 15) + 10); this.round(b, e); cam.fov = b.fov + (cam.fov - b.fov) * e; cam.updateProjectionMatrix(); if (b.t >= 1) this.blend = null; } } }
    }
    k.mx = k.my = k.wheel = 0;
  }
  /** from the title's view to the driving one: round the car, not through it */
  private round(b: { p: THREE.Vector3; q: THREE.Quaternion }, e: number) { const cam = this.c.camera, s = this.sim, o = new V(s.x + s.F[0] * this.spec.ahead, s.y + .6, s.z + s.F[2] * this.spec.ahead), end = cam.position.clone(), q1 = cam.quaternion.clone(), a = b.p.clone().sub(o), z = end.clone().sub(o), ra = Math.hypot(a.x, a.z), rz = Math.hypot(z.x, z.z), t0 = Math.atan2(a.x, a.z), t = t0 + wrap(Math.atan2(z.x, z.z) - t0) * e, r = ra + (rz - ra) * e + Math.sin(e * Math.PI) * .9; cam.position.set(o.x + Math.sin(t) * r, o.y + a.y + (z.y - a.y) * e + Math.sin(e * Math.PI) * .95, o.z + Math.cos(t) * r); cam.up.set(0, 1, 0); cam.lookAt(o); const mid = cam.quaternion.clone(); cam.quaternion.copy(e < .5 ? b.q.clone().slerp(mid, Math.min(1, e * 2.6)) : mid.slerp(q1, Math.max(0, (e - .4) / .6))); }
  /** what others read: where the player is */
  private follow() { const s = this.sim, f = this.c.focus, m = this.me; if (this.screen !== 'garage') { f.x = s.x; f.y = s.y; f.z = s.z; f.vx = s.vx; f.vz = s.vz; f.yaw = s.yaw; } if (!m) return; m.x = s.x + s.F[0] * this.spec.ahead; m.z = s.z + s.F[2] * this.spec.ahead; m.y = s.y; m.vx = s.vx; m.vz = s.vz; m.yaw = s.yaw; }
  private whereAmI(dt: number) {
    const s = this.sim, z = this.city.zone(s.x, s.z); this.zoneT = z && z.id !== this.zone?.id ? this.zoneT + dt : 0; /* (a second to be sure: roads run along the borders) */ if (z && this.zoneT > (this.zone ? 1.4 : 0)) { const first = !this.zone; this.zoneT = 0; this.zone = z; this.c.emit('zone', z); const t = performance.now(); if (!first && this.screen === 'drive' && t - (this.told.get(z.id) ?? -1e9) > 9e4) this.c.emit('play:district', z); this.told.set(z.id, t); } const n = this.city.street(s.x, s.z, s.y, s.yaw); if (n) this.offT = 0; else if ((this.offT += dt) > 4) this.street = ''; if (n && n !== this.street) { this.street = n; this.c.emit('street', { name: n }); } this.view?.screen({ street: this.street, song: this.c.sys.audio?.song?.() ?? '', heading: s.yaw });
    // the line on the map: gone when we are there, worked out again when we leave it
    const r = this.route; if (r) { const e = r.p.length; if ((r.p[e - 3] - s.x) ** 2 + (r.p[e - 1] - s.z) ** 2 < 700) { if (!this.fun.run) this.say({ title: r.name, sub: 'You have arrived', kind: 'place' }); this.route = null; } else { let d = 1e9; for (let i = 0; i < e; i += 3) d = Math.min(d, (r.p[i] - s.x) ** 2 + (r.p[i + 2] - s.z) ** 2); this.wayT = d > 2500 ? this.wayT + dt : 0; if (this.wayT > 1.5) { this.wayT = 0; const name = r.name, x = r.p[e - 3], y = r.p[e - 2], zz = r.p[e - 1]; this.setRoute({ x, y, z: zz, name }); } } }
  }
  /** time of day and weather move towards what is wished */
  private day(real: number, live: boolean) { const e = this.c.env, [cl, ra] = this.sky(); if (this.c.q.has('hold')) return; if (this.hourTo !== null) { const d = ((this.hourTo - e.hour + 36) % 24) - 12, step = Math.min(Math.abs(d), real * Math.max(.5, Math.abs(d)) * 1.3); if (Math.abs(d) < .02) { e.hour = this.hourTo; this.hourTo = null; } else e.hour = (e.hour + Math.sign(d) * step + 24) % 24; } else if (this.settings.moving && live) { e.hour = (e.hour + real / 60) % 24; this.settings.hour = e.hour; }
    if (!this.c.q.has('cloud')) e.cloud += (cl - e.cloud) * Math.min(1, real * .35); if (!this.c.q.has('rain')) { const want = cl > .9 && e.cloud < .8 ? 0 : ra; e.rain += Math.max(-real * .25, Math.min(real * .2, want - e.rain)); } if (!this.c.q.has('wet')) e.wet = Math.max(0, Math.min(1, e.wet + real * (e.rain > .05 ? e.rain * .09 : -.012))); }
  /** hands the state of the machine to the car that is drawn */
  private show(dt: number) {
    const s = this.sim, v = this.view, e = this.c.env; if (!v || this.screen === 'garage') return; const pitch = Math.asin(Math.max(-1, Math.min(1, -s.F[1]))), cp = Math.cos(pitch) || 1, roll = Math.asin(Math.max(-1, Math.min(1, s.L[1] / cp))), dark = e.night > .25 || e.rain > .15 || (e.cloud > .85 && e.night > .1); this.flashT = Math.max(0, this.flashT - dt); let li: number = LIGHT.drl; if (dark || this.lights) li |= LIGHT.low; if (this.lights === 2 || this.flashT > 0) li |= LIGHT.high; if (s.reversing) li |= LIGHT.reverse; if (s.brk > .03) li |= LIGHT.brake; const hot = Math.max(s.wheels[0].Tb, s.wheels[2].Tb);
    v.set({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch, roll, heave: 0, bodyPitch: 0, bodyRoll: 0, spin: s.spin, steer: [-s.steer, -s.steer, 0, 0], susp: s.drop, hand: -s.steer * 13.5, lights: li, brake: s.brk, heat: Math.max(0, Math.min(1, (hot - 380) / 380)), speed: s.speed, rpm: s.rpm, gear: s.reversing ? -1 : s.gear, throttle: s.thr, wing: s.speed > 30 ? 1 : 0, wipers: e.rain > .5 ? 2 : e.rain > .08 ? 1 : 0, dirt: Math.min(.8, (v.state.dirt ?? .1) + dt * (s.off * s.speed * .0009)) });
  }
  // ---- the driver of ?auto=1
  private auto(dt: number) {
    const s = this.sim, net = this.city.net; if (!this.bot || this.bot.done) { const n = net.near(s.x, s.z, s.y, s.yaw, 200); if (!n) return { throttle: 0, brake: 1, steer: 0, hand: 0, reverse: false }; this.bot = new Bot(net.wander(n, 2600), 4.5, Number(this.c.q.get('top') ?? 24)); this.stuck = 0; }
    let room = 1e9, vA = 0; const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw); for (const m of this.c.movers.near(s.x + fx * 18, s.z + fz * 18, 24)) { if (m === this.me || Math.abs(m.y - s.y) > 2.5) continue; const dx = m.x - s.x, dz = m.z - s.z, a = dx * fx + dz * fz, w = Math.abs(dx * fz - dz * fx) - Math.abs(-s.steer) * a * .3; if (a > 0 && w < 1.1 + m.hw && a - m.hl - 2.4 < room) { room = Math.max(0, a - m.hl - 2.4); vA = Math.max(0, m.vx * fx + m.vz * fz); } }
    this.stuck = s.speed < .6 ? this.stuck + dt : 0; if (this.stuck > 14 || Math.abs(this.bot.off) > 9) { this.stuck = 0; const n = net.near(s.x, s.z, s.y, s.yaw, 300); this.bot = null; if (n && !this.job) this.black(() => this.put(n.x, n.z, n.yaw, n.y)); return { throttle: 0, brake: 1, steer: 0, hand: 0, reverse: false }; } return this.bot.drive(s, dt, room, vA);
  }
  private runGhost() { const g = this.fun.ghost(), f = this.c.sys.cars?.fleet; if (!g) { if (this.ghost) { this.ghost.remove(); this.ghost = null; } return; } this.ghost ??= f?.add('coupe', { paint: 0xe8f4f4, driver: true, seed: 5 }); const y = this.c.ground.at(g[0], g[2], g[1] + .5)?.y ?? g[1]; const p = this.gw; const d = p ? Math.hypot(g[0] - p[0], g[2] - p[2]) : 0; this.ga += d < 5 ? d / .35 : 0; this.gw = g; this.ghost?.set(g[0], y, g[2], g[3], 0, 0, p ? Math.max(-.4, Math.min(.4, wrap(g[3] - p[3]) * 8)) : 0, this.ga, 2); } private gw: number[] | null = null; private ga = 0;
  stats() { const s = this.sim; return { at: [+s.x.toFixed(1), +s.y.toFixed(2), +s.z.toFixed(1)], v: +s.speed.toFixed(1), gear: s.gear, rpm: Math.round(s.rpm), screen: this.screen, street: this.street, fx: this.fx.count, view: this.cams.view }; }
}
export default new Player();
