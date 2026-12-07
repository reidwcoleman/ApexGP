// Deep Cut: small synthesized sounds (no files): key ticks, the clock, digging, gem chimes, a thud.
export class Sfx {
  ctx?: AudioContext;
  private out?: GainNode;
  on = localStorage.getItem('deepcut.sound') !== '0';

  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.32;
      this.out.connect(this.ctx.destination);
    } catch { /* no audio */ }
  }
  setOn(v: boolean) { this.on = v; localStorage.setItem('deepcut.sound', v ? '1' : '0'); }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    if (!this.on || !this.ctx || !this.out) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, from: number, to: number, vol: number, q = 1.2, delay = 0) {
    if (!this.on || !this.ctx || !this.out) return;
    const t = this.ctx.currentTime + delay;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / 180));
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.out);
    src.start(t); src.stop(t + dur + 0.02);
  }

  key() { this.tone(1800 + Math.random() * 400, 1200, 0.03, 'square', 0.025); }
  tick(urgent: boolean) { this.tone(urgent ? 1320 : 880, urgent ? 1100 : 760, 0.05, 'triangle', urgent ? 0.12 : 0.06); }
  submit() { this.tone(240, 120, 0.12, 'triangle', 0.25); this.noise(0.12, 900, 300, 0.25); }
  /** the drill going down: longer and lower for a deeper dig */
  dig(seconds: number) {
    this.noise(seconds, 160, 60, 0.55, 0.8);
    this.noise(seconds * 0.8, 1400, 500, 0.12, 2, 0.05);
    for (let i = 0; i < Math.floor(seconds * 7); i++) this.tone(90 + Math.random() * 40, 50, 0.06, 'square', 0.05, i / 7 + Math.random() * 0.05);
  }
  /** found something: brighter chimes the rarer it is (0 = pebble .. 5 = diamond) */
  gem(level: number) {
    if (level === 0) { this.tone(300, 180, 0.18, 'triangle', 0.25); return; }
    const base = [0, 392, 440, 523, 587, 659][level];
    const steps = [1, 1.25, 1.5, 2, 2.5, 3].slice(0, 2 + level);
    steps.forEach((m, i) => { this.tone(base * m, base * m * 1.002, 0.5 + level * 0.08, 'sine', 0.16, i * 0.075); this.tone(base * m * 2, base * m * 2, 0.25, 'triangle', 0.05, i * 0.075 + 0.02); });
    if (level >= 4) this.tone(base * 4, base * 4.2, 0.9, 'sine', 0.06, 0.4);
  }
  /** the line going down: a splash, then the reel ticking out */
  cast(seconds: number) {
    this.noise(0.35, 2400, 400, 0.35, 0.7);
    this.noise(0.5, 600, 150, 0.4, 0.6, 0.12);
    const n = Math.floor(seconds * 14);
    for (let i = 0; i < n; i++) this.tone(2200 + Math.random() * 300, 1800, 0.02, 'square', 0.03, 0.2 + i / 14);
    this.noise(seconds, 300, 120, 0.12, 0.5, 0.2);
  }
  bubble() { this.tone(500 + Math.random() * 400, 1400, 0.08, 'sine', 0.06); }
  whoosh() { this.noise(0.3, 400, 2400, 0.18, 0.8); }
  miss() { this.tone(160, 60, 0.45, 'sawtooth', 0.12); this.noise(0.5, 300, 80, 0.4); }
  buzz() { this.tone(200, 150, 0.25, 'square', 0.1); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.32, 'triangle', 0.14, i * 0.11)); }
  click() { this.tone(660, 520, 0.05, 'triangle', 0.1); }
}
