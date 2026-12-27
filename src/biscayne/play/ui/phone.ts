import type { Ctx } from '../../ctx';
import { keep, saved } from '../save';
import { ROOT } from '../../bx';
import { sheet } from './skin';
import type { Handset } from './phone_ui';
/** The driver's phone, the part that is always there: who wrote what, the pale card at the lower right when somebody does, and the keys that raise it (a tap on arrow up, P, up on the pad, a tap on the card).
 *  The phone itself (hand, screen, apps) is play/ui/phone_ui.ts and comes with its pictures at the first use.
 *  `p.phone.message(who, text, { place })` from anywhere */
export interface Place { name: string; x: number; z: number; y?: number; yaw?: number; sub?: string; /** a street sprint that begins there */ sprint?: any }
export interface Line { text: string; me?: boolean; place?: Place; fresh?: boolean }
export interface Thread { who: string; face: string; lines: Line[]; at: number; /** answers to choose from */ say?: { text: string; do?: () => void }[] }
export const WOMEN = ['Nina', 'Camila', 'Zoe', 'Marisol', 'Ava', 'Renata', 'Ines', 'Jade', 'Lucia', 'Talia', 'Odette', 'Paloma'], MEN = ['Mateo', 'Andre', 'Leo', 'Rafael', 'Malik', 'Tomas', 'Julian', 'Dante', 'Omar', 'Nico', 'Elias', 'Bruno'];
/** a small round picture of somebody: the people of this city, photographed in its streets; workshops and the like have a sign */
export function face(who: string) { const f = WOMEN.indexOf(who), m = MEN.indexOf(who), i = f >= 0 ? f : m >= 0 ? m + 12 : -1; return i < 0 ? `<i class="fc sign">${who[0]}</i>` : `<i class="fc" style="background-image:url(${ROOT}ui/phone/faces.webp);background-position:${(i % 6) * 20}% ${Math.floor(i / 6) * 100 / 3}%"></i>`; }
const CSS = `
.fc{display:block;width:1em;height:1em;border-radius:50%;background-size:600% 400%;flex:none} .fc.sign{display:grid;place-items:center;background:#e2602b;color:#fff;font:600 .5em/1 var(--text);font-style:normal}
.d-msg.ph-msg{cursor:pointer;pointer-events:auto;min-width:calc(343 * var(--u))} .d-msg.ph-msg p>i{background:none} .d-msg.ph-msg .fc{width:1em;height:1em;background-color:transparent;background-size:600% 400%;font-size:calc(33 * var(--u))} .d-msg.ph-msg .fc.sign{background:#e2602b} .d-msg.ph-msg>svg{position:absolute;right:calc(100% + 24 * var(--u));bottom:calc(7 * var(--u));width:calc(30 * var(--u));height:calc(30 * var(--u));filter:drop-shadow(0 0 1px #000)}
#ui .bb-touch .tel{left:calc(max(24px,env(safe-area-inset-left)) + 192px);top:max(16px,env(safe-area-inset-top));width:52px;height:52px}
#ui .d-low,#ui .d-tick{transition:opacity .2s} #ui.phone-up .d-low,#ui.phone-up .d-tick{opacity:0;pointer-events:none} #ui.phone-up .d-low *{pointer-events:none}
`;
/** four arrows, the upper one lit: what raises the phone */ const PAD = '<svg viewBox="0 0 30 30"><g fill="#f9f9f9"><path d="M11 2h8v6.500l-4 4-4-4z"/><g opacity=".5"><path d="M11 28h8v-6.500l-4-4-4 4zM2 11v8h6.500l4-4-4-4zM28 11v8h-6.500l-4-4 4-4z"/></g></g></svg>';
export class Phone {
  /** in the hand now */ up = false; threads: Thread[] = []; /** where a card's tap leads */ private to = ''; private card: HTMLElement | null = null; private cardT = 0; private queue: [string, string][] = []; private set: Handset | null = null; private coming = false; private pressed = 0; private steered = -1e9; private byArrows = 0; private wait = 0; private rider: any = null; private asked = 0; private t = 0; private began = 0; private tale = 0; /** lifts of this session, newest first */ log: { who: string; to: string; pay: number; joy: number }[] = []; /** pictures of this session */ shots: string[] = [];
  constructor(public c: Ctx, public p: any, private into: Element) {
    sheet('phone', CSS); const K = p.keys;
    K.first.push((a: string) => { const pad = K.kind === 'pad'; if (a === 'phone') { if (!this.up) this.raise(this.cardT > 0 ? this.to : ''); else if (!pad) this.lower(); return true; } if (!this.up) return false; if (a === 'back') { this.set?.back(); return true; } return a === 'enter' || pad && ['up', 'lights', 'radio', 'time', 'photo'].includes(a); });
    /* arrow up: a short tap raises the phone. Whoever drives with the arrows (they hold them) goes on driving with them and takes P */
    addEventListener('keydown', (e) => { if (p.screen !== 'drive' || e.metaKey || e.ctrlKey) return; if (this.up && this.set && K.taken < 2) { if (this.set.key(e.code, e.repeat)) e.preventDefault(); return; } if (e.repeat) return; if (e.code === 'ArrowUp') this.pressed = performance.now(); else if (/^Arrow/.test(e.code)) this.steered = performance.now(); else if (/^Key[WASD]$/.test(e.code)) this.byArrows = 0; });
    addEventListener('keyup', (e) => { if (e.code !== 'ArrowUp' || !this.pressed) return; const n = performance.now(), held = n - this.pressed; this.pressed = 0; if (held > 260) { if (held > 900) this.byArrows = Math.min(3, this.byArrows + 1); return; } if (!this.up && p.screen === 'drive' && !K.taken && n - this.steered > 2500 && this.byArrows < 1) this.raise(this.cardT > 0 ? this.to : ''); });
    c.on('screen', (e: any) => { if (e.screen !== 'drive') this.lower(); }); c.on('lift', (e: any) => this.lift(e)); c.on('play:photo', (e: any) => { if (e?.blob) { this.shots.unshift(URL.createObjectURL(e.blob)); if (this.shots.length > 24) URL.revokeObjectURL(this.shots.pop()!); } });
  }
  get unread() { let n = 0; for (const t of this.threads) for (const l of t.lines) if (l.fresh) n++; return n; }
  /** what it remembers: wallpaper, cards or silence */ get own(): { wall: number; quiet: boolean } { return ((saved as any).phone ??= { wall: 0, quiet: false }); } keep() { keep(); }
  thread(who: string) { let t = this.threads.find((q) => q.who === who); if (!t) { t = { who, face: face(who), lines: [], at: 0 }; this.threads.push(t); } return t; }
  message(who: string, text: string, o: { place?: Place; say?: Thread['say'] } = {}) {
    const t = this.thread(who); t.lines.push({ text, place: o.place, fresh: true }); if (t.lines.length > 30) t.lines.shift(); t.at = ++this.t; if (o.say) t.say = o.say; this.threads.sort((a, b) => b.at - a.at); if (this.threads.length > 14) this.threads.pop(); this.set?.stale(); if (this.up && this.set?.at === 'messages:' + who) { t.lines.forEach((l) => { l.fresh = false; }); return; } if (!this.own.quiet) this.queue.push([who, text]);
  }
  /** a soft pair of notes when somebody writes, a tick for every step */
  ping(two = true) { const D = this.c.sys.audio?.desk?.(); if (!D) return; if (!two) { D.tick?.(); return; } const a = D.c as AudioContext, now = a.currentTime; for (const [f, at] of [[784, 0], [1174.7, .11]]) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; o.type = 'triangle'; g.gain.setValueAtTime(0, now + at); g.gain.linearRampToValueAtTime(.09, now + at + .006); g.gain.exponentialRampToValueAtTime(.0004, now + at + .5); o.connect(g).connect(D.cabin); o.start(now + at); o.stop(now + at + .55); } }
  /** page: 'messages:Nina', 'lifts' ... or nothing for where it was left */
  raise(page = '') { if (this.up || this.p.screen !== 'drive') return; this.hush(); if (!this.set) { if (this.coming) return; this.coming = true; void import('./phone_ui').then(({ Handset }) => { this.set = new Handset(this, this.into); return this.set.ready; }).then(() => { this.coming = false; this.raise(page); }).catch((e) => { this.coming = false; console.warn('phone:', e); }); return; } this.up = true; this.p.keys.taken = Math.max(this.p.keys.taken, 1); (this.into as HTMLElement).classList.add('phone-up'); this.set.show(page); }
  lower() { if (!this.up) return; this.up = false; if (this.p.keys.taken === 1) this.p.keys.taken = 0; (this.into as HTMLElement).classList.remove('phone-up'); this.set!.hide(); }
  private hush() { this.queue.length = 0; if (this.cardT > 0) { this.cardT = 0; this.card?.remove(); this.card = null; } }
  /** a card stands at the lower right */ get busy() { return this.cardT > 0 || this.up; }
  private lift(e: any) {
    const r = e.ride; if (e.what === 'asked') { this.asked = 1; return; } if (e.what !== 'out' || !r) return; this.log.unshift({ who: r.who, to: r.to.name, pay: e.pay, joy: r.joy }); this.log.length = Math.min(this.log.length, 12); const one = (l: string[]) => l[Math.floor(Math.random() * l.length)];
    const text = r.joy > .9 ? one(['Best driver in Miami. Saving your number.', 'That was perfect. Extra tip for you.', 'Still smiling. Do you drive tomorrow too?']) : r.joy > .55 ? one(['Thanks for the ride!', 'Good drive, thank you.', 'Made it. Thanks!']) : r.joy > .2 ? one(['Well, we got there.', 'Thanks, I guess.', 'I had smoother rides, but ok.']) : one(['My coffee is on your ceiling.', 'Next time I take the bus.', 'I can still feel my knees shaking.']); setTimeout(() => this.message(r.who, text), 7000 + Math.random() * 5000);
  }
  /** now and then somebody has a reason to write: a rider who waits, the workshop, a friend with a race in mind */
  private world(dt: number) {
    const p = this.p, R = p.rides, w = R?.waiting; this.began += dt; if (w && w !== this.rider) { this.rider = w; if (this.asked || this.began > 40 && this.wait <= 0) { this.wait = 260; const s = p.city.street(w.x, w.z, w.y, w.yaw) || p.city.zone(w.x, w.z)?.name || 'the kerb'; const near = p.city.net.near(w.x, w.z, w.y, undefined, 20), st = near ? p.city.net.name(near.lane) : ''; this.message(w.who, this.asked ? `On my way out. I wait on ${st || s}.` : `Hi, can you take me somewhere? I am on ${st || s}.`, { place: { name: st || s, x: w.x, z: w.z, y: w.y, sub: 'Pick up' }, say: [{ text: 'On my way.' }, { text: 'Not now, sorry.' }] }); this.asked = 0; } }
    this.wait -= dt; if (this.tale === 0 && this.began > 26) { this.tale = 1; if ((saved.intro ?? 0) < 6) this.message('Garage', `The ${p.spec.name} is washed and full. The others are here when you want them: tap Garage and I bring them over.`); } else if (this.tale === 1 && this.began > 210 && !p.fun.run && !R?.ride) { this.tale = 2; const l = [...p.fun.sprints].sort((a: any, b: any) => Math.hypot(a.x - p.sim.x, a.z - p.sim.z) - Math.hypot(b.x - p.sim.x, b.z - p.sim.z)), q = l.find((x: any) => !saved.sprints[x.id]) ?? l[0], b = q && saved.sprints[q.id]; if (q) this.message('Rico', b ? `Somebody did ${q.name} faster than your ${b.t.toFixed(1)}. Just saying.` : `${q.name} tonight. To ${q.to.name}, ${q.par} seconds is good. You in?`, { place: { name: q.name, x: q.x, z: q.z, y: q.y, yaw: q.yaw, sub: 'Street sprint', sprint: q }, say: [{ text: 'I am in.' }, { text: 'Another night.' }] }); }
  }
  /** in the driver's seat the hand with the phone is the one from the wheel: it lets go and sinks out of the picture, and comes back afterwards */
  private arm: any = null; private armOf: any = null; private sunk = 0;
  private lend(dt: number) { const seat = this.p.cams.view === 'cockpit', to = this.up && seat ? 1 : 0; if (!to && !this.sunk) return; if (this.armOf !== this.p.view || !this.arm) { if (this.arm) { this.arm.position.y = 0; this.arm.visible = true; } this.arm = null; this.armOf = this.p.view; this.p.view?.group?.traverse?.((o: any) => { if (o.name === 'arm' && o.scale.x < 0) this.arm = o; }); } this.sunk = to > this.sunk ? Math.min(1, this.sunk + dt * 3.4) : Math.max(0, this.sunk - dt * 3.4); const a = this.arm; if (a) { a.position.y = -.42 * this.sunk * this.sunk; a.visible = this.sunk < 1; } }
  update(dt: number) {
    this.lend(dt); const live = this.p.screen === 'drive'; if (live && dt < .099) this.world(dt); if (this.up) { if (!live) this.lower(); else this.set!.update(dt); return; }
    if (this.cardT > 0) this.cardT -= dt; else if (live && this.queue.length && this.p.hud?.message && (this.wait2 -= dt) < 0) { const [who, text] = this.queue.shift()!; this.to = 'messages:' + who; /* the glass shows it (play/ui/drive.ts), with a face, and a tap opens the phone */ this.p.hud.message({ who, text, life: 7.5 }); const l = this.into.querySelectorAll<HTMLElement>('.d-msg'), e = this.card = l[l.length - 1] ?? null; if (e) { e.classList.add('ph-msg'); const i = e.querySelector('i'); if (i) i.innerHTML = face(who); e.insertAdjacentHTML('beforeend', PAD); e.onclick = () => this.raise('messages:' + who); } this.cardT = 7.5; this.wait2 = .8; this.ping(); }
  } private wait2 = 0;
}
