/**
 * The music: eight bars in F minor, made here out of oscillators and noise the first time it is wanted. Each part is drawn
 * once and goes round by itself; how many of them are heard follows the pulse. In bullet time all of them slow down like
 * a tape held by the thumb. When the heart stops there is only the tone.
 */
const BPM = 128, BEAT = 60 / BPM, BARS = 8, LEN = BARS * 4 * BEAT;
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
type Part = 'pad' | 'kick' | 'bass' | 'hats' | 'arp' | 'stab';
const PARTS: Part[] = ['pad', 'kick', 'bass', 'hats', 'arp', 'stab'];
/** the root of each bar, and its chord */
const ROOTS = [29, 29, 25, 27, 29, 29, 32, 31], CHORDS = [[53, 56, 60], [53, 56, 60], [53, 56, 61], [51, 55, 58], [53, 56, 60], [53, 58, 61], [51, 56, 60], [52, 55, 60]];

export class Music {
  private readonly g = new Map<Part, GainNode>(); private readonly src: AudioBufferSourceNode[] = [];
  private bus!: GainNode; private tone_!: GainNode; private f!: BiquadFilterNode;
  private rate = 1; private pos = 0; ready = false; volume = 0.55;
  private readonly c: AudioContext;
  constructor(c: AudioContext, out: AudioNode) {
    this.c = c;
    this.bus = c.createGain(); this.bus.gain.value = 0;
    this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 18000; this.f.Q.value = 0.8;
    this.bus.connect(this.f).connect(out);
    this.tone_ = c.createGain(); this.tone_.gain.value = 0; const o = c.createOscillator(); o.frequency.value = 988; o.connect(this.tone_).connect(out); o.start();
    void this.make();
  }
  private async make() {
    const bufs = await Promise.all(PARTS.map((p) => this.draw(p))), at = this.c.currentTime + 0.08;
    PARTS.forEach((p, i) => { const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = bufs[i]; s.loop = true; s.loopEnd = LEN; g.gain.value = 0; s.connect(g).connect(this.bus); s.start(at); this.g.set(p, g); this.src.push(s); });
    this.pos = 0; this.ready = true;
  }
  private async draw(p: Part): Promise<AudioBuffer> {
    const R = Math.min(44100, this.c.sampleRate), c = new OfflineAudioContext(p === 'kick' || p === 'bass' ? 1 : 2, Math.ceil(LEN * R), R), out = c.createGain(); out.connect(c.destination);
    const noise = c.createBuffer(1, R, R), nd = noise.getChannelData(0); for (let i = 0; i < R; i++) nd[i] = Math.random() * 2 - 1;
    const env = (g: AudioParam, t: number, v: number, a: number, d: number) => { g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(v, t + a); g.exponentialRampToValueAtTime(0.0001, t + a + d); };
    const osc = (type: OscillatorType, f: number, t: number, len: number, to: AudioNode, det = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(to); o.start(t); o.stop(t + len); return o; };
    const hiss = (t: number, len: number, v: number, type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; env(g.gain, t, v, 0.001, len); s.connect(b).connect(g).connect(to); s.start(t, Math.random() * 0.5, len + 0.05); };
    const T = (bar: number, six: number) => (bar * 16 + six) * BEAT / 4;
    // (everything but the kick ducks under it)
    const duck = c.createGain(); duck.connect(out); if (p !== 'kick') for (let b = 0; b < BARS * 4; b++) { const t = b * BEAT; duck.gain.setValueAtTime(p === 'bass' ? 0.12 : 0.4, t); duck.gain.linearRampToValueAtTime(1, t + BEAT * 0.62); }
    const pan = (v: number) => { const q = c.createStereoPanner(); q.pan.value = v; q.connect(duck); return q; };
    for (let b = 0; b < BARS; b++) {
      if (p === 'kick') for (let k = 0; k < 4; k++) { const t = T(b, k * 4), g = c.createGain(); env(g.gain, t, 1, 0.001, 0.3); g.connect(out); const o = osc('sine', 165, t, 0.34, g); o.frequency.exponentialRampToValueAtTime(46, t + 0.075); hiss(t, 0.012, 0.35, 'highpass', 2600, 0.7, out); if (b % 4 === 3 && k === 3) { const t2 = T(b, 14), g2 = c.createGain(); env(g2.gain, t2, 0.75, 0.001, 0.16); g2.connect(out); osc('sine', 150, t2, 0.2, g2).frequency.exponentialRampToValueAtTime(50, t2 + 0.06); } }
      if (p === 'bass') for (let k = 0; k < 16; k++) { if (k % 4 === 0) continue; const t = T(b, k), f = c.createBiquadFilter(), g = c.createGain(), hi = [3, 11].includes(k) ? 12 : k === 14 ? 7 : 0; f.type = 'lowpass'; f.Q.value = 7; f.frequency.setValueAtTime(k % 4 === 2 ? 1500 : 800, t); f.frequency.exponentialRampToValueAtTime(110, t + 0.13); env(g.gain, t, 0.55, 0.003, 0.14); f.connect(g).connect(duck); osc('sawtooth', hz(ROOTS[b] + 12 + hi), t, 0.18, f); osc('square', hz(ROOTS[b] + hi), t, 0.18, f, 6); }
      if (p === 'hats') { for (let k = 0; k < 16; k++) hiss(T(b, k), k % 4 === 2 ? 0.13 : 0.03, k % 4 === 2 ? 0.34 : 0.1 + (k % 3 === 0 ? 0.07 : 0), 'highpass', 8200, 0.7, pan(k % 2 ? 0.25 : -0.15)); for (const k of [4, 12]) { for (let q = 0; q < 3; q++) hiss(T(b, k) + q * 0.011, 0.02, 0.35, 'bandpass', 1500, 0.9, duck); hiss(T(b, k) + 0.03, 0.17, 0.5, 'bandpass', 1700, 0.7, duck); } if (b % 2) for (const k of [7, 10]) hiss(T(b, k), 0.05, 0.2, 'bandpass', 3400, 5, pan(0.5)); }
      if (p === 'pad') CHORDS[b].concat(CHORDS[b][0] - 12).forEach((n, i) => { const t = T(b, 0), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(1150, t + BEAT * 2); f.frequency.linearRampToValueAtTime(420, t + BEAT * 4); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085, t + 0.25); g.gain.setValueAtTime(0.085, t + BEAT * 3.6); g.gain.linearRampToValueAtTime(0.0001, t + BEAT * 4.05); f.connect(g).connect(pan((i - 1.5) * 0.4)); for (const d of [-9, 8]) osc('sawtooth', hz(n), t, BEAT * 4.1, f, d); });
      if (p === 'arp') { const n = [...CHORDS[b], CHORDS[b][0] + 12, CHORDS[b][1] + 12]; [0, 3, 6, 8, 10, 11, 14].forEach((k, i) => { for (let e = 0; e < 3; e++) { const t = T(b, k) + e * BEAT * 0.75; if (t > LEN - 0.3) continue; const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 9; f.frequency.setValueAtTime(3600 - e * 1000, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.16); env(g.gain, t, 0.17 * 0.42 ** e, 0.002, 0.2); f.connect(g).connect(pan(e ? (e % 2 ? 0.7 : -0.7) : (i % 2 ? 0.2 : -0.2))); osc('square', hz(n[(i * 2 + b) % 5] + 12), t, 0.24, f); osc('sawtooth', hz(n[(i * 2 + b) % 5] + 12), t, 0.24, f, 9); } }); }
      if (p === 'stab') { for (const k of b % 2 ? [0, 3, 6, 11] : [0, 6, 10]) for (const n of [CHORDS[b][0], CHORDS[b][1], CHORDS[b][2], CHORDS[b][0] + 12]) for (const d of [-14, 0, 13]) { const t = T(b, k), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.2); env(g.gain, t, 0.06, 0.002, 0.19); f.connect(g).connect(pan(d / 22)); osc('sawtooth', hz(n), t, 0.24, f, d); } }
    }
    return c.startRendering();
  }
  /** level 0..5: how much of it is playing. returns how hard the beat is hitting just now, 0..1 */
  update(dt: number, s: { level: number; pace: number; stop: boolean; dull: number; quiet: number }): number {
    if (!this.ready) return 0;
    const t = this.c.currentTime, l = s.level, want: Record<Part, number> = { pad: 0.5, kick: l >= 1 ? 0.8 : 0, bass: l >= 1 ? 0.6 : 0, hats: l >= 2 ? 1.25 : 0, arp: l >= 3 ? 0.85 : 0, stab: l >= 4 ? 2.4 : 0 };
    for (const [p, g] of this.g) g.gain.setTargetAtTime(want[p], t, want[p] > g.gain.value ? 0.06 : 0.5);
    this.bus.gain.setTargetAtTime(s.stop ? 0.05 : this.volume * s.quiet, t, s.stop ? 0.05 : 0.12);
    this.tone_.gain.setTargetAtTime(s.stop ? 0.055 : 0, t, 0.02);
    this.f.frequency.setTargetAtTime(18000 * 0.035 ** Math.min(1, s.dull), t, 0.1);
    this.rate += (s.pace - this.rate) * (1 - Math.exp(-dt * 7));
    for (const q of this.src) q.playbackRate.value = this.rate;
    this.pos += dt * this.rate;
    return l >= 1 && !s.stop ? Math.exp(-((this.pos / BEAT) % 1) * 4.5) : 0;
  }
}
