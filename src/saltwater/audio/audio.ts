/**
 * All sound is synthesised (WebAudio): the player's engine (two detuned saws through a
 * resonant low-pass, rpm from speed through five gears), tyre squeal, impacts, gunshots,
 * police sirens (distance-attenuated), the surf and the city's hum, and "Coral 88.3", a
 * generative synth-pop station (pads, bass, drum machine, an arpeggio) for the car radio.
 */

export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private noiseBuf!: AudioBuffer;
  private engine: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
  private squeal: { g: GainNode; f: BiquadFilterNode } | null = null;
  private siren: { o: OscillatorNode; g: GainNode } | null = null;
  private surf: { g: GainNode; f: BiquadFilterNode } | null = null;
  private city: { g: GainNode } | null = null;
  private radio: { g: GainNode; next: number; step: number; chord: number; on: boolean } | null = null;
  private gear = 1;
  volume = 0.8;

  start() {
    if (this.ctx) return;
    const C = new AudioContext();
    this.ctx = C;
    this.master = C.createGain();
    this.master.gain.value = this.volume;
    const comp = C.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(C.destination);
    this.sfx = C.createGain();
    this.sfx.connect(this.master);
    // a few seconds of noise to share
    const len = C.sampleRate * 2;
    this.noiseBuf = C.createBuffer(1, len, C.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // engine
    const o1 = C.createOscillator(), o2 = C.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'square';
    o2.detune.value = -1200;
    const f = C.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 4;
    const g = C.createGain();
    g.gain.value = 0;
    const m2 = C.createGain();
    m2.gain.value = 0.4;
    o1.connect(f);
    o2.connect(m2).connect(f);
    f.connect(g).connect(this.sfx);
    o1.start();
    o2.start();
    this.engine = { o1, o2, f, g };
    // squeal: narrow band noise
    {
      const n = this.loopNoise();
      const bf = C.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 1800;
      bf.Q.value = 9;
      const sg = C.createGain();
      sg.gain.value = 0;
      n.connect(bf).connect(sg).connect(this.sfx);
      this.squeal = { g: sg, f: bf };
    }
    // siren: a sine swept by the game
    {
      const o = C.createOscillator();
      o.type = 'triangle';
      const sg = C.createGain();
      sg.gain.value = 0;
      o.connect(sg).connect(this.sfx);
      o.start();
      this.siren = { o, g: sg };
    }
    // surf + city
    {
      const n = this.loopNoise();
      const lf = C.createBiquadFilter();
      lf.type = 'lowpass';
      lf.frequency.value = 500;
      const sg = C.createGain();
      sg.gain.value = 0;
      n.connect(lf).connect(sg).connect(this.master);
      this.surf = { g: sg, f: lf };
      const n2 = this.loopNoise();
      const bf = C.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 220;
      bf.Q.value = 0.6;
      const cg = C.createGain();
      cg.gain.value = 0.04;
      n2.connect(bf).connect(cg).connect(this.master);
      this.city = { g: cg };
    }
    // radio
    const rg = C.createGain();
    rg.gain.value = 0;
    rg.connect(this.master);
    this.radio = { g: rg, next: C.currentTime + 0.1, step: 0, chord: 0, on: false };
  }

  private loopNoise() {
    const C = this.ctx!;
    const s = C.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.loopStart = Math.random();
    s.start(0, Math.random() * 1.5);
    return s;
  }

  /** a short burst (impacts, shots, thumps) */
  burst(kind: 'shot' | 'impact' | 'thud' | 'glass' | 'punch' | 'horn' | 'cash' | 'pass' | 'boom', vol = 1, dist = 0) {
    const C = this.ctx;
    if (!C) return;
    const att = Math.max(0, 1 - dist / 220) ** 2 * vol;
    if (att < 0.01) return;
    const t = C.currentTime;
    if (kind === 'horn') {
      const g = C.createGain();
      g.gain.setValueAtTime(0.0, t);
      g.gain.linearRampToValueAtTime(0.18 * att, t + 0.02);
      g.gain.setValueAtTime(0.18 * att, t + 0.35);
      g.gain.linearRampToValueAtTime(0, t + 0.42);
      for (const fr of [392, 494]) {
        const o = C.createOscillator();
        o.type = 'square';
        o.frequency.value = fr;
        const lf = C.createBiquadFilter();
        lf.type = 'lowpass';
        lf.frequency.value = 1400;
        o.connect(lf).connect(g);
        o.start(t);
        o.stop(t + 0.45);
      }
      g.connect(this.sfx);
      return;
    }
    if (kind === 'cash' || kind === 'pass') {
      const notes = kind === 'cash' ? [988, 1319] : [523, 659, 784, 1047];
      notes.forEach((fr, i) => {
        const o = C.createOscillator();
        o.type = 'triangle';
        o.frequency.value = fr;
        const g = C.createGain();
        const t0 = t + i * 0.09;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.18 * vol, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);
        o.connect(g).connect(this.sfx);
        o.start(t0);
        o.stop(t0 + 0.45);
      });
      return;
    }
    const src = C.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = C.createBiquadFilter();
    const g = C.createGain();
    const dur = kind === 'boom' ? 1.8 : kind === 'shot' ? 0.35 : kind === 'glass' ? 0.5 : kind === 'punch' ? 0.12 : 0.4;
    f.type = kind === 'glass' ? 'highpass' : 'lowpass';
    f.frequency.value = kind === 'boom' ? 420 : kind === 'shot' ? 2600 : kind === 'impact' ? 900 : kind === 'glass' ? 3500 : 500;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime((kind === 'shot' ? 0.9 : 0.7) * att, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
    if (kind === 'shot' || kind === 'impact' || kind === 'thud' || kind === 'boom') {
      // the low thump under it
      const big = kind === 'boom';
      const o = C.createOscillator();
      o.frequency.setValueAtTime(kind === 'shot' ? 140 : big ? 70 : 90, t);
      o.frequency.exponentialRampToValueAtTime(big ? 22 : 40, t + (big ? 0.9 : 0.2));
      const og = C.createGain();
      og.gain.setValueAtTime((big ? 1.0 : 0.6) * att, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + (big ? 1.2 : 0.25));
      o.connect(og).connect(this.sfx);
      o.start(t);
      o.stop(t + (big ? 1.3 : 0.3));
    }
  }

  /** per frame: engine (speed m/s, throttle), slip, siren distance, surf distance */
  update(dt: number, s: { inCar: boolean; speed: number; throttle: number; slip: number; sirenD: number; sirenPhase: number; beachD: number; radio: boolean; night: number; superCar?: boolean }) {
    const C = this.ctx;
    if (!C || !this.engine) return;
    const t = C.currentTime;
    const e = this.engine;
    if (s.inCar) {
      // gears: shift up at ~85% of each band
      // a supercar: seven close ratios to 95 m/s and a V12's higher, harder note
      const bands = s.superCar ? [0, 11, 20, 30, 41, 54, 70, 98] : [0, 9, 17, 26, 36, 48, 80];
      const top = bands.length - 1;
      if (this.gear > top) this.gear = top;
      while (this.gear < top && s.speed > bands[this.gear] * 1.02) this.gear++;
      while (this.gear > 1 && s.speed < bands[this.gear - 1] * 0.85) this.gear--;
      const lo = bands[this.gear - 1], hi = bands[this.gear];
      const rpm = 0.18 + 0.82 * Math.min(1.1, (s.speed - lo) / Math.max(1, hi - lo));
      const fr = s.superCar ? 62 + rpm * 250 + s.throttle * 22 : 38 + rpm * 120 + s.throttle * 14;
      e.o1.frequency.setTargetAtTime(fr, t, 0.05);
      e.o2.frequency.setTargetAtTime(fr, t, 0.05);
      e.f.frequency.setTargetAtTime((s.superCar ? 520 : 300) + rpm * (s.superCar ? 2600 : 1400) + s.throttle * 900, t, 0.06);
      e.g.gain.setTargetAtTime((s.superCar ? 0.07 : 0.06) + s.throttle * (s.superCar ? 0.1 : 0.08), t, 0.08);
    } else e.g.gain.setTargetAtTime(0, t, 0.1);
    if (this.squeal) {
      this.squeal.g.gain.setTargetAtTime(s.inCar ? Math.max(0, s.slip - 0.25) * 0.25 * Math.min(1, s.speed / 8) : 0, t, 0.05);
      this.squeal.f.frequency.setTargetAtTime(1500 + Math.random() * 600, t, 0.05);
    }
    if (this.siren) {
      const a = s.sirenD < 300 ? Math.max(0, 1 - s.sirenD / 300) ** 2 * 0.14 : 0;
      this.siren.g.gain.setTargetAtTime(a, t, 0.1);
      const wail = 650 + 450 * (0.5 + 0.5 * Math.sin(s.sirenPhase * Math.PI));
      this.siren.o.frequency.setTargetAtTime(wail, t, 0.03);
    }
    if (this.surf) {
      const a = Math.max(0, 1 - s.beachD / 160) * (0.1 + 0.06 * Math.sin(t * 0.7));
      this.surf.g.gain.setTargetAtTime(a, t, 0.4);
    }
    if (this.city) this.city.g.gain.setTargetAtTime(0.03 * (1 - s.night * 0.5), t, 0.5);
    this.updateRadio(s.radio && s.inCar);
    void dt;
  }

  // ------------------------------------------------------------------ Coral 88.3
  private updateRadio(on: boolean) {
    const C = this.ctx!;
    const r = this.radio!;
    r.g.gain.setTargetAtTime(on ? 0.22 : 0, C.currentTime, 0.3);
    r.on = on;
    if (!on) {
      r.next = Math.max(r.next, C.currentTime + 0.05);
      return;
    }
    const bpm = 108;
    const st = 60 / bpm / 4; // sixteenth
    // i - vi - IV - V in A minor-ish (original progression of plain chords)
    const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    while (r.next < C.currentTime + 0.2) {
      const t = r.next;
      const step = r.step % 16;
      const bar = Math.floor(r.step / 16);
      const chord = prog[bar % 4];
      if (step === 0) for (const n of chord) this.note(t, n + 12, st * 16, 'sawtooth', 0.025, 1200);
      if (step % 4 === 0 || step === 10) this.note(t, chord[0] - 12, st * 1.6, 'square', 0.07, 500);
      if (step % 2 === 0) this.note(t, chord[(step / 2) % 3] + 24, st * 0.9, 'triangle', 0.035, 3000);
      if (step % 4 === 0) this.kick(t);
      if (step % 8 === 4) this.snare(t);
      if (step % 2 === 1) this.hat(t);
      r.step++;
      r.next += st;
    }
  }
  private note(t: number, midi: number, dur: number, type: OscillatorType, vol: number, cut: number) {
    const C = this.ctx!;
    const o = C.createOscillator();
    o.type = type;
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    const f = C.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    const g = C.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.setTargetAtTime(0, t + dur * 0.6, dur * 0.25);
    o.connect(f).connect(g).connect(this.radio!.g);
    o.start(t);
    o.stop(t + dur + 0.3);
  }
  private kick(t: number) {
    const C = this.ctx!;
    const o = C.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    const g = C.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(this.radio!.g);
    o.start(t);
    o.stop(t + 0.25);
  }
  private snare(t: number) {
    const C = this.ctx!;
    const s = C.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = C.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1500;
    const g = C.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    s.connect(f).connect(g).connect(this.radio!.g);
    s.start(t, Math.random());
    s.stop(t + 0.2);
  }
  private hat(t: number) {
    const C = this.ctx!;
    const s = C.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = C.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = C.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f).connect(g).connect(this.radio!.g);
    s.start(t, Math.random());
    s.stop(t + 0.06);
  }
}
