import * as THREE from 'three';
import { inviteLink } from '../core/invite.ts';
import { deviceTier, setGpuName } from '../core/deviceTier.ts';
import { Lobbies } from '../boost/lobbies.ts';
import { BOOTS, COLORS, GUNS, HATS, MODES, PATTERNS, PRIMARIES, REWARD, TEAMS, cleanLook, goals, need, price, type Deed, type GunId, type Look, type V3 } from './data.ts';
import { EggView, GooseView, part, tint } from './eggs.ts';
import { Fx } from './fx.ts';
import { url } from './kit.ts';
import { MAPS, MAP_IDS, type MapId } from './maps.ts';
import { Match, fly, ground, step, type Actor, type Ev, type Input } from './match.ts';
import type { Packed } from './nav.ts';
import { GuestSide, HostSide, absorb } from './online.ts';
import { Sound } from './sound.ts';
import { Stage } from './stage.ts';
import { Ui, how, type Prefs } from './ui.ts';
const KEY = 'sunny.v1', NAMES = ['Yolko', 'Sunny', 'Shelldon', 'Eggy', 'Dottie', 'Scooter'];
const V = (p: V3) => new THREE.Vector3(p.x, p.y, p.z), pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];
function gpu() { try { const g = document.createElement('canvas').getContext('webgl')!, e = g.getExtension('WEBGL_debug_renderer_info'); setGpuName(String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER))); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* no name */ } }
/** One player's game: what they press, what they see, and the match between. */
export class Game {
  readonly p: Prefs; readonly stage: Stage; readonly ui: Ui; readonly sound = new Sound(); readonly lobbies = new Lobbies('sunny'); fx!: Fx; match: Match | null = null; me!: Actor; host: HostSide | null = null; guest: GuestSide | null = null; private coming: GuestSide | null = null;
  readonly keys = new Set<string>(); fire = false; aim = false; private pulled = false; private readonly down = new Set<string>(); private paused = false; private views: EggView[] = []; private goose: GooseView | null = null; private menuEgg!: EggView; private menuA!: Actor; private kit: Record<string, number[]> = {}; private navs: Partial<Record<MapId, Packed>> = {};
  private readonly vm = new THREE.Group(); private vmGun: THREE.Mesh | null = null; private vmId = ''; private vmHands: THREE.Mesh[] = []; private readonly items: THREE.Mesh[] = []; private readonly air = new Map<number, THREE.Mesh>(); private zoom = 1; private bob = 0; private kick = 0; private lift = 0; private camY = 0; private shake = 0; private deadBy = -1; private t = 0; private last = 0; private sway = { x: 0, y: 0 }; private third = 0; private steps = 0; private slow = 0; private scale = 1; private multi = { n: 0, t: 0 }; private bonkT = 0; private pad: Gamepad | null = null; private padWas: boolean[] = []; private ended = false; private frames = 0;
  constructor(canvas: HTMLCanvasElement) {
    gpu();
    let s: Partial<Prefs> = {}; try { s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>; } catch { /* a new player */ }
    const q = deviceTier().quality, d = q === 'low' ? 0 : q === 'medium' ? 1 : 2, num = (v: unknown, b: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : b), force = new URLSearchParams(location.search).get('tier');
    this.p = { name: (typeof s.name === 'string' && s.name.slice(0, 14)) || pick(NAMES), look: cleanLook(s.look), gun: PRIMARIES.includes(s.gun!) ? s.gun! : 'spudder', map: MAP_IDS.includes(s.map!) ? s.map! : 'keep', mode: s.mode! in MODES ? s.mode! : 'teams', level: (['soft', 'medium', 'hard'] as const).includes(s.level!) ? s.level! : 'soft', lv: num(s.lv, 1, 1, 999), xp: num(s.xp, 0, 0, 1e6), sens: num(s.sens, 1, 0.2, 3), fov: num(s.fov, 80, 65, 100), vol: num(s.vol, 0.8, 0, 1), music: num(s.music, 0.5, 0, 1), tier: num(s.tier, d, 0, 2), invert: !!s.invert, hold: true, wins: num(s.wins, 0, 0, 1e9), coins: num(s.coins, 0, 0, 1e9), own: Array.isArray(s.own) ? s.own.filter((q) => typeof q === 'string') : [], day: num(s.day, 0, 0, 1e9), done: Array.isArray(s.done) && s.done.length === 3 ? s.done.map((q) => num(q, 0, 0, 99)) : [0, 0, 0], cracked: num(s.cracked, 0, 0, 1e9) };
    // (what was unlocked by level before there was a shop stays unlocked)
    if (!s.own) for (const q of [...HATS, ...COLORS, ...PATTERNS, ...BOOTS]) if (q[2] > 1 && q[2] <= this.p.lv) this.p.own.push(q[1]);
    this.today();
    if (force) this.p.tier = num(+force, d, 0, 2);
    this.stage = new Stage(canvas, this.p.tier); this.sound.set(this.p.vol, this.p.music);
    this.ui = new Ui(this.p, {
      play: () => this.play(), host: () => this.open(), join: (c) => this.join(c), click: () => { this.sound.start(); this.sound.click(); }, buy: (v) => this.buy(v), resume: () => { this.pause(false); this.lock(); }, quit: () => this.home(), again: () => this.next(), open: (v) => { if (this.host) { this.host.open = v; this.list(); } }, full: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}),
      set: (o) => { Object.assign(this.p, o); this.save(); this.sound.set(this.p.vol, this.p.music); if (o.look) this.menuEgg.dress(this.p.look, -1); if (o.gun && this.match) { this.me.next = o.gun; this.guest?.send({ t: 'gun', gun: o.gun }); } if (o.map && !this.match) void this.place(); },
    });
    this.lobbies.onChange = () => { this.ui.lobbies = this.lobbies.list; if (!this.match && this.ui.tab === 'friends' && document.activeElement?.id !== 'code') this.ui.draw(); };
  }
  /** a new day, new goals */
  private today() { const d = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000); if (this.p.day !== d) { this.p.day = d; this.p.done = [0, 0, 0]; } }
  private deed(w: Deed) { this.today(); goals(this.p.day).forEach((g, i) => { if (g.what !== w || this.p.done[i] >= g.n) return; if (++this.p.done[i] >= g.n) { this.p.coins += REWARD; this.earned += REWARD; this.sound.home(); this.ui.pop(`${g.text}: done! +${REWARD} crumbs`); } }); this.save(); }
  private earned = 0; private crowned = -1; private held = -1;
  private buy(v: string): boolean { const q = [...HATS, ...COLORS, ...PATTERNS, ...BOOTS].find((k) => k[1] === v), c = q ? price(q[2]) : 0; if (!q || this.p.own.includes(v) || !c) return true; if (this.p.coins < c) { this.ui.note = `${q[0]} costs ${c} crumbs. You have ${this.p.coins}.`; return false; } this.p.coins -= c; this.p.own.push(v); this.ui.note = ''; this.sound.start(); this.sound.cracked(); this.save(); return true; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.p)); } catch { /* private window */ } }
  async load(on: (f: number) => void) {
    const j = async <T>(f: string) => (await (await fetch(url(f))).json()) as T;
    [this.kit, this.navs] = await Promise.all([j<Record<string, number[]>>('kit.json'), j<Partial<Record<MapId, Packed>>>('nav.json'), this.stage.load((f) => on(f * 0.7))]).then(([a, b]) => [a, b]);
    on(0.8); this.fx = new Fx(this.stage);
    for (const g of [...PRIMARIES, 'snapper' as GunId]) { const o = new THREE.Mesh(part(this.stage, g), this.stage.mat); o.rotation.y = -Math.PI / 2; const w = new THREE.Group(); w.add(o); this.ui.shots[g] = this.stage.shoot(w, 300, 150, new THREE.Vector3(-1.2, 1.1, 5), g === 'skewer' ? 1.25 : g === 'snapper' ? 0.6 : 0.98); }
    this.stage.resize();
    this.vm.scale.setScalar(0.36); this.stage.cam.add(this.vm); this.vmHands = [0, 1].map(() => { const h = new THREE.Mesh(part(this.stage, 'hand'), this.stage.mat); this.vm.add(h); return h; });
    this.menuA = new Match(ground(this.p.map, this.kit, this.navs), 'ffa', 'soft').add('', false); this.menuEgg = new EggView(this.stage, this.p.look, -1); this.stage.scene.add(this.menuEgg.g);
    await this.place(); on(0.95); this.input();
    this.fx.floor = (p) => (this.match ? this.match.g.solid.floor(p.x, p.y, p.z, 0.4, 4) : -99);
    await document.fonts.load('20px "Lilita One"').catch(() => {}); this.home(); on(1);
    this.last = performance.now(); this.stage.r.setAnimationLoop((n) => this.frame(n));
  }
  private async place() {
    const m = this.p.map; await this.stage.build(MAPS[m]); this.stage.hatching(false); if (this.match || m !== this.p.map) return;
    // somewhere with room in front for the camera and something to look at behind
    const g = ground(m, this.kit, this.navs), o = g.solid; let best = -1;
    for (const s of g.nav.spots) {
      if (!s.main || s.y > 0.1 || s.edge > 0.5) continue;
      for (let k = 0; k < 8; k++) {
        const w = (k * Math.PI) / 4 + 0.3, x = -Math.sin(w), z = -Math.cos(w), see = (a: number, far: number) => { const X = -Math.sin(w + a), Z = -Math.cos(w + a); return o.ray(s.x, 0.9, s.z, X, 0, Z, far)?.d ?? far; };
        if (see(0, 5) < 4.6 || see(0.35, 4) < 4 || see(-0.35, 4) < 4 || o.ray(s.x + x * 3.7, 1, s.z + z * 3.7, 0, 1, 0, 6)) continue;
        const back = [2.5, 2.8, Math.PI, 3.5, 3.8].reduce((n, a) => n + see(a, 16), 0) - Math.hypot(s.x, s.z) * 0.2 + (z > 0.3 ? 6 : 0); if (back > best) { best = back; Object.assign(this.menuA, { x: s.x, y: s.y, z: s.z, yaw: w }); this.menuYaw = w; }
      }
    }
    Object.assign(this.menuA, { state: 'egg', hp: 100, ground: true }); this.vm.visible = false;
  }
  private menuYaw = 0;

  // ---- matches ------------------------------------------------------------------------------------------------------------
  private clear() { for (const v of this.views) this.stage.scene.remove(v.g); this.views = []; if (this.goose) this.stage.scene.remove(this.goose.g); this.goose = null; for (const i of this.items) this.stage.scene.remove(i); this.items.length = 0; for (const f of this.air.values()) this.stage.scene.remove(f); this.air.clear(); this.fx.clear(); for (const k of ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'goose', ...Array.from({ length: 12 }, (_, i) => `a${i}`)]) this.ui.mark(k, false); }
  private async set(m: Match, me: Actor) {
    this.match = m; this.me = me; this.ended = false; this.deadBy = -1; this.clear(); this.menuEgg.g.visible = false;
    m.emit = (e) => { this.on(e); this.host?.on(e); };
    this.views = m.actors.map((a) => { const v = new EggView(this.stage, a.look, m.teams ? a.team : -1); this.stage.scene.add(v.g); return v; });
    if (m.mode === 'goose') { this.goose = new GooseView(this.stage); this.stage.scene.add(this.goose.g); }
    for (const i of m.items) { const o = new THREE.Mesh(part(this.stage, i.what === 'tin' ? 'lunchtin' : 'plaster'), this.stage.mat); o.castShadow = true; o.position.set(i.p.x, i.p.y + 0.25, i.p.z); this.stage.scene.add(o); this.items.push(o); }
    this.ui.menu.hidden = this.ui.end.hidden = this.ui.pause.hidden = true; this.ui.hud.hidden = false; this.ui.hud.className = m.teams ? '' : 'ffa'; this.paused = false; this.sound.tune(false);
    this.hands(); this.earned = 0; this.stage.hatching(!!MODES[m.mode].chicks); await this.stage.build(m.g.map);
  }
  private rand(): Look { return { hat: Math.random() < 0.8 ? pick(HATS)[1] : '', color: pick(COLORS)[1], pattern: pick(PATTERNS)[1], boots: pick(BOOTS)[1] }; }
  play() {
    this.sound.start(); const p = this.p, m = new Match(ground(p.map, this.kit, this.navs), p.mode, p.level); m.n = (this.match?.n ?? 0) + 1;
    const me = m.add(p.name || 'Egg', false, 0, p.look, p.gun); m.fill(MODES[p.mode].size, () => this.rand());
    void this.set(m, me); m.start(); this.ui.call(MODES[p.mode].name, MODES[p.mode].line, 3.4); this.host?.again(); this.list(); this.lock();
  }
  next() { if (this.guest) return; const i = MAP_IDS.indexOf(this.p.map); this.p.map = MAP_IDS[(i + 1) % MAP_IDS.length]; this.save(); this.play(); }
  open() { this.sound.start(); this.host?.close(); const table = this.table(), h = (this.host = new HostSide(table)); h.net.onOpen = () => { this.ui.call(`Room ${h.net.code}`, 'Friends can join with this code at any time. Esc for the link', 6); this.list(); }; h.net.onError = (e) => this.ui.call('No room yet', e === 'taken' ? 'That code was taken. Try again.' : 'The room server cannot be reached right now.', 4); h.onPeople = () => this.list(); this.play(); }
  private table() { const g = this; return { get match() { return g.match!; }, get me() { return g.me; }, say: (t: string) => g.ui.call(t, '', 1.8) }; }
  private list() { const h = this.host, m = this.match; this.lobbies.publish(h?.open && m ? { code: h.net.code, name: this.p.name, mode: MODES[m.mode].name, map: m.g.map.name, players: h.people(), max: m.actors.length, inMatch: true } : null); }
  join(code: string) {
    this.sound.start(); this.coming?.close(); this.ui.note = `Looking for room ${code}`; this.ui.draw();
    const g = (this.coming = new GuestSide(this.table(), code, this.p.name || 'Guest', this.p.look, this.p.gun));
    g.net.onClose = (why) => { if (this.coming === g) this.coming = null; if (this.guest === g || !this.match) { this.guest = null; this.home(why || 'The room closed.'); } };
    g.onWelcome = (w) => {
      this.coming = null; this.guest = g; const m = new Match(ground(w.map, this.kit, this.navs), w.mode, 'medium'); m.copy = true; m.n = w.phase.t === 'phase' ? w.phase.n : 0;
      for (const s of w.people) { const a = m.add(s.name, false, s.team, s.look, s.gun); a.bot = s.bot; if (s.state !== 'out') m.put(a, s, 0); a.state = s.state; a.hp = s.hp; [a.kills, a.deaths, a.score, a.streak] = s.k; }
      m.items.forEach((i, n) => (i.back = w.items[n])); m.nests = w.nests; m.team = w.team;
      void this.set(m, m.actors[w.you]); this.me.next = this.p.gun; absorb(m, w.phase, this.me); this.ui.call(MODES[m.mode].name, MODES[m.mode].line, 3.4); this.lock();
    };
    g.onEvent = (e) => { const m = this.match; if (!m || this.guest !== g) return; if (e.t === 'shot' && e.id === this.me.id) { this.landed(e); return; } if (e.t === 'pad' && e.id === this.me.id) return; if (e.t === 'bonk' && e.id === this.me.id) return; absorb(m, e, this.me); this.on(e); };
  }
  home(note = '') { this.host?.close(); this.host = null; const g = this.guest; this.guest = null; g?.close(); this.list(); this.match = null; this.clear(); document.exitPointerLock?.(); this.ui.hud.hidden = this.ui.pause.hidden = this.ui.end.hidden = this.ui.out.hidden = true; this.ui.board(null, null); this.ui.menu.hidden = false; this.ui.note = note; this.ui.draw(); this.menuEgg.g.visible = true; this.sound.tune(true); void this.place(); this.fire = this.aim = false; }

  // ---- what happens ---------------------------------------------------------------------------------------------------------
  private colour(a: Actor) { const m = this.match!; return a === this.me ? '#ffd35c' : m.teams ? (a.team ? '#9dbcff' : '#ffb87a') : '#ffffff'; }
  private landed(e: Extract<Ev, { t: 'shot' }>) { void e; }
  /** where a shot seems to leave from */
  private mouth(a: Actor, g: GunId): V3 {
    const m = GUNS[g].muzzle, v = new THREE.Vector3(...m);
    if (a === this.me && this.third < 0.5) { this.vm.updateWorldMatrix(true, false); return this.vm.localToWorld(v.clone().add(new THREE.Vector3(0, 0, 0))); }
    v.multiplyScalar(0.82).applyEuler(new THREE.Euler(a.pitch, 0, 0)).add(new THREE.Vector3(0.3, 0.5, -0.22)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a.yaw); return { x: a.x + v.x, y: a.y + v.y, z: a.z + v.z };
  }
  private on(e: Ev) {
    const m = this.match!, a = 'id' in e ? m.actors[e.id] : undefined, mine = a === this.me, S = this.sound;
    if (e.t === 'shot' && a) {
      const o = this.mouth(a, e.g); S.shot(e.g, mine ? null : o); this.views[a.id]?.shot(); const n = e.ends[0]; if (n) this.fx.puff(o, e.g, V(n).sub(V(o)).normalize());
      e.ends.forEach((p, i) => { this.fx.streak(o, p, e.g); if (e.on[i] === -1) this.fx.hitWall(p, e.g); });
    } else if (e.t === 'hurt' && a) {
      const v = this.views[a.id]; if (v) v.flash = 0.7; this.fx.chips(e.p, a.look.color, e.crown ? 9 : 5);
      if (e.by === this.me.id && !mine) { this.crowned = e.crown ? a.id : -1; S.tick(null, e.crown); this.ui.hit(e.crown, e.hp <= 0); }
      if (mine) { S.ouch(); this.shake = Math.min(1, this.shake + e.dmg / 90); const b = m.actors[e.by]; if (b) this.ui.dir(this.me.yaw - Math.atan2(-(b.x - a.x), -(b.z - a.z))); else this.ui.dir(0); }
    } else if (e.t === 'crack' && a) {
      this.fx.shatter(e.p, a.look.color); if (!e.chick) this.fx.splat(e.p, part(this.stage, 'yolk'), this.stage.mat); S.crack(mine ? null : e.p, e.chick); const by = m.actors[e.by] ?? null;
      this.ui.feed(by ? by.name : '', by ? how(e.how) : `lost to ${how(e.how)}`, a.name, by ? this.colour(by) : '', this.colour(a), mine || by === this.me);
      if (!by) { const l = this.ui.$('feed').lastElementChild!; l.append(l.firstElementChild!); }
      if (by === this.me && !mine) { S.cracked(); this.multi.n = this.t - this.multi.t < 4 ? this.multi.n + 1 : 1; this.multi.t = this.t; const c = 10 + (this.crowned === a.id ? 5 : 0) + (this.me.streak >= 3 ? 5 : 0); this.p.coins += c; this.earned += c; this.ui.pop(`Cracked ${a.name} +${c}`); this.deed('crack'); if (this.crowned === a.id) this.deed('crown'); this.deed(e.how as Deed); if (this.multi.n > 1) this.ui.call(['', '', 'Double yolk!', 'Three-egg omelette!', 'Full breakfast!'][Math.min(4, this.multi.n)], '', 1.6); this.p.cracked++; }
      if (mine) { this.deadBy = e.by; this.aim = false; this.shake = 1; this.ui.picks(by && by !== a ? by.name : '', how(e.how)); if (e.chick) S.cheep(null, 0.4); this.held = -1; }
    } else if (e.t === 'caught' && a) { this.fx.feathers(e.p); S.cheep(mine ? null : e.p); if (mine && e.how === 'time') this.ui.picks('', 'the clock'); }
    else if (e.t === 'home' && a) { this.fx.burst({ x: a.x, y: a.y + 0.5, z: a.z }, 24, ['#e8c67f', '#fffaf0', a.look.color], 3.4, 0.13, 0.9, { up: 4 }); if (mine) { S.home(); this.ui.call('Good as new!', '', 1.5); } }
    else if (e.t === 'spawn' && mine) { this.deadBy = -1; this.kick = this.lift = 0; this.camY = this.me.y; this.ui.out.hidden = true; }
    else if (e.t === 'throw' && a) { if (e.what === 'chilli') S.spoon(mine ? null : e.p); }
    else if (e.t === 'boom') { this.fx.boom(e.p, e.what); S.boom(e.p, e.what === 'jam'); const d = V(e.p).distanceTo(this.stage.cam.position); this.shake = Math.min(1.2, this.shake + Math.max(0, 1 - d / 13)); }
    else if (e.t === 'pick' && a) { const i = m.items[e.n]; this.fx.burst({ ...i.p, y: i.p.y + 0.4 }, 9, i.what === 'tin' ? ['#3f78b5', '#fff'] : ['#e9a97f', '#fff'], 2, 0.08, 0.6, { up: 2 }); if (mine) { S.pick(i.what === 'tin'); this.ui.pop(i.what === 'tin' ? 'More ammo' : 'Patched up'); } }
    else if (e.t === 'bonk' && a) { this.views[a.id]?.bonk(); S.spoon(mine ? null : a, true); if (mine) this.bonkT = 1; }
    else if (e.t === 'pad' && a) { const p = m.g.map.pads[e.n]; S.pad(mine ? null : a); this.fx.burst({ x: p.x, y: p.y, z: p.z }, 10, ['#fff', '#ffd0da'], 2.4, 0.1, 0.5, { up: 2 }); }
    else if (e.t === 'honk') S.honk(m.goose);
    else if (e.t === 'who' && a) this.views[a.id]?.dress(a.look, m.teams ? a.team : -1);
    else if (e.t === 'phase') { if (e.phase === 'live') { this.ui.call('Go!', '', 1); S.home(); } else if (e.phase === 'over') this.over(); }
  }
  private over() {
    const m = this.match!, me = this.me, won = m.teams ? m.won === me.team : m.won === me.id; if (this.ended) return; this.ended = true; this.sound.over(won); this.ui.out.hidden = true; this.fire = this.aim = false;
    const gain = Math.round(me.score * 0.6 + (won ? 150 : 50)); const bonus = won ? 60 : 20; this.p.coins += bonus; this.earned += bonus; this.deed('play'); if (won) this.deed('win'); this.p.xp += gain; if (won) this.p.wins++; while (this.p.xp >= need(this.p.lv)) { this.p.xp -= need(this.p.lv); this.p.lv++; } this.save();
    this.ui.over(m, me, gain, this.earned, !!this.guest);
    setTimeout(() => { if (this.match === m) { this.ui.end.hidden = false; this.ui.pause.hidden = true; document.exitPointerLock?.(); } }, 1700);
  }

  // ---- hands and keys --------------------------------------------------------------------------------------------------------
  lock() { const c = this.stage.canvas; c.focus(); if (document.pointerLockElement === c) return; try { const r = c.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* not allowed here */ } }
  pause(on: boolean) { if (!this.match || this.match.phase === 'over') return; this.paused = on; this.ui.pause.hidden = !on; this.fire = this.aim = false; this.keys.clear(); if (on) { const c = this.host?.net.code ?? this.guest?.code; this.ui.paused(c ? { code: c, link: inviteLink({ join: c }), host: !!this.host, open: !!this.host?.open } : null, !c); } }
  private input() {
    const c = this.stage.canvas;
    addEventListener('keydown', (e) => { if (!this.match) return; if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); this.down.add(e.code); if (e.code === 'Escape' && document.pointerLockElement !== c) { if (this.paused) { this.pause(false); this.lock(); } else this.pause(true); } });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.fire = this.aim = false; });
    c.addEventListener('mousedown', (e) => { if (!this.match || this.paused) return; if (document.pointerLockElement !== c) { this.lock(); return; } if (e.button === 0) { this.fire = true; this.pulled = false; } if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement !== c || !this.match) return; this.turn(e.movementX * 0.0021, e.movementY * 0.0021); });
    addEventListener('wheel', () => { if (this.match && !this.paused && this.me.state === 'egg') this.down.add('KeyE'); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== c && this.match && !this.paused && this.match.phase !== 'over') this.pause(true); });
    addEventListener('pointerdown', () => this.sound.start(), { once: true });
  }
  private turn(x: number, y: number) { const k = this.p.sens / Math.max(1, this.zoom * 0.92); this.me.yaw -= x * k; this.me.pitch = Math.max(-1.45, Math.min(1.45, this.me.pitch - y * k * (this.p.invert ? -1 : 1))); this.sway.x = Math.max(-0.06, Math.min(0.06, this.sway.x + x * 0.05)); this.sway.y = Math.max(-0.06, Math.min(0.06, this.sway.y + y * 0.05)); }
  private pads(dt: number, i: Input) {
    const g = (this.pad = navigator.getGamepads?.().find((q) => q?.connected && q.mapping === 'standard') ?? null); if (!g) return;
    const z = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), x = z(g.axes[0]), y = z(g.axes[1]), lx = z(g.axes[2]), ly = z(g.axes[3]); if (x || y) { i.mx = x; i.mz = y; } if (lx || ly) this.turn(lx * Math.abs(lx) * dt * 3.6, ly * Math.abs(ly) * dt * 2.4);
    const b = g.buttons.map((q) => q.pressed), hit = (n: number) => b[n] && !this.padWas[n]; if (b[0]) i.jump = true; if (hit(2)) this.down.add('KeyR'); if (hit(3)) this.down.add('KeyE'); if (hit(5)) this.keys.add('KeyQ'); if (!b[5] && this.padWas[5]) this.keys.delete('KeyQ'); if (hit(11)) this.down.add('KeyF'); if (hit(9)) this.pause(!this.paused); if (b[7] !== !!this.padWas[7]) { this.fire = b[7]; if (b[7]) this.pulled = false; } if (b[6] !== !!this.padWas[6]) this.aim = b[6]; this.padWas = b;
  }
  private took(k: string) { return this.down.delete(k); }
  private hands() { const c = this.match?.teams ? TEAMS[this.me.team].color : '#fff6e6'; for (const h of this.vmHands) h.material = tint(this.stage.lite, c); }
  private mine(dt: number) {
    const m = this.match!, a = this.me, K = (k: string) => this.keys.has(k), i: Input = { mx: +(K('KeyD') || K('ArrowRight')) - +(K('KeyA') || K('ArrowLeft')), mz: +(K('KeyS') || K('ArrowDown')) - +(K('KeyW') || K('ArrowUp')), jump: K('Space'), aim: false };
    if (this.paused) { i.mx = i.mz = 0; i.jump = false; } this.pads(dt, i);
    for (let n = 0; n < PRIMARIES.length; n++) if (this.took(`Digit${n + 1}`)) { if (a.state !== 'egg') { this.p.gun = a.next = PRIMARIES[n]; this.save(); this.guest?.send({ t: 'gun', gun: a.next }); this.ui.picks(); } else if (n < 2 && m.swap(a, n as 0 | 1)) this.sound.reload('snapper'); }
    if (this.took('KeyE') && a.state === 'egg' && m.swap(a, a.slot ? 0 : 1)) this.sound.reload('snapper');
    if (a.state === 'out' || m.phase === 'over') { this.held = -1; this.down.clear(); return; }
    a.aim = i.aim = (this.aim || K('ShiftLeft') || K('ShiftRight')) && !this.paused && a.state === 'egg' && a.reload <= 0;
    const was = a.ground;
    if (m.phase === 'live') step(m.g, a, i, dt, (w, n) => { if (w === 'jump') this.sound.jump(null); else if (w === 'land') { this.sound.land(null, n); this.lift = -Math.min(0.2, n * 0.012); } else if (w === 'pad') { this.on({ t: 'pad', id: a.id, n }); this.host?.on({ t: 'pad', id: a.id, n }); } });
    if (a.ground && was) { this.steps += Math.hypot(a.vx, a.vz) * dt; if (this.steps > 2.1) { this.steps = 0; this.sound.step(null); } }
    m.handle(a, dt);
    const g = m.gun(a), G = this.guest;
    if (this.took('KeyR') && m.load(a)) this.sound.reload(g.id);
    if ((this.fire && (g.auto || !this.pulled)) || a.queue > 0) {
      if (a.ammo[a.slot][0] <= 0 && !this.pulled && a.reload <= 0) this.sound.empty();
      const before = a.reload, s = m.pull(a); if (!before && a.reload) this.sound.reload(g.id);
      if (s) {
        this.pulled = true; this.kick = Math.min(1.6, this.kick + 1); a.pitch = Math.min(1.45, a.pitch + g.kick * (a.aim ? 0.65 : 1)); a.yaw += (Math.random() - 0.5) * g.kick * 0.7;
        if (G) { G.send({ t: 'fire', g: g.id, o: s.o, d: s.d, at: G.seen }); const ends = g.lob ? [] : s.d.map((d) => { const h = m.g.solid.ray(s.o.x, s.o.y, s.o.z, d.x, d.y, d.z, 160), l = h?.d ?? 160; return { x: s.o.x + d.x * l, y: s.o.y + d.y * l, z: s.o.z + d.z * l }; }); this.on({ t: 'shot', id: a.id, g: g.id, o: s.o, ends, on: ends.map(() => -1) }); }
        else m.fired(a, s.o, s.d);
      } else if (!g.auto && a.cool > 0.12) this.pulled = true;
    }
    // the longer it is held the farther it goes
    const hold = (K('KeyQ') || K('KeyG')) && !this.paused;
    if (hold && this.held < 0 && a.chillies > 0 && a.state === 'egg') this.held = 0; else if (hold && this.held >= 0) this.held = Math.min(1, this.held + dt / 0.8);
    else if (this.held >= 0) { const hard = this.held; this.held = -1; if (a.state === 'egg' && a.chillies > 0) { if (G) { a.chillies--; G.send({ t: 'chilli', yaw: a.yaw, pitch: a.pitch, hard }); } else m.chilli(a, undefined, hard); } }
    if (this.took('KeyF') || this.took('KeyV')) { if (G) { if (a.state === 'egg' && a.bonk <= 0) { a.bonk = 0.65; G.send({ t: 'spoon', yaw: a.yaw }); this.on({ t: 'bonk', id: a.id }); } } else m.spoon(a); }
    this.down.clear();
  }

  // ---- every frame --------------------------------------------------------------------------------------------------------------
  private frame(now: number) {
    const raw = Math.max(0.001, (now - this.last) / 1000), dt = Math.min(0.1, raw); this.last = now; this.t += dt; this.frames++;
    if (raw > 0.022 && raw < 0.2) this.slow += raw; else this.slow = Math.max(0, this.slow - raw * 0.6);
    if (this.slow > 3 && this.scale > 0.62 && !document.hidden) { this.scale *= 0.85; this.slow = 0; this.stage.soften(this.scale); }
    this.advance(dt); this.draw(dt); this.stage.render();
  }
  /** the match goes on by dt */
  advance(dt: number) {
    const m = this.match; if (!m) return; const still = this.paused && !this.host && !this.guest; if (still) return;
    for (let left = dt; left > 1e-5; left -= 1 / 30) { const d = Math.min(left, 1 / 30); this.mine(d); if (this.guest) { this.guest.tick(d); for (const f of m.flying) fly(m.g.solid, f, d); m.flying = m.flying.filter((f) => f.t < 5); this.stuck(m); if (this.me.state !== 'out') this.me.t = Math.max(0, this.me.t - (this.me.state === 'chick' ? d : 0)); else this.me.t -= d; } else { m.tick(d, this.me); this.host?.tick(d); } if (this.match !== m) return; }
    if (m.phase === 'over' && m.clock <= 0 && !this.guest) this.next();
  }
  private stuck(m: Match) { const a = this.me; if (a.ground) for (const j of m.jam) if (Math.hypot(a.x - j.p.x, a.z - j.p.z) < 2.6 && Math.abs(a.y - j.p.y) < 1) a.stick = 0.25; }
  private draw(dt: number) {
    const m = this.match, cam = this.stage.cam;
    if (!m) {
      const a = this.menuA, face = this.menuYaw; a.yaw = face + Math.sin(this.t * 0.6) * 0.12; a.pitch = 0;
      this.menuEgg.update(a, this.p.gun, dt, this.t); const fx = -Math.sin(face), fz = -Math.cos(face), wide = innerWidth > 900 ? 0.62 : 0; cam.fov = 42; cam.position.set(a.x + fx * 3.7, a.y + 1.05 + Math.sin(this.t * 0.5) * 0.03, a.z + fz * 3.7); cam.lookAt(a.x - fz * wide, a.y + 0.68, a.z + fx * wide); cam.updateProjectionMatrix(); this.vm.visible = false; this.fx.update(dt); return;
    }
    const a = this.me, out = a.state === 'out', far = a.state === 'chick' || out || m.phase === 'over';
    this.third += ((far ? 1 : 0) - this.third) * (1 - Math.exp(-dt * (far ? 14 : 18))); if (!far && this.third < 0.03) this.third = 0;
    m.actors.forEach((q, i) => { const v = this.views[i]; v.update(q, q.slot ? 'snapper' : q.gun, dt, this.t); if (q === a && this.third < 0.22) v.g.visible = false; });
    this.goose?.update(m.goose, m.holder, dt, this.t);
    // the camera
    this.kick *= Math.exp(-dt * 13); this.lift *= Math.exp(-dt * 9); this.shake *= Math.exp(-dt * 5); const v = Math.hypot(a.vx, a.vz); this.bob += dt * (a.ground ? v * 1.35 : 0);
    this.camY = Math.abs(a.y - this.camY) > 2.2 ? a.y : this.camY + (a.y - this.camY) * (1 - Math.exp(-dt * (a.ground ? 17 : 60)));
    const g = m.gun(a), scope = a.aim && g.id === 'skewer' && this.third === 0, z = a.aim ? g.zoom : 1; this.zoom += (z - this.zoom) * (1 - Math.exp(-dt * 16)); cam.fov = (2 * Math.atan(Math.tan((this.p.fov * Math.PI) / 360) / this.zoom) * 180) / Math.PI;
    const sh = this.shake * this.shake * 0.05, by = m.actors[this.deadBy];
    if (m.phase === 'over' && this.ended) { const w = m.teams ? (m.best().find((q) => q.team === m.won && q.state !== 'out') ?? a) : (m.actors[m.won] ?? a), an = this.t * 0.25; if (w.state !== 'out') { cam.position.set(w.x + Math.sin(an) * 4.2, w.y + 1.9, w.z + Math.cos(an) * 4.2); this.clearOf(V(w).setY(w.y + 0.9), cam.position); cam.lookAt(w.x + Math.cos(an) * 1.5, w.y + 0.7, w.z - Math.sin(an) * 1.5); } cam.fov = 60; }
    else if (out) { const e = new THREE.Vector3(a.x, Math.max(a.y, -3) + 2.4, a.z); cam.position.lerp(e, 1 - Math.exp(-dt * 3)); if (by && by !== a && by.state !== 'out') { const q = new THREE.Matrix4().lookAt(cam.position, V(by).setY(by.y + 0.6), new THREE.Vector3(0, 1, 0)); cam.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(q), 1 - Math.exp(-dt * 4)); } }
    else {
      const eye = new THREE.Vector3(a.x, this.camY + (a.state === 'chick' ? 0.5 : 0.86) + this.lift + (this.third ? 0 : Math.abs(Math.sin(this.bob)) * 0.03 * Math.min(1, v / 5) * (a.aim ? 0.2 : 1)), a.z);
      cam.rotation.set(a.pitch + (Math.random() - 0.5) * sh, a.yaw + (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, 'YXZ');
      if (this.third > 0) { const back = new THREE.Vector3(0, 0.55, 3.1).multiplyScalar(this.third).applyEuler(new THREE.Euler(Math.max(-0.7, Math.min(0.5, a.pitch)), a.yaw, 0, 'YXZ')).add(eye); this.clearOf(eye, back); cam.position.copy(back); } else cam.position.copy(eye);
    }
    cam.updateProjectionMatrix(); this.sound.listen(cam.position, a.yaw);
    this.hold(dt, g.id, this.third < 0.2 && !scope && !out && m.phase !== 'over', v);
    // what lies about, and what is in the air
    m.items.forEach((i, n) => { const o = this.items[n]; if (!o) return; o.visible = i.back <= 0; o.rotation.y = this.t * 1.3 + n; o.position.y = i.p.y + 0.3 + Math.sin(this.t * 2.2 + n) * 0.07; });
    const live = new Set(m.flying.map((f) => f.n));
    for (const [n, o] of this.air) if (!live.has(n)) { this.stage.scene.remove(o); this.air.delete(n); }
    for (const f of m.flying) { let o = this.air.get(f.n); if (!o) { o = new THREE.Mesh(part(this.stage, f.what === 'jam' ? 'jampot' : 'chilli'), this.stage.mat); o.castShadow = true; o.scale.setScalar(1.25); this.air.set(f.n, o); this.stage.scene.add(o); } o.position.set(f.x, f.y, f.z); o.rotation.set(f.t * 9, f.t * 5, 0); if (this.frames % 2 === 0) this.fx.bit(f, { x: 0, y: 0.4, z: 0 }, f.what === 'jam' ? '#d23b56' : '#ff9a3a', 0.09, 0.35, 0, 1); }
    this.fx.update(dt); this.write(m, a, scope, v);
  }
  private clearOf(from: THREE.Vector3, to: THREE.Vector3) { const d = to.clone().sub(from), l = d.length(); if (l < 0.05) return; d.divideScalar(l); const h = this.match!.g.solid.ray(from.x, from.y, from.z, d.x, d.y, d.z, l + 0.3); if (h) to.copy(from).addScaledVector(d, Math.max(0.1, h.d - 0.3)); }
  /** one's own gun and gloves */
  private hold(dt: number, id: GunId, on: boolean, v: number) {
    this.vm.visible = on; if (!on) return; const a = this.me;
    if (this.vmId !== id) { this.vmId = id; if (this.vmGun) this.vm.remove(this.vmGun); this.vmGun = new THREE.Mesh(part(this.stage, id), this.stage.mat); this.vm.add(this.vmGun); this.vmSpoon ??= new THREE.Mesh(part(this.stage, 'spoon'), this.stage.mat); this.vm.add(this.vmSpoon); }
    this.sway.x *= Math.exp(-dt * 9); this.sway.y *= Math.exp(-dt * 9); this.bonkT = Math.max(0, this.bonkT - dt * 2.6);
    const w = Math.min(1, v / 6) * (a.ground ? 1 : 0.2) * (a.aim ? 0.25 : 1), k = 1 - Math.exp(-dt * 18), re = a.reload > 0 ? Math.sin(Math.min(1, 1 - a.reload / GUNS[id].reload) * Math.PI) : 0, sw = Math.max(0, 0.28 - (0.28 - Math.min(0.28, a.cool))) * (a.ammo[a.slot][0] === GUNS[id].mag ? 1 : 0);
    const to = a.aim ? [0.11, -0.185, -0.36] : [0.2, -0.2, -0.4], p = this.vm.position; p.x += (to[0] + Math.cos(this.bob) * 0.008 * w - this.sway.x * 0.25 - p.x) * k; p.y += (to[1] - Math.abs(Math.sin(this.bob)) * 0.011 * w - re * 0.1 - sw * 0.3 + this.sway.y * 0.2 + Math.max(-0.02, Math.min(0.02, -a.vy * 0.002)) - p.y) * k; p.z += (to[2] + this.kick * 0.04 - p.z) * Math.min(1, k * 2);
    this.vm.rotation.set(this.kick * 0.09 - re * 0.75 + this.sway.y, -this.sway.x * 1.4 + (a.aim ? 0.02 : 0.06), re * 0.45 + this.sway.x);
    this.vmHands[0].position.set(0.02, -0.17, 0.05); this.vmHands[1].position.set(-0.05, -0.03 - re * 0.25, id === 'snapper' ? 0.0 : -0.6 + re * 0.3); this.vmHands[1].scale.x = -1;
    const s = this.vmSpoon!; s.visible = this.bonkT > 0; if (s.visible) { const f = 1 - this.bonkT; s.position.set(-0.55 + f * 0.5, 0.05 + Math.sin(f * 3.1) * 0.35, -0.55); s.rotation.set(-0.3 - Math.sin(f * 3.1) * 0.9, 0.5 - f * 1.6, 0.4); s.scale.setScalar(1.3); this.vmHands[1].position.copy(s.position); this.vmHands[1].position.z += 0.22; }
  }
  private vmSpoon: THREE.Mesh | null = null;
  private write(m: Match, a: Actor, scope: boolean, v: number) {
    const U = this.ui, g = m.gun(a), egg = a.state === 'egg', W = innerWidth, H = innerHeight, over = m.phase === 'over'; U.hud.hidden = over && this.ended && !U.end.hidden;
    const c = Math.max(0, Math.ceil(m.clock)); U.put('clock', m.phase === 'ready' ? String(Math.max(1, Math.min(3, c))) : `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`); U.put('goal', `First to ${MODES[m.mode].goal}`);
    if (m.teams) { U.put('s0', String(Math.floor(m.team[0]))); U.put('s1', String(Math.floor(m.team[1]))); } else { const b = m.best().find((q) => q !== a)!; U.put('s0', String(a.kills)); U.put('s1', String(b?.kills ?? 0)); }
    const hp = Math.max(0, Math.ceil(a.hp)); U.put('hp', String(hp)); U.$('life').style.display = egg ? '' : 'none'; U.$('life').className = hp < 35 ? 'low' : ''; U.$('hpf').setAttribute('y', String(120 - Math.min(100, hp) * 1.16)); U.$('hck').style.opacity = hp < 60 ? '1' : '0';
    U.$('ammo').style.display = egg ? '' : 'none'; const q = a.ammo[a.slot]; U.put('gname', a.reload > 0 ? 'Reloading' : g.name); U.put('mag', String(q[0])); U.put('spare', a.slot ? '' : String(q[1])); U.$('ammo').className = q[0] <= g.mag * 0.25 ? 'low' : ''; const ch = `${a.chillies}`; if (U.$('chil').dataset.n !== ch) { U.$('chil').dataset.n = ch; U.$('chil').innerHTML = Array.from({ length: Math.max(2, a.chillies) }, (_, i) => `<i class="${i < a.chillies ? '' : 'no'}"></i>`).join(''); }
    U.$('scope').className = scope ? 'on' : ''; const X = U.$('cross'); X.style.display = egg && !scope && this.third < 0.5 && !over ? '' : 'none'; const spread = (a.aim ? g.ads : g.hip) + a.bloom + (a.aim ? 0.004 : 0.014) * Math.min(1, v / 7) + (a.ground ? 0 : 0.02); U.$('hold').hidden = this.held < 0; if (this.held >= 0) U.$('hb').style.transform = `scaleX(${this.held.toFixed(2)})`; X.style.setProperty('--g', `${Math.max(4, ((spread * H) / 2 / Math.tan((this.stage.cam.fov * Math.PI) / 360))).toFixed(1)}px`);
    U.$('run').hidden = a.state !== 'chick'; if (a.state === 'chick') U.$('rt').style.transform = `scaleX(${Math.max(0, a.t / 7).toFixed(3)})`;
    const o = a.state === 'out' && !over; if (U.out.hidden === o) { U.out.hidden = !o; } if (o) { const b = document.getElementById('back'); if (b) b.textContent = `Back in ${Math.max(1, Math.ceil(a.t))}. Press 1 to 7 to change guns`; }
    U.board(this.keys.has('Tab') && !over ? m : null, a);
    const n = document.getElementById('nxt'); if (over && n && !this.guest) n.textContent = `(${c})`; U.put('ping', this.guest ? `${Math.round(this.guest.net.ping)} ms` : '');
    // markers: nests for a chick, the goose for everyone, names over heads
    const P = new THREE.Vector3(), cam = this.stage.cam, at = (p: V3, up: number) => { P.set(p.x, p.y + up, p.z).project(cam); return { x: (P.x * 0.5 + 0.5) * W, y: (0.5 - P.y * 0.5) * H, ok: P.z < 1 && Math.abs(P.x) < 1 && Math.abs(P.y) < 1, back: P.z >= 1 }; };
    const pin = (id: string, p: V3, up: number, t: string, cls = '') => { const s = at(p, up); if (!s.ok) { let x = s.x - W / 2, y = s.y - H / 2; if (s.back) { x = -x; y = Math.abs(y); } const k = Math.min((W / 2 - 70) / Math.max(1, Math.abs(x)), (H / 2 - 90) / Math.max(1, Math.abs(y))); s.x = W / 2 + x * k; s.y = H / 2 + y * k; } U.mark(id, true, s.x, s.y, t, cls); };
    const dn = (p: V3) => Math.hypot(p.x - a.x, (p.y - a.y) * 2, p.z - a.z), close = m.g.map.nests.map((p, i) => (m.nests[i] <= 0 ? dn(p) : 1e9)).sort((x, y) => x - y)[2] ?? 1e9;
    m.g.map.nests.forEach((p, i) => { if (a.state === 'chick' && m.nests[i] <= 0 && dn(p) <= close) pin(`n${i}`, p, 1.1, `Nest, ${Math.round(Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z))} away`); else U.mark(`n${i}`, false); });
    if (m.mode === 'goose' && !over) pin('goose', m.goose, 3.2, Math.hypot(m.goose.x - a.x, m.goose.z - a.z) < 6.5 ? 'Stay with her' : `Goose, ${Math.round(Math.hypot(m.goose.x - a.x, m.goose.z - a.z))} away`, `goose h${m.holder}`);
    m.actors.forEach((q, i) => { const id = `a${i}`; if (q === a || q.state === 'out' || over) return U.mark(id, false); const s = at(q, q.state === 'egg' ? 1.75 : 0.9), pal = m.teams && q.team === a.team, d = Math.hypot(q.x - a.x, q.z - a.z), near = Math.hypot(s.x - W / 2, s.y - H / 2) < (a.aim ? 130 : 80) * (1 + 6 / Math.max(3, d)); U.mark(id, s.ok && d < 45 && (pal || near) && this.sight(i, q, cam.position), s.x, s.y, q.name, pal ? 'name' : 'name foe'); });
  }
  private readonly seen: boolean[] = [];
  /** can the player see them? asked now and then, not every frame */
  private sight(i: number, q: Actor, from: V3) { if (this.frames % 6 === i % 6) this.seen[i] = this.match!.g.solid.sees(from, { x: q.x, y: q.y + 0.8, z: q.z }); return !!this.seen[i]; }
}
