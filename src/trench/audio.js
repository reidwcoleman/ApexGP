// All sound is synthesized: blaster shots, explosions, jetpack, Pip, footsteps, wind,
// and an adaptive original score (drone + frame drums + a reedy flute theme, combat layer on top).
export class Audio {
  constructor() {
    this.ctx = null;
    this.intensity = 0; // 0 explore .. 1 combat
    this.bossMode = false;
  }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = C.createGain(); this.master.gain.value = 0.8;
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(C.destination);
    this.sfx = C.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.musicBus = C.createGain(); this.musicBus.gain.value = 0.42; this.musicBus.connect(this.master);
    // reverb for music + distant shots
    this.verb = C.createConvolver(); this.verb.buffer = this._impulse(2.6);
    this.verbIn = C.createGain(); this.verbIn.gain.value = 0.35;
    this.verbIn.connect(this.verb).connect(this.master);
    this.noise = this._noiseBuf(2);
    // wind bed
    this.wind = this._loopNoise(380, 0.06, 'lowpass');
    // jetpack loop
    this.jet = this._loopNoise(900, 0, 'bandpass', 1.2);
    this._musicInit();
  }
  _noiseBuf(sec) {
    const C = this.ctx, b = C.createBuffer(1, C.sampleRate * sec, C.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _impulse(sec) {
    const C = this.ctx, n = C.sampleRate * sec, b = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    return b;
  }
  _loopNoise(freq, gain, type, Q = 0.7) {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = Q;
    const g = C.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(this.sfx); s.start();
    return { f, g };
  }
  _env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  _pan(x) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, x)); return p; }

  // dist: metres from listener, pan: -1..1
  blaster(kind = 'player', dist = 0, pan = 0) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const vol = Math.min(1, 6 / (dist + 6)) * (kind === 'player' ? 0.5 : 0.42);
    if (vol < 0.02) return;
    const out = C.createGain(); out.gain.value = vol;
    const p = this._pan(pan); out.connect(p).connect(this.sfx);
    if (dist > 15) { const s = C.createGain(); s.gain.value = 0.5; out.connect(s).connect(this.verbIn); }
    const f0 = kind === 'player' ? 1900 : kind === 'heavy' ? 700 : 1300;
    for (const [type, det] of [['sawtooth', 0], ['square', 7]]) {
      const o = C.createOscillator(); o.type = type; o.detune.value = det * 10;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.09, t + 0.22);
      const g = C.createGain(); this._env(g, t, 0.004, 0.5, 0.22);
      const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 5200;
      o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 0.3);
    }
    const n = C.createBufferSource(); n.buffer = this.noise;
    const nf = C.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 2500;
    const ng = C.createGain(); this._env(ng, t, 0.002, 0.6, 0.05);
    n.connect(nf).connect(ng).connect(out); n.start(t, Math.random()); n.stop(t + 0.1);
  }
  hit(kind = 'armor', vol = 0.5) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const n = C.createBufferSource(); n.buffer = this.noise;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 'armor' ? 3200 : 900; f.Q.value = 3;
    const g = C.createGain(); this._env(g, t, 0.002, vol, kind === 'armor' ? 0.12 : 0.2);
    n.connect(f).connect(g).connect(this.sfx); n.start(t, Math.random()); n.stop(t + 0.3);
    if (kind === 'armor') {
      const o = C.createOscillator(); o.type = 'triangle'; o.frequency.value = 2400 + Math.random() * 800;
      const og = C.createGain(); this._env(og, t, 0.001, vol * 0.25, 0.18);
      o.connect(og).connect(this.sfx); o.start(t); o.stop(t + 0.25);
    }
  }
  explosion(dist = 0, size = 1) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const vol = Math.min(1.2, 14 / (dist + 10)) * size;
    const n = C.createBufferSource(); n.buffer = this.noise;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(90, t + 1.6);
    const g = C.createGain(); this._env(g, t, 0.005, vol, 1.8);
    n.connect(f).connect(g).connect(this.sfx); n.start(t); n.stop(t + 2);
    const s = C.createGain(); s.gain.value = 0.6; g.connect(s).connect(this.verbIn);
    const o = C.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.8);
    const og = C.createGain(); this._env(og, t, 0.005, vol * 0.9, 0.9);
    o.connect(og).connect(this.sfx); o.start(t); o.stop(t + 1);
  }
  whoosh(dur = 0.6, f0 = 400, f1 = 2400, vol = 0.3) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const n = C.createBufferSource(); n.buffer = this.noise;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = C.createGain(); this._env(g, t, dur * 0.4, vol, dur * 0.6);
    n.connect(f).connect(g).connect(this.sfx); n.start(t, Math.random()); n.stop(t + dur + 0.1);
  }
  pulse() {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    this.whoosh(0.5, 200, 3000, 0.45);
    for (const [fr, d] of [[523.25, 0], [659.25, 0.03], [783.99, 0.06], [1046.5, 0.09]]) {
      const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(fr * 0.5, t + d); o.frequency.exponentialRampToValueAtTime(fr, t + d + 0.25);
      const g = C.createGain(); this._env(g, t + d, 0.05, 0.12, 1.2);
      o.connect(g).connect(this.sfx); g.connect(this.verbIn); o.start(t + d); o.stop(t + d + 1.4);
    }
    const o = C.createOscillator(); o.frequency.setValueAtTime(60, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    const g = C.createGain(); this._env(g, t, 0.01, 0.8, 0.4); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.5);
  }
  pip(kind = 'coo') {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const notes = kind === 'happy' ? [880, 1175, 1480] : kind === 'worry' ? [990, 740] : [740, 990];
    notes.forEach((fr, i) => {
      const o = C.createOscillator(); o.type = 'sine';
      const tt = t + i * 0.09;
      o.frequency.setValueAtTime(fr, tt); o.frequency.exponentialRampToValueAtTime(fr * 1.15, tt + 0.07);
      const v = C.createOscillator(); v.frequency.value = 28; const vg = C.createGain(); vg.gain.value = 18; v.connect(vg).connect(o.frequency);
      const g = C.createGain(); this._env(g, tt, 0.01, 0.12, 0.12);
      o.connect(g).connect(this.sfx); o.start(tt); o.stop(tt + 0.2); v.start(tt); v.stop(tt + 0.2);
    });
  }
  rocket() { this.whoosh(0.9, 300, 1500, 0.25); }
  step(vol = 0.08) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const n = C.createBufferSource(); n.buffer = this.noise;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700 + Math.random() * 300;
    const g = C.createGain(); this._env(g, t, 0.005, vol, 0.09);
    n.connect(f).connect(g).connect(this.sfx); n.start(t, Math.random()); n.stop(t + 0.15);
  }
  clank(vol = 0.5) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const o = C.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.3);
    const g = C.createGain(); this._env(g, t, 0.003, vol, 0.4); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.5);
    this.hit('armor', vol * 0.4);
  }
  ui() { if (!this.ctx) return; const C = this.ctx, t = C.currentTime; const o = C.createOscillator(); o.frequency.value = 1320; const g = C.createGain(); this._env(g, t, 0.003, 0.08, 0.08); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.1); }
  setJet(on) { if (!this.ctx) return; this.jet.g.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.05); }
  setWind(v) { if (!this.ctx) return; this.wind.g.gain.setTargetAtTime(v, this.ctx.currentTime, 0.5); }

  // ------------------------------------------------------------- score
  _musicInit() {
    const C = this.ctx;
    this.bpm = 84;
    this.step16 = 0;
    this.nextT = C.currentTime + 0.2;
    this.layers = { drone: C.createGain(), drums: C.createGain(), flute: C.createGain(), combat: C.createGain() };
    for (const g of Object.values(this.layers)) { g.gain.value = 0; g.connect(this.musicBus); }
    this.layers.flute.connect(this.verbIn);
    // drone: two detuned saws through a slow filter on D
    const df = C.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 320; df.Q.value = 2;
    const lfo = C.createOscillator(); lfo.frequency.value = 0.07; const lg = C.createGain(); lg.gain.value = 160; lfo.connect(lg).connect(df.frequency); lfo.start();
    this.droneOsc = [];
    for (const [f, d] of [[73.42, -7], [73.42, 6], [110, 3], [36.71, 0]]) {
      const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(df); o.start();
      this.droneOsc.push(o);
    }
    df.connect(this.layers.drone);
    this.musicOn = false;
    this.section = 0;
    // original theme, D phrygian-dominant flavour. [semitones above D4 or null, length in 16ths]
    this.theme = [
      [0, 4], [1, 2], [4, 6], [3, 2], [1, 2], [0, 6], [null, 2], [7, 4], [8, 2], [7, 2], [4, 4], [3, 2], [1, 2], [0, 8], [null, 4],
      [-5, 2], [0, 2], [4, 4], [7, 6], [8, 2], [10, 4], [8, 2], [7, 2], [4, 4], [1, 2], [0, 10], [null, 6],
    ];
    this.themeLen = this.theme.reduce((s, n) => s + n[1], 0);
    this.ostinato = [0, 0, 12, 0, 1, 0, 12, 0, 0, 0, 12, 0, 3, 1, 12, 0];
  }
  music(on, mode = 'explore') {
    if (!this.ctx) return;
    this.musicOn = on;
    this.mode = mode;
    const t = this.ctx.currentTime;
    for (const [k, g] of Object.entries(this.layers)) g.gain.setTargetAtTime(on ? (k === 'combat' ? 0 : k === 'drone' ? 0.25 : 0.0) : 0, t, 1.2);
  }
  update(dt) {
    if (!this.ctx || !this.musicOn) return;
    const C = this.ctx;
    const t = C.currentTime;
    const I = this.intensity;
    const L = this.layers;
    const calm = this.mode === 'calm';
    L.drone.gain.setTargetAtTime(0.22 + 0.1 * I, t, 0.8);
    L.drums.gain.setTargetAtTime(calm ? 0 : 0.25 + 0.55 * I, t, 0.8);
    L.flute.gain.setTargetAtTime(calm ? 0.4 : 0.38 * (1 - 0.5 * I), t, 1.5);
    L.combat.gain.setTargetAtTime(calm ? 0 : 0.5 * I + (this.bossMode ? 0.25 : 0), t, 0.6);
    const s16 = 60 / this.bpm / 4;
    while (this.nextT < t + 0.15) {
      this._tick(this.step16, this.nextT, s16);
      this.step16++;
      this.nextT += s16;
    }
  }
  _tick(i, t, s16) {
    const C = this.ctx, bar = i % 16;
    // frame drums: low boom on 1 and the "and" of 3, slaps on 2/4
    if (bar === 0 || bar === 10 || (this.intensity > 0.5 && bar === 6)) this._drum(t, 70, 0.9);
    if (bar === 4 || bar === 12) this._slap(t, 0.35);
    if (this.intensity > 0.3 && (bar % 2 === 1)) this._slap(t, 0.08);
    // combat ostinato: low pulsing strings on 8ths
    if (bar % 2 === 0) {
      const n = this.ostinato[bar];
      this._pluck(t, 73.42 * Math.pow(2, (n - 12) / 12) * 2, s16 * 1.8, this.layers.combat);
    }
    // flute theme
    const pos = i % (this.themeLen * 2);
    if (pos < this.themeLen) {
      let acc = 0;
      for (const [n, len] of this.theme) {
        if (acc === pos && n !== null) this._flute(t, 293.66 * Math.pow(2, n / 12), len * s16);
        acc += len;
      }
    }
  }
  _drum(t, f, v) {
    const C = this.ctx;
    const o = C.createOscillator(); o.frequency.setValueAtTime(f * 1.8, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.25);
    const g = C.createGain(); this._env(g, t, 0.004, v, 0.5);
    o.connect(g).connect(this.layers.drums); o.start(t); o.stop(t + 0.6);
  }
  _slap(t, v) {
    const C = this.ctx;
    const n = C.createBufferSource(); n.buffer = this.noise;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.2;
    const g = C.createGain(); this._env(g, t, 0.002, v, 0.09);
    n.connect(f).connect(g).connect(this.layers.drums); n.start(t, Math.random()); n.stop(t + 0.12);
  }
  _pluck(t, f, d, dest) {
    const C = this.ctx;
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(1800, t); fl.frequency.exponentialRampToValueAtTime(200, t + d);
    const g = C.createGain(); this._env(g, t, 0.01, 0.3, d);
    o.connect(fl).connect(g).connect(dest); o.start(t); o.stop(t + d + 0.05);
  }
  _flute(t, f, d) {
    const C = this.ctx;
    const o = C.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const o2 = C.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2; const g2 = C.createGain(); g2.gain.value = 0.15; o2.connect(g2);
    const vib = C.createOscillator(); vib.frequency.value = 5.2; const vg = C.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.4, d * 0.6));
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.06);
    g.gain.setTargetAtTime(0.15, t + 0.08, 0.2); g.gain.setTargetAtTime(0.0001, t + d * 0.92, 0.06);
    const br = C.createBufferSource(); br.buffer = this.noise; const bf = C.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 6;
    const bg = C.createGain(); bg.gain.value = 0.05; br.connect(bf).connect(bg).connect(g);
    o.connect(g); g2.connect(g); g.connect(this.layers.flute);
    for (const x of [o, o2, vib]) { x.start(t); x.stop(t + d + 0.4); }
    br.start(t, Math.random()); br.stop(t + d + 0.4);
  }
}
