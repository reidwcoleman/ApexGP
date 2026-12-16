import type { Audio } from './audio';

/**
 * Music in the street: whatever is nearest plays, louder as you come up to it, muffled from round the corner. Every note
 * is made here (no recordings): a club's four to the floor, a son montuno for the Calle, a pair of hand drums, a
 * fairground waltz.
 */
type Kind = 'club' | 'latin' | 'busker' | 'fair';
interface Source { x: number; z: number; r: number; hours: [number, number]; kind: Kind }
const TEMPO: Record<Kind, number> = { club: 124, latin: 98, busker: 106, fair: 88 };
const N = (n: number) => 440 * 2 ** ((n - 69) / 12);

export class VenueMusic {
  /** 0..1 through the beat (the lights follow it) */
  beat = 0;
  private bus: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private noise: AudioBuffer | null = null;
  private now: Source | null = null;
  private step = 0;
  private next = 0;

  constructor(private audio: Audio, private list: Source[]) {}

  update(dt: number, P: { x: number; z: number }, hour: number, quiet: number) {
    this.beat = (this.beat + (dt * TEMPO[this.now?.kind ?? 'club']) / 60) % 1;
    const C = this.audio.ctx;
    if (!C) return;
    if (!this.bus) {
      this.bus = C.createGain();
      this.bus.gain.value = 0;
      this.lp = C.createBiquadFilter();
      this.lp.type = 'lowpass';
      this.bus.connect(this.lp).connect(this.audio.out);
      const b = (this.noise = C.createBuffer(1, C.sampleRate * 0.4, C.sampleRate)), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    let best: Source | null = null, bk = 0;
    for (const s of this.list) {
      const a = s.hours[0] % 24, b = s.hours[1] % 24;
      if (!(a < b ? hour >= a && hour < b : hour >= a || hour < b)) continue;
      const k = 1 - Math.hypot(s.x - P.x, s.z - P.z) / s.r;
      if (k > bk) (bk = k), (best = s);
    }
    if (best && best !== this.now) (this.now = best), (this.step = 0), (this.next = C.currentTime + 0.05);
    const g = this.now && best === this.now ? Math.pow(bk, 1.5) * 0.5 * quiet : 0;
    this.bus.gain.setTargetAtTime(g, C.currentTime, 0.25);
    this.lp!.frequency.setTargetAtTime(350 + bk * bk * 14000, C.currentTime, 0.2);
    if (!this.now || g < 0.002) return void (this.next = Math.max(this.next, C.currentTime + 0.05));
    const six = 60 / TEMPO[this.now.kind] / 4;
    if (this.next < C.currentTime) this.next = C.currentTime + 0.02;
    while (this.next < C.currentTime + 0.16) {
      this.play(this.now.kind, this.step, this.next);
      if (this.step % 4 === 0) this.beat = 0;
      this.step++;
      this.next += six;
    }
  }

  private tone(f: number, t: number, len: number, vol: number, type: OscillatorType = 'triangle', to = 0, cut = 0) {
    const C = this.audio.ctx!, o = C.createOscillator(), g = C.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    if (cut) { const b = C.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = cut; o.connect(b).connect(g); } else o.connect(g);
    g.connect(this.bus!);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  private hiss(t: number, len: number, vol: number, f: number, q = 1) {
    const C = this.audio.ctx!, s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain();
    s.buffer = this.noise;
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(b).connect(g).connect(this.bus!);
    s.start(t, 0, len + 0.02);
  }

  private play(kind: Kind, i: number, t: number) {
    const s = i % 16, bar = Math.floor(i / 16);
    if (kind === 'club') {
      const root = [45, 45, 41, 43][Math.floor(bar / 2) % 4];
      if (s % 4 === 0) this.tone(150, t, 0.28, 0.95, 'sine', 42);
      if (s % 8 === 4) this.hiss(t, 0.16, 0.4, 1800, 0.7);
      if (s % 4 === 2) this.hiss(t, 0.06, 0.3, 9000, 0.8);
      if (s % 2 === 0 && s % 4 !== 0) this.tone(N(root - 12), t, 0.16, 0.42, 'sawtooth', 0, 420);
      if ([0, 3, 6, 10, 13].includes(s) && bar % 8 > 1) for (const k of [12, 15, 19]) this.tone(N(root + k), t, 0.2, 0.07, 'sawtooth', 0, 1400 + (bar % 8) * 260);
      if (bar % 16 > 7 && [0, 2, 5, 7, 9, 12, 14].includes(s)) this.tone(N(root + 24 + [0, 3, 7, 10, 12, 7, 3][(s + bar) % 7]), t, 0.14, 0.07, 'square', 0, 2600);
    } else if (kind === 'latin') {
      const ch = [[57, 60, 64], [62, 65, 69], [64, 68, 71], [62, 65, 69]][bar % 4];
      if ([0, 3, 6, 10, 12].includes(s)) this.tone(2500, t, 0.05, 0.25, 'sine'); // the clave
      if ([2, 3, 6, 10, 11, 14].includes(s)) this.tone(s % 3 ? 210 : 320, t, 0.16, 0.34, 'sine', s % 3 ? 160 : 250);
      if ([3, 6, 12].includes(s)) this.tone(N(ch[0] - 24 + (s === 6 ? 7 : 0)), t, 0.36, 0.5, 'triangle');
      // the piano's montuno
      const q = [0, 2, 3, 5, 6, 8, 10, 11, 13, 14].indexOf(s);
      if (q >= 0) { const n = ch[[0, 1, 2, 1, 2, 0, 1, 2, 1, 2][q]] + 12; this.tone(N(n), t, 0.22, 0.13, 'triangle'); this.tone(N(n + 12), t, 0.16, 0.07, 'triangle'); }
      if (s % 2 === 1) this.hiss(t, 0.04, 0.12, 6500, 1.2);
      if (bar % 8 > 3 && [0, 4, 7, 10].includes(s)) this.tone(N(ch[(s + bar) % 3] + 12), t, 0.3, 0.1, 'sawtooth', 0, 1900);
    } else if (kind === 'busker') {
      const hit = 'D..tT.dtD.d.T.tt'[s];
      if (hit === 'D') this.tone(150, t, 0.34, 0.7, 'sine', 92);
      else if (hit === 'T') this.tone(330, t, 0.2, 0.45, 'sine', 270), this.hiss(t, 0.03, 0.2, 3200);
      else if (hit === 'd') this.tone(205, t, 0.18, 0.4, 'sine', 160);
      else if (hit === 't') this.hiss(t, 0.035, 0.16, 2600);
      if (bar % 4 > 1 && s % 4 === 0) { const c = [57, 64, 60, 62][Math.floor(bar / 2) % 4]; for (const k of [0, 7, 12]) this.tone(N(c + k), t + k * 0.002, 0.5, 0.09, 'triangle'); }
    } else {
      // a waltz on a steam organ
      const w = i % 12, b2 = Math.floor(i / 12), root = [60, 60, 65, 67][b2 % 4], tune = [12, 16, 19, 16, 21, 19, 17, 16, 14, 12, 14, 16];
      if (w === 0) this.tone(N(root - 12), t, 0.4, 0.26, 'square', 0, 700);
      if (w === 4 || w === 8) for (const k of [0, 4, 7]) this.tone(N(root + k), t, 0.18, 0.08, 'square', 0, 1500);
      if (w % 2 === 0) this.tone(N(root + tune[(w / 2 + b2 * 5) % 12]), t, 0.24, 0.12, 'square', 0, 2300);
    }
  }
}
