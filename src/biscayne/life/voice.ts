import type { Ctx } from '../ctx';
/** What the street shouts, and the siren of a hurrying police car: made on the spot, no recordings. The mixing desk belongs to sys/audio.ts (`ctx.sys.audio.desk()`).
 *  A voice = a buzz with the falling and rising tone of a call, sent through three resonances (the mouth) that glide from one vowel to the next, and a little breath. */
interface Desk { c: AudioContext; world: AudioNode; noise: AudioBuffer; spot(x: number, y: number, z: number, ref?: number): GainNode; pan(ref: number, roll: number): PannerNode }
const R = Math.random;
/** [tone at the start, the top, the end; seconds; the vowels as pairs of resonances] */
const CALLS: Record<string, { f: [number, number, number]; len: number; v: [number, number, number][]; loud: number }[]> = {
  danger: [{ f: [1.1, 1.75, 1.2], len: .34, v: [[560, 1750, 2600], [380, 2150, 2800]], loud: .9 }, { f: [1.3, 2.0, 1.5], len: .42, v: [[420, 900, 2400], [760, 1150, 2500]], loud: 1 }, { f: [1.5, 2.1, 1.7], len: .3, v: [[780, 1300, 2600], [700, 1200, 2500]], loud: 1 }],
  fear: [{ f: [1.7, 2.6, 2.0], len: .55, v: [[820, 1350, 2700], [760, 1250, 2600]], loud: 1 }], hit: [{ f: [1.4, 1.5, .9], len: .28, v: [[700, 1150, 2500], [500, 950, 2400]], loud: 1.1 }],
  angry: [{ f: [1.2, 1.7, 1.0], len: .44, v: [[600, 1800, 2600], [400, 2050, 2700]], loud: 1 }, { f: [1.3, 1.6, 1.1], len: .5, v: [[480, 950, 2400], [720, 1200, 2500]], loud: 1 }], cheer: [{ f: [1.2, 2.3, 1.9], len: .7, v: [[340, 780, 2300], [320, 700, 2300]], loud: .9 }, { f: [1.4, 2.0, 1.7], len: .6, v: [[500, 1700, 2500], [760, 1300, 2600]], loud: .85 }],
};
export class Voices {
  private last = 0; private siren: { o: OscillatorNode; l: OscillatorNode; g: GainNode; p: PannerNode } | null = null;
  constructor(private c: Ctx) { c.on('shout', (e) => this.shout(e)); c.on('siren', (e) => this.wail(e)); }
  private desk(): Desk | null { const d = this.c.sys.audio?.desk?.(); return d && d.c.state === 'running' ? d : null; }
  private shout(e: { x: number; y: number; z: number; female: boolean; why: string }) {
    const d = this.desk(), cam = this.c.camera.position; if (!d || !(Math.hypot(e.x - cam.x, e.y - cam.y, e.z - cam.z) < 55)) return; const c = d.c, t = c.currentTime + .02 + R() * .12; if (t - this.last < .16) return; this.last = t; const L = CALLS[e.why] ?? CALLS.danger, k = L[Math.floor(R() * L.length)], base = (e.female ? 205 : 118) * (.88 + R() * .28), size = e.female ? 1.14 : 1, len = k.len * (.85 + R() * .4), out = d.spot(e.x, e.y, e.z, 6);
    const o = c.createOscillator(), g = c.createGain(), n = c.createBufferSource(), ng = c.createGain(), mix = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base * k.f[0], t); o.frequency.linearRampToValueAtTime(base * k.f[1], t + len * .35); o.frequency.linearRampToValueAtTime(base * k.f[2], t + len); n.buffer = d.noise; ng.gain.value = .10; n.connect(ng).connect(mix); o.connect(mix); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k.loud * .8, t + .035); g.gain.setValueAtTime(k.loud * .8, t + len * .6); g.gain.exponentialRampToValueAtTime(.001, t + len + .07);
    [0, 1, 2].forEach((i) => { const f = c.createBiquadFilter(), a = c.createGain(); f.type = 'bandpass'; f.Q.value = [5, 9, 11][i]; f.frequency.setValueAtTime(k.v[0][i] * size, t); f.frequency.linearRampToValueAtTime(k.v[1][i] * size, t + len * .75); a.gain.value = [1.5, .9, .45][i]; mix.connect(f).connect(a).connect(g); }); g.connect(out); o.start(t); o.stop(t + len + .1); n.start(t, R() * 1.5, len + .1);
  }
  private wail(e: { on: boolean; x: number; y: number; z: number; v?: number }) {
    const d = this.desk(); if (!e.on || !d) { const s = this.siren; if (s) { this.siren = null; const t = s.o.context.currentTime; s.g.gain.setTargetAtTime(0, t, .25); setTimeout(() => { s.o.stop(); s.l.stop(); s.p.disconnect(); }, 1500); } return; } const c = d.c;
    if (!this.siren) { const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain(), p = d.pan(14, 1); o.type = 'square'; o.frequency.value = 1020; l.type = 'triangle'; l.frequency.value = .22; lg.gain.value = 430; l.connect(lg).connect(o.frequency); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = .8; g.gain.value = 0; g.gain.setTargetAtTime(.34, c.currentTime, .3); o.connect(f).connect(g).connect(p).connect(d.world); o.start(); l.start(); this.siren = { o, l, g, p }; }
    const p = this.siren.p, t = c.currentTime; p.positionX.setTargetAtTime(e.x, t, .03); p.positionY.setTargetAtTime(e.y, t, .03); p.positionZ.setTargetAtTime(e.z, t, .03);
  }
}
