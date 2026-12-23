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
  kill(head: boolean) { this.put(0.34, 0.1, (o, i) => { i.tone(o, 0, 0.16, 1.1, 150, 42); i.tone(o, 0.012, 0.09, 0.42, head ? 1760 : 1175, head ? 1740 : 1160, 'triangle'); i.tone(o, 0.075, 0.13, 0.42, head ? 2637 : 1568, head ? 2620 : 1550, 'triangle'); }); }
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
  warn(p: V3) { this.put(0.55, 0.1, (o, i) => i.tone(o, 0, 0.09, 0.8, 1480, 1480, 'square'), p); }
  /** the helicopter's blades: k 0..1 how near, x -1..1 which side */
  rotor(k: number, x: number) {
    const c = this.i.c; if (!c) return;
    if (!this.chop) { if (k <= 0) return; const s = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); let y = 0; for (let n = 0; n < d.length; n++) { const t = (n / c.sampleRate) * 14 % 1; y += ((Math.random() * 2 - 1) - y) * 0.07; d[n] = (y * 2.6 + Math.sin(n / c.sampleRate * 6.283 * 56) * 0.4) * (0.25 + Math.exp(-t * 6)); } s.buffer = b; s.loop = true; const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = 0; s.connect(g).connect(p).connect(this.i.out); s.start(); this.chop = { g, p }; }
    this.chop.g.gain.setTargetAtTime(k * 0.5, c.currentTime, 0.1); this.chop.p.pan.setTargetAtTime(x, c.currentTime, 0.1);
  }
}
