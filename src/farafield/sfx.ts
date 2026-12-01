// Far Afield: tiny synthesized sounds (no files): pin drop, guess whoosh, score count, fanfare.
export class Sfx {
  ctx?: AudioContext;
  private out?: GainNode;
  on = localStorage.getItem('farafield.sound') !== '0';

  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.35;
      this.out.connect(this.ctx.destination);
    } catch { /* no audio */ }
  }
  setOn(v: boolean) { this.on = v; localStorage.setItem('farafield.sound', v ? '1' : '0'); }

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
  private noise(dur: number, from: number, to: number, vol: number) {
    if (!this.on || !this.ctx || !this.out) return;
    const t = this.ctx.currentTime;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.out);
    src.start(t);
  }

  pin() { this.tone(900, 420, 0.12, 'triangle', 0.5); this.tone(1400, 1300, 0.05, 'sine', 0.15, 0.02); }
  click() { this.tone(660, 520, 0.06, 'triangle', 0.25); }
  guess() { this.noise(0.45, 400, 2600, 0.5); }
  tick(i: number) { this.tone(700 + i * 40, 700 + i * 40, 0.035, 'square', 0.06); }
  reveal(points: number) {
    const good = points >= 4000, ok = points >= 2000;
    const notes = good ? [523, 659, 784, 1047] : ok ? [523, 659, 784] : [392, 349];
    notes.forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.32, i * 0.09));
  }
  fanfare() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f * 1.002, 0.35, 'triangle', 0.3, i * 0.11)); }
  step() { this.noise(0.18, 300, 900, 0.18); this.tone(180, 120, 0.08, 'sine', 0.2); }
  stamp() { this.noise(0.09, 900, 300, 0.6); this.tone(140, 70, 0.12, 'sine', 0.5); [784, 1047].forEach((f, i) => this.tone(f, f, 0.18, 'triangle', 0.22, 0.12 + i * 0.08)); }
  hit(good: boolean) { this.noise(0.25, good ? 2200 : 500, good ? 400 : 150, 0.5); this.tone(good ? 520 : 200, good ? 260 : 90, 0.25, 'square', 0.12); }
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, f * 0.97, 0.3, 'triangle', 0.28, i * 0.16)); }
  warn() { this.tone(880, 880, 0.08, 'square', 0.12); }
}
