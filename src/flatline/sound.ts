import { Sound } from '../kickplate/sound.ts';
import { Music } from './music.ts';
import type { V3 } from './space.ts';

/** Kickplate's guns, glass and footsteps (all of it drawn from noise and tones, nothing played from a file), and what this
 *  place needs on top: a heart, a helicopter, and the music. */
interface Inside { c: AudioContext | null; out: GainNode; at(p: V3 | null, gain: number, wet?: number): AudioNode | null; tone(to: AudioNode, t: number, len: number, gain: number, f0: number, f1: number, type?: OscillatorType): void; hiss(to: AudioNode, t: number, len: number, gain: number, type: BiquadFilterType, f: number, q?: number, end?: number): void }
export class Noise extends Sound {
  music: Music | null = null;
  private chop: { g: GainNode; p: StereoPannerNode } | null = null;
  private get i() { return this as unknown as Inside; }
  begin() {
    this.start();
    if (this.music || !this.i.c) return;
    this.music = new Music(this.i.c, this.i.out);
  }
  private put(gain: number, wet: number, f: (o: AudioNode, i: Inside) => void, p: V3 | null = null) { const o = this.i.at(p, gain, wet); if (o) f(o, this.i); }
  heart(k: number) { this.put(0.55 * k, 0.05, (o, i) => { i.tone(o, 0, 0.13, 1.5, 78, 38); i.hiss(o, 0, 0.05, 0.3, 'lowpass', 260); i.tone(o, 0.17, 0.11, 1, 92, 44); }); }
  flesh(p: V3, head: boolean) { this.put(head ? 0.5 : 0.36, 0.05, (o, i) => { i.hiss(o, 0, 0.05, 1, 'lowpass', head ? 2600 : 1300, 0.9, 300); i.tone(o, 0, 0.06, 0.8, head ? 320 : 190, 80); if (head) i.tone(o, 0, 0.11, 0.35, 2350, 2200, 'triangle'); }); void p; }
  /** n: how many in a row: each is a note higher than the last */
  kill(head: boolean, n = 1) { const up = [1, 1, 1.189, 1.335, 1.498, 1.782, 2, 2.378][Math.min(7, n)]; this.put(0.34, 0.1, (o, i) => { i.tone(o, 0, 0.16, 1.1, 150, 42); i.tone(o, 0.012, 0.09, 0.42, (head ? 1047 : 698) * up, (head ? 1040 : 694) * up, 'triangle'); i.tone(o, 0.075, 0.15, 0.42, (head ? 1568 : 1047) * up, (head ? 1560 : 1040) * up, 'triangle'); }); }
  dash() { this.put(0.5, 0.1, (o, i) => { i.hiss(o, 0, 0.22, 0.9, 'bandpass', 500, 0.8, 2600); i.tone(o, 0, 0.16, 0.4, 190, 70); }); }
  slide() { this.put(0.34, 0.1, (o, i) => i.hiss(o, 0, 0.5, 0.8, 'bandpass', 1900, 0.6, 500)); }
  vent(p: V3) { this.put(1.3, 0.4, (o, i) => { i.hiss(o, 0, 0.7, 1, 'bandpass', 420, 0.7, 2600); i.tone(o, 0, 0.35, 0.9, 70, 190); }, p); }
  boot(hit: boolean) { this.put(0.75, 0.15, (o, i) => { i.hiss(o, 0, 0.12, 0.7, 'bandpass', 800, 0.9, 1900); if (hit) { i.tone(o, 0.03, 0.2, 1.7, 170, 40); i.hiss(o, 0.03, 0.08, 1.4, 'lowpass', 1800, 0.8, 260); } }); }
  slow(on: boolean) { this.put(0.5, 0.5, (o, i) => { i.tone(o, 0, 0.8, 0.8, on ? 260 : 60, on ? 42 : 230); i.hiss(o, 0, 0.7, 0.35, 'bandpass', on ? 2600 : 300, 1.2, on ? 200 : 2400); }); }
  stop() { this.put(0.9, 0.7, (o, i) => { i.tone(o, 0, 1.6, 1.3, 62, 24); i.hiss(o, 0, 0.9, 0.5, 'lowpass', 900, 0.7, 60); }); }
  restart() { this.put(1, 0.5, (o, i) => { i.hiss(o, 0, 0.07, 1.3, 'highpass', 2600); i.tone(o, 0, 0.35, 2, 130, 30); i.tone(o, 0.0, 0.2, 0.25, 1900, 300, 'sawtooth'); }); }
  up() { this.put(0.24, 0.35, (o, i) => [349, 523, 698, 1047].forEach((f, k) => i.tone(o, k * 0.07, 0.4, 0.7, f, f, 'triangle'))); }
  wave() { this.put(0.42, 0.8, (o, i) => { i.tone(o, 0, 1.5, 1, 87, 86, 'sawtooth'); i.tone(o, 0, 1.5, 0.6, 130.8, 130, 'sawtooth'); i.hiss(o, 0, 0.4, 0.7, 'lowpass', 2600, 0.7, 200); }); }
  ding(p: V3) { this.put(0.9, 0.4, (o, i) => { i.tone(o, 0, 0.7, 0.6, 880, 876, 'triangle'); i.tone(o, 0.16, 0.9, 0.6, 660, 657, 'triangle'); }, p); }
  splash(v: number) { this.put(0.3 + v * 0.05, 0.3, (o, i) => { i.hiss(o, 0, 0.5, 1, 'bandpass', 1100, 0.6, 400); i.tone(o, 0, 0.12, 0.5, 240, 90); }); }
  hook(hit: boolean) { this.put(0.5, 0.15, (o, i) => { i.hiss(o, 0, 0.13, 0.8, 'bandpass', 2400, 2, 5200); i.tone(o, 0, 0.1, 0.5, 420, 900, 'triangle'); if (hit) { i.tone(o, 0.09, 0.16, 0.5, 1900, 1500, 'triangle'); i.hiss(o, 0.09, 0.04, 0.9, 'highpass', 2600); } }); }
  reel() { this.put(0.22, 0.05, (o, i) => i.tone(o, 0, 0.35, 0.6, 180, 620, 'sawtooth')); }
  shock() { this.put(1, 0.4, (o, i) => { i.hiss(o, 0, 0.05, 1.4, 'highpass', 2400); i.tone(o, 0, 0.32, 2, 150, 32); for (let k = 0; k < 6; k++) i.tone(o, k * 0.028, 0.05, 0.35, 1400 + Math.random() * 2600, 200, 'sawtooth'); i.hiss(o, 0.03, 0.35, 0.5, 'bandpass', 3800, 1.4, 700); }); }
  zap(p: V3) { this.put(0.7, 0.2, (o, i) => { for (let k = 0; k < 4; k++) i.tone(o, k * 0.03, 0.04, 0.45, 1800 + Math.random() * 2200, 300, 'sawtooth'); i.hiss(o, 0, 0.12, 0.7, 'highpass', 3200); }, p); }
  daze(p: V3) { this.put(0.75, 0.2, (o, i) => { i.tone(o, 0, 0.12, 0.6, 880, 1760, 'triangle'); i.tone(o, 0.1, 0.2, 0.5, 1760, 1740, 'triangle'); }, p); }
  slice(hit: boolean) { this.put(0.55, 0.15, (o, i) => { i.hiss(o, 0, 0.15, 1, 'bandpass', 1500, 1.3, 6200); if (hit) { i.hiss(o, 0.05, 0.09, 1.2, 'lowpass', 1900, 0.8, 260); i.tone(o, 0.04, 0.3, 0.22, 3100, 2900, 'triangle'); } }); }
  parry() { this.put(0.6, 0.35, (o, i) => { for (const f of [2093, 3136, 4699]) i.tone(o, 0, 0.35, 0.4, f * (0.98 + Math.random() * 0.04), f * 0.97, 'triangle'); i.hiss(o, 0, 0.03, 1, 'highpass', 5000); }); }
  clang(p: V3, broke: boolean) { this.put(broke ? 1.2 : 0.7, 0.25, (o, i) => { i.tone(o, 0, broke ? 0.5 : 0.14, 0.6, broke ? 320 : 900 + Math.random() * 300, broke ? 260 : 800, 'square'); i.hiss(o, 0, 0.05, 1, 'bandpass', 1800, 1.5); }, p); }
  rocket(p: V3 | null) { this.put(p ? 1.3 : 0.75, 0.4, (o, i) => { i.tone(o, 0, 0.22, 1.5, 120, 40); i.hiss(o, 0, 0.7, 1, 'bandpass', 700, 0.6, 2600); i.hiss(o, 0, 0.06, 1, 'lowpass', 3000); }, p); }
  boost() { this.put(0.36, 0.5, (o, i) => [523, 659, 784, 1047, 1319].forEach((f, k) => { i.tone(o, k * 0.045, 0.3, 0.7, f, f, 'triangle'); i.tone(o, k * 0.045, 0.3, 0.16, f * 2, f * 2, 'sawtooth'); })); }
  thunder(k: number) { this.put(0.5 + k * 0.5, 0.9, (o, i) => { i.hiss(o, 0.25, 0.12, 0.9 * k, 'lowpass', 2600, 0.6, 300); i.hiss(o, 0.3, 2.6, 0.9, 'lowpass', 320, 0.7, 60); i.tone(o, 0.3, 1.8, 0.7, 58, 26); }); }
  done() { this.put(0.34, 0.5, (o, i) => [784, 988, 1175, 1568].forEach((f, k) => i.tone(o, k * 0.09, 0.5, 0.7, f, f, 'triangle'))); }
  private pour: GainNode | null = null;
  /** rain: how much of it can be heard from here */
  rain(k: number) { const c = this.i.c; if (!c) return; if (!this.pour) { if (k <= 0) return; const s = c.createBufferSource(), b = c.createBuffer(2, c.sampleRate * 3, c.sampleRate), f = c.createBiquadFilter(), g = c.createGain(); for (let n = 0; n < 2; n++) { const d = b.getChannelData(n); let y = 0; for (let q = 0; q < d.length; q++) { y += ((Math.random() * 2 - 1) - y) * 0.45; d[q] = y * 0.5 + (Math.random() < 0.0012 ? (Math.random() - 0.5) * 1.6 : 0); } } s.buffer = b; s.loop = true; f.type = 'highpass'; f.frequency.value = 500; g.gain.value = 0; s.connect(f).connect(g).connect(this.i.out); s.start(); this.pour = g; } this.pour.gain.setTargetAtTime(k * 0.16, c.currentTime, 0.25); }
  warn(p: V3) { this.put(0.55, 0.1, (o, i) => i.tone(o, 0, 0.09, 0.8, 1480, 1480, 'square'), p); }
  /** the helicopter's blades: k 0..1 how near, x -1..1 which side */
  rotor(k: number, x: number) {
    const c = this.i.c; if (!c) return;
    if (!this.chop) { if (k <= 0) return; const s = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); let y = 0; for (let n = 0; n < d.length; n++) { const t = (n / c.sampleRate) * 14 % 1; y += ((Math.random() * 2 - 1) - y) * 0.07; d[n] = (y * 2.6 + Math.sin(n / c.sampleRate * 6.283 * 56) * 0.4) * (0.25 + Math.exp(-t * 6)); } s.buffer = b; s.loop = true; const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = 0; s.connect(g).connect(p).connect(this.i.out); s.start(); this.chop = { g, p }; }
    this.chop.g.gain.setTargetAtTime(k * 0.5, c.currentTime, 0.1); this.chop.p.pan.setTargetAtTime(x, c.currentTime, 0.1);
  }
}
