import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import type { ClipName } from '../people/api';
import { inKeys, keep, LOT, pay, saved } from './save';
import { use } from './use';
import { STATIONS } from '../sys/audio';
import { Choice, type Item } from './ui/choice';
/** The worn house in Key Largo as the player uses it: waking up, sleeping, couch, fridge, wardrobe, lamps, the little radio, the letterbox, what can be mended for money. The house itself is ctx.sys.house (sys/house.ts, docs/biscayne/HOUSE.md); without it he simply stands beside the truck */
interface Spot { x: number; y: number; z: number; yaw: number; lie?: Spot; sit?: Spot }
interface House { spots: Record<string, Spot>; doors: { id: string; x: number; y: number; z: number; yaw: number; open: number; now: number }[]; set(k: string, v: number): void; get(k: string): number; inside(x: number, y: number, z: number): number; roof?(x: number, z: number): number }
const HOURS: [string, number, string][] = [['Until morning', 7.2, '7:12'], ['Until noon', 12, '12:00'], ['Until evening', 18.3, '6:18'], ['Until night', 21.5, '9:30']];
/** clothes by number (people/wardrobe.ts, body 'player') */ export const OUTFITS = ['Undershirt and jeans', 'Work shirt', 'Fishing shirt', 'Flowered shirt', 'Hoodie', 'Swimming trunks'];
const FRIDGE = ['Cold water. The rest of it is mustard.', 'Half a lime, and it looks back at you.', 'Leftover fried rice. Friday, but which Friday?', 'One orange soda. Good morning.', 'A jar without a label. You put it back.', 'Bait. You put that back too.'];
const POST = ['A bill for the electricity. It is addressed to "Occupant or Owl".', 'A flyer: "Is your roof ready for the season?" Yours is mostly sky.', 'A postcard from Ocala. Nobody has signed it. It says "Told you so".', 'Coupon: second bucket of shrimp half price. Expired in spring.', 'The county thanks you for not having a mailbox number. It would like you to have one.'];
/** what can be done to the house: name in ctx.sys.house.set, what it is, price */ const WORKS: [string, string, number][] = [['roof', 'A roof without holes', 900], ['paint', 'A coat of paint', 1400], ['porch', 'A porch that holds', 2200], ['yard', 'The yard, cleared and planted', 1600]];
export class Home {
  choice: Choice; /** the title stands in the Keys, the drive begins there */ begins = false; private set = false; private t = 0; /** he lies there and will wake by himself */ private waking = 0; private alone = false; private music: { g: GainNode; s: AudioBufferSourceNode; p: PannerNode; n: number } | null = null; private shut = 0; private post = -1; private tv = 0;
  constructor(private c: Ctx, private p: any) { this.choice = new Choice(p); }
  get house(): House | null { const h = this.c.sys.house; return h?.spots?.bed && h.doors ? h : null; }
  private spot(n: string): Spot | null { return this.house?.spots[n] ?? null; }
  /** where the car stands: at the end of the lane, nose to the road, as on the title */ drive(): [number, number, number, number] { return [LOT.x, LOT.z, LOT.yaw, LOT.y]; }
  /** beside the bed, his back to it, the pillow on his right, a metre from its middle (people/moves.ts, rest; the clips: people/anims.mjs) */
  private bedside(): Spot | null { const b = this.spot('bed'), l = b?.lie; if (!b || !l) return b; const yaw = l.yaw - Math.PI / 2; return { x: l.x + Math.sin(yaw), y: b.y, z: l.z + Math.cos(yaw), yaw }; }
  private couchside(): Spot | null { const b = this.spot('couch'), l = b?.sit; if (!b || !l) return null; return { x: l.x + Math.sin(l.yaw) * .5, y: b.y, z: l.z + Math.cos(l.yaw) * .5, yaw: l.yaw }; }
  /** waits a moment for the house: it loads behind the drive */ private async ready() { /* (it loads round the eye: that goes there first) */ const f = this.c.focus; this.p.frozen = true; f.x = LOT.x; f.z = LOT.z; f.y = LOT.y; this.c.camera.position.set(LOT.x, LOT.y + 3, LOT.z); const t0 = performance.now(); while (!(this.house as any)?.M?.room && performance.now() - t0 < 9000 && this.c.sys.parts?.includes('house')) await new Promise((r) => setTimeout(r, 60)); /* the meshes are there before their programs: a room without walls */ const M = (this.house as any)?.M; if (M?.room) await Promise.race([Promise.resolve((this.c.sys.engine as any)?.warm?.(Object.values(M))).catch(() => {}), new Promise((r) => setTimeout(r, 7000))]); this.p.frozen = false; }
  // ------------------------------------------------------------------ coming in
  /** from the title into the Keys. first = the very beginning: morning, he lies in bed */
  async enter(first: boolean) {
    const p = this.p; await this.ready(); const d = this.drive(); if (first) { p.setCar(p.truck); saved.base = 'keys'; } p.sim.place(d[0], d[1], d[2], 0, d[3] + .3); p.sim.hurt.mend(); p.view?.repair(); p.parked = true; if (first) { await this.wake(7.2); p.story.begin(); } else { p.story.resume(); const s = this.spot('stair') ?? null, q = s ? { x: s.x + (d[0] - s.x) * .5, y: s.y, z: s.z + (d[1] - s.z) * .5 } : null; if (q) await p.stand(q.x, q.z, Math.atan2(d[0] - q.x, d[1] - q.z), q.y); else { const w = p.foot.doorAt(1); await p.stand(w.x, w.z, d[2] + Math.PI, w.y); } } keep();
  }
  /** he comes to in his own bed */
  async wake(hour?: number) {
    await this.ready(); const p = this.p, b = this.bedside(), e = this.c.env; if (hour !== undefined) { p.hourTo = null; e.hour = hour; p.settings.hour = hour; } this.lights(false); /* (the bulb in the ceiling burns through the night unless he has turned it off) */ if (saved.lamps !== 0 && (e.hour < 6.5 || e.hour >= 19)) this.house?.set('light', 1); const d = this.drive(); p.parkAt(d[0], d[1], d[2], d[3]); if (!b) { const w = p.foot.doorAt(1); await p.stand(w.x, w.z, w.yaw, w.y); return; }
    await p.stand(b.x, b.z, b.yaw, b.y); p.foot.settle(b, 'bed', true); p.foot.hold = true; p.foot.stamina = 1; this.overBed(b); this.film(false); keep();
    /* man, quilt, light and camera stand for thirty drawn pictures before the black lifts: the first one is as clean as the tenth */ const e_ = this.c.sys.engine?.screen; if (e_) e_.reset = Math.max(e_.reset ?? 0, 1); await new Promise<void>((ok) => { let n = 30; const f = () => (--n > 0 ? requestAnimationFrame(f) : ok()); requestAnimationFrame(f); }); this.waking = 1.5;
  }
  /** the walking view afterwards looks at him from the room's side, so that the shot never swings through a wall into it */ private overBed(b: Spot) { const f = this.p.foot, h = this.house as any; void b; if (h) { const [x0, , z0] = h.world(.55, 0, 2.05), [x1, , z1] = h.world(-1.38, 0, 3.05); f.cam.yaw = Math.atan2(x1 - x0, z1 - z0); } f.cam.pitch = .24; f.cut(); }
  /** waking up, shot like a film (still = he lies down to sleep: the second picture, held). 0 to 1.5 s he lies; then the camera comes round as he throws the quilt off and sits up toward it, his head in the upper third; at 6.8 s it has become the walking view */
  private film(still: boolean) {
    const p = this.p, H = this.house as any; if (!H) return; const V = THREE.Vector3, at = (x: number, y: number, z: number) => { const [a, , c] = H.world(x, 0, z); return new V(a, H.floor + y, c); };
    const A = at(-1.22, 1.38, 2.78), A1 = at(-1.27, 1.36, 2.81), Aa = at(-2.38, .70, 3.62), B = at(.55, 1.02, 2.05), e = new V(), aim = new V(), head = new V(), seen = new V(); let T = 0, fresh = true, press = false; const sm = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    const click = () => { press = true; }, end = () => { removeEventListener('pointerdown', click); document.body.classList.remove('bb-shot'); if (p.foot.shot === run) p.foot.shot = null; };
    const run = (dt: number, h: any) => {
      if (!p.foot.on || T > 6.85 || !still && p.foot.mode !== 'bed' && p.foot.mode !== 'walk') { end(); return null; }
      if (!still && p.fade < .4 && !p.job) T += Math.min(dt, .1);
      const b0 = H.S?.balls?.[0]?.value; if (b0 && b0.w > 0) head.set(b0.x, b0.y, b0.z); else head.set(p.foot.x, p.foot.y + 1.62, p.foot.z); if (fresh) { seen.copy(head); fresh = false; } else seen.lerp(head, 1 - Math.exp(-dt / .25));
      if (still) { aim.copy(seen); aim.y -= .25; return { at: B, aim, fov: 40, walk: 0 }; }
      if (T > 4.2 && (press || h && Math.hypot(h.move[0], h.move[1]) > .3)) { T = Math.max(T, 5.8); p.foot.hold = false; }
      const k = sm(1.5, 3.0, T); e.lerpVectors(A, A1, Math.min(1, T / 1.5)).lerp(B, k); head.copy(seen); head.y -= .25; aim.lerpVectors(Aa, head, k); const walk = sm(5.8, 6.8, T);
      return { at: e, aim, fov: 36 + 6 * k, walk };
    };
    if (!still) { addEventListener('pointerdown', click); document.body.classList.add('bb-shot'); if (!document.getElementById('bb-shot-css')) { const s = document.createElement('style'); s.id = 'bb-shot-css'; s.textContent = 'body.bb-shot :is(.d-left,.d-keys,.d-help,.d-comp,.d-spot,.d-top){visibility:hidden!important}'; document.head.append(s); } }
    p.foot.shot = run;
  }
  private lights(on: boolean) { const H = this.house; if (!H) return; H.set('light', on ? 1 : 0); H.set('lamp', on ? 1 : 0); }
  // ------------------------------------------------------------------ the things
  /** once, when the house has come */
  private furnish(H: House) {
    const p = this.p, say = (title: string, sub = '') => p.say({ title, sub, kind: 'info' }), at = (n: string, text: () => string | null, go: () => void, reach = 1.25) => { const s = H.spots[n]; if (s) use.add({ id: 'home:' + n, x: s.x + Math.sin(s.yaw) * .3, y: s.y, z: s.z + Math.cos(s.yaw) * .3, reach, text, go }); };
    for (const d of H.doors) use.add({ id: 'home:door:' + d.id, x: d.x, y: d.y, z: d.z, reach: 1.45, text: () => (d.now > .5 ? 'Shut the door' : 'Open the door'), go: () => { d.open = d.now > .5 ? 0 : 1; } });
    at('bed', () => (p.story.awake ? 'Sleep' : null), () => this.sleep(), 1.5); at('couch', () => 'Sit down', () => { const a = this.couchside(); if (a) p.foot.settle(a, 'couch'); }, 1.4);
    at('fridge', () => (H.get('fridge') > .5 ? null : 'Look into the fridge'), () => { H.set('fridge', 1); this.shut = 4.2; p.foot.stamina = 1; say(FRIDGE[Math.floor(Math.random() * FRIDGE.length)]); this.c.emit('door', { ...H.spots.fridge, open: true, sort: 'fridge' }); });
    at('wardrobe', () => 'Change clothes', () => this.clothes()); at('lamp', () => (H.get('lamp') > .5 ? 'Light out' : 'Light'), () => { const on = H.get('lamp') < .5; this.lights(on); saved.lamps = on ? 1 : 0; keep(); p.phone?.ping?.(false); }, 1.1);
    at('radio', () => (this.music ? 'Next station, then off' : 'Turn on the radio'), () => this.tune()); at('television', () => (this.tv ? 'Next channel' : 'Turn on the television'), () => { this.tv = (this.tv + 1) % 5; H.set('television', this.tv); p.phone?.ping?.(false); }, 1.1);
    at('letterbox', () => 'Look into the letterbox', () => { this.post = (this.post + 1 + Math.floor(Math.random() * 2)) % POST.length; say(POST[this.post]); }); at('table', () => (WORKS.some(([k]) => !saved.house?.[k]) ? 'Plans for the house' : null), () => this.plans());
    at('porch', () => 'Lean on the railing', () => this.pose('porch', 'rail'), 1.1); at('dock', () => 'Sit on the edge', () => this.pose('dock', 'sit_edge'), 1.6); at('sink', () => 'Drink from the tap', () => { p.foot.person?.play('drink', .3); p.foot.stamina = 1; say('It tastes of pipe. A good year for pipe.'); });
    for (const k of Object.keys(saved.house ?? {})) H.set(k, 1);
  }
  /** the lane ends in his drive: the traffic has no business there (`free` of life/net.ts: nobody is set down on such a lane, nobody turns into it) and would stand behind his truck */ private noTraffic() { const N = this.c.sys.traffic?.net; if (this.alone || !N?.free) return; this.alone = true; const d = this.drive(), own = new Set<number>(); N.near(d[0], d[1], 14, (l: number) => { if (N.kind[l] === 0) own.add(l); }); for (const l of own) N.free[l] = 0; if (own.size) for (let l = 0; l < N.kind.length; l++) if (N.kind[l] === 1 && own.has(N.nx[N.ns[l]])) N.free[l] = 0; this.lane = own; }
  /** who was set down there or on his way there before the lane was closed is gone (while it is dark, or nobody sees it) */ private lane: Set<number> | null = null; private clear() { if (!this.lane?.size) return; for (const c of this.c.sys.traffic?.cars ?? []) if (!c.dead && (this.lane.has(c.lane) || c.path?.some((l: number) => this.lane!.has(l))) && (this.p.fade > .9 || this.p.screen === 'title' || Math.hypot(c.x - this.p.here.x, c.z - this.p.here.z) > 90)) c.dead = true; }
  /** he stays like that until he walks on */ private pose(n: string, clip: string) { const s = this.spot(n), P = this.c.sys.people?.clips; if (s) this.p.foot.pose({ x: s.x, y: s.y, z: s.z, yaw: s.yaw }, (P?.[clip] ? clip : clip === 'rail' ? 'lean' : 'sit') as ClipName); }
  private ask(title: string, sub: string, items: Item[]) { this.p.foot.hold = true; this.choice.open(title, sub, items, () => { this.p.foot.hold = false; }); }
  private sleep() { const p = this.p; this.ask('Sleep', 'The game is kept', HOURS.map(([text, h, right]) => ({ text, right, go: () => { p.foot.hold = true; const b = this.bedside(); if (b) { p.foot.settle(b, 'bed'); this.overBed(b); this.film(true); } this.later(2.1, () => p.black(async () => { this.c.emit('time', { hour: h }); await this.wake(h); keep(); p.say({ title: 'Kept', sub: 'You begin here next time', kind: 'info' }); })); } }))); }
  private clothes() { const p = this.p, H = this.house!; H.set('wardrobe', 1); const own = !!this.c.sys.people?.bodies?.some((b: any) => b.name === 'player'), l = own ? OUTFITS : OUTFITS.slice(0, 4); this.ask('Wardrobe', 'All of it washed at some point', l.map((text, i) => ({ text, right: (saved.outfit ?? 0) === i ? 'on you' : '', stay: true, go: () => { saved.outfit = i; keep(); p.foot.dress(); this.clothesAgain(l); } }))); this.robe = true; }
  private robe = false; private clothesAgain(l: string[]) { const b = document.querySelectorAll('.c-box button'); l.forEach((_, i) => { const e = b[i]?.children[1]; if (e) e.textContent = (saved.outfit ?? 0) === i ? 'on you' : ''; }); }
  private plans() { const p = this.p, H = this.house!; this.ask('The house', `You have $${saved.money.toLocaleString('en-US')}`, WORKS.map(([k, text, price]) => ({ text, right: saved.house?.[k] ? 'done' : `$${price.toLocaleString('en-US')}`, off: !!saved.house?.[k] || saved.money < price, go: () => { if (!pay(price)) return; (saved.house ??= {})[k] = 1; keep(); p.black(async () => { H.set(k, 1); await new Promise((r) => setTimeout(r, 500)); }); p.say({ title: text, sub: 'Paid, and nobody asked for a permit', kind: 'record' }); } }))); }
  // ------------------------------------------------------------------ the little radio on the counter
  private tune() { const n = (this.music?.n ?? 0) + 1; this.quiet(); if (n < STATIONS.length) { void this.play(n); this.p.say({ title: STATIONS[n].name, sub: STATIONS[n].song, kind: 'info' }); } }
  private quiet() { const m = this.music; this.music = null; this.house?.set('radio', 0); if (!m) return; try { m.s.stop(); } catch { /* over */ } m.p.disconnect(); }
  private async play(n: number) { const D = this.c.sys.audio?.desk?.(), s = this.spot('radio'); if (!D || !s) return; const b = await D.file(STATIONS[n].file); if (!b || this.music) return; const a = D.c as AudioContext, src = a.createBufferSource(), hi = a.createBiquadFilter(), lo = a.createBiquadFilter(), g = a.createGain(), q = D.pan(1.6, 1.3); src.buffer = b; src.loop = true; /* a loudspeaker the size of a biscuit */ hi.type = 'highpass'; hi.frequency.value = 340; lo.type = 'lowpass'; lo.frequency.value = 3400; g.gain.value = .5 * saved.settings.music ** .8; q.positionX.value = s.x + Math.sin(s.yaw) * .5; q.positionY.value = s.y + 1.1; q.positionZ.value = s.z + Math.cos(s.yaw) * .5; src.connect(hi).connect(lo).connect(g).connect(q).connect(D.world); src.start(0, Date.now() / 1000 % b.duration); this.music = { g, s: src, p: q, n }; this.house?.set('radio', 1); }
  // ------------------------------------------------------------------ every frame
  private jobs: { t: number; f: () => void }[] = []; private later(t: number, f: () => void) { this.jobs.push({ t, f }); }
  update(dt: number) {
    const p = this.p, H = this.house; if (H && !this.set) { this.set = true; this.furnish(H); } this.choice.update(); for (const j of [...this.jobs]) if ((j.t -= dt) < 0) { this.jobs.splice(this.jobs.indexOf(j), 1); j.f(); }
    if (H) { if (this.shut > 0 && (this.shut -= dt) <= 0) H.set('fridge', 0); if (this.robe && !this.choice.up) { this.robe = false; H.set('wardrobe', 0); } }
    this.noTraffic(); if (this.p.here.z > 4300) this.clear(); if (this.waking > 0 && p.fade < .4 && !p.job) { this.waking -= dt; if (this.waking <= 0) { p.foot.rise(); this.later(5.8, () => { p.foot.hold = false; }); } }
    /* where he lives: where he has been driving about for a while */ if ((this.t += dt) > 3) { this.t = 0; if (p.screen === 'drive' && saved.story.begun) { const b = p.here.z > 4300 ? 'keys' : 'city'; if (saved.base !== b) { saved.base = b; keep(); } } }
  }
  /** begun in the Keys? asked once by sys/player.ts */ decide() { this.noTraffic(); this.begins = inKeys(this.c.q) && (this.p.city.known(LOT.x, LOT.z) || this.c.q.get('start') === 'keys'); return this.begins; }
}
