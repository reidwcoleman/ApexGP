import { clamp } from './shared.ts';

/** Every sound is made here, from noise and oscillators, and so is the music. */
export class Sound {
  private c: AudioContext | null = null;
  private out!: GainNode;
  private sfx!: GainNode;
  private mus!: GainNode;
  private white!: AudioBuffer;
  private verb!: ConvolverNode;
  private wind: { g: GainNode; f: BiquadFilterNode } | null = null;
  private squall: GainNode | null = null;
  private motor: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; n: GainNode; f: BiquadFilterNode } | null = null;
  private hum: { g: GainNode; p: StereoPannerNode } | null = null;
  private lx = 0; private ly = 0; private lz = 0; private yaw = 0;
  vol = { sfx: 0.9, music: 0.55 };
  private tune = 0;
  private next = 0;
  private bar = 0;
  private mode: 'menu' | 'play' | 'late' | 'off' = 'off';

  private hiss: Float32Array | null = null;
  private tail: Float32Array[] = [];
  /** the noise and the echo everything's made from, worked out behind the loading screen: at the first click they'd stop the game dead */
  prime() {
    const n = 96000, m = 76800;
    this.hiss = new Float32Array(n).map(() => Math.random() * 2 - 1);
    let e = 1; const k = Math.exp(-6.5 / m), env = new Float32Array(m);
    for (let i = 0; i < m; i++, e *= k) env[i] = e;
    this.tail = [0, 1].map((c) => env.map((v, i) => v * this.hiss![(i * 7 + c * 31337) % n]));
    try { this.build(); } catch { this.made = null; /* (no sound to be had yet: tried again at the click) */ }
  }
  /** made with the rest, behind the loading screen, and silent till the first click: opening it then held the game up for a third of a second */
  private made: AudioContext | null = null;
  start() {
    if (this.c) return void this.c.resume();
    if (!this.made) this.build();
    this.c = this.made;
    void this.c!.resume();
    this.levels();
  }
  private build() {
    if (!this.hiss) this.prime();
    const c = (this.made = new AudioContext()), n = c.sampleRate * 2;
    this.white = c.createBuffer(1, n, c.sampleRate);
    const d = this.white.getChannelData(0);
    d.set(this.hiss!.subarray(0, Math.min(n, this.hiss!.length)));
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    this.out = c.createGain();
    this.out.connect(comp).connect(c.destination);
    this.sfx = c.createGain();
    this.mus = c.createGain();
    this.sfx.connect(this.out);
    this.mus.connect(this.out);
    const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const q = ir.getChannelData(k);
      q.set(this.tail[k].subarray(0, Math.min(q.length, this.tail[k].length)));
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 0.3;
    this.verb.connect(vg).connect(this.out);
    const loop = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => {
      const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.white;
      s.loop = true;
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      g.gain.value = 0;
      s.connect(fl).connect(g).connect(to);
      s.start();
      return { g, f: fl };
    };
    this.wind = loop('bandpass', 420, 0.6, this.sfx);
    this.squall = loop('lowpass', 520, 0.4, this.sfx).g;
    const o = c.createOscillator(), o2 = c.createOscillator(), hg = c.createGain(), hp = c.createStereoPanner(), l = c.createOscillator(), lg = c.createGain();
    o.frequency.value = 659;
    o2.frequency.value = 988;
    o.type = o2.type = 'sine';
    l.frequency.value = 3.2;
    lg.gain.value = 0.012;
    hg.gain.value = 0;
    l.connect(lg);
    o.connect(hg);
    o2.connect(hg);
    hg.connect(hp).connect(this.sfx);
    o.start();
    o2.start();
    l.start();
    this.hum = { g: hg, p: hp };
    const m1 = c.createOscillator(), m2 = c.createOscillator(), mg = c.createGain(), mf = c.createBiquadFilter();
    m1.type = 'sawtooth';
    m2.type = 'triangle';
    mf.type = 'lowpass';
    mg.gain.value = 0;
    m1.connect(mf);
    m2.connect(mf);
    mf.connect(mg).connect(this.sfx);
    m1.start();
    m2.start();
    this.motor = { o: m1, o2: m2, g: mg, f: mf, n: loop('bandpass', 1100, 0.7, this.sfx).g };
  }
  /** the nearest car's engine: how near (0..1), how fast, boosting. It climbs through its gears */
  engine(near: number, speed: number, boost: boolean) {
    const m = this.motor;
    if (!m || !this.c) return;
    const t = this.c.currentTime, GEARS = [0, 8, 15, 23, 32, 46], n = Math.max(1, (GEARS.findIndex((v) => v > speed) + GEARS.length + 1) % (GEARS.length + 1) - (speed >= 46 ? 1 : 0)), lo = GEARS[n - 1] * 0.72, rev = clamp((speed - lo) / ((GEARS[n] ?? 46) - lo)), f = 44 + (speed > 0.5 ? 38 + rev * 105 : 0) + (boost ? 16 : 0);
    m.o.frequency.setTargetAtTime(f, t, 0.09);
    m.o2.frequency.setTargetAtTime(f * 2.01, t, 0.09);
    m.f.frequency.setTargetAtTime(260 + speed * 34 + (boost ? 700 : 0), t, 0.1);
    m.g.gain.setTargetAtTime(near * (0.05 + speed * 0.0022), t, 0.08);
    m.n.gain.setTargetAtTime(near * (speed * 0.0035 + (boost ? 0.07 : 0)), t, 0.08);
  }
  levels() {
    if (!this.c) return;
    this.sfx.gain.value = this.vol.sfx;
    this.mus.gain.value = this.vol.music * 0.5;
  }
  listen(x: number, y: number, z: number, yaw: number) {
    this.lx = x;
    this.ly = y;
    this.lz = z;
    this.yaw = yaw;
  }
  ambience(speed: number, high: number, storm: number, chest: { x: number; y: number; z: number } | null) {
    if (!this.c || !this.wind) return;
    const t = this.c.currentTime;
    this.wind.g.gain.setTargetAtTime(0.012 + clamp(speed / 40) * 0.34 + high * 0.03, t, 0.2);
    this.wind.f.frequency.setTargetAtTime(300 + speed * 26 + Math.sin(t * 0.7) * 80, t, 0.25);
    this.squall!.gain.setTargetAtTime(storm * 0.22, t, 0.4);
    const d = chest ? Math.hypot(chest.x - this.lx, chest.y - this.ly, chest.z - this.lz) : 99;
    this.hum!.g.gain.setTargetAtTime(chest ? 0.03 * clamp(1 - d / 15) ** 1.5 : 0, t, 0.15);
    if (chest) this.hum!.p.pan.setTargetAtTime(this.pan(chest.x, chest.z), t, 0.1);
  }
  private pan(x: number, z: number) {
    const a = Math.atan2(x - this.lx, z - this.lz) - this.yaw;
    return clamp(-Math.sin(a) * 0.85, -1, 1);
  }
  /** a route to the speakers for something at a place (or no place: right here) */
  private at(p: [number, number, number] | null, reach: number, gain: number, wet = 0): { n: GainNode; far: number } | null {
    const c = this.c;
    if (!c) return null;
    let g = gain, far = 0, pan = 0;
    if (p) {
      const d = Math.hypot(p[0] - this.lx, p[1] - this.ly, p[2] - this.lz);
      if (d > reach) return null;
      far = d / reach;
      g *= (1 - far) ** 1.6 / (1 + d * 0.035);
      pan = d > 1 ? this.pan(p[0], p[2]) : 0;
    }
    if (g < 0.002) return null;
    const n = c.createGain(), s = c.createStereoPanner(), lp = c.createBiquadFilter();
    n.gain.value = g;
    s.pan.value = pan;
    lp.type = 'lowpass';
    lp.frequency.value = 18000 * (1 - far * 0.88);
    n.connect(lp).connect(s).connect(this.sfx);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet * (0.4 + far);
      s.connect(w).connect(this.verb);
    }
    setTimeout(() => s.disconnect(), 2600);
    return { n, far };
  }
  private noise(to: AudioNode, t: number, dur: number, g: number, type: BiquadFilterType, f0: number, f1: number, q = 0.8, a = 0.001) {
    const c = this.c!, s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain();
    s.buffer = this.white;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + a);
    e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f).connect(e).connect(to);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  private tone(to: AudioNode, t: number, dur: number, g: number, f0: number, f1 = f0, type: OscillatorType = 'sine', a = 0.002) {
    const c = this.c!, o = c.createOscillator(), e = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + a);
    e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(e).connect(to);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  play(k: string, p: [number, number, number] | null = null, v = 1) {
    const c = this.c;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + 0.002, R = () => 0.94 + Math.random() * 0.12;
    const go = (reach: number, g: number, wet = 0) => this.at(p, reach, g * v, wet)?.n;
    let n: GainNode | undefined;
    if (k.startsWith('pluck')) {
      // a plucked string, a fifth above middle C and up the scale from there
      const f = 392 * 2 ** (+k.slice(5) / 12);
      if ((n = go(46, 0.26, 0.35))) (this.tone(n, t, 0.34, 0.8, f, f * 0.995, 'triangle'), this.tone(n, t, 0.12, 0.25, f * 2, f * 2, 'sine'), this.noise(n, t, 0.012, 0.3, 'highpass', 3000, 2000));
      return;
    }
    switch (k) {
      case 'kestrel': case 'sandpiper':
        if ((n = go(260, 0.62, 0.5))) (this.noise(n, t, 0.11, 1, 'bandpass', 2400 * R(), 700, 0.5), this.noise(n, t, 0.2, 0.7, 'lowpass', 1300, 160), this.tone(n, t, 0.1, 0.9, 210 * R(), 55, 'triangle'));
        break;
      case 'curlew':
        if ((n = go(260, 0.56, 0.45))) (this.noise(n, t, 0.07, 1, 'bandpass', 3000 * R(), 1100, 0.6), this.noise(n, t, 0.16, 0.6, 'lowpass', 1700, 200), this.tone(n, t, 0.08, 0.9, 260 * R(), 75, 'triangle'));
        break;
      case 'bosun':
        if ((n = go(300, 0.9, 0.8))) (this.noise(n, t, 0.07, 1, 'highpass', 1800, 900), this.noise(n, t, 0.32, 0.9, 'lowpass', 2300, 120), this.tone(n, t, 0.2, 1.1, 165 * R(), 40, 'triangle'), this.noise(n, t + 0.3, 0.03, 0.16, 'bandpass', 2600, 2100, 4));
        break;
      case 'petrel':
        if ((n = go(220, 0.46, 0.4))) (this.noise(n, t, 0.07, 1, 'bandpass', 3300 * R(), 1200, 0.6), this.noise(n, t, 0.1, 0.5, 'lowpass', 1500, 300), this.tone(n, t, 0.06, 0.6, 290 * R(), 90, 'triangle'));
        break;
      case 'broadside':
        if ((n = go(290, 0.95, 0.7))) (this.noise(n, t, 0.34, 1, 'lowpass', 3200, 130), this.noise(n, t, 0.09, 0.8, 'bandpass', 1800, 600, 0.5), this.tone(n, t, 0.24, 1.1, 130, 34, 'triangle'), this.noise(n, t + 0.42, 0.05, 0.2, 'bandpass', 1900, 1500, 3), this.noise(n, t + 0.56, 0.06, 0.24, 'bandpass', 1300, 1000, 3));
        break;
      case 'sweeper':
        if ((n = go(270, 0.8, 0.55))) (this.noise(n, t, 0.2, 1, 'lowpass', 3600, 180), this.noise(n, t, 0.07, 0.9, 'bandpass', 2200, 800, 0.5), this.tone(n, t, 0.15, 1, 150, 44, 'triangle'));
        break;
      case 'longsight':
        // a crack, a chest-deep thump, the valley answering, then the bolt worked
        if ((n = go(460, 1.05, 1.15))) (this.noise(n, t, 0.035, 1.2, 'highpass', 4200, 2200), this.noise(n, t, 0.11, 1, 'bandpass', 1500, 500, 0.5), this.noise(n, t, 0.75, 0.95, 'lowpass', 2600, 70), this.tone(n, t, 0.34, 1.25, 150, 30, 'triangle'), this.noise(n, t + 0.16, 0.9, 0.22, 'lowpass', 900, 90, 0.5, 0.08));
        if (!p && (n = go(1, 0.34))) (this.noise(n, t + 0.72, 0.035, 0.8, 'bandpass', 2300, 1700, 5), this.noise(n, t + 0.86, 0.06, 0.7, 'bandpass', 1500, 2600, 3), this.tone(n, t + 0.9, 0.16, 0.22, 3100, 2900), this.noise(n, t + 1.12, 0.05, 0.8, 'bandpass', 2500, 1400, 3), this.noise(n, t + 1.22, 0.035, 0.9, 'bandpass', 1700, 1300, 5));
        break;
      case 'gannet':
        if ((n = go(46, 0.6, 0.1))) (this.tone(n, t, 0.16, 0.9, 190, 88, 'triangle'), this.noise(n, t, 0.05, 0.8, 'bandpass', 1300, 600, 2), this.noise(n, t + 0.03, 0.2, 0.35, 'bandpass', 2400, 900, 1.2, 0.02));
        break;
      case 'kick': if ((n = go(46, 0.5, 0.1))) (this.tone(n, t, 0.16, 1, 130, 44), this.noise(n, t, 0.02, 0.3, 'highpass', 2500, 1500)); break;
      case 'snap': if ((n = go(46, 0.3, 0.15))) (this.noise(n, t, 0.07, 0.8, 'bandpass', 2100, 1500, 1.4), this.tone(n, t, 0.04, 0.3, 320, 200, 'triangle')); break;
      case 'scope': n = go(1, 0.2); n && (this.noise(n, t, 0.05, 0.6, 'bandpass', 1500, 2500, 2.5, 0.01), this.tone(n, t + 0.05, 0.03, 0.25, 900, 700, 'triangle')); break;
      case 'whiz': n = go(1, 0.5); n && (this.noise(n, t, 0.03, 1, 'highpass', 5000, 3000), this.noise(n, t, 0.22, 0.6, 'bandpass', 3400, 900, 3)); break;
      case 'lobber': if ((n = go(160, 0.8, 0.3))) (this.tone(n, t, 0.22, 1, 260, 70), this.noise(n, t, 0.14, 0.5, 'lowpass', 900, 200)); break;
      case 'boom': if ((n = go(380, 1.25, 1))) (this.noise(n, t, 1.1, 1, 'lowpass', 1600, 45), this.tone(n, t, 0.7, 1.2, 95, 24), this.noise(n, t, 0.12, 0.7, 'highpass', 1500, 700)); break;
      case 'hit': n = go(1, 0.34); n && (this.tone(n, t, 0.05, 0.8, 1250 * R(), 900, 'triangle'), this.noise(n, t, 0.03, 0.5, 'highpass', 4000, 3000)); break;
      case 'head': n = go(1, 0.42); n && (this.tone(n, t, 0.22, 0.7, 1760, 1740, 'triangle'), this.tone(n, t, 0.22, 0.45, 2637, 2610), this.noise(n, t, 0.03, 0.4, 'highpass', 5000, 4000)); break;
      case 'broke': n = go(1, 0.5); n && (this.noise(n, t, 0.3, 0.6, 'highpass', 3000, 6000), [0, 1, 2, 3].forEach((i) => this.tone(n!, t + i * 0.03, 0.16, 0.3, 1500 + i * 520, 1200 + i * 500, 'triangle'))); break;
      case 'hurt': n = go(1, 0.5); n && (this.noise(n, t, 0.12, 0.8, 'lowpass', 900, 200), this.tone(n, t, 0.12, 0.7, 170, 80)); break;
      case 'elim': n = go(1, 0.4); n && [0, 4, 7, 12].forEach((s, i) => this.tone(n!, t + i * 0.055, 0.3, 0.42, 523 * 2 ** (s / 12), undefined, 'triangle')); break;
      case 'away': if ((n = go(90, 0.6, 0.6))) (this.noise(n, t, 0.8, 0.5, 'bandpass', 500, 3800, 1.4, 0.08), this.tone(n, t, 0.7, 0.35, 330, 1320, 'sine', 0.04)); break;
      case 'wood': if ((n = go(70, 0.6, 0.15))) (this.noise(n, t, 0.07, 0.8, 'bandpass', 900 * R(), 400, 1.4), this.tone(n, t, 0.09, 0.8, 240 * R(), 120, 'triangle')); break;
      case 'stone': if ((n = go(70, 0.55, 0.2))) (this.noise(n, t, 0.06, 0.9, 'bandpass', 2600 * R(), 1400, 1.2), this.tone(n, t, 0.05, 0.5, 520 * R(), 300, 'triangle')); break;
      case 'metal': if ((n = go(80, 0.45, 0.3))) (this.tone(n, t, 0.3, 0.4, 880 * R(), 860, 'triangle'), this.tone(n, t, 0.22, 0.3, 1420 * R(), 1400), this.noise(n, t, 0.04, 0.6, 'highpass', 2500, 2000)); break;
      case 'leaf': if ((n = go(40, 0.4))) this.noise(n, t, 0.16, 0.6, 'highpass', 2600, 5200, 0.5, 0.02); break;
      case 'sweet': n = go(1, 0.3); n && (this.tone(n, t, 0.14, 0.5, 1046 * (1 + v * 0.0), undefined, 'triangle'), this.tone(n, t + 0.05, 0.18, 0.5, 1568, undefined, 'triangle')); break;
      case 'whoosh': if ((n = go(26, 0.34))) this.noise(n, t, 0.22, 0.6, 'bandpass', 500, 1500, 1.2, 0.07); break;
      case 'crash': if ((n = go(130, 0.7, 0.4))) (this.noise(n, t, 0.5, 0.9, 'lowpass', 1800, 140), [0, 0.07, 0.13, 0.22].forEach((d) => this.noise(n!, t + d, 0.06, 0.5, 'bandpass', 700 + Math.random() * 900, 400, 2))); break;
      case 'place': if ((n = go(80, 0.45, 0.1))) (this.tone(n, t, 0.08, 0.8, 190 * R(), 110, 'triangle'), this.noise(n, t, 0.05, 0.6, 'bandpass', 1300, 700, 1.5), this.noise(n, t + 0.07, 0.05, 0.35, 'bandpass', 1700, 900, 2)); break;
      case 'no': n = go(1, 0.22); n && this.tone(n, t, 0.12, 0.6, 180, 140, 'square'); break;
      case 'step': if ((n = go(26, 0.2))) (this.noise(n, t, 0.07, 0.6, 'lowpass', 700 * R(), 220), this.tone(n, t, 0.05, 0.35, 95, 60)); break;
      case 'stepw': if ((n = go(28, 0.22))) (this.tone(n, t, 0.07, 0.7, 150 * R(), 90, 'triangle'), this.noise(n, t, 0.04, 0.3, 'bandpass', 900, 500, 1)); break;
      case 'steps': if ((n = go(28, 0.2))) (this.noise(n, t, 0.05, 0.7, 'bandpass', 1900 * R(), 900, 0.9), this.tone(n, t, 0.04, 0.3, 130, 80)); break;
      case 'splash': if ((n = go(40, 0.35))) this.noise(n, t, 0.3, 0.6, 'bandpass', 900, 2200, 0.7, 0.03); break;
      case 'jump': if ((n = go(20, 0.16))) this.noise(n, t, 0.1, 0.5, 'bandpass', 700, 1300, 1, 0.02); break;
      case 'land': if ((n = go(34, 0.42))) (this.noise(n, t, 0.12, 0.7, 'lowpass', 600, 120), this.tone(n, t, 0.1, 0.8, 110, 48)); break;
      case 'slide': if ((n = go(30, 0.3))) this.noise(n, t, 0.5, 0.5, 'bandpass', 1500, 700, 0.6, 0.05); break;
      case 'kite': if ((n = go(60, 0.6))) (this.noise(n, t, 0.1, 1, 'lowpass', 1400, 300), this.noise(n, t + 0.09, 0.32, 0.5, 'bandpass', 900, 450, 1, 0.03)); break;
      case 'cut': n = go(30, 0.3); n && this.noise(n, t, 0.2, 0.6, 'bandpass', 1600, 600, 1, 0.01); break;
      case 'reload': if ((n = go(22, 0.32))) (this.noise(n, t, 0.04, 0.6, 'bandpass', 2400, 1800, 4), this.tone(n, t + 0.02, 0.04, 0.4, 700, 500, 'triangle')); break;
      case 'loaded': if ((n = go(22, 0.34))) (this.noise(n, t, 0.03, 0.7, 'bandpass', 3000, 2400, 4), this.noise(n, t + 0.07, 0.04, 0.7, 'bandpass', 1700, 1400, 4), this.tone(n, t + 0.07, 0.05, 0.4, 420, 300, 'triangle')); break;
      case 'empty': n = go(1, 0.3); n && this.noise(n, t, 0.03, 0.6, 'bandpass', 2600, 2200, 5); break;
      case 'take': n = go(1, 0.26); n && (this.tone(n, t, 0.09, 0.6, 520, 780, 'triangle'), this.noise(n, t, 0.06, 0.25, 'bandpass', 2000, 3000, 1)); break;
      case 'chest': if ((n = go(60, 0.5, 0.5))) ([0, 4, 7, 11, 14].forEach((s, i) => this.tone(n!, t + 0.1 + i * 0.06, 0.6, 0.28, 659 * 2 ** (s / 12), undefined, 'triangle')), this.noise(n, t, 0.2, 0.5, 'bandpass', 500, 300, 3, 0.03)); break;
      case 'use': if ((n = go(18, 0.3))) [0, 0.22, 0.44, 0.66].forEach((d) => this.tone(n!, t + d, 0.12, 0.5, 260, 420)); break;
      case 'healed': n = go(1, 0.3); n && [0, 5, 9, 12].forEach((s, i) => this.tone(n!, t + i * 0.05, 0.32, 0.35, 440 * 2 ** (s / 12))); break;
      case 'vent': if ((n = go(60, 0.7, 0.3))) this.noise(n, t, 1.2, 0.8, 'bandpass', 300, 1800, 0.8, 0.1); break;
      case 'horn': n = go(1, 0.5, 0.8); n && [110, 164.8, 220].forEach((f) => (this.tone(n!, t, 2.0, 0.3, f, f * 0.992, 'sawtooth', 0.16), this.tone(n!, t, 2.0, 0.16, f * 2, f * 1.98, 'triangle', 0.16))); break;
      case 'bell': n = go(1, 0.34, 0.6); n && [1, 2.01, 2.98, 4.2].forEach((m, i) => this.tone(n!, t, 1.6 / (i + 1), 0.4 / (i + 1), 587 * m)); break;
      case 'ui': n = go(1, 0.16); n && this.tone(n, t, 0.05, 0.6, 880, 1100, 'triangle'); break;
      case 'tick': n = go(1, 0.2); n && this.tone(n, t, 0.05, 0.6, 1320, 1320, 'triangle'); break;
    }
  }
  // ------------------------------------------------------------------------------- music
  /** a jig in six-eight on squeezebox and whistle for the lobby; drums and low strings in the match */
  music(m: 'menu' | 'play' | 'late' | 'off' | 'win') {
    if (m === 'win') {
      this.mode = 'off';
      if (!this.c) return;
      const t = this.c.currentTime + 0.1;
      [[0, 0], [4, 0.18], [7, 0.36], [12, 0.54], [11, 0.9], [12, 1.08], [16, 1.26], [19, 1.62]].forEach(([s, d]) => [1, 2].forEach((k) => this.tone(this.mus, t + d, 0.7, 0.5 / k, 392 * k * 2 ** (s / 12), undefined, 'triangle', 0.01)));
      [0, 0.54, 1.08, 1.62].forEach((d) => this.noise(this.mus, t + d, 0.25, 0.8, 'lowpass', 260, 60));
      [196, 247, 294].forEach((f) => this.tone(this.mus, t + 1.62, 2.4, 0.16, f, f, 'sawtooth', 0.05));
      return;
    }
    if (m === this.mode) return;
    this.mode = m;
    this.bar = 0;
    this.next = 0;
  }
  tick() {
    const c = this.c;
    if (!c || c.state !== 'running' || this.mode === 'off' || this.vol.music < 0.01) return;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.08;
    if (this.next > c.currentTime + 0.35) return;
    const t = this.next, menu = this.mode === 'menu', late = this.mode === 'late', e = menu ? 0.172 : late ? 0.165 : 0.2, b = this.bar++;
    // D dorian, eight bars round
    const roots = [0, 0, 5, 0, -2, -2, 3, 5], root = roots[b % 8], f = (s: number, o = 0) => 146.83 * 2 ** ((s + o * 12) / 12), triad = root === 5 || root === -2 || root === 3 ? [0, 4, 7] : [0, 3, 7];
    const scale = [0, 2, 3, 5, 7, 9, 10];
    if (menu) {
      for (const [i, v] of [[0, 1], [3, 0.7]] as const) for (const s of triad) this.tone(this.mus, t + i * e, e * 2.3, 0.07 * v, f(root + s, 0), undefined, 'sawtooth', 0.03);
      this.tone(this.mus, t, e * 2.6, 0.32, f(root, -1), undefined, 'triangle', 0.01);
      this.tone(this.mus, t + e * 3, e * 2.4, 0.22, f(root + 7, -1), undefined, 'triangle', 0.01);
      this.noise(this.mus, t, 0.14, 0.4, 'lowpass', 200, 70);
      for (const i of [2, 3, 5]) this.noise(this.mus, t + i * e, 0.04, 0.09, 'highpass', 6000, 5000);
      const phrase = b % 16 < 8 ? [[4, 5, 6, 7, 6, 4], [5, 4, 2, 4, -9, 4], [5, 7, 9, 7, 5, 4], [4, 2, 1, 0, -9, -9]] : [[7, -9, 7, 9, 7, 6], [4, 6, 7, 6, 4, 2], [3, 5, 7, 5, 3, 2], [1, 2, 4, 0, -9, -9]], q = phrase[(b >> 1) % 4];
      const line = b % 2 ? q.map((n, i) => (i < 3 ? n : n - 1)) : q;
      line.forEach((d, i) => {
        if (d < -5) return;
        const s = scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
        this.tone(this.mus, t + i * e, e * 1.25, 0.15, f(s, 1), undefined, 'triangle', 0.015);
        if (b % 16 >= 8) this.tone(this.mus, t + i * e, e * 1.1, 0.06, f(s, 2), undefined, 'sine', 0.02);
      });
    } else {
      const k = late ? 1 : 0.55;
      this.noise(this.mus, t, 0.22, 0.5 * k, 'lowpass', 190, 50);
      if (late) (this.noise(this.mus, t + e * 3, 0.2, 0.5, 'lowpass', 180, 50), [2, 4, 5].forEach((i) => this.noise(this.mus, t + i * e, 0.08, 0.2, 'lowpass', 420, 160)));
      if (b % 2 === 0) for (const s of [0, 7]) this.tone(this.mus, t, e * 11.5, 0.05 * k, f(root + s, -1), undefined, 'sawtooth', e * 4);
      if (b % 4 === (late ? 1 : 3)) [0, 2, 4].forEach((i) => this.tone(this.mus, t + i * e, e * 3, 0.05 * k, f(root + triad[(i / 2) | 0], 1), undefined, 'triangle', 0.03));
    }
    this.next = t + e * 6;
    void this.tune;
  }
}
