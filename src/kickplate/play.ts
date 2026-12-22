import * as THREE from 'three';
import { loadPeople, setPeopleCore, setPeopleRest, type PeopleKit } from '../people/Humans.ts';
import { lean } from '../people/rocketbox.ts';
import { GADS, GUNS, PEOPLE, person, type Gad, type GunId } from './arms.ts';
import { Ctl, type Act } from './ctl.ts';
import { build, PLANS, roomAt, type PlanId } from './building.ts';
import { Body, FACES } from './folk.ts';
import { loadLight } from './folk.low.ts';
import { Fx } from './fx.ts';
import { Gear, GLOW } from './gear.ts';
import { Hands } from './hands.ts';
import { Lobbies } from '../boost/lobbies.ts';
import { inviteLink } from '../core/invite.ts';
import { Hud, picks, saved, type Picks } from './hud.ts';
import { GuestSide, HostSide, type Table } from './online.ts';
import type { Blow } from './light.worker.ts';
import { armMat, loadPack, LOW, mat, type ArmPart } from './look.ts';
import { BLEED, dist, DRILL, Match, WORTH, type Actor, type Ev, type Thing } from './match.ts';
import { BOOSTS, MODES } from './match.ts';
import { Nav } from './nav.ts';
import type { V3 } from './panels.ts';
import { Progress } from './progress.ts';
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
  gear!: Gear;
  readonly progress = new Progress();
  /** looking through a rover or a camera: which */
  private feed: Feed | null = null;
  private readonly pan = new Map<string, { yaw: number; pitch: number }>();
  /** spots their side has pointed at */
  private marks: { p: V3; text: string; t: number; by: number }[] = [];
  private grindT = 0; private whirT = 0; private beepT = 0;
  private board = false;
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
    lean.on = LOW.on;
    setPeopleCore([...new Set(['Gardener_Male_01', ...FACES()])]);
    setPeopleRest(false);
    this.stage.tier = START.tier;
    let gear: Map<string, ArmPart>;
    [, this.arms, this.lite, this.kit, gear] = await Promise.all([this.stage.load(START.plan, (f) => step(f * 0.8)), loadPack(LOW.on ? 'arms_low' : 'arms'), LOW.on ? new Map<string, ArmPart>() : loadPack('arms_lite'), loadPeople(), loadPack(LOW.on ? 'gear_low' : 'gear'), LOW.on ? loadLight() : null]);
    // (on low, what others hold came with the rest, each gun in one piece)
    if (LOW.on) for (const [k, g] of [...this.arms]) if (k.startsWith('far_')) { this.lite.set(k.slice(4), g); this.arms.delete(k); }
    step(0.9);
    this.armM = armMat(false);
    this.fx = new Fx(this.stage.space);
    this.stage.scene.add(this.fx.group);
    this.hands = new Hands(this.arms, this.stage.scene);
    this.hands.show(false);
    this.gear = new Gear(gear, this.stage.space, this.stage.scene);
    this.hands.carry(this.gear.reader);
    this.hands.boot(gear.get('leg')!);
    this.hands.paint.color.setRGB(...this.progress.paint.c);
    this.progress.onNews = (a, b) => this.hud.news(a, b);
    this.sound.small = LOW.on;
    this.sound.clear = (a, b) => this.stage.space.sees(a, b);
    this.sound.volume = Number(saved.get('vol', '0.8'));
    this.nav = new Nav(this.stage.space, this.stage.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z })));
    this.input();
    await this.warm();
    step(1);
    this.home();
    requestAnimationFrame(this.loop);
  }

  /** everything that can turn up in a round is drawn once before anyone is let in, so that nothing stops to be made ready later */
  private async warm() {
    const s = this.sound.volume;
    this.begin({ ...picks(), size: 5, mode: 'siege' }, 1);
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
    (['eye', 'charge', 'lance', 'pop', 'frag', 'stun', 'gas', 'puck', 'barb', 'jam', 'cover'] as const).forEach((what, i) => this.on({ t: 'thing', what, n: 1 + i, p: { x: 3 + i * 0.4, y: 0.6, z: 4 }, q: { x: 0.6, y: 1, z: 0.1 }, id: 0 }));
    this.on({ t: 'thing', what: 'trap', n: 40, p: at, q: { x: 6, y: 1, z: 5 }, id: 0 });
    this.gear.lay(m);
    m.drill.on = 0;
    for (const a of m.actors) if (a.rover && a !== this.me) { a.rover.on = true; Object.assign(a.rover.b, { x: 4 + a.id * 0.3, y: 0, z: 4.4 }); }
    this.gear.update(0.02, m, this.me.id, () => {});
    this.on({ t: 'sheet', panel: this.stage.b.panels.all.find((p) => p.kind === 'soft' && p.ax !== 1)!.id, side: 1, u: 3, v: 0 });
    for (const [id, b] of this.bodies) { Object.assign(m.actors[id].b, { x: 3 + id * 0.4, y: 0, z: 3 }); b.update(0.02, m.actors[id], c, true); b.p.root.visible = b.gun.visible = true; }
    const all: THREE.Object3D[] = [];
    this.stage.scene.traverse((o) => { if (o.frustumCulled && (o as THREE.Mesh).isMesh) { all.push(o); o.frustumCulled = false; } });
    this.hands.show(true);
    this.hands.flash.visible = true;
    this.hands.kick();
    this.gear.tin(-1, 'rage', { x: 5, y: 0, z: 4 });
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
      paint: (id) => { this.progress.wear(id); this.hands.paint.color.setRGB(...this.progress.paint.c); },
    }, this.progress);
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
    this.took.clear();
    this.runs = [];
    if (!keep) { this.host?.close(); this.guest?.close(); const c = this.coming; this.coming = null; c?.close(); this.host = this.guest = null; this.list(); }
    this.hands.show(false);
    for (const b of this.bodies.values()) b.remove();
    this.bodies.clear();
    this.tidy();
    this.feed = null;
    this.hud.screen(null);
    document.exitPointerLock?.();
  }
  private tidy() {
    this.gear?.clear();
    this.marks = [];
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
    const m = (this.match = new Match(this.stage.space, (e) => { this.host?.on(e); this.on(e); }, { skill: p.skill, seed, nav: this.nav, mode: p.mode }));
    this.me = m.add(p.name || 'You', 0);
    this.me.who = p.in;
    this.me.guns = [p.inGun, 'pistol'];
    this.me.gad = p.inGad;
    m.fill(p.size);
    for (const a of m.actors) this.body(a);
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
    this.lobbies.publish(h?.open && m ? { code: h.net.code, name: this.me.name, mode: m.mode === 'siege' ? `${m.actors.length / 2} a side` : MODES.find((q) => q.id === m.mode)!.name, map: this.stage.b.name, players: h.people(), max: m.room, inMatch: true } : null);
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
      const m = (this.match = new Match(this.stage.space, (e) => this.on(e), { nav: this.nav, mode: w.mode }));
      Object.assign(m, { left: w.left, goal: w.goal, picks: w.picks });
      m.ask = g.send;
      for (const s of w.people) Object.assign(m.add(s.name, s.team, false), s, { b: { ...s.b }, rover: s.rover && { ...s.rover, b: { ...s.rover.b } } });
      for (const a of m.actors) a.ammo = a.guns.map((q) => ({ mag: GUNS[q].mag + 1, spare: GUNS[q].spare }));
      m.apply(w.phase);
      m.clock = w.clock;
      Object.assign(m, { wave: w.wave, left: w.left, picks: w.picks });
      m.drill = w.drill;
      m.found = w.found;
      this.me = m.actors[w.you];
      for (const a of m.actors) this.body(a);
      this.gear.lay(m);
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
      if (m.phase === 'ready') this.card();
      this.hud.call('You are in', m.attacks(this.me) ? 'Breaking in' : 'Holding on', 2.4);
      this.lock();
      if (!this.halt && this.ctl.needs && document.pointerLockElement === null) this.pause(true);
    };
  }
  private body(a: Actor) {
    // (by side and by turn, whoever they are this time: a wave has more on one side than a round has)
    const used = [...this.bodies.keys()].filter((i) => this.match!.actors[i].team === a.team).length, k = `${a.team}:${used}`, old = this.spare.get(k), b = old ?? new Body(this.kit, a, this.arms, this.lite, this.armM, this.stage.space, this.stage.scene, a.team);
    if (old) old.again(a, a.team); else this.spare.set(k, b);
    this.bodies.set(a.id, b);
    if (!a.alive) b.vanish();
  }
  /** the player is this one now */
  own(id: number) {
    const was = this.me;
    this.me = this.match!.actors[id];
    void was;
    this.fresh();
    this.pause(false);
    this.lock();
    if (this.match!.phase === 'ready') this.card();
  }
  private fresh() { this.dead = this.me.alive ? 0 : 3; this.watch = -1; this.crouch = false; this.climb = null; this.eyeY = 0; this.seen.clear(); this.look(null); this.ctl.clear(); }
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
      look: (x, y) => { const a = this.me; if (this.feed) return this.panFeed(x, y); if (!a.alive) return; a.yaw -= x; a.pitch = Math.max(-1.45, Math.min(1.45, a.pitch - y)); this.turned += Math.hypot(x, y); },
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
    if (c.kind === 'mouse' || !c.help || !a.alive || a.down > 0 || this.feed || this.paused || m.phase !== 'live') return;
    const e = m.eye(a), look = (this.sawT -= dt) <= 0;
    if (look) this.sawT = 0.09;
    let best = 0.075, dy = 0, dp = 0;
    for (const q of m.actors) {
      if (q.team === a.team || !m.up(q)) continue;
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
    this.hud.pause(on, () => { this.pause(false); this.lock(); }, () => this.home(), code ? { code, link: inviteLink({ join: code }), open: h ? h.open : null, sides: this.match?.mode !== 'hold', set: (v) => { if (h) { h.open = v; this.list(); this.pause(true); } }, swap: () => { if (h) h.swap(); else this.guest?.send({ t: 'swap' }); } } : null);
  }
  private take(k: Act) { return this.ctl.take(k); }

  private mine(dt: number) {
    const m = this.match!, a = this.me, C = this.ctl;
    if (m.phase === 'ready') {
      const list = PEOPLE.filter((p) => p.side === (m.attacks(a) ? 'in' : 'hold'));
      list.forEach((p, i) => { if (this.take(`pick${i + 1}` as Act)) this.pick(p.id, p.guns[0]); });
      if (this.take('go')) this.ready();
    } else if (m.phase === 'prep' && m.mode === 'hold' && this.take('go')) this.ready();
    // (while they wait to come back they can be somebody else)
    else if (m.mode === 'scrap' && !a.alive) PEOPLE.filter((p) => p.side === (m.attacks(a) ? 'in' : 'hold')).forEach((p, i) => { if (this.take(`pick${i + 1}` as Act)) { this.pick(p.id, p.guns[0]); this.hud.feed(`<span>Next you are</span><b class="us">${p.name}</b>`); } });
    this.board = C.is('board');
    if (this.paused) C.clear();
    if (this.take('feed')) this.screens();
    if (this.feed) this.drive(dt);
    if (this.take('mark')) this.point();
    if (!a.alive) return;
    if (a.down > 0) return this.crawl(dt);
    if (a.rope) return this.climbing(dt);
    this.steadyHand(dt);
    const fire = C.is('fire'), aim = C.is('aim');
    if (!fire) this.pulled = false;
    if (this.take('crouch')) this.crouch = !this.crouch;
    const free = (m.active(a) || m.phase === 'after') && !this.feed;
    let wx = 0, wz = 0;
    const f = this.feed ? 0 : C.my, s = this.feed ? 0 : C.mx;
    if (free && !this.climb) { const sin = Math.sin(a.yaw), cos = Math.cos(a.yaw); wx = -sin * f + cos * s; wz = -cos * f - sin * s; }
    a.run = C.is('run') && f > 0.3 && !aim && !fire;
    if (a.run) this.crouch = false;
    a.crouch = this.crouch;
    a.aim = aim && !a.run && !this.feed && !this.climb;
    a.lean += ((C.is('leanR') ? 1 : 0) - (C.is('leanL') ? 1 : 0) - a.lean) * (1 - Math.exp(-dt * 11));
    if (Math.abs(a.lean) > 0.05) { const w = Math.sign(a.lean), h = this.stage.space.ray({ x: a.b.x, y: a.b.y + a.b.h - 0.2, z: a.b.z }, { x: Math.cos(a.yaw) * w, y: 0, z: -Math.sin(a.yaw) * w }, 0.62); if (h) a.lean = w * Math.min(Math.abs(a.lean), Math.max(0, (h.t - 0.24) / 0.36)); }
    // one thing held at a time: the tool, or whatever is in front
    let use: { label: string; key: string; k: number } | null = null;
    const g = C.is('gad'), q = C.is('tool'), t = this.feed ? null : m.toolUse(a), n = this.feed ? null : m.gadUse(a), u = this.feed ? null : m.uses(a), j = g ? n : q ? t : C.is('use') ? u : null, L = C.label('use'), T = C.label('tool'), G = C.label('gad');
    if (j && !this.used) { const at = (a.job?.what === j.what ? a.job.t : 0) / j.secs, was = a.job?.what; wx = wz = 0; if (m.work(a, j, dt)) { this.used = true; if (j.label.startsWith('Throw')) { this.sound.pin(null); this.hands.land(5); } } if (was !== j.what && j.what.startsWith('raise')) this.sound.click(null, 700, 2); use = j.secs > 1e6 ? null : { label: j.label, key: g ? G : q ? T : L, k: at }; }
    else { a.job = null; use = u ? { label: u.label, key: L, k: 0 } : t && !['eye', 'gas', 'jam', 'cover', 'pulse'].includes(person(a.who).tool) ? { label: t.label, key: T, k: 0 } : n && (a.gad === 'pop' || n.label === 'Set it off') ? { label: n.label, key: G, k: 0 } : null; }
    if (!q && !g && !C.is('use')) this.used = false;
    C.show({ use: !!u, tool: !!t, gad: !!n, feed: this.feeds().length > 0 || (a.rover?.left ?? 0) > 0, crouch: this.crouch });
    this.use = use;
    if (free && !a.job) {
      const sw = this.take('swap');
      if ((this.take('gun1') || (sw && a.held)) && a.held) { a.held = 0; a.reload = 0; a.cool = 0.4; this.sound.click(null, 1700, 2); }
      else if ((this.take('gun2') || sw) && !a.held) { a.held = 1; a.reload = 0; a.cool = 0.25; this.sound.click(null, 2600, 1); }
      if (this.take('reload')) { const was = a.reload; m.reload(a); if (!was && a.reload) this.sound.click(null, 1500, 2); }
      if (this.take('knife') && m.knife(a)) { this.hands.hit(); this.sound.swish(); }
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

  /** on the floor: along it, slowly, or a hand on the wound */
  private crawl(dt: number) {
    const m = this.match!, a = this.me, C = this.ctl, j = C.is('use') ? m.uses(a) : null, sin = Math.sin(a.yaw), cos = Math.cos(a.yaw);
    this.crouch = false;
    a.aim = a.run = a.crouch = false;
    a.lean = 0;
    m.work(a, j, dt);
    m.walk(a, j ? 0 : -sin * C.my + cos * C.mx, j ? 0 : -cos * C.my - sin * C.mx, dt);
    this.use = { label: j ? 'Holding the wound' : 'Hold the wound: it bleeds slower', key: C.label('use'), k: a.down / BLEED };
    C.show({ use: true, tool: false, gad: false, feed: false, crouch: false });
  }

  /** on a rope: up, down and along the wall; Climb goes in at a window, Crouch lets go */
  private climbing(dt: number) {
    const m = this.match!, a = this.me, C = this.ctl, r = a.rope!, fire = C.is('fire');
    if (!fire) this.pulled = false;
    a.crouch = a.run = false;
    a.lean = 0;
    a.aim = C.is('aim');
    // (right is right however they hang)
    const right = r.ax === 0 ? -Math.sin(a.yaw) : Math.cos(a.yaw), along = C.mx * (Math.abs(right) < 0.15 ? 0 : Math.sign(right));
    m.swing(a, C.my, along, dt);
    if (!a.rope) return;
    const q = m.swingIn(a), g = C.is('gad') ? m.gadUse(a) : null;
    if (g && !this.used) { if (m.work(a, g, dt)) { this.used = true; this.sound.pin(null); } } else a.job = null;
    if (!C.is('gad')) this.used = false;
    this.use = q ? (q.v ? { label: 'In through the window', key: C.label('climb'), k: 0 } : q.w.up ? { label: 'Break the boards', key: C.label('knife'), k: 0 } : null) : a.b.y < 0.6 && C.my <= 0 ? { label: 'Up the wall', key: C.kind === 'touch' || C.kind === 'pad' ? 'Stick' : 'W', k: 0 } : null;
    C.show({ use: false, tool: false, gad: !!m.gadUse(a), feed: false, crouch: false });
    if (this.take('crouch')) { m.letGo(a); return; }
    if (this.take('climb') && q?.v) {
      this.climb = { a: { x: a.b.x, y: a.b.y, z: a.b.z }, b: q.v, top: Math.max(a.b.y, q.w.o.v0) + 0.05, t: 0 };
      m.letGo(a);
      m.noise(a.b, 18, a.id);
      this.sound.step(null, 2, 'cloth');
      this.smash({ x: (a.b.x + q.v.x) / 2, y: q.v.y, z: (a.b.z + q.v.z) / 2 });
      return;
    }
    if (this.take('reload')) m.reload(a);
    if (this.take('swap')) { a.held = a.held ? 0 : 1; a.reload = 0; a.cool = 0.35; }
    if (this.take('knife') && m.knife(a)) { this.hands.hit(); this.sound.swish(); }
    if (fire && m.active(a) && !a.job) { const w = m.gun(a); if ((w.auto || !this.pulled) && a.cool <= 0) { if (!m.fire(a) && !a.ammo[a.held].mag) this.sound.click(null, 3000); this.pulled = true; } }
  }

  // ------------------------------------------------------------------ rovers and cameras
  /** everything their side can look through just now, their own rover first */
  private feeds(): Feed[] {
    const m = this.match!, a = this.me, out: Feed[] = [];
    if (m.attacks(a)) {
      if (a.rover?.on) out.push({ id: `r${a.id}`, name: 'Your rover', who: a });
      for (const q of m.actors) if (q !== a && q.team === a.team && q.rover?.on) out.push({ id: `r${q.id}`, name: `${q.name}'s rover`, who: q });
    }
    for (const t of m.things) if (t.team === a.team && !t.v && (t.what === 'eye' || t.what === 'cam')) out.push({ id: `t${t.n}`, name: t.what === 'cam' ? this.stage.b.eyes[-1 - t.n].name : `${m.actors[t.id].name}'s camera`, thing: t });
    return out;
  }
  private look(f: Feed | null) {
    this.feed = f;
    if (this.me) this.me.away = !!f && this.me.alive;
    this.hud.screen(f && this.match ? f.name : null, f?.who === this.me ? 'Drive it about. Whoever it sees is marked' : 'Look round');
    if (f) { this.crouch = false; this.sound.click(null, 1900, 1); }
  }
  private screens() {
    const m = this.match!, a = this.me;
    if (this.feed) return this.look(null);
    if ((m.phase !== 'prep' && m.phase !== 'live') || (a.alive && (a.down > 0 || a.rope || this.climb))) return;
    if (a.alive && a.rover && !a.rover.on && a.rover.left > 0 && m.launch(a)) { this.wantRover = 1.5; if (!m.ask) this.look(this.feeds()[0]); return; }
    const f = this.feeds();
    if (f.length) this.look(f[0]); else this.hud.call('Nothing to look through', m.attacks(a) ? 'No rovers left' : 'They have shot your cameras', 1.6);
  }
  /** a guest has asked for theirs to be put down, and waits to be told that it is */
  private wantRover = 0;
  private drive(dt: number) {
    const m = this.match!, a = this.me, C = this.ctl, list = this.feeds(), i = list.findIndex((f) => f.id === this.feed!.id);
    if (i < 0) { this.look(m.phase === 'prep' ? list[0] ?? null : null); return; }
    this.feed = list[i];
    if (this.take('next') && list.length > 1) { this.look(list[(i + 1) % list.length]); return; }
    if (this.feed.who === a && a.alive) {
      m.roll(a, C.my, C.mx, dt, this.take('climb'));
      const v = a.rover!.b, sp = Math.hypot(v.vx, v.vz);
      if (sp > 0.4 && (this.whirT -= dt) < 0) { this.whirT = 0.1; this.sound.whirr(null, sp / 3.7); }
    }
  }
  private panFeed(x: number, y: number) {
    const f = this.feed!;
    if (f.who === this.me) { const v = this.me.rover!; v.yaw -= x; v.pitch = Math.max(-0.5, Math.min(0.8, v.pitch - y)); return; }
    const p = this.pan.get(f.id) ?? { yaw: 0, pitch: f.who ? 0 : -0.25 };
    p.yaw = f.thing?.what === 'cam' ? Math.max(-1.15, Math.min(1.15, p.yaw - x)) : p.yaw - x;
    p.pitch = Math.max(-1.1, Math.min(0.7, p.pitch - y));
    this.pan.set(f.id, p);
  }
  /** where a camera is, and which way it looks */
  private lensOf(f: Feed): { p: V3; yaw: number; pitch: number } | null {
    const p = this.pan.get(f.id) ?? { yaw: 0, pitch: f.who ? 0 : -0.25 }, v = f.who?.rover;
    if (v) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), own = f.who === this.me; return { p: { x: v.b.x - s * 0.1, y: v.b.y + 0.12, z: v.b.z - c * 0.1 }, yaw: v.yaw + (own ? 0 : p.yaw), pitch: own ? v.pitch : p.pitch }; }
    const t = f.thing;
    if (!t) return null;
    if (t.what === 'cam') return { p: { x: t.p.x - Math.sin(t.u!) * 0.1, y: t.p.y - 0.08, z: t.p.z - Math.cos(t.u!) * 0.1 }, yaw: t.u! + p.yaw, pitch: p.pitch };
    const n = t.q ?? { x: 0, y: 1, z: 0 };
    return { p: { x: t.p.x + n.x * 0.05, y: t.p.y + n.y * 0.05, z: t.p.z + n.z * 0.05 }, yaw: (Math.abs(n.y) > 0.6 ? 0 : Math.atan2(-n.x, -n.z)) + p.yaw, pitch: p.pitch + 0.25 };
  }
  /** a finger pointed at whatever is in the middle of the picture, for their side to see */
  private point() {
    const m = this.match!, cam = this.stage.cam, a = this.me, d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), o = cam.position, h = this.stage.space.ray(o, d, 60), far = h?.t ?? 60;
    if (m.phase !== 'live' && m.phase !== 'prep') return;
    let p: V3 = { x: o.x + d.x * far, y: o.y + d.y * far, z: o.z + d.z * far }, text = '', best = 0.05;
    for (const q of m.actors) { if (q.team === a.team || !q.alive) continue; const x = q.b.x - o.x, y = q.b.y + q.b.h * 0.6 - o.y, z = q.b.z - o.z, l = Math.hypot(x, y, z), k = Math.acos(Math.min(1, (x * d.x + y * d.y + z * d.z) / l)); if (l < far + 0.6 && k < best + 0.3 / l) { best = k; p = { x: q.b.x, y: q.b.y + 1.2, z: q.b.z }; text = 'Enemy'; } }
    if (!text) text = roomAt(this.stage.b.rooms, p.x, p.y, p.z)?.label ?? 'Outside';
    m.mark(a, p, text);
  }
  /** no more to choose: on with it */
  private ready() { if (this.guest) return; if (this.host && this.host.people() > 1) return; this.match?.skip(); }

  private used = false;
  private use: { label: string; key: string; k: number } | null = null;
  /** before the doors open those breaking in stay out in the street, and those inside stay in */
  private leash(a: Actor) {
    const m = this.match!;
    if (m.phase !== 'prep' && m.phase !== 'ready') return;
    const out = 1.8, b = a.b, { W, D } = this.stage.b, inside = b.x > -out && b.x < W + out && b.z > -out && b.z < D + out;
    if (m.mode === 'scrap') return;
    if (m.attacks(a) && inside) { const d = [b.x + out, W + out - b.x, b.z + out, D + out - b.z], k = d.indexOf(Math.min(...d)); if (k === 0) b.x = -out; else if (k === 1) b.x = W + out; else if (k === 2) b.z = -out; else b.z = D + out; }
    else if (!m.attacks(a)) { b.x = Math.max(0.4, Math.min(W - 0.4, b.x)); b.z = Math.max(0.4, Math.min(D - 0.4, b.z)); }
  }
  private pick(id: string, gun: GunId, gad?: Gad) {
    const m = this.match!, a = this.me, p = person(id), s = picks(), k = p.side === 'in' ? 'inGad' : 'holdGad';
    gad ??= s[k];
    if (GADS[gad]?.side !== p.side) gad = p.side === 'in' ? 'stun' : 'barb';
    if (m.ask) m.ask({ t: 'pick', who: id, guns: [p.guns.includes(gun) ? gun : p.guns[0], 'pistol'], gad });
    m.outfit(a, id, gun, gad);
    s[p.side] = id;
    s[k] = gad;
    s[p.side === 'in' ? 'inGun' : 'holdGun'] = a.guns[0];
    saved.set('picks', JSON.stringify(s));
    this.card();
  }
  private card() { if (this.match!.phase !== 'ready') return; this.hud.card(this.match!, this.me, (i, g, q) => this.pick(i, g, q), this.guest || (this.host && this.host.people() > 1) ? null : () => this.ready()); }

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
          this.look(null);
          this.gear.lay(m);
          const p = picks(), side = m.attacks(me) ? 'in' : 'hold';
          this.pick(p[side], side === 'in' ? p.inGun : p.holdGun);
          this.stage.shell.update(this.stage.space.boards);
        } else this.hud.uncard();
        if (m.mode === 'scrap' && e.phase === 'live') { this.hud.call('Scrap', `First side to ${m.goal}`, 2.4); S.got(); break; }
        if (m.mode === 'hold' && e.phase === 'prep') { this.look(null); this.hud.call(`Wave ${m.wave}`, m.wave > 1 ? 'You have your kit back. The walls stay as they are' : `Hold ${this.ctl.label('use')} at a door for boards, at a wall for steel`, 3.6); break; }
        if (m.mode === 'hold' && e.phase === 'live') { this.hud.call('Here they come', m.wave % 3 === 0 ? 'And something big is with them' : `Keep them off the safes: ${m.site.name}`, 2.8); S.alarm(); break; }
        if (m.mode === 'hold' && e.phase === 'after') { this.progress.did('round', 100); this.best(m.wave); this.hud.call(e.why ?? '', m.wave < 10 ? 'The next one is bigger' : '', 3.4); S.end(true); break; }
        if (m.mode === 'hold' && e.phase === 'over') this.best(e.won === me.team ? 10 : m.wave - 1);
        if (e.phase === 'prep') { const L = (k: Act) => this.ctl.label(k); this.hud.call(m.attacks(me) ? 'Find the safes' : 'Get ready', m.attacks(me) ? 'Drive your rover in. It goes under the boards' : `Hold ${L('use')} at a door for boards, at a wall for steel. ${L('tool')} is your tool, ${L('gad')} your ${GADS[me.gad].name.toLowerCase()}`, 4.4); if (m.attacks(me)) this.screens(); }
        if (e.phase === 'live') { this.look(null); this.hud.call(m.attacks(me) ? 'Go' : 'Here they come', m.attacks(me) ? `Set the drill on a safe: ${m.site.name}` : 'Do not let them set the drill', 3); S.got(); }
        if (e.phase === 'after') { this.look(null); if (e.won === me.team) this.progress.did('round', 100); this.hud.call(e.won === me.team ? 'Round won' : 'Round lost', e.why, 5); S.end(e.won === me.team); }
        if (e.phase === 'over') { this.look(null); if (e.won === me.team) { this.progress.did('round', 100); this.progress.did('match', 300); } document.exitPointerLock?.(); S.end(e.won === me.team); setTimeout(() => { if (this.match === m) this.hud.over(m, this.me, e.won === this.me.team, e.why ?? '', this.guest ? null : () => { if (this.host) m.again(); else this.start(picks()); this.lock(); }, () => this.home(), this.progress); }, 2200); }
        break;
      }
      case 'who': { const b = this.bodies.get(e.id); b?.rename(A(e.id)); break; }
      case 'glass': this.shatter(e.id); break;
      case 'spawn': {
        const a = A(e.id);
        this.bodies.get(e.id)?.stand();
        if (a === me) { this.eyeY = 0; this.shake = 0; if (this.dead) { this.dead = 0; this.watch = -1; this.crouch = false; this.climb = null; this.look(null); this.hands.show(true); S.click(null, 900, 2); } }
        else if (m.phase === 'live') this.fx.glow.add({ x: a.b.x, y: a.b.y + 1, z: a.b.z }, { x: 0, y: 0, z: 0 }, 0.9, 0, 0.25, a.team === me.team ? [0.5, 1.4, 3] : [3, 1.1, 0.4], 0.5);
        if (a.boss) { this.hud.call('A big one', 'It takes a lot of stopping. Aim for the head', 3); S.alarm(); }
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
        if (e.id === me.id && this.feed) this.look(null);
        if (e.id === me.id) { this.hud.hurt(e.dmg / 60, Math.atan2(from.x - me.b.x, -(from.z - me.b.z)) + me.yaw); S.hurt(); this.shake = Math.min(1.4, this.shake + e.dmg / 70); }
        else this.fx.blood({ x: f.b.x, y: f.b.y + f.b.h * (e.part === 'head' ? 0.92 : e.part === 'limb' ? 0.35 : 0.7), z: f.b.z }, { x: d.x / l, y: 0, z: d.z / l });
        if (e.by === me.id && e.id !== me.id) { this.hud.hit(false, e.part === 'head'); S.tick(); this.count(e.id, e.dmg, e.part === 'head'); }
        break;
      }
      case 'die': {
        const f = A(e.id), by = e.by >= 0 ? A(e.by) : null;
        this.bodies.get(e.id)?.fall(e.dir, e.gun === 'blast' ? 5 : e.gun === 'shotgun' ? 3.4 : 1.8, { x: f.b.vx, y: f.b.vy, z: f.b.vz });
        this.fx.blood({ x: f.b.x, y: f.b.y + f.b.h * (e.part === 'head' ? 0.92 : 0.7), z: f.b.z }, { x: e.dir.x, y: 0, z: e.dir.z });
        this.hud.kill(by, f, how(e.gun), e.part === 'head', e.through, me);
        if (e.by === me.id && f !== me) { this.hud.hit(true, false); S.got(); this.felled(f.id); }
        if (f === me) { this.dead = 0.001; this.deadAt.copy(this.stage.cam.position); this.hands.show(false); this.look(null); this.hud.call(by && by !== me ? `${by.name} got you` : 'You are out', `${by && by !== me && by.alive ? `${how(e.gun)}, ${Math.max(1, Math.ceil(by.hp))} health left. ` : ''}${m.mode === 'scrap' ? `Straight back in${this.ctl.kind === 'mouse' || this.ctl.kind === 'trackpad' ? '. 1 to 6 to be somebody else' : ''}` : `${this.ctl.label('next')} changes who you watch, ${this.ctl.label('feed')} the cameras`}`, m.mode === 'scrap' ? 2.2 : 4.4); }
        this.alone();
        break;
      }
      case 'down': {
        const f = A(e.id), by = e.by >= 0 ? A(e.by) : null;
        this.fx.blood({ x: f.b.x, y: f.b.y + 0.9, z: f.b.z }, { x: 0, y: -0.4, z: 0 });
        S.thump(f === me ? null : f.b);
        this.hud.kill(by, f, `${how(e.gun)} put down`, false, false, me);
        if (e.by === me.id && f !== me) { this.hud.hit(true, e.part === 'head'); S.got(); this.felled(f.id); }
        if (f === me) { this.climb = null; this.look(null); this.crouch = false; S.hurt(); this.hud.call('You are down', `A friend can get you up. Hold ${this.ctl.label('use')} to slow the bleeding`, 4); }
        else if (f.team === me.team) this.hud.feed(`<b class="us">${f.name}</b><span>needs getting up</span>`);
        this.alone();
        break;
      }
      case 'up': { const f = A(e.id); if (f === me) { this.hud.call('Back up', `${A(e.by).name} got you on your feet`, 2.2); S.got(); } else if (f.team === me.team) this.hud.feed(`<b class="us">${A(e.by).name}</b><span>got</span><b class="us">${f.name}</b><span>up</span>`); break; }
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
      case 'thing': {
        if (e.what === 'gone') { if (e.broke) { this.fx.hit(e.p, { x: 0, y: 1, z: 0 }, 'metal'); S.hit(e.p, 'metal'); S.click(e.p, 900, 2); } this.gear.gone(e.n); break; }
        this.gear.add(e, m);
        if (e.v) S.pin(e.p); else S.click(e.p, e.what === 'cover' ? 500 : 1500, e.what === 'barb' ? 4 : 2);
        if (e.what === 'gas') setTimeout(() => { if (this.match === m) S.gas(m.things.find((t) => t.n === e.n)?.p ?? e.p); }, 1000);
        break;
      }
      case 'drill':
        if (e.on >= 0) { S.alarm(); this.hud.call(m.attacks(me) ? 'The drill is on' : 'They have set the drill', m.attacks(me) ? `Keep them off it for ${DRILL} seconds` : `Smash it. ${DRILL} seconds`, 3.4); } else S.crash(m.safes[0]);
        break;
      case 'found': if (m.mode === 'siege' && m.attacks(me)) { this.hud.call('Safes found', m.site.name, 2.6); S.got(); } break;
      case 'rover': if (e.broke) { this.fx.hit(e.p, { x: 0, y: 1, z: 0 }, 'metal'); S.hit(e.p, 'metal'); if (e.id === me.id) this.hud.feed('<span>Your rover is gone</span>'); } else if (e.id === me.id && this.wantRover > 0) { this.wantRover = 0; this.look(this.feeds()[0] ?? null); } break;
      case 'off': this.bodies.get(e.id)?.vanish(); break;
      case 'tally': break;
      case 'boost': {
        if (e.id < 0) { this.gear.tin(e.n, e.kind, e.p); S.click(e.p, 2400, 2); break; }
        this.gear.untin(e.n);
        const c = GLOW[e.kind];
        for (let k = 0; k < 12; k++) this.fx.glow.add({ x: e.p.x, y: e.p.y + 0.4, z: e.p.z }, { x: (Math.random() - 0.5) * 3, y: 1 + Math.random() * 2, z: (Math.random() - 0.5) * 3 }, 0.03, 0, 0.5, [c[0] * 5, c[1] * 5, c[2] * 5], 1, 5, 1);
        if (e.id === me.id) { S.got(); if (e.n >= 0) this.hud.call(BOOSTS[e.kind].name, BOOSTS[e.kind].secs ? `${BOOSTS[e.kind].secs} seconds` : '', 1.8); }
        break;
      }
      case 'streak': {
        const said = e.n === 3 ? 'You can see them through the walls' : e.n === 5 ? 'Everything you fire hits twice as hard' : 'All of it at once';
        if (e.id === me.id) { this.hud.call(`${e.n} in a row`, said, 2.6); S.alarm(); } else this.hud.feed(`<b class="${A(e.id).team === me.team ? 'us' : 'them'}">${A(e.id).name}</b><span>has ${e.n} in a row</span>`);
        break;
      }
      case 'kick': S.thump(e.id === me.id ? null : e.p); if (e.id === me.id) { this.hands.kick(); this.shake = Math.min(1.4, this.shake + 0.55); } else this.bodies.get(e.id)?.shot(); break;
      case 'flash': this.fx.burst(e.p); S.crack(e.p); break;
      case 'blind': if (e.id === me.id) { S.ring(Math.max(1, e.secs)); this.hud.blind(e.secs); } break;
      case 'rattle': S.rattle(e.p); break;
      case 'knife': if (e.id !== me.id) S.thump(e.p); else S.thump(null); if (e.id !== me.id) this.bodies.get(e.id)?.shot(); break;
      case 'mark': if (A(e.id).team !== me.team) break; this.marks = this.marks.filter((q) => q.by !== e.id); this.marks.push({ p: e.p, text: e.text, t: 7, by: e.id }); S.tick(); break;
      case 'score': if (e.id !== me.id) break; this.hud.points(e.what, WORTH[e.what], e.of); this.progress.did(e.what, WORTH[e.what]); break;
      case 'seen': if (e.team === me.team) for (const i of e.ids) this.seen.set(i, 1.1); break;
      case 'step': { const r = roomAt(this.stage.b.rooms, e.p.x, e.p.y, e.p.z), k = !r ? (this.stage.b.id === 'lodge' ? 'cloth' : 'stone') : r.under[0] === 'carpet' ? 'cloth' : ['parquet', 'boards'].includes(r.under[0]) ? 'wood' : 'stone'; S.step(e.id === me.id ? null : e.p, e.k, k); break; }
      case 'say': if (A(e.id).team === me.team && e.id !== me.id) this.hud.feed(`<b class="us">${A(e.id).name}</b><span>${e.text}</span>`); break;
    }
  }

  private best(n: number) { const k = 'best.' + this.stage.b.id; if (n > Number(saved.get(k, '0'))) saved.set(k, String(n)); }
  /** the last of a side still standing is told so */
  private alone() {
    const m = this.match!, me = this.me;
    if (m.phase !== 'live') return;
    const n = (t: number) => m.actors.filter((a) => a.team === t && m.up(a)).length;
    if (m.mode !== 'scrap' && n(me.team) === 1 && m.up(me) && m.actors.filter((a) => a.team === me.team).length > 1) this.hud.call('Last one standing', `${m.mode === 'hold' ? m.left : n(1 - me.team)} of them left`, 2.6);
  }

  /** what each of them has taken from the player just now, shown over their heads */
  private readonly took = new Map<number, { n: number; t: number; head: boolean; dead: boolean }>();
  private runs: number[] = [];
  private count(id: number, n: number, head: boolean) { const q = this.took.get(id); if (q && !q.dead) { q.n += n; q.t = 1.1; q.head = head; } else this.took.set(id, { n, t: 1.1, head, dead: false }); }
  /** one more of them down: two or more close together is a run */
  private felled(id: number) {
    const q = this.took.get(id), now = this.match!.time;
    if (q) { if (q.dead) return; q.dead = true; q.t = 1.3; } else this.took.set(id, { n: 0, t: 0.9, head: false, dead: true });
    this.runs = this.runs.filter((t) => now - t < 4.5);
    this.runs.push(now);
    if (this.runs.length > 1) this.hud.run(this.runs.length);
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
      for (const t of m.things) if (t.what === 'gas' && t.t > 1) this.fx.gas(t.p, t.t - 1, 14, dt);
      this.noises(dt);
    }
    if (this.me.job?.what === 'tool' && person(this.me.who).tool === 'pulse') { const b = this.me.b, s = Math.sin(this.me.yaw), c = Math.cos(this.me.yaw); this.gear.read(dt, [...this.seen.keys()].map((i) => { const q = m.actors[i].b, x = q.x - b.x, z = q.z - b.z; return [x * c - z * s, -x * s - z * c] as [number, number]; }).filter(([r, f]) => f > 0 && Math.hypot(r, f) < 12)); }
    this.eyes(dt);
    if (!this.paused || this.online) for (const [id, b] of this.bodies) { if (id === this.me.id && this.me.alive && !this.feed) b.hide(); else b.update(dt, m.actors[id], cam, id !== this.me.id && m.actors[id].alive && m.actors[id].team === this.me.team && id !== this.watch); }
    this.gear.update(this.paused && !this.online ? 0 : dt, m, this.feed?.who?.id ?? -1, (p, n, k) => { for (let i = 0; i < k; i++) this.fx.glow.add(p, { x: n.x * (1 + Math.random() * 2) + (Math.random() - 0.5) * 2, y: n.y * 2 + Math.random() * 1.6, z: n.z * (1 + Math.random() * 2) + (Math.random() - 0.5) * 2 }, 0.012, 0, 0.18 + Math.random() * 0.25, [9, 5, 1.6], 1, 9, 1); });
    this.fx.update(this.paused && !this.online ? 0 : dt, innerHeight / (2 * Math.tan((cam.fov * Math.PI) / 360)) * this.stage.r.getPixelRatio());
    this.sound.listen(cam.position, this.yaw);
    const pins: Parameters<Hud['pins']>[0] = [], v = new THREE.Vector3(), pin = (x: number, y: number, z: number, text: string, cls: string) => { v.set(x, y, z).project(cam); if (v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.94) pins.push({ x: v.x / 2 + 0.5, y: 0.5 - v.y / 2, text, cls }); };
    const own = this.me, foes = m.attacks(own);
    if (m.mode !== 'scrap' && (!foes || m.found) && (m.phase === 'live' || m.phase === 'prep')) m.safes.forEach((c, n) => { if (m.drill.on >= 0 && m.drill.on !== n) return; pin(c.x, c.y + 1.15, c.z, m.drill.on === n ? `${Math.ceil(m.clock)}` : `${'AB'[n]} ${Math.round(dist(c, cam.position))} m`, m.drill.on === n ? 'case drill' : 'case'); });
    for (const q of m.actors) if (q !== own && q.team === own.team && q.alive && q.down > 0) pin(q.b.x, q.b.y + 0.9, q.b.z, `${q.name} ${Math.ceil(q.down)}`, 'hurtp');
    this.marks = this.marks.filter((q) => (q.t -= dt) > 0);
    for (const q of this.marks) pin(q.p.x, q.p.y, q.p.z, q.text, q.text === 'Enemy' ? 'seen' : 'markp');
    for (const [id, t] of this.seen) { if (t <= 0 || !m.actors[id].alive) { this.seen.delete(id); continue; } this.seen.set(id, t - dt); const b = m.actors[id].b; pin(b.x, b.y + 1.2, b.z, '', 'seen'); }
    for (const [id, q] of this.took) { if ((q.t -= dt) <= 0) { this.took.delete(id); continue; } if (!q.n) continue; const b = m.actors[id].b; pin(b.x, b.y + (q.dead ? 1 : b.h) + 0.28 + (1.1 - q.t) * 0.35, b.z, String(q.n), `num${q.dead ? ' dead' : q.head ? ' head' : ''}`); }
    for (const q of m.picks) { const d = dist(q.p, cam.position); if (d < 9 && Math.abs(q.p.y - own.b.y) < 1.5) pin(q.p.x, q.p.y + 0.85, q.p.z, BOOSTS[q.kind].name, 'tin'); }
    this.hud.pins(pins);
    const g = m.gun(this.me), mv = Math.min(1, Math.hypot(this.me.b.vx, this.me.b.vz) / 4.6);
    this.view.spread += (g.hip * (this.me.crouch ? 0.8 : 1) * (1 + mv * 0.8) + this.me.kick.up * 0.6 - this.view.spread) * Math.min(1, dt * 14);
    this.hud.update(dt, m, this.me, this.me.alive && m.phase !== 'ready' && !this.feed ? this.use : null, this.view, !this.me.alive && this.watch >= 0 ? m.actors[this.watch].name : '', { gad: this.ctl.label('gad'), tool: this.ctl.label('tool'), feed: this.ctl.label('feed'), off: !!this.feed, board: this.board });
    this.stage.render();
    this.ctl.done();
  }
  /** what goes on making a noise: the drill, a lance, rovers near by */
  private noises(dt: number) {
    const m = this.match!, at = this.gear.drillAt();
    if ((this.grindT -= dt) < 0) {
      this.grindT = 0.17;
      if (at && m.phase === 'live') this.sound.grind(at);
      for (const t of m.things) if (t.what === 'lance' && t.t > 0.5) this.sound.gas(t.p);
      for (const a of m.actors) if (a !== this.me && a.rover?.on && Math.hypot(a.rover.b.vx, a.rover.b.vz) > 0.5) this.sound.whirr(a.rover.b, 0.6);
    }
    if (at && m.phase === 'live' && (this.beepT -= dt) < 0) { this.beepT = m.clock < 10 ? 0.35 : 1; this.sound.beep(at, m.clock < 10 ? 1600 : 1250); }
  }

  private yaw = 0;
  private lens(f: number) { const c = this.stage.cam; if (Math.abs(c.fov - f) > 0.02) { c.fov = f; c.updateProjectionMatrix(); } }
  private eyes(dt: number) {
    const m = this.match!, a = this.me, cam = this.stage.cam;
    this.shake *= Math.exp(-dt * 7);
    const sh = this.shake ** 1.5 * 0.022, j = () => (Math.random() - 0.5) * 2 * sh;
    if (this.wantRover > 0) this.wantRover -= dt;
    if (this.feed) {
      const l = this.lensOf(this.feed);
      if (l) {
        cam.position.set(l.p.x, l.p.y, l.p.z);
        cam.rotation.set(l.pitch, l.yaw, 0, 'YXZ');
        this.lens(88);
        cam.updateMatrixWorld();
        this.view.aim = 0;
        this.hands.show(false);
        this.yaw = l.yaw;
        return;
      }
    }
    if (a.alive) {
      const e = m.eye(a), v = Math.hypot(a.b.vx, a.b.vz);
      // steps are eased over; the head bobs a little with each one
      const want = a.b.y;
      this.eyeY = !this.eyeY || Math.abs(this.eyeY - want) > 0.8 ? want : this.eyeY + (want - this.eyeY) * (1 - Math.exp(-dt * 17));
      this.bob += v * dt * (a.run ? 2.55 : 3.6);
      const k = Math.min(1, v / 2.9) * (a.b.grounded ? 1 : 0) * (1 - this.view.aim * 0.7);
      cam.position.set(e.x, e.y - want + this.eyeY - Math.abs(Math.sin(this.bob)) * 0.02 * k, e.z);
      this.tilt += (-a.lean * 0.21 + (a.down > 0 ? 0.16 : 0) - this.tilt) * (1 - Math.exp(-dt * 12));
      cam.rotation.set(Math.min(1.5, a.pitch + a.kick.up) + j(), a.yaw + a.kick.side + j(), this.tilt + Math.cos(this.bob) * 0.0035 * k + j() * 0.6, 'YXZ');
      const g = GUNS[a.guns[a.held]];
      this.lens(FOV + (g.zoom - FOV) * this.view.aim + (a.run ? 3 : 0) * Math.min(1, v / 4.5));
      cam.updateMatrixWorld();
      this.hands.show(!(a.guns[a.held] === 'dmr' && this.view.aim > 0.82) && a.down <= 0);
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
/** something to look through: a rover, by whose it is, or a camera on a wall */
interface Feed { id: string; name: string; who?: Actor; thing?: Thing }
const how = (g: Extract<Ev, { t: 'die' }>['gun']) => (g === 'blast' ? 'Blast' : g === 'fall' ? 'Fall' : g === 'knife' ? 'Gun butt' : g === 'boot' ? 'Boot' : g === 'bled' ? 'Bled out' : GUNS[g].name);
/** how near a line passes to a point */
function near(p: V3, a: V3, b: V3) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz || 1, k = ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / l; return k < 0.02 || k > 1 ? 99 : Math.hypot(a.x + dx * k - p.x, a.y + dy * k - p.y, a.z + dz * k - p.z); }
