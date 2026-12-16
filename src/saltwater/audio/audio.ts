import { glide } from '../../core/audio/glide.ts';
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
  /** where the street's music goes in (music.ts) */
  get out() {
    return this.sfx;
  }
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
  burst(kind: 'shot' | 'impact' | 'thud' | 'glass' | 'punch' | 'horn' | 'cash' | 'pass' | 'boom' | 'splat', vol = 1, dist = 0) {
    const C = this.ctx;
    if (!C) return;
    const att = Math.max(0, 1 - dist / 220) ** 2 * vol;
    if (att < 0.01) return;
    const t = C.currentTime;
    if (kind === 'splat') {
      // wet: a squelch of band-passed noise wobbling down, and a soft low slap under it
      for (let k = 0; k < 3; k++) {
        const src = C.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = C.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 3.5;
        const t0 = t + k * 0.045;
        f.frequency.setValueAtTime(1100 - k * 220, t0);
        f.frequency.exponentialRampToValueAtTime(260, t0 + 0.22);
        const g = C.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.9 * att, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
        src.connect(f).connect(g).connect(this.sfx);
        src.start(t0, Math.random());
        src.stop(t0 + 0.3);
      }
      const o = C.createOscillator();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
      const og = C.createGain();
      og.gain.setValueAtTime(0.7 * att, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(og).connect(this.sfx);
      o.start(t);
      o.stop(t + 0.25);
      return;
    }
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

  /** one stroke of an alarm bell (called over and over while it rings) */
  bell(vol = 1, dist = 0) {
    const C = this.ctx;
    if (!C) return;
    const att = Math.max(0, 1 - dist / 170) ** 2 * vol;
    if (att < 0.01) return;
    const t = C.currentTime;
    for (const [f, k] of [[1244, 0.1], [2610, 0.06], [3980, 0.025]]) {
      const o = C.createOscillator(), g = C.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(k * att, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
      o.connect(g).connect(this.sfx);
      o.start(t);
      o.stop(t + 0.22);
    }
  }

  /** the strongroom: bolts drawn one after another, then the weight of the door on its hinge */
  vault() {
    const C = this.ctx;
    if (!C) return;
    const t = C.currentTime;
    for (let i = 0; i < 6; i++) {
      const o = C.createOscillator(), g = C.createGain(), t0 = t + i * 0.085;
      o.type = 'square';
      o.frequency.setValueAtTime(210 - i * 12, t0);
      o.frequency.exponentialRampToValueAtTime(60, t0 + 0.07);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
      o.connect(g).connect(this.sfx);
      o.start(t0);
      o.stop(t0 + 0.1);
    }
    const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), t0 = t + 0.55;
    s.buffer = this.noiseBuf;
    s.loop = true;
    f.type = 'bandpass';
    f.Q.value = 7;
    f.frequency.setValueAtTime(130, t0);
    f.frequency.linearRampToValueAtTime(310, t0 + 1.9);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.6, t0 + 0.3);
    g.gain.linearRampToValueAtTime(0, t0 + 2);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t0);
    s.stop(t0 + 2.1);
  }

  /** a gun (or a launcher, a ray gun, a reel): its own crack, body and tail */
  gun(kind: 'hush' | 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'minigun' | 'launch' | 'zap' | 'throw' | 'click' | 'reload' | 'whoosh' | 'splash' | 'reel' | 'revolver' | 'heavy' | 'flame' | 'laser' | 'rail' | 'swing' | 'saw' | 'thump' | 'tommy' | 'cannon' | 'beep' | 'lock' | 'alarm' | 'wrench' | 'spray', vol = 1, dist = 0) {
    const C = this.ctx;
    if (!C) return;
    const att = Math.max(0, 1 - dist / 260) ** 2 * vol;
    if (att < 0.01) return;
    const t = C.currentTime;
    const noise = (dur: number, type: BiquadFilterType, freq: number, gain: number, q = 0.7, t0 = t, sweep?: number) => {
      const src = C.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = C.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, t0);
      if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
      f.Q.value = q;
      const g = C.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain * att, t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(f).connect(g).connect(this.sfx);
      src.start(t0, Math.random() * 1.5);
      src.stop(t0 + dur + 0.05);
    };
    const tone = (f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine', t0 = t) => {
      const o = C.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
      const g = C.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain * att, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g).connect(this.sfx);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    };
    switch (kind) {
      case 'hush':
        // (the cough of a suppressor, and the action working)
        noise(0.11, 'bandpass', 900, 0.55, 0.8, t, 420);
        tone(140, 60, 0.06, 0.22);
        tone(1900, 1500, 0.02, 0.07, 'square', t + 0.045);
        break;
      case 'pistol':
        noise(0.28, 'lowpass', 3200, 0.85);
        tone(160, 45, 0.18, 0.55);
        break;
      case 'smg':
        noise(0.14, 'lowpass', 3800, 0.6);
        tone(190, 60, 0.09, 0.35);
        break;
      case 'rifle':
        noise(0.3, 'lowpass', 4200, 0.8);
        noise(0.05, 'highpass', 5000, 0.4);
        tone(130, 40, 0.2, 0.6);
        break;
      case 'shotgun':
        noise(0.55, 'lowpass', 1900, 1.0);
        tone(95, 30, 0.35, 0.9);
        break;
      case 'sniper':
        noise(0.9, 'lowpass', 2600, 1.0);
        noise(0.07, 'highpass', 6000, 0.6);
        tone(80, 22, 0.6, 1.0);
        break;
      case 'minigun':
        noise(0.09, 'lowpass', 3000, 0.45);
        tone(220, 80, 0.05, 0.25);
        break;
      case 'launch':
        noise(0.9, 'bandpass', 900, 0.9, 0.6, t, 300);
        tone(70, 30, 0.4, 0.8);
        break;
      case 'zap':
        tone(380, 2400, 0.22, 0.28, 'sawtooth');
        tone(760, 4800, 0.18, 0.12, 'square');
        noise(0.2, 'highpass', 3000, 0.25);
        break;
      case 'whoosh':
        noise(1.4, 'bandpass', 500, 0.5, 1.2, t, 2200);
        break;
      case 'throw':
        noise(0.2, 'bandpass', 900, 0.3, 1, t, 2400);
        break;
      case 'click':
        tone(2200, 1800, 0.03, 0.2, 'square');
        break;
      case 'reload':
        tone(1400, 1200, 0.04, 0.18, 'square');
        tone(900, 800, 0.05, 0.2, 'square', t + 0.18);
        break;
      case 'splash':
        noise(0.6, 'lowpass', 1600, 0.5, 0.7, t, 500);
        break;
      case 'reel':
        tone(2600, 2500, 0.025, 0.06, 'square');
        break;
      case 'revolver':
        noise(0.45, 'lowpass', 2400, 1.0);
        noise(0.04, 'highpass', 5200, 0.5);
        tone(120, 32, 0.3, 0.8);
        break;
      case 'heavy':
        noise(1.2, 'lowpass', 1800, 1.0);
        noise(0.08, 'highpass', 5000, 0.7);
        tone(60, 18, 0.8, 1.0);
        break;
      case 'tommy':
        noise(0.16, 'lowpass', 2600, 0.7);
        tone(150, 45, 0.1, 0.45);
        break;
      case 'cannon':
        noise(0.07, 'lowpass', 2200, 0.55);
        tone(110, 40, 0.06, 0.4, 'square');
        break;
      case 'flame':
        noise(0.35, 'bandpass', 700, 0.5, 0.5, t, 380);
        noise(0.3, 'lowpass', 300, 0.4);
        break;
      case 'laser':
        tone(1800, 300, 0.18, 0.22, 'sawtooth');
        tone(3600, 600, 0.12, 0.1, 'square');
        break;
      case 'rail':
        tone(200, 3200, 0.12, 0.2, 'sawtooth', t);
        noise(0.6, 'highpass', 2500, 0.6, 0.7, t + 0.1);
        tone(90, 25, 0.5, 0.9, 'sine', t + 0.1);
        break;
      case 'swing':
        noise(0.16, 'bandpass', 1400, 0.35, 1.4, t, 500);
        break;
      case 'saw':
        tone(95, 110, 0.4, 0.25, 'sawtooth');
        tone(190, 230, 0.4, 0.12, 'square');
        break;
      case 'beep':
        tone(1560, 1560, 0.06, 0.12, 'square');
        break;
      case 'lock':
        tone(1900, 1900, 0.35, 0.12, 'square');
        tone(2400, 2400, 0.35, 0.08, 'square', t + 0.02);
        break;
      case 'alarm':
        for (let k = 0; k < 3; k++) tone(520, 880, 0.28, 0.16, 'sawtooth', t + k * 0.34);
        break;
      case 'wrench':
        for (let k = 0; k < 4; k++) {
          noise(0.04, 'bandpass', 2600, 0.35, 3, t + k * 0.06);
          tone(900 + k * 60, 700, 0.03, 0.1, 'square', t + k * 0.06);
        }
        break;
      case 'spray':
        noise(0.45, 'highpass', 3200, 0.28);
        break;
      case 'thump':
        noise(0.25, 'lowpass', 700, 0.7);
        tone(90, 35, 0.22, 0.8);
        break;
    }
  }

  /** per frame: engine (speed m/s, throttle), slip, siren distance, surf distance */
  private jetNode: { g: GainNode; f: BiquadFilterNode; o: OscillatorNode; og: GainNode } | null = null;

  update(dt: number, s: { inCar: boolean; speed: number; throttle: number; slip: number; sirenD: number; sirenPhase: number; beachD: number; radio: boolean; night: number; superCar?: boolean; jet?: number; rpm?: number; shifting?: boolean }) {
    const C = this.ctx;
    if (!C || !this.engine) return;
    const t = C.currentTime;
    // the jet: a roar of filtered noise and a turbine whine, both with the throttle
    const jt = s.jet ?? -1;
    if (jt >= 0 && !this.jetNode) {
      const src = this.loopNoise();
      const f = C.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 600;
      const g = C.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.sfx);
      const o = C.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 900;
      const of = C.createBiquadFilter();
      of.type = 'bandpass';
      of.frequency.value = 2400;
      of.Q.value = 4;
      const og = C.createGain();
      og.gain.value = 0;
      o.connect(of).connect(og).connect(this.sfx);
      o.start();
      this.jetNode = { g, f, o, og };
    }
    if (this.jetNode) {
      const on = jt >= 0;
      glide(this.jetNode.g.gain, on ? 0.1 + jt * 0.22 : 0, t, 0.15);
      glide(this.jetNode.f.frequency, 400 + jt * 1600, t, 0.2);
      glide(this.jetNode.o.frequency, 700 + jt * 1500, t, 0.3);
      glide(this.jetNode.og.gain, on ? 0.012 + jt * 0.02 : 0, t, 0.2);
    }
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
      // (the car's own revs: wheelspin flares them, a gear change drops them)
      const rpm = s.rpm ?? 0.18 + 0.82 * Math.min(1.1, (s.speed - lo) / Math.max(1, hi - lo));
      const thr = s.shifting ? 0.1 : s.throttle;
      const fr = s.superCar ? 62 + rpm * 250 + thr * 22 : 38 + rpm * 120 + thr * 14;
      glide(e.o1.frequency, fr, t, 0.05);
      glide(e.o2.frequency, fr, t, 0.05);
      glide(e.f.frequency, (s.superCar ? 520 : 300) + rpm * (s.superCar ? 2600 : 1400) + thr * 900, t, 0.06);
      glide(e.g.gain, (s.superCar ? 0.07 : 0.06) + thr * (s.superCar ? 0.1 : 0.08), t, 0.08);
    } else glide(e.g.gain, 0, t, 0.1);
    if (this.squeal) {
      glide(this.squeal.g.gain, s.inCar ? Math.max(0, s.slip - 0.25) * 0.25 * Math.min(1, s.speed / 8) : 0, t, 0.05);
      glide(this.squeal.f.frequency, 1500 + Math.random() * 600, t, 0.05);
    }
    if (this.siren) {
      const a = s.sirenD < 300 ? Math.max(0, 1 - s.sirenD / 300) ** 2 * 0.14 : 0;
      glide(this.siren.g.gain, a, t, 0.1);
      const wail = 650 + 450 * (0.5 + 0.5 * Math.sin(s.sirenPhase * Math.PI));
      glide(this.siren.o.frequency, wail, t, 0.03);
    }
    if (this.surf) {
      const a = Math.max(0, 1 - s.beachD / 160) * (0.1 + 0.06 * Math.sin(t * 0.7));
      glide(this.surf.g.gain, a, t, 0.4);
    }
    if (this.city) glide(this.city.g.gain, 0.03 * (1 - s.night * 0.5), t, 0.5);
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
