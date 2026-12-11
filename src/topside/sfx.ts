// Topside: small synthesized sounds (no files).
export class Sfx {
  ctx?: AudioContext;
  private out?: GainNode;
  on = localStorage.getItem('topside.sound') !== '0';

  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.3;
      this.out.connect(this.ctx.destination);
    } catch { /* no audio */ }
  }
  setOn(v: boolean) { this.on = v; try { localStorage.setItem('topside.sound', v ? '1' : '0'); } catch { /* */ } }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    if (!this.on || !this.ctx || !this.out) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, from: number, to: number, vol: number, q = 1, delay = 0) {
    if (!this.on || !this.ctx || !this.out) return;
    const t = this.ctx.currentTime + delay;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.out);
    src.start(t);
  }

  jump() { this.tone(330, 620, 0.12, 'square', 0.06); }
  land() { this.noise(0.08, 400, 120, 0.18, 0.8); }
  bounce() { this.tone(180, 900, 0.28, 'sine', 0.2); this.tone(240, 1200, 0.2, 'triangle', 0.08, 0.03); }
  zap() { this.tone(900, 120, 0.3, 'sawtooth', 0.12); this.noise(0.25, 3000, 600, 0.12, 2); }
  crumble() { this.noise(0.35, 900, 200, 0.2, 0.6); }
  fall() { this.tone(700, 140, 0.7, 'triangle', 0.1); }
  thud() { this.noise(0.25, 200, 60, 0.4, 0.7); this.tone(90, 40, 0.3, 'sine', 0.3); }
  summit() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.12, i * 0.08)); }
  beep(hi = false) { this.tone(hi ? 1046 : 523, hi ? 1046 : 523, hi ? 0.4 : 0.15, 'square', 0.08); }
  click() { this.tone(800, 600, 0.05, 'triangle', 0.08); }
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.26, 'triangle', 0.13, i * 0.11)); }
  lose() { [392, 349, 330, 262].forEach((f, i) => this.tone(f, f * 0.98, 0.3, 'triangle', 0.1, i * 0.16)); }
}
