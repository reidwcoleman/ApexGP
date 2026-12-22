// Muddy Sunday: every sound is made here, no files. A crowd that swells, boots, pads, a whistle and a drumline.
export class Sfx {
  ctx?: AudioContext; private out?: GainNode; private crowd?: GainNode; private buf?: AudioBuffer; private drum = 0; private beat = 0; menu = false;
  on = (() => { try { return localStorage.getItem('muddysunday.sound') !== '0'; } catch { return true; } })();
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.on ? 0.4 : 0; const lim = c.createDynamicsCompressor(); this.out.connect(lim).connect(c.destination);
      const n = c.sampleRate * 3, b = (this.buf = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = b; src.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.55; this.crowd = c.createGain(); this.crowd.gain.value = 0.05; src.connect(f).connect(this.crowd).connect(this.out); src.start();
    } catch { /* no audio here */ }
  }
  private beds?: { rain: GainNode; wind: GainNode; wf: BiquadFilterNode };
  /** the weather, all the time: rain hissing on the roofs, wind rising and falling */
  bed(rain: number, wind: number, t: number) {
    if (!this.ctx || !this.out || !this.buf) return; const c = this.ctx;
    if (!this.beds) { const mk = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(); s.buffer = this.buf!; s.loop = true; s.loopStart = Math.random(); const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.out!); s.start(0, Math.random() * 2); return { g, b }; }; const r = mk('highpass', 2400, 0.4), w = mk('bandpass', 260, 1.4); this.beds = { rain: r.g, wind: w.g, wf: w.b }; }
    const now = c.currentTime, gust = Math.max(0, Math.sin(t * 0.9) * Math.sin(t * 0.31 + 1.3)); this.beds.rain.gain.setTargetAtTime(rain * 0.16, now, 0.4); this.beds.wind.gain.setTargetAtTime(Math.min(0.22, Math.abs(wind) * 0.012 * (0.5 + gust)), now, 0.3); this.beds.wf.frequency.setTargetAtTime(220 + gust * 260 + Math.abs(wind) * 6, now, 0.3);
  }
  set(v: boolean) { this.on = v; try { localStorage.setItem('muddysunday.sound', v ? '1' : '0'); } catch { /* */ } if (this.out && this.ctx) this.out.gain.setTargetAtTime(v ? 0.4 : 0, this.ctx.currentTime, 0.03); }
  tone(a: number, b: number, dur: number, type: OscillatorType, vol: number, delay = 0) { if (!this.ctx || !this.out || !this.on) return; const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02); }
  noise(dur: number, f0: number, f1: number, vol: number, delay = 0, q = 0.9) { if (!this.ctx || !this.out || !this.buf || !this.on) return; const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.buf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur + 0.05); }
  /** the crowd rises to `v` and settles */
  cheer(v: number, hold = 1.2) { if (!this.ctx || !this.crowd) return; const g = this.crowd.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.05 + v * 0.42, t, 0.12); g.setTargetAtTime(0.05, t + hold, 0.9); }
  hush(v: number) { if (this.ctx && this.crowd) this.crowd.gain.setTargetAtTime(v, this.ctx.currentTime, 0.5); }
  click() { this.tone(520, 380, 0.05, 'square', 0.09); }
  card() { this.noise(0.09, 2600, 900, 0.3); this.tone(300, 220, 0.05, 'triangle', 0.12); }
  snap() { this.tone(180, 90, 0.08, 'square', 0.18); this.noise(0.1, 900, 300, 0.4); }
  hit(big = false) { this.tone(130, 42, big ? 0.24 : 0.16, 'triangle', big ? 0.7 : 0.45); this.noise(big ? 0.22 : 0.13, 1500, 220, big ? 0.9 : 0.55); }
  boot() { this.tone(210, 55, 0.16, 'sine', 0.7); this.noise(0.07, 2200, 700, 0.5); }
  throw() { this.noise(0.24, 700, 2300, 0.28, 0, 2); }
  catch() { this.noise(0.05, 1900, 1100, 0.7); this.tone(420, 640, 0.09, 'square', 0.1); }
  juke() { this.noise(0.16, 500, 1700, 0.35, 0, 2); }
  thunder() { this.noise(0.18, 1800, 600, 0.6, 0, 0.8); this.noise(2.4, 140, 38, 1, 0.08, 0.6); this.noise(1.2, 90, 40, 0.8, 0.6, 0.5); this.noise(0.6, 420, 90, 0.5, 0.25, 0.7); }
  blaze() { this.noise(0.7, 400, 2600, 0.45, 0, 0.8); [[523, 0], [659, 0.08], [784, 0.16], [1046, 0.24]].forEach(([f, d]) => this.tone(f, f, 0.16, 'square', 0.1, d)); }
  whistle() { for (const [d, l] of [[0, 0.1], [0.13, 0.3]]) { this.tone(2350, 2300, l, 'square', 0.07, d); this.tone(2410, 2470, l, 'square', 0.06, d); } }
  tick() { this.tone(900, 860, 0.05, 'square', 0.12); }
  bad() { this.tone(250, 110, 0.35, 'sawtooth', 0.12); }
  coin() { this.tone(880, 880, 0.07, 'square', 0.1); this.tone(1320, 1320, 0.16, 'square', 0.1, 0.07); }
  /** three brass stabs for a score */
  fanfare() { [[392, 0], [523, 0.13], [659, 0.26], [784, 0.42]].forEach(([f, d], i) => { this.tone(f, f, i === 3 ? 0.5 : 0.12, 'square', 0.12, d); this.tone(f / 2, f / 2, i === 3 ? 0.5 : 0.12, 'sawtooth', 0.08, d); }); }
  horn() { this.tone(196, 190, 0.9, 'sawtooth', 0.2); this.tone(247, 240, 0.9, 'sawtooth', 0.14); }
  /** the drumline that plays over the menus */
  tickMusic(dt: number) {
    if (!this.menu || !this.ctx || !this.on) return; this.drum -= dt; if (this.drum > 0) return; this.drum += 0.145;
    const i = this.beat++ % 32, snare = '1.11.1.11.11.1111.11.1.11.1111.1'[i], bass = '1...1...1..11...1...1...1.1.1111'[i];
    if (bass === '1') this.tone(96, 44, 0.16, 'sine', 0.3); if (snare === '1') this.noise(0.055, 3200, 1500, i % 4 === 0 ? 0.17 : 0.08); if (i % 8 === 6) this.noise(0.11, 7000, 6000, 0.035, 0, 3);
  }
}
