import * as THREE from 'three';
import { loadPeople, setPeopleCore, setPeopleRest, type PeopleKit } from '../people/Humans.ts';
import { GUNS, PEOPLE, person, type GunId } from './arms.ts';
import { Ctl, type Act } from './ctl.ts';
import { build, PLANS, roomAt, type PlanId } from './building.ts';
import { Body } from './folk.ts';
import { Fx } from './fx.ts';
import { Hands } from './hands.ts';
import { Lobbies } from '../boost/lobbies.ts';
import { inviteLink } from '../core/invite.ts';
import { Hud, picks, saved, type Picks } from './hud.ts';
import { GuestSide, HostSide, type Table } from './online.ts';
import type { Blow } from './light.worker.ts';
import { armMat, loadPack, LOW, mat, type ArmPart } from './look.ts';
import { dist, Match, type Actor, type Ev } from './match.ts';
import { Nav } from './nav.ts';
import type { V3 } from './panels.ts';
import { Sound } from './sound.ts';
import { Stage } from './stage.ts';

const FOV = 76;
/** settled before anything is made: how fine a picture (low is another way of drawing altogether, so it is chosen here), and which building */
export const START = { tier: 2, plan: 'tannery' as PlanId };

/** The game as one person plays it: their keys and mouse, their eyes and ears, and the match going on round them. */
export class Play {
  readonly stage: Stage;
  readonly hud = new Hud();
  readonly sound = new Sound();
  fx!: Fx;
  hands!: Hands;
  match: Match | null = null;
  me!: Actor;
  private kit!: PeopleKit;
  private arms!: Map<string, ArmPart>;
  private lite!: Map<string, ArmPart>;
  private armM!: THREE.Material;
  private nav!: Nav;
  private readonly bodies = new Map<number, Body>();
  /** everybody made so far, to be used again: making one takes a good part of a tenth of a second */
  private readonly spare = new Map<string, Body>();
  private readonly things = new Map<number, THREE.Object3D>();
  private cases: THREE.Group[] = [];
  private readonly steel: { m: THREE.Mesh; panel: number; u: number }[] = [];
  ctl!: Ctl;
  private pulled = false;
  private crouch = false;
  private blows: Blow[] = [];
  private dead = 0; private watch = -1;
  private readonly deadAt = new THREE.Vector3();
  private eyeY = 0; private bob = 0; private tilt = 0; private shake = 0; private climb: { a: V3; b: V3; top: number; t: number } | null = null;
  private seen = new Map<number, number>();
  private paused = false;
  private last = performance.now();
  readonly view = { aim: 0, spread: 0 };
  host: HostSide | null = null;
  guest: GuestSide | null = null;
  readonly lobbies = new Lobbies('kickplate');
  private coming: GuestSide | null = null;
  /** tests drive the clock themselves */
  halt = false;

  constructor(stage: Stage) { this.stage = stage; }

  async load(step: (f: number) => void) {
    setPeopleCore(['Gardener_Male_01', 'Sports_Male_01', 'Sports_Male_02', 'Male_Adult_07', 'Male_Adult_10', 'Male_Adult_12', 'Pilot_Female_01', 'Pilot_Female_02']);
    setPeopleRest(false);
    this.stage.tier = START.tier;
    [, this.arms, this.lite, this.kit] = await Promise.all([this.stage.load(START.plan, (f) => step(f * 0.8)), loadPack('arms'), loadPack('arms_lite'), loadPeople()]);
    step(0.9);
    this.armM = armMat(false);
    this.fx = new Fx(this.stage.space);
    this.stage.scene.add(this.fx.group);
    this.hands = new Hands(this.arms, this.stage.scene);
    this.hands.show(false);
    this.sound.clear = (a, b) => this.stage.space.sees(a, b);
    this.sound.volume = Number(saved.get('vol', '0.8'));
    this.nav = new Nav(this.stage.space, this.stage.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z })));
    this.cases = [0, 1].map(() => this.caseModel());
    this.stage.scene.add(...this.cases);
    for (const c of this.cases) c.visible = false;
    this.input();
    await this.warm();
    step(1);
    this.home();
    requestAnimationFrame(this.loop);
  }

  /** everything that can turn up in a round is drawn once before anyone is let in, so that nothing stops to be made ready later */
  private async warm() {
    const s = this.sound.volume;
    this.begin({ ...picks(), size: 5 }, 1);
    const m = this.match!, c = this.stage.cam, at = { x: 5, y: 1, z: 5 };
    c.position.set(5, 1.6, 7);
    c.rotation.set(0, 0, 0);
    c.updateMatrixWorld();
    this.lens(FOV);
    this.fx.explode(at, 1);
    this.fx.hit(at, { x: 0, y: 0, z: 1 }, 'metal');
    this.fx.hit(at, { x: 0, y: 0, z: 1 }, 'wood');
    this.fx.shell(at, { x: 1, y: 0, z: 0 });
    this.fx.update(0.02, 500);
    this.stage.space.boards[0].up = 127;
    this.stage.shell.update(this.stage.space.boards);
    this.on({ t: 'thing', what: 'eye', n: 1, p: at, id: 0 });
    this.on({ t: 'sheet', panel: this.stage.b.panels.all.find((p) => p.kind === 'soft' && p.ax !== 1)!.id, side: 1, u: 3, v: 0 });
    for (const [id, b] of this.bodies) { Object.assign(m.actors[id].b, { x: 3 + id * 0.4, y: 0, z: 3 }); b.update(0.02, m.actors[id], c, true); b.p.root.visible = b.gun.visible = true; }
    for (const g of this.cases) g.visible = true;
    const all: THREE.Object3D[] = [];
    this.stage.scene.traverse((o) => { if (o.frustumCulled && (o as THREE.Mesh).isMesh) { all.push(o); o.frustumCulled = false; } });
    this.hands.show(true);
    this.hands.flash.visible = true;
    await this.stage.ready();
    for (const o of all) o.frustumCulled = true;
    this.stage.space.boards[0].up = 0;
    this.stage.shell.update(this.stage.space.boards);
    this.fx.clear();
    this.sound.volume = s;
    this.end();
  }

  home(note = '') {
    this.end();
    this.hud.hud.hidden = true;
    this.hud.home((p) => this.start(p), (p) => this.open(p), (c) => this.join(c), this.lobbies, note, {
      tier: this.stage.tier, sens: this.ctl.sens, vol: this.sound.volume, kind: this.ctl.kind, layout: this.ctl.layout, help: this.ctl.help, map: this.stage.b.id,
      set: (k, v) => {
        saved.set(k, String(v));
        if (k === 'tier') {
          // (low is another way of drawing altogether: the page starts again in it)
          if ((v === 0) !== LOW.on) { location.reload(); return; }
          this.stage.tier = v;
          this.stage.quality();
        } else if (k === 'sens') this.ctl.sens = v; else if (k === 'help') this.ctl.help = !!v; else this.sound.setVolume(v);
      },
      setLayout: (l) => this.ctl.setLayout(l),
      setMap: (id) => this.goTo(id),
    });
  }
  /** to another building. Whoever asks last is who is listened to */
  private moving: Promise<void> = Promise.resolve();
  private goTo(id: PlanId): Promise<void> {
    saved.set('map', id);
    return (this.moving = this.moving.then(async () => {
      if (this.stage.b.id === id) return;
      this.hud.busy(`Going to ${PLANS.find((p) => p.id === id)!.name}`);
      try {
        await this.stage.use(id);
        this.fx.clear();
        this.broken = false;
        this.nav = new Nav(this.stage.space, this.stage.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z })));
        this.stage.space.boards.forEach((b) => (b.up = 0));
        this.stage.shell.update(this.stage.space.boards);
        await this.stage.ready();
      } finally { this.hud.busy(''); }
    }));
  }
  private end(keep = false) {
    this.match = null;
    if (!keep) { this.host?.close(); this.guest?.close(); const c = this.coming; this.coming = null; c?.close(); this.host = this.guest = null; this.list(); }
    this.hands.show(false);
    for (const b of this.bodies.values()) b.remove();
    this.bodies.clear();
    this.tidy();
    for (const c of this.cases) c.visible = false;
    document.exitPointerLock?.();
  }
  private tidy() {
    for (const o of this.things.values()) this.stage.scene.remove(o);
    this.things.clear();
    for (const s of this.steel.splice(0)) this.stage.scene.remove(s.m);
  }

  start(p: Picks, seed = Math.floor(Math.random() * 1e9), room = false) {
    this.sound.start();
    this.begin(p, seed, room);
    this.lock();
  }
  private begin(p: Picks, seed: number, room = false) {
    this.end();
    this.whole();
    const m = (this.match = new Match(this.stage.space, (e) => { this.host?.on(e); this.on(e); }, { skill: p.skill, seed, nav: this.nav }));
    this.me = m.add(p.name || 'You', 0);
    this.me.who = p.in;
    this.me.guns = [p.inGun, 'pistol'];
    m.fill(p.size);
    for (const a of m.actors) if (a !== this.me) this.body(a);
    if (room) { this.host = new HostSide(this.table); this.steady(); }
    this.hud.hud.hidden = false;
    this.paused = false;
    m.start();
  }

  // ------------------------------------------------------------------ with friends
  private readonly table: Table = (() => { const P = this; return { get match() { return P.match!; }, get me() { return P.me; }, own: (id: number) => P.own(id), say: (t: string) => P.hud.feed(`<span>${t.replace(/[&<>]/g, '')}</span>`) }; })();
  get online() { return !!(this.host || this.guest); }

  /** a match anyone with the code can walk into at any time */
  open(p: Picks, seed = Math.floor(Math.random() * 1e9)) {
    this.start(p, seed, true);
    const h = this.host!;
    h.net.onOpen = () => { this.list(); this.hud.call(`Room ${h.net.code}`, 'Friends can join with this code at any time. Esc for the link', 5); };
    h.net.onError = (e) => { if (e === 'taken') { h.close(); this.open(p); } else this.table.say('Could not open the room to friends. Playing on with bots'); };
    h.onPeople = () => this.list();
  }
  private list() {
    const h = this.host, m = this.match;
    this.hud.room(h ? h.net.code : this.guest ? this.guest.code : '');
    this.lobbies.publish(h?.open && m ? { code: h.net.code, name: this.me.name, mode: `${m.actors.length / 2} a side`, map: this.stage.b.name, players: h.people(), max: m.actors.length, inMatch: true } : null);
  }
  /** in through a friend's code. Dropped lines are picked up again by themselves, in the same match */
  join(code: string, tries = 0) {
    code = code.toUpperCase();
    if (!tries) { this.end(); this.sound.start(); this.hud.hud.hidden = true; }
    this.hud.wait(tries ? 'Finding the match again' : `Joining ${code}`, () => this.home());
    let key = saved.get('key', '');
    if (!key) saved.set('key', (key = Math.random().toString(36).slice(2)));
    const g = (this.coming = new GuestSide(this.table, code, picks().name || 'Guest', key));
    g.net.onClose = (why) => {
      if (this.coming !== g && this.guest !== g) return;
      const was = this.guest === g;
      this.coming = this.guest = null;
      if ((was || tries) && tries < 5 && why !== 'The host closed the room.') { setTimeout(() => this.match && !this.guest ? this.join(code, tries + 1) : undefined, 900 * (tries + 1)); this.hud.wait('Finding the match again', () => this.home()); return; }
      this.home(why || 'The match has ended.');
    };
    g.onEvent = (e) => { if (this.guest !== g || !this.match) return; if ((e.t === 'shot' || e.t === 'step') && e.id === this.me.id) return; this.match.apply(e); this.on(e); };
    g.onWelcome = async (w) => {
      // (they may be in the other building)
      const plan = w.plan ?? 'tannery';
      if (plan !== this.stage.b.id) { await this.goTo(plan); if (this.coming !== g && this.guest !== g) return; g.again(); return; }
      this.coming = null;
      this.end(true);
      this.whole();
      this.guest = g;
      const m = (this.match = new Match(this.stage.space, (e) => this.on(e), { nav: this.nav }));
      m.ask = g.send;
      for (const s of w.people) Object.assign(m.add(s.name, s.team, false), s, { b: { ...s.b } });
      for (const a of m.actors) a.ammo = a.guns.map((q) => ({ mag: GUNS[q].mag + 1, spare: GUNS[q].spare }));
      m.apply(w.phase);
      m.clock = w.clock;
      m.cases = w.cases;
      this.me = m.actors[w.you];
      for (const a of m.actors) if (a !== this.me) this.body(a);
      const v = this.sound.volume;
      this.sound.setVolume(0);
      for (const e of w.past) { m.apply(e); if (e.t === 'blow') { this.blows.push(e.b); this.broken = true; } else this.on(e); }
      this.fx.clear();
      this.stage.shell.update(this.stage.space.boards);
      this.sound.setVolume(v);
      this.hud.menu.hidden = true;
      this.hud.hud.hidden = false;
      this.paused = false;
      this.fresh();
      this.list();
      if (m.phase === 'ready') this.hud.card(m, this.me, (i, q) => this.pick(i, q));
      this.hud.call('You are in', m.attacks(this.me) ? 'Breaking in' : 'Holding on', 2.4);
      this.lock();
      if (!this.halt && this.ctl.needs && document.pointerLockElement === null) this.pause(true);
    };
  }
  private body(a: Actor) {
    const k = `${a.id}:${a.team}`, old = this.spare.get(k), b = old ?? new Body(this.kit, a, this.arms, this.lite, this.armM, this.stage.space, this.stage.scene, a.team);
    if (old) old.again(a, a.team); else this.spare.set(k, b);
    this.bodies.set(a.id, b);
    if (!a.alive) b.p.root.visible = b.gun.visible = b.tag.visible = false;
  }
  /** the player is this one now */
  own(id: number) {
    const was = this.me;
    this.me = this.match!.actors[id];
    this.bodies.get(id)?.remove();
    this.bodies.delete(id);
    this.body(was);
    this.fresh();
    this.pause(false);
    this.lock();
    if (this.match!.phase === 'ready') this.hud.card(this.match!, this.me, (i, q) => this.pick(i, q));
  }
  private fresh() { this.dead = this.me.alive ? 0 : 3; this.watch = -1; this.crouch = false; this.climb = null; this.eyeY = 0; this.seen.clear(); this.ctl.clear(); }
  /** a page nobody is looking at is slowed to a crawl by the browser, but a host's friends are still playing: a worker keeps time */
  private keep: Worker | null = null;
  private behind = 0;
  private steady() {
    this.keep ??= new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
    this.keep.onmessage = () => { if (!document.hidden || !this.host || !this.match) { this.behind = performance.now(); return; } const n = performance.now(); this.advance(Math.min(0.1, (n - this.behind) / 1000)); this.behind = this.last = n; };
  }

  /** every wall as it was built */
  private broken = false;
  private whole() {
    if (!this.broken) return;
    this.broken = false;
    const f = build(this.stage.b.id);
    this.stage.b.panels.all.forEach((p, k) => {
      const q = f.panels.all[k];
      p.steel = 0;
      let same = true;
      for (let i = 0; i < p.low.length && same; i++) same = p.low[i] === q.low[i] && p.high[i] === q.high[i];
      p.low.set(q.low); p.high.set(q.high);
      p.studs.forEach((s, n) => { for (let i = 0; i < s.cells.length && same; i++) same = s.cells[i] === q.studs[n].cells[i]; s.cells.set(q.studs[n].cells); });
      if (!same) p.rev++;
    });
    this.stage.shell.whole(this.stage.space.boards);
    this.stage.relight();
    this.nav = new Nav(this.stage.space, this.stage.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z })));
    if (this.match) (this.match as { nav: Nav }).nav = this.nav;
    for (const g of this.stage.panes.values()) g.visible = true;
  }

  // ------------------------------------------------------------------ hands on it
  private lock() { if (!this.halt) this.ctl.lock(); }
  private input() {
    this.ctl = new Ctl(document.getElementById('gl')!, {
      playing: () => !!this.match && !this.halt,
      menu: () => !this.hud.menu.hidden,
      zoom: () => (this.stage.cam.fov / FOV) * this.drag,
      look: (x, y) => { const a = this.me; if (!a.alive) return; a.yaw -= x; a.pitch = Math.max(-1.45, Math.min(1.45, a.pitch - y)); this.turned += Math.hypot(x, y); },
      pause: () => { const p = this.match?.phase; if (this.halt || !p || p === 'over' || (p === 'ready' && this.ctl.needs)) return; this.pause(true); },
      resume: () => { if (!this.paused) return; this.pause(false); this.lock(); },
    });
  }
  /** a hand for those without a mouse: the view turns slower across somebody in sight, and with the sights up it leans their way */
  private drag = 1; private turned = 0; private sawT = 0;
  private readonly saw = new Map<number, boolean>();
  private steadyHand(dt: number) {
    const m = this.match!, a = this.me, c = this.ctl, by = this.turned;
    this.turned = 0;
    this.drag = 1;
    if (c.kind === 'mouse' || !c.help || !a.alive || this.paused || m.phase !== 'live') return;
    const e = m.eye(a), look = (this.sawT -= dt) <= 0;
    if (look) this.sawT = 0.09;
    let best = 0.075, dy = 0, dp = 0;
    for (const q of m.actors) {
      if (q.team === a.team || !q.alive) continue;
      const x = q.b.x - e.x, z = q.b.z - e.z, y = q.b.y + q.b.h * 0.7 - e.y, d = Math.hypot(x, z);
      if (d > 24 || d < 0.6) continue;
      const yaw = Math.atan2(-x, -z) - a.yaw, w = Math.atan2(Math.sin(yaw), Math.cos(yaw)), v = Math.atan2(y, d) - a.pitch, off = Math.hypot(w, v * 0.7);
      if (off > 0.2) continue;
      if (look) { const l = Math.hypot(d, y), h = m.s.ray(e, { x: x / l, y: y / l, z: z / l }, l); this.saw.set(q.id, !h || h.t > l - 0.35); }
      if (this.saw.get(q.id) && off < best + 0.3 / d * 0.5) { best = off; dy = w; dp = v; }
    }
    if (!dy && !dp) return;
    const near = 1 - Math.min(1, best / 0.11);
    this.drag = 1 - near * (c.kind === 'trackpad' ? 0.4 : 0.52);
    // (only while they are aiming and turning themselves: it never finds anybody for them)
    if (this.view.aim > 0.5 && (by > 0.0004 || c.is('fire'))) { const k = Math.min(1, dt * (c.kind === 'trackpad' ? 1.7 : 2.6)) * near; a.yaw += dy * k; a.pitch += dp * k * 0.6; }
  }
  private pause(on: boolean) {
    this.paused = on;
    const h = this.host, code = h?.net.code ?? this.guest?.code;
    this.hud.pause(on, () => { this.pause(false); this.lock(); }, () => this.home(), code ? { code, link: inviteLink({ join: code }), open: h ? h.open : null, set: (v) => { if (h) { h.open = v; this.list(); this.pause(true); } }, swap: () => { if (h) h.swap(); else this.guest?.send({ t: 'swap' }); } } : null);
  }
  private take(k: Act) { return this.ctl.take(k); }

  private mine(dt: number) {
    const m = this.match!, a = this.me, C = this.ctl;
    if (m.phase === 'ready') {
      const list = PEOPLE.filter((p) => p.side === (m.attacks(a) ? 'in' : 'hold'));
      list.forEach((p, i) => { if (this.take(`pick${i + 1}` as Act)) this.pick(p.id, p.guns[0]); });
    }
    if (!a.alive) return;
    if (this.paused) C.clear();
    this.steadyHand(dt);
    const fire = C.is('fire'), aim = C.is('aim');
    if (!fire) this.pulled = false;
    if (this.take('crouch')) this.crouch = !this.crouch;
    const free = m.active(a) || m.phase === 'after';
    let wx = 0, wz = 0;
    const f = C.my, s = C.mx;
    if (free && !this.climb) { const sin = Math.sin(a.yaw), cos = Math.cos(a.yaw); wx = -sin * f + cos * s; wz = -cos * f - sin * s; }
    a.run = C.is('run') && f > 0.3 && !aim && !fire;
    if (a.run) this.crouch = false;
    a.crouch = this.crouch;
    a.aim = aim && !a.run && a.has < 0 && !this.climb;
    a.lean += ((C.is('leanR') ? 1 : 0) - (C.is('leanL') ? 1 : 0) - a.lean) * (1 - Math.exp(-dt * 11));
    if (Math.abs(a.lean) > 0.05) { const w = Math.sign(a.lean), h = this.stage.space.ray({ x: a.b.x, y: a.b.y + a.b.h - 0.2, z: a.b.z }, { x: Math.cos(a.yaw) * w, y: 0, z: -Math.sin(a.yaw) * w }, 0.62); if (h) a.lean = w * Math.min(Math.abs(a.lean), Math.max(0, (h.t - 0.24) / 0.36)); }
    // one thing held at a time: the tool, or whatever is in front
    let use: { label: string; key: string; k: number } | null = null;
    const q = C.is('tool'), t = m.toolUse(a), u = m.uses(a), j = q ? t : C.is('use') ? u : null, L = C.label('use'), T = C.label('tool');
    if (j && !this.used) { const at = (a.job?.what === j.what ? a.job.t : 0) / j.secs; wx = wz = 0; if (m.work(a, j, dt)) this.used = true; use = { label: j.label, key: q ? T : L, k: at }; }
    else { a.job = null; use = u ? { label: u.label, key: L, k: 0 } : t && !['eye', 'gas'].includes(person(a.who).tool) ? { label: t.label, key: T, k: 0 } : null; }
    if (!q && !C.is('use')) this.used = false;
    C.show({ use: !!u, tool: !!t, drop: a.has >= 0, crouch: this.crouch });
    this.use = use;
    if (free && !a.job) {
      const sw = this.take('swap');
      if ((this.take('gun1') || (sw && a.held)) && a.has < 0 && a.held) { a.held = 0; a.reload = 0; a.cool = 0.4; this.sound.click(null, 1700, 2); }
      else if ((this.take('gun2') || sw) && !a.held) { a.held = 1; a.reload = 0; a.cool = 0.25; this.sound.click(null, 2600, 1); }
      if (this.take('reload')) { const was = a.reload; m.reload(a); if (!was && a.reload) this.sound.click(null, 1500, 2); }
      if (this.take('drop')) m.drop(a);
      if (this.take('climb') && a.b.grounded) {
        const v = this.stage.space.vault(a.b, -Math.sin(a.yaw), -Math.cos(a.yaw));
        if (v) { this.climb = { a: { x: a.b.x, y: a.b.y, z: a.b.z }, b: v, top: v.top, t: 0 }; this.crouch = false; this.sound.step(null, 2, 'cloth'); m.noise(a.b, 14, a.id); this.smash(v); }
        else a.b.vy = 3.4;
      }
      if (fire && m.active(a) && !this.climb) {
        const g = m.gun(a);
        if ((g.auto || !this.pulled) && a.cool <= 0) { if (!m.fire(a) && !a.ammo[a.held].mag) this.sound.click(null, 3000); this.pulled = true; }
      }
    }
    if (this.climb) {
      const c = this.climb;
      c.t += dt / 0.55;
      const k = Math.min(1, c.t), e = k * k * (3 - 2 * k);
      a.b.x = c.a.x + (c.b.x - c.a.x) * e; a.b.z = c.a.z + (c.b.z - c.a.z) * e;
      a.b.y = k < 0.5 ? c.a.y + (c.top - c.a.y) * Math.sin(k * Math.PI) : c.b.y + (c.top - c.b.y) * Math.sin(k * Math.PI);
      a.b.vx = a.b.vy = a.b.vz = 0;
      a.b.h = 1.1;
      if (c.t >= 1) { a.b.y = c.b.y; this.climb = null; }
    } else {
      const air = !a.b.grounded, vy = a.b.vy;
      m.walk(a, wx, wz, dt);
      if (air && a.b.grounded && vy < -2) { this.hands.land(-vy); this.sound.step(null, Math.min(3, -vy / 2.4), 'wood'); }
    }
    this.leash(a);
  }
  private used = false;
  private use: { label: string; key: string; k: number } | null = null;
  /** before the doors open those breaking in stay out in the street, and those inside stay in */
  private leash(a: Actor) {
    const m = this.match!;
    if (m.phase !== 'prep' && m.phase !== 'ready') return;
    const out = 1.8, b = a.b, { W, D } = this.stage.b, inside = b.x > -out && b.x < W + out && b.z > -out && b.z < D + out;
    if (m.attacks(a) && inside) { const d = [b.x + out, W + out - b.x, b.z + out, D + out - b.z], k = d.indexOf(Math.min(...d)); if (k === 0) b.x = -out; else if (k === 1) b.x = W + out; else if (k === 2) b.z = -out; else b.z = D + out; }
    else if (!m.attacks(a)) { b.x = Math.max(0.4, Math.min(W - 0.4, b.x)); b.z = Math.max(0.4, Math.min(D - 0.4, b.z)); }
  }
  private pick(id: string, gun: GunId) {
    const m = this.match!, a = this.me, p = person(id), s = picks();
    if (m.ask) m.ask({ t: 'pick', who: id, guns: [p.guns.includes(gun) ? gun : p.guns[0], 'pistol'] });
    else if (this.host) m.pick(a, id, [gun, 'pistol']);
    a.who = id;
    a.guns = [p.guns.includes(gun) ? gun : p.guns[0], 'pistol'];
    a.tool = p.count;
    a.ammo = a.guns.map((g) => ({ mag: GUNS[g].mag + 1, spare: GUNS[g].spare }));
    s[p.side] = id;
    saved.set('picks', JSON.stringify(s));
    this.hud.card(m, a, (i, g) => this.pick(i, g));
  }

  // ------------------------------------------------------------------ what happens
  private on(e: Ev) {
    const m = this.match!, me = this.me, A = (i: number) => m.actors[i], S = this.sound;
    switch (e.t) {
      case 'phase': {
        if (e.phase === 'ready') {
          if (this.hud.menu.classList.contains('over')) { this.hud.menu.hidden = true; if (this.guest) this.lock(); }
          this.whole();
          this.fx.clear();
          this.tidy();
          this.dead = 0; this.watch = -1; this.crouch = false; this.climb = null;
          this.seen.clear();
          const p = picks(), side = m.attacks(me) ? 'in' : 'hold';
          this.pick(p[side], side === 'in' ? p.inGun : p.holdGun);
          this.stage.shell.update(this.stage.space.boards);
        } else this.hud.uncard();
        if (e.phase === 'prep') this.hud.call(m.attacks(me) ? 'They are getting ready' : 'Get ready', m.attacks(me) ? 'You go in when the clock runs out' : 'Hold F at a door for boards. Hold Q for your tool', 3.4);
        if (e.phase === 'live') { this.hud.call(m.attacks(me) ? 'Go' : 'Here they come', '', 1.6); S.got(); }
        if (e.phase === 'after') { this.hud.call(e.won === me.team ? 'Round won' : 'Round lost', e.why, 5); S.end(e.won === me.team); }
        if (e.phase === 'over') { document.exitPointerLock?.(); S.end(e.won === me.team); setTimeout(() => { if (this.match === m) this.hud.over(m, this.me, e.won === this.me.team, e.why ?? '', this.guest ? null : () => { if (this.host) m.again(); else this.start(picks()); this.lock(); }, () => this.home()); }, 2200); }
        break;
      }
      case 'who': { const b = this.bodies.get(e.id); b?.rename(A(e.id)); break; }
      case 'glass': this.shatter(e.id); break;
      case 'spawn': {
        const a = A(e.id);
        this.bodies.get(e.id)?.stand();
        if (a === me) { this.eyeY = 0; this.shake = 0; }
        break;
      }
      case 'shot': {
        const a = A(e.id), own = a === me && !this.dead;
        S.shot(e.gun, own ? null : e.from);
        if (own) { this.hands.shot(e.gun); this.shake = Math.min(1, this.shake + GUNS[e.gun].up * 7); }
        else this.bodies.get(e.id)?.shot();
        const from = own ? this.hands.muzzle : this.bodies.get(e.id) ? new THREE.Vector3(0, 0.062, 0.5).applyMatrix4(this.bodies.get(e.id)!.gun.matrixWorld) : e.from;
        this.fx.flash(from);
        if (e.gun !== 'shotgun') this.fx.shell({ x: from.x - (from.x - e.from.x) * 0.5, y: from.y, z: from.z - (from.z - e.from.z) * 0.5 }, { x: Math.cos(a.yaw), y: 0, z: -Math.sin(a.yaw) });
        if (!own) for (let k = 0; k < 7; k++) this.fx.glow.add(from, { x: 0, y: 0, z: 0 }, 0.16 + Math.random() * 0.12, 0, 0.035, [9, 6, 3], 0.7);
        for (const h of e.holes) { this.fx.hit(h.p, h.n, h.surf); if (Math.random() < 0.4) S.hit(h.p, h.surf); }
        e.ends.forEach((h, k) => { this.fx.hit(h.p, h.n, h.surf); if (k < 2) S.hit(h.p, h.surf); if (!own && k === 0) this.fx.tracer(from, h.p); this.pane(e.from, h.p); if (!own && me.alive) { const d = near(this.stage.cam.position, e.from, h.p); if (d < 1.1) { S.whip(this.stage.cam.position); this.shake = Math.min(1, this.shake + 0.16); } } });
        break;
      }
      case 'blow':
        this.broken = true;
        this.blows.push(e.b);
        this.fx.broke(e.at, this.stage.b.panels.all[e.b.panel].ax, e.b.r, e.big ? 3.2 : 1);
        S.crumble(e.at, e.big ? 1 : 0.1);
        for (const b of this.bodies.values()) b.wake();
        for (let k = this.steel.length - 1; k >= 0; k--) { const s = this.steel[k]; if (e.big && s.panel === e.b.panel && Math.abs(s.u - e.b.u) < 0.8) { this.stage.scene.remove(s.m); this.steel.splice(k, 1); } }
        break;
      case 'bang':
        this.fx.explode(e.p, e.r);
        S.bang(e.p);
        this.shake = Math.min(1.6, this.shake + 7 / (2 + dist(e.p, this.stage.cam.position)));
        for (const [id, g] of this.stage.panes) if (g.visible && g.position.distanceTo(e.p as THREE.Vector3) < 4) this.shatter(id);
        break;
      case 'hurt': {
        if (e.dmg <= 0) { if (e.id === me.id) this.hud.call('Patched up', '', 1); break; }
        const f = A(e.id), from = e.from, d = { x: f.b.x - from.x, y: 0.1, z: f.b.z - from.z }, l = Math.hypot(d.x, d.z) || 1;
        if (e.id === me.id) { this.hud.hurt(e.dmg / 60, Math.atan2(from.x - me.b.x, -(from.z - me.b.z)) + me.yaw); S.hurt(); this.shake = Math.min(1.4, this.shake + e.dmg / 70); }
        else this.fx.blood({ x: f.b.x, y: f.b.y + f.b.h * (e.part === 'head' ? 0.92 : e.part === 'limb' ? 0.35 : 0.7), z: f.b.z }, { x: d.x / l, y: 0, z: d.z / l });
        if (e.by === me.id && e.id !== me.id) { this.hud.hit(false, e.part === 'head'); S.tick(); }
        break;
      }
      case 'die': {
        const f = A(e.id), by = e.by >= 0 ? A(e.by) : null;
        this.bodies.get(e.id)?.fall(e.dir, e.gun === 'blast' ? 5 : e.gun === 'shotgun' ? 3.4 : 1.8, { x: f.b.vx, y: f.b.vy, z: f.b.vz });
        this.fx.blood({ x: f.b.x, y: f.b.y + f.b.h * (e.part === 'head' ? 0.92 : 0.7), z: f.b.z }, { x: e.dir.x, y: 0, z: e.dir.z });
        this.hud.kill(by, f, e.gun === 'blast' ? 'Blast' : e.gun === 'fall' ? 'Fell' : GUNS[e.gun].name, e.part === 'head', e.through, me);
        if (e.by === me.id && f !== me) { this.hud.hit(true, false); S.got(); }
        if (f === me) { this.dead = 0.001; this.deadAt.copy(this.stage.cam.position); this.hands.show(false); this.hud.call(by && by !== me ? `${by.name} got you` : 'You are down', 'You are back next round. Click to change who you watch', 3.6); }
        break;
      }
      case 'boards': {
        const w = this.stage.space.boards[e.i], o = w.o, p = { x: o.ax === 0 ? o.c : (o.u0 + o.u1) / 2, y: (o.v0 + o.v1) / 2, z: o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c };
        if (e.up === 127) { S.knock(p); if (o.window) this.shatter(o.id); } else { S.crash(p); this.fx.planks(p, o.ax, o.u1 - o.u0, e.up ? 1 : 6, e.up ? 1 : 3); }
        this.stage.shell.update(this.stage.space.boards);
        break;
      }
      case 'sheet': {
        const w = this.stage.b.panels.all[e.panel], c = w.point(e.u, w.v0 + 1.08, 0);
        if (e.v < 0) { const k = this.steel.findIndex((s) => s.panel === e.panel && Math.abs(s.u - e.u) < 0.7); if (k >= 0) { this.stage.scene.remove(this.steel[k].m); this.steel.splice(k, 1); } S.crash(c); break; }
        const g = new THREE.BoxGeometry(1.24, 2.1, w.t + 0.05), q = new THREE.Mesh(g, mat({ color: 0x5c645f, roughness: 0.5, metalness: 0.65 }));
        for (const x of [-0.52, 0, 0.52]) for (const y of [-0.95, -0.3, 0.3, 0.95]) for (const z of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.016, 8).rotateX(Math.PI / 2), q.material); b.position.set(x, y, z * (w.t / 2 + 0.03)); q.add(b); }
        q.position.set(c.x, c.y, c.z);
        if (w.ax === 0) q.rotation.y = Math.PI / 2;
        q.castShadow = q.receiveShadow = true;
        this.stage.scene.add(q);
        this.steel.push({ m: q, panel: e.panel, u: e.u });
        S.knock(c); S.hit(c, 'metal');
        break;
      }
      case 'thing': this.thing(e); break;
      case 'case':
        if (e.by >= 0) { S.click(e.p, 900, 3); this.hud.call(`${e.by === me.id ? 'You have' : `${A(e.by).name} has`} a case`, e.by === me.id ? 'Get out. Pistol only while you carry it' : m.attacks(me) ? 'Cover them out' : 'Stop them leaving', 2.6); }
        break;
      case 'seen': if (e.team === me.team) for (const i of e.ids) this.seen.set(i, 1.1); break;
      case 'step': { const r = roomAt(this.stage.b.rooms, e.p.x, e.p.y, e.p.z), k = !r ? (this.stage.b.id === 'lodge' ? 'cloth' : 'stone') : r.under[0] === 'carpet' ? 'cloth' : ['parquet', 'boards'].includes(r.under[0]) ? 'wood' : 'stone'; S.step(e.id === me.id ? null : e.p, e.k, k); break; }
      case 'say': if (A(e.id).team === me.team && e.id !== me.id) this.hud.feed(`<b class="us">${A(e.id).name}</b><span>${e.text}</span>`); break;
    }
  }

  private thing(e: Extract<Ev, { t: 'thing' }>) {
    const S = this.sound;
    if (e.what === 'gone') { const o = this.things.get(e.n); if (o) this.stage.scene.remove(o); this.things.delete(e.n); return; }
    const g = new THREE.Group(), M = (c: number, r = 0.6, metal = 0) => mat({ color: c, roughness: r, metalness: metal });
    if (e.what === 'charge') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.022, 8, 4).rotateZ(Math.PI / 4).scale(0.9, 1.5, 1), M(0x6e6a55)), b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.05), M(0x262624)), l = new THREE.Mesh(new THREE.SphereGeometry(0.012), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 1.2, 0.5) })); l.position.set(0.03, 0.03, 0.03); g.add(t, b, l); S.click(e.p, 1200, 2); }
    if (e.what === 'eye') { g.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), M(0x1d2022, 0.25)), new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.008, 8, 24), M(0x7a7f80, 0.4, 0.7))); S.click(e.p, 2100, 2); }
    if (e.what === 'gas') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 16).rotateX(Math.PI / 2), M(0x55604f, 0.5, 0.4)); c.position.y = 0.035; g.add(c); S.gas(e.p); }
    if (e.what === 'snag') { const q = e.q!, l = dist(e.p, q), w = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, l, 5).rotateX(Math.PI / 2).translate(0, 0, l / 2), M(0xb8b5a8, 0.4, 0.6)); g.add(w); for (let k = 1; k < 4; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 12), M(0x9a8f7a, 0.4, 0.6)); c.position.set(0, -0.045, (l * k) / 4); g.add(c); } S.click(e.p, 1800, 3); }
    g.position.set(e.p.x, e.p.y, e.p.z);
    if (e.what === 'snag') g.lookAt(e.q!.x, e.q!.y, e.q!.z);
    else if (e.what === 'charge') { const t = { panel: e.panel === undefined ? undefined : this.stage.b.panels.all[e.panel] }; if (t?.panel?.ax === 0) g.rotation.y = Math.PI / 2; else if (t?.panel?.ax === 1) g.rotation.x = Math.PI / 2; else if (!t?.panel) { const w = this.stage.space.boards.find((q) => Math.hypot((q.o.ax === 0 ? q.o.c : (q.o.u0 + q.o.u1) / 2) - e.p.x, (q.o.ax === 0 ? (q.o.u0 + q.o.u1) / 2 : q.o.c) - e.p.z) < 0.4); if (w?.o.ax === 0) g.rotation.y = Math.PI / 2; } }
    g.traverse((o) => (o.castShadow = true));
    this.things.set(e.n, g);
    this.stage.scene.add(g);
  }

  private shatter(id: number) {
    const g = this.stage.panes.get(id);
    if (!g?.visible) return;
    g.visible = false;
    this.broken = true;
    this.sound.glass(g.position);
    for (let k = 0; k < 34; k++) this.fx.glow.add({ x: g.position.x + (Math.random() - 0.5) * (Math.abs(Math.sin(g.rotation.y)) > 0.5 ? 0.1 : 1.3), y: g.position.y + (Math.random() - 0.5), z: g.position.z + (Math.random() - 0.5) * (Math.abs(Math.sin(g.rotation.y)) > 0.5 ? 1.3 : 0.1) }, { x: (Math.random() - 0.5) * 2, y: Math.random(), z: (Math.random() - 0.5) * 2 }, 0.018, 0, 0.5 + Math.random() * 0.3, [1.6, 1.9, 2], 0.8, 9, 0.3);
  }
  private smash(p: V3) { for (const [id, g] of this.stage.panes) if (g.visible && Math.hypot(g.position.x - p.x, g.position.z - p.z) < 1.2 && Math.abs(g.position.y - p.y) < 2.2) { if (this.host) this.match!.emit({ t: 'glass', id }); else { this.guest?.send({ t: 'glass', id }); this.shatter(id); } } }
  /** a round through a window takes the glass out of it */
  private pane(a: V3, b: V3) {
    for (const o of this.stage.b.openings) {
      if (!o.window || !this.stage.panes.get(o.id)?.visible) continue;
      const p = o.ax === 0 ? a.x - o.c : a.z - o.c, q = o.ax === 0 ? b.x - o.c : b.z - o.c;
      if (p * q > 0) continue;
      const f = p / (p - q || 1e-6), u = o.ax === 0 ? a.z + (b.z - a.z) * f : a.x + (b.x - a.x) * f, v = a.y + (b.y - a.y) * f;
      if (u > o.u0 && u < o.u1 && v > o.v0 && v < o.v1) this.shatter(o.id);
    }
  }
  private caseModel() {
    const g = new THREE.Group(), al = mat({ color: 0xb9bcb8, roughness: 0.38, metalness: 0.7 }), dk = mat({ color: 0x24262a, roughness: 0.6 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 0.17), al);
    b.position.y = 0.19;
    g.add(b);
    for (const x of [-0.24, 0.24]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.185), dk); e.position.set(x, 0.19, 0); g.add(e); }
    for (const z of [-0.09, 0.09]) for (let k = -2; k <= 2; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.33, 0.008), al); r.position.set(k * 0.08, 0.19, z); g.add(r); }
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 20, Math.PI), dk);
    h.position.y = 0.375;
    g.add(h);
    g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    return g;
  }

  // ------------------------------------------------------------------ the frame
  private readonly loop = () => {
    if (!this.halt) requestAnimationFrame(this.loop);
    const n = performance.now(), dt = Math.min(0.05, (n - this.last) / 1000);
    this.last = n;
    this.frame(dt);
  };
  /** the match and everyone in it, on by a moment */
  private advance(dt: number) {
    const m = this.match!;
    this.mine(dt);
    if (this.guest) { m.mirror(dt, this.me); this.guest.tick(dt); }
    else { m.update(dt); this.host?.tick(dt); }
  }
  frame(dt: number) {
    const m = this.match, cam = this.stage.cam;
    this.ctl.tick(dt);
    this.ctl.show();
    if (!m) {
      // behind the menu: a slow look round the best room
      const t = performance.now() / 9000, lodge = this.stage.b.id === 'lodge';
      cam.position.set((lodge ? 7.4 : 5.2) + Math.cos(t) * 0.6, 1.62, (lodge ? 7.2 : 5) + Math.sin(t) * 0.6);
      cam.rotation.set(-0.03, (lodge ? 0.75 : 0.5) + Math.sin(t * 0.7) * 0.4, 0, 'YXZ');
      this.lens(FOV);
      this.stage.render();
      return;
    }
    if (!this.paused || this.online) this.advance(dt);
    if (!this.match) return;
    if (!this.paused || this.online) {
      if (this.blows.length) this.stage.broke(this.blows.splice(0));
      for (const t of m.things) if (t.what === 'gas') this.fx.gas(t.p, t.t, 14, dt);
    }
    this.eyes(dt);
    if (!this.paused || this.online) for (const [id, b] of this.bodies) b.update(dt, m.actors[id], cam, m.actors[id].alive && m.actors[id].team === this.me.team && id !== this.watch);
    this.cases.forEach((g, n) => { const c = m.cases[n]; g.visible = !!c && !c.out && c.by !== this.me.id && this.watch !== c.by; if (!c) return; if (c.by >= 0) { const a = m.actors[c.by]; g.position.set(c.x + Math.cos(a.yaw) * 0.3, c.y + 0.42, c.z - Math.sin(a.yaw) * 0.3); g.rotation.y = a.yaw + Math.PI / 2; } else g.position.set(c.x, c.y, c.z); });
    this.fx.update(this.paused && !this.online ? 0 : dt, innerHeight / (2 * Math.tan((cam.fov * Math.PI) / 360)) * this.stage.r.getPixelRatio());
    this.sound.listen(cam.position, this.yaw);
    const pins: Parameters<Hud['pins']>[0] = [], v = new THREE.Vector3(), pin = (x: number, y: number, z: number, text: string, cls: string) => { v.set(x, y, z).project(cam); if (v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.94) pins.push({ x: v.x / 2 + 0.5, y: 0.5 - v.y / 2, text, cls }); };
    m.cases.forEach((c) => { if (c.out || c.by === this.me.id || (c.by >= 0 && !m.attacks(this.me))) return; pin(c.x, c.y + 0.75 + (c.by >= 0 ? 1.4 : 0), c.z, `${Math.round(dist(c, cam.position))} m`, 'case'); });
    for (const [id, t] of this.seen) { if (t <= 0 || !m.actors[id].alive) { this.seen.delete(id); continue; } this.seen.set(id, t - dt); const b = m.actors[id].b; pin(b.x, b.y + 1.2, b.z, '', 'seen'); }
    if (this.me.has >= 0) { const o = this.wayOut(); pin(o.x, 1.4, o.z, `Out, ${Math.round(Math.hypot(o.x - cam.position.x, o.z - cam.position.z))} m`, 'case'); }
    this.hud.pins(pins);
    const g = m.gun(this.me), mv = Math.min(1, Math.hypot(this.me.b.vx, this.me.b.vz) / 4.6);
    this.view.spread += (g.hip * (this.me.crouch ? 0.8 : 1) * (1 + mv * 0.8) + this.me.kick.up * 0.6 - this.view.spread) * Math.min(1, dt * 14);
    this.hud.update(dt, m, this.me, this.me.alive && m.phase !== 'ready' ? this.use : null, this.view, !this.me.alive && this.watch >= 0 ? m.actors[this.watch].name : '');
    this.stage.render();
    this.ctl.done();
  }
  private wayOut() { const b = this.me.b; return this.stage.b.outs.map(([x, z]) => ({ x, z })).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0]; }

  private yaw = 0;
  private lens(f: number) { const c = this.stage.cam; if (Math.abs(c.fov - f) > 0.02) { c.fov = f; c.updateProjectionMatrix(); } }
  private eyes(dt: number) {
    const m = this.match!, a = this.me, cam = this.stage.cam;
    this.shake *= Math.exp(-dt * 7);
    const sh = this.shake ** 1.5 * 0.022, j = () => (Math.random() - 0.5) * 2 * sh;
    if (a.alive) {
      const e = m.eye(a), v = Math.hypot(a.b.vx, a.b.vz);
      // steps are eased over; the head bobs a little with each one
      const want = a.b.y;
      this.eyeY = !this.eyeY || Math.abs(this.eyeY - want) > 0.8 ? want : this.eyeY + (want - this.eyeY) * (1 - Math.exp(-dt * 17));
      this.bob += v * dt * (a.run ? 2.55 : 3.6);
      const k = Math.min(1, v / 2.9) * (a.b.grounded ? 1 : 0) * (1 - this.view.aim * 0.7);
      cam.position.set(e.x, e.y - want + this.eyeY - Math.abs(Math.sin(this.bob)) * 0.02 * k, e.z);
      this.tilt += (-a.lean * 0.21 - this.tilt) * (1 - Math.exp(-dt * 12));
      cam.rotation.set(Math.min(1.5, a.pitch + a.kick.up) + j(), a.yaw + a.kick.side + j(), this.tilt + Math.cos(this.bob) * 0.0035 * k + j() * 0.6, 'YXZ');
      const g = GUNS[a.guns[a.held]];
      this.lens(FOV + (g.zoom - FOV) * this.view.aim + (a.run ? 3 : 0) * Math.min(1, v / 4.5));
      cam.updateMatrixWorld();
      this.hands.show(!(a.guns[a.held] === 'dmr' && this.view.aim > 0.82));
      if (!this.paused || this.online) this.hands.update(dt, a, cam, this.view);
      this.yaw = a.yaw;
      return;
    }
    // down: on the floor a moment, then behind someone still up
    this.view.aim = 0;
    this.dead += dt;
    if (this.dead < 2.2) {
      const f = this.stage.space.floorUnder(a.b.x, a.b.y + 0.4, a.b.z) + 0.16, k = Math.min(1, this.dead * 2.4);
      cam.position.lerpVectors(this.deadAt, new THREE.Vector3(this.deadAt.x, f, this.deadAt.z), k * k);
      cam.rotation.z += (1.15 - cam.rotation.z) * Math.min(1, dt * 5);
      return;
    }
    const mates = m.actors.filter((q) => q.team === a.team && q.alive), list = mates.length ? mates : m.actors.filter((q) => q.alive);
    if (!list.some((q) => q.id === this.watch)) this.watch = list[0]?.id ?? -1;
    if (this.take('next')) this.watch = list[(list.findIndex((q) => q.id === this.watch) + 1) % list.length]?.id ?? -1;
    if (this.watch < 0) return;
    const w = m.actors[this.watch], e = m.eye(w), d = Match.dir(w.yaw, w.pitch * 0.5 - 0.1), back = { x: -d.x, y: -d.y, z: -d.z }, from = { x: e.x + Math.cos(w.yaw) * 0.3, y: e.y + 0.12, z: e.z - Math.sin(w.yaw) * 0.3 }, h = this.stage.space.ray(from, back, 1.7), l = Math.max(0.15, (h?.t ?? 1.7) - 0.15);
    cam.position.lerp(new THREE.Vector3(from.x + back.x * l, from.y + back.y * l, from.z + back.z * l), Math.min(1, dt * 12));
    cam.rotation.set(w.pitch * 0.6, w.yaw, 0, 'YXZ');
    this.yaw = w.yaw;
    this.lens(FOV);
  }
}
/** how near a line passes to a point */
function near(p: V3, a: V3, b: V3) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz || 1, k = ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / l; return k < 0.02 || k > 1 ? 99 : Math.hypot(a.x + dx * k - p.x, a.y + dy * k - p.y, a.z + dz * k - p.z); }
