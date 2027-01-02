import { glide } from '../core/audio/glide.ts';
/**
 * The crowd is a recording; the rest is made here: engines (a V8's exhaust, on and off the throttle, played at
 * the revs: see sounds.ts), the boost roar (band-passed noise), the supersonic whine, ball hits
 * and bounces (a pitched thump with a click), pad pickups, jumps and flips, demolitions, the goal
 * (an explosion, the horn, the crowd's roar) and a crowd bed that swells when the ball nears a goal.
 * Panned and attenuated from the camera.
 */

import { Music } from './music.ts';
import { chromebook } from '../core/chromebook';
import { type CrowdTape, crowdTape, ENGINE_HZ, engineLoop, stadiumRoom } from './sounds.ts';

const LEAN_AUDIO = chromebook();

export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private engines: { on: AudioBufferSourceNode; off: AudioBufferSourceNode; onG: GainNode; offG: GainNode; rumble: GainNode; filt: BiquadFilterNode; gain: GainNode; boost: GainNode; boostF: BiquadFilterNode; whine: OscillatorNode; whineG: GainNode; pan: StereoPannerNode }[] = [];
  private crowd!: { gain: GainNode; filt: BiquadFilterNode; bed: GainNode | null };
  private tape: CrowdTape | null = null;
  private loops: AudioBuffer[] = [];
  volume = 0.8;
  /** the background music (made when sound unlocks) and its volume */
  music: Music | null = null;
  musicVolume = 0.5;

  /** browsers only allow sound after a gesture */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    // (the stadium round it all: not in Chromebook mode, where a long convolution is real work)
    if (!LEAN_AUDIO) {
      const room = ctx.createConvolver();
      room.buffer = stadiumRoom(ctx);
      const wet = ctx.createGain();
      wet.gain.value = 0.2;
      this.sfx.connect(room).connect(wet).connect(this.master);
    }
    this.loops = [engineLoop(ctx, 1, 3, LEAN_AUDIO), engineLoop(ctx, 0, 5, LEAN_AUDIO)];
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      // pinkish
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    // the crowd bed
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 700;
    filt.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    src.connect(filt).connect(gain).connect(this.master);
    src.start();
    this.crowd = { gain, filt, bed: null };
    // (the real crowd takes over from the murmur made of noise when it has loaded)
    void crowdTape(ctx).then((t) => {
      if (!t) return;
      this.tape = t;
      const b = ctx.createBufferSource();
      b.buffer = t.bed;
      b.loop = true;
      b.loopStart = 0.06;
      b.loopEnd = t.bed.duration - 0.06;
      const g = (this.crowd.bed = ctx.createGain());
      g.gain.value = 0;
      b.connect(g).connect(this.master);
      b.start(0, Math.random() * 8);
      src.stop(ctx.currentTime + 1);
    });
    this.music = new Music(ctx, this.master, this.noise);
    this.music.setVolume(this.musicVolume);
    this.music.start();
  }

  setMusicVolume(v: number): void {
    this.musicVolume = v;
    this.music?.setVolume(v);
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.ctx) this.master.gain.value = v;
  }

  private ensureEngines(n: number): void {
    const ctx = this.ctx!;
    while (this.engines.length < n) {
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.Q.value = 0.7;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      const at = this.engines.length;
      const loop = (k: number) => {
        const src = ctx.createBufferSource();
        src.buffer = this.loops[k];
        src.loop = true;
        // (every car a shade different, or two side by side are one engine)
        src.detune.value = ((at * 37) % 90) - 45;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(g).connect(filt);
        src.start(0, ((at * 0.37) % 1) * 0.9);
        return [src, g] as const;
      };
      const [on, onG] = loop(0), [off, offG] = loop(1);
      filt.connect(gain).connect(pan).connect(this.sfx);
      const bs = ctx.createBufferSource();
      bs.buffer = this.noise;
      bs.loop = true;
      bs.playbackRate.value = 0.8 + Math.random() * 0.2;
      const boostF = ctx.createBiquadFilter();
      boostF.type = 'bandpass';
      boostF.frequency.value = 900;
      boostF.Q.value = 0.8;
      const boost = ctx.createGain();
      boost.gain.value = 0;
      bs.connect(boostF).connect(boost).connect(pan);
      // (and the weight under it: a rocket is felt lower than it's heard)
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 150;
      const rumble = ctx.createGain();
      rumble.gain.value = 0;
      bs.connect(low).connect(rumble).connect(pan);
      const whine = ctx.createOscillator();
      whine.type = 'sine';
      whine.frequency.value = 2400;
      const whineG = ctx.createGain();
      whineG.gain.value = 0;
      whine.connect(whineG).connect(pan);
      bs.start();
      whine.start();
      this.engines.push({ on, off, onG, offG, rumble, filt, gain, boost, boostF, whine, whineG, pan });
    }
  }

  /** per frame: each car's engine (speed uu/s, throttle, boosting, distance m, pan −1..1) */
  engine(i: number, speed: number, throttle: number, boosting: boolean, supersonic: boolean, dist: number, pan: number, alive: boolean, local: boolean): void {
    if (!this.ctx) return;
    this.ensureEngines(i + 1);
    const e = this.engines[i];
    const t = this.ctx.currentTime;
    // gear steps
    const s = Math.abs(speed);
    const gears = [0, 500, 1000, 1500, 2300];
    let g = 0;
    while (g < gears.length - 2 && s > gears[g + 1]) g++;
    const inG = (s - gears[g]) / (gears[g + 1] - gears[g]);
    const rpm = 0.35 + 0.65 * Math.min(1, inG) + g * 0.06;
    // (firings a second: idling at 50, screaming at 270)
    const f = 50 + rpm * 150 + (boosting ? 24 : 0);
    const att = alive ? Math.min(1, 12 / Math.max(6, dist)) : 0;
    const th = Math.min(1, Math.abs(throttle) + (boosting ? 0.5 : 0));
    const vol = (0.13 + 0.17 * th) * att * (local ? 1 : 0.7);
    glide(e.on.playbackRate, f / ENGINE_HZ, t, 0.06);
    glide(e.off.playbackRate, f / ENGINE_HZ, t, 0.06);
    glide(e.onG.gain, th, t, 0.08);
    glide(e.offG.gain, 1 - 0.8 * th, t, 0.08);
    // (far off only the low of it carries)
    glide(e.filt.frequency, (1100 + rpm * 2600 + th * 2600) * (0.3 + 0.7 * att), t, 0.08);
    glide(e.gain.gain, vol, t, 0.06);
    glide(e.rumble.gain, boosting ? 0.5 * att : 0, t, boosting ? 0.03 : 0.15);
    glide(e.boost.gain, boosting ? 0.27 * att : 0, t, boosting ? 0.03 : 0.12);
    glide(e.boostF.frequency, 700 + s * 0.3, t, 0.1);
    glide(e.whineG.gain, supersonic ? 0.025 * att : 0, t, 0.1);
    glide(e.pan.pan, Math.max(-1, Math.min(1, pan)), t, 0.05);
  }

  crowdLevel(excite: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.crowd.bed) {
      glide(this.crowd.bed.gain, 0.16 + excite * 0.5, t, 0.4);
      return;
    }
    glide(this.crowd.gain.gain, 0.04 + excite * 0.22, t, 0.3);
    glide(this.crowd.filt.frequency, 600 + excite * 600, t, 0.3);
  }

  /** the crowd out of its seats: a goal's roar, a save's cheer, the breath drawn in at a shot */
  cheer(what: 'goal' | 'save' | 'shot'): void {
    if (!this.ctx || !this.tape) return;
    const play = (b: AudioBuffer, gain: number, delay = 0) => {
      const s = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
      s.buffer = b;
      s.playbackRate.value = 0.97 + Math.random() * 0.06;
      g.gain.value = gain;
      s.connect(g).connect(this.master);
      s.start(this.ctx!.currentTime + delay);
    };
    if (what === 'goal') {
      play(this.tape.burst, 0.8);
      play(this.tape.swell, 0.9, 0.25);
    } else play(what === 'save' ? this.tape.burst : this.tape.gasp, what === 'save' ? 0.42 : 0.3);
  }

  private hitT = -1;
  private hitLoud = 0;

  private env(node: AudioNode, gain: number, a: number, d: number, pan = 0): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(g).connect(p).connect(this.sfx);
    return g;
  }

  private noiseSrc(rate = 1): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = rate;
    s.start(this.ctx!.currentTime, Math.random() * 1.5);
    return s;
  }

  hit(power: number, att: number, pan: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // (Chromebook mode: one hit sound per 50 ms, the loudest: a car pushing the ball fires several a
    // frame, each a handful of new audio nodes, and they all sound as one anyway)
    if (LEAN_AUDIO) {
      const loud = power * att;
      if (t - this.hitT < 0.05 && loud <= this.hitLoud) return;
      this.hitT = t;
      this.hitLoud = loud;
    }
    const k = Math.min(1, power / 3000);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(220 + k * 120, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
    this.env(o, (0.25 + 0.55 * k) * att, 0.003, 0.25, pan);
    o.start();
    o.stop(t + 0.4);
    const n = this.noiseSrc(1.6);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    this.env(n.connect(f), (0.15 + 0.35 * k) * att, 0.001, 0.06 + k * 0.08, pan);
    n.stop(t + 0.3);
  }

  /** a perfect hit: a hard crack and a deep thump with a bright metal ring over them */
  perfect(att: number, pan: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = this.noiseSrc(2);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2600;
    this.env(n.connect(f), 0.5 * att, 0.001, 0.09, pan);
    n.stop(t + 0.2);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    this.env(o, 0.75 * att, 0.002, 0.35, pan);
    o.start();
    o.stop(t + 0.45);
    for (const [fq, g] of [[1568, 0.07], [2349, 0.05], [3136, 0.03]]) {
      const r = ctx.createOscillator();
      r.type = 'sine';
      r.frequency.value = fq;
      this.env(r, g * att, 0.004, 0.7, pan);
      r.start();
      r.stop(t + 0.8);
    }
  }

  /**
   * Heatseeker's lock-on: a quick rising two-note chirp (higher the hotter it is) over a burst of
   * flame; a backboard turn (big) adds a deep reversed swell.
   */
  heatLock(level: number, att: number, pan: number, big: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const base = 520 + level * 420;
    for (const [dt, mul] of [[0, 1], [0.075, 1.5]] as const) {
      const o = ctx.createOscillator();
      o.type = 'square';
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 2400;
      o.frequency.setValueAtTime(base * mul, t + dt);
      o.frequency.exponentialRampToValueAtTime(base * mul * 1.18, t + dt + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.setValueAtTime(0, t + dt);
      g.gain.linearRampToValueAtTime(0.09 * att, t + dt + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.09);
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      o.connect(f).connect(g).connect(p).connect(this.sfx);
      o.start(t + dt);
      o.stop(t + dt + 0.12);
    }
    // the flame: bandpassed noise sweeping up
    const n = this.noiseSrc(1.2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(1800 + level * 1600, t + 0.25);
    this.env(n.connect(bp), (0.16 + 0.14 * level) * att, 0.01, big ? 0.6 : 0.3, pan);
    n.stop(t + (big ? 0.8 : 0.45));
    if (big) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(200, t);
      lp.frequency.exponentialRampToValueAtTime(1400, t + 0.35);
      o.frequency.setValueAtTime(60, t);
      o.frequency.exponentialRampToValueAtTime(140, t + 0.35);
      this.env(o.connect(lp), 0.22 * att, 0.25, 0.3, pan);
      o.start();
      o.stop(t + 0.75);
    }
  }

  /**
   * Heatseeker's burn: a steady roar on the ball while it's locked on, louder and brighter the
   * hotter it is (level 0 or a far ball fades it out). Called every frame.
   */
  heatBurn(level: number, att: number, pan: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.burn) {
      if (level <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0;
      const p = ctx.createStereoPanner();
      src.connect(f).connect(g).connect(p).connect(this.sfx);
      src.start();
      this.burn = { src, f, g, p };
    }
    const b = this.burn;
    const t = ctx.currentTime;
    b.g.gain.setTargetAtTime(level > 0 ? (0.03 + 0.09 * level) * att : 0, t, 0.08);
    b.f.frequency.setTargetAtTime(380 + level * 900, t, 0.1);
    b.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.05);
  }
  private burn: { src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode; p: StereoPannerNode } | null = null;

  bounce(speed: number, att: number, pan: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    this.env(o, Math.min(0.35, speed / 4000) * att, 0.002, 0.2, pan);
    o.start();
    o.stop(t + 0.3);
  }

  whoosh(att: number, pan: number, high = false): void {
    if (!this.ctx) return;
    const n = this.noiseSrc(high ? 1.5 : 1);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    const t = this.ctx.currentTime;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(high ? 2600 : 1600, t + 0.2);
    this.env(n.connect(f), 0.22 * att, 0.02, 0.25, pan);
    n.stop(t + 0.4);
  }

  pad(big: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = big ? [392, 587, 784] : [880, 1320];
    notes.forEach((fq, k) => {
      const o = this.ctx!.createOscillator();
      o.type = big ? 'triangle' : 'sine';
      o.frequency.value = fq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0, t + k * 0.05);
      g.gain.linearRampToValueAtTime(big ? 0.12 : 0.06, t + k * 0.05 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.05 + (big ? 0.5 : 0.18));
      o.connect(g).connect(this.sfx);
      o.start(t + k * 0.05);
      o.stop(t + 0.8);
    });
  }

  explosion(att: number, pan: number, big: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.noiseSrc(0.6);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(big ? 3000 : 2000, t);
    f.frequency.exponentialRampToValueAtTime(120, t + (big ? 2.2 : 1));
    this.env(n.connect(f), (big ? 0.9 : 0.6) * att, 0.005, big ? 2.4 : 1.1, pan);
    n.stop(t + 3);
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.8);
    this.env(o, 0.7 * att, 0.005, 0.9, pan);
    o.start();
    o.stop(t + 1.2);
  }

  /** the rain's hiss on the stadium (0 none … 1 a storm's downpour), eased in and out; a storm
   * adds the drumming on the roof below it */
  private rainBed: { hiss: GainNode; drum: GainNode } | null = null;
  rain(level: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.rainBed) {
      if (level <= 0) return;
      const mk = (type: BiquadFilterType, f: number, q: number, rate: number) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        src.loop = true;
        src.playbackRate.value = rate;
        const filt = ctx.createBiquadFilter();
        filt.type = type;
        filt.frequency.value = f;
        filt.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(filt).connect(g).connect(this.master);
        src.start();
        return g;
      };
      this.rainBed = { hiss: mk('highpass', 1800, 0.4, 1.3), drum: mk('bandpass', 420, 0.7, 0.9) };
    }
    const t = ctx.currentTime;
    this.rainBed.hiss.gain.setTargetAtTime(level * 0.11, t, 0.8);
    this.rainBed.drum.gain.setTargetAtTime(Math.max(0, level - 0.6) * 0.16, t, 0.8);
  }

  /** the wind over the stadium (0 none … 1 a blizzard's gale): low roar plus a whistle that rises
   * and falls with the gusts */
  private windBed: { roar: GainNode; howl: GainNode; howlF: BiquadFilterNode } | null = null;
  wind(level: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (!this.windBed) {
      if (level <= 0) return;
      const mk = (f: number, q: number, rate: number) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        src.loop = true;
        src.playbackRate.value = rate;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = f;
        filt.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(filt).connect(g).connect(this.master);
        src.start(0, Math.random() * 2);
        return { g, filt };
      };
      const roar = mk(260, 0.5, 0.6);
      const howl = mk(900, 6, 1);
      this.windBed = { roar: roar.g, howl: howl.g, howlF: howl.filt };
    }
    const t = ctx.currentTime;
    // (gusts: two slow waves out of step)
    const gust = 0.6 + 0.4 * Math.sin(t * 0.43) * Math.sin(t * 0.17 + 1.3);
    this.windBed.roar.gain.setTargetAtTime(level * 0.09 * (0.6 + 0.4 * gust), t, 0.6);
    this.windBed.howl.gain.setTargetAtTime(level * 0.035 * gust * gust, t, 0.6);
    this.windBed.howlF.frequency.setTargetAtTime(650 + 600 * gust, t, 0.8);
  }

  /** thunder: a crack (if it's close) and a long rolling rumble, after a delay (further: later) */
  thunder(delay: number, close: boolean): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const len = close ? 5 : 6.5;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    n.playbackRate.value = close ? 0.7 : 0.45;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(close ? 2400 : 700, t);
    f.frequency.exponentialRampToValueAtTime(close ? 220 : 160, t + 0.6);
    f.frequency.exponentialRampToValueAtTime(70, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(close ? 0.9 : 0.45, t + (close ? 0.02 : 0.25));
    // (it rolls: swells again once or twice as it dies away)
    g.gain.exponentialRampToValueAtTime(close ? 0.3 : 0.2, t + 0.9);
    g.gain.exponentialRampToValueAtTime(close ? 0.42 : 0.3, t + 1.6);
    g.gain.exponentialRampToValueAtTime(0.12, t + 2.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random() * 1.5);
    n.stop(t + len + 0.1);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(close ? 55 : 40, t);
    o.frequency.exponentialRampToValueAtTime(26, t + 2.5);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(close ? 0.5 : 0.3, t + 0.15);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 3.1);
  }

  goal(): void {
    if (!this.ctx) return;
    this.explosion(1, 0, true);
    const t = this.ctx.currentTime;
    // the horn: a brassy chord
    for (const fq of [174.6, 220, 261.6, 349.2]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = fq;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t + 0.15);
      g.gain.linearRampToValueAtTime(0.06, t + 0.25);
      g.gain.setValueAtTime(0.06, t + 1.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(f).connect(g).connect(this.sfx);
      o.start(t + 0.15);
      o.stop(t + 2.5);
    }
    // the roar
    if (this.tape) return this.cheer('goal');
    const n = this.noiseSrc(1);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 0.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
    n.connect(f).connect(g).connect(this.master);
    n.stop(t + 5.2);
  }

  beep(go: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = go ? 1046 : 523;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2500;
    this.env(o.connect(f), 0.12, 0.005, go ? 0.6 : 0.25);
    o.start();
    o.stop(t + 0.8);
  }

  ui(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(660, t);
    o.frequency.exponentialRampToValueAtTime(990, t + 0.05);
    this.env(o, 0.05, 0.002, 0.08);
    o.start();
    o.stop(t + 0.15);
  }
}
