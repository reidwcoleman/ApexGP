import type { GunId, V3 } from './data.ts';
/** Every sound is made here from tones and noise, the little tune in the menu as well (written for this game). */
export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private mus!: GainNode; private noise!: AudioBuffer; private ear: V3 = { x: 0, y: 0, z: 0 }; private yaw = 0; private n = 0; volume = 0.8; music = 0.5; private playing = false; private beat = 0; private at0 = 0; private timer = 0;
  start() {
    if (this.c) return void this.c.resume();
    const c = (this.c = new AudioContext()), lim = c.createDynamicsCompressor();
    lim.threshold.value = -14; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.18;
    this.out = c.createGain(); this.out.gain.value = this.volume; this.out.connect(lim).connect(c.destination); this.mus = c.createGain(); this.mus.gain.value = this.music * 0.5; this.mus.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (this.playing) this.tune(true);
  }
  set(v: number, m: number) { this.volume = v; this.music = m; if (this.c) { this.out.gain.value = v; this.mus.gain.value = m * 0.5; } }
  listen(p: V3, yaw: number) { this.ear = p; this.yaw = yaw; }
  private to(p: V3 | null, g: number, far = 0.12): AudioNode | null {
    const c = this.c; if (!c || this.n > 40) return null;
    const a = c.createGain(); if (!p) { a.gain.value = g; a.connect(this.out); return a; }
    const x = p.x - this.ear.x, y = p.y - this.ear.y, z = p.z - this.ear.z, d = Math.hypot(x, y, z); if (d > 60) return null;
    a.gain.value = g / (1 + d * far); const s = c.createStereoPanner(), f = c.createBiquadFilter(); s.pan.value = Math.max(-0.85, Math.min(0.85, ((x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) / (Math.hypot(x, z) || 1)) * Math.min(1, d / 3))); f.type = 'lowpass'; f.frequency.value = Math.max(1100, 16000 - d * 330); a.connect(f).connect(s).connect(this.out); return a;
  }
  private hiss(o: AudioNode | null, len: number, g: number, type: BiquadFilterType, f0: number, f1 = f0, q = 0.8, t = 0) { const c = this.c; if (!c || !o) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(), w = c.currentTime + t; s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, w); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), w + len); a.gain.setValueAtTime(g, w); a.gain.exponentialRampToValueAtTime(0.0008, w + len); s.connect(f).connect(a).connect(o); this.n++; s.onended = () => this.n--; s.start(w, Math.random() * 0.8); s.stop(w + len + 0.02); }
  private tone(o: AudioNode | null, len: number, g: number, f0: number, f1 = f0, type: OscillatorType = 'sine', t = 0) { const c = this.c; if (!c || !o) return; const s = c.createOscillator(), a = c.createGain(), w = c.currentTime + t; s.type = type; s.frequency.setValueAtTime(f0, w); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), w + len); a.gain.setValueAtTime(0.0001, w); a.gain.exponentialRampToValueAtTime(g, w + 0.004); a.gain.exponentialRampToValueAtTime(0.0008, w + len); s.connect(a).connect(o); this.n++; s.onended = () => this.n--; s.start(w); s.stop(w + len + 0.02); }
  shot(g: GunId, p: V3 | null) {
    const o = this.to(p, p ? 0.8 : 0.55), v = 0.94 + Math.random() * 0.12;
    if (g === 'spudder') { this.tone(o, 0.12, 0.8, 250 * v, 70); this.hiss(o, 0.09, 0.5, 'bandpass', 900 * v, 400); this.tone(o, 0.03, 0.2, 1500, 700, 'triangle'); }
    else if (g === 'mill') { this.hiss(o, 0.05, 0.75, 'bandpass', 2600 * v, 1700, 2); this.tone(o, 0.045, 0.45, 340 * v, 150, 'triangle'); }
    else if (g === 'popper') { for (let i = 0; i < 6; i++) { this.tone(o, 0.05, 0.5, 700 + Math.random() * 700, 200, 'sine', i * 0.014); } this.tone(o, 0.22, 1, 150, 42); this.hiss(o, 0.2, 0.7, 'lowpass', 3200, 500); }
    else if (g === 'skewer') { this.tone(o, 0.35, 0.6, 720 * v, 190, 'triangle'); this.tone(o, 0.5, 0.25, 1460 * v, 1380, 'sine'); this.hiss(o, 0.16, 0.8, 'highpass', 2200, 900); this.tone(o, 0.12, 0.8, 170, 55); }
    else if (g === 'corker') { this.tone(o, 0.09, 1, 420 * v, 1150 * v); this.tone(o, 0.12, 0.6, 190, 80, 'sine', 0.01); this.hiss(o, 0.22, 0.22, 'highpass', 4200, 6000, 0.7, 0.03); }
    else if (g === 'triple') { this.tone(o, 0.06, 0.8, 380 * v, 130, 'square'); this.tone(o, 0.09, 0.7, 210, 80); this.hiss(o, 0.05, 0.6, 'bandpass', 2000 * v, 1200, 1.5); }
    else if (g === 'jammer') { this.tone(o, 0.26, 1, 210 * v, 58); this.tone(o, 0.1, 0.4, 520, 160, 'triangle'); this.hiss(o, 0.15, 0.4, 'lowpass', 1200, 300); }
    else { this.tone(o, 0.16, 0.55, 520 * v, 260, 'sawtooth'); this.hiss(o, 0.03, 0.5, 'highpass', 3000); }
  }
  boom(p: V3, jam: boolean) { const o = this.to(p, 1.5, 0.07); this.tone(o, 0.5, 1, 130, 30); this.hiss(o, 0.55, 0.9, 'lowpass', jam ? 1500 : 3800, 120); if (jam) { this.hiss(o, 0.3, 0.6, 'bandpass', 700, 260, 3, 0.05); for (let i = 0; i < 4; i++) this.tone(o, 0.07, 0.25, 300 + Math.random() * 300, 120, 'sine', 0.1 + i * 0.05); } }
  tick(p: V3 | null, crown = false) { const o = this.to(p, 0.55); this.tone(o, 0.05, 0.5, crown ? 1900 : 1250, crown ? 1500 : 900, 'triangle'); this.hiss(o, 0.03, 0.4, 'highpass', 3500); if (crown) this.tone(o, 0.18, 0.3, 2500, 2450, 'sine', 0.02); }
  ouch() { const o = this.to(null, 0.6); this.hiss(o, 0.09, 0.7, 'bandpass', 1500, 700, 1.4); this.tone(o, 0.1, 0.5, 300, 150, 'triangle'); }
  crack(p: V3 | null, chick = false) { const o = this.to(p, 1.2); for (let i = 0; i < 5; i++) this.hiss(o, 0.05, 0.9, 'bandpass', 1700 + Math.random() * 2400, 900, 2.5, i * 0.022); this.tone(o, 0.16, 0.6, 300, 90, 'triangle'); if (chick) this.cheep(p, 0.16); else { this.hiss(o, 0.22, 0.6, 'lowpass', 900, 200, 2, 0.09); this.tone(o, 0.14, 0.5, 240, 95, 'sine', 0.1); } }
  cheep(p: V3 | null, t = 0) { const o = this.to(p, 0.5); for (let i = 0; i < 2; i++) this.tone(o, 0.09, 0.4, 2300, 3300, 'sine', t + i * 0.13); }
  cracked() { const o = this.to(null, 0.42); [784, 1047, 1319].forEach((f, i) => this.tone(o, 0.22, 0.5, f, f, 'triangle', i * 0.06)); }
  home() { const o = this.to(null, 0.5); [523, 659, 784, 1047].forEach((f, i) => this.tone(o, 0.25, 0.5, f, f, 'triangle', i * 0.07)); }
  pick(tin: boolean) { const o = this.to(null, 0.45); this.tone(o, 0.12, 0.5, tin ? 620 : 520, tin ? 930 : 790, 'triangle'); if (tin) this.hiss(o, 0.05, 0.4, 'highpass', 4000, 3000, 1, 0.05); }
  jump(p: V3 | null) { this.tone(this.to(p, 0.16), 0.11, 0.6, 260, 480); } land(p: V3 | null, v: number) { const o = this.to(p, Math.min(0.5, v * 0.03)); this.tone(o, 0.09, 0.8, 150, 70); this.hiss(o, 0.05, 0.3, 'lowpass', 900); }
  pad(p: V3 | null) { const o = this.to(p, 0.75); this.tone(o, 0.42, 0.8, 130, 640); this.tone(o, 0.3, 0.3, 260, 1200, 'triangle', 0.03); }
  step(p: V3 | null) { this.hiss(this.to(p, 0.13), 0.04, 0.8, 'lowpass', 700 + Math.random() * 300, 300); }
  spoon(p: V3 | null, hit = false) { const o = this.to(p, 0.7); this.hiss(o, 0.12, 0.35, 'bandpass', 900, 2200, 1); if (hit) this.tone(o, 0.09, 1, 520, 380, 'triangle', 0.05); }
  reload(g: GunId) { const o = this.to(null, 0.35); this.hiss(o, 0.05, 0.6, 'bandpass', 1500, 900, 2); this.tone(o, 0.06, 0.4, 300, 220, 'triangle', 0.12); if (g === 'mill' || g === 'jammer') for (let i = 0; i < 6; i++) this.hiss(o, 0.03, 0.4, 'bandpass', 2400, 1800, 3, 0.25 + i * 0.09); }
  empty() { this.hiss(this.to(null, 0.4), 0.03, 0.7, 'highpass', 2600); } click() { this.tone(this.to(null, 0.25), 0.05, 0.6, 560, 760, 'triangle'); }
  honk(p: V3) { const o = this.to(p, 0.9, 0.05); for (const [t, l] of [[0, 0.22], [0.27, 0.3]]) { this.tone(o, l, 0.5, 330, 270, 'sawtooth', t); this.tone(o, l, 0.35, 495, 400, 'square', t); } }
  over(won: boolean) { const o = this.to(null, 0.5), n = won ? [523, 659, 784, 1047, 784, 1047] : [523, 494, 440, 392]; n.forEach((f, i) => this.tone(o, 0.35, 0.5, f, f, 'triangle', i * (won ? 0.12 : 0.2))); }
  /** the menu's tune: plucked, in eight bars, a little different each time round */
  tune(on: boolean) {
    this.playing = on; clearInterval(this.timer);
    const c = this.c; if (!on || !c) return;
    this.at0 = c.currentTime + 0.1; this.beat = 0;
    const bars = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17], [4, 7, 11, 14], [9, 12, 16, 21], [2, 5, 9, 12], [7, 11, 14, 19]], hz = (n: number) => 196 * 2 ** (n / 12), E = 60 / 104 / 2, walk = [0, 2, 1, 3, 2, 1, 3, 2];
    const pluck = (f: number, w: number, g: number, l = 0.5) => { const s = c.createOscillator(), b = c.createOscillator(), a = c.createGain(); s.type = 'triangle'; b.type = 'sine'; s.frequency.value = f; b.frequency.value = f * 2.01; a.gain.setValueAtTime(0.0001, w); a.gain.exponentialRampToValueAtTime(g, w + 0.006); a.gain.exponentialRampToValueAtTime(0.0006, w + l); s.connect(a); b.connect(a); a.connect(this.mus); s.start(w); b.start(w); s.stop(w + l); b.stop(w + l); };
    let sing = 7;
    this.timer = window.setInterval(() => {
      while (this.at0 + this.beat * E < c.currentTime + 0.35) {
        const k = this.beat % 64, bar = bars[k >> 3], i = k % 8, w = this.at0 + this.beat * E + (i % 2 ? E * 0.14 : 0);
        pluck(hz(bar[walk[i]]), w, 0.13); if (i === 0) pluck(hz(bar[0] - 12), w, 0.24, 0.8); if (i === 4) pluck(hz(bar[2] - 12), w, 0.17, 0.6);
        if ((this.beat >> 6) % 2 && [0, 3, 4, 6].includes(i) && Math.random() < 0.8) { const l = bar.map((q) => q + 12); sing = l.reduce((b, q) => (Math.abs(q - sing) + Math.random() * 5 < Math.abs(b - sing) + Math.random() * 5 ? q : b)); pluck(hz(sing), w, 0.12, 0.7); }
        this.beat++;
      }
    }, 90);
  }
}
