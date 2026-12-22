import * as THREE from 'three';
import { inviteLink } from '../core/invite.ts';
import { deviceTier, setGpuName } from '../core/deviceTier.ts';
import { Lobbies } from '../boost/lobbies.ts';
import { BOOTS, LEVELS, SKILL, better, worse, CHILLI, COLORS, GUNS, HATS, MODES, PATTERNS, PRIMARIES, PLAIN, REWARD, SAYINGS, SKINNED, SKINS, TEAMS, cleanLook, cleanRules, goals, price, skinOf, CREWS, type Deed, type GunId, type Look, type Rules, type V3 } from './data.ts';
import { EggView, eggOf, gunPart, part, shellOf, tint } from './eggs.ts';
import { Fx } from './fx.ts';
import { get } from './kit.ts';
import { MAPS, MAP_IDS, type MapId } from './maps.ts';
import { EYE, Match, NEST, fly, ground, step, type Actor, type Ev, type Input } from './match.ts';
import type { Packed } from './nav.ts';
import { GuestSide, HostSide, absorb } from './online.ts';
import { Sound } from './sound.ts';
import { Stage } from './stage.ts';
import { Ui, type Prefs } from './ui.ts';
import { makeCode, type Party } from './net.ts';
const ANY = MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)], KEY = 'sunny.v1', NAMES = ['Yolko', 'Sunny', 'Shelldon', 'Eggy', 'Dottie', 'Scooter'];
const V = (p: V3) => new THREE.Vector3(p.x, p.y, p.z), pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];
function gpu() { try { const g = document.createElement('canvas').getContext('webgl')!, e = g.getExtension('WEBGL_debug_renderer_info'); setGpuName(String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER))); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* no name */ } }
/** One player's game: what they press, what they see, and the match between. */
export class Game {
  readonly p: Prefs; readonly stage: Stage; readonly ui: Ui; readonly sound = new Sound(); readonly lobbies = new Lobbies('sunnyside'); fx!: Fx; match: Match | null = null; me!: Actor; host: HostSide | null = null; guest: GuestSide | null = null; private coming: GuestSide | null = null;
  readonly keys = new Set<string>(); fire = false; aim = false; private pulled = false; private readonly down = new Set<string>(); private paused = false; private views: EggView[] = []; private prize!: THREE.Mesh; private ring!: THREE.Group; private want = false; private quick = false; private next: MapId = ANY; private menuEgg!: EggView; private menuA!: Actor; private kit: Record<string, number[]> = {}; private navs: Partial<Record<MapId, Packed>> = {};
  private readonly vm = new THREE.Group(); private vmGun: THREE.Mesh | null = null; private vmId = ''; private vmHands: THREE.Mesh[] = []; private readonly items: THREE.Mesh[] = []; private readonly air = new Map<number, THREE.Mesh>(); private zoom = 1; private bob = 0; private kick = 0; private lift = 0; private camY = 0; private shake = 0; private deadBy = -1; private t = 0; private last = 0; private sway = { x: 0, y: 0 }; private steps = 0; private slow = 0; private scale = 1; private multi = { n: 0, t: 0 }; private bonkT = 0; private pad: Gamepad | null = null; private padWas: boolean[] = []; private frames = 0;
  constructor(canvas: HTMLCanvasElement) {
    gpu();
    let s: Partial<Prefs> = {}; try { s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>; } catch { /* a new player */ }
    const q = deviceTier().quality, d = q === 'low' ? 0 : q === 'medium' ? 1 : 2, num = (v: unknown, b: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : b), force = new URLSearchParams(location.search).get('tier');
    this.p = { name: (typeof s.name === 'string' && s.name.slice(0, 14)) || pick(NAMES), look: cleanLook(s.look), gun: PRIMARIES.includes(s.gun!) ? s.gun! : 'spudder', map: MAP_IDS.includes(s.map as MapId) ? s.map! : 'any', mode: s.mode! in MODES ? s.mode! : 'ffa', level: s.level! in LEVELS && typeof s.skill === 'number' ? s.level! : 'auto', skill: num(s.skill, SKILL, 0, 1), online: s.online !== false, crew: s.crew! in CREWS ? s.crew! : 'full', best: num(s.best, 0, 0, 1e6), sens: num(s.sens, 1, 0.2, 3), fov: num(s.fov, 80, 65, 100), vol: num(s.vol, 0.8, 0, 1), music: num(s.music, 0.5, 0, 1), tier: num(s.tier, d, 0, 2), invert: !!s.invert, coins: num(s.coins, 0, 0, 1e9), own: Array.isArray(s.own) ? s.own.filter((q) => typeof q === 'string') : [], day: num(s.day, 0, 0, 1e9), done: Array.isArray(s.done) && s.done.length === 3 ? s.done.map((q) => num(q, 0, 0, 99)) : [0, 0, 0], cracked: num(s.cracked, 0, 0, 1e9), st: s.st && typeof s.st === 'object' ? Object.fromEntries(Object.entries(s.st).filter((q) => typeof q[1] === 'number' && Number.isFinite(q[1]))) : {} };
    this.today();
    if (force) this.p.tier = num(+force, d, 0, 2);
    this.stage = new Stage(canvas, this.p.tier); this.sound.set(this.p.vol, this.p.music);
    this.ui = new Ui(this.p, {
      play: () => this.play(), party: () => this.party(), regroup: () => this.regroup(), join: (c) => this.join(c), click: () => { this.sound.start(); this.sound.click(); }, buy: (v) => this.buy(v), quit: () => this.home(), open: (v) => { if (this.host) { this.host.open = v; this.list(); } }, full: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}),
      resume: () => { this.lock(); if (this.me.state === 'out') this.want = true; else this.pause(false); }, wear: (l) => this.menuEgg.dress(l ?? this.p.look, -1), paints: (g) => this.paints(g),
      side: () => { if (!this.match && this.host) { this.mySide = 1 - this.mySide; this.host.tell(); this.ui.draw(); return; } if (this.guest) this.guest.send({ t: 'side' }); else if (this.match && !this.match.cross(this.me)) this.ui.call('That side is full', '', 1.6); if (this.match && this.me.state === 'egg' && this.paused) { this.lock(); this.pause(false); } },
      watch: () => this.look(1), say: (n) => this.speak(n), rules: (r) => { if (this.match && !this.guest) this.match.rule(cleanRules(r)); },
      set: (o) => { const skins = this.p.look.skins; Object.assign(this.p, o); this.save(); this.sound.set(this.p.vol, this.p.music); if (o.look) { this.menuEgg.dress(this.p.look, -1); if (o.look.skins !== skins) this.icons(); } if (o.gun && this.match) { this.me.next = o.gun; this.guest?.send({ t: 'gun', gun: o.gun }); } if (this.host?.party && !this.match) this.host.tell(); if ((o.look || o.name !== undefined) && this.guest) this.guest.send({ t: 'wear', look: this.p.look, name: this.p.name }); if (o.map) { this.next = o.map === 'any' ? pick(MAP_IDS) : o.map; void this.need(this.next); } },
    });
    this.ui.state = () => { const m = this.match, c = this.host?.net.peer.open ? this.host.net.code : this.guest?.code; return { dead: this.me?.state === 'out', solo: !this.host && !this.guest, room: c ? { code: c, link: inviteLink({ join: c }), host: !!this.host, open: !!this.host?.open } : null, rules: m?.rules ?? PLAIN, mine: !this.guest && !this.quick, party: !!this.host?.party, team: m?.teams ? this.me.team : -1, map: m ? m.g.map.name : '', mode: m ? MODES[m.mode].name : '' }; };
    this.ui.party = () => { const h = this.host, c = h?.party ? h.net.code : this.pals ? this.guest?.code : undefined; return c && !this.match ? { code: c, link: inviteLink({ join: c }), host: !!h, ready: !h || h.net.peer.open, p: h?.party ? h.party() : this.pals! } : null; };
    this.lobbies.onChange = () => { this.ui.lobbies = this.lobbies.list; if (!this.match && !['code', 'name'].includes(document.activeElement?.id ?? '') && this.ui.tab === 'home' && !(document.activeElement instanceof HTMLInputElement)) this.ui.draw(); };
  }
  /** a new day, new goals */
  private today() { const d = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000); if (this.p.day !== d) { this.p.day = d; this.p.done = [0, 0, 0]; } }
  private deed(w: Deed) { this.today(); goals(this.p.day).forEach((g, i) => { if (g.what !== w || this.p.done[i] >= g.n) return; if (++this.p.done[i] >= g.n) { this.p.coins += REWARD; this.sound.home(); this.ui.pop(`${g.text}: done! +${REWARD} crumbs`); } }); this.save(); }
  private crowned = -1; private held = -1;
  private buy(v: string): boolean { const [g, k] = v.split(':'), w = k ? SKINS[k] : null, q: [string, string, number] | undefined = w ? [`${w.name} ${GUNS[g as GunId]?.name}`, v, w.tier] : [...HATS, ...COLORS, ...PATTERNS, ...BOOTS].find((k) => k[1] === v), c = q ? price(q[2]) : 0; if (!q || this.p.own.includes(v) || !c) return true; if (this.p.coins < c) { this.ui.note = `${q[0]} costs ${c} crumbs. You have ${this.p.coins}.`; return false; } this.p.coins -= c; this.p.own.push(v); this.ui.note = ''; this.sound.start(); this.sound.cracked(); this.save(); return true; }
  private count(k: string, n = 1) { this.p.st[k] = (this.p.st[k] ?? 0) + n; }
  private aimed(e: Extract<Ev, { t: 'shot' }>) { if (e.on.length) { this.count('shot'); if (e.on.some((i) => i >= 0)) this.count('hit'); } }
  /** where bots can walk on a map: fetched when the map is wanted */
  private readonly wanted = new Map<MapId, Promise<void>>();
  private need(id: MapId): Promise<void> { let p = this.wanted.get(id); if (!p) { p = get(`nav_${id}.json`).then(async (q) => { this.navs[id] = (await q.json()) as Packed; }); p.catch(() => this.wanted.delete(id)); this.wanted.set(id, p); } return p; }
  /** small pictures: the guns as they are painted now; what the shop sells, once somebody looks */
  private shotOf(g: GunId, skin: string) { const o = new THREE.Mesh(gunPart(this.stage, g, skin), this.stage.mat); o.rotation.y = -Math.PI / 2; const w = new THREE.Group(); w.add(o); return this.stage.shoot(w, 300, 150, new THREE.Vector3(-1.2, 1.1, 5), g === 'skewer' ? 1.25 : g === 'snapper' ? 0.6 : 0.98); }
  private icons() { for (const g of SKINNED) this.ui.shots[g] = this.shotOf(g, skinOf(this.p.look, g)); this.stage.resize(); }
  private readonly tins_ = new Map<GunId, Record<string, string>>();
  private paints(g: GunId) {
    let t = this.tins_.get(g), n = 0; if (!t) { t = {}; for (const k of ['a', ...Object.keys(SKINS)]) { t[k] = this.shotOf(g, k); n++; } this.tins_.set(g, t); }
    if (!Object.keys(this.ui.hats).length) { n++; const at = new THREE.Vector3(1.6, 1.3, 5); for (const [, h] of HATS) if (h) { const o = new THREE.Mesh(part(this.stage, h), this.stage.mat); o.rotation.y = Math.PI; this.ui.hats[h] = this.stage.shoot(o, 160, 130, at, 1.16); } for (const [, q] of PATTERNS) this.ui.hats[q] = this.stage.shoot(eggOf(this.stage, { ...this.p.look, color: '#f3dcc0', pattern: q }), 130, 150, new THREE.Vector3(0.8, 0.5, 5), 1.4); }
    if (n) this.stage.resize(); return t;
  }
  /** other eggs to look at while out; 0: no more of that */
  private watch = -1;
  private look(by: number) {
    const m = this.match; if (!m || this.me.state !== 'out') return; const l = m.actors.filter((a) => a !== this.me && a.state === 'egg'), i = l.findIndex((a) => a.id === this.watch); this.watch = by && l.length ? l[(i + by + l.length) % l.length].id : -1; const on = this.watch >= 0; this.ui.$('watching').hidden = !on; this.ui.hud.toggleAttribute('data-watch', on);
    if (on) { this.ui.hide(); this.ui.html('watching', `Watching ${m.actors[this.watch].name.replace(/[&<>]/g, '')}<small>Click for the next one, Space to play</small>`); } else this.ui.show();
  }
  private saidAt = -9;
  private speak(n: number) { this.ui.$('say').hidden = true; const m = this.match; if (!m || this.t - this.saidAt < 1.3) return; this.saidAt = this.t; if (this.guest) this.guest.send({ t: 'say', n }); else m.say(this.me, n); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.p)); } catch { /* private window */ } }
  async load(on: (f: number) => void) {
    const j = async <T>(f: string) => (await (await get(f)).json()) as T;
    if (this.p.map !== 'any') this.next = this.p.map;
    [this.kit] = await Promise.all([j<Record<string, number[]>>('kit.json'), this.need(this.next), this.stage.load((f) => on(f * 0.7))]);
    on(0.8); this.fx = new Fx(this.stage);
    this.icons();
    this.vm.scale.setScalar(0.47); this.stage.cam.add(this.vm); this.vmHands = [0, 1].map(() => { const h = new THREE.Mesh(part(this.stage, 'hand'), this.stage.mat); this.vm.add(h); return h; });
    this.menuA = new Match(ground(this.next, this.kit, this.navs), 'ffa', 'soft').add('', false); this.menuEgg = new EggView(this.stage, this.p.look, -1); this.dish = new THREE.Mesh(part(this.stage, 'yolk'), this.stage.mat); this.dish.scale.set(1.75, 0.8, 1.75); this.dish.position.set(0.1, -0.04, 0); this.dish.receiveShadow = true; this.stage.scene.add(this.menuEgg.g, this.dish);
    this.prize = new THREE.Mesh(part(this.stage, 'pan'), this.stage.mat); this.prize.castShadow = true; this.prize.scale.setScalar(1.5); this.prize.visible = false; this.ring = new THREE.Group(); this.ring.visible = false;
    { const n = new THREE.Mesh(part(this.stage, 'nest'), this.stage.mat); n.scale.set(1.25, 0.6, 1.25); n.receiveShadow = true; const glow = (g: THREE.BufferGeometry, o: number) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, color: 0xffffff })); const a = glow(new THREE.RingGeometry(NEST - 0.16, NEST, 48).rotateX(-Math.PI / 2), 0.9), b = glow(new THREE.CircleGeometry(NEST - 0.2, 48).rotateX(-Math.PI / 2), 0.55), c = glow(new THREE.CylinderGeometry(NEST, NEST, 9, 40, 1, true).translate(0, 4.5, 0), 0.16); a.position.y = 0.07; b.position.y = 0.06; this.ring.add(n, a, b, c); }
    this.stage.scene.add(this.prize, this.ring);
    await this.stage.build(MAPS[this.next]); on(0.95); this.input(); this.awake();
    this.fx.floor = (p) => (this.match ? this.match.g.solid.floor(p.x, p.y, p.z, 0.4, 4) : -99);
    await document.fonts.load('20px "Lilita One"').catch(() => {}); this.home(); on(1);
    this.last = performance.now(); this.stage.r.setAnimationLoop((n) => this.frame(n));
  }
  private dish!: THREE.Mesh;
  /** a host whose tab is hidden still runs the match for everybody else: a worker's clock is not slowed down the way a page's is */
  private awake() {
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' }))); let last = performance.now();
      w.onmessage = () => { const n = performance.now(), dt = Math.min(0.25, (n - last) / 1000); last = n; if (document.hidden && (this.host || this.guest)) { this.last = n; this.advance(dt); } };
    } catch { /* no workers here */ }
  }

  // ---- matches ------------------------------------------------------------------------------------------------------------
  private clear() { for (const v of this.views) this.stage.scene.remove(v.g); this.views = []; this.prize.visible = this.ring.visible = false; for (const i of this.items) this.stage.scene.remove(i); this.items.length = 0; for (const f of this.air.values()) this.stage.scene.remove(f); this.air.clear(); this.fx.clear(); this.ui.unmark(); }
  private async set(m: Match, me: Actor) {
    this.match = m; this.me = me; this.deadBy = -1; this.high = 0; for (const v of this.friends) v.g.visible = false; this.want = false; this.clear(); this.menuEgg.g.visible = this.dish.visible = false; this.ui.busy = false;
    m.emit = (e) => { this.on(e); this.host?.on(e); };
    this.views = m.actors.map((a) => { const v = new EggView(this.stage, a.look, m.teams ? a.team : -1); this.stage.scene.add(v.g); return v; });
    for (const i of m.items) { const o = new THREE.Mesh(part(this.stage, i.what === 'tin' ? 'eggbox' : 'chilli'), this.stage.mat); o.castShadow = true; o.scale.setScalar(i.what === 'tin' ? 1.15 : 1.7); o.position.set(i.p.x, i.p.y + 0.25, i.p.z); this.stage.scene.add(o); this.items.push(o); }
    this.ui.menu.hidden = true; this.ui.hide(); this.watch = -1; this.ui.$('watching').hidden = true; this.ui.hud.removeAttribute('data-watch'); this.ui.$('log').innerHTML = ''; this.names = m.actors.map((a) => a.name); this.ui.hud.hidden = false; this.ui.hud.className = m.teams ? '' : 'ffa'; this.paused = false; this.sound.tune(false); this.ui.root.querySelector<HTMLElement>('#name')?.blur();
    this.hands(); await this.stage.build(m.g.map); if (this.match === m) this.stage.studio(false); this.ui.call(m.g.map.name, `${MODES[m.mode].name}. ${MODES[m.mode].line}`, 3);
  }
  private names: string[] = [];
  private rand(): Look { const k = Object.keys(SKINS); return { skins: SKINNED.map(() => (Math.random() < 0.45 ? pick(k) : 'a')).join(''), hat: Math.random() < 0.8 ? pick(HATS)[1] : '', color: pick(COLORS)[1], pattern: pick(PATTERNS)[1], boots: pick(BOOTS)[1] }; }
  /** Play: into somebody's match if there is one, or into one's own that others can walk into */
  play() {
    this.sound.start(); const p = this.p; if (this.coming || (this.guest && !this.match)) return; if (this.host?.party && !this.match) return this.room(this.ui.rules); this.lock();
    if (p.online) {
      const l = this.lobbies.list.filter((q) => q.mode === p.mode && q.players < q.max && !this.tried.has(q.code) && (p.map === 'any' || q.map === p.map)).sort((a, b) => b.players - a.players)[0];
      if (l) { this.tried.add(l.code); this.join(l.code, true); return; }
    }
    this.tried.clear(); void this.begin().then((ok) => { if (ok && p.online) this.open(true); });
  }
  private readonly tried = new Set<string>();
  private starting = false;
  private async begin(rules?: Rules): Promise<boolean> {
    if (this.starting) return false; this.starting = true; this.quick = !rules && this.p.online;
    try { await this.need(this.next); } catch { this.starting = false; this.home('The map did not load. Try again.'); return false; } this.starting = false;
    const p = this.p, m = new Match(ground(this.next, this.kit, this.navs), p.mode, p.level), me = m.add(p.name || 'Egg', false, this.host?.party && MODES[p.mode].teams ? this.mySide : 0, p.look, p.gun); me.skill = p.skill; m.n = (Math.random() * 1e6) | 0; if (rules) m.rules = cleanRules(rules); m.fill(MODES[p.mode].size, () => this.rand(), this.host?.party ? CREWS[p.crew].n : 99);
    void this.set(m, me); m.start(); if (p.map === 'any') { this.next = pick(MAP_IDS.filter((q) => q !== this.next)); void this.need(this.next).catch(() => {}); }
    return true;
  }
  /** a room of one's own; open: anyone may walk in */
  private open(pub: boolean) {
    const h = (this.host = new HostSide(this.table())); h.open = pub; this.quick = pub;
    h.net.onOpen = () => { if (!pub) this.ui.call(`Room ${h.net.code}`, 'Friends can join with this code at any time. Esc for the link', 6); this.list(); };
    h.net.onError = (e) => { if (!pub) this.ui.call('No room yet', e === 'taken' ? 'That code was taken. Try again.' : 'The room server cannot be reached right now.', 4); }; h.onPeople = () => this.list();
  }
  /** the party's next match: everyone who has come is dealt in, and whoever comes later walks in */
  private room(r: Rules) { this.sound.start(); this.lock(); void this.begin(r).then((ok) => { if (!ok) return; if (this.host?.party) { this.host.deal(); this.list(); } else this.open(false); }); }
  /** a place for friends to gather: there is a code for it straight away, and it lasts until it is left */
  private mySide = 0; private pals: Party | null = null;
  private party(again = 0) {
    if (this.coming || this.guest || (this.host && !again)) return; this.host?.close(); const h = (this.host = new HostSide(this.table(), makeCode())), p = this.p; this.quick = false; this.mySide = 0;
    h.party = () => ({ pals: [{ name: p.name || 'Egg', look: p.look, side: this.mySide, ping: 0 }, ...h.pals()], me: 0, map: p.map, mode: p.mode, crew: p.crew });
    h.net.onOpen = () => { this.ui.note = ''; if (!this.match) this.ui.draw(); };
    h.net.onError = (e) => { if (this.host !== h) return; if (e === 'taken' && again < 4) return this.party(again + 1); this.home('The room server cannot be reached right now. Try again in a moment.'); };
    let n = 1; h.onPeople = () => { if (!this.match) { if (h.people() > n) this.sound.home(); this.ui.draw(); } n = h.people(); this.list(); }; this.ui.note = ''; this.ui.draw();
  }
  /** back to where the party gathers, all of them, to play something else */
  private regroup() { const h = this.host; if (!h?.party || !this.match) return; this.home('', true); h.back(); this.list(); }
  /** copies the way in, opening the match first if it was only for oneself */
  private invite() { if (!this.host && !this.guest) this.open(false); const c = this.host?.net.code ?? this.guest?.code; if (!c) return; void navigator.clipboard?.writeText(inviteLink({ join: c })).then(() => this.ui.call('Link copied', `Send it to a friend. The code is ${c}`, 3), () => this.ui.call(`Code ${c}`, 'Friends can join with it', 4)); }
  private table() { const g = this; return { get match() { return g.match; }, get me() { return g.me; }, say: (t: string) => g.ui.log('', t) }; }
  private list() { const h = this.host, m = this.match; this.lobbies.publish(h?.open && m ? { code: h.net.code, name: this.p.name, mode: m.mode, map: m.g.map.id, players: h.people(), max: 8, inMatch: true } : null); }
  join(code: string, quick = false) {
    this.sound.start(); this.coming?.close(); this.quick = quick; this.ui.busy = true; this.ui.note = quick ? '' : `Looking for room ${code}`; this.ui.draw();
    const g = (this.coming = new GuestSide(this.table(), code, this.p.name || 'Guest', this.p.look, this.p.gun, this.p.skill));
    // (a match that cannot be reached, or whose host has left: on to the next one)
    const lost = (why: string) => { g.net.onClose = () => {}; g.close(); if (this.coming === g) this.coming = null; else if (this.guest !== g) return; const was = this.guest === g; this.guest = null; if (!quick) return this.home(why || 'The room closed.'); if (was) this.ui.call('The host left', 'Finding you another match', 3); clearTimeout(this.later); this.later = window.setTimeout(() => { if (!this.coming && !this.guest && !this.host) this.play(); }, was ? 300 + Math.random() * 1500 : 0); };
    g.net.onClose = lost; if (quick) setTimeout(() => { if (this.coming === g) lost(''); }, 6000);
    // (what happens while the map is still being fetched is kept, and gone through afterwards)
    let ready = false; const late: Ev[] = [];
    g.onWelcome = async (w) => {
      late.length = 0;       await this.need(w.map).catch(() => {}); if ((this.coming !== g && this.guest !== g) || !this.navs[w.map]) return;
      this.coming = null; this.guest = g; this.pals = null; const m = new Match(ground(w.map, this.kit, this.navs), w.mode, 'medium'); m.copy = true; m.n = w.n; m.rules = cleanRules(w.rules);
      for (const s of w.people) { const a = m.add(s.name, false, s.team, s.look, s.gun); a.bot = s.bot; a.empty = !!s.empty; if (s.state !== 'out') m.put(a, s, 0); a.state = s.state; a.hp = s.hp; [a.kills, a.deaths, a.score, a.streak] = s.k; }
      m.items.forEach((i, n) => (i.back = w.items[n])); m.team = w.team;
      void this.set(m, m.actors[w.you]); this.me.skill = this.p.skill; this.me.next = this.p.gun; this.guest.send({ t: 'gun', gun: this.p.gun }); this.lock(); ready = true; for (const e of late) g.onEvent(e);
    };
    g.onParty = (p) => { if (this.coming !== g && this.guest !== g) return; this.coming = null; this.guest = g; ready = false; late.length = 0; if (this.match) this.home('', true); if (p.pals.length > (this.pals?.pals.length ?? 99)) this.sound.home(); this.pals = p; this.ui.tab = 'home'; this.ui.busy = false; this.ui.note = ''; this.ui.draw(); };
    g.onEvent = (e) => { if (!ready) { late.push(e); return; } const m = this.match; if (!m || this.guest !== g) return; if (e.t === 'shot' && e.id === this.me.id) { this.landed(e); return; } if (e.t === 'bonk' && e.id === this.me.id) return; absorb(m, e, this.me); this.on(e); };
  }
  /** the next match being looked for, after a host has left; not any more once one has gone home */
  private later = 0;
  home(note = '', keep = false) {
    clearTimeout(this.later);
    if (!keep) { this.host?.close(); this.host = null; this.coming?.close(); this.coming = null; const g = this.guest; this.guest = null; g?.close(); this.pals = null; } this.paused = false; this.match = null; this.list(); this.clear(); document.exitPointerLock?.(); this.ui.hud.hidden = true; this.ui.hide(); this.ui.$('say').hidden = true; this.ui.hud.removeAttribute('data-out'); this.ui.menu.hidden = false; this.ui.note = note; this.ui.busy = false; this.ui.draw(); this.menuEgg.g.visible = this.dish.visible = true; this.sound.tune(true); this.fire = this.aim = false; this.stage.studio(true); this.save();
    Object.assign(this.menuA, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, state: 'egg', hp: 100, ground: true, safe: 0 });
  }

  // ---- what happens ---------------------------------------------------------------------------------------------------------
  private colour(a: Actor) { const m = this.match!; return m.teams ? (a.team ? '#8fbcff' : '#ffb06a') : a === this.me ? '#ffc21f' : '#ffe9b8'; }
  private landed(e: Extract<Ev, { t: 'shot' }>) { this.aimed(e); }
  /** where a shot seems to leave from */
  private mouth(a: Actor, g: GunId): V3 {
    const m = GUNS[g].muzzle, v = new THREE.Vector3(...m);
    if (a === this.me) { this.vm.updateWorldMatrix(true, false); return this.vm.localToWorld(v.clone().add(new THREE.Vector3(0, 0, 0))); }
    v.applyEuler(new THREE.Euler(a.pitch, 0, 0)).add(new THREE.Vector3(0.33, 0.5, -0.3)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a.yaw); return { x: a.x + v.x, y: a.y + v.y, z: a.z + v.z };
  }
  private shellOf(a: Actor) { return shellOf(a.look, this.match?.teams ? a.team : -1); }
  private on(e: Ev) {
    const m = this.match!, a = 'id' in e ? m.actors[e.id] : undefined, mine = a === this.me, S = this.sound;
    if (e.t === 'shot' && a) {
      const o = this.mouth(a, e.g); S.shot(e.g, mine ? null : o); this.views[a.id]?.shot(); if (mine && !this.guest) this.aimed(e); const n = e.ends[0]; if (n) this.fx.puff(o, e.g, V(n).sub(V(o)).normalize());
      e.ends.forEach((p, i) => { this.fx.streak(o, p, e.g); if (e.on[i] === -1) this.fx.hitWall(p, e.g); });
    } else if (e.t === 'hurt' && a) {
      const v = this.views[a.id]; if (v) v.flash = 0.7; this.fx.chips(e.p, this.shellOf(a), e.mid ? 9 : 5);
      if (e.by === this.me.id && !mine) { this.crowned = e.mid ? a.id : -1; if (e.mid) this.count('mid'); S.tick(null, e.mid); this.ui.hit(e.mid, e.hp <= 0); }
      if (mine) { S.ouch(); this.shake = Math.min(1, this.shake + e.dmg / 90); const b = m.actors[e.by]; if (b) this.ui.dir(this.me.yaw - Math.atan2(-(b.x - a.x), -(b.z - a.z))); else this.ui.dir(0); }
    } else if (e.t === 'crack' && a) {
      this.fx.shatter(e.p, this.shellOf(a)); this.fx.splat(e.p, part(this.stage, 'yolk'), this.stage.mat); S.crack(mine ? null : e.p, false); const by = m.actors[e.by] ?? null;
      this.ui.feed(by ? by.name : '', e.how, a.name, by ? this.colour(by) : '', this.colour(a), mine || by === this.me, e.far);
      if (by === this.me && !mine) {
        S.cracked(); this.multi.n = this.t - this.multi.t < 4 ? this.multi.n + 1 : 1; this.multi.t = this.t; const head = this.crowned === a.id, c = (10 + (head ? 5 : 0)) * (this.me.twice ? 2 : 1); this.p.coins += c;
        this.ui.kill(a.name, `${head ? 'Right through the middle. ' : ''}+${c} crumbs`); this.deed('crack'); if (head) this.deed('middle'); this.count(e.how === 'jam' ? 'jammer' : e.how); this.deed((e.how === 'jam' ? 'jammer' : e.how) as Deed); if (this.multi.n > 1) this.ui.call(['', '', 'Double yolk!', 'Three-egg omelette!', 'Full breakfast!'][Math.min(4, this.multi.n)], '', 1.6); this.p.cracked++;
        // (this one is only added to the count a moment later)
        const n = this.me.streak + 1; this.p.best = Math.max(this.p.best, n); this.high = Math.max(this.high, n); this.save();
      }
      if (this.guest) { const o = m.actors[e.by]; if (o && mine && o.bot) a.skill = worse(a.skill, a.streak); else if (by === this.me && a.bot) by.skill = better(by.skill, by.streak); } this.p.skill = this.me.skill;
      if (mine) { this.deadBy = e.by; this.aim = this.fire = false; this.want = false; this.shake = 1; this.ui.because(by && by !== a ? by.name : '', e.how, e.far); this.held = -1; this.downAt = this.t; this.count('out'); this.save(); }
    } else if (e.t === 'perk' && a) { this.fx.burst({ x: a.x, y: a.y + 0.7, z: a.z }, 22, ['#ffc21f', '#fffaf0', '#ff9d1e'], 3.4, 0.13, 0.9, { up: 4 }); if (mine) { S.home(); this.ui.perk(e.what, e.streak); this.deed('five'); } }
    else if (e.t === 'spawn' && mine) { this.deadBy = -1; this.kick = this.lift = 0; this.camY = this.me.y; this.fire = this.aim = false; this.want = false; this.watch = -1; this.ui.$('watching').hidden = true; this.ui.hud.removeAttribute('data-watch'); if (!this.paused) { this.ui.hide(); this.lock(); } }
    else if (e.t === 'pan' && a) { if (e.got) { S.pick(true); this.ui.call(mine ? 'You have the golden pan!' : `${m.teams && a.team === this.me.team ? 'Your side has' : `${TEAMS[a.team].name} has`} the pan`, mine ? 'Every egg your side cracks now scores' : '', 2); } else this.ui.call('The pan is loose!', '', 1.6); }
    else if (e.t === 'nest') { S.home(); this.ui.call(`${TEAMS[e.team].name} took the nest`, 'There is a new one now', 2.2); }
    else if (e.t === 'round') { const w = e.won === this.me.team; S.over(w); if (w) { this.p.coins += 60; this.save(); } this.ui.call(`${TEAMS[e.won].name} wins the round!`, w ? '+60 crumbs. On to the next one' : 'On to the next one', 3.6); }
    else if (e.t === 'throw' && a) { if (e.what === 'chilli') S.spoon(mine ? null : e.p); }
    else if (e.t === 'boom') { this.fx.boom(e.p, e.what); S.boom(e.p, e.what === 'jam'); const d = V(e.p).distanceTo(this.stage.cam.position); this.shake = Math.min(1.2, this.shake + Math.max(0, 1 - d / 13)); }
    else if (e.t === 'pick' && a) { const i = m.items[e.n]; this.fx.burst({ ...i.p, y: i.p.y + 0.4 }, 9, i.what === 'tin' ? ['#ffc21f', '#fff'] : ['#ff4a34', '#fff'], 2, 0.08, 0.6, { up: 2 }); if (mine) { S.pick(i.what === 'tin'); this.ui.pop(i.what === 'tin' ? 'More ammo' : 'Another chilli'); } }
    else if (e.t === 'bonk' && a) { this.views[a.id]?.bonk(); S.spoon(mine ? null : a, true); if (mine) this.bonkT = 1; }
    else if (e.t === 'who' && a) { this.views[a.id]?.dress(a.look, m.teams ? a.team : -1); if (this.guest && !a.bot && this.names[a.id] !== a.name) this.ui.log('', `${a.name} is in`); this.names[a.id] = a.name; if (mine) { this.hands(); this.ui.call(`You are ${TEAMS[a.team].name} now`, '', 1.8); if (!this.ui.card.hidden) this.ui.show(); } }
    else if (e.t === 'say' && a) { this.ui.log(a.name, SAYINGS[e.n] ?? '', this.colour(a)); S.click(); }
    else if (e.t === 'rules' && this.guest) this.ui.log('', 'The match rules changed');
  }
  /** the longest streak since sitting down */
  private high = 0; private downAt = 0;

  // ---- hands and keys --------------------------------------------------------------------------------------------------------
  /** the mouse is asked for once: a second asking before the first is answered calls off both. `had`: it was held, so losing it means somebody pressed Esc */
  private asked = -1e9; private had = false;
  lock() { const c = this.stage.canvas; c.focus(); if (document.pointerLockElement === c || performance.now() - this.asked < 600) return; this.asked = performance.now(); try { const r = c.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* not allowed here */ } }
  /** the card is up: the mouse is free, and nothing is being held */
  private front() { this.fire = this.aim = false; this.keys.clear(); this.ui.$('say').hidden = true; this.had = false; document.exitPointerLock?.(); this.ui.show(); }
  pause(on: boolean) { if (!this.match || (on && this.me.state === 'out')) return; this.paused = on; if (on) this.front(); else this.ui.hide(); }
  private input() {
    const c = this.stage.canvas;
    addEventListener('keydown', (e) => { if (!this.match) return; if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); this.down.add(e.code); if (e.code === 'Escape' && document.pointerLockElement !== c) { if (this.watch >= 0) this.look(0); else if (this.paused) { this.pause(false); this.lock(); } else this.pause(true); }
      const S = this.ui.$('say'), n = /^Digit([1-8])$/.exec(e.code); if (!S.hidden && n) { this.down.delete(e.code); this.speak(+n[1] - 1); } else if (e.code === 'KeyI' && this.me.state === 'egg') { this.down.delete(e.code); this.invite(); } else if ((e.code === 'KeyT' || e.code === 'Enter') && this.ui.card.hidden && this.me.state === 'egg') { this.down.delete(e.code); S.hidden = !S.hidden; } });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.fire = this.aim = false; });
    c.addEventListener('mousedown', (e) => { if (!this.match || this.paused) return; if (this.watch >= 0) { this.look(e.button === 2 ? -1 : 1); return; } if (document.pointerLockElement !== c && this.me.state === 'egg') { this.lock(); return; } if (e.button === 0) { if (this.me.state === 'out') this.want = true; else { this.fire = true; this.pulled = false; } } if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; }); addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement !== c || !this.match) return; this.turn(e.movementX * 0.0021, e.movementY * 0.0021); });
    addEventListener('wheel', () => { if (this.match && !this.paused && this.me.state === 'egg') this.down.add('KeyE'); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.asked = -1e9; if (document.pointerLockElement === c) { this.had = true; return; } const lost = this.had; this.had = false; if (lost && this.match && !this.paused && this.me.state === 'egg') this.pause(true); });
    // (a browser will not give the mouse back within a second of Esc: asked once more a little later)
    let again = 0; document.addEventListener('pointerlockerror', () => { this.asked = -1e9; if (again) return; again = window.setTimeout(() => { again = 0; if (this.match && !this.paused && this.me.state === 'egg' && document.pointerLockElement !== c) this.lock(); }, 1300); });
    addEventListener('pointerdown', () => this.sound.start(), { once: true });
  }
  private turn(x: number, y: number) { const k = this.p.sens / Math.max(1, this.zoom * 0.92); this.me.yaw -= x * k; this.me.pitch = Math.max(-1.45, Math.min(1.45, this.me.pitch - y * k * (this.p.invert ? -1 : 1))); this.sway.x = Math.max(-0.06, Math.min(0.06, this.sway.x + x * 0.05)); this.sway.y = Math.max(-0.06, Math.min(0.06, this.sway.y + y * 0.05)); }
  private pads(dt: number, i: Input) {
    const g = (this.pad = navigator.getGamepads?.().find((q) => q?.connected && q.mapping === 'standard') ?? null); if (!g) return;
    const z = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), x = z(g.axes[0]), y = z(g.axes[1]), lx = z(g.axes[2]), ly = z(g.axes[3]); if (x || y) { i.mx = x; i.mz = y; } if (lx || ly) this.turn(lx * Math.abs(lx) * dt * 3.6, ly * Math.abs(ly) * dt * 2.4);
    const b = g.buttons.map((q) => q.pressed), hit = (n: number) => b[n] && !this.padWas[n]; if (b[0]) i.jump = true; if (hit(2)) this.down.add('KeyR'); if (hit(3)) this.down.add('KeyE'); if (hit(5)) this.keys.add('KeyQ'); if (!b[5] && this.padWas[5]) this.keys.delete('KeyQ'); if (hit(11)) this.down.add('KeyF'); if (hit(9)) this.pause(!this.paused); if (b[7] !== !!this.padWas[7]) { this.fire = b[7]; if (b[7]) this.pulled = false; } if (b[6] !== !!this.padWas[6]) this.aim = b[6]; this.padWas = b;
  }
  private took(k: string) { return this.down.delete(k); }
  private hands() { const c = this.shellOf(this.me); for (const h of this.vmHands) h.material = tint(this.stage.lite, c); }
  private mine(dt: number) {
    const m = this.match!, a = this.me, K = (k: string) => this.keys.has(k), i: Input = { mx: +(K('KeyD') || K('ArrowRight')) - +(K('KeyA') || K('ArrowLeft')), mz: +(K('KeyS') || K('ArrowDown')) - +(K('KeyW') || K('ArrowUp')), jump: K('Space'), aim: false };
    if (this.paused) { i.mx = i.mz = 0; i.jump = false; } this.pads(dt, i);
    for (let n = 0; n < PRIMARIES.length; n++) if (this.took(`Digit${n + 1}`)) { if (a.state !== 'egg') { this.p.gun = a.next = PRIMARIES[n]; this.save(); this.guest?.send({ t: 'gun', gun: a.next }); if (!this.ui.card.hidden) this.ui.show(); } else if (n < 2 && m.swap(a, n as 0 | 1)) this.sound.reload('snapper'); }
    if (this.took('KeyE') && a.state === 'egg' && m.swap(a, a.slot ? 0 : 1)) this.sound.reload('snapper');
    if (a.state === 'out') {
      this.held = -1; if (this.took('Space') || this.took('Enter') || (this.pad && this.fire)) this.want = true;
      if (this.want && a.t <= 0) { if (document.pointerLockElement !== this.stage.canvas) this.lock(); this.want = false; if (this.guest) this.guest.send({ t: 'up' }); else a.go = true; }
      this.down.clear(); return;
    }
    a.aim = i.aim = (this.aim || K('ShiftLeft') || K('ShiftRight')) && !this.paused && a.state === 'egg' && a.reload <= 0;
    const was = a.ground;
    step(m.g, a, i, dt, (w, n) => { if (w === 'jump') this.sound.jump(null); else { this.sound.land(null, n); this.lift = -Math.min(0.2, n * 0.012); } }, m.rules.pull);
    if ((a.ground && was) || a.climb) { this.steps += (a.climb ? Math.abs(a.vy) : Math.hypot(a.vx, a.vz)) * dt; if (this.steps > 2.1) { this.steps = 0; this.sound.step(null); } }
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
    for (let left = dt; left > 1e-5; left -= 1 / 30) { const d = Math.min(left, 1 / 30); this.mine(d); if (this.guest) { this.guest.tick(d); for (const f of m.flying) fly(m.g.solid, f, d); m.flying = m.flying.filter((f) => f.t < 5); this.stuck(m); if (this.me.state === 'out') this.me.t -= d; } else { m.tick(d, this.me); this.host?.tick(d); } if (this.match !== m) return; }
  }
  private stuck(m: Match) { const a = this.me; if (a.ground) for (const j of m.jam) if (Math.hypot(a.x - j.p.x, a.z - j.p.z) < 1.5 && Math.abs(a.y - j.p.y) < 1) a.stick = 0.25; }
  private draw(dt: number) {
    const m = this.match, cam = this.stage.cam;
    if (!m) {
      const a = this.menuA, side = this.ui.tab === 'home' ? 0 : 1, wide = innerWidth / innerHeight; a.yaw = Math.PI - 0.62 + Math.sin(this.t * 0.55) * 0.16; a.pitch = -0.12 + Math.sin(this.t * 0.8) * 0.04; this.slide += (side - this.slide) * (1 - Math.exp(-dt * 9));
      this.menuEgg.update(a, this.ui.tab === 'shop' ? this.ui.bench : this.p.gun, dt, this.t); this.menuEgg.g.position.y = Math.abs(Math.sin(this.t * 1.6)) * 0.02; const x = this.slide * 0.26 * wide; cam.fov = 26; cam.position.set(x, 1.25, 6.1); cam.lookAt(x, 0.3, 0); cam.updateProjectionMatrix(); this.vm.visible = false; this.gather(dt, side); this.fx.update(dt); return;
    }
    const a = this.me, out = a.state === 'out';
    m.actors.forEach((q, i) => { const v = this.views[i]; v.update(q, q.slot ? 'snapper' : q.gun, dt, this.t, m.mode === 'pan' && m.pan.by === q.id); if (q === a) v.g.visible = false; });
    this.stakes(m);
    // the camera
    this.kick *= Math.exp(-dt * 13); this.lift *= Math.exp(-dt * 9); this.shake *= Math.exp(-dt * 5); const v = Math.hypot(a.vx, a.vz); this.bob += dt * (a.ground ? v * 1.35 : 0);
    this.camY = Math.abs(a.y - this.camY) > 2.2 ? a.y : this.camY + (a.y - this.camY) * (1 - Math.exp(-dt * (a.ground ? 17 : 60)));
    const g = m.gun(a), scope = a.aim && g.id === 'skewer', z = a.aim ? g.zoom : 1; this.zoom += (z - this.zoom) * (1 - Math.exp(-dt * 16)); cam.fov = (2 * Math.atan(Math.tan((this.p.fov * Math.PI) / 360) / this.zoom) * 180) / Math.PI;
    const sh = this.shake * this.shake * 0.05, by = m.actors[this.deadBy];
    const W = out ? m.actors[this.watch] : undefined;
    if (out && this.watch >= 0 && W?.state !== 'egg' && this.t % 1 < dt) this.look(1);
    if (W?.state === 'egg') { const f = new THREE.Vector3(Math.sin(W.yaw) * 3.4 + Math.cos(W.yaw) * 0.7, 1.1, Math.cos(W.yaw) * 3.4 - Math.sin(W.yaw) * 0.7), l = f.length(), u = f.clone().divideScalar(l), h = m.g.solid.ray(W.x, W.y + 1, W.z, u.x, u.y, u.z, l + 0.3), e = new THREE.Vector3(W.x, W.y + 1, W.z).addScaledVector(u, h ? Math.max(0.6, h.d - 0.3) : l); cam.position.lerp(e, 1 - Math.exp(-dt * 12)); const q = new THREE.Matrix4().lookAt(cam.position, new THREE.Vector3(W.x - Math.sin(W.yaw) * 5, W.y + 0.9 + W.pitch * 4, W.z - Math.cos(W.yaw) * 5), new THREE.Vector3(0, 1, 0)); cam.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(q), 1 - Math.exp(-dt * 10)); }
    else if (out) { const e = new THREE.Vector3(a.x, Math.max(a.y, -3) + 2.4, a.z); cam.position.lerp(e, 1 - Math.exp(-dt * 3)); if (by && by !== a && by.state !== 'out') { const q = new THREE.Matrix4().lookAt(cam.position, V(by).setY(by.y + 0.6), new THREE.Vector3(0, 1, 0)); cam.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(q), 1 - Math.exp(-dt * 4)); } }
    else {
      cam.position.set(a.x, this.camY + EYE + this.lift + Math.abs(Math.sin(this.bob)) * 0.03 * Math.min(1, v / 5) * (a.aim ? 0.2 : 1), a.z);
      cam.rotation.set(a.pitch + (Math.random() - 0.5) * sh, a.yaw + (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, 'YXZ');
    }
    cam.updateProjectionMatrix(); this.sound.listen(cam.position, a.yaw);
    this.hold(dt, g.id, !scope && !out, v);
    // what lies about, and what is in the air
    m.items.forEach((i, n) => { const o = this.items[n]; if (!o) return; o.visible = i.back <= 0; o.rotation.y = this.t * 1.3 + n; o.position.y = i.p.y + 0.3 + Math.sin(this.t * 2.2 + n) * 0.07; });
    const live = new Set(m.flying.map((f) => f.n));
    for (const [n, o] of this.air) if (!live.has(n)) { this.stage.scene.remove(o); this.air.delete(n); }
    for (const f of m.flying) { let o = this.air.get(f.n); if (!o) { o = new THREE.Mesh(part(this.stage, f.what === 'jam' ? 'jampot' : 'chilli'), this.stage.mat); o.castShadow = true; o.scale.setScalar(1.25); this.air.set(f.n, o); this.stage.scene.add(o); } o.position.set(f.x, f.y, f.z); o.rotation.set(f.t * 9, f.t * 5, 0); if (this.frames % 2 === 0) this.fx.bit(f, { x: 0, y: 0.4, z: 0 }, f.what === 'jam' ? '#d23b56' : '#ff9a3a', 0.09, 0.35, 0, 1); }
    this.fx.update(dt); this.write(m, a, scope, v);
  }
  private slide = 0;
  /** the party's eggs, standing about one's own */
  private readonly friends: EggView[] = []; private readonly bodies: Actor[] = [];
  private gather(dt: number, side: number) {
    const q = this.ui.party(), l = q && !side ? q.p.pals.filter((_, i) => i !== q.p.me) : [], teams = !!q && MODES[q.p.mode].teams;
    this.menuEgg.dress(this.ui.trial ?? this.p.look, teams && !side ? q!.p.pals[q!.p.me]?.side ?? -1 : -1);
    l.forEach((f, i) => {
      const s = teams ? f.side : -1; let v = this.friends[i], a = this.bodies[i];
      if (!v) { v = this.friends[i] = new EggView(this.stage, f.look, s); this.stage.scene.add(v.g); a = this.bodies[i] = { ...this.menuA, id: 90 + i, yaw: 0 }; }
      v.dress(cleanLook(f.look), s); const k = i >> 1, w = i % 2 ? 1 : -1; Object.assign(a, { x: w * (1.18 + k * 0.92) + 0.05, y: 0, z: -0.75 - k * 0.75, state: 'egg', hp: 100, ground: true, safe: 0, yaw: Math.PI + w * 0.35 + Math.sin(this.t * 0.7 + i) * 0.2, pitch: -0.1 }); v.update(a, PRIMARIES[(i * 3 + 1) % PRIMARIES.length], dt, this.t); v.g.position.y = Math.abs(Math.sin(this.t * 1.6 + i)) * 0.03;
    });
    for (let i = l.length; i < this.friends.length; i++) this.friends[i].g.visible = false;
  }
  /** the pan where it lies, the nest and how far it is claimed */
  private stakes(m: Match) {
    const P = m.pan, N = m.nest, on = m.mode === 'nest'; this.prize.visible = m.mode === 'pan' && P.by < 0; if (this.prize.visible) { this.prize.position.set(P.x, P.y + 0.75 + Math.sin(this.t * 2) * 0.12, P.z); this.prize.rotation.set(0.5, this.t * 1.6, 0); }
    this.ring.visible = on; if (!on) return; const p = m.g.map.nests[N.n], [, a, b, c] = this.ring.children as THREE.Mesh[], set = (o: THREE.Mesh, t: number) => (o.material as THREE.MeshBasicMaterial).color.set(t < 0 ? '#fff6e2' : TEAMS[t].color); this.ring.position.set(p.x, p.y, p.z); set(a, N.on >= 0 ? N.on : N.team); set(b, N.team); set(c, N.team); b.scale.setScalar(Math.max(0.001, N.f));
  }
  /** one's own gun and gloves */
  private hold(dt: number, id: GunId, on: boolean, v: number) {
    this.vm.visible = on; if (!on) return; const a = this.me;
    const paint = id + skinOf(a.look, id); if (this.vmId !== paint) { this.vmId = paint; if (this.vmGun) this.vm.remove(this.vmGun); this.vmGun = new THREE.Mesh(gunPart(this.stage, id, skinOf(a.look, id)), this.stage.mat); this.vm.add(this.vmGun); this.vmSpoon ??= new THREE.Mesh(part(this.stage, 'spoon'), this.stage.mat); this.vm.add(this.vmSpoon); }
    this.sway.x *= Math.exp(-dt * 9); this.sway.y *= Math.exp(-dt * 9); this.bonkT = Math.max(0, this.bonkT - dt * 2.6);
    const w = Math.min(1, v / 6) * (a.ground ? 1 : 0.2) * (a.aim ? 0.25 : 1), k = 1 - Math.exp(-dt * 18), re = a.reload > 0 ? Math.sin(Math.min(1, 1 - a.reload / GUNS[id].reload) * Math.PI) : 0, sw = Math.max(0, 0.28 - (0.28 - Math.min(0.28, a.cool))) * (a.ammo[a.slot][0] === GUNS[id].mag ? 1 : 0);
    const to = a.aim ? [0.1, -0.2, -0.34] : [0.235, -0.235, -0.36], p = this.vm.position; p.x += (to[0] + Math.cos(this.bob) * 0.008 * w - this.sway.x * 0.25 - p.x) * k; p.y += (to[1] - Math.abs(Math.sin(this.bob)) * 0.011 * w - re * 0.1 - sw * 0.3 + this.sway.y * 0.2 + Math.max(-0.02, Math.min(0.02, -a.vy * 0.002)) - p.y) * k; p.z += (to[2] + this.kick * 0.04 - p.z) * Math.min(1, k * 2);
    this.vm.rotation.set(this.kick * 0.09 - re * 0.75 + this.sway.y, -this.sway.x * 1.4 + (a.aim ? 0.02 : 0.06), re * 0.45 + this.sway.x);
    this.vmHands[0].position.set(0.02, -0.15, 0.04); this.vmHands[1].position.set(-0.05, -0.03 - re * 0.25, id === 'snapper' ? 0.0 : -0.6 + re * 0.3); for (const h of this.vmHands) h.scale.set(1.12, 1.12, 1.12); this.vmHands[1].scale.x = -1.12;
    const s = this.vmSpoon!; s.visible = this.bonkT > 0; if (s.visible) { const f = 1 - this.bonkT; s.position.set(-0.55 + f * 0.5, 0.05 + Math.sin(f * 3.1) * 0.35, -0.55); s.rotation.set(-0.3 - Math.sin(f * 3.1) * 0.9, 0.5 - f * 1.6, 0.4); s.scale.setScalar(1.3); this.vmHands[1].position.copy(s.position); this.vmHands[1].position.z += 0.22; }
  }
  private vmSpoon: THREE.Mesh | null = null;
  private fpsAt = 0;
  private write(m: Match, a: Actor, scope: boolean, v: number) {
    const U = this.ui, g = m.gun(a), egg = a.state === 'egg', W = innerWidth, H = innerHeight, goal = MODES[m.mode].goal;
    if (this.frames % 8 === 0) U.names(m, a); U.put('bs', `x${this.high}`); U.put('coins', String(this.p.coins)); if (this.frames % 30 === 0) { U.put('fps', String(Math.round(30 / Math.max(0.001, this.t - this.fpsAt)))); this.fpsAt = this.t; } U.$('pg').hidden = !this.guest; if (this.guest) U.put('ping', `${Math.round(this.guest.net.ping)}ms`);
    if (m.teams) { U.put('s0', String(m.team[0])); U.put('s1', String(m.team[1])); U.put('goal', goal ? `first to ${goal}` : 'vs'); }
    const hp = Math.max(0, Math.ceil(a.hp)); U.put('hp', String(hp)); U.$('life').style.display = egg ? '' : 'none'; U.$('life').className = hp < 35 ? 'low' : hp > 100 ? 'more' : ''; U.$('ringed').style.strokeDashoffset = String(182.2 * (1 - Math.min(100, hp) / 100));
    U.html('perks', `${a.hands > 0 && egg ? `<span>Hot hands${this.guest ? '' : ` ${Math.ceil(a.hands)}`}</span>` : ''}${a.mash && egg ? '<span>Egg beater: double damage</span>' : ''}${a.twice && egg ? '<span>Double yolk</span>' : ''}${m.pan.by === a.id && m.mode === 'pan' ? '<span>You have the pan</span>' : ''}`);
    U.$('ammo').style.display = egg ? '' : 'none'; const q = a.ammo[a.slot]; U.put('mag', a.reload > 0 ? '...' : String(q[0])); U.put('spare', a.slot ? '' : `/${q[1]}`); U.$('ammo').className = q[0] <= g.mag * 0.25 && a.reload <= 0 ? 'low' : '';
    U.html('chil', Array.from({ length: CHILLI.most }, (_, i) => `<svg viewBox="0 0 24 34" class="${i < CHILLI.most - a.chillies ? 'no' : ''}" aria-hidden="true"><path d="M5 11c0-3 14-3 14 0 1 9-3 18-13 22 4-7-1-13-1-22z" fill="#ff4a34"/><path d="M5 11c1-4 13-4 14 0-3-1-4 1-7 1s-4-2-7-1zM11 8c0-3 1-5 3-7l2 1c-2 2-2 4-2 6z" fill="#6fbf54"/></svg>`).join(''));
    U.$('scope').className = scope ? 'on' : ''; const X = U.$('cross'); X.style.display = egg && !scope ? '' : 'none'; const cone = g.pellets > 1; const spread = (a.aim ? g.ads : g.hip) + a.bloom + (a.aim ? 0.004 : 0.014) * Math.min(1, v / 7) + (a.ground ? 0 : 0.012); U.$('hold').hidden = this.held < 0; if (this.held >= 0) U.$('hb').style.transform = `scaleX(${this.held.toFixed(2)})`; X.style.setProperty('--g', `${Math.max(4, ((spread * H) / 2 / Math.tan((this.stage.cam.fov * Math.PI) / 360))).toFixed(1)}px`);
    const o = a.state === 'out', C = !U.card.hidden; U.hud.toggleAttribute('data-out', o); U.hud.toggleAttribute('data-card', C); if (o) { if (!C && this.watch < 0 && !this.want && this.t - this.downAt > 1.1) this.front(); if (C) U.wait(this.want ? Math.max(1, Math.ceil(a.t)) : Math.ceil(a.t)); }
    // names over heads, and where the pan or the nest is
    const P = new THREE.Vector3(), cam = this.stage.cam, at = (p: V3, up: number) => { P.set(p.x, p.y + up, p.z).project(cam); return { x: (P.x * 0.5 + 0.5) * W, y: (0.5 - P.y * 0.5) * H, ok: P.z < 1 && Math.abs(P.x) < 1 && Math.abs(P.y) < 1, back: P.z >= 1 }; };
    const pin = (id: string, p: V3, up: number, t: string, cls = '') => { const s = at(p, up); if (!s.ok) { let x = s.x - W / 2, y = s.y - H / 2; if (s.back) { x = -x; y = Math.abs(y); } const k = Math.min((W / 2 - 70) / Math.max(1, Math.abs(x)), (H / 2 - 150) / Math.max(1, Math.abs(y))); s.x = W / 2 + x * k; s.y = H / 2 + y * k; } U.mark(id, true, s.x, s.y, t, cls); };
    if (m.mode === 'pan') { if (m.pan.by === a.id) U.mark('pan', false); else pin('pan', m.pan, m.pan.by < 0 ? 1.9 : 2.3, 'Golden pan', m.pan.by >= 0 ? `h${m.actors[m.pan.by].team}` : ''); }
    if (m.mode === 'nest') { const p = m.g.map.nests[m.nest.n]; pin('nest', p, 2.6, m.nest.on === -2 ? 'Fought over' : m.nest.team >= 0 && m.nest.f > 0 ? `${TEAMS[m.nest.team].name} ${Math.round(m.nest.f * 100)}%` : 'Nest', m.nest.team >= 0 ? `h${m.nest.team}` : ''); }
    let mark = false; m.actors.forEach((q, i) => { const id = `a${i}`; if (q === a || q.state === 'out' || q.empty) return U.mark(id, false); const s = at(q, q.look.hat ? 1.92 : 1.62), foe = m.foes(a, q), d = Math.hypot(q.x - a.x, q.z - a.z), see = this.sight(i, q, cam.position); if (foe && see && s.ok && Math.abs(s.x - W / 2) < 300 / Math.max(2, d) + 4) { const c = at(q, 0.65); if (Math.abs(c.y - H / 2) < 420 / Math.max(2, d) + 5) mark = true; } U.mark(id, s.ok && see && (foe ? d < 45 && Math.abs(s.x - W / 2) < W * 0.13 && Math.abs(s.y - H / 2) < H * 0.22 : d < 60), s.x, s.y, q.name, `name ${m.teams ? `n${q.team}` : 'nf'}`); }); X.className = `${mark ? 'foe' : ''} ${cone ? 'wide' : ''}`;
  }
  private readonly seen: boolean[] = [];
  /** can the player see them? asked now and then, not every frame */
  private sight(i: number, q: Actor, from: V3) { if (this.frames % 6 === i % 6) this.seen[i] = this.match!.g.solid.sees(from, { x: q.x, y: q.y + 0.8, z: q.z }); return !!this.seen[i]; }
}
